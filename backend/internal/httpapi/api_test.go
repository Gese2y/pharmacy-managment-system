package httpapi

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"github.com/go-sql-driver/mysql"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"net/http"
	"net/http/httptest"
	"os"
	"pharmacy/internal/model"
	"pharmacy/internal/repository"
	"pharmacy/internal/service"
	"strings"
	"testing"
	"time"
)

// Uses a seeded, disposable database. Service mutation tests never commit.
func fixture(t *testing.T) *sql.DB {
	t.Helper()
	dsn := os.Getenv("TEST_MYSQL_DSN")
	if dsn == "" {
		t.Skip("set TEST_MYSQL_DSN to use the MySQL integration fixture")
	}
	cfg, err := mysql.ParseDSN(dsn)
	if err != nil || cfg.DBName != "gelead_test" {
		t.Fatal("expected gelead_test")
	}
	db, err := sql.Open("mysql", dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}
func TestSessions(t *testing.T) {
	db := fixture(t)
	var id int
	if err := db.QueryRow("SELECT id FROM staff WHERE job='Cashier' LIMIT 1").Scan(&id); err != nil {
		t.Fatal(err)
	}
	pw := random(16)
	hash, err := bcrypt.GenerateFromPassword([]byte(pw), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec("INSERT INTO credentials(staff,password_hash) VALUES(?,?) ON DUPLICATE KEY UPDATE password_hash=?", id, hash, hash); err != nil {
		t.Fatal(err)
	}
	origin := "https://example.org"
	server := Server{DB: db, Secret: digest(random(32)), BackupKey: digest(random(32)), Origins: map[string]bool{origin: true}}
	routes := server.Routes()
	call := func(method, path, body, source string, cookie *http.Cookie, status int) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, origin+prefix+path, strings.NewReader(body))
		req.Header.Set("X-Pharmacy", "1")
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Origin", source)
		if cookie != nil {
			req.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		routes.ServeHTTP(w, req)
		if w.Code != status || w.Header().Get("X-Request-ID") == "" {
			t.Fatalf("%s got %d want %d", path, w.Code, status)
		}
		return w
	}
	creds := fmt.Sprintf(`{"id":%d,"password":"%s"}`, id, pw)
	call("GET", "workspace", "", origin, nil, 401)
	call("POST", "session", creds, "https://other.invalid", nil, 403)
	call("POST", "session", `{"role":"System admin"}`, origin, nil, 401)
	call("POST", "session", `{"unexpected":true}`, origin, nil, 422)
	call("POST", "session", `{"id":1,"ID":2}`, origin, nil, 422)
	auth := call("POST", "session", creds, origin, nil, 200)
	cookie := auth.Result().Cookies()[0]
	rc := auth.Result().Cookies()[1]
	for _, c := range []*http.Cookie{cookie, rc} {
		if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteStrictMode {
			t.Fatal("cookie policy")
		}
	}
	call("GET", "sites", "", origin, cookie, 403)
	call("GET", "backup", "", origin, cookie, 403)
	cmd := fmt.Sprintf(`{"actorID":%d,"action":"Staff added","revision":0,"branch":1,"key":"staff"}`, id)
	call("POST", "staff", cmd, origin, cookie, 403)
	call("POST", "sales", cmd[:len(cmd)-1]+`,"staff":{}}`, origin, cookie, 422)
	call("POST", "sales", strings.Replace(cmd, `"branch":1`, `"branch":0`, 1), origin, cookie, 403)
	call("POST", "session", strings.Repeat("x", 524289), origin, nil, 413)
	data := call("GET", "workspace", "", origin, cookie, 200)
	if strings.Contains(data.Body.String(), "password_hash") || strings.Contains(data.Body.String(), pw) || strings.Contains(data.Body.String(), `"phone":`) {
		t.Fatal("oversharing")
	}
	var w struct {
		Actor model.Actor
		Sales []struct {
			Staff  string
			Branch int
		}
	}
	if json.Unmarshal(data.Body.Bytes(), &w) != nil || w.Actor.Role != model.Cashier || len(w.Sales) == 0 {
		t.Fatal("bad projection")
	}
	for _, r := range w.Sales {
		if r.Staff != w.Actor.Name || r.Branch != 1 {
			t.Fatal("scope violation")
		}
	}
	expired, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.RegisteredClaims{ExpiresAt: jwt.NewNumericDate(time.Now().Add(-time.Minute)), Subject: fmt.Sprint(id), Issuer: "pharmacy", Audience: jwt.ClaimStrings{"dashboard"}}).SignedString(server.Secret)
	call("GET", "me", "", origin, &http.Cookie{Name: access, Value: expired}, 401)
	newCookies := call("POST", "refresh", "{}", origin, rc, 200).Result().Cookies()
	call("GET", "me", "", origin, newCookies[0], 200)
	call("POST", "refresh", "{}", origin, rc, 401)
	call("GET", "me", "", origin, newCookies[0], 401)
	login := call("POST", "session", creds, origin, nil, 200).Result().Cookies()
	call("POST", "logout", "{}", origin, login[1], 200)
	call("GET", "me", "", origin, login[0], 401)
	login = call("POST", "session", creds, origin, nil, 200).Result().Cookies()
	newPW := random(16)
	call("POST", "password", fmt.Sprintf(`{"current":"%s","password":"%s"}`, pw, newPW), origin, login[0], 200)
	call("GET", "me", "", origin, login[0], 401)
	active := call("POST", "session", strings.Replace(creds, pw, newPW, 1), origin, nil, 200).Result().Cookies()[0]
	for i := 0; i < 2; i++ {
		call("POST", "session", creds, origin, nil, 401)
	}
	call("POST", "session", creds, origin, nil, 429)
	call("GET", "public/birhan", "", origin, nil, 404)
	if _, err = db.Exec("UPDATE staff SET active=0 WHERE id=?", id); err != nil {
		t.Fatal(err)
	}
	defer db.Exec("UPDATE staff SET active=1 WHERE id=?", id)
	call("GET", "workspace", "", origin, active, 401)
}
func TestSaleIntegrity(t *testing.T) {
	db := fixture(t)
	for _, tc := range []struct {
		name     string
		qty      int
		total    int64
		expected error
	}{{"forged price", 1, 1, service.Invalid}, {"overdraw", 999999, 999999 * 18500, service.Invalid}, {"valid", 1, 18500, nil}} {
		t.Run(tc.name, func(t *testing.T) {
			tr, err := repository.Begin(t.Context(), db)
			if err != nil {
				t.Fatal(err)
			}
			defer tr.Rollback()
			a := tr.Actor(int(tr.Int("SELECT MIN(id) FROM staff WHERE job='Pharmacist'")))
			batch := tr.Text("SELECT code FROM batches WHERE product=0 AND branch=0 AND expires>CURDATE() AND qty>0 ORDER BY expires,code LIMIT 1")
			count := func() int64 { return tr.Int("SELECT qty FROM batches WHERE code=?", batch) }
			before := count()
			cmd := model.Command{Action: "Sale recorded", Key: "SL-test", ActorID: a.ID, Revision: tr.Int("SELECT revision FROM settings"), Sale: model.Sale{Customer: "Walk-in", Method: "Cash", Total: tc.total, Lines: []model.Line{{ID: 0, Qty: tc.qty, UnitPrice: 1, Batch: "wrong"}}, Tenders: []model.Tender{{Method: "Cash", Amount: tc.total}}}}
			if err = service.Apply(tr, a, "sales", cmd); err != tc.expected || tr.Err != nil {
				t.Fatalf("got %v, db %v", err, tr.Err)
			}
			if err == nil {
				if count() != before-1 || tr.Int("SELECT CAST(price*100 AS SIGNED) FROM sale_lines WHERE sale='SL-test'") != 18500 {
					t.Fatal("allocation or price")
				}
				if service.Apply(tr, a, "sales", cmd) != service.Conflict {
					t.Fatal("accepted replay")
				}
			}
			if err = tr.Rollback(); err != nil {
				t.Fatal(err)
			}
			var n int
			if err = db.QueryRow("SELECT COUNT(*) FROM sales WHERE code='SL-test'").Scan(&n); err != nil || n != 0 {
				t.Fatal("partial commit", err)
			}
		})
	}
}
