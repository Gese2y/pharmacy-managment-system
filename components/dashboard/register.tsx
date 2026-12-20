import { useEffect, useRef, useState } from "react";
import { Plus, Minus, ScanLine, Trash2 } from "lucide-react";
import { payments, tender, format, type Sale, type Line } from "./data";
import { useDash } from "./state";
import { Pack } from "./art";

export function Register() {
  const {
    t,
    p,
    employee,
    sample,
    record,
    open,
    cashier,
    modal,
    toast,
    screen,
    catalog,
    customers,
    price,
    cost,
    needsRx,
    goods,
    accounts,
  } = useDash();
  const branch = p.scope === 1 ? 1 : 0;
  const [rxKey, setRx] = useState(screen.key);
  const queued = sample.queue.find((r) => r.key === rxKey);
  const [q, set] = useState(""),
    [cart, fill] = useState<Line[]>(
      queued?.items.map((id) => ({ id, qty: 1 })) ||
        (screen.key?.startsWith("product-")
          ? [{ id: Number(screen.key.slice(8)), qty: 1 }]
          : []),
    );
  const [method, pay] = useState("Cash"),
    [customer, assign] = useState(queued?.customer || customers[0]);
  const [linked, link] = useState(!!queued),
    [ref, reference] = useState("");
  const [reviewed, review] = useState(false),
    [apply, reward] = useState(false);
  const [second, split] = useState("Telebirr"),
    [cash, setCash] = useState("");
  const [license, prescribe] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const batches = sample.stock
    .filter((b) => b.branch === branch && b.days > 0 && b.qty > 0)
    .sort((a, b) => a.days - b.days);
  const usable = (id: number) =>
    batches.filter((b) => b.id === id).reduce((a, b) => a + b.qty, 0);
  const match = catalog
    .map((name, id) => ({ id, name, code: goods(id).codes.join(" · ") }))
    .filter(
      (i) =>
        sample.stock.some((b) => b.id === i.id && b.branch === branch) &&
        goods(i.id).active &&
        (!cashier || !needsRx(i.id)) &&
        (i.code + " " + i.name).toLowerCase().includes(q.trim().toLowerCase()),
    );
  const rx = cart.some((l) => needsRx(l.id));

  const client = sample.clients.find((c) => c.name === customer);
  const account = client ? accounts(customer) : null;
  const isSplit = method === "Split payment";
  const controlled = cart.some((l) => goods(l.id).controlled);
  const flagged = cart.some((l) => l.id === client?.flagged);
  const external = ["Telebirr", "CBE Birr", "Bank transfer"].includes(
    isSplit ? second : method,
  );
  const gross = cart.reduce((n, l) => n + l.qty * price(l.id), 0);
  const rate = Math.round(sample.rules.redeem * 100);
  const redeemable = Math.max(
    0,
    Math.min(account?.points || 0, Math.floor((gross - 1) / rate)),
  );
  const points = apply ? redeemable : 0;
  const discount = points * rate,
    total = gross - discount;
  const cashAmount = Math.round(Number(cash) * 100);
  const creditOk =
    method !== "Credit" ||
    (client && account && account.balance + total <= client.limit);
  const validRx =
    !queued ||
    (queued.customer === customer &&
      queued.items.every((id) => cart.some((l) => l.id === id)) &&
      cart.every((l) => !needsRx(l.id) || queued.items.includes(l.id)));
  const vat = gross
    ? Math.round(
        (cart.reduce(
          (n, l) =>
            n +
            (l.qty * price(l.id) * goods(l.id).tax) / (100 + goods(l.id).tax),
          0,
        ) *
          total) /
          gross,
      )
    : 0;
  const allowed =
    cart.length > 0 &&
    validRx &&
    creditOk &&
    (!controlled || !!(queued?.prescriber || license.trim())) &&
    (!flagged || reviewed) &&
    (!isSplit || (cashAmount > 0 && cashAmount < total)) &&
    cart.every((l) => goods(l.id).active && (!cashier || !needsRx(l.id))) &&
    (!external || ref.trim()) &&
    (!rx || (linked && customer !== customers[0])) &&
    (method !== "Credit" || customer !== customers[0]);
  function add(id: number, delta: number) {
    const qty = (cart.find((l) => l.id === id)?.qty || 0) + delta;
    if (qty > usable(id)) return toast(t("Insufficient stock"));
    review(false);
    if (!queued && needsRx(id)) link(false);
    if (!qty) fill(cart.filter((l) => l.id !== id));
    else
      fill(
        cart.some((l) => l.id === id)
          ? cart.map((l) => (l.id === id ? { id, qty } : l))
          : [...cart, { id, qty }],
      );
    set("");
    field.current?.focus();
  }
  function clear() {
    fill([]);
    setRx(undefined);
    review(false);
    reward(false);
    setCash("");
    prescribe("");
    split("Telebirr");
    pay("Cash");
    assign(customers[0]);
    reference("");
    link(false);
    set("");
    field.current?.focus();
  }
  async function complete() {
    if (!allowed) return;
    const issued: Line[] = [];
    for (const item of cart) {
      let left = item.qty;
      for (const b of batches.filter((b) => b.id === item.id)) {
        const qty = Math.min(left, b.qty);
        issued.push({
          id: item.id,
          qty,
          batch: b.key,
          label: catalog[item.id],
          unitPrice: price(item.id),
          controlled: goods(item.id).controlled,
          balance: b.qty - qty,
        });
        left -= qty;
        if (!left) break;
      }
      if (left) return toast(t("Insufficient stock"));
    }
    const key = "SL-" + crypto.randomUUID();
    const sale: Sale = {
      key,
      branch,
      staff: employee,
      customer,
      method,
      ref: external ? ref : undefined,
      ago: 0,
      time: new Date().toLocaleTimeString("en-GB", {
        timeZone: "Africa/Addis_Ababa",
        hour: "2-digit",
        minute: "2-digit",
      }),
      lines: issued,
      total,
      discount,
      vat,
      tin: sample.rules.tins[branch],
      profit: total - issued.reduce((n, l) => n + cost(l.id) * l.qty, 0),
      points: client
        ? Math.floor(total / (sample.rules.earn * 100)) - points
        : 0,
      tenders: isSplit
        ? [
            { method: "Cash", amount: cashAmount },
            {
              method: second,
              amount: total - cashAmount,
              ref: external ? ref : undefined,
            },
          ]
        : [{ method, amount: total, ref: external ? ref : undefined }],
      rx: rx || queued ? queued?.key || "RX-" + key : undefined,
      prescriber:
        rx || queued ? queued?.prescriber || license.trim() || "" : undefined,
      reviewed: flagged && reviewed,
    };
    if (
      !(await record(
        {
          queue:
            queued &&
            linked &&
            queued.customer === customer &&
            queued.items.every((id) => cart.some((l) => l.id === id))
              ? sample.queue.filter((r) => r.key !== rxKey)
              : sample.queue,
          sales: [sale, ...sample.sales],
          stock: sample.stock.map((b) => ({
            ...b,
            qty: b.qty - (issued.find((l) => l.batch === b.key)?.qty || 0),
          })),
        },
        "Sale recorded",
        key,
        branch,
        [
          format(total, true) + " ETB",
          method,
          sale.rx,
          sale.reviewed ? "Flag reviewed" : null,
        ]
          .filter(Boolean)
          .join(" · "),
      ))
    )
      return;
    clear();
    open("Receipt", key);
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || document.querySelector("dialog[open]")) return;
      if (e.key === "Escape" || e.key === "F2") {
        e.preventDefault();
        clear();
      }
      if (e.key === "F4") {
        e.preventDefault();
        complete();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div className="dashGrid checkout">
      <section className="tile">
        <div className="filters">
          <label>
            <ScanLine size={19} />
            <input
              autoFocus
              ref={field}
              aria-label={t("Product")}
              placeholder={t("Search product or barcode")}
              value={q}
              onChange={(e) => set(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && match.length) add(match[0].id, 1);
              }}
            />
          </label>
        </div>
        <div className="catalog">
          {match.map(({ id, name, code }) => (
            <button
              className="quickRow"
              key={id}
              disabled={!usable(id)}
              onClick={() => add(id, 1)}
            >
              <Pack id={id} />
              <span>
                {name}
                {needsRx(id) && " · Rx"}
                <small>
                  {code} · {usable(id)} {t("units")}
                </small>
              </span>
              <b>{format(price(id))} ETB</b>
              <Plus size={16} />
            </button>
          ))}
          {!match.length && <p className="blank">{t("No matching records")}</p>}
        </div>
      </section>
      <section className="tile cart">
        <div className="tileTitle">
          <h2>{t("New sale")}</h2>
          <button onClick={clear} className="textLink">
            {t("Clear")} · Esc
          </button>
        </div>
        <div className="basket">
          {cart.map((l) => (
            <div key={l.id} className="quickRow">
              <span>
                {catalog[l.id]}
                <small>{format(l.qty * price(l.id), true)} ETB</small>
                {goods(l.id).pack > 1 && (
                  <button
                    className="textLink"
                    onClick={() => add(l.id, goods(l.id).pack)}
                  >
                    + {t("Pack")} ({goods(l.id).pack})
                  </button>
                )}
              </span>
              <button
                className="d-round"
                aria-label={t("Remove")}
                onClick={() => add(l.id, -1)}
              >
                {l.qty > 1 ? <Minus size={15} /> : <Trash2 size={15} />}
              </button>
              {l.qty}
              <button
                className="d-round"
                aria-label={t("Add")}
                onClick={() => add(l.id, 1)}
              >
                <Plus size={15} />
              </button>
            </div>
          ))}
          {!cart.length && (
            <p className="blank">{t("Select a product to start")}</p>
          )}
        </div>
        <div className="d-form">
          <label>
            {t("Customer")}
            <select
              value={customer}
              disabled={!!queued}
              onChange={(e) => {
                reward(false);
                review(false);
                assign(e.target.value);
                link(false);
              }}
            >
              {customers.map((c) => (
                <option key={c} value={c}>
                  {t(c)}
                </option>
              ))}
            </select>
          </label>
          {!validRx && (
            <span className="formError">
              {t("Match the queued prescription before checkout.")}
            </span>
          )}
          {controlled && !queued?.prescriber && (
            <label>
              {t("Prescriber ID")}
              <input
                required
                value={license}
                onChange={(e) => prescribe(e.target.value)}
                maxLength={30}
              />
            </label>
          )}
          {flagged && (
            <label className="confirm">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => review(e.target.checked)}
              />
              {t("Review customer flag")} · {catalog[client!.flagged!]}{" "}
              {client?.note}
            </label>
          )}
          {redeemable > 0 && (
            <label className="inlineCheck">
              <input
                type="checkbox"
                checked={apply}
                onChange={(e) => reward(e.target.checked)}
              />
              {t("Redeem points")} · {redeemable} (−
              {format(redeemable * rate, true)} ETB)
            </label>
          )}
          {rx && (
            <label className="confirm">
              <input
                type="checkbox"
                checked={linked}
                onChange={(e) => link(e.target.checked)}
                disabled={customer === customers[0]}
              />
              {t("Select a customer and link a prescription")}
            </label>
          )}
          <label>
            {t("Payment")}
            <select
              value={method}
              onChange={(e) => {
                pay(e.target.value);
                reference("");
              }}
            >
              {[...payments, "Split payment"].map((m) => (
                <option key={m} value={m}>
                  {t(m)}
                </option>
              ))}
            </select>
          </label>
          {!creditOk && (
            <span className="formError">
              {t(
                client
                  ? "Credit limit exceeded"
                  : "Select a registered customer",
              )}
            </span>
          )}
          {isSplit && (
            <div className="formPair">
              <label>
                {t("Cash")} (ETB)
                <input
                  aria-label={t("Cash amount")}
                  type="number"
                  min="0.01"
                  max={(total - 1) / 100}
                  step=".01"
                  value={cash}
                  onChange={(e) => setCash(e.target.value)}
                />
              </label>
              <label>
                {t("Balance")} · {format(Math.max(0, total - cashAmount), true)}{" "}
                ETB
                <select
                  aria-label={t("Second payment")}
                  value={second}
                  onChange={(e) => {
                    split(e.target.value);
                    reference("");
                  }}
                >
                  {payments.slice(1, -1).map((m) => (
                    <option value={m} key={m}>
                      {t(m)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {external && (
            <label>
              {t("Reference")}
              <input
                maxLength={32}
                placeholder={t("Reference")}
                value={ref}
                onChange={(e) => reference(e.target.value)}
              />
            </label>
          )}
          <button
            className="d-btn primary"
            disabled={!allowed}
            onClick={complete}
          >
            {t("Pay")} {format(total, true)} ETB · F4
          </button>
        </div>
      </section>
    </div>
  );
}
export function Drawer() {
  const { t, sample, sales, record } = useDash();
  const d = sample.drawer;
  const active = d && d.closing === undefined;
  const [entry, set] = useState("");
  const cash = sales
    .filter((s) => s.ago === 0)
    .reduce((n, s) => n + tender(s, "Cash"), 0);
  const expected = d ? cash - d.opening + d.amount : 0;
  return (
    <section className="tile settingsBox">
      <h2>{t(active ? "Close shift" : "Open shift")}</h2>
      {d && (
        <label>
          {t("Opening float")} <strong>{format(d.amount, true)} ETB</strong>
        </label>
      )}
      {active && (
        <label>
          {t("Expected cash")} <strong>{format(expected, true)} ETB</strong>
        </label>
      )}
      {d && d.closing !== undefined && (
        <label>
          {t("Variance")}
          <strong>{format(d.closing, true)} ETB</strong>
        </label>
      )}
      <form
        className="d-form"
        onSubmit={(e) => {
          e.preventDefault();
          const amount = Math.round(Number(entry) * 100);
          record(
            {
              drawer: active
                ? { ...d, closing: amount - expected }
                : { opening: cash, amount },
            },
            active ? "Shift closed" : "Shift opened",
            "Drawer",
            1,
            undefined,
            amount,
          );
          set("");
        }}
      >
        <label>
          {t(active ? "Counted cash" : "Opening float")} (ETB)
          <input
            type="number"
            min={0}
            max={10000000}
            step=".01"
            required
            value={entry}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button className="d-btn primary">
          {t(active ? "Close shift" : "Open shift")}
        </button>
      </form>
    </section>
  );
}
