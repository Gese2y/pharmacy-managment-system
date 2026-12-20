package httpapi

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"net/http"
	"pharmacy/internal/repository"
	"pharmacy/internal/service"
	"strconv"
	"strings"
	"time"
)

const access = "pharmacy_session"
const refresh = "pharmacy_refresh"
const prefix = "/api/v1/"

var authError = errors.New("Sign in required")
var replay = errors.New("Expired session")
var limited = errors.New("Too many requests")

func random(n int) string {
	v := make([]byte, n)
	if _, e := rand.Read(v); e != nil {
		panic("entropy unavailable")
	}
	return hex.EncodeToString(v)
}
func digest(value string) []byte { h := sha256.Sum256([]byte(value)); return h[:] }
func cookie(r *http.Request, name string) string {
	if c, e := r.Cookie(name); e == nil {
		return c.Value
	}
	return ""
}
func (s Server) identity(r *http.Request, t *repository.Tx) int {
	claims := &jwt.RegisteredClaims{}
	tok, e := jwt.ParseWithClaims(cookie(r, access), claims, func(_ *jwt.Token) (any, error) { return s.Secret, nil }, jwt.WithValidMethods([]string{"HS256"}), jwt.WithExpirationRequired(), jwt.WithIssuer("pharmacy"), jwt.WithAudience("dashboard"))
	if e != nil || !tok.Valid || claims.ID == "" {
		return 0
	}
	id, e := strconv.Atoi(claims.Subject)
	if e != nil || id <= 0 {
		return 0
	}
	if t.Int("SELECT COUNT(*) FROM sessions WHERE staff=? AND family=? AND revoked=0 AND consumed=0 AND expires>NOW()", id, claims.ID) != 1 {
		return 0
	}
	return id
}
func (s Server) set(w http.ResponseWriter, name, value string, expires time.Time) {
	http.SetCookie(w, &http.Cookie{Name: name, Value: value, Path: "/", Expires: expires, Secure: !s.Local, HttpOnly: true, SameSite: http.SameSiteStrictMode})
}
func (s Server) clear(w http.ResponseWriter) {
	for _, name := range []string{access, refresh} {
		s.set(w, name, "", time.Unix(1, 0))
	}
}
func (s Server) issue(w http.ResponseWriter, t *repository.Tx, id int, family string, until time.Time) (any, error) {
	a := t.Actor(id)
	if a.Name == "" {
		return nil, authError
	}
	expires := time.Now().Add(10 * time.Minute)
	token, e := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.RegisteredClaims{Issuer: "pharmacy", Audience: jwt.ClaimStrings{"dashboard"}, Subject: strconv.Itoa(id), ID: family, ExpiresAt: jwt.NewNumericDate(expires)}).SignedString(s.Secret)
	if e != nil {
		return nil, e
	}
	raw := random(32)
	t.Exec("INSERT INTO sessions(digest,family,staff,expires) VALUES(?,?,?,FROM_UNIXTIME(?))", digest(raw), family, id, until.Unix())
	if t.Err != nil {
		return nil, t.Err
	}
	s.set(w, access, token, expires)
	s.set(w, refresh, raw, until)
	return a, nil
}

var dummy, _ = bcrypt.GenerateFromPassword([]byte(random(24)), 12)

func verify(t *repository.Tx, id int, pw string) bool {
	rows := t.Rows("SELECT password_hash FROM credentials WHERE staff=? FOR SHARE", id)
	hash := dummy
	if len(rows) == 1 {
		hash = []byte(rows[0]["password_hash"].(string))
	}
	return bcrypt.CompareHashAndPassword(hash, []byte(pw)) == nil && len(rows) == 1
}
func (s Server) login(w http.ResponseWriter, r *http.Request, t *repository.Tx, ev *event) (any, error) {
	var input struct {
		ID             int
		Password, Role string
	}
	if decode(r, &input) != nil {
		return nil, service.Invalid
	}
	id := input.ID
	if s.Dev && input.Role != "" {
		id = int(t.Int("SELECT COALESCE(MIN(id),0) FROM staff WHERE job=? AND active", input.Role))
	} else {
		if input.Role != "" || id <= 0 || id > 2147483647 {
			return nil, authError
		}
		ev.staff = id
		if !s.rate.allow("account:"+strconv.Itoa(id), 6) {
			return nil, limited
		}
		if len(input.Password) > 72 || !verify(t, id, input.Password) {
			return nil, authError
		}
	}
	if id <= 0 {
		return nil, authError
	}
	ev.staff = id
	if v := cookie(r, refresh); v != "" {
		t.Exec("UPDATE sessions a JOIN sessions b ON a.family=b.family SET a.revoked=1 WHERE b.digest=?", digest(v))
	}
	t.Exec("DELETE FROM sessions WHERE expires<NOW() LIMIT 100")
	return s.issue(w, t, id, random(16), time.Now().Add(8*time.Hour))
}
func (s Server) rotate(w http.ResponseWriter, r *http.Request, t *repository.Tx, ev *event, logout bool) (any, error) {
	var empty struct{}
	if decode(r, &empty) != nil {
		return nil, service.Invalid
	}
	raw := cookie(r, refresh)
	rows := t.Rows("SELECT family,staff,consumed Bused,revoked Bdisabled,CAST(UNIX_TIMESTAMP(expires) AS SIGNED) untilTime FROM sessions WHERE digest=? AND expires>NOW() FOR UPDATE", digest(raw))
	if len(rows) != 1 {
		if logout {
			s.clear(w)
			return true, nil
		}
		return nil, authError
	}
	row := rows[0]
	family := row["family"].(string)
	id := int(row["staff"].(int64))
	ev.staff = id
	if logout || row["used"].(bool) || row["disabled"].(bool) {
		t.Exec("UPDATE sessions SET revoked=1 WHERE family=?", family)
		s.clear(w)
		if logout {
			return true, nil
		}
		ev.action = "Refresh replay"
		return nil, replay
	}
	t.Exec("UPDATE sessions SET consumed=1 WHERE digest=?", digest(raw))
	return s.issue(w, t, id, family, time.Unix(row["untilTime"].(int64), 0))
}
func (s Server) password(w http.ResponseWriter, r *http.Request, t *repository.Tx, id int) (any, error) {
	var input struct{ Current, Password string }
	if decode(r, &input) != nil || len(input.Password) > 72 || len(strings.TrimSpace(input.Password)) < 14 || input.Password == input.Current {
		return nil, service.Invalid
	}
	if !s.rate.allow(fmt.Sprint("change:", id), 5) {
		return nil, limited
	}
	if !verify(t, id, input.Current) {
		return nil, authError
	}
	hash, e := bcrypt.GenerateFromPassword([]byte(input.Password), 12)
	if e != nil {
		return nil, e
	}
	t.Exec("UPDATE credentials SET password_hash=? WHERE staff=?", hash, id)
	t.Exec("UPDATE sessions SET revoked=1 WHERE staff=?", id)
	s.clear(w)
	return true, t.Err
}
