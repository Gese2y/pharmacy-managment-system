import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { useDash } from "./state";
import {
  branches,
  condition,
  dayLabel,
  format,
  tender,
  payments,
  reportNames,
  summary,
} from "./data";
import { DataTable, download, printGrid, type Grid } from "./table";
export function useReport(name: string): Grid {
  const {
    today,
    p,
    days,
    stock,
    orders,
    near,
    top,
    recent,
    catalog,
    cost,
    orderValue,
  } = useDash();
  const date = (ago: number) =>
    dayLabel(today, -ago, p.am, false, false, true) +
    (p.ethiopian ? " · " + dayLabel(today, -ago, p.am, true, false, true) : "");
  const totals = [
    "Transactions",
    "Sales (ETB)",
    "Profit (ETB)",
    "Gross margin",
  ];
  const values = (s: ReturnType<typeof summary>) => [
    s.count,
    format(s.total, true),
    format(s.profit, true),
    s.margin.toFixed(1) + "%",
  ];
  switch (name) {
    case "Sales by day":
    case "Profit and margin":
      return {
        titles: ["Date", ...totals],
        rows: days
          .slice()
          .reverse()
          .map((d) => [date(d.ago), ...values(d)]),
      };

    case "Payment methods":
      return {
        titles: ["Payment", "Transactions", "Sales (ETB)"],
        rows: payments.flatMap((method) => {
          const parts = recent.map((s) => tender(s, method)).filter(Boolean);
          return parts.length
            ? [
                [
                  method,
                  parts.length,
                  format(
                    parts.reduce((n, v) => n + v, 0),
                    true,
                  ),
                ],
              ]
            : [];
        }),
      };
    case "Branch comparison":
    case "Sales by staff":
    case "Customer statements": {
      const key =
        name === "Branch comparison"
          ? "branch"
          : name === "Sales by staff"
            ? "staff"
            : "customer";
      const unique = [...new Set(recent.map((s) => s[key]))];
      return {
        titles: [
          {
            branch: "Branch",
            method: "Payment",
            staff: "Staff",
            customer: "Customer",
          }[key],
          ...totals,
        ],
        rows: unique.map((val) => [
          typeof val === "number" ? branches[val] : val,
          ...values(summary(recent.filter((s) => s[key] === val))),
        ]),
      };
    }
    case "Top movers":
    case "Sales by product":
    case "Never sold":
      return {
        titles: ["Product", "Units sold", "Sales (ETB)"],
        rows: (name === "Top movers"
          ? top.slice(0, 10)
          : top.filter((o) => (name === "Never sold" ? !o.qty : o.qty))
        ).map((o) => [o.name, o.qty, format(o.total, true)]),
      };
    case "Purchases":
      return {
        titles: ["Order", "Supplier", "Branch", "Status", "Total (ETB)"],
        rows: orders.map((o) => [
          o.key,
          o.vendor,
          branches[o.branch],
          o.status,
          format(orderValue(o), true),
        ]),
      };
    case "Demand":
      return {
        titles: ["Product", "Branch", "On hand", "Units sold", "Reorder level"],
        rows: stock
          .filter((b) => condition(b, p.window) === "Low stock")
          .map((b) => [
            catalog[b.id],
            branches[b.branch],
            b.onHand ?? b.qty,
            recent
              .filter((s) => s.branch === b.branch)
              .flatMap((s) => s.lines)
              .reduce((n, l) => (l.id === b.id ? n + l.qty : n), 0),
            b.minimum ?? b.min,
          ]),
      };
    default:
      return {
        titles: [
          "Product",
          "Batch",
          "Branch",
          "Quantity",
          "Value (ETB)",
          "Status",
        ],
        rows: (name === "Expiry exposure" ? near : stock).map((b) => [
          catalog[b.id],
          b.key,
          branches[b.branch],
          b.qty,
          format(b.qty * cost(b.id), true),
          condition(b, p.window),
        ]),
      };
  }
}
export function Reports({ exporting = false }: { exporting?: boolean }) {
  const { p, prefs, branch, t, today, screen, toast, go, close } = useDash();
  const [name, pick] = useState(screen.key || reportNames[0]);
  const grid = useReport(name);
  const period = !["Stock valuation", "Purchases", "Expiry exposure"].includes(
    name,
  );
  const caption =
    t(branch) +
    " · " +
    dayLabel(today, 0, p.am, false, true) +
    (p.ethiopian ? " · " + dayLabel(today, 0, p.am, true, true) : "") +
    " · " +
    t("Pharmacy records");
  const localized = () => ({
    titles: grid.titles.map(t),
    rows: grid.rows.map((r) => r.map((v) => t(String(v)))),
  });
  const controls = (
    <div className="reportControls">
      <select
        value={name}
        aria-label={t("Report")}
        onChange={(e) => pick(e.target.value)}
      >
        {reportNames.map((n) => (
          <option key={n} value={n}>
            {t(n)}
          </option>
        ))}
      </select>
      {period && (
        <select
          value={p.period}
          aria-label={t("Period")}
          onChange={(e) => prefs({ period: Number(e.target.value) })}
        >
          {[7, 30].map((v) => (
            <option value={v} key={v}>
              {v} {t("days")}
            </option>
          ))}
        </select>
      )}
    </div>
  );
  if (exporting)
    return (
      <>
        <p>{caption}</p>
        {controls}
        <div className="choiceRow">
          <button
            className="d-btn primary"
            onClick={() => {
              download(localized(), name);
              close();
              toast(t("CSV downloaded"));
            }}
          >
            <Download size={16} /> CSV
          </button>
          <button
            className="d-btn"
            onClick={() => printGrid(localized(), t(name), caption)}
          >
            <Printer size={16} /> {t("Print / PDF")}
          </button>
        </div>
        <button className="textLink" onClick={() => go("Reports", name)}>
          {t("Full report")} ↗
        </button>
      </>
    );
  return (
    <>
      {controls}
      <DataTable
        key={name + p.period}
        title={name}
        grid={grid}
        filter={
          grid.titles.includes("Status") ? grid.titles.indexOf("Status") : 0
        }
      />
    </>
  );
}
