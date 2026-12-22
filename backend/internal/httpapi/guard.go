package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"log"
	"mime"
	"net"
	"net/http"
	"pharmacy/internal/model"
	"pharmacy/internal/service"
	"strings"
	"sync"
	"time"
)

type limiter struct {
	sync.Mutex
	until  time.Time
	counts map[string]int
}

func (l *limiter) allow(key string, max int) bool {
	l.Lock()
	defer l.Unlock()
	if time.Now().After(l.until) {
		l.until = time.Now().Add(time.Minute)
		l.counts = map[string]int{}
	}
	if len(l.counts) >= 10000 {
		return false
	}
	l.counts[key]++
	return l.counts[key] <= max
}
func (s Server) guard(next http.Handler) http.Handler {
	slots := make(chan struct{}, 20)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Request-ID", random(16))
		h.Set("Cache-Control", "no-store")
		h.Set("Content-Type", "application/json")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		h.Set("X-Frame-Options", "DENY")
		if !s.Local {
			h.Set("Strict-Transport-Security", "max-age=31536000")
		}
		host, _, _ := net.SplitHostPort(r.RemoteAddr)
		loginLimit := 40
		if s.Dev {
			loginLimit = 120
		}
		if !s.rate.allow("ip:"+host, 600) || r.URL.Path == prefix+"session" && !s.rate.allow("login:"+host, loginLimit) {
			log.Print("Rate limited request=", h.Get("X-Request-ID"))
			fail(w, 429, limited.Error())
			return
		}
		origin := r.Header.Get("Origin")
		h.Add("Vary", "Origin")
		if origin != "" && !s.Origins[origin] || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			s.reject(w, "Origin denied")
			return
		}
		if origin != "" {
			h.Set("Access-Control-Allow-Origin", origin)
			h.Set("Access-Control-Allow-Credentials", "true")
		}
		if r.Method == "OPTIONS" {
			h.Set("Access-Control-Allow-Methods", "GET, POST, PUT")
			h.Set("Access-Control-Allow-Headers", "Content-Type, X-Pharmacy")
			w.WriteHeader(204)
			return
		}
		if r.Method != "GET" && r.Method != "HEAD" {
			kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
			if r.Header.Get("X-Pharmacy") != "1" || kind != "application/json" || origin == "" {
				s.reject(w, "CSRF check")
				return
			}
			limit := int64(512 << 10)
			if r.Method == "PUT" {
				limit = 28 << 20
			}
			if r.ContentLength > limit {
				fail(w, 413, "Request too large")
				return
			}
			r.Body = http.MaxBytesReader(w, r.Body, limit)
		}
		select {
		case slots <- struct{}{}:
			defer func() { <-slots }()
		default:
			fail(w, 429, limited.Error())
			return
		}
		next.ServeHTTP(w, r)
	})
}
func (s Server) reject(w http.ResponseWriter, action string) {
	s.failure(event{correlation: w.Header().Get("X-Request-ID"), action: action, resource: "api", branch: -1})
	fail(w, 403, "Invalid request")
}

// Reject ambiguous JSON, including case variants accepted by encoding/json.
func uniqueKeys(dec *json.Decoder, depth int) bool {
	if depth > 24 {
		return false
	}
	token, err := dec.Token()
	if err != nil {
		return false
	}
	delim, ok := token.(json.Delim)
	if !ok {
		return true
	}
	seen := map[string]bool{}
	for dec.More() {
		if delim == '{' {
			v, e := dec.Token()
			key, ok := v.(string)
			if !ok || e != nil {
				return false
			}
			key = strings.ToLower(key)
			if seen[key] || key == "" {
				return false
			}
			seen[key] = true
		}
		if !uniqueKeys(dec, depth+1) {
			return false
		}
	}
	_, err = dec.Token()
	return err == nil
}
func decode(r *http.Request, dst any) error {
	raw, e := io.ReadAll(r.Body)
	if e != nil {
		return e
	}
	if !json.Valid(raw) || !uniqueKeys(json.NewDecoder(bytes.NewReader(raw)), 0) || !bytes.HasPrefix(bytes.TrimSpace(raw), []byte("{")) {
		return service.Invalid
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if dec.Decode(dst) != nil {
		return service.Invalid
	}
	if _, ok := dst.(*model.Command); ok {
		fields := map[string]json.RawMessage{}
		if json.Unmarshal(raw, &fields) != nil {
			return service.Invalid
		}
		resource := r.PathValue("resource")
		permitted := map[string]string{"products": "products stock index", "orders": "orders details", "receiving": "orders stock details", "sales": "sale", "staff": "staff", "settings": "rules", "suppliers": "vendor", "customers": "customer", "collections": "payment", "prescriptions": "rx", "alerts": "read", "requests": "ticket", "drawer": "amount"}
		for key := range fields {
			if !strings.Contains(" actorID revision branch key action "+permitted[resource]+" ", " "+key+" ") || strings.Contains(key, " ") {
				return service.Invalid
			}
		}
		for _, key := range []string{"actorID", "revision", "branch", "key", "action"} {
			if len(fields[key]) == 0 || string(fields[key]) == "null" {
				return service.Invalid
			}
		}
	}
	return nil
}
