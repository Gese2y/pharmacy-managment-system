package model

import "encoding/json"

type Actor struct {
	ID               int
	Name, Role, Area string
	Branch           int
}

const (
	Admin      = "System admin"
	Pharmacist = "Pharmacist"
	Manager    = "Manager"
	Store      = "Store keeper"
	Cashier    = "Cashier"
	Supplier   = "Supplier"
)

type Product struct {
	Name, Category         string
	Codes                  []string
	Price, Cost            int64
	Rx, Controlled, Active bool
	Pack, Tax              int
}
type Batch struct {
	ID, Branch, Qty, Days, Min int
	Key, Shelf, Vendor         string
	// Direct receipts only: the unit cost paid, in cents.
	Cost int64
}
type Line struct {
	ID, Qty   int
	Batch     string
	UnitPrice int64
	// Order lines only: a supplier's proposed quantity and the units received so far.
	Proposed *int
	Received int
}
type Tender struct {
	Method, Ref string
	Amount      int64
}
type Sale struct {
	Customer, Method, Rx, Prescriber, Ref string
	Reviewed                              bool
	Lines                                 []Line
	Tenders                               []Tender
	Total, Discount                       int64
}
type Ticket struct {
	Key, Type, Batch, Receipt, Status string
	ID, Qty                           int
	CountedFrom                       *int
	Notes                             []string
	Proposed                          int64
}
type Order struct {
	Key, Vendor, Status, Eta, Invoice string
	Lines                             []Line
}
type Customer struct {
	Name, Phone, Channel, Due, Note string
	Limit                           int64
	Flagged                         *int
}
type Rx struct {
	Key, Customer, Status, Prescriber, Note string
	Items                                   []int
}
type Payment struct {
	Customer, Method, Reference string
	Amount                      int64
}
type Command struct {
	ActorID              int
	Revision             int64
	Action, Key, Details string
	Branch, Index        int
	Products             []Product
	Stock                []Batch
	Orders               []Order
	Ticket               Ticket
	Sale                 Sale
	Customer             Customer
	Rx                   Rx
	Payment              Payment
	Vendor               struct {
		Name, Phone string
		Lead        int
		Active      bool
	}
	Staff struct {
		ID               int
		Name, Role, Area string
		Active           bool
	}
	Rules struct {
		Earn, Redeem float64
		Tins         []string
	}
	Amount int64
	Read   []string
}
type Site struct {
	Revision  int64           `json:"revision"`
	Offline   bool            `json:"offline,omitempty"`
	Changed   string          `json:"changed,omitempty"`
	Published json.RawMessage `json:"published"`
	Draft     json.RawMessage `json:"draft,omitempty"`
	Previous  json.RawMessage `json:"previous,omitempty"`
}
