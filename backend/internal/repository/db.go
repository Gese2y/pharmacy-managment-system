package repository

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"pharmacy/internal/model"
	"strings"
)

type Object = map[string]any
type Tx struct {
	*sql.Tx
	BackupKey []byte
	Ctx       context.Context
	Err       error
}

func Begin(ctx context.Context, db *sql.DB) (*Tx, error) {
	tx, e := db.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelRepeatableRead})
	return &Tx{Tx: tx, Ctx: ctx, Err: e}, e
}
func (t *Tx) Exec(q string, args ...any) {
	if t.Err == nil {
		_, t.Err = t.ExecContext(t.Ctx, q, args...)
	}
}
func (t *Tx) One(q string, args []any, dest ...any) {
	if t.Err == nil {
		t.Err = t.QueryRowContext(t.Ctx, q, args...).Scan(dest...)
	}
}
func (t *Tx) Int(q string, args ...any) int64   { var n int64; t.One(q, args, &n); return n }
func (t *Tx) Text(q string, args ...any) string { var s string; t.One(q, args, &s); return s }
func (t *Tx) Rows(q string, args ...any) []Object {
	out := []Object{}
	if t.Err != nil {
		return out
	}
	rows, e := t.QueryContext(t.Ctx, q, args...)
	if e != nil {
		t.Err = fmt.Errorf("%s: %w", q, e)
		return out
	}
	defer rows.Close()
	cols, e := rows.Columns()
	if e != nil {
		t.Err = e
		return out
	}
	for rows.Next() {
		vals := make([]any, len(cols))
		p := make([]any, len(cols))
		for i := range p {
			p[i] = &vals[i]
		}
		if e = rows.Scan(p...); e != nil {
			t.Err = e
			return out
		}
		o := Object{}
		for i, c := range cols {
			v := vals[i]
			if v == nil {
				continue
			}
			if b, ok := v.([]byte); ok {
				v = string(b)
			}
			switch c[0] {
			case 'J':
				if e = json.Unmarshal([]byte(fmt.Sprint(v)), &v); e != nil {
					t.Err = e
					return out
				}
				c = c[1:]
			case 'B':
				v = fmt.Sprint(v) == "1"
				c = c[1:]
			case 'N':
				v = json.Number(fmt.Sprint(v))
				c = c[1:]
			}
			o[c] = v
		}
		out = append(out, o)
	}
	t.Err = rows.Err()
	return out
}
func (t *Tx) Actor(id int) model.Actor {
	a := model.Actor{ID: id, Branch: -1}
	t.One("SELECT name,job,area,COALESCE((SELECT id FROM branches WHERE name=staff.area),-1) FROM staff WHERE id=? AND active=1", []any{id}, &a.Name, &a.Role, &a.Area, &a.Branch)
	if (a.Role == model.Store || a.Role == model.Cashier || a.Role == model.Pharmacist) && a.Branch < 0 {
		a.Name = ""
	}
	if a.Role == model.Supplier {
		a.Branch = -1
		if t.Int("SELECT COUNT(*) FROM suppliers WHERE name=? AND active", a.Area) != 1 {
			a.Name = ""
		}
	}
	return a
}
func (t *Tx) Done() error {
	if t.Err != nil {
		return t.Err
	}
	return t.Commit()
}

var Tables = []string{"settings", "branches", "suppliers", "staff", "products", "codes", "batches", "customers", "customer_branches", "prescriptions", "rx_items", "orders", "order_lines", "sales", "sale_lines", "tenders", "collections", "requests", "replies", "movements", "alert_reads", "drawers", "sites", "site_versions"}

type envelope struct {
	Date   string `json:"date"`
	Sealed string `json:"sealed"`
}

func (t *Tx) cipher() cipher.AEAD {
	var a cipher.AEAD
	b, e := aes.NewCipher(t.BackupKey)
	if e == nil {
		a, e = cipher.NewGCMWithRandomNonce(b)
	}
	if e != nil {
		t.Err = e
	}
	return a
}

type Snapshot struct {
	Event  int64               `json:"event"`
	Date   string              `json:"date"`
	Tables map[string][]Object `json:"tables"`
}

func (t *Tx) Backup() {
	snap := Snapshot{t.Int("SELECT COALESCE(MAX(id),0) FROM security_events"), t.Text("SELECT DATE_FORMAT(NOW(),'%Y-%m-%dT%H:%i:%s+03:00')"), map[string][]Object{}}
	for _, name := range Tables {
		q := "SELECT * FROM " + name
		if name == "sales" {
			q += " ORDER BY refund_of IS NOT NULL"
		}
		snap.Tables[name] = t.Rows(q)
	}
	b, e := json.Marshal(snap)
	if e != nil {
		t.Err = e
		return
	}
	a := t.cipher()
	if t.Err != nil {
		return
	}
	sealed := a.Seal(nil, nil, b, []byte(snap.Date))
	out, e := json.Marshal(envelope{snap.Date, base64.StdEncoding.EncodeToString(sealed)})
	if e != nil {
		t.Err = e
		return
	}
	t.Exec("INSERT INTO backups(id,content) VALUES(1,?) ON DUPLICATE KEY UPDATE content=?", string(out), string(out))
}

var ErrRecovery = errors.New("Restore blocked by subsequent changes. Use supervised recovery.")

func (t *Tx) Restore() {
	raw := t.Text("SELECT content FROM backups WHERE id=1")
	if t.Err != nil {
		return
	}
	var env envelope
	if json.Unmarshal([]byte(raw), &env) != nil || env.Sealed == "" {
		t.Err = errors.New("unprotected snapshot")
		return
	}
	data, e := base64.StdEncoding.DecodeString(env.Sealed)
	if e != nil {
		t.Err = e
		return
	}
	a := t.cipher()
	if t.Err != nil {
		return
	}
	plain, e := a.Open(nil, nil, data, []byte(env.Date))
	if e != nil {
		t.Err = e
		return
	}
	raw = string(plain)
	var snap Snapshot
	decoder := json.NewDecoder(strings.NewReader(raw))
	decoder.UseNumber()
	if decoder.Decode(&snap) != nil || len(snap.Tables) != len(Tables) {
		t.Err = errors.New("bad backup")
		return
	}
	// Online recovery is restricted to reversible configuration changes. Never
	// rewind the ledger, permissions, signed-in accounts or posted inventory.
	if t.Int("SELECT COUNT(*) FROM security_events WHERE id>? AND result='success' AND action NOT IN ('Create backup','Replace backup','Backup export','Website saved','Draft saved','Website offline','Website published','Staff added','Settings saved','Sign in','refresh','logout','Restore backup')", snap.Event) > 0 {
		t.Err = ErrRecovery
		return
	}
	var maxID int64
	for _, r := range snap.Tables["staff"] {
		n, err := r["id"].(json.Number).Int64()
		if err != nil {
			t.Err = err
			return
		}
		maxID = max(maxID, n)
	}
	if maxID < 1 || t.Int("SELECT COUNT(*) FROM credentials WHERE staff>?", maxID) > 0 {
		t.Err = ErrRecovery
		return
	}
	t.Exec("DELETE FROM staff WHERE id>?", maxID)
	t.Exec("UPDATE sessions SET revoked=1 WHERE staff>?", maxID)
	for _, b := range snap.Tables["branches"] {
		t.Exec("UPDATE branches SET tin=? WHERE id=?", b["tin"], b["id"])
	}
	r := snap.Tables["settings"][0]
	t.Exec("UPDATE settings SET earn=?,redeem=?,configured=? WHERE id=1", r["earn"], r["redeem"], r["configured"])
	t.Exec("DELETE FROM sites")
	for _, name := range []string{"sites", "site_versions"} {
		rows := snap.Tables[name]
		if len(rows) == 0 {
			continue
		}
		var cols []string
		for _, c := range t.Rows("SHOW COLUMNS FROM " + name) {
			cols = append(cols, fmt.Sprint(c["Field"]))
		}
		if len(cols) == 0 {
			return
		}
		for start := 0; start < len(rows); start += 150 {
			var values []string
			var args []any
			for _, r := range rows[start:min(start+150, len(rows))] {
				values = append(values, "("+strings.Repeat("?,", len(cols)-1)+"?)")
				for _, c := range cols {
					args = append(args, r[c])
				}
			}
			t.Exec("INSERT INTO "+name+" ("+strings.Join(cols, ",")+") VALUES "+strings.Join(values, ","), args...)
		}
	}
	t.Exec("UPDATE sites SET revision=UNIX_TIMESTAMP(NOW(6))*1000000")
}
