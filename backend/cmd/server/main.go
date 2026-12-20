package main

import (
	"encoding/hex"
	"log"
	"net/http"
	"net/url"
	"os"
	"pharmacy/internal/httpapi"
	"pharmacy/internal/repository"
	"strings"
	"time"
)

func main() {
	db, name, e := repository.Connect()
	if e != nil {
		log.Fatal("Database unavailable or unsafe configuration")
	}
	defer db.Close()
	key, e := hex.DecodeString(os.Getenv("BACKUP_KEY"))
	api := httpapi.Server{DB: db, Secret: []byte(os.Getenv("JWT_SECRET")), BackupKey: key, Local: os.Getenv("APP_ENV") == "local", Dev: os.Getenv("DEV_PROFILES") == "1", Origins: map[string]bool{}}
	if e != nil || len(key) != 32 || len(api.Secret) < 32 || strings.EqualFold(os.Getenv("BACKUP_KEY"), string(api.Secret)) {
		log.Fatal("Configure independent signing and backup keys")
	}
	addr := os.Getenv("LISTEN_ADDR")
	if addr == "" {
		addr = "127.0.0.1:8097"
	}
	if api.Local && !strings.HasPrefix(addr, "127.0.0.1:") || api.Dev && (!api.Local || name != "gelead_test") {
		log.Fatal("Invalid development configuration")
	}
	for _, origin := range strings.Split(os.Getenv("APP_ORIGINS"), ",") {
		u, err := url.Parse(origin)
		if err != nil || u.Host == "" || u.User != nil || origin != u.Scheme+"://"+u.Host || strings.Contains(origin, "*") || (u.Scheme != "https" && !(api.Local && u.Scheme == "http" && (u.Hostname() == "localhost" || u.Hostname() == "127.0.0.1"))) {
			log.Fatal("Invalid APP_ORIGINS")
		}
		api.Origins[origin] = true
	}
	server := http.Server{Addr: addr, Handler: api.Routes(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 60 * time.Second, MaxHeaderBytes: 16384}
	log.Print("API listening on ", addr)
	log.Fatal(server.ListenAndServe())
}
