package httpapi

import (
	"compress/gzip"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"github.com/go-sql-driver/mysql"
	"log"
	"net/http"
	"pharmacy/internal/model"
	"pharmacy/internal/repository"
	"pharmacy/internal/service"
	"strconv"
	"strings"
	"time"
)

type Server struct {
	DB                *sql.DB
	Secret, BackupKey []byte
	Local, Dev        bool
	Origins           map[string]bool
	rate              *limiter
}
type event struct {
	staff, branch                 int
	action, resource, correlation string
}

const eventSQL = "INSERT INTO security_events(staff,branch,action,resource,correlation,result) VALUES(NULLIF(?,0),NULLIF(?,-1),?,?,?,?)"

func (s Server) failure(ev event) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if _, err := s.DB.ExecContext(ctx, eventSQL, ev.staff, ev.branch, ev.action, ev.resource, ev.correlation, "denied"); err != nil {
		log.Print("Audit unavailable request=", ev.correlation)
	}
}
func (s Server) Routes() http.Handler {
	s.rate = &limiter{}
	mux := http.NewServeMux()
	for _, route := range []string{"GET /api/v1/public/{slug}", "GET /api/v1/me", "GET /api/v1/workspace", "GET /api/v1/messages", "GET /api/v1/backup", "GET /api/v1/sites", "PUT /api/v1/sites/{slug}", "POST /api/v1/{resource}"} {
		mux.HandleFunc(route, s.handle)
	}
	return s.guard(mux)
}
func (s Server) execute(w http.ResponseWriter, r *http.Request, t *repository.Tx, ev *event) (any, error) {
	path := strings.TrimPrefix(r.URL.Path, prefix)
	if strings.HasPrefix(path, "public/") {
		rows := t.Rows("SELECT content Jpublished FROM sites JOIN site_versions USING(slug) WHERE slug=? AND offline=0 AND stage='published'", r.PathValue("slug"))
		if len(rows) == 0 {
			return nil, sql.ErrNoRows
		}
		return rows[0], nil
	}
	write := r.Method == "POST" || r.Method == "PUT"
	if write && path != "session" {
		t.Int("SELECT revision FROM settings WHERE id=1 FOR UPDATE")
	}
	if r.Method == "POST" {
		switch path {
		case "session":
			ev.action = "Sign in"
			return s.login(w, r, t, ev)
		case "refresh", "logout":
			ev.action = path
			return s.rotate(w, r, t, ev, path == "logout")
		}
	}
	id := s.identity(r, t)
	if id == 0 {
		return nil, authError
	}
	a := t.Actor(id)
	if a.Name == "" {
		return nil, authError
	}
	ev.staff = id
	ev.branch = a.Branch
	if path == "messages" {
		return s.messages(r, t, a, write, ev)
	}
	if !write {
		switch path {
		case "me":
			return map[string]any{"id": id, "profiles": s.Dev}, nil
		case "workspace":
			v := t.Workspace(a)
			v["profiles"] = s.Dev
			return v, t.Err
		}
		if a.Role != model.Admin {
			return nil, service.Denied
		}
		if path == "sites" {
			return t.Sites(), nil
		}
		ev.action = "Backup export"
		w.Header().Set("Content-Disposition", "attachment; filename=pharmacy-backup.enc.json")
		return json.RawMessage(t.Text("SELECT content FROM backups WHERE id=1 AND JSON_CONTAINS_PATH(content,'one','$.sealed')")), t.Err
	}
	if path == "password" {
		ev.action = "Password change"
		return s.password(w, r, t, id)
	}
	if r.Method == "PUT" {
		if a.Role != model.Admin {
			return nil, service.Denied
		}
		var site model.Site
		if e := decode(r, &site); e != nil {
			return nil, e
		}
		ev.resource = "site/" + r.PathValue("slug")
		ev.action = "Website saved"
		if len(site.Draft) > 0 {
			ev.action = "Draft saved"
		} else if site.Offline {
			ev.action = "Website offline"
		} else {
			ev.action = "Website published"
		}
		return true, service.SaveSite(t, a, r.PathValue("slug"), site)
	}
	var c model.Command
	if e := decode(r, &c); e != nil {
		return nil, e
	}
	if c.Action == "" || len(c.Key) > 500 {
		return nil, service.Invalid
	}
	t.BackupKey = s.BackupKey
	if e := service.Apply(t, a, path, c); e != nil {
		return nil, e
	}
	ev.action = c.Action
	ev.branch = c.Branch
	ev.resource = path
	switch path {
	case "staff":
		ev.resource += "/" + strconv.Itoa(c.Staff.ID)
		if c.Action == "Staff added" {
			ev.resource = "staff/" + strconv.FormatInt(t.Int("SELECT LAST_INSERT_ID()"), 10)
		}
	case "sales", "requests", "prescriptions", "orders", "receiving", "customers", "suppliers", "collections":
		ev.resource += "/" + fmt.Sprintf("%x", digest(c.Key)[:10])
	case "products":
		ev.resource += "/" + strconv.Itoa(c.Index)
	}
	return true, t.Err
}
func (s Server) handle(w http.ResponseWriter, r *http.Request) {
	ev := event{correlation: w.Header().Get("X-Request-ID"), action: r.Method, resource: r.Pattern, branch: -1}
	defer func() {
		if recover() != nil {
			log.Print("Request failed id=", ev.correlation)
			fail(w, 500, "Request failed")
		}
	}()
	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	t, e := repository.Begin(ctx, s.DB)
	if e != nil {
		fail(w, 503, "Service unavailable")
		return
	}
	defer t.Rollback()
	result, e := s.execute(w, r, t, &ev)
	if t.Err != nil && e != authError {
		e = t.Err
	}
	if e == nil || e == replay {
		if r.Method == "POST" || r.Method == "PUT" || ev.action == "Backup export" {
			status := "success"
			if e == replay {
				status = "denied"
			}
			t.Exec(eventSQL, ev.staff, ev.branch, ev.action, ev.resource, ev.correlation, status)
		}
		if err := t.Done(); err != nil {
			e = err
		}
	}
	if e != nil {
		t.Rollback()
		if e != replay {
			w.Header().Del("Set-Cookie")
		}
		if errors.Is(e, context.Canceled) {
			return
		}
		if e != replay && !strings.HasPrefix(r.URL.Path, prefix+"public/") {
			s.failure(ev)
		}
		var dbErr *mysql.MySQLError
		var size *http.MaxBytesError
		switch {
		case errors.Is(e, authError) || e == replay:
			fail(w, 401, authError.Error())
		case errors.Is(e, sql.ErrNoRows):
			fail(w, 404, "Record unavailable")
		case e == limited:
			fail(w, 429, e.Error())
		case errors.As(e, &size):
			fail(w, 413, "Request too large")
		case e == service.Denied:
			fail(w, 403, e.Error())
		case e == service.Invalid:
			fail(w, 422, e.Error())
		case e == repository.ErrRecovery:
			fail(w, 409, e.Error())
		case e == service.Conflict:
			fail(w, 409, e.Error())
		case errors.As(e, &dbErr) && dbErr.Number == 1062:
			fail(w, 409, "Duplicate record")
		case errors.As(e, &dbErr) && (dbErr.Number == 1452 || dbErr.Number == 1406 || dbErr.Number == 1292):
			fail(w, 422, "Check fields and references")
		default:
			log.Print("Operation failed id=", ev.correlation)
			fail(w, 500, "Unable to complete request")
		}
		return
	}
	if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") && r.Method == "GET" {
		w.Header().Set("Content-Encoding", "gzip")
		gz, _ := gzip.NewWriterLevel(w, gzip.BestSpeed)
		defer gz.Close()
		json.NewEncoder(gz).Encode(result)
		return
	}
	json.NewEncoder(w).Encode(result)
}
func fail(w http.ResponseWriter, status int, message string) {
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]string{"error": message})
}

// messages lists unread order messages, or marks one order's messages read.
// Reading changes no shared business data, so it skips the revision bump.
func (s Server) messages(r *http.Request, t *repository.Tx, a model.Actor, write bool, ev *event) (any, error) {
	if !write {
		return t.Messages(a), t.Err
	}
	var m struct{ Order string }
	if e := decode(r, &m); e != nil {
		return nil, e
	}
	if a.Role != model.Store && a.Role != model.Supplier {
		return nil, service.Denied
	}
	if t.Int("SELECT COUNT(*) FROM orders WHERE code=? AND status<>'Draft' AND IF(?,vendor=?,?=-1 OR branch=?)", m.Order, a.Role == model.Supplier, a.Area, a.Branch, a.Branch) != 1 {
		return nil, service.Invalid
	}
	ev.action = "Messages read"
	ev.resource = "orders/" + fmt.Sprintf("%x", digest(m.Order)[:10])
	t.Exec("INSERT INTO note_reads(staff,po,last_id) SELECT ?,?,x.m FROM (SELECT MAX(id) m FROM order_notes WHERE po=?) x WHERE x.m IS NOT NULL ON DUPLICATE KEY UPDATE last_id=GREATEST(note_reads.last_id,x.m)", a.ID, m.Order, m.Order)
	return true, t.Err
}
