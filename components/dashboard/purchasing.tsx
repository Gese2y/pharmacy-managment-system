"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  ChevronRight,
  Download,
  FileText,
  List,
  MessageSquare,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useDash } from "./state";
import { branches, format, type Batch, type Branch, type Order } from "./data";
import { Pack } from "./art";
import { DataTable } from "./table";
import { BranchFilter } from "./workspace";

// Purchasing screens that replace the default page title with their own header.
export const purchasingPages = [
  "Purchase order",
  "New order",
  "Edit order",
  "Messages",
  "Receive without order",
  "Receive goods",
  "Reorder",
];
// Order codes carry a UUID. Show the readable prefix, e.g. PO-30643d50.
export const short = (key: string) =>
  key.match(/^(?:[A-Z]+-)+[0-9a-f]{8}(?=-)/)?.[0] ?? key;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
// Notes the API posts for proposals and decisions, shown as events, not bubbles.
const automatic =
  /^(Updated the order: |Approved the changes|Rejected the changes)/;
const stage: Record<string, number> = {
  Draft: 0,
  Sent: 1,
  Confirmed: 2,
  "In transit": 2,
  "Partially received": 2,
  Received: 3,
};
const receivable = ["Confirmed", "In transit", "Partially received"];
const editable = ["Sent", "Confirmed", "In transit", "Partially received"];
const todayBranch = (actor: { Branch: number }) =>
  (actor.Branch === -1 ? 0 : actor.Branch) as Branch;

function useWhen() {
  const { t, today, p } = useDash();
  return (at: string) => {
    if (!at) return t("Just now");
    const [day, time] = at.split(" ");
    const diff = Math.round((Date.parse(today) - Date.parse(day)) / 86400000);
    const label =
      diff === 0
        ? t("Today")
        : diff === 1
          ? t("Yesterday")
          : new Date(day + "T12:00:00Z").toLocaleDateString(
              p.am ? "am-ET" : "en-GB",
              { day: "numeric", month: "long", timeZone: "UTC" },
            );
    return label + ", " + time;
  };
}
function Status({ status }: { status: string }) {
  const { t } = useDash();
  return (
    <span className={"status st-" + status.replaceAll(" ", "")}>
      {t(status)}
    </span>
  );
}
export function PageHead({
  title,
  sub,
  chips,
  back = "Purchasing",
  backKey,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  chips?: React.ReactNode;
  back?: string;
  backKey?: string;
}) {
  const { t, go } = useDash();
  return (
    <div className="workTitle poHead">
      <div>
        <button className="backHome" onClick={() => go(back, backKey)}>
          ← {t(back === "Purchase order" ? "Order" : back)}
        </button>
        <h1>
          {title}
          {chips}
        </h1>
        {sub && <p className="poSub">{sub}</p>}
      </div>
      <div className="workActions">
        <BranchFilter />
      </div>
    </div>
  );
}
export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  const { t } = useDash();
  return (
    <dl className="poFacts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{t(k)}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
function Total({ label = "Total", value }: { label?: string; value: number }) {
  const { t } = useDash();
  return (
    <div className="poTotal">
      <small>{t(label)}</small>
      <strong>
        {format(value, true)}
        <span>ETB</span>
      </strong>
    </div>
  );
}
function Note({ title, text }: { title: string; text: string }) {
  return (
    <div className="poNote">
      <b>{title}</b>
      <p>{text}</p>
    </div>
  );
}
function Qty({
  value,
  onChange,
  label,
  min = 1,
  max = 99999,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  min?: number;
  max?: number;
}) {
  const { t } = useDash();
  return (
    <div className="qty">
      <button
        type="button"
        aria-label={t("Decrease") + " · " + label}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus size={15} />
      </button>
      <input
        type="number"
        aria-label={label}
        required
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(Math.trunc(Number(e.target.value)))}
      />
      <button
        type="button"
        aria-label={t("Increase") + " · " + label}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  );
}
export function VendorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (name: string) => void;
}) {
  const { t, sample } = useDash();
  const [open, toggle] = useState(false);
  const [q, search] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) toggle(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const active = sample.suppliers.filter((v) => v.active).map((v) => v.name);
  const recent = [...new Set(sample.orders.map((o) => o.vendor))]
    .filter((v) => active.includes(v))
    .slice(0, 4);
  const found = active.filter((v) =>
    v.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const option = (group: string) => (v: string) => (
    <button
      type="button"
      role="option"
      aria-selected={v === value}
      key={group + v}
      onClick={() => {
        onChange(v);
        toggle(false);
        search("");
      }}
    >
      <span className="initials">{initials(v)}</span>
      {v}
      {v === value && <Check size={17} />}
    </button>
  );
  return (
    <div className="vendorPick" ref={ref}>
      <button
        type="button"
        className="vendorChosen"
        aria-expanded={open}
        aria-label={t("Change supplier") + " · " + value}
        onClick={() => toggle(true)}
      >
        <span className="initials">{initials(value)}</span>
        <b>{value}</b>
        <span className="textLink">{t("Change")}</span>
      </button>
      {open && (
        <div className="pickList">
          <label className="pickSearch">
            <Search size={18} />
            <input
              autoFocus
              placeholder={t("Type a supplier name")}
              aria-label={t("Type a supplier name")}
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div role="listbox" aria-label={t("Supplier")}>
            {!q && recent.length > 0 && (
              <>
                <small>{t("Recently used")}</small>
                {recent.map(option("recent"))}
              </>
            )}
            <small>
              {q
                ? t("Matching suppliers")
                : t("All suppliers") + " · " + active.length}
            </small>
            {found.map(option("all"))}
            {!found.length && (
              <p className="blank">{t("No matching records")}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Thread({ o, fresh }: { o: Order; fresh: Set<number> }) {
  const { t, sample, store } = useDash();
  const when = useWhen();
  const notes = o.notes ?? [];
  if (!notes.length) return <p className="blank">{t("No messages yet")}</p>;
  const first = notes.findIndex((n) => n.id != null && fresh.has(n.id));
  const other = store ? o.vendor : branches[o.branch];
  return (
    <div className="thread">
      {notes.map((n, i) => {
        const mine =
          n.staff != null
            ? n.staff === sample.actor.ID
            : n.by === sample.actor.Name;
        const who = mine ? t("You") : n.by;
        return (
          <Fragment key={n.id ?? i}>
            {i === first && (
              <div className="newLine">
                <span>{t("New")}</span>
              </div>
            )}
            {automatic.test(n.body) ? (
              (n.body.startsWith("Updated")
                ? n.body.replace(/^Updated the order: /, "").split("; ")
                : [""]
              ).map((change, j) => (
                <div className="event" key={j}>
                  <span className="sq">
                    <ArrowLeftRight size={18} />
                  </span>
                  <span>
                    <b>
                      {who}{" "}
                      {change
                        ? t("changed") + " " + change
                        : t(
                            n.body.startsWith("Approved")
                              ? "approved the changes"
                              : "rejected the changes",
                          )}
                    </b>
                    <small>{when(n.at)}</small>
                  </span>
                </div>
              ))
            ) : (
              <div className={"bubble" + (mine ? " mine" : "")}>
                {!mine && <span className="initials">{initials(other)}</span>}
                <div>
                  <small>
                    <b>{mine ? t("You") : other}</b> · {when(n.at)}
                  </small>
                  <p>{n.body}</p>
                </div>
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
function Composer({ o }: { o: Order }) {
  const { t, record, sample, employee, store } = useDash();
  const [text, write] = useState("");
  return (
    <form
      className="composer"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = text.trim();
        if (!body) return;
        const sent = await record(
          {
            orders: sample.orders.map((row) =>
              row.key === o.key
                ? {
                    ...row,
                    notes: [
                      ...(row.notes ?? []),
                      { by: employee, body, at: "" },
                    ],
                  }
                : row,
            ),
          },
          "Note added",
          o.key,
          o.branch,
          body,
        );
        if (sent) write("");
      }}
    >
      <input
        aria-label={t("Message")}
        placeholder={
          t("Write to") + " " + (store ? o.vendor : t(branches[o.branch]))
        }
        maxLength={500}
        value={text}
        onChange={(e) => write(e.target.value)}
      />
      <button className="d-btn primary" disabled={!text.trim()}>
        {t("Send")}
      </button>
    </form>
  );
}

export function PurchasingList() {
  const { t, orders, store, supplier, go, messages, orderValue, screen } =
    useDash();
  type Group = [string, typeof List, (s: string) => boolean];
  const draft: Group = ["Draft", FileText, (s) => s === "Draft"];
  const groups: Group[] = [
    ["All", List, () => true],
    ...(supplier ? [] : [draft]),
    ["Sent", Send, (s) => s === "Sent"],
    ["Confirmed", ShieldCheck, (s) => receivable.includes(s)],
    ["Received", Package, (s) => s === "Received"],
  ];
  const [group, pick] = useState(
    groups.some((g) => g[0] === screen.key) ? screen.key! : "All",
  );
  const shown = orders.filter((o) =>
    groups.find((g) => g[0] === group)![2](o.status),
  );
  const unread = (key: string) =>
    messages.filter((m) => m.order === key).length;
  return (
    <>
      <div className="poCards">
        {groups.map(([name, Icon, test], i) => {
          const list = orders.filter((o) => test(o.status));
          return (
            <button
              key={name}
              className={"tile poCard c-" + name}
              aria-pressed={group === name}
              onClick={() => pick(name)}
            >
              {i > 1 && (
                <i className="poArrow" aria-hidden>
                  <ChevronRight size={14} />
                </i>
              )}
              <span className="sq">
                <Icon size={20} />
              </span>
              <span>
                <b>{list.length}</b> {t(name)}
                <small>
                  {format(
                    list.reduce((n, o) => n + orderValue(o), 0),
                    true,
                  )}{" "}
                  ETB
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <DataTable
        key={group}
        title="Purchase orders"
        // Exact status within the selected card, e.g. In transit or Cancelled.
        filter={5}
        grid={{
          titles: [
            "Order",
            "Supplier",
            "Branch",
            "Units",
            "Total (ETB)",
            "Status",
          ],
          rows: shown.map((o) => [
            short(o.key),
            o.vendor,
            branches[o.branch],
            o.lines.reduce((a, b) => a + b.qty, 0),
            format(orderValue(o), true),
            o.status,
          ]),
        }}
        badge={(i) => {
          const o = shown[i];
          const count = unread(o.key);
          return (
            <>
              {store &&
                o.status === "Sent" &&
                o.lines.some((l) => l.proposed != null) && (
                  <span className="chip review">{t("Review")}</span>
                )}
              {count > 0 && (
                <span className="chip unread">
                  <MessageSquare size={13} />
                  {count} {t("new")}
                </span>
              )}
            </>
          );
        }}
        onSelect={(i) => go("Purchase order", shown[i].key)}
        actions={
          store ? (
            <>
              <button className="d-btn primary" onClick={() => go("New order")}>
                <Plus size={16} />
                {t("New order")}
              </button>
              <button className="d-btn" onClick={() => go("Reorder")}>
                <RefreshCw size={16} />
                {t("Reorder")}
              </button>
              <button
                className="d-btn"
                onClick={() => go("Receive without order")}
              >
                <Download size={16} />
                {t("Receive without order")}
              </button>
            </>
          ) : null
        }
      />
    </>
  );
}

function Stepper({ status }: { status: string }) {
  const { t } = useDash();
  const at = stage[status] ?? -1;
  const steps: [string, string, typeof FileText][] = [
    ["Draft", "Items and prices", FileText],
    ["Sent", "With the supplier", Send],
    [
      "Confirmed",
      status === "In transit" ? "On the way" : "Supplier accepted",
      ShieldCheck,
    ],
    [
      "Received",
      status === "Partially received" ? "Partly received" : "In stock",
      Package,
    ],
  ];
  return (
    <ol className="tile stepper" aria-label={t("Order progress")}>
      {steps.map(([name, sub, Icon], i) => {
        const done = i < at || status === "Received";
        const now = i === at && status !== "Received";
        return (
          <li
            key={name}
            className={done ? "done" : now ? "now" : ""}
            aria-current={now ? "step" : undefined}
          >
            <span>{done ? <Check size={18} /> : <Icon size={18} />}</span>
            <b>{t(name)}</b>
            <small>{t(sub)}</small>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderPage({ code }: { code: string }) {
  const {
    t,
    orders,
    sample,
    record,
    go,
    store,
    supplier,
    catalog,
    cost,
    orderValue,
    messages,
    readMessages,
    today,
  } = useDash();
  const when = useWhen();
  const o =
    orders.find((x) => x.key === code) ??
    sample.orders.find((x) => x.key === code);
  // Unread when the page opened, kept so the "New" line stays after reading.
  const [fresh] = useState(
    () => new Set(messages.filter((m) => m.order === code).map((m) => m.id)),
  );
  const [approved, approve] = useState(false);
  useEffect(() => {
    readMessages(code);
  }, [code]);
  if (!o)
    return (
      <>
        <PageHead title={short(code)} />
        <p className="tile blank">{t("No matching records")}</p>
      </>
    );
  const price = (l: Order["lines"][number]) => l.unitPrice ?? cost(l.id);
  const units = o.lines.reduce((n, l) => n + l.qty, 0);
  const received = o.lines.reduce((n, l) => n + (l.received ?? 0), 0);
  const pending = o.lines.some((l) => l.proposed != null);
  const changes = o.lines.filter(
    (l) => l.proposed != null && l.proposed !== l.qty,
  );
  const offered = (l: Order["lines"][number]) => l.proposed ?? l.qty;
  const proposalTotal = o.lines.reduce((n, l) => n + offered(l) * price(l), 0);
  const quoting = supplier && o.status === "Sent";
  const showReceived = received > 0 || o.status === "Partially received";
  const deliver = t(branches[o.branch]);
  const proposal = [...(o.notes ?? [])]
    .reverse()
    .find((n) => n.body.startsWith("Updated the order: "));
  const act = (action: string, change: Partial<Order> = {}) =>
    record(
      {
        orders: sample.orders.map((row) =>
          row.key === o.key ? { ...row, ...change } : row,
        ),
      },
      action,
      o.key,
      o.branch,
    );
  const chips = (
    <span className="chips">
      <Status status={o.status} />
      {pending && (
        <span className="chip review">
          {changes.length}{" "}
          {t(changes.length === 1 ? "change to review" : "changes to review")}
        </span>
      )}
      {fresh.size > 0 && (
        <a className="chip unread" href="#poMessages">
          <MessageSquare size={15} />
          {fresh.size} {t(fresh.size === 1 ? "new message" : "new messages")}
        </a>
      )}
    </span>
  );
  const product = (id: number) => (
    <span className="itemName">
      <Pack id={id} />
      {catalog[id]}
    </span>
  );
  const items = quoting ? (
    <section className="tile">
      <h2>{t("Items")}</h2>
      <p className="poSub">
        {t("Quote your unit prices and the quantity you can supply.")}
      </p>
      <div className="hScroll">
        <table className="poTable">
          <thead>
            <tr>
              <th>{t("Product")}</th>
              <th>{t("Ordered")}</th>
              <th>{t("Available")}</th>
              <th>{t("Unit price (ETB)")}</th>
            </tr>
          </thead>
          <tbody>
            {o.lines.map((l) => (
              <tr key={l.id}>
                <td>{product(l.id)}</td>
                <td>{l.qty}</td>
                <td>
                  <input
                    form="deliveryForm"
                    type="number"
                    name={"qty-" + l.id}
                    aria-label={t("Available quantity") + " · " + catalog[l.id]}
                    required
                    min={0}
                    max={l.qty}
                    defaultValue={offered(l)}
                  />
                </td>
                <td>
                  <input
                    form="deliveryForm"
                    type="number"
                    name={"price-" + l.id}
                    aria-label={t("Unit price (ETB)") + " · " + catalog[l.id]}
                    required
                    min={0.01}
                    max={1000000}
                    step={0.01}
                    defaultValue={price(l) / 100}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  ) : pending ? (
    <section className="tile">
      <h2>
        {o.vendor} {t("proposes")} {changes.length}{" "}
        {t(changes.length === 1 ? "change" : "changes")}
      </h2>
      <p className="poSub">
        {proposal
          ? t("Sent by") + " " + proposal.by + ", " + when(proposal.at) + ". "
          : ""}
        {t("The order is not confirmed until you decide.")}
      </p>
      <div className="hScroll">
        <table className="poTable">
          <thead>
            <tr>
              <th>{t("Product")}</th>
              <th>{t("Ordered")}</th>
              <th>{t("Offered")}</th>
              <th>{t("Unit cost")}</th>
              <th>{t("Line total")}</th>
            </tr>
          </thead>
          <tbody>
            {o.lines.map((l) => {
              const diff = l.qty - offered(l);
              return (
                <tr key={l.id}>
                  <td>{product(l.id)}</td>
                  <td>{l.qty}</td>
                  <td>
                    <span className={"offer" + (diff ? " changed" : "")}>
                      <b>{offered(l)}</b>
                      <small>
                        {!diff
                          ? t("No change")
                          : !offered(l)
                            ? t("Not available")
                            : diff + " " + t("fewer")}
                      </small>
                    </span>
                  </td>
                  <td>{format(price(l), true)}</td>
                  <td>
                    <b>{format(offered(l) * price(l), true)}</b>
                    {diff > 0 && <s>{format(l.qty * price(l), true)}</s>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  ) : (
    <section className="tile">
      <h2>{t("Items")}</h2>
      <div className="hScroll">
        <table className="poTable">
          <thead>
            <tr>
              <th>{t("Product")}</th>
              <th>{t("Units")}</th>
              {showReceived && <th>{t("Received")}</th>}
              <th>{t("Unit cost")}</th>
              <th>{t("Line total")}</th>
            </tr>
          </thead>
          <tbody>
            {o.lines.map((l) => (
              <tr key={l.id}>
                <td>{product(l.id)}</td>
                <td>{l.qty}</td>
                {showReceived && <td>{l.received ?? 0}</td>}
                <td>{format(price(l), true)}</td>
                <td>
                  <b>{format(l.qty * price(l), true)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
  const next: [string, string] =
    o.status === "Draft"
      ? [
          t("Next: send it to") + " " + o.vendor,
          t("Check the items first. You can still edit a draft."),
        ]
      : o.status === "Sent"
        ? supplier
          ? pending
            ? [
                t("Waiting for the store keeper"),
                t("Waiting for the store keeper to approve your changes."),
              ]
            : [
                t("Next: confirm the order"),
                t("Check prices and quantities, then confirm."),
              ]
          : [
              t("Waiting for") + " " + o.vendor,
              t("The supplier confirms the order before delivery."),
            ]
        : o.status === "Confirmed"
          ? supplier
            ? [
                t("Next: send the goods"),
                t("Mark the order in transit when it leaves your store."),
              ]
            : [
                t("Next: receive the goods"),
                o.vendor + " " + t("has accepted this order."),
              ]
          : o.status === "In transit"
            ? supplier
              ? [
                  t("On the way"),
                  t("The pharmacy receives it at") + " " + deliver + ".",
                ]
              : [
                  t("Next: receive the goods"),
                  o.vendor + " " + t("has sent this order."),
                ]
            : o.status === "Partially received"
              ? [
                  t("Partly received"),
                  received +
                    " " +
                    t("of") +
                    " " +
                    units +
                    " " +
                    t("units received. The rest stays on backorder."),
                ]
              : o.status === "Received"
                ? [
                    t("Order complete"),
                    (received || units) +
                      " " +
                      t("units received at") +
                      " " +
                      deliver +
                      ".",
                  ]
                : [
                    t("Order cancelled"),
                    t("None of the items were available."),
                  ];
  const decision = store && pending && o.status === "Sent";
  const side = decision ? (
    <aside className="tile poSide">
      <h2>{t("Your decision")}</h2>
      <Facts
        rows={[
          ["Supplier", o.vendor],
          ["Deliver to", deliver],
          ["Your order", format(orderValue(o), true) + " ETB"],
          ["Difference", format(proposalTotal - orderValue(o), true) + " ETB"],
        ]}
      />
      <Total label="New total if you approve" value={proposalTotal} />
      <button
        className="d-btn primary"
        onClick={async () => {
          if (await act("Changes approved")) approve(true);
        }}
      >
        {t("Approve changes")}
      </button>
      <button className="d-btn" onClick={() => act("Changes rejected")}>
        {t("Reject changes")}
      </button>
    </aside>
  ) : (
    <aside className="poSide">
      <div className="tile">
        {approved && !pending && o.status === "Sent" && (
          <p className="poDone" role="status">
            {t("Changes approved. The order is now")} {units} {t("units")}.
          </p>
        )}
        <h2>{t("Order summary")}</h2>
        <Facts
          rows={[
            ["Supplier", o.vendor],
            ["Deliver to", deliver],
            [
              "Order size",
              o.lines.length +
                " " +
                t(o.lines.length === 1 ? "item" : "items") +
                ", " +
                units +
                " " +
                t("units"),
            ],
            ...(o.eta ? [["Delivery date", o.eta] as [string, string]] : []),
            ...(o.invoice ? [["Invoice", o.invoice] as [string, string]] : []),
          ]}
        />
        <Total value={orderValue(o)} />
        <Note title={next[0]} text={next[1]} />
        {store && o.status === "Draft" && (
          <>
            <button
              className="d-btn primary"
              onClick={() => act("Sent", { status: "Sent" })}
            >
              {t("Send order")}
            </button>
            <button className="d-btn" onClick={() => go("Edit order", o.key)}>
              {t("Edit order")}
            </button>
          </>
        )}
        {store && receivable.includes(o.status) && (
          <button
            className="d-btn primary"
            onClick={() => go("Receive goods", o.key)}
          >
            {t("Receive goods")}
          </button>
        )}
        {store && o.status === "Partially received" && (
          <button
            className="d-btn"
            onClick={() => act("Remainder closed", { status: "Received" })}
          >
            {t("Close remainder")}
          </button>
        )}
        {supplier && o.status === "Sent" && (
          <button
            className="d-btn primary"
            disabled={pending}
            onClick={() => act("Confirmed", { status: "Confirmed" })}
          >
            {t("Confirm order")}
          </button>
        )}
        {supplier && ["Confirmed", "Partially received"].includes(o.status) && (
          <button
            className="d-btn primary"
            onClick={() => act("In transit", { status: "In transit" })}
          >
            {t("Mark in transit")}
          </button>
        )}
      </div>
      {supplier && editable.includes(o.status) && (
        <form
          id="deliveryForm"
          className="tile d-form"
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
          }}
        >
          <h2>{t("Delivery details")}</h2>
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
          <button className="d-btn">
            {t(
              o.status === "Sent"
                ? "Save prices and delivery"
                : "Save delivery details",
            )}
          </button>
        </form>
      )}
    </aside>
  );
  return (
    <>
      <PageHead title={short(o.key)} chips={chips} sub={o.key} />
      <Stepper status={o.status} />
      <div className="poGrid">
        <div className="poMain">
          {items}
          {o.status !== "Draft" && (
            <section className="tile" id="poMessages">
              <div className="tileTitle">
                <h2>{t("Messages")}</h2>
                {(store || supplier) && (
                  <button
                    className="textLink"
                    onClick={() => go("Messages", o.key)}
                  >
                    {t("All messages")}
                  </button>
                )}
              </div>
              <Thread o={o} fresh={fresh} />
              {(store || supplier) && <Composer o={o} />}
            </section>
          )}
        </div>
        {side}
      </div>
    </>
  );
}

export function OrderForm({ code }: { code?: string }) {
  const { t, sample, goods, record, go, catalog } = useDash();
  const draft = code
    ? sample.orders.find((o) => o.key === code && o.status === "Draft")
    : undefined;
  const active = sample.suppliers.filter((v) => v.active).map((v) => v.name);
  const [vendor, choose] = useState(
    draft?.vendor ||
      sample.orders.map((o) => o.vendor).find((v) => active.includes(v)) ||
      active[0] ||
      "",
  );
  const [lines, set] = useState<
    { id: number; qty: number; unitPrice: number }[]
  >(
    draft?.lines.map((l) => ({
      id: l.id,
      qty: l.qty,
      unitPrice: l.unitPrice ?? goods(l.id).cost,
    })) ?? [],
  );
  const products = sample.products
    .map((_, i) => i)
    .filter((i) => goods(i).active);
  if (code && !draft)
    return (
      <>
        <PageHead title={short(code)} />
        <p className="tile blank">{t("Only draft orders can be edited.")}</p>
      </>
    );
  if (!vendor || !products.length)
    return (
      <>
        <PageHead title={t("New order")} />
        <p className="tile blank">{t("No matching records")}</p>
      </>
    );
  const branch = draft?.branch ?? todayBranch(sample.actor);
  const unused = products.filter((i) => !lines.some((l) => l.id === i));
  const total = lines.reduce((n, l) => n + l.qty * l.unitPrice, 0);
  const units = lines.reduce((n, l) => n + l.qty, 0);
  const valid =
    lines.length > 0 && lines.every((l) => l.qty >= 1 && l.qty <= 99999);
  const change = (i: number, patch: Partial<(typeof lines)[number]>) =>
    set(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <>
      <PageHead
        title={draft ? t("Edit") + " " + short(draft.key) : t("New order")}
        sub={t(
          draft
            ? "Change the supplier, items or quantities of this draft."
            : "Pick a supplier, add the items, then save the order as a draft.",
        )}
        back={draft ? "Purchase order" : "Purchasing"}
        backKey={draft?.key}
      />
      <div className="poGrid">
        <div className="poMain">
          <section className="tile">
            <h2>{t("Supplier")}</h2>
            <VendorPicker value={vendor} onChange={choose} />
          </section>
          <section className="tile">
            <h2>{t("Items")}</h2>
            {lines.length ? (
              <div className="hScroll">
                <table className="poTable poEdit">
                  <thead>
                    <tr>
                      <th>{t("Product")}</th>
                      <th>{t("Quantity")}</th>
                      <th>{t("Unit cost")}</th>
                      <th>{t("Line total")}</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {lines.map((l, i) => (
                      <tr key={l.id} className="orderLine">
                        <td>
                          <span className="itemName">
                            <Pack id={l.id} />
                            <select
                              aria-label={t("Product") + " " + (i + 1)}
                              value={l.id}
                              onChange={(e) => {
                                const id = Number(e.target.value);
                                change(i, { id, unitPrice: goods(id).cost });
                              }}
                            >
                              {[l.id, ...unused]
                                .sort((a, b) => a - b)
                                .map((id) => (
                                  <option key={id} value={id}>
                                    {catalog[id]}
                                  </option>
                                ))}
                            </select>
                          </span>
                        </td>
                        <td>
                          <Qty
                            label={t("Quantity") + " · " + catalog[l.id]}
                            value={l.qty}
                            onChange={(qty) => change(i, { qty })}
                          />
                        </td>
                        <td>{format(l.unitPrice, true)}</td>
                        <td>
                          <b>{format(l.qty * l.unitPrice, true)}</b>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="d-round"
                            aria-label={t("Remove") + " · " + catalog[l.id]}
                            onClick={() => set(lines.filter((_, j) => j !== i))}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="blank">{t("Add the products to order.")}</p>
            )}
            <button
              type="button"
              className="d-btn addItem"
              disabled={!unused.length}
              onClick={() =>
                set([
                  ...lines,
                  { id: unused[0], qty: 1, unitPrice: goods(unused[0]).cost },
                ])
              }
            >
              <Plus size={16} />
              {t("Add item")}
            </button>
          </section>
        </div>
        <aside className="poSide">
          <div className="tile">
            <h2>{t("Order summary")}</h2>
            <Facts
              rows={[
                ["Supplier", vendor],
                ["Deliver to", t(branches[branch])],
                ["Items", lines.length],
                ["Units", units],
              ]}
            />
            <Total value={total} />
            <button
              className="d-btn primary"
              disabled={!valid}
              onClick={() => {
                const order: Order = {
                  ...draft,
                  key: draft?.key ?? "PO-" + crypto.randomUUID(),
                  vendor,
                  lines,
                  branch,
                  status: "Draft",
                };
                record(
                  {
                    orders: draft
                      ? sample.orders.map((o) => (o === draft ? order : o))
                      : [order, ...sample.orders],
                  },
                  draft ? "Draft updated" : "Draft orders created",
                  order.key,
                  branch,
                );
                go("Purchase order", order.key);
              }}
            >
              {t(draft ? "Save changes" : "Create draft")}
            </button>
            <button
              className="d-btn"
              onClick={() =>
                draft ? go("Purchase order", draft.key) : go("Purchasing")
              }
            >
              {t("Cancel")}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}

export function MessagesPage({ code }: { code?: string }) {
  const { t, orders, messages, readMessages, store, go, orderValue, sample } =
    useDash();
  const when = useWhen();
  const [q, search] = useState("");
  const [tab, show] = useState<"All" | "New">("All");
  const unread = (key: string) =>
    messages.filter((m) => m.order === key).length;
  const name = (o: Order) => (store ? o.vendor : t(branches[o.branch]));
  const threads = orders
    .filter((o) => o.status !== "Draft" && (o.notes?.length ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.notes!.at(-1)!.id ?? 0) - (a.notes!.at(-1)!.id ?? 0) ||
        b.notes!.at(-1)!.at.localeCompare(a.notes!.at(-1)!.at),
    );
  const [selected, select] = useState(
    threads.some((o) => o.key === code) ? code : threads[0]?.key,
  );
  // Unread message ids per thread when it was first opened, for the "New" line.
  const fresh = useRef(new Map<string, Set<number>>());
  const open = (key?: string) => {
    if (!key) return;
    if (!fresh.current.has(key))
      fresh.current.set(
        key,
        new Set(messages.filter((m) => m.order === key).map((m) => m.id)),
      );
    readMessages(key);
  };
  useEffect(() => open(selected), [selected]);
  const total = messages.filter((m) =>
    threads.some((o) => o.key === m.order),
  ).length;
  const list = threads.filter(
    (o) =>
      (tab === "All" || unread(o.key) > 0) &&
      (name(o) + " " + o.key).toLowerCase().includes(q.trim().toLowerCase()),
  );
  const o = threads.find((x) => x.key === selected);
  return (
    <>
      <PageHead
        title={t("Messages")}
        sub={
          total
            ? total +
              " " +
              t(
                store
                  ? total === 1
                    ? "new message from suppliers."
                    : "new messages from suppliers."
                  : total === 1
                    ? "new message from the pharmacy."
                    : "new messages from the pharmacy.",
              )
            : t("No new messages.")
        }
      />
      {threads.length ? (
        <section className="tile inbox">
          <div className="inboxList">
            <label className="pickSearch">
              <Search size={18} />
              <input
                aria-label={t("Search messages")}
                placeholder={t(
                  store ? "Supplier or order number" : "Branch or order number",
                )}
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <div className="tabs" role="tablist">
              {(["All", "New"] as const).map((v) => (
                <button
                  key={v}
                  role="tab"
                  aria-selected={tab === v}
                  onClick={() => show(v)}
                >
                  {t(v)}
                </button>
              ))}
            </div>
            {list.map((x) => {
              const last = x.notes!.at(-1)!;
              const count = unread(x.key);
              const mine =
                last.staff != null
                  ? last.staff === sample.actor.ID
                  : last.by === sample.actor.Name;
              return (
                <button
                  key={x.key}
                  className="conversation"
                  aria-current={x.key === selected ? "true" : undefined}
                  onClick={() => select(x.key)}
                >
                  <span className="initials">{initials(name(x))}</span>
                  <span>
                    <span className="convTop">
                      <b>{name(x)}</b>
                      <small>{when(last.at)}</small>
                    </span>
                    <small>{short(x.key)}</small>
                    <span className={"convText" + (count ? " fresh" : "")}>
                      <span>
                        {mine ? t("You") + ": " : ""}
                        {automatic.test(last.body)
                          ? last.by + " · " + t("updated the order")
                          : last.body}
                      </span>
                      {count > 0 && <i>{count}</i>}
                    </span>
                  </span>
                </button>
              );
            })}
            {!list.length && (
              <p className="blank">{t("No matching records")}</p>
            )}
          </div>
          {o ? (
            <div className="inboxThread">
              <div className="threadHead">
                <span className="initials">{initials(name(o))}</span>
                <span>
                  <b>{name(o)}</b>
                  <small>
                    {short(o.key)} · {format(orderValue(o), true)} ETB{" "}
                    <Status status={o.status} />
                  </small>
                </span>
                <button
                  className="d-btn"
                  onClick={() => go("Purchase order", o.key)}
                >
                  {t("Open order")}
                </button>
              </div>
              <Thread
                key={o.key}
                o={o}
                fresh={fresh.current.get(o.key) ?? new Set()}
              />
              <Composer o={o} />
            </div>
          ) : (
            <p className="blank">{t("Choose a conversation.")}</p>
          )}
        </section>
      ) : (
        <p className="tile blank">
          {t("No conversations yet. Messages appear once an order is sent.")}
        </p>
      )}
    </>
  );
}

// Stock bought without a purchase order, such as a local cash purchase or a
// donation. Any active product can be received, including one new to the branch.
export function DirectReceiptPage() {
  const { t, sample, stock, goods, record, go, today, catalog } = useDash();
  const active = sample.suppliers.filter((v) => v.active).map((v) => v.name);
  const [vendor, choose] = useState(active[0] || "");
  const [reference, refer] = useState("");
  const products = sample.products
    .map((_, i) => i)
    .filter((i) => goods(i).active);
  const row = (id: number) => ({
    key: crypto.randomUUID(),
    id,
    qty: 1,
    cost: (goods(id).cost / 100).toFixed(2),
    expiry: "",
    shelf: "",
  });
  const [lines, set] = useState(() =>
    products.length ? [row(products[0])] : [],
  );
  if (!vendor || !products.length)
    return (
      <>
        <PageHead title={t("Receive without order")} />
        <p className="tile blank">{t("No matching records")}</p>
      </>
    );
  const branch = todayBranch(sample.actor);
  const known = (id: number) =>
    stock.find((b) => b.id === id && b.branch === branch);
  const unused = products.filter((i) => !lines.some((l) => l.id === i));
  const cents = (v: string) => Math.round(Number(v) * 100);
  const change = (i: number, patch: Partial<(typeof lines)[number]>) =>
    set(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const checks: [string, boolean][] = [
    ["Invoice number", !!reference.trim()],
    [
      "Products and quantities",
      lines.length > 0 && lines.every((l) => l.qty >= 1 && l.qty <= 99999),
    ],
    [
      "Unit costs",
      lines.length > 0 &&
        lines.every((l) => cents(l.cost) > 0 && cents(l.cost) <= 100000000),
    ],
    ["Expiry dates", lines.length > 0 && lines.every((l) => l.expiry > today)],
    ...(lines.some((l) => !known(l.id))
      ? [
          [
            "Shelves for new products",
            lines.every((l) => known(l.id) || l.shelf.trim()),
          ] as [string, boolean],
        ]
      : []),
  ];
  const total = lines.reduce((n, l) => n + l.qty * cents(l.cost || "0"), 0);
  return (
    <>
      <PageHead
        title={t("Receive without order")}
        sub={t(
          "Goods that arrived without a purchase order go straight into stock.",
        )}
      />
      <div className="poGrid">
        <div className="poMain">
          <section className="tile d-form">
            <h2>{t("Supplier")}</h2>
            <VendorPicker value={vendor} onChange={choose} />
            <label className="poField">
              {t("Receipt or invoice number")}
              <input
                required
                maxLength={60}
                value={reference}
                onChange={(e) => refer(e.target.value)}
              />
            </label>
          </section>
          <section className="tile">
            <h2>{t("Items received")}</h2>
            <div className="hScroll">
              <table className="poTable poEdit">
                <thead>
                  <tr>
                    <th>{t("Product")}</th>
                    <th>{t("Quantity")}</th>
                    <th>{t("Unit cost")}</th>
                    <th>{t("Expiry")}</th>
                    <th>{t("Shelf")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => {
                    const name = catalog[l.id];
                    return (
                      <tr key={l.key} className="orderLine">
                        <td>
                          <span className="itemName">
                            <Pack id={l.id} />
                            <select
                              aria-label={t("Product") + " " + (i + 1)}
                              value={l.id}
                              onChange={(e) => {
                                const id = Number(e.target.value);
                                change(i, {
                                  id,
                                  cost: (goods(id).cost / 100).toFixed(2),
                                });
                              }}
                            >
                              {[l.id, ...unused]
                                .sort((a, b) => a - b)
                                .map((id) => (
                                  <option key={id} value={id}>
                                    {catalog[id]}
                                  </option>
                                ))}
                            </select>
                          </span>
                        </td>
                        <td>
                          <input
                            className="small"
                            type="number"
                            aria-label={t("Quantity") + " · " + name}
                            min={1}
                            max={99999}
                            value={l.qty || ""}
                            onChange={(e) =>
                              change(i, {
                                qty: Math.trunc(Number(e.target.value)),
                              })
                            }
                          />
                        </td>
                        <td>
                          <input
                            className="small"
                            type="number"
                            aria-label={t("Unit cost (ETB)") + " · " + name}
                            min={0.01}
                            max={1000000}
                            step={0.01}
                            value={l.cost}
                            onChange={(e) =>
                              change(i, { cost: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <input
                            type="date"
                            aria-label={t("Expiry") + " · " + name}
                            min={new Date(Date.parse(today) + 86400000)
                              .toISOString()
                              .slice(0, 10)}
                            value={l.expiry}
                            onChange={(e) =>
                              change(i, { expiry: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <input
                            className="small"
                            aria-label={t("Shelf") + " · " + name}
                            maxLength={40}
                            placeholder={known(l.id)?.shelf}
                            value={l.shelf}
                            onChange={(e) =>
                              change(i, { shelf: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="d-round"
                            aria-label={t("Remove") + " · " + name}
                            onClick={() => set(lines.filter((_, j) => j !== i))}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              className="d-btn addItem"
              disabled={!unused.length}
              onClick={() => set([...lines, row(unused[0])])}
            >
              <Plus size={16} />
              {t("Add item")}
            </button>
          </section>
        </div>
        <aside className="poSide">
          <div className="tile">
            <h2>{t("Receipt summary")}</h2>
            <Facts
              rows={[
                ["Supplier", vendor],
                ["Into stock at", t(branches[branch])],
                ["Items", lines.length],
                ["Units", lines.reduce((n, l) => n + (l.qty || 0), 0)],
              ]}
            />
            <ul className="checks">
              {checks.map(([label, ok]) => (
                <li key={label} className={ok ? "ok" : ""}>
                  <span>{ok ? <Check size={14} /> : "!"}</span>
                  {t(label)}
                </li>
              ))}
            </ul>
            <Total value={total} />
            <button
              className="d-btn primary"
              disabled={!checks.every(([, ok]) => ok)}
              onClick={() => {
                const batches: Batch[] = lines.map((l) => ({
                  key: "DR-" + crypto.randomUUID(),
                  id: l.id,
                  branch,
                  qty: l.qty,
                  cost: cents(l.cost),
                  days: (Date.parse(l.expiry) - Date.parse(today)) / 86400000,
                  min: known(l.id)?.min ?? 0,
                  shelf: l.shelf.trim() || known(l.id)?.shelf || "",
                  vendor,
                }));
                record(
                  { stock: [...batches, ...sample.stock] },
                  "Direct receipt",
                  batches.map((b) => b.key).join(", "),
                  branch,
                  reference.trim(),
                );
                go("Inventory");
              }}
            >
              {t("Receive goods")}
            </button>
            <button className="d-btn" onClick={() => go("Purchasing")}>
              {t("Cancel")}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}

// Receives a confirmed order. A delivery may cover only part of what is still
// expected; the rest stays on backorder.
export function ReceiveOrderPage({ code }: { code: string }) {
  const { t, orders, stock, sample, record, go, today, catalog, cost, store } =
    useDash();
  const o = orders.find((x) => x.key === code);
  const open = (o?.lines ?? [])
    .map((l) => ({ ...l, open: l.qty - (l.received ?? 0) }))
    .filter((l) => l.open > 0);
  const [lines, set] = useState(() =>
    open.map((l) => ({ id: l.id, qty: l.open, expiry: "", shelf: "" })),
  );
  if (!o || !store || !receivable.includes(o.status))
    return (
      <>
        <PageHead
          title={t("Receive goods")}
          back="Purchase order"
          backKey={code}
        />
        <p className="tile blank">
          {t("Receive goods from a confirmed purchase order.")}
        </p>
      </>
    );
  const known = (id: number) =>
    stock.find((b) => b.id === id && b.branch === o.branch);
  const price = (id: number) =>
    o.lines.find((l) => l.id === id)?.unitPrice ?? cost(id);
  const arriving = lines.filter((l) => l.qty > 0);
  const change = (i: number, patch: Partial<(typeof lines)[number]>) =>
    set(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const ready =
    arriving.length > 0 &&
    lines.every((l, i) => l.qty >= 0 && l.qty <= open[i].open) &&
    arriving.every((l) => l.expiry > today && (known(l.id) || l.shelf.trim()));
  return (
    <>
      <PageHead
        title={t("Receive") + " " + short(o.key)}
        sub={t("Enter what arrived. Anything missing stays on backorder.")}
        back="Purchase order"
        backKey={o.key}
      />
      <div className="poGrid">
        <section className="tile poMain">
          <h2>{t("Items arriving")}</h2>
          <div className="hScroll">
            <table className="poTable poEdit">
              <thead>
                <tr>
                  <th>{t("Product")}</th>
                  <th>{t("Expected")}</th>
                  <th>{t("Arrived")}</th>
                  <th>{t("Expiry")}</th>
                  <th>{t("Shelf")}</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => {
                  const name = catalog[l.id];
                  return (
                    <tr key={l.id}>
                      <td>
                        <span className="itemName">
                          <Pack id={l.id} />
                          {name}
                        </span>
                      </td>
                      <td>{open[i].open}</td>
                      <td>
                        <Qty
                          label={t("Arrived") + " · " + name}
                          value={l.qty}
                          min={0}
                          max={open[i].open}
                          onChange={(qty) => change(i, { qty })}
                        />
                      </td>
                      <td>
                        <input
                          type="date"
                          aria-label={t("Expiry") + " · " + name}
                          disabled={!l.qty}
                          min={new Date(Date.parse(today) + 86400000)
                            .toISOString()
                            .slice(0, 10)}
                          value={l.expiry}
                          onChange={(e) =>
                            change(i, { expiry: e.target.value })
                          }
                        />
                      </td>
                      <td>
                        <input
                          className="small"
                          aria-label={t("Shelf") + " · " + name}
                          disabled={!l.qty}
                          maxLength={40}
                          placeholder={known(l.id)?.shelf}
                          value={l.shelf}
                          onChange={(e) => change(i, { shelf: e.target.value })}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <aside className="poSide">
          <div className="tile">
            <h2>{t("Receipt summary")}</h2>
            <Facts
              rows={[
                ["Supplier", o.vendor],
                ["Into stock at", t(branches[o.branch])],
                ["Items", arriving.length],
                ["Units", arriving.reduce((n, l) => n + l.qty, 0)],
              ]}
            />
            <Total
              value={arriving.reduce((n, l) => n + l.qty * price(l.id), 0)}
            />
            <button
              className="d-btn primary"
              disabled={!ready}
              onClick={() => {
                const batches: Batch[] = arriving.map((l) => ({
                  key: "GR-" + crypto.randomUUID(),
                  id: l.id,
                  branch: o.branch,
                  qty: l.qty,
                  days: (Date.parse(l.expiry) - Date.parse(today)) / 86400000,
                  min: known(l.id)?.min ?? 0,
                  shelf: l.shelf.trim() || known(l.id)?.shelf || "",
                  vendor: o.vendor,
                }));
                record(
                  {
                    stock: [...batches, ...sample.stock],
                    orders: sample.orders.map((x) =>
                      x.key === o.key ? { ...x } : x,
                    ),
                  },
                  "Goods received",
                  batches.map((b) => b.key).join(", "),
                  o.branch,
                );
                go("Inventory");
              }}
            >
              {t("Receive goods")}
            </button>
            <button
              className="d-btn"
              onClick={() => go("Purchase order", o.key)}
            >
              {t("Cancel")}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}

function Shelves() {
  return (
    <svg className="shelves" aria-hidden viewBox="0 0 200 100" fill="none">
      <g stroke="#1031ba" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M10 2V98M190 2V98M2 48H198M2 92H198" />
        <rect x="22" y="22" width="28" height="26" fill="#fff" />
        <path d="M36 29V41M30 35H42" />
        <rect x="56" y="12" width="20" height="36" rx="3" fill="#fff" />
        <rect x="60" y="6" width="12" height="6" fill="#ffdf49" />
        <path d="M56 26H76" />
        <rect x="82" y="20" width="22" height="28" fill="#bcd3ff" />
        <rect x="110" y="26" width="34" height="22" fill="#fff" />
        <path d="M110 36H144" />
        <rect x="150" y="14" width="30" height="34" fill="#fff" />
        <path d="M165 24V36M159 30H171" />
        <rect x="22" y="64" width="38" height="28" fill="#fff" />
        <path d="M41 72V84M35 78H47" />
        <rect x="66" y="70" width="26" height="22" fill="#bcd3ff" />
        <rect x="98" y="56" width="22" height="36" rx="3" fill="#fff" />
        <rect x="102" y="51" width="14" height="5" fill="#ffdf49" />
        <path d="M98 70H120" />
        <rect x="126" y="66" width="24" height="26" fill="#fff" />
        <rect x="156" y="62" width="30" height="30" fill="#bcd3ff" />
      </g>
    </svg>
  );
}
export function ReorderPage() {
  const { t, stock, demand, record, sample, go, catalog, cost, branch } =
    useDash();
  // Average daily sales over 30 days × lead time + safety stock − available and ordered units.
  const suggestions = stock
    .filter((b, index) => stock.findIndex((item) => item.id === b.id) === index)
    .flatMap((b) => {
      const vendor = sample.suppliers.find((v) => v.name === b.vendor);
      if (!vendor?.active || !sample.products[b.id].active) return [];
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
      const min = b.minimum ?? b.min;
      // Cover expected sales over the lead time and stay above the minimum.
      const need = Math.max(
        Math.ceil((vendor.lead * sold) / 30) + min,
        min > 0 ? min + 1 : 0,
      );
      const short = need - onHand - incoming;
      return short > 0
        ? [
            {
              id: b.id,
              vendor: b.vendor,
              branch: b.branch,
              need,
              onHand,
              incoming,
              short,
            },
          ]
        : [];
    });
  const [picks, set] = useState(() =>
    Object.fromEntries(
      suggestions.map((s) => [s.id, { on: true, qty: s.short }]),
    ),
  );
  const chosen = suggestions.filter(
    (s) => picks[s.id]?.on && picks[s.id].qty >= 1,
  );
  const vendors = [...new Set(chosen.map((s) => s.vendor))];
  const value = (s: (typeof suggestions)[number]) =>
    picks[s.id].qty * cost(s.id);
  const total = chosen.reduce((n, s) => n + value(s), 0);
  const head = (
    <PageHead
      title={t("Reorder")}
      sub={t(
        "Suggested from the last 30 days of sales, supplier lead time and safety stock.",
      )}
    />
  );
  if (!suggestions.length)
    return (
      <>
        {head}
        <section className="tile covered">
          <Shelves />
          <h2>{t("Shelves are covered")}</h2>
          <p>
            {t(
              "Available and ordered stock is enough for expected sales of every product at",
            )}{" "}
            {t(branch)}.
          </p>
          <button className="d-btn primary" onClick={() => go("Purchasing")}>
            {t("Back to orders")}
          </button>
        </section>
      </>
    );
  const pct = (n: number, s: (typeof suggestions)[number]) =>
    Math.min(100, (100 * n) / s.need) + "%";
  return (
    <>
      {head}
      <div className="poGrid">
        <section className="tile poMain">
          <div className="tileTitle">
            <h2>{t("Suggested products")}</h2>
            <span className="legend">
              <i className="a" />
              {t("Available")}
              <i className="o" />
              {t("Already ordered")}
              <i className="s" />
              {t("Short, suggested to order")}
            </span>
          </div>
          <div className="hScroll">
            <table className="poTable poReorder">
              <thead>
                <tr>
                  <th />
                  <th>{t("Product")}</th>
                  <th>{t("Stock against need")}</th>
                  <th>{t("Quantity")}</th>
                  <th>{t("Cost")}</th>
                </tr>
              </thead>
              <tbody>
                {suggestions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={t("Order") + " · " + catalog[s.id]}
                        checked={picks[s.id].on}
                        onChange={(e) =>
                          set({
                            ...picks,
                            [s.id]: { ...picks[s.id], on: e.target.checked },
                          })
                        }
                      />
                    </td>
                    <td>
                      <span className="itemName">
                        <Pack id={s.id} />
                        <span>
                          <b>{catalog[s.id]}</b>
                          <small>{s.vendor}</small>
                        </span>
                      </span>
                    </td>
                    <td>
                      <span className="needBar">
                        <i className="a" style={{ width: pct(s.onHand, s) }} />
                        <i
                          className="o"
                          style={{ width: pct(s.incoming, s) }}
                        />
                        <i className="s" style={{ width: pct(s.short, s) }} />
                      </span>
                      <small>
                        {s.onHand + s.incoming} {t("of")} {s.need} {t("needed")}
                      </small>
                    </td>
                    <td>
                      <Qty
                        label={t("Quantity") + " · " + catalog[s.id]}
                        value={picks[s.id].qty}
                        onChange={(qty) =>
                          set({ ...picks, [s.id]: { ...picks[s.id], qty } })
                        }
                      />
                    </td>
                    <td>
                      <b>{format(value(s), true)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside className="poSide">
          <div className="tile">
            <h2>{t("Drafts to create")}</h2>
            <div className="draftList">
              {vendors.map((v) => {
                const rows = chosen.filter((s) => s.vendor === v);
                return (
                  <div key={v}>
                    <span className="initials">{initials(v)}</span>
                    <span>
                      <b>{v}</b>
                      <small>
                        {rows.length}{" "}
                        {t(rows.length === 1 ? "product" : "products")}
                      </small>
                    </span>
                    <strong>
                      {format(
                        rows.reduce((n, s) => n + value(s), 0),
                        true,
                      )}
                    </strong>
                  </div>
                );
              })}
              {!vendors.length && (
                <p className="blank">{t("Nothing selected")}</p>
              )}
            </div>
            <Total value={total} />
            <button
              className="d-btn primary"
              disabled={!vendors.length}
              onClick={() => {
                const drafts: Order[] = vendors.map((v) => {
                  const rows = chosen.filter((s) => s.vendor === v);
                  return {
                    key: "PO-" + crypto.randomUUID(),
                    vendor: v,
                    branch: rows[0].branch,
                    status: "Draft",
                    lines: rows.map((s) => ({
                      id: s.id,
                      qty: picks[s.id].qty,
                      unitPrice: cost(s.id),
                    })),
                  };
                });
                record(
                  { orders: [...drafts, ...sample.orders] },
                  "Draft orders created",
                  drafts.map((o) => o.key).join(", "),
                  drafts[0].branch,
                );
                go("Purchasing", "Draft");
              }}
            >
              {t("Create")} {vendors.length}{" "}
              {t(vendors.length === 1 ? "draft" : "drafts")}
            </button>
            <button className="d-btn" onClick={() => go("Purchasing")}>
              {t("Cancel")}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
