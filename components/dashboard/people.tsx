import { useState } from "react";
import { Plus, ChevronRight, Printer, Check } from "lucide-react";
import { useDash } from "./state";
import {
  payments,
  format,
  stamp,
  tender,
  dayLabel,
  type Client,
  type Vendor,
} from "./data";
import { DataTable, printGrid } from "./table";

export function Clients() {
  const { t, sample, today, open, accounts } = useDash();
  const [tab, select] = useState(0);
  const rows = sample.clients.map((c) => ({ c, ...accounts(c.name) }));
  const due = (c: Client) =>
    c.channel !== "None" && c.due && c.due <= today && !c.lastReminder;
  const filtered = rows.filter(
    (r) => tab === 0 || (tab === 1 ? r.balance > 0 : due(r.c)),
  );
  return (
    <>
      <div className="rxTabs pages">
        {["All customers", "Credit accounts", "Refills due"].map((label, i) => (
          <button
            key={label}
            aria-pressed={i === tab}
            onClick={() => select(i)}
          >
            {t(label)}
            {i === 2 ? " · " + rows.filter((r) => due(r.c)).length : ""}
          </button>
        ))}
      </div>
      <DataTable
        key={tab}
        title="Customers"
        grid={{
          titles: [
            "Customer",
            "Phone",
            "Transactions",
            "Purchases (ETB)",
            "Credit (ETB)",
            "Loyalty points",
            "Next refill",
          ],
          rows: filtered.map(({ c, total, count, balance, points }) => [
            c.name,
            c.phone || "—",
            count,
            format(total, true),
            format(balance, true),
            points,
            c.lastReminder ? t("Reminder logged") : c.due || "—",
          ]),
        }}
        filter={6}
        onSelect={(i) => open("Customer", filtered[i].c.name)}
        actions={
          <button
            className="d-btn primary"
            onClick={() => open("New customer")}
          >
            <Plus size={16} />
            {t("New customer")}
          </button>
        }
      />
    </>
  );
}
export function ClientForm({ name }: { name: string }) {
  const { t, sample, customers, record, close, catalog, accounts, today } =
    useDash();
  const current = sample.clients.find((c) => c.name === name);
  const [channel, pick] = useState(current?.channel || "None");
  const [error, fail] = useState("");
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const str = (k: string) => String(form.get(k) || "").trim();
        const next: Client = {
          name: str("name"),
          phone: str("phone"),
          channel,
          due: str("due"),
          note: str("note"),
          flagged: str("flag") ? Number(str("flag")) : undefined,
          limit: Math.round(Number(str("limit")) * 100),
        };
        if (current?.due === next.due && current?.channel === next.channel)
          next.lastReminder = current?.lastReminder;
        if (
          next.name.length < 2 ||
          (!current &&
            customers.some((c) => c.toLowerCase() === next.name.toLowerCase()))
        ) {
          fail(t("Choose a unique name"));
          return;
        }
        if (current && accounts(name).balance > next.limit) {
          fail(t("Limit is below outstanding credit"));
          return;
        }
        record(
          {
            clients: current
              ? sample.clients.map((c) => (c.name === name ? next : c))
              : [next, ...sample.clients],
          },
          current ? "Customer updated" : "Customer added",
          next.name,
          0,
        );
        close();
      }}
    >
      <p>{t("Check the details before saving.")}</p>
      <label>
        {t("Customer name")}
        <input
          required
          name="name"
          readOnly={!!current}
          defaultValue={name}
          maxLength={46}
        />
      </label>
      <div className="formPair">
        <label>
          {t("Phone")}
          <input name="phone" defaultValue={current?.phone} maxLength={22} />
        </label>
        <label>
          {t("Credit limit")} (ETB)
          <input
            type="number"
            min="0"
            max="1000000"
            step="0.01"
            required
            name="limit"
            defaultValue={(current?.limit || 0) / 100}
          />
        </label>
      </div>
      <label>
        {t("Refill reminder consent")}
        <select value={channel} onChange={(e) => pick(e.target.value)}>
          {["None", "SMS", "Telegram"].map((v) => (
            <option key={v} value={v}>
              {t(v)}
            </option>
          ))}
        </select>
      </label>
      {channel !== "None" && (
        <label>
          {t("Next refill")}
          <input
            type="date"
            defaultValue={current?.due || today}
            required
            name="due"
          />
        </label>
      )}
      <label>
        {t("Flag a product for review")}
        <select name="flag" defaultValue={current?.flagged ?? ""}>
          <option value="">{t("None")}</option>
          {catalog.map((c, i) => (
            <option key={i} value={i}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Note")}
        <input name="note" maxLength={110} defaultValue={current?.note} />
      </label>
      {error && (
        <p role="alert" className="formError">
          {error}
        </p>
      )}
      <button className="d-btn primary">{t("Save changes")}</button>
    </form>
  );
}
export function CustomerCard({ name }: { name: string }) {
  const {
    sample,
    t,
    accounts,
    sales,
    open,
    record,
    manager,
    today,
    branch,
    collections,
    p,
  } = useDash();
  const c = sample.clients.find((c) => c.name === name)!;
  const { total, balance, points } = accounts(name);
  const list = sales.filter((s) => s.customer === name);
  const paid = collections.filter((v) => v.customer === name);
  const fields = [
    ["Purchases (ETB)", format(total, true)],
    ["Credit (ETB)", format(balance, true)],
    ["Credit limit", format(c.limit, true)],
    ["Loyalty points", String(points)],
    ["Next refill", c.due ? c.due + " · " + c.channel : "—"],
  ];
  return (
    <>
      <h3>
        {name}
        {c.phone ? " · " + c.phone : ""}
      </h3>
      {c.note && <p>{c.note}</p>}
      <small className="dim">{t(branch)}</small>
      <dl className="facts">
        {fields.map(([label, v]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="choiceRow">
        {!manager && (
          <button className="d-btn" onClick={() => open("Edit customer", name)}>
            {t("Edit customer")}
          </button>
        )}
        {balance > 0 && !manager && (
          <button
            className="d-btn primary"
            onClick={() => open("Collect payment", name)}
          >
            {t("Collect payment")}
          </button>
        )}
        <button
          className="d-btn"
          onClick={() =>
            printGrid(
              {
                titles: [t("Reference"), t("Date"), t("Credit (ETB)")],
                rows: [
                  ...list
                    .filter((s) => tender(s, "Credit"))
                    .map((s) => [
                      s.key,
                      dayLabel(today, -s.ago, p.am) + " · " + s.time,
                      format(tender(s, "Credit"), true),
                    ]),
                  ...paid.map((v) => [
                    v.method,
                    dayLabel(today, 0, p.am) + " · " + v.time,
                    format(-v.amount, true),
                  ]),
                  [t("Balance"), t(branch), format(balance, true)],
                ],
              },
              name,
              t("Pharmacy records"),
            )
          }
        >
          <Printer size={16} />
          {t("Statement")}
        </button>
      </div>
      {c.due && c.channel !== "None" && (
        <div className="confirmBox">
          <strong>
            {t("Refill reminder")} · {c.channel}
          </strong>
          <p>{t("Logs the reminder without sending a message.")}</p>
          {c.lastReminder ? (
            <p>
              {t("Reminder logged")} · {c.lastReminder}
            </p>
          ) : (
            !manager && (
              <button
                className="textLink"
                onClick={() =>
                  record(
                    {
                      clients: sample.clients.map((v) =>
                        v.name === name ? { ...v, lastReminder: today } : v,
                      ),
                    },
                    "Reminder logged",
                    name,
                    0,
                  )
                }
              >
                {t("Log reminder")}
                <Check size={15} />
              </button>
            )
          )}
        </div>
      )}
      {paid.length > 0 && (
        <>
          <h3>{t("Payments received")}</h3>
          {paid.map((v, i) => (
            <div key={i} className="quickRow">
              {t(v.method)} · {v.time}
              <b>{format(v.amount, true)} ETB</b>
            </div>
          ))}
        </>
      )}
      <h3>{t("Recent sales")}</h3>
      {list.slice(0, 10).map((s) => (
        <button
          key={s.key}
          className="quickRow"
          onClick={() => open("Receipt", s.key)}
        >
          {s.key} · {t(s.method)}
          <b>{format(s.total, true)} ETB</b>
          <ChevronRight size={15} />
        </button>
      ))}
    </>
  );
}
export function CollectionForm({ name }: { name: string }) {
  const { sample, record, accounts, t, open } = useDash();
  const [method, pay] = useState("Cash");
  const { balance } = accounts(name);
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const amount = Math.round(Number(form.get("amount")) * 100);
        if (!amount || amount > balance) return;
        record(
          {
            collections: [
              {
                amount,
                branch: 0,
                method,
                reference: String(form.get("ref") || ""),
                customer: name,
                time: stamp(),
              },
              ...sample.collections,
            ],
          },
          "Payment collected",
          name,
          0,
          format(amount, true) + " ETB · " + method,
        );
        open("Customer", name);
      }}
    >
      <h3>
        {name} · {format(balance, true)} ETB
      </h3>
      <label>
        {t("Amount")} (ETB)
        <input
          type="number"
          name="amount"
          required
          min=".01"
          max={balance / 100}
          step=".01"
          defaultValue={balance / 100}
        />
      </label>
      <label>
        {t("Payment")}
        <select value={method} onChange={(e) => pay(e.target.value)}>
          {payments
            .filter((v) => v !== "Credit")
            .map((v) => (
              <option key={v} value={v}>
                {t(v)}
              </option>
            ))}
        </select>
      </label>
      {method !== "Cash" && (
        <label>
          {t("Reference")}
          <input required name="ref" maxLength={32} />
        </label>
      )}
      <button className="d-btn primary">{t("Record payment")}</button>
    </form>
  );
}
export function VendorForm({ name }: { name: string }) {
  const { sample, record, t, close } = useDash();
  const [error, fail] = useState("");
  const current = sample.suppliers.find((s) => s.name === name);
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const row: Vendor = {
          name: String(form.get("name")).trim(),
          phone: String(form.get("phone")),
          lead: Number(form.get("lead")),
          active: form.has("active"),
        };
        if (
          row.name.length < 2 ||
          (!current &&
            sample.suppliers.some(
              (s) => s.name.toLowerCase() === row.name.toLowerCase(),
            ))
        ) {
          fail(t("Choose a unique name"));
          return;
        }
        if (
          !row.active &&
          (sample.orders.some(
            (o) => o.vendor === name && o.status !== "Received",
          ) ||
            sample.stock.some((b) => b.vendor === name))
        ) {
          fail(t("This supplier has stock or open orders."));
          return;
        }
        record(
          {
            suppliers: current
              ? sample.suppliers.map((s) => (s.name === name ? row : s))
              : [...sample.suppliers, row],
          },
          "Supplier saved",
          row.name,
          0,
        );
        close();
      }}
    >
      <label>
        {t("Supplier")}
        <input
          name="name"
          defaultValue={name}
          readOnly={!!current}
          required
          maxLength={50}
        />
      </label>
      <label>
        {t("Phone")}
        <input name="phone" maxLength={25} defaultValue={current?.phone} />
      </label>
      <label>
        {t("Lead time")} ({t("days")})
        <input
          type="number"
          min={1}
          max={365}
          name="lead"
          defaultValue={current?.lead ?? 3}
          required
        />
      </label>
      <label className="inlineCheck">
        <input
          type="checkbox"
          name="active"
          defaultChecked={current?.active ?? true}
        />
        {t("Active")}
      </label>
      {error && (
        <p className="formError" role="alert">
          {error}
        </p>
      )}
      <button className="d-btn primary">{t("Save changes")}</button>
    </form>
  );
}
export function NewPrescription() {
  const { t, customers, goods, sample, record, close, catalog, branch } =
    useDash();
  const [items, set] = useState<number[]>([]);
  const options = sample.stock.filter((b) => goods(b.id).active);
  const [id, pick] = useState(
    options.find((b) => b.id === 1)?.id ?? options[0]?.id,
  );
  if (!options.length || customers.length < 2)
    return <p>{t("No matching records")}</p>;
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!items.length) return;
        const form = new FormData(e.currentTarget);
        const rx = {
          key: "RX-" + sample.rxIndex,
          customer: String(form.get("customer")),
          items,
          status: "To review",
          time: stamp().slice(0, 5),
          prescriber: String(form.get("license")).trim(),
          note: String(form.get("note")),
        };
        record(
          { queue: [...sample.queue, rx], rxIndex: sample.rxIndex + 1 },
          "Prescription added",
          rx.key,
          0,
        );
        close();
      }}
    >
      <p>
        {t(branch)} · {t("Check the details before saving.")}
      </p>
      <label>
        {t("Customer")}
        <select name="customer">
          {customers.slice(1).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        {t("Prescriber ID")}
        <input
          name="license"
          required
          pattern=".*[^ ].*"
          maxLength={32}
          placeholder="Reference"
        />
      </label>
      <label>
        {t("Product")}
        <select value={id} onChange={(e) => pick(Number(e.target.value))}>
          {catalog.map((v, i) =>
            goods(i).active && sample.stock.some((b) => b.id === i) ? (
              <option key={i} value={i}>
                {v}
              </option>
            ) : null,
          )}
        </select>
      </label>
      <button
        type="button"
        className="d-btn"
        disabled={items.includes(id) || !goods(id).active}
        onClick={() => set([...items, id])}
      >
        <Plus size={16} />
        {t("Add item")}
      </button>
      {items.map((n) => (
        <button
          type="button"
          key={n}
          className="quickRow"
          onClick={() => set(items.filter((v) => v !== n))}
        >
          {catalog[n]}
          <span className="textLink">{t("Remove")}</span>
        </button>
      ))}
      <label>
        {t("Note")}
        <input name="note" maxLength={120} />
      </label>
      <button disabled={!items.length} className="d-btn primary">
        {t("Add to queue")}
      </button>
    </form>
  );
}
