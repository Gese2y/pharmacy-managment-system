package service

import (
	"encoding/json"
	"pharmacy/internal/model"
	"regexp"
	"strconv"
)

var slugPattern = regexp.MustCompile("^[a-z0-9]+(-[a-z0-9]+)*$")
var colorPattern = regexp.MustCompile("^#[0-9a-fA-F]{6}$")

var uploadPattern = regexp.MustCompile("^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$")

func upload(url string) bool { return len(url) <= 1050000 && uploadPattern.MatchString(url) }

var phonePattern = regexp.MustCompile("^[+]?[0-9 ()-]{6,24}$")
var notDigit = regexp.MustCompile("[^0-9]")

func validateSite(raw json.RawMessage, publication bool) bool {
	var v struct {
		Design, Palette       int
		Language, Color, Logo string
		En, Am, Images        map[string]string
		Branches              []string
		Services, Faq         []int
	}
	if json.Unmarshal(raw, &v) != nil || v.Design < 1 || v.Design > 4 || v.Palette < 0 || v.Palette > 5 || !allowed(v.Language, "am", "en") || len(v.Branches) < 1 || v.Color != "" && !colorPattern.MatchString(v.Color) {
		return false
	}
	if len(v.Branches) > 12 || len(v.Services) == 0 || len(v.Services) > 8 || len(v.Faq) == 0 || len(v.Faq) > 12 {
		return false
	}
	seen := map[string]bool{}
	for _, b := range v.Branches {
		if len(b) != 1 || b[0] < 'A' || b[0] > 'L' || seen[b] {
			return false
		}
		seen[b] = true
	}
	for _, locale := range []map[string]string{v.En, v.Am} {
		if publication {
			if !valid(locale["brand"]) {
				return false
			}
			for _, branch := range v.Branches {
				phone := locale["phone"+branch]
				if phone != "" && (!phonePattern.MatchString(phone) || len(notDigit.ReplaceAllString(phone, "")) < 6) {
					return false
				}
			}
		}
		for _, key := range []string{"headline", "brand", "suffix", "description", "pageTitle", "aboutBody"} {
			if _, ok := locale[key]; !ok {
				return false
			}
		}
		for _, text := range locale {
			if len([]rune(text)) > 1500 {
				return false
			}
		}
		for _, i := range v.Services {
			if i < 0 || i > 1000000 {
				return false
			}
			if i > 3 {
				for _, prefix := range []string{"serviceTitle", "serviceText"} {
					if _, ok := locale[prefix+strconv.Itoa(i)]; !ok {
						return false
					}
				}
			}
		}
		for _, i := range v.Faq {
			if i < 1 || i > 1000000 {
				return false
			}
			for _, prefix := range []string{"q", "a"} {
				if _, ok := locale[prefix+strconv.Itoa(i)]; !ok {
					return false
				}
			}
		}
	}
	if v.Logo != "" && !upload(v.Logo) {
		return false
	}
	for _, slot := range []string{"reach", "smile", "city", "paper", "witness", "listen", "still"} {
		url := v.Images[slot]
		if slot == "reach" && url == "" {
			continue
		}
		if url != "/images/"+slot+".webp" && !upload(url) {
			return false
		}
	}
	return true
}
func SaveSite(t *Tx, a Actor, slug string, s model.Site) error {
	if a.Role != model.Admin {
		return Denied
	}
	if len(slug) > 48 || !slugPattern.MatchString(slug) || len(s.Published) == 0 {
		return Invalid
	}
	// Serialize with backups and restores.
	t.Int("SELECT revision FROM settings WHERE id=1 FOR UPDATE")
	old := t.Rows("SELECT revision FROM sites WHERE slug=? FOR UPDATE", slug)
	if len(old) == 0 {
		if s.Revision != 1 || !s.Offline {
			return Conflict
		}
		t.Exec("INSERT INTO sites(slug,revision,offline) VALUES(?,1,1)", slug)
	} else {
		if old[0]["revision"].(int64)+1 != s.Revision {
			return Conflict
		}
		t.Exec("UPDATE sites SET revision=?,offline=?,changed=? WHERE slug=?", s.Revision, s.Offline, s.Changed, slug)
		t.Exec("DELETE FROM site_versions WHERE slug=?", slug)
	}
	for stage, raw := range map[string]json.RawMessage{"published": s.Published, "previous": s.Previous, "draft": s.Draft} {
		if len(raw) == 0 {
			continue
		}
		if !validateSite(raw, stage == "published" && !s.Offline) {
			return Invalid
		}
		t.Exec("INSERT INTO site_versions(slug,stage,content) VALUES(?,?,?)", slug, stage, string(raw))
	}
	return t.Err
}
