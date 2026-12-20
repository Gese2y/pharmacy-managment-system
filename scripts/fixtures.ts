// Synthetic, deterministic data for comparing the two interfaces. All money is in santim.
export const branches = ["Mebrat Hayil", "Wollo Sefer"] as const;
export const roles = [
  "Manager",
  "Pharmacist",
  "Store keeper",
  "Cashier",
  "System admin",
  "Supplier",
] as const;
export type Role = (typeof roles)[number];
export const people = [
  "Hanna Tesfaye",
  "Meron Bekele",
  "Dawit Fikru",
  "Selam Abebe",
  "Yared Tadesse",
  "Liya Kebede",
];
export const vendors = [
  "Abay Medical",
  "Kora Supply",
  "Addis Health",
  "Selam Pharma",
];
export const customers = [
  "Walk-in",
  "Selam Tadesse",
  "Dawit Alemu",
  "Hana Kebede",
  "Mekdes Girma",
  "Yonas Abebe",
  "Arada Office",
];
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
export const catalog = [
  "Paracetamol 500 mg",
  "Amoxicillin 500 mg",
  "Ibuprofen 400 mg",
  "Omeprazole 20 mg",
  "Metformin 500 mg",
  "ORS sachet",
  "Cetirizine 10 mg",
  "Vitamin C 1000 mg",
  "Amlodipine 5 mg",
  "Saline spray",
  "Oral thermometer",
  "Sterile gauze",
  "Nitrile gloves",
  "Hand sanitizer",
  "Adhesive bandages",
  "Zinc 20 mg",
  "Medical tape",
  "Cotton wool",
  "Face mask",
  "Aspirin 75 mg",
  "Doxycycline 100 mg",
  "Cough syrup",
  "Folic acid 5 mg",
  "Loratadine 10 mg",
  "Azithromycin 250 mg",
  "Vitamin D3",
  "Antiseptic wipes",
  "Elastic bandage",
  "Multivitamin",
  "Eye drops",
  "Antacid suspension",
  "Electrolyte powder",
  "Alcohol swabs",
  "Glucose strips",
  "Glycerin cream",
  "Petroleum jelly",
  "Roller bandage",
  "Hot water bottle",
  "Surgical mask",
  "Digital scale",
  "Saline 0.9%",
  "Clotrimazole 1%",
  "Zinc oxide cream",
  "Lip balm",
  "Calcium 500 mg",
  "Disposable syringe",
  "Lancets",
  "Oral syringe",
  "Wound dressing",
  "Cooling gel",
  "Test kit",
  "Foam dressing",
  "Glucose meter",
  "Hand wash",
  "Wrist support",
  "Gauze roll",
  "Measuring cup",
  "Oximeter",
  "Gel pack",
  "Vitamin B complex",
];
export const needsRx = (id: number) =>
  [1, 3, 4, 8, 19, 20, 22, 24].includes(id);
export const price = (id: number) =>
  ([185, 265, 138, 240, 154, 46, 85, 121, 195, 148][id] ??
    35 + ((id * 17) % 230)) * 100;
export const cost = (id: number) =>
  Math.round((price(id) * (67 + ((id * 31) % 16))) / 100);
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
};
export const initialStock: Batch[] = ([0, 1] as const).flatMap((branch) =>
  catalog.map((_, id) => {
    const i = (id * 17 + branch * 29) % catalog.length;
    return {
      key: (branch ? "WS" : "MH") + "-" + (2060 + id),
      id,
      branch,
      qty: i === 11 || i === 32 ? 0 : i % 10 === 2 ? (i % 8) + 3 : 38 + i * 2,
      days:
        i === 20
          ? -5
          : i % 13 === 6
            ? 18 + (i % 6) * 11
            : 120 + ((i * 29) % 510),
      min: 20,
      shelf: String.fromCharCode(65 + (id % 6)) + "-" + (1 + (id % 9)),
      vendor: vendors[id % 4],
    };
  }),
);
export const condition = (b: Batch, limit: number): Condition =>
  !b.qty
    ? "Out of stock"
    : b.days <= 0
      ? "Expired"
      : b.days <= limit
        ? "Near expiry"
        : b.qty < b.min
          ? "Low stock"
          : "Available";
export type Line = {
  id: number;
  qty: number;
  batch?: string;
  unitPrice?: number;
  label?: string;
  controlled?: boolean;
  balance?: number;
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
export type Staff = { name: string; role: Role; area: string; active: boolean };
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
export const unitValue = (l: Line) => l.unitPrice ?? price(l.id);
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
export function bill(lines: Line[]) {
  const total = lines.reduce((s, l) => s + l.qty * unitValue(l), 0);
  return {
    lines,
    total,
    profit: total - lines.reduce((s, l) => s + cost(l.id) * l.qty, 0),
  };
}
export const historic: Sale[] = [];
const perDay = [
  [72, 168, 88, 213, 85, 163, 194],
  [52, 65, 92, 107, 53, 106, 117],
];
let seed = 125;
function random(n: number) {
  seed = (seed * 48271) % 2147483647;
  return Math.floor((n * seed) / 2147483647);
}
for (let ago = 0; ago < 30; ago++) {
  for (const branch of [0, 1] as const) {
    const count =
      ago < 7 ? perDay[branch][6 - ago] : 65 + random(branch ? 68 : 110);
    for (let i = 0; i < count; i++) {
      const id =
        random(100) < 65
          ? Math.floor(10 * Math.pow(random(1000) / 1000, 1.33))
          : random(54);
      const minutes =
        (ago ? 1260 : 938) -
        Math.floor(((ago ? 800 : 460) * i) / count) -
        branch;
      historic.push({
        key: (branch ? "WS" : "MH") + "-" + (11783 - ago * 200 - i),
        branch,
        ago,
        time: [Math.floor(minutes / 60), minutes % 60]
          .map((x) => String(x).padStart(2, "0"))
          .join(":"),
        customer: customers[random(10) % customers.length],
        staff: needsRx(id) || random(3) === 1 ? people[1] : people[3],
        method: payments[random(13) % 6],
        ...bill([{ id, qty: random(5) + 1 }]),
      });
    }
  }
}
historic.sort((a, b) => a.ago - b.ago || b.time.localeCompare(a.time));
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
};
export type Example = {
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
};
export const example: Example = {
  products: catalog.map((name, id) => ({
    name,
    category: id < 10 || needsRx(id) ? "Medicine" : "Essentials",
    codes: [String(880000 + id)],
    price: price(id),
    cost: cost(id),
    rx: needsRx(id),
    controlled: false,
    pack: 1,
    tax: [10, 12, 14, 16].includes(id) ? 15 : 0,
    active: true,
  })),
  clients: customers.slice(1).map((name, i) => ({
    name,
    phone: "",
    limit: 5000000,
    channel: i === 0 ? "SMS" : "None",
    due: i === 0 ? "2026-12-19" : "",
    note: "",
  })),
  staff: roles.map((role, i) => ({
    role,
    name: people[i],
    area: [
      "All branches",
      branches[0],
      branches[0],
      branches[1],
      "All branches",
      vendors[0],
    ][i],
    active: true,
  })),
  suppliers: vendors.map((name, i) => ({
    name,
    lead: 3 + i,
    phone: "",
    active: true,
  })),
  rules: {
    earn: 100,
    redeem: 1,
    tins: ["DEMO-MH", "DEMO-WS"],
    configured: false,
  },
  collections: [],
  movements: [],
  rxIndex: 1053,
  queue: [
    {
      key: "RX-1048",
      customer: customers[1],
      items: [1, 0],
      status: "To review",
      time: "15:06",
    },
    {
      key: "RX-1049",
      customer: customers[2],
      items: [4],
      status: "Preparing",
      time: "15:09",
    },
    {
      key: "RX-1050",
      customer: customers[3],
      items: [3, 7, 2],
      status: "Ready",
      time: "15:16",
    },
    {
      key: "RX-1051",
      customer: customers[4],
      items: [8],
      status: "To review",
      time: "15:21",
    },
    {
      key: "RX-1052",
      customer: customers[5],
      items: [19, 5],
      status: "Ready",
      time: "15:29",
    },
  ],
  stock: initialStock,
  sales: [],
  read: [],
  log: [],
  tickets: ["Stock transfer", "Price change", "Write-off", "Refund"].map(
    (type, i) => ({
      key: "RQ-10" + (48 - i),
      type,
      batch: (i % 2 ? "WS" : "MH") + "-" + (2060 + [1, 3, 26, 0][i]),
      proposed: i === 1 ? 25000 : undefined,
      branch: i % 2 ? 1 : 0,
      id: [1, 3, 26, 0][i],
      qty: [24, 1, 18, 2][i],
      by: people[(i % 2) + 1],
      status: "Pending",
      notes: [],
    }),
  ),
  orders: ["Sent", "Confirmed", "In transit", "Received", "Sent", "Draft"].map(
    (status, i) => ({
      key: "PO-" + (3861 - i),
      branch: i % 2 ? 1 : 0,
      lines: [{ id: i, qty: 60 + i * 10 }],
      vendor: vendors[i % 4],
      status,
    }),
  ),
};
export const orderValue = (order: Order) =>
  order.lines.reduce((sum, line) => sum + cost(line.id) * line.qty, 0);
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
export function movers(sales: Sale[], names = catalog) {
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
    "Inventory",
    "Purchasing",
    "Receiving",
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
  Supplier: ["Overview", "Purchasing", "Requests"],
};
