package repository

import (
	"encoding/json"
	"pharmacy/internal/model"
)

func (t *Tx) Sites() map[string]Object {
	sites := map[string]Object{}
	for _, r := range t.Rows("SELECT s.slug,s.revision,s.offline Boffline,s.changed,v.stage,v.content FROM sites s JOIN site_versions v USING(slug) ORDER BY s.created_at,s.slug") {
		k := r["slug"].(string)
		if sites[k] == nil {
			sites[k] = Object{"offline": r["offline"], "revision": r["revision"], "changed": r["changed"]}
		}
		sites[k][r["stage"].(string)] = json.RawMessage(r["content"].(string))
	}
	return sites
}

// Messages lists order messages others wrote that the actor has not read yet:
// a store keeper's branch orders, or a supplier's own sent orders.
func (t *Tx) Messages(a model.Actor) []Object {
	if a.Role != model.Store && a.Role != model.Supplier {
		return []Object{}
	}
	return t.Rows("SELECT n.id,n.po AS `order`,n.author AS `by`,n.body,DATE_FORMAT(n.created_at,'%Y-%m-%d %H:%i') at FROM order_notes n JOIN orders o ON o.code=n.po LEFT JOIN note_reads r ON r.staff=? AND r.po=n.po WHERE COALESCE(n.staff,0)<>? AND n.id>COALESCE(r.last_id,0) AND IF(?,o.vendor=? AND o.status<>'Draft',?=-1 OR o.branch=?) ORDER BY n.id DESC LIMIT 50", a.ID, a.ID, a.Role == model.Supplier, a.Area, a.Branch, a.Branch)
}
func (t *Tx) Workspace(a model.Actor) Object {
	s := Object{}
	for _, k := range []string{"clients", "orders", "sales", "queue", "staff", "tickets", "movements", "log", "stock", "collections", "suppliers", "read", "days", "demand"} {
		s[k] = []any{}
	}
	s["today"] = t.Text("SELECT CURDATE()")
	s["revision"] = t.Int("SELECT revision FROM settings WHERE id=1")
	s["rxIndex"] = t.Int("SELECT rx_index FROM settings WHERE id=1")
	s["actor"] = a
	var branches, branchCodes, tins []string
	for _, r := range t.Rows("SELECT name,tin,code FROM branches ORDER BY id") {
		branches = append(branches, r["name"].(string))
		branchCodes = append(branchCodes, r["code"].(string))
		tins = append(tins, r["tin"].(string))
	}
	s["branches"] = branches
	s["branchCodes"] = branchCodes
	rules := t.Rows("SELECT earn Nearn,redeem Nredeem,configured Bconfigured FROM settings")
	if len(rules) > 0 {
		rules[0]["tins"] = tins
		s["rules"] = rules[0]
	}
	s["products"] = t.Rows("SELECT name,category,CAST(price*100 AS SIGNED) price,CAST(cost*100 AS SIGNED) cost,rx Brx,controlled Bcontrolled,pack,tax,active Bactive,(SELECT JSON_ARRAYAGG(code) FROM codes WHERE product=p.id) Jcodes FROM products p ORDER BY id")
	admin, manager, store, ph, cash, supplier := a.Role == model.Admin, a.Role == model.Manager, a.Role == model.Store, a.Role == model.Pharmacist, a.Role == model.Cashier, a.Role == model.Supplier
	b := a.Branch
	if admin {
		s["staff"] = t.Rows("SELECT id,name,job role,area,active Bactive FROM staff ORDER BY id")
		s["log"] = t.Rows("SELECT action,resource AS `key`,COALESCE(s.name,'System') AS `by`,COALESCE(branch,0) branch,DATE_FORMAT(a.created_at,'%Y-%m-%d %H:%i:%s') time,CONCAT(result,' · ',correlation) details FROM security_events a LEFT JOIN staff s ON s.id=a.staff ORDER BY a.id DESC LIMIT 1500")
		s["sites"] = t.Sites()
		s["backupDate"] = t.Text("SELECT COALESCE((SELECT content->>'$.date' FROM backups WHERE id=1),'')")
	}
	if !supplier && !cash {
		s["suppliers"] = t.Rows("SELECT name,phone,lead_days AS `lead`,active Bactive FROM suppliers ORDER BY created_at,name")
	} else if supplier {
		s["suppliers"] = t.Rows("SELECT name,phone,lead_days AS `lead`,active Bactive FROM suppliers WHERE name=?", a.Area)
	}
	if !supplier {
		s["stock"] = t.Rows("SELECT code AS `key`,product id,branch,qty,DATEDIFF(expires,CURDATE()) days,minimum min,shelf,vendor FROM batches WHERE (?=-1 OR branch=?) ORDER BY created_at DESC,code", b, b)
		if !cash {
			s["movements"] = t.Rows("SELECT m.batch AS `key`,delta AS `change`,balance AS `after`,action,ref,TIME_FORMAT(m.created_at,'%T') AS `at` FROM movements m JOIN batches b ON b.code=m.batch WHERE (?=-1 OR b.branch=?) ORDER BY m.id DESC", b, b)
		}
		read := []string{}
		for _, r := range t.Rows("SELECT batch FROM alert_reads WHERE staff=?", a.ID) {
			read = append(read, r["batch"].(string))
		}
		s["read"] = read
	}
	if supplier {
		// Supplier order lines already contain negotiated prices. Hide retail financials.
		s["products"] = t.Rows("SELECT name FROM products ORDER BY id")
		s["rules"] = Object{"tins": []string{}}
	}
	s["messages"] = t.Messages(a)
	if manager || store || supplier {
		s["orders"] = t.Rows("SELECT code AS `key`,branch,vendor,status,eta,invoice,(SELECT JSON_ARRAYAGG(JSON_OBJECT('id',product,'qty',qty,'unitPrice',price*100,'proposed',proposed,'received',received)) FROM order_lines WHERE po=o.code) Jlines,COALESCE((SELECT JSON_ARRAYAGG(JSON_OBJECT('id',id,'staff',staff,'by',author,'body',body,'at',at)) FROM (SELECT id,staff,author,body,DATE_FORMAT(created_at,'%Y-%m-%d %H:%i') at FROM order_notes WHERE po=o.code ORDER BY id) n),JSON_ARRAY()) Jnotes FROM orders o WHERE (?=-1 OR branch=?) AND (?=0 OR (vendor=? AND status<>'Draft')) ORDER BY created_at DESC,code DESC", b, b, supplier, a.Area)
	}
	if manager || ph || store || supplier {
		s["tickets"] = t.Rows("SELECT code AS `key`,branch,kind type,product id,qty,status,author AS `by`,batch,counted countedFrom,receipt,CAST(proposed*100 AS SIGNED) proposed,COALESCE((SELECT JSON_ARRAYAGG(body) FROM replies WHERE request=r.code),JSON_ARRAY()) Jnotes FROM requests r WHERE (?=-1 OR branch=?) AND (?=0 OR (kind='Supplier request' AND EXISTS(SELECT 1 FROM batches WHERE code=r.batch AND vendor=?))) ORDER BY created_at DESC,code DESC", b, b, supplier, a.Area)
	}
	if ph {
		s["queue"] = t.Rows("SELECT code AS `key`,customer,prescriber,note,status,TIME_FORMAT(created_at,'%H:%i') time,TIMESTAMPDIFF(MINUTE,created_at,NOW()) wait,(SELECT JSON_ARRAYAGG(product) FROM rx_items WHERE rx=p.code) Jitems FROM prescriptions p WHERE status<>'Dispensed' AND (?=-1 OR branch=?) ORDER BY created_at,code", b, b)
	}

	if ph || manager || cash {
		s["clients"] = t.Rows("SELECT name,phone,CAST(credit_limit*100 AS SIGNED) AS `limit`,channel,COALESCE(DATE_FORMAT(due,'%Y-%m-%d'),'') due,note,flagged,reminded lastReminder FROM customers WHERE (?=-1 OR EXISTS(SELECT 1 FROM customer_branches WHERE customer=customers.name AND branch=?)) ORDER BY created_at DESC,name", b, b)
		s["collections"] = t.Rows("SELECT branch,customer,CAST(amount*100 AS SIGNED) amount,method,IF(reference='',NULL,CONCAT('••••',RIGHT(reference,4))) reference,TIME_FORMAT(created_at,'%T') time FROM collections WHERE (?=-1 OR branch=?) ORDER BY id DESC", b, b)
		filter := " WHERE (?=-1 OR branch=?) AND (?=0 OR staff_id=?)"
		args := []any{b, b, cash, a.ID}
		s["sales"] = t.Rows("SELECT code AS `key`,branch,DATEDIFF(CURDATE(),created_at) ago,TIME_FORMAT(created_at,'%H:%i') time,staff,COALESCE(customer,'Walk-in') customer,method,CAST(total*100 AS SIGNED) total,CAST(profit*100 AS SIGNED) profit,CAST(discount*100 AS SIGNED) discount,CAST(vat*100 AS SIGNED) vat,points,rx,prescriber,tin,reviewed Breviewed,refund_of refundOf,(SELECT JSON_ARRAYAGG(JSON_OBJECT('id',product,'qty',qty,'batch',batch,'label',label,'controlled',controlled,'balance',balance,'unitPrice',price*100)) FROM sale_lines WHERE sale=s.code) Jlines,(SELECT JSON_ARRAYAGG(JSON_OBJECT('amount',amount*100,'method',method,'ref',IF(reference IS NULL,NULL,CONCAT('••••',RIGHT(reference,4))))) FROM tenders WHERE sale=s.code) Jtenders,(SELECT CONCAT('••••',RIGHT(MAX(reference),4)) FROM tenders WHERE sale=s.code) ref FROM sales s"+filter+" ORDER BY created_at DESC,code DESC", args...)
		s["days"] = t.Rows("SELECT DATEDIFF(CURDATE(),created_at) ago,branch,COUNT(*) count,CAST(SUM(total)*100 AS SIGNED) total,CAST(SUM(profit)*100 AS SIGNED) profit FROM sales"+filter+" AND created_at>=CURDATE()-INTERVAL 29 DAY GROUP BY ago,branch", args...)
		s["accounts"] = t.Rows("SELECT c.name,CAST(COALESCE(SUM(s.total),0)*100 AS SIGNED) total,COUNT(s.code) count,CAST(COALESCE(SUM((SELECT amount FROM tenders WHERE sale=s.code AND method='Credit')),0)*100-COALESCE((SELECT SUM(amount)*100 FROM collections WHERE customer=c.name AND (?=-1 OR branch=?)),0) AS SIGNED) balance,CAST(COALESCE(SUM(s.points),0) AS SIGNED) points FROM customers c LEFT JOIN sales s ON c.name=s.customer AND (?=-1 OR s.branch=?) WHERE (?=-1 OR EXISTS(SELECT 1 FROM customer_branches WHERE customer=c.name AND branch=?)) GROUP BY c.name", b, b, b, b, b, b)
	}
	if store {
		s["demand"] = t.Rows("SELECT product id,CAST(SUM(qty) AS SIGNED) qty FROM sale_lines l JOIN sales s ON s.code=l.sale WHERE s.branch=? AND s.created_at>=CURDATE()-INTERVAL 29 DAY GROUP BY product", b)
	}
	if cash {
		s["collections"] = []any{}
		for _, c := range s["clients"].([]Object) {
			for _, field := range []string{"phone", "note", "channel", "due", "lastReminder"} {
				delete(c, field)
			}
		}
		for _, r := range s["accounts"].([]Object) {
			delete(r, "total")
			delete(r, "count")
		}
		rows := t.Rows("SELECT CAST(amount*100 AS SIGNED) amount,CAST(opening*100 AS SIGNED) opening,CAST(closing*100 AS SIGNED) closing FROM drawers WHERE staff=? AND created_at>=CURDATE() ORDER BY id DESC LIMIT 1", a.ID)
		if len(rows) > 0 {
			s["drawer"] = rows[0]
		}
	}
	return s
}
