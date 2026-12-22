package service

import (
	"errors"
	"fmt"
	"pharmacy/internal/model"
	"pharmacy/internal/repository"
	"regexp"
	"slices"
	"strings"
)

type Tx = repository.Tx
type Actor = model.Actor
type Command = model.Command

var Invalid = errors.New("Invalid or stale operation")
var Denied = errors.New("Access denied")
var Conflict = errors.New("Data changed. Refresh and retry.")
var code = regexp.MustCompile("^[A-Za-z0-9_-]{1,64}$")

func customerAccess(t *Tx, name string, b int) bool {
	return t.Int("SELECT COUNT(*) FROM customer_branches WHERE customer=? AND branch=?", name, b) == 1
}
func reserveRef(t *Tx, method, ref string) {
	t.Exec("INSERT INTO payment_refs(method,reference) VALUES(?,?)", method, strings.TrimSpace(ref))
}
func money(n int64) string {
	if n < 0 {
		return "-" + money(-n)
	}
	return fmt.Sprintf("%d.%02d", n/100, n%100)
}
func valid(s string) bool                      { return strings.TrimSpace(s) != "" }
func allowed(s string, options ...string) bool { return slices.Contains(options, s) }
func active(t *Tx, table, name string) bool {
	return t.Int("SELECT COUNT(*) FROM "+table+" WHERE name=? AND active=1", name) == 1
}
func credit(t *Tx, name string, b int) int64 {
	return t.Int("SELECT CAST(100*(COALESCE((SELECT SUM(amount) FROM tenders JOIN sales ON sale=code WHERE branch=? AND customer=? AND tenders.method='Credit'),0)-COALESCE((SELECT SUM(amount) FROM collections WHERE customer=? AND branch=?),0)) AS SIGNED)", b, name, name, b)
}
func change(t *Tx, batch string, n int, action, ref string) {
	t.Exec("UPDATE batches SET qty=qty+? WHERE code=?", n, batch)
	t.Exec("INSERT INTO movements(batch,delta,balance,action,ref) SELECT code,?,qty,?,? FROM batches WHERE code=?", n, action, ref, batch)
	t.Exec("DELETE FROM alert_reads WHERE batch=?", batch)
}
func addBatch(t *Tx, b model.Batch, action, ref string) error {
	if !code.MatchString(b.Key) || b.Qty < 0 || b.Qty > 999999 || b.Min < 0 || b.Days < 1 || b.Days > 36500 || !valid(b.Shelf) || !active(t, "suppliers", b.Vendor) {
		return Invalid
	}
	// The minimum belongs to the product at a branch, so a new delivery keeps the one already set.
	t.Exec("INSERT INTO batches(code,product,branch,vendor,qty,expires,minimum,shelf) VALUES(?,?,?,?,0,DATE_ADD(CURDATE(),INTERVAL ? DAY),COALESCE((SELECT m FROM (SELECT MAX(minimum) m FROM batches WHERE product=? AND branch=?) x),?),?)", b.Key, b.ID, b.Branch, b.Vendor, b.Days, b.ID, b.Branch, b.Min, b.Shelf)
	change(t, b.Key, b.Qty, action, ref)
	return t.Err
}

var actions = map[string][]string{
	"products": {"Product added", "Product updated", "Products imported"},
	"settings": {"Settings saved"}, "staff": {"Staff added", "Staff updated"},
	"suppliers": {"Supplier saved"}, "customers": {"Customer added", "Customer updated", "Reminder logged"},
	"collections": {"Payment collected"}, "prescriptions": {"Prescription added", "Preparing", "Ready"},
	"sales": {"Sale recorded"}, "requests": {"Request created", "Count submitted", "Approved", "Rejected", "Reply added", "In transit", "Received"},
	"orders": {"Draft orders created", "Draft updated", "Sent", "Confirmed", "In transit", "Delivery updated", "Note added", "Changes approved", "Changes rejected", "Remainder closed"}, "receiving": {"Goods received", "Direct receipt"},
	"alerts": {"Alerts read"}, "drawer": {"Shift opened", "Shift closed"}, "backup": {"Create backup", "Replace backup"}, "restore": {"Restore backup"},
}

func Apply(t *Tx, a Actor, resource string, c Command) error {
	if c.ActorID != a.ID {
		return Denied
	}
	admin, ph, keeper, manager, cash, supplier := a.Role == model.Admin, a.Role == model.Pharmacist, a.Role == model.Store, a.Role == model.Manager, a.Role == model.Cashier, a.Role == model.Supplier
	if c.Branch < 0 || c.Branch > 1 || (!supplier && a.Branch >= 0 && a.Branch != c.Branch) {
		return Denied
	}
	if t.Int("SELECT revision FROM settings WHERE id=1 FOR UPDATE") != c.Revision {
		return Conflict
	}
	b, k, act := c.Branch, c.Key, c.Action
	if !allowed(act, actions[resource]...) {
		return Invalid
	}
	var e error
	switch resource {
	case "products":
		if !admin && !keeper && !manager {
			return Denied
		}
		if len(c.Products) < 1 || len(c.Products) > 250 {
			return Invalid
		}
		count := int(t.Int("SELECT COUNT(*) FROM products"))
		editing := act == "Product updated"
		if editing && (len(c.Products) != 1 || c.Index < 0 || c.Index >= count) {
			return Invalid
		}
		if len(c.Stock) != len(c.Products) {
			return Invalid
		}
		for i, p := range c.Products {
			id := count + i
			if len(strings.TrimSpace(p.Name)) < 2 || !valid(p.Category) || len(p.Codes) == 0 || p.Price <= 0 || p.Price > 100000000 || p.Cost < 0 || p.Cost > 100000000 || p.Pack < 1 || p.Pack > 999999 || (p.Tax != 0 && p.Tax != 15) {
				return Invalid
			}
			args := []any{p.Name, p.Category, money(p.Price), money(p.Cost), p.Rx || p.Controlled, p.Controlled, p.Pack, p.Tax, p.Active}
			if editing {
				id = c.Index
				// Managers and store keepers set selling prices; cost, VAT and prescription rules stay with the admin.
				if !admin && t.Int("SELECT COUNT(*) FROM products WHERE id=? AND cost=? AND tax=? AND rx=? AND controlled=?", id, money(p.Cost), p.Tax, p.Rx, p.Controlled) != 1 {
					return Denied
				}
				if !p.Active && t.Int("SELECT COUNT(*) FROM rx_items i JOIN prescriptions p ON i.rx=p.code WHERE product=? AND status<>'Dispensed'", id) > 0 {
					return Invalid
				}
				t.Exec("UPDATE products SET name=?,category=?,price=?,cost=?,rx=?,controlled=?,pack=?,tax=?,active=? WHERE id=?", append(args, id)...)
				t.Exec("DELETE FROM codes WHERE product=?", id)
			} else {
				t.Exec("INSERT INTO products(name,category,price,cost,rx,controlled,pack,tax,active,id) VALUES(?,?,?,?,?,?,?,?,?,?)", append(args, id)...)
			}
			for _, v := range p.Codes {
				if len(v) < 3 || len(v) > 36 || !code.MatchString(v) {
					return Invalid
				}
				t.Exec("INSERT INTO codes(code,product) VALUES(?,?)", v, id)
			}
			if i < len(c.Stock) {
				x := c.Stock[i]
				if x.ID != id || x.Branch != b || x.Min < 0 || !valid(x.Shelf) || !active(t, "suppliers", x.Vendor) {
					return Invalid
				}
				if editing && t.Int("SELECT COUNT(*) FROM batches WHERE product=? AND branch=?", id, b) > 0 {
					// Editing keeps the stock as it is; only the minimum, shelf and supplier change.
					t.Exec("UPDATE batches SET minimum=?,shelf=?,vendor=? WHERE product=? AND branch=?", x.Min, x.Shelf, x.Vendor, id, b)
					continue
				}
				// Starting stock skips purchasing, so only an admin or manager may set it.
				if keeper && x.Qty != 0 {
					return Denied
				}
				if e = addBatch(t, x, act, k); e != nil {
					return e
				}
			}
		}
	case "staff":
		if !admin {
			return Denied
		}
		x := c.Staff
		if !valid(x.Name) || act == "Staff updated" && t.Int("SELECT COUNT(*) FROM staff WHERE id=?", x.ID) != 1 {
			return Invalid
		}
		switch x.Role {
		case model.Manager, model.Admin:
			if x.Area != "All branches" {
				return Invalid
			}
		case model.Supplier:
			if !active(t, "suppliers", x.Area) {
				return Invalid
			}
		case model.Cashier, model.Pharmacist, model.Store:
			if t.Int("SELECT COUNT(*) FROM branches WHERE name=?", x.Area) != 1 {
				return Invalid
			}
		default:
			return Invalid
		}
		if act == "Staff added" {
			t.Exec("INSERT INTO staff(name,job,area,active) VALUES(?,?,?,?)", x.Name, x.Role, x.Area, x.Active)
		} else {
			if x.ID == a.ID && (x.Role != a.Role || !x.Active) {
				return Denied
			}
			t.Exec("UPDATE sessions SET revoked=1 WHERE staff=?", x.ID)
			t.Exec("UPDATE staff SET name=?,job=?,area=?,active=? WHERE id=?", x.Name, x.Role, x.Area, x.Active, x.ID)
		}
		if t.Int("SELECT COUNT(*) FROM staff WHERE job='System admin' AND active=1") == 0 {
			return Invalid
		}
	case "settings":
		if !admin {
			return Denied
		}
		r := c.Rules
		if len(r.Tins) != 2 || r.Earn < 1 || r.Earn > 10000 || r.Redeem < 0.01 || r.Redeem > 100 {
			return Invalid
		}
		for i, tin := range r.Tins {
			if !valid(tin) {
				return Invalid
			}
			t.Exec("UPDATE branches SET tin=? WHERE id=?", tin, i)
		}
		t.Exec("UPDATE settings SET earn=?,redeem=?,configured=1 WHERE id=1", r.Earn, r.Redeem)
	case "suppliers":
		if !keeper {
			return Denied
		}
		v := c.Vendor
		if !valid(v.Name) || v.Lead < 1 || v.Lead > 365 {
			return Invalid
		}
		if !v.Active && t.Int("SELECT (SELECT COUNT(*) FROM batches WHERE vendor=?)+(SELECT COUNT(*) FROM orders WHERE vendor=? AND status<>'Received')", v.Name, v.Name) > 0 {
			return Invalid
		}
		t.Exec("INSERT INTO suppliers(name,phone,lead_days,active) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE phone=?,lead_days=?,active=?", v.Name, v.Phone, v.Lead, v.Active, v.Phone, v.Lead, v.Active)
	case "customers":
		if !ph && !(manager && act == "Customer added") {
			return Denied
		}
		x := c.Customer
		if !valid(x.Name) || strings.EqualFold(x.Name, "Walk-in") || x.Limit < 0 || x.Limit > 100000000 || len([]rune(x.Name)) < 2 || !allowed(x.Channel, "None", "SMS", "Telegram") {
			return Invalid
		}
		if act != "Customer added" && !customerAccess(t, x.Name, b) {
			return Denied
		}
		if act == "Reminder logged" {
			if t.Int("SELECT COUNT(*) FROM customers WHERE name=? AND channel<>'None' AND due IS NOT NULL AND reminded IS NULL", x.Name) != 1 {
				return Invalid
			}
			t.Exec("UPDATE customers SET reminded=CURDATE() WHERE name=?", x.Name)
		} else if act == "Customer added" {
			t.Exec("INSERT INTO customers(name,phone,credit_limit,channel,due,note,flagged) VALUES(?,?,?,?,NULLIF(?,''),?,?)", x.Name, x.Phone, money(x.Limit), x.Channel, x.Due, x.Note, x.Flagged)
			t.Exec("INSERT INTO customer_branches(customer,branch) VALUES(?,?)", x.Name, b)
		} else {
			if t.Int("SELECT COUNT(*) FROM customers WHERE name=?", x.Name) != 1 || max(credit(t, x.Name, 0), credit(t, x.Name, 1)) > x.Limit {
				return Invalid
			}
			t.Exec("UPDATE customers SET reminded=IF(channel=? AND due<=>NULLIF(?,''),reminded,NULL),phone=?,credit_limit=?,channel=?,due=NULLIF(?,''),note=?,flagged=? WHERE name=?", x.Channel, x.Due, x.Phone, money(x.Limit), x.Channel, x.Due, x.Note, x.Flagged, x.Name)
		}
	case "collections":
		if !ph {
			return Denied
		}
		v := c.Payment
		if !customerAccess(t, v.Customer, b) {
			return Denied
		}
		if v.Method != "Cash" {
			reserveRef(t, v.Method, v.Reference)
		}
		if v.Amount <= 0 || v.Amount > credit(t, v.Customer, b) || !allowed(v.Method, "Cash", "Card", "Bank transfer", "Telebirr", "CBE Birr") || v.Method != "Cash" && !valid(v.Reference) {
			return Invalid
		}
		t.Exec("INSERT INTO collections(branch,customer,method,amount,reference) VALUES(?,?,?,?,?)", b, v.Customer, v.Method, money(v.Amount), v.Reference)
	case "prescriptions":
		if !ph {
			return Denied
		}
		r := c.Rx
		if act == "Prescription added" {
			if !customerAccess(t, r.Customer, b) {
				return Denied
			}
			if k != fmt.Sprintf("RX-%d", t.Int("SELECT rx_index FROM settings WHERE id=1")) || len(r.Items) == 0 || !valid(r.Prescriber) {
				return Invalid
			}
			t.Exec("INSERT INTO prescriptions(code,branch,customer,prescriber,note,status) VALUES(?,?,?,?,?,'To review')", k, b, r.Customer, r.Prescriber, r.Note)
			for _, id := range r.Items {
				if t.Int("SELECT COUNT(*) FROM products WHERE id=? AND active", id) != 1 {
					return Invalid
				}
				t.Exec("INSERT INTO rx_items(rx,product) VALUES(?,?)", k, id)
			}
			t.Exec("UPDATE settings SET rx_index=rx_index+1 WHERE id=1")
		} else {
			old := t.Text("SELECT status FROM prescriptions WHERE code=? AND branch=?", k, b)
			if !(old == "To review" && act == "Preparing" || old == "Preparing" && act == "Ready") {
				return Invalid
			}
			t.Exec("UPDATE prescriptions SET status=? WHERE code=?", act, k)
		}
	case "sales":
		if !ph && !cash {
			return Denied
		}
		e = checkout(t, a, c)
	case "requests":
		if !ph && !manager && !keeper && !supplier {
			return Denied
		}
		e = request(t, a, c)
	case "orders", "receiving":
		if !keeper && !supplier {
			return Denied
		}
		e = purchase(t, a, c)
	case "alerts":
		if !ph && !manager && !keeper {
			return Denied
		}
		for _, v := range c.Read {
			t.Exec("INSERT IGNORE INTO alert_reads(staff,batch) SELECT ?,code FROM batches WHERE code=? AND (?=-1 OR branch=?)", a.ID, v, a.Branch, a.Branch)
		}
	case "drawer":
		if !cash {
			return Denied
		}
		if c.Amount < 0 || c.Amount > 1000000000 {
			return Invalid
		}
		n := t.Int("SELECT CAST(COALESCE(SUM(amount),0)*100 AS SIGNED) FROM tenders t JOIN sales s ON s.code=t.sale WHERE s.created_at>=CURDATE() AND s.branch=? AND s.staff_id=? AND t.method='Cash'", b, a.ID)
		id := t.Int("SELECT COALESCE(MAX(id),0) FROM drawers WHERE staff=? AND closing IS NULL AND created_at>=CURDATE()", a.ID)
		if act == "Shift opened" && id == 0 {
			t.Exec("INSERT INTO drawers(staff,branch,amount,opening) VALUES(?,?,?,?)", a.ID, b, money(c.Amount), money(n))
		} else if act == "Shift closed" && id != 0 {
			t.Exec("UPDATE drawers SET closing=?-?+opening-amount WHERE id=?", money(c.Amount), money(n), id)
		} else {
			return Invalid
		}
	case "backup":
		if !admin {
			return Denied
		}
		t.Backup()
	case "restore":
		if !admin {
			return Denied
		}
		t.Restore()
	default:
		return Invalid
	}
	if e != nil {
		return e
	}
	t.Exec("UPDATE settings SET revision=? WHERE id=1", c.Revision+1)
	return t.Err
}
