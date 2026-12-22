package service

import (
	"fmt"
	"pharmacy/internal/model"
	"strings"
)

func purchase(t *Tx, a Actor, c Command) error {
	keeper := a.Role == model.Store
	b := c.Branch
	if c.Action == "Direct receipt" {
		// Stock bought without a purchase order, such as a local cash purchase or
		// a donation. The receipt or invoice number is kept as the reference.
		ref := strings.TrimSpace(c.Details)
		if !keeper || len(c.Stock) == 0 || len(c.Stock) > 50 || len(c.Orders) != 0 || !valid(ref) || len([]rune(ref)) > 60 {
			return Invalid
		}
		seen := map[int]bool{}
		for _, x := range c.Stock {
			if seen[x.ID] || x.Branch != b || x.Qty <= 0 || x.Cost <= 0 || x.Cost > 100000000 || t.Int("SELECT COUNT(*) FROM products WHERE id=? AND active", x.ID) != 1 {
				return Invalid
			}
			seen[x.ID] = true
			t.Exec("UPDATE products SET cost=? WHERE id=?", money(x.Cost), x.ID)
			if e := addBatch(t, x, c.Action, ref); e != nil {
				return e
			}
		}
		return t.Err
	}
	if c.Action == "Goods received" {
		if !keeper || len(c.Stock) == 0 || len(c.Orders) != 1 {
			return Invalid
		}
		// Stock only enters through a confirmed purchase order. A delivery may
		// cover part of what is still open; the rest stays as a backorder.
		o := c.Orders[0]
		ref := o.Key
		if t.Int("SELECT COUNT(*) FROM orders WHERE code=? AND vendor=? AND branch=? AND status IN ('Confirmed','In transit','Partially received')", ref, o.Vendor, b) != 1 {
			return Invalid
		}
		seen := map[int]bool{}
		for _, x := range c.Stock {
			open := t.Int("SELECT COALESCE((SELECT qty-received FROM order_lines WHERE po=? AND product=?),0)", ref, x.ID)
			if seen[x.ID] || x.Vendor != o.Vendor || x.Branch != b || x.Qty <= 0 || int64(x.Qty) > open {
				return Invalid
			}
			seen[x.ID] = true
			t.Exec("UPDATE order_lines SET received=received+? WHERE po=? AND product=?", x.Qty, ref, x.ID)
			// The price actually paid becomes the product's cost for margins and future orders.
			t.Exec("UPDATE products p JOIN order_lines l ON l.product=p.id SET p.cost=l.price WHERE l.po=? AND l.product=?", ref, x.ID)
			if e := addBatch(t, x, c.Action, ref); e != nil {
				return e
			}
		}
		t.Exec("UPDATE orders SET status=IF((SELECT COUNT(*) FROM order_lines WHERE po=? AND received<qty)=0,'Received','Partially received') WHERE code=?", ref, ref)
		return t.Err
	}
	if len(c.Orders) == 0 {
		return Invalid
	}
	for _, o := range c.Orders {
		if !code.MatchString(o.Key) || !active(t, "suppliers", o.Vendor) {
			return Invalid
		}
		if c.Action == "Draft orders created" || c.Action == "Draft updated" {
			if !keeper || len(o.Lines) == 0 {
				return Invalid
			}
			if c.Action == "Draft updated" {
				// Store keepers may rework a draft's supplier and lines until it is sent.
				if t.Int("SELECT COUNT(*) FROM orders WHERE code=? AND branch=? AND status='Draft'", o.Key, b) != 1 {
					return Invalid
				}
				t.Exec("UPDATE orders SET vendor=? WHERE code=?", o.Vendor, o.Key)
				t.Exec("DELETE FROM order_lines WHERE po=?", o.Key)
			} else {
				t.Exec("INSERT INTO orders(code,branch,vendor,status) VALUES(?,?,?,'Draft')", o.Key, b, o.Vendor)
			}
			for _, l := range o.Lines {
				if l.Qty <= 0 || l.Qty > 999999 || t.Int("SELECT COUNT(*) FROM products WHERE id=? AND active", l.ID) != 1 {
					return Invalid
				}
				t.Exec("INSERT INTO order_lines(po,product,qty,price) SELECT ?,id,?,cost FROM products WHERE id=?", o.Key, l.Qty, l.ID)
			}
			continue
		}
		if !keeper && a.Area != o.Vendor {
			return Denied
		}
		old := t.Text("SELECT status FROM orders WHERE code=? AND vendor=? AND branch=?", o.Key, o.Vendor, b)
		pending := t.Int("SELECT COUNT(*) FROM order_lines WHERE po=? AND proposed IS NOT NULL", o.Key)
		switch {
		case c.Action == "Note added":
			// Store keeper and supplier discuss an order once it has been sent.
			body := strings.TrimSpace(c.Details)
			if old == "" || old == "Draft" || !valid(body) || len([]rune(body)) > 500 {
				return Invalid
			}
			t.Exec("INSERT INTO order_notes(po,author,body,staff) VALUES(?,?,?,?)", o.Key, a.Name, body, a.ID)
		case c.Action == "Delivery updated" && !keeper && allowed(old, "Sent", "Confirmed", "In transit", "Partially received"):
			if o.Eta != "" && o.Eta < t.Text("SELECT CURDATE()") {
				return Invalid
			}
			t.Exec("UPDATE orders SET invoice=?,eta=NULLIF(?,'') WHERE code=?", o.Invoice, o.Eta, o.Key)
			// Until confirming, suppliers quote their own unit prices and may propose
			// a lower quantity (0 when unavailable) for the store keeper to approve.
			// Each change is also posted as a message so the store keeper is notified.
			changes := []string{}
			for _, l := range o.Lines {
				if t.Int("SELECT COUNT(*) FROM order_lines WHERE po=? AND product=?", o.Key, l.ID) != 1 {
					return Invalid
				}
				name := t.Text("SELECT name FROM products WHERE id=?", l.ID)
				qty := t.Int("SELECT qty FROM order_lines WHERE po=? AND product=?", o.Key, l.ID)
				was := t.Int("SELECT COALESCE(proposed,qty) FROM order_lines WHERE po=? AND product=?", o.Key, l.ID)
				if l.Proposed != nil && int64(*l.Proposed) != qty {
					if old != "Sent" || *l.Proposed < 0 || int64(*l.Proposed) > qty {
						return Invalid
					}
					t.Exec("UPDATE order_lines SET proposed=? WHERE po=? AND product=?", *l.Proposed, o.Key, l.ID)
				} else if l.Proposed != nil {
					t.Exec("UPDATE order_lines SET proposed=NULL WHERE po=? AND product=?", o.Key, l.ID)
				}
				if l.Proposed != nil && int64(*l.Proposed) != was {
					if *l.Proposed == 0 {
						changes = append(changes, fmt.Sprintf("%s unavailable (ordered %d)", name, qty))
					} else {
						changes = append(changes, fmt.Sprintf("%s quantity %d → %d (ordered %d)", name, was, *l.Proposed, qty))
					}
				}
				price := t.Int("SELECT CAST(price*100 AS SIGNED) FROM order_lines WHERE po=? AND product=?", o.Key, l.ID)
				if l.UnitPrice == price {
					continue
				}
				if old != "Sent" || l.UnitPrice <= 0 || l.UnitPrice > 100000000 {
					return Invalid
				}
				t.Exec("UPDATE order_lines SET price=? WHERE po=? AND product=?", money(l.UnitPrice), o.Key, l.ID)
				changes = append(changes, fmt.Sprintf("%s price %s → %s ETB", name, money(price), money(l.UnitPrice)))
			}
			if len(changes) > 0 {
				body := []rune("Updated the order: " + strings.Join(changes, "; "))
				if len(body) > 500 {
					body = append(body[:499], '…')
				}
				t.Exec("INSERT INTO order_notes(po,author,body,staff) VALUES(?,?,?,?)", o.Key, a.Name, string(body), a.ID)
			}
		case keeper && old == "Sent" && pending > 0 && c.Action == "Changes approved":
			t.Exec("DELETE FROM order_lines WHERE po=? AND proposed=0", o.Key)
			t.Exec("UPDATE order_lines SET qty=proposed,proposed=NULL WHERE po=? AND proposed IS NOT NULL", o.Key)
			if t.Int("SELECT COUNT(*) FROM order_lines WHERE po=?", o.Key) == 0 {
				t.Exec("UPDATE orders SET status='Cancelled' WHERE code=?", o.Key)
			}
			// The decision is posted to the order chat so the supplier is notified.
			t.Exec("INSERT INTO order_notes(po,author,body,staff) VALUES(?,?,'Approved the changes',?)", o.Key, a.Name, a.ID)
		case keeper && old == "Sent" && pending > 0 && c.Action == "Changes rejected":
			t.Exec("UPDATE order_lines SET proposed=NULL WHERE po=?", o.Key)
			t.Exec("INSERT INTO order_notes(po,author,body,staff) VALUES(?,?,'Rejected the changes',?)", o.Key, a.Name, a.ID)
		case keeper && old == "Partially received" && c.Action == "Remainder closed":
			t.Exec("UPDATE orders SET status='Received' WHERE code=?", o.Key)
		case keeper && old == "Draft" && c.Action == "Sent",
			!keeper && old == "Sent" && pending == 0 && c.Action == "Confirmed",
			!keeper && allowed(old, "Confirmed", "Partially received") && c.Action == "In transit":
			t.Exec("UPDATE orders SET status=? WHERE code=?", c.Action, o.Key)
		default:
			return Invalid
		}
	}
	return t.Err
}
func request(t *Tx, a Actor, c Command) error {
	k, x, b, next := c.Key, c.Ticket, c.Branch, c.Action
	keeper, ph, supplier := a.Role == model.Store, a.Role == model.Pharmacist, a.Role == model.Supplier
	if !code.MatchString(k) || len(k) > 59 {
		return Invalid
	}
	if next == "Request created" || next == "Count submitted" {
		if !keeper && !ph || x.Qty < 0 || x.Qty > 999999 || x.Qty == 0 && x.Type != "Stock count" {
			return Invalid
		}
		switch x.Type {
		case "Refund":
			if !ph {
				return Denied
			}
			if x.Receipt != "" && (t.Int("SELECT COUNT(*) FROM sales WHERE code=? AND branch=? AND refund_of IS NULL", x.Receipt, b) != 1 || t.Int("SELECT COUNT(*) FROM requests WHERE receipt=? AND status<>'Rejected'", x.Receipt) != 0) {
				return Invalid
			}
		case "Stock count", "Price change", "Restock", "Stock transfer", "Write-off", "Return to supplier", "Supplier request":
			if x.Receipt != "" || t.Int("SELECT COUNT(*) FROM batches WHERE code=? AND branch=? AND product=?", x.Batch, b, x.ID) != 1 {
				return Invalid
			}
			n := int(t.Int("SELECT qty FROM batches WHERE code=?", x.Batch))
			if x.Type == "Stock count" && (!keeper || x.CountedFrom == nil || *x.CountedFrom != n) || x.Type == "Price change" && (x.Proposed <= 0 || x.Proposed > 100000000) || allowed(x.Type, "Write-off", "Return to supplier", "Stock transfer") && x.Qty > n {
				return Invalid
			}
		default:
			return Invalid
		}
		t.Exec("INSERT INTO requests(code,branch,kind,product,qty,status,author,batch,counted,receipt,proposed) VALUES(?,?,?,?,?,'Pending',?,NULLIF(?,''),?,NULLIF(?,''),NULLIF(?,0))", k, b, x.Type, x.ID, x.Qty, a.Name, x.Batch, x.CountedFrom, x.Receipt, money(x.Proposed))
		for _, note := range x.Notes {
			t.Exec("INSERT INTO replies(request,body) VALUES(?,?)", k, note)
		}
		return t.Err
	}
	var status, kind, batch, receipt string
	var id, n, base int
	t.One("SELECT status,kind,COALESCE(batch,''),COALESCE(receipt,''),product,qty,COALESCE(counted,-1) FROM requests WHERE code=? AND branch=?", []any{k, b}, &status, &kind, &batch, &receipt, &id, &n, &base)
	if supplier && (kind != "Supplier request" || t.Text("SELECT vendor FROM batches WHERE code=?", batch) != a.Area) {
		return Denied
	}
	if status == "Pending" && next == "Reply added" && len(x.Notes) > 0 {
		note := strings.TrimPrefix(x.Notes[len(x.Notes)-1], a.Name+" · ")
		if !valid(note) {
			return Invalid
		}
		t.Exec("INSERT INTO replies(request,body) VALUES(?,?)", k, a.Name+" · "+note)
		return t.Err
	}
	if status == "Pending" && (supplier || a.Role == model.Manager) && allowed(next, "Approved", "Rejected") {
		if next == "Approved" {
			switch kind {
			case "Refund":
				if receipt != "" {
					if e := refund(t, k, receipt); e != nil {
						return e
					}
				}
			case "Price change":
				t.Exec("UPDATE products SET price=(SELECT proposed FROM requests WHERE code=?) WHERE id=?", k, id)
			case "Restock":
				t.Exec("INSERT INTO orders(code,branch,vendor,status) SELECT ?,branch,vendor,'Draft' FROM batches WHERE code=?", "PO-"+k, batch)
				t.Exec("INSERT INTO order_lines(po,product,qty,price) SELECT ?,id,?,cost FROM products WHERE id=?", "PO-"+k, n, id)
			case "Stock count":
				if t.Int("SELECT qty FROM batches WHERE code=?", batch) != int64(base) {
					return Conflict
				}
				change(t, batch, n-base, kind, k)
			case "Write-off", "Return to supplier":
				if t.Int("SELECT qty FROM batches WHERE code=?", batch) < int64(n) {
					return Invalid
				}
				change(t, batch, -n, kind, k)
			}
		}
	} else if keeper && kind == "Stock transfer" && status == "Approved" && next == "In transit" {
		if t.Int("SELECT COUNT(*) FROM batches WHERE code=? AND expires>CURDATE() AND qty>=?", batch, n) != 1 {
			return Invalid
		}
		change(t, batch, -n, next, k)
	} else if keeper && kind == "Stock transfer" && status == "In transit" && next == "Received" {
		t.Exec("INSERT INTO batches(code,product,branch,vendor,qty,expires,minimum,shelf) SELECT ?,product,1-branch,vendor,0,expires,minimum,COALESCE((SELECT shelf FROM batches WHERE product=? AND branch=? LIMIT 1),shelf) FROM batches WHERE code=?", "TR-"+k, id, 1-b, batch)
		change(t, "TR-"+k, n, next, k)
	} else {
		return Denied
	}
	t.Exec("UPDATE requests SET status=? WHERE code=?", next, k)
	return t.Err
}
