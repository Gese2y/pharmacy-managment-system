import { decision, lineLabel } from "./decisions";
import { useEffect, useState } from "react";
import { ArrowRight, Check, ChevronRight, Printer, X } from "lucide-react";
import { useDash } from "./state";
import {
  branches,
  condition,
  dayLabel,
  format,
  unitValue,
  accessible,
  type Ticket,
  type Order,
  type Role,
  type Line,
} from "./data";
import { Pack } from "./art";
import { printGrid } from "./table";

function Facts({ entries }: { entries: (string | number)[][] }) {
  const { t } = useDash();
  return (
    <dl className="facts">
      {entries.map(([k, v], i) => (
        <div key={i}>
          <dt>{t(String(k))}</dt>
          <dd>{t(String(v))}</dd>
        </div>
      ))}
    </dl>
  );
}
export function NewRequest({ code }: { code: string }) {
  const { t, stock, sample, employee, record, screen, go, catalog } = useDash();
  const [batch, set] = useState(stock.find((b) => b.key === code) || stock[0]);
  const [type, choose] = useState(
    screen.name === "Transfers" ? "Stock transfer" : "Restock",
  );
  const [qty, count] = useState(1);
  const [note, write] = useState("");
  const [proposed, change] = useState("");
  if (!batch) return <p>{t("No matching records")}</p>;
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        const key = "RQ-" + crypto.randomUUID();
        const ticket: Ticket = {
          key,
          type,
          id: batch.id,
          batch: batch.key,
          proposed:
            type === "Price change"
              ? Math.round(Number(proposed) * 100)
              : undefined,
          branch: batch.branch,
          qty,
          status: "Pending",
          by: employee,
          notes: note ? [employee + " · " + note] : [],
        };
        record(
          { tickets: [ticket, ...sample.tickets] },
          "Request created",
          key,
          batch.branch,
        );
        go("Requests");
      }}
    >
      <label>
        {t("Type")}
        <select value={type} onChange={(e) => choose(e.target.value)}>
          {[
            "Restock",
            "Stock transfer",
            "Price change",
            "Write-off",
            "Return to supplier",
            "Supplier request",
          ].map((v) => (
            <option key={v} value={v}>
              {t(v)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Product")}
        <select
          value={batch.key}
          onChange={(e) => set(stock.find((b) => b.key === e.target.value)!)}
        >
          {stock.map((b) => (
            <option key={b.key} value={b.key}>
              {catalog[b.id]} · {t(branches[b.branch])} · {b.key}
            </option>
          ))}
        </select>
      </label>
      {type === "Price change" && (
        <label>
          {t("New price")} (ETB)
          <input
            required
            min=".01"
            max="1000000"
            step=".01"
            type="number"
            value={proposed}
            onChange={(e) => change(e.target.value)}
          />
        </label>
      )}
      {type === "Stock transfer" && (
        <p>
          {t(branches[batch.branch])} →{" "}
          {t(branches[batch.branch === 0 ? 1 : 0])}
        </p>
      )}
      {type === "Supplier request" && (
        <p>
          {t("Supplier")} · {batch.vendor}
        </p>
      )}
      <label>
        {t("Quantity")}
        <input
          type="number"
          min={1}
          max={
            ["Write-off", "Stock transfer", "Return to supplier"].includes(type)
              ? batch.qty
              : 99999
          }
          required
          value={qty || ""}
          onChange={(e) => count(Number(e.target.value))}
        />
      </label>
      <label>
        {t("Note")}
        <input
          maxLength={150}
          placeholder={t("Note")}
          value={note}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <button className="d-btn primary">
        {t("Create request")}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}
export function Reorder() {
  const { t, stock, demand, record, sample, go, catalog, cost } = useDash();
  const drafts: Order[] = [];
  const proposed = stock
    .filter((b, index) => stock.findIndex((item) => item.id === b.id) === index)
    .flatMap((b) => {
      const vendor = sample.suppliers.find((v) => v.name === b.vendor);
      if (!vendor?.active || !sample.products[b.id].active) return [];
      const lead = vendor.lead;
      const sold = demand.find((d) => d.id === b.id)?.qty ?? 0;
      const onHand = stock
        .filter((item) => item.id === b.id && item.days > 0)
        .reduce((n, item) => n + item.qty, 0);
      const incoming = sample.orders
        .filter(
          (o) =>
            o.branch === b.branch &&
            !["Received", "Cancelled"].includes(o.status),
        )
        .flatMap((o) => o.lines)
        .filter((l) => l.id === b.id)
        .reduce((n, l) => n + l.qty - (l.received ?? 0), 0);
      const qty = Math.ceil((lead * sold) / 30) + b.min - onHand - incoming;
      if (qty <= 0) return [];
      let order = drafts.find(
        (d) => d.vendor === b.vendor && d.branch === b.branch,
      );
      if (!order) {
        order = {
          key: "PO-" + crypto.randomUUID(),
          vendor: b.vendor,
          branch: b.branch,
          status: "Draft",
          lines: [],
        };
        drafts.push(order);
      }
      order.lines.push({ id: b.id, qty, unitPrice: cost(b.id) });
      return [[catalog[b.id], qty + " · " + b.vendor]];
    });
  return (
    <>
      <p>
        {t(
          "Average daily sales over 30 days × lead time + safety stock − available and ordered units",
        )}
      </p>
      <Facts entries={proposed} />
      {drafts.length ? (
        <button
          className="d-btn primary"
          onClick={() => {
            record(
              { orders: [...drafts, ...sample.orders] },
              "Draft orders created",
              drafts.map((o) => o.key).join(", "),
              drafts[0].branch,
            );
            go("Purchasing", "Draft");
          }}
        >
          {t("Create draft orders")} ({drafts.length})
        </button>
      ) : (
        <p>{t("No matching records")}</p>
      )}
    </>
  );
}
export function StockEntry({
  code,
  counting,
}: {
  code: string;
  counting: boolean;
}) {
  const { t, stock, sample, record, employee, go, orders, today, catalog } =
    useDash();
  const order = orders.find((o) => o.key === code);
  const [b, choose] = useState(stock.find((b) => b.key === code) || stock[0]);
  const [qty, count] = useState(counting ? b?.qty : 10);
  const [expiry, date] = useState("");
  const [error, fail] = useState("");
  // Units still expected per order line; a delivery may cover only part of them.
  const open = (order?.lines ?? [])
    .map((l) => ({ ...l, open: l.qty - (l.received ?? 0) }))
    .filter((l) => l.open > 0);
  if (!b) return <p>{t("No matching records")}</p>;
  if (!counting && !order)
    return <p>{t("Receive goods from a confirmed purchase order.")}</p>;
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (counting) {
          const key = "RQ-" + crypto.randomUUID();
          const ticket: Ticket = {
            key,
            type: "Stock count",
            batch: b.key,
            countedFrom: b.qty,
            id: b.id,
            branch: b.branch,
            qty,
            status: "Pending",
            by: employee,
            notes: [b.key + " · " + t("Variance") + " " + (qty - b.qty)],
          };
          record(
            { tickets: [ticket, ...sample.tickets] },
            "Count submitted",
            key,
            b.branch,
          );
          go("Requests");
          return;
        }
        const days = (Date.parse(expiry) - Date.parse(today)) / 86400000;
        const fields = new FormData(e.currentTarget);
        const lines = open
          .map((l) => ({ id: l.id, qty: Number(fields.get("got-" + l.id)) }))
          .filter((l) => l.qty > 0);
        if (!lines.length) {
          fail(t("Enter the quantity that arrived for at least one item."));
          return;
        }
        const batches = lines.map((l) => ({
          ...(stock.find((s) => s.id === l.id) ?? b),
          id: l.id,
          key: "GR-" + crypto.randomUUID(),
          qty: l.qty,
          days,
          vendor: order?.vendor || b.vendor,
          shelf: stock.find((s) => s.id === l.id)?.shelf || b.shelf,
        }));
        record(
          {
            stock: [...batches, ...sample.stock],
            orders: sample.orders.map((o) =>
              o.key === order?.key ? { ...o } : o,
            ),
          },
          "Goods received",
          batches.map((o) => o.key).join(", "),
          b.branch,
        );
        go("Inventory");
      }}
    >
      {order ? (
        <>
          {open.map((l) => (
            <label key={l.id}>
              {catalog[l.id]} · {t("Arrived")} ({t("expected")} {l.open})
              <input
                type="number"
                name={"got-" + l.id}
                required
                min={0}
                max={l.open}
                defaultValue={l.open}
              />
            </label>
          ))}
          {error && (
            <p className="formError" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <>
          <label>
            {t("Product")}
            <select
              value={b.key}
              onChange={(e) => {
                const item = stock.find((s) => s.key === e.target.value)!;
                choose(item);
                if (counting) count(item.qty);
              }}
            >
              {stock.map((s) => (
                <option key={s.key} value={s.key}>
                  {catalog[s.id]} · {s.key}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Quantity")}
            <input
              type="number"
              required
              min={counting ? 0 : 1}
              max={99999}
              value={qty}
              onChange={(e) => count(Number(e.target.value))}
            />
          </label>
        </>
      )}
      {counting ? (
        <p>
          {t("Variance")} · {qty - b.qty}
        </p>
      ) : (
        <label>
          {t("Expiry")}
          <input
            type="date"
            min={new Date(Date.parse(today) + 86400000)
              .toISOString()
              .slice(0, 10)}
            required
            value={expiry}
            onChange={(e) => date(e.target.value)}
          />
        </label>
      )}
      <button className="d-btn primary">
        {t(counting ? "Submit for approval" : "Receive goods")}
      </button>
    </form>
  );
}
export function Details({ name, id }: { name: string; id: string }) {
  const {
    t,
    open,
    close,
    sample,
    stock,
    orders,
    tickets,
    sales,
    manager,
    counter,
    store,
    supplier,
    p,
    today,
    record,
    employee,
    go,
    cashier,
    catalog,
    price,
    cost,
    needsRx,
    orderValue,
    vendors,
    readMessages,
  } = useDash();
  // Opening an order marks its messages as read for this person.
  useEffect(() => {
    if (name === "Purchase order") readMessages(id);
  }, [name, id]);
  const [message, set] = useState("");
  const [error, fail] = useState("");
  const date = (offset: number) =>
    dayLabel(today, offset, p.am, false, true) +
    (p.ethiopian ? " · " + dayLabel(today, offset, p.am, true, true) : "");
  const title = (i: number) => (
    <h3 className="itemName">
      <Pack id={i} />
      {catalog[i]}
    </h3>
  );
  const lines = (list: Line[]) =>
    list.map((l) => [
      l.label || catalog[l.id],
      l.qty + " × " + format(unitValue(l), true),
    ]);
  if (name === "Product") {
    const i = Number(id);
    const usable = stock.filter((b) => b.id === i && b.days > 0 && b.qty > 0);
    return (
      <>
        {title(i)}
        <Facts
          entries={[
            [t("Price"), format(price(i), true) + " ETB"],
            ["Prescription", needsRx(i) ? "Yes" : "No"],
            ["Shelf", stock.find((b) => b.id === i)?.shelf || "—"],
            ["Available units", usable.reduce((sum, b) => sum + b.qty, 0)],
          ]}
        />
        {stock
          .filter((b) => b.id === i)
          .map((b) => (
            <button
              key={b.key}
              className="quickRow"
              onClick={() => open("Batch", b.key)}
            >
              {t(branches[b.branch])} · {b.key} · {t(condition(b, p.window))}
              <b>
                {b.qty} {t("units")}
              </b>
              <ChevronRight size={16} />
            </button>
          ))}
        {counter && sample.products[i].active && !!usable.length && (
          <button
            className="d-btn primary"
            onClick={() => go("Point of sale", "product-" + id)}
          >
            {t("Start sale with this item")}
            <ArrowRight size={16} />
          </button>
        )}
      </>
    );
  }
  if (name === "Batch") {
    const b = stock.find((b) => b.key === id)!;
    return (
      <>
        {title(b.id)}
        <Facts
          entries={[
            [t("Batch"), id],
            ["Status", condition(b, p.window)],
            ["Branch", branches[b.branch]],
            ["Shelf", b.shelf],
            ["Supplier", b.vendor],
            ["Expiry", date(b.days)],
            ["On hand", b.qty],
            ["Reorder level", b.min],
            ["Value (ETB)", format(b.qty * cost(b.id), true)],
          ]}
        />
        <div className="choiceRow">
          <button
            className="d-btn primary"
            onClick={() => open("New request", b.key)}
          >
            {t("New request")}
          </button>
          {store && (
            <button
              className="d-btn"
              onClick={() => open("Record count", b.key)}
            >
              {t("Record count")}
            </button>
          )}
        </div>
        <h3>{t("Movements")}</h3>
        <Facts
          entries={[
            [
              t("Opening balance"),
              b.qty -
                sample.movements
                  .filter((l) => l.key === b.key)
                  .reduce((n, l) => n + l.change, 0),
            ],
            ...sample.movements
              .filter((l) => l.key === b.key)
              .slice()
              .reverse()
              .map((l) => [
                l.at + " · " + t(l.action) + " · " + l.ref,
                (l.change > 0 ? "+" : "") + l.change + " → " + l.after,
              ]),
          ]}
        />
      </>
    );
  }
  if (name === "Supplier")
    return (
      <>
        <h3>{id}</h3>
        <Facts
          entries={[
            [
              t("Lead time"),
              sample.suppliers[vendors.indexOf(id)].lead + " " + t("days"),
            ],
            ["Phone", sample.suppliers[vendors.indexOf(id)].phone || "—"],
          ]}
        />
        {store && (
          <button className="d-btn" onClick={() => open("Edit supplier", id)}>
            {t("Edit supplier")}
          </button>
        )}
        {orders
          .filter((o) => o.vendor === id)
          .map((o) => (
            <button
              key={o.key}
              className="quickRow"
              onClick={() => open("Purchase order", o.key)}
            >
              {o.key}
              <b>{t(o.status)}</b>
              <ChevronRight size={16} />
            </button>
          ))}
      </>
    );
  if (name === "Purchase order") {
    const o = orders.find((o) => o.key === id)!;
    const pending = o.lines.some((l) => l.proposed != null);
    const partial = o.status === "Partially received";
    const next =
      store && o.status === "Draft"
        ? "Sent"
        : supplier && o.status === "Sent"
          ? "Confirmed"
          : supplier && ["Confirmed", "Partially received"].includes(o.status)
            ? "In transit"
            : null;
    // Records an order action, patching the order so commands.ts sends it.
    const act = (
      action: string,
      change: Partial<Order> = {},
      details?: string,
    ) => {
      record(
        {
          orders: sample.orders.map((row) =>
            row.key === o.key ? { ...row, ...change } : row,
          ),
        },
        action,
        o.key,
        o.branch,
        details,
      );
    };
    return (
      <>
        <h3>
          {id} · {o.vendor}
        </h3>
        <Facts
          entries={[
            [t("Branch"), branches[o.branch]],
            ["Status", o.status],
            ...(o.eta ? [["Delivery date", o.eta]] : []),
            ...(o.invoice ? [["Invoice", o.invoice]] : []),
            ...o.lines.map((l) => [
              catalog[l.id],
              l.qty +
                " × " +
                format(l.unitPrice ?? cost(l.id), true) +
                (l.proposed != null
                  ? " · " +
                    t(l.proposed ? "Supplier offers" : "Unavailable") +
                    (l.proposed ? " " + l.proposed : "")
                  : "") +
                (partial || l.received
                  ? " · " + t("Received") + " " + (l.received ?? 0)
                  : ""),
            ]),
            ["Total (ETB)", format(orderValue(o), true)],
          ]}
        />
        {pending && (
          <p className="formError" role="status">
            {t(
              store
                ? "The supplier proposed changes. Approve or reject them before the order is confirmed."
                : "Waiting for the store keeper to approve your changes.",
            )}
          </p>
        )}
        {store && o.status === "Sent" && pending && (
          <>
            <button
              className="d-btn primary"
              onClick={() => {
                act("Changes approved");
                close();
              }}
            >
              {t("Approve changes")}
            </button>
            <button
              className="d-btn"
              onClick={() => {
                act("Changes rejected");
                close();
              }}
            >
              {t("Reject changes")}
            </button>
          </>
        )}
        {supplier && !["Received", "Cancelled"].includes(o.status) && (
          <form
            className="d-form"
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              act("Delivery updated", {
                eta: String(fields.get("eta")),
                invoice: String(fields.get("invoice")),
                lines: o.lines.map((l) =>
                  fields.has("price-" + l.id)
                    ? {
                        ...l,
                        unitPrice: Math.round(
                          Number(fields.get("price-" + l.id)) * 100,
                        ),
                        proposed: Number(fields.get("qty-" + l.id)),
                      }
                    : l,
                ),
              });
              close();
            }}
          >
            <label>
              {t("Delivery date")}
              <input
                type="date"
                name="eta"
                required={o.status !== "Sent"}
                min={today}
                defaultValue={o.eta}
              />
            </label>
            <label>
              {t("Invoice reference")}
              <input name="invoice" defaultValue={o.invoice} maxLength={38} />
            </label>
            {o.status === "Sent" &&
              o.lines.map((l) => (
                <div className="formPair" key={l.id}>
                  <label>
                    {catalog[l.id]} · {t("Unit price (ETB)")}
                    <input
                      type="number"
                      name={"price-" + l.id}
                      required
                      min={0.01}
                      max={1000000}
                      step={0.01}
                      defaultValue={(l.unitPrice ?? cost(l.id)) / 100}
                    />
                  </label>
                  <label>
                    {t("Available quantity")} ({t("ordered")} {l.qty})
                    <input
                      type="number"
                      name={"qty-" + l.id}
                      required
                      min={0}
                      max={l.qty}
                      defaultValue={l.proposed ?? l.qty}
                    />
                  </label>
                </div>
              ))}
            <button className="d-btn">
              {t(
                o.status === "Sent"
                  ? "Save prices and delivery"
                  : "Save delivery details",
              )}
            </button>
          </form>
        )}
        {next && (
          <button
            className="d-btn primary"
            disabled={next === "Confirmed" && pending}
            onClick={() => {
              act(next, { status: next });
              close();
            }}
          >
            {t(
              next === "Sent"
                ? "Send order"
                : next === "Confirmed"
                  ? "Confirm order"
                  : "Mark in transit",
            )}
          </button>
        )}
        {store && o.status === "Draft" && (
          <button className="d-btn" onClick={() => open("Edit order", o.key)}>
            {t("Edit order")}
          </button>
        )}
        {store &&
          ["Confirmed", "In transit", "Partially received"].includes(
            o.status,
          ) && (
            <button
              className="d-btn primary"
              onClick={() => open("Receive goods", o.key)}
            >
              {t("Receive goods")}
            </button>
          )}
        {store && partial && (
          <button
            className="d-btn"
            onClick={() => {
              act("Remainder closed", { status: "Received" });
              close();
            }}
          >
            {t("Close remainder")}
          </button>
        )}
        {(store || supplier) && o.status !== "Draft" && (
          <section className="orderChat">
            <h3>{t("Messages")}</h3>
            {(o.notes ?? []).map((n, i) => (
              <p key={i}>
                <b>{n.by}</b> <small>{n.at}</small>
                <br />
                {n.body}
              </p>
            ))}
            {!o.notes?.length && <small>{t("No messages yet")}</small>}
            <form
              className="d-form"
              onSubmit={(e) => {
                e.preventDefault();
                const body = String(
                  new FormData(e.currentTarget).get("message"),
                ).trim();
                if (!body) return;
                act(
                  "Note added",
                  {
                    notes: [...(o.notes ?? []), { by: employee, body, at: "" }],
                  },
                  body,
                );
                e.currentTarget.reset();
              }}
            >
              <label>
                {t("Message")}
                <textarea name="message" required maxLength={500} />
              </label>
              <button className="d-btn">{t("Send message")}</button>
            </form>
          </section>
        )}
      </>
    );
  }
  if (name === "Request") {
    const r = tickets.find((r) => r.key === id)!;
    function save(status: string, note?: string) {
      const result = decision(sample, r, status);
      if ("error" in result) {
        fail(t(result.error));
        return;
      }
      const change = {
        ...r,
        status,
        notes: note ? [...r.notes, employee + " · " + note] : r.notes,
      };
      record(
        {
          ...result.patch,
          tickets: sample.tickets.map((v) => (v.key === id ? change : v)),
        },
        note ? "Reply added" : status,
        id,
        r.branch,
        result.details,
      );
      if (note) set("");
      else close();
    }
    return (
      <>
        <h3>
          {t(r.type)} · {id}
        </h3>
        <Facts
          entries={[
            [t("Status"), r.status],
            ["Requested by", r.by],
            ["Branch", branches[r.branch]],
            ["Product", catalog[r.id]],
            ["Quantity", r.qty],
            ...(r.batch ? [["Batch", r.batch]] : []),
            ...(r.proposed
              ? [["New price", format(r.proposed, true) + " ETB"]]
              : []),
          ]}
        />
        {error && (
          <p role="alert" className="formError">
            {error}
          </p>
        )}
        {r.notes.map((n, i) => (
          <p key={i}>{n}</p>
        ))}
        {r.status === "Pending" && (
          <>
            <form
              className="d-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (message.trim()) save("Pending", message.trim());
              }}
            >
              <label>
                {t("Reply")}
                <input
                  required
                  maxLength={180}
                  value={message}
                  onChange={(e) => set(e.target.value)}
                  placeholder={t("Note")}
                />
              </label>
              <button className="d-btn">{t("Add reply")}</button>
            </form>
            {(manager || supplier) && (
              <div className="choiceRow">
                <button
                  className="d-btn primary"
                  onClick={() => save("Approved")}
                >
                  <Check size={16} />
                  {t("Approve")}
                </button>
                <button className="d-btn" onClick={() => save("Rejected")}>
                  <X size={16} />
                  {t("Reject")}
                </button>
              </div>
            )}
          </>
        )}
        {store &&
          r.type === "Stock transfer" &&
          ["Approved", "In transit"].includes(r.status) && (
            <button
              className="d-btn primary"
              onClick={() =>
                save(r.status === "Approved" ? "In transit" : "Received")
              }
            >
              {t(r.status === "Approved" ? "Mark in transit" : "Mark received")}
            </button>
          )}
      </>
    );
  }
  if (name === "Receipt") {
    const s = sales.find((s) => s.key === id)!;
    const details = [
      ["Branch", branches[s.branch]],
      ["Date", date(-s.ago) + " · " + s.time],
      ["Staff", s.staff],
      ["Customer", s.customer],
      ["Payment", s.method],
      ...(s.tenders && s.tenders.length > 1
        ? s.tenders.map((row) => [
            row.method,
            format(row.amount, true) + " ETB",
          ])
        : []),
      ...(s.tin ? [["TIN", s.tin]] : []),
      ...(s.ref ? [["Reference", s.ref]] : []),
      ...(s.rx || (!s.tenders && s.lines.some((l) => needsRx(l.id)))
        ? [
            ["Prescription", s.rx || "RX-" + s.key],
            ["Prescriber", s.prescriber || "—"],
          ]
        : []),
      ...(s.reviewed ? [["Review customer flag", "Yes"]] : []),
      ...(s.refundOf ? [["Refund", s.refundOf]] : []),
      ...lines(s.lines),
      ...(s.discount
        ? [["Points discount", format(-s.discount, true) + " ETB"]]
        : []),
      ...(s.vat !== undefined
        ? [["VAT included", format(s.vat, true) + " ETB"]]
        : []),
      ...(s.points ? [["Loyalty points", String(s.points)]] : []),
      ["Total (ETB)", format(s.total, true)],
    ];
    return (
      <>
        <h3>{id}</h3>
        <Facts entries={details} />
        <div className="choiceRow">
          <button
            className="d-btn primary"
            onClick={() =>
              printGrid(
                {
                  titles: [t("Receipt"), id],
                  rows: details.map((row) => row.map(t)),
                },
                id,
                t("Pharmacy records"),
              )
            }
          >
            <Printer size={16} />
            {t("Print / PDF")}
          </button>
          {counter &&
            !cashier &&
            !s.refundOf &&
            !sample.tickets.some(
              (r) => r.receipt === id && r.status !== "Rejected",
            ) && (
              <button
                className="d-btn"
                onClick={() => {
                  const key = "RQ-" + crypto.randomUUID();
                  record(
                    {
                      tickets: [
                        {
                          key,
                          type: "Refund",
                          receipt: s.lines.every((l) => l.batch)
                            ? id
                            : undefined,
                          id: s.lines[0].id,
                          branch: s.branch,
                          qty: s.lines.reduce((n, l) => n + l.qty, 0),
                          by: employee,
                          status: "Pending",
                          notes: [
                            id,
                            lineLabel(s, catalog),
                            ...(s.lines.every((l) => l.batch)
                              ? []
                              : [t("No batch history. Decision only.")]),
                          ],
                        },
                        ...sample.tickets,
                      ],
                    },
                    "Request created",
                    key,
                    s.branch,
                  );
                  go("Requests");
                }}
              >
                {t("Request refund")}
              </button>
            )}
        </div>
      </>
    );
  }
  if (name === "Role")
    return (
      <>
        <h3>{t(id)}</h3>
        <p>{accessible[id as Role].map(t).join(" · ")}</p>
      </>
    );
  return null;
}
