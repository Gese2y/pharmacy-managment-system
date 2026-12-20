package repository

import (
	"database/sql"
	"errors"
	"github.com/go-sql-driver/mysql"
	"os"
	"strings"
	"time"
)

func Connect() (*sql.DB, string, error) {
	cfg, e := mysql.ParseDSN(os.Getenv("MYSQL_DSN"))
	if e != nil || cfg.DBName == "" || cfg.User == "" || strings.EqualFold(cfg.User, "root") || cfg.Passwd == "" || cfg.Net != "unix" && cfg.TLSConfig != "true" || cfg.AllowAllFiles || cfg.AllowCleartextPasswords {
		return nil, "", errors.New("invalid database configuration")
	}
	cfg.Params = map[string]string{"time_zone": "'+03:00'"}
	cfg.ParseTime = false
	cfg.MultiStatements = false
	cfg.InterpolateParams = false
	cfg.Timeout = 5 * time.Second
	cfg.ReadTimeout = 25 * time.Second
	cfg.WriteTimeout = 15 * time.Second
	db, e := sql.Open("mysql", cfg.FormatDSN())
	if e != nil {
		return nil, "", e
	}
	db.SetMaxOpenConns(24)
	db.SetMaxIdleConns(6)
	db.SetConnMaxLifetime(3 * time.Minute)
	return db, cfg.DBName, db.Ping()
}
