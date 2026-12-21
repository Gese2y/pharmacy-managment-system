// Emits SQL for a newly migrated database only. Run with the MySQL CLI.
const load = require("jiti").createJiti(__filename);
const { example: s, historic, branches, cost, price } = load("./fixtures.ts");
const { newSite, createSite } = load("../components/site-content.ts");
const used = new Set();
for (const sale of historic) {
  if (used.has(sale.key)) sale.key += "-" + used.size;
  used.add(sale.key);
}
const sql = console.log;
const value = (v) =>
  v == null
    ? "NULL"
    : typeof v === "string"
      ? "'" + v.replaceAll("'", "''") + "'"
      : String(v);
function insert(table, fields, rows) {
  for (let i = 0; i < rows.length; i += 300)
    sql(
      "INSERT INTO " +
        table +
        " (" +
        fields +
        ") VALUES " +
        rows
          .slice(i, i + 300)
          .map(
            (r) =>
              "(" +
              r
                .map((v) =>
                  typeof v === "object" && v?.expr ? v.expr : value(v),
                )
                .join(",") +
              ")",
          )
          .join(",") +
        ";",
    );
}
sql(
  "SET NAMES utf8mb4; SET time_zone='+03:00'; SET sql_mode='STRICT_ALL_TABLES,NO_BACKSLASH_ESCAPES'; START TRANSACTION;",
);
insert(
  "branches",
  "id,name,tin,code",
  branches.map((b, i) => [i, b, s.rules.tins[i], i ? "WS" : "MH"]),
);
insert(
  "staff",
  "name,job,area,active",
  s.staff.map((x) => [x.name, x.role, x.area, x.active]),
);
insert(
  "suppliers",
  "name,phone,lead_days,active",
  s.suppliers.map((x) => [x.name, x.phone, x.lead, x.active]),
);
insert(
  "products",
  "id,name,category,price,cost,rx,controlled,pack,tax,active",
  s.products.map((x, i) => [
    i,
    x.name,
    x.category,
    x.price / 100,
    x.cost / 100,
    x.rx,
    x.controlled,
    x.pack,
    x.tax,
    x.active,
  ]),
);
insert(
  "codes",
  "code,product",
  s.products.flatMap((x, i) => x.codes.map((c) => [c, i])),
);
insert(
  "batches",
  "code,product,branch,vendor,qty,expires,minimum,shelf",
  s.stock.map((x) => [
    x.key,
    x.id,
    x.branch,
    x.vendor,
    x.qty,
    { expr: "DATE_ADD(CURDATE(),INTERVAL " + x.days + " DAY)" },
    x.min,
    x.shelf,
  ]),
);
insert(
  "customers",
  "name,phone,credit_limit,channel,due,note",
  s.clients.map((c) => [
    c.name,
    c.phone,
    c.limit / 100,
    c.channel,
    c.due ? { expr: "CURDATE()" } : null,
    c.note,
  ]),
);
insert(
  "prescriptions",
  "code,branch,customer,status,created_at",
  s.queue.map((r) => [
    r.key,
    0,
    r.customer,
    r.status,
    { expr: "TIMESTAMP(CURDATE(),'" + r.time + ":00')" },
  ]),
);
insert(
  "rx_items",
  "rx,product",
  s.queue.flatMap((r) => r.items.map((id) => [r.key, id])),
);
sql("UPDATE settings SET rx_index=" + s.rxIndex + " WHERE id=1;");
insert(
  "orders",
  "code,branch,vendor,status",
  s.orders.map((o) => [o.key, o.branch, o.vendor, o.status]),
);
insert(
  "order_lines",
  "po,product,qty,price",
  s.orders.flatMap((o) =>
    o.lines.map((l) => [o.key, l.id, l.qty, cost(l.id) / 100]),
  ),
);
sql(
  "UPDATE order_lines l JOIN orders o ON o.code=l.po SET l.received=l.qty WHERE o.status='Received';",
);
insert(
  "requests",
  "code,branch,kind,product,qty,status,author,batch,proposed",
  s.tickets.map((t) => [
    t.key,
    t.branch,
    t.type,
    t.id,
    t.qty,
    t.status,
    t.by,
    t.batch,
    t.proposed ? t.proposed / 100 : null,
  ]),
);
insert(
  "sales",
  "code,branch,staff,staff_id,customer,method,total,profit,points,created_at",
  historic.map((r) => [
    r.key,
    r.branch,
    r.staff,
    { expr: "(SELECT id FROM staff WHERE name=" + value(r.staff) + ")" },
    r.customer === "Walk-in" ? null : r.customer,
    r.method,
    r.total / 100,
    r.profit / 100,
    Math.floor(r.total / 10000),
    {
      expr:
        "TIMESTAMP(DATE_SUB(CURDATE(),INTERVAL " +
        r.ago +
        " DAY),'" +
        r.time +
        ":00')",
    },
  ]),
);
insert(
  "sale_lines",
  "sale,product,qty,price,label,controlled",
  historic.flatMap((r) =>
    r.lines.map((l) => [
      r.key,
      l.id,
      l.qty,
      price(l.id) / 100,
      s.products[l.id].name,
      false,
    ]),
  ),
);
insert(
  "tenders",
  "sale,method,amount",
  historic.map((r) => [r.key, r.method, r.total / 100]),
);
const sites = [
  ["gelead", newSite()],
  ["tena", createSite("Tena", "Adama", "Bole", 1, 1)],
  ["birhan", createSite("Birhan", "Hawassa", "Piassa", 3, 3)],
];
insert(
  "sites",
  "slug,revision,offline",
  sites.map(([k]) => [k, 1, k === "birhan"]),
);
insert(
  "site_versions",
  "slug,stage,content",
  sites.map(([k, v]) => [k, "published", JSON.stringify(v)]),
);
sql(
  "INSERT INTO customer_branches(customer,branch) SELECT DISTINCT customer,branch FROM sales WHERE customer IS NOT NULL;",
);
sql("COMMIT;");
sql("ANALYZE TABLE sales,sale_lines,tenders;");
