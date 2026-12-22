import { useState, useRef, useLayoutEffect } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useDash } from "./state";
import { branches, condition, dayLabel, format, roles } from "./data";
import { PrescriptionPanel, PrescriptionList } from "./counter";
import { Nav } from "./workspace";
import { DataTable } from "./table";
import { Reports } from "./reports";
import { Details, NewRequest, Reorder, StockEntry } from "./details";
import {
  ProductForm,
  Products,
  ImportProducts,
  PurchaseForm,
  DirectReceipt,
} from "./products";
import { Team, StaffForm, Backups, Rules } from "./admin";
import {
  Clients,
  ClientForm,
  CustomerCard,
  CollectionForm,
  VendorForm,
  NewPrescription,
} from "./people";
import { PharmacySites } from "./sites";
import { Website } from "./website";
import { Register, Drawer } from "./register";
function Options() {
  const { p, prefs, reset, t, online, admin, sample, changeRole } = useDash();
  const [confirm, set] = useState(false);
  return (
    <div className={admin ? "prefsGrid" : ""}>
      <section className="tile settingsBox">
        <h2>{t("Preferences")}</h2>
        <label>
          {t("Language")}
          <select
            value={p.am ? "am" : "en"}
            onChange={(e) => prefs({ am: e.target.value === "am" })}
          >
            <option value="en">English</option>
            <option value="am">አማርኛ</option>
          </select>
        </label>
        <label>
          {t("Show Ethiopian dates")}{" "}
          <input
            type="checkbox"
            checked={p.ethiopian}
            onChange={(e) => prefs({ ethiopian: e.target.checked })}
          />
        </label>
        <label>
          {t("Preview as")}
          <select
            value={p.role}
            disabled={!sample.profiles}
            onChange={(e) => changeRole(roles[Number(e.target.selectedIndex)])}
          >
            {roles.map((r) => (
              <option value={r} key={r}>
                {t(r)}
              </option>
            ))}
          </select>
        </label>
        {admin && (
          <label>
            {t("Expiry window")}
            <select
              value={p.window}
              onChange={(e) => prefs({ window: Number(e.target.value) })}
            >
              {[30, 60, 90, 120].map((n) => (
                <option value={n} key={n}>
                  {n} {t("days")}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t("Connection")} <span>{t(online ? "Online" : "Offline")}</span>
        </label>
        <label>
          {t("Storage")} <span>{t("MySQL")}</span>
        </label>
        <div className="choiceRow">
          {confirm ? (
            <>
              <button className="d-btn" onClick={() => set(false)}>
                {t("Cancel")}
              </button>
              <button className="d-btn primary" onClick={reset}>
                {t("Confirm reset")}
              </button>
            </>
          ) : (
            <button className="d-btn" onClick={() => set(true)}>
              {t("Reset preferences")}
            </button>
          )}
        </div>
      </section>
      {admin && <Rules />}
    </div>
  );
}
function Finder() {
  const { t, nav, go, stock, open, sales, orders, tickets, catalog } =
    useDash();
  const [q, set] = useState("");
  const results = [
    ...[...new Set([...nav, "Settings"])].map((name) => ({
      label: t(name),
      run: () => go(name),
    })),
    ...[...new Set(stock.map((b) => b.id))].map((id) => ({
      label: catalog[id],
      run: () => open("Product", String(id)),
    })),
    ...(nav.includes("Purchasing")
      ? orders.map((o) => ({
          label: o.key + " · " + o.vendor,
          run: () => open("Purchase order", o.key),
        }))
      : []),
    ...(nav.includes("Requests")
      ? tickets.map((r) => ({
          label: r.key + " · " + t(r.type),
          run: () => open("Request", r.key),
        }))
      : []),
    ...sales.map((s) => ({
      label: s.key + " · " + t("Receipt"),
      run: () => open("Receipt", s.key),
    })),
  ]
    .filter((v) => v.label.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 12);
  return (
    <>
      <div className="filters">
        <label>
          <Search size={18} />
          <input
            autoFocus
            placeholder={t("Search")}
            aria-label={t("Search")}
            value={q}
            onChange={(e) => set(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                results[0]?.run();
              }
            }}
          />
        </label>
      </div>
      <div>
        {results.map((r) => (
          <button className="quickRow" key={r.label} onClick={r.run}>
            {r.label}
            <ArrowUpRight size={16} />
          </button>
        ))}
        {!results.length && <p className="blank">{t("No matching records")}</p>}
      </div>
    </>
  );
}
function Content({ name, id }: { name: string; id: string }) {
  const { go, nav, t, close } = useDash();
  switch (name) {
    case "Add staff":
    case "Edit staff":
      return <StaffForm id={id} />;
    case "New product":
    case "Edit product":
      return <ProductForm id={id} />;
    case "New order":
      return <PurchaseForm />;
    case "Edit order":
      return <PurchaseForm code={id} />;
    case "Import products":
      return <ImportProducts />;
    case "New customer":
    case "Edit customer":
      return <ClientForm name={id} />;
    case "Customer":
      return <CustomerCard name={id} />;
    case "Collect payment":
      return <CollectionForm name={id} />;
    case "Add supplier":
    case "Edit supplier":
      return <VendorForm name={id} />;
    case "New prescription":
      return <NewPrescription />;
    case "Review prescription":
      return <PrescriptionPanel code={id} />;
    case "Menu":
      return (
        <div
          className="menuSheet"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("button")) close();
          }}
        >
          <Nav />
          {!nav.includes("Settings") && (
            <button className="quickRow" onClick={() => go("Settings")}>
              {t("Settings")}
              <ChevronRight size={17} />
            </button>
          )}
        </div>
      );
    case "Search":
      return <Finder />;
    case "Export report":
      return <Reports exporting />;
    case "New request":
      return <NewRequest code={id} />;
    case "Reorder":
      return <Reorder />;
    case "Receive without order":
      return <DirectReceipt />;
    case "Record count":
    case "Receive goods":
      return <StockEntry counting={name === "Record count"} code={id} />;
    default:
      return <Details name={name} id={id} />;
  }
}
export function Overlay() {
  const { modal, close, t } = useDash();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>(".filters input")?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="d-modal"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-labelledby="modalName"
    >
      <div className="d-body">
        <div className="tileTitle">
          <h2 id="modalName">{t(modal!.name)}</h2>
          <button className="d-round" aria-label={t("Close")} onClick={close}>
            <X size={18} />
          </button>
        </div>
        <Content name={modal!.name} id={modal!.key || ""} />
      </div>
    </dialog>
  );
}
export function Work() {
  const { employee, catalog, orderValue, vendors } = useDash();
  const {
    t,
    p,
    screen: { name, key },
    today,
    stock,
    open,
    go,
    sample,
    record,
    alerts,
    unread,
    orders,
    tickets,
    sales,
    store,
    manager,
    supplier,
    toast,
    messages,
  } = useDash();
  const data = (
    titles: string[],
    rows: (string | number)[][],
    filter?: number,
    onSelect?: (i: number) => void,
    actions?: React.ReactNode,
    title = name,
  ) => (
    <DataTable
      title={title}
      grid={{ titles, rows }}
      filter={filter}
      initial={key === "today" || key === "mine" ? undefined : key}
      onSelect={onSelect}
      actions={actions}
    />
  );
  const action = (label: string, handle?: () => void) => (
    <button className="d-btn primary" onClick={handle || (() => open(label))}>
      <Plus size={16} />
      {t(label)}
    </button>
  );
  const dates = new Map<number, string>();
  const date = (n: number) => {
    if (!dates.has(n))
      dates.set(
        n,
        dayLabel(today, n, p.am, false, false, true) +
          (p.ethiopian
            ? " · " + dayLabel(today, n, p.am, true, false, true)
            : ""),
      );
    return dates.get(n)!;
  };
  switch (name) {
    case "Pharmacy sites":
      return p.role === "System admin" ? <PharmacySites /> : null;
    case "Landing page":
      return p.role === "System admin" ? <Website /> : null;
    case "Settings":
      return <Options />;
    case "Reports":
      return <Reports />;
    case "Point of sale":
      return <Register />;
    case "Cash drawer":
      return <Drawer />;
    case "Inventory":
    case "Alerts":
    case "Stock counts": {
      const list = name === "Alerts" ? alerts : stock;
      const tasks =
        name === "Alerts" ? (
          <button
            disabled={!unread.length}
            className="d-btn"
            onClick={() => {
              record(
                { read: unread.map((b) => b.key) },
                "Alerts read",
                "Alerts",
                p.scope === 1 ? 1 : 0,
              );
            }}
          >
            <Check size={16} />
            {t("Mark all read")} ({unread.length})
          </button>
        ) : store ? (
          <>
            {action("Receive goods", () => go("Receiving"))}
            {action("Reorder")}
          </>
        ) : (
          action("New request")
        );
      const table = data(
        [
          "Product",
          "Batch",
          "Branch",
          "On hand",
          "Expiry",
          "Status",
          ...(name === "Alerts" ? ["Read"] : []),
        ],
        list.map((b) => [
          catalog[b.id],
          b.key,
          branches[b.branch],
          b.qty,
          date(b.days),
          condition(b, p.window),
          ...(name === "Alerts"
            ? [sample.read.includes(b.key) ? "Yes" : "No"]
            : []),
        ]),
        5,
        (i) => open("Batch", list[i].key),
        tasks,
      );
      // Suppliers hold no stock, so their alerts are order messages only.
      if (name !== "Alerts" || (!messages.length && !supplier)) return table;
      return (
        <>
          <section className="tile dataPanel messageAlerts">
            <h2>
              {t("New messages")} <small>{messages.length}</small>
            </h2>
            {!messages.length && <p>{t("No new messages")}</p>}
            {messages.map((m) => (
              <button
                key={m.id}
                className="quickRow"
                onClick={() => open("Purchase order", m.order)}
              >
                <span>
                  <b>{m.by}</b> · {m.order}
                  <small>
                    {m.at} · {m.body}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </section>
          {!supplier && table}
        </>
      );
    }
    case "Purchasing":
    case "Receiving":
      return data(
        ["Order", "Supplier", "Branch", "Units", "Total (ETB)", "Status"],
        orders.map((o) => [
          o.key,
          o.vendor,
          branches[o.branch],
          o.lines.reduce((a, b) => a + b.qty, 0),
          format(orderValue(o), true),
          o.status,
        ]),
        5,
        (i) => open("Purchase order", orders[i].key),
        store ? (
          <>
            {action("New order")}
            {action("Reorder")}
            {action("Receive without order")}
          </>
        ) : null,
        "Purchase orders",
      );
    case "Requests":
    case "Transfers": {
      const rows = tickets.filter(
        (r) => name !== "Transfers" || r.type === "Stock transfer",
      );
      return data(
        [
          "Request",
          "Type",
          "Branch",
          "Product",
          "Quantity",
          "Requested by",
          "Status",
        ],
        rows.map((r) => [
          r.key,
          r.type,
          branches[r.branch],
          catalog[r.id],
          r.qty,
          r.by,
          r.status,
        ]),
        6,
        (i) => open("Request", rows[i].key),
        !supplier && action("New request"),
      );
    }
    case "Customers":
      return <Clients />;
    case "Suppliers":
      return data(
        ["Supplier", "Lead time", "Orders", "Purchases (ETB)", "Status"],
        vendors.map((v, i) => {
          const list = orders.filter((o) => o.vendor === v);
          return [
            v,
            sample.suppliers[i].lead + " " + t("days"),
            list.length,
            format(
              list.reduce((a, b) => a + orderValue(b), 0),
              true,
            ),
            sample.suppliers[i].active ? "Active" : "Inactive",
          ];
        }),
        0,
        (i) => open("Supplier", vendors[i]),
        store ? action("Add supplier") : undefined,
      );
    case "Prescriptions":
      return <PrescriptionList />;
    case "Sales":
    case "Returns": {
      const rows =
        key === "mine"
          ? sales.filter((s) => !s.ago && s.staff === employee)
          : key === "today"
            ? sales.filter((s) => !s.ago)
            : sales;
      return data(
        [
          "Receipt",
          "Date",
          "Branch",
          "Customer",
          "Payment",
          "Staff",
          "Total (ETB)",
        ],
        rows.map((s) => [
          s.key,
          date(-s.ago) + " " + s.time,
          branches[s.branch],
          s.customer,
          s.method,
          s.staff,
          format(s.total, true),
        ]),
        4,
        (i) => open("Receipt", rows[i].key),
        <>
          {(key === "today" || key === "mine") && (
            <button className="d-btn" onClick={() => go("Sales")}>
              {t("View all")}
            </button>
          )}
          {!manager && action("New sale", () => go("Point of sale"))}
        </>,
        key === "mine" ? "My shift" : key === "today" ? "Today's sales" : name,
      );
    }
    case "Register":
      return data(
        ["Date", "Product", "Customer", "Prescriber", "Quantity", "Balance"],
        sales.flatMap((s) =>
          s.lines
            .filter((l) => l.controlled)
            .map((l) => [
              date(-s.ago) + " " + s.time,
              l.label || catalog[l.id],
              s.customer,
              s.prescriber || "—",
              l.qty,
              l.balance ?? "—",
            ]),
        ),
        1,
        undefined,
        null,
        "Controlled drug register",
      );
    case "Users":
      return <Team />;
    case "Backups":
      return <Backups />;
    case "Products":
      return <Products />;
    case "Branches":
      return data(
        ["Branch", "Code", "Staff"],
        branches.flatMap((b, i) =>
          p.scope === -1 || i === p.scope
            ? [
                [
                  b,
                  sample.branchCodes[i],
                  sample.staff.filter((row) => row.active && row.area === b)
                    .length,
                ],
              ]
            : [],
        ),
        0,
        () => go("Landing page", "branches"),
        action("Edit contact details", () => go("Landing page", "branches")),
      );
    case "Audit log":
      return data(
        ["Action", "Reference", "Staff", "Branch", "Time", "Details"],
        sample.log
          .filter((l) => p.scope === -1 || l.branch === p.scope)
          .map((l) => [
            l.action,
            l.key,
            l.by,
            branches[l.branch],
            l.time || "—",
            l.details || "—",
          ]),
        0,
      );
    default:
      return null;
  }
}
