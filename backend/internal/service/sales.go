package service

import (
	"math/big"
	"pharmacy/internal/model"
)

func checkout(t *Tx, a Actor, c Command) error {
	s, b, k := c.Sale, c.Branch, c.Key
	if !code.MatchString(k) || len(s.Lines) == 0 || len(s.Lines) > 500 || !valid(s.Customer) {
		return Invalid
	}
	qty := map[int]int{}
	for _, l := range s.Lines {
		if l.Qty <= 0 || l.Qty > 999999 {
			return Invalid
		}
		qty[l.ID] += l.Qty
	}
	var gross, cost, taxable, available, limit, rate, earn, spent, points int64
	flag := -1
	if s.Customer != "Walk-in" {
		if !customerAccess(t, s.Customer, b) {
			return Denied
		}
		t.One("SELECT COALESCE(flagged,-1),CAST(credit_limit*100 AS SIGNED) FROM customers WHERE name=?", []any{s.Customer}, &flag, &limit)
		available = t.Int("SELECT COALESCE(SUM(points),0) FROM sales WHERE customer=? AND branch=?", s.Customer, b)
		t.One("SELECT CAST(earn*100 AS SIGNED),CAST(redeem*100 AS SIGNED) FROM settings WHERE id=1", nil, &earn, &rate)
		if earn <= 0 || rate <= 0 {
			return Invalid
		}
	}
	queued := s.Rx != "" && s.Rx != "RX-"+k
	if queued {
		if a.Role != model.Pharmacist || t.Int("SELECT COUNT(*) FROM prescriptions WHERE code=? AND branch=? AND customer=? AND status='Ready'", s.Rx, b, s.Customer) != 1 {
			return Invalid
		}
		for _, v := range t.Rows("SELECT product FROM rx_items WHERE rx=?", s.Rx) {
			if qty[int(v["product"].(int64))] == 0 {
				return Invalid
			}
		}
		t.Exec("UPDATE prescriptions SET status='Dispensed' WHERE code=?", s.Rx)
	}
	for id, n := range qty {
		var price, unit int64
		var tax int
		var rx, controlled bool
		t.One("SELECT CAST(price*100 AS SIGNED),CAST(cost*100 AS SIGNED),tax,rx,controlled FROM products WHERE id=? AND active", []any{id}, &price, &unit, &tax, &rx, &controlled)
		if t.Err != nil || n > 999999 || flag == id && !s.Reviewed {
			return Invalid
		}
		if rx || controlled {
			if a.Role != model.Pharmacist || s.Customer == "Walk-in" || s.Rx == "" || controlled && !valid(s.Prescriber) || queued && t.Int("SELECT COUNT(*) FROM rx_items WHERE rx=? AND product=?", s.Rx, id) != 1 {
				return Invalid
			}
		}
		gross += price * int64(n)
		cost += unit * int64(n)
		if tax == 15 {
			taxable += price * int64(n)
		}
	}
	if s.Discount != 0 && rate > 0 {
		spent = max(0, min(available, (gross-1)/rate))
	}
	total := gross - spent*rate
	if total < 1 || total != s.Total || s.Discount != spent*rate {
		return Invalid
	}
	if earn > 0 {
		points = total/earn - spent
	}
	if s.Method == "Credit" && (s.Customer == "Walk-in" || total+credit(t, s.Customer, b) > limit) {
		return Invalid
	}
	split := s.Method == "Split payment"
	if split && (len(s.Tenders) != 2 || s.Tenders[0].Method != "Cash") || !split && (len(s.Tenders) != 1 || s.Tenders[0].Method != s.Method) {
		return Invalid
	}
	// Round inclusive VAT once, after prorating the discount.
	numerator := new(big.Int).Mul(big.NewInt(taxable*15), big.NewInt(total))
	vat := numerator.Add(numerator, big.NewInt(gross*115/2)).Quo(numerator, big.NewInt(gross*115)).Int64()
	t.Exec("INSERT INTO sales(code,branch,staff,staff_id,customer,method,total,profit,vat,discount,points,rx,prescriber,reviewed,tin) SELECT ?,?,?,?,NULLIF(?,'Walk-in'),?,?,?,?,?,?,NULLIF(?,''),NULLIF(?,''),?,tin FROM branches WHERE id=?", k, b, a.Name, a.ID, s.Customer, s.Method, money(total), money(total-cost), money(vat), money(s.Discount), points, s.Rx, s.Prescriber, s.Reviewed, b)
	paid := int64(0)
	for _, p := range s.Tenders {
		if !allowed(p.Method, "Cash", "Telebirr", "Card", "Bank transfer", "Credit", "CBE Birr") || split && p.Method == "Credit" || p.Amount <= 0 || p.Amount > total || allowed(p.Method, "Telebirr", "Bank transfer", "CBE Birr") && !valid(p.Ref) {
			return Invalid
		}
		if valid(p.Ref) {
			reserveRef(t, p.Method, p.Ref)
		}
		paid += p.Amount
		t.Exec("INSERT INTO tenders(sale,method,amount,reference) VALUES(?,?,?,NULLIF(?,''))", k, p.Method, money(p.Amount), p.Ref)
	}
	if paid != total {
		return Invalid
	}
	for id, left := range qty {
		for _, row := range t.Rows("SELECT code,qty FROM batches WHERE branch=? AND product=? AND qty>0 AND expires>CURDATE() ORDER BY expires,code FOR UPDATE", b, id) {
			batch := row["code"].(string)
			n := min(left, int(row["qty"].(int64)))
			change(t, batch, -n, "Sale recorded", k)
			t.Exec("INSERT INTO sale_lines(sale,product,batch,qty,price,label,controlled,balance) SELECT ?,p.id,b.code,?,p.price,p.name,p.controlled,b.qty FROM products p JOIN batches b ON b.product=p.id WHERE b.code=?", k, n, batch)
			left -= n
			if left == 0 {
				break
			}
		}
		if left != 0 {
			return Invalid
		}
	}
	return t.Err
}
func refund(t *Tx, k, receipt string) error {
	key := "REF-" + k
	if t.Int("SELECT COUNT(*) FROM sales WHERE code=? AND refund_of IS NULL AND NOT EXISTS(SELECT 1 FROM sales WHERE refund_of=?)", receipt, receipt) != 1 {
		return Invalid
	}
	t.Exec("INSERT INTO sales(code,branch,staff,staff_id,customer,method,total,profit,vat,discount,points,rx,prescriber,reviewed,tin,refund_of) SELECT ?,branch,staff,staff_id,customer,method,-total,-profit,-vat,-discount,-points,rx,prescriber,reviewed,tin,code FROM sales WHERE code=?", key, receipt)
	t.Exec("INSERT INTO tenders(sale,method,amount,reference) SELECT ?,method,-amount,reference FROM tenders WHERE sale=?", key, receipt)
	for _, v := range t.Rows("SELECT batch,qty FROM sale_lines WHERE sale=?", receipt) {
		batch, ok := v["batch"].(string)
		if !ok {
			return Invalid
		}
		change(t, batch, int(v["qty"].(int64)), "Refund", key)
	}
	t.Exec("INSERT INTO sale_lines(sale,product,batch,qty,price,label,controlled,balance) SELECT ?,l.product,batch,-l.qty,price,label,controlled,b.balance FROM sale_lines l JOIN (SELECT code,qty balance FROM batches)b ON l.batch=b.code WHERE sale=?", key, receipt)
	return t.Err
}
