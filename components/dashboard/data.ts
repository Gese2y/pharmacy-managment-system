export const branches: string[] = [];
export const roles = [
  "Manager",
  "Pharmacist",
  "Store keeper",
  "Cashier",
  "System admin",
  "Supplier",
] as const;
export type Role = (typeof roles)[number];
export const payments = [
  "Cash",
  "Telebirr",
  "CBE Birr",
  "Card",
  "Bank transfer",
  "Credit",
];
export const states = [
  "Available",
  "Low stock",
  "Near expiry",
  "Out of stock",
  "Expired",
] as const;
export type Condition = (typeof states)[number];
export type Branch = 0 | 1;
export const format = (n: number, exact = false) =>
  (n / 100).toLocaleString("en-US", {
    minimumFractionDigits: exact ? 2 : 0,
    maximumFractionDigits: exact ? 2 : 0,
  });
export const number = (n: number) => n.toLocaleString("en-US");
export function dayLabel(
  iso: string,
  offset = 0,
  am = false,
  eth = false,
  full = false,
  year = false,
) {
  const date = new Date(iso + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  const fmt = new Intl.DateTimeFormat(am ? "am-ET" : "en-GB", {
    timeZone: "Africa/Addis_Ababa",
    calendar: eth ? "ethiopic" : "gregory",
    day: "numeric",
    month: full ? "long" : "short",
    ...(full || year ? { year: "numeric" } : {}),
    ...(full && !eth ? { weekday: "long" } : {}),
  });
  return (
    fmt
      .formatToParts(date)
      .filter((p) => p.type !== "era")
      .map((p) => p.value)
      .join("")
      .trim() + (eth ? " ዓ.ም." : "")
  );
}
export type Batch = {
  branch: Branch;
  id: number;
  key: string;
  qty: number;
  days: number;
  min: number;
  shelf: string;
  vendor: string;
  onHand?: number;
  lead?: boolean;
  // The product's minimum at this branch, the highest set on any of its batches.
  minimum?: number;
  // Direct receipts only: the unit cost paid, in cents.
  cost?: number;
};
// Stock levels belong to a product at a branch, not to one delivery. Sum the
// unexpired batches and mark one lead batch per product to carry the
// out-of-stock and low-stock states, so each product is flagged once.
export const withTotals = (stock: Batch[]): Batch[] => {
  const group = (b: Batch) => b.id + "/" + b.branch;
  const onHand = new Map<string, number>();
  const minimum = new Map<string, number>();
  const lead = new Map<string, Batch>();
  // Prefer the newest usable batch, then one that is not showing as expired.
  const rank = (b: Batch) => (b.days > 0 ? (b.qty > 0 ? 2 : 1) : b.qty ? 0 : 1);
  for (const b of stock) {
    const k = group(b);
    onHand.set(k, (onHand.get(k) || 0) + (b.days > 0 ? b.qty : 0));
    minimum.set(k, Math.max(minimum.get(k) || 0, b.min));
    const current = lead.get(k);
    if (!current || rank(b) > rank(current)) lead.set(k, b);
  }
  return stock.map((b) => ({
    ...b,
    onHand: onHand.get(group(b)) || 0,
    minimum: minimum.get(group(b)) || 0,
    lead: lead.get(group(b)) === b,
  }));
};
export const condition = (b: Batch, limit: number): Condition => {
  const lead = b.lead ?? true;
  const total = b.onHand ?? b.qty;
  if (b.qty && b.days <= 0) return "Expired";
  if (lead && !total) return "Out of stock";
  // At or below the minimum is time to reorder. A minimum of 0 means no reorder level.
  const min = b.minimum ?? b.min;
  if (lead && min > 0 && total <= min) return "Low stock";
  if (b.qty && b.days <= limit) return "Near expiry";
  return "Available";
};
export type Line = {
  id: number;
  qty: number;
  batch?: string;
  unitPrice?: number;
  label?: string;
  controlled?: boolean;
  balance?: number;
  // Purchase order lines: the supplier's proposed quantity and units received so far.
  proposed?: number | null;
  received?: number;
};
export type Tender = { method: string; amount: number; ref?: string };
export type Product = {
  name: string;
  category: string;
  codes: string[];
  price: number;
  cost: number;
  rx: boolean;
  controlled: boolean;
  pack: number;
  tax: number;
  active: boolean;
};
export type Client = {
  name: string;
  phone: string;
  limit: number;
  channel: string;
  due: string;
  note: string;
  flagged?: number;
  lastReminder?: string;
};
export type Staff = {
  id?: number;
  name: string;
  role: Role;
  area: string;
  active: boolean;
};
export type Movement = {
  key: string;
  change: number;
  after: number;
  action: string;
  ref: string;
  at: string;
};
export type Collection = {
  branch: Branch;
  customer: string;
  amount: number;
  method: string;
  reference: string;
  time: string;
};
export type Vendor = {
  name: string;
  phone: string;
  lead: number;
  active: boolean;
};
export function stamp() {
  return new Date().toLocaleTimeString("en-GB", {
    timeZone: "Africa/Addis_Ababa",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
export const unitValue = (l: Line) => l.unitPrice ?? 0;
export const tender = (s: Sale, method: string) =>
  s.tenders
    ?.filter((a) => a.method === method)
    .reduce((sum, a) => sum + a.amount, 0) ??
  (s.method === method ? s.total : 0);
export function account(name: string, sales: Sale[], payments: Collection[]) {
  const rows = sales.filter((s) => s.customer === name);
  const total = summary(rows).total;
  const balance =
    rows.reduce((n, s) => n + tender(s, "Credit"), 0) -
    payments
      .filter((p) => p.customer === name)
      .reduce((n, p) => n + p.amount, 0);
  const points = rows.reduce(
    (n, s) => n + (s.points ?? Math.floor(s.total / 10000)),
    0,
  );
  return { total, balance, points, count: rows.length };
}

export type Sale = {
  key: string;
  branch: Branch;
  ago: number;
  time: string;
  method: string;
  staff: string;
  customer: string;
  lines: Line[];
  total: number;
  profit: number;
  ref?: string;
  tenders?: Tender[];
  vat?: number;
  points?: number;
  discount?: number;
  rx?: string;
  prescriber?: string;
  reviewed?: boolean;
  refundOf?: string;
  tin?: string;
};
export type Ticket = {
  key: string;
  branch: Branch;
  type: string;
  id: number;
  qty: number;
  status: string;
  by: string;
  notes: string[];
  batch?: string;
  countedFrom?: number;
  receipt?: string;
  proposed?: number;
};
export type Order = {
  key: string;
  branch: Branch;
  lines: Line[];
  vendor: string;
  status: string;
  eta?: string;
  invoice?: string;
  // id and staff are the note's id and its author's staff id (null for old notes).
  notes?: {
    id?: number;
    staff?: number | null;
    by: string;
    body: string;
    at: string;
  }[];
};
export type Message = {
  id: number;
  order: string;
  by: string;
  body: string;
  at: string;
};
export type Example = {
  messages?: Message[];
  today: string;
  branches: string[];
  branchCodes: string[];
  profiles: boolean;
  revision: number;
  actor: {
    ID: number;
    Name: string;
    Role: Role;
    Branch: Branch | -1;
    Area: string;
  };
  sites?: Record<string, import("../site-content").SiteStore>;
  backupDate?: string;
  days: {
    ago: number;
    branch: Branch;
    total: number;
    profit: number;
    count: number;
  }[];
  accounts?: {
    name: string;
    total: number;
    count: number;
    points: number;
    balance: number;
  }[];
  demand: { id: number; qty: number }[];
  products: Product[];
  clients: Client[];
  staff: Staff[];
  suppliers: Vendor[];
  collections: Collection[];
  movements: Movement[];
  rules: { earn: number; redeem: number; tins: string[]; configured: boolean };
  rxIndex: number;

  queue: Rx[];
  stock: Batch[];
  orders: Order[];
  tickets: Ticket[];
  sales: Sale[];
  read: string[];
  drawer?: { amount: number; opening: number; closing?: number };
  log: {
    action: string;
    by: string;
    key: string;
    branch: Branch;
    time?: string;
    details?: string;
  }[];
};
export type Rx = {
  key: string;
  customer: string;
  items: number[];
  prescriber?: string;
  note?: string;
  status: string;
  time: string;
  // Minutes since the prescription arrived, from the database clock.
  wait?: number;
};
export const reportNames = [
  "Sales by day",
  "Branch comparison",
  "Sales by staff",
  "Sales by product",
  "Payment methods",
  "Top movers",
  "Never sold",
  "Demand",
  "Expiry exposure",
  "Purchases",
  "Customer statements",
  "Stock valuation",
  "Profit and margin",
];
export function summary(sales: Sale[]) {
  let total = 0,
    profit = 0;
  for (const sale of sales) {
    total += sale.total;
    profit += sale.profit;
  }
  return {
    total,
    profit,
    margin: total ? (100 * profit) / total : 0,
    count: sales.length,
  };
}
export function movers(sales: Sale[], names: string[]) {
  const items = names.map((name, id) => ({ id, name, qty: 0, total: 0 }));
  for (const sale of sales)
    for (const line of sale.lines) {
      items[line.id].qty += line.qty;
      items[line.id].total += unitValue(line) * line.qty;
    }
  return items.sort((a, b) => b.qty - a.qty);
}
export const accessible: Record<Role, string[]> = {
  Manager: [
    "Overview",
    "Sales",
    "Inventory",
    "Products",
    "Purchasing",
    "Customers",
    "Suppliers",
    "Requests",
    "Reports",
    "Alerts",
  ],
  Pharmacist: [
    "Overview",
    "Prescriptions",
    "Inventory",
    "Point of sale",
    "Sales",
    "Customers",
    "Returns",
    "Requests",
    "Register",
    "Alerts",
  ],
  "Store keeper": [
    "Overview",
    "Purchasing",
    "Suppliers",
    "Products",
    "Stock counts",
    "Transfers",
    "Requests",
    "Alerts",
  ],
  Cashier: ["Overview", "Point of sale", "Sales", "Cash drawer"],
  "System admin": [
    "Overview",
    "Pharmacy sites",
    "Landing page",
    "Users",
    "Branches",
    "Products",
    "Audit log",
    "Backups",
    "Settings",
  ],
  Supplier: ["Overview", "Purchasing", "Requests", "Alerts"],
};
