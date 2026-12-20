// Provision or reset a verified staff member from a trusted administrative terminal.
package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"fmt"
	"golang.org/x/crypto/bcrypt"
	"golang.org/x/term"
	"log"
	"os"
	"pharmacy/internal/repository"
	"strconv"
	"strings"
)

func main() {
	if len(os.Args) != 2 {
		log.Fatal("Usage: passwd STAFF_ID")
	}
	id, e := strconv.Atoi(os.Args[1])
	if e != nil || id < 1 {
		log.Fatal("Invalid staff ID")
	}
	db, _, e := repository.Connect()
	if e != nil {
		log.Fatal("Database unavailable")
	}
	defer db.Close()
	fmt.Print("New password (14–72 bytes): ")
	pw, e := term.ReadPassword(int(os.Stdin.Fd()))
	if e != nil || len(strings.TrimSpace(string(pw))) < 14 || len(pw) > 72 {
		log.Fatal("Invalid password or terminal")
	}
	fmt.Print("\nConfirm: ")
	confirm, e := term.ReadPassword(int(os.Stdin.Fd()))
	if e != nil || subtle.ConstantTimeCompare(pw, confirm) != 1 {
		log.Fatal("Mismatch")
	}
	hash, e := bcrypt.GenerateFromPassword(pw, 12)
	clear(pw)
	clear(confirm)
	if e != nil {
		log.Fatal("Hashing failed")
	}
	t, e := repository.Begin(context.Background(), db)
	if e != nil {
		log.Fatal("Database unavailable")
	}
	defer t.Rollback()
	t.Int("SELECT revision FROM settings WHERE id=1 FOR UPDATE")
	if t.Actor(id).Name == "" {
		log.Fatal("Staff member unavailable")
	}
	t.Exec("INSERT INTO credentials(staff,password_hash) VALUES(?,?) ON DUPLICATE KEY UPDATE password_hash=?", id, hash, hash)
	t.Exec("UPDATE sessions SET revoked=1 WHERE staff=?", id)
	t.Exec("INSERT INTO security_events(action,resource,result,correlation) VALUES('Operator password reset',?,'success',?)", fmt.Sprintf("staff/%d", id), fmt.Sprintf("%x", randomID()))
	if t.Done() != nil {
		log.Fatal("Password reset failed")
	}
	fmt.Println("\nSaved. Previous sessions revoked.")
}
func randomID() []byte { b := make([]byte, 16); rand.Read(b); return b }
