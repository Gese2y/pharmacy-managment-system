"use client";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Clock3,
  BadgePercent,
  Boxes,
  ChevronRight,
  ClipboardCheck,
  PackageX,
  ReceiptText,
  Wallet,
  Store,
  ShoppingBag,
  PackageCheck,
  FileCheck2,
  Truck,
  Package,
  type LucideIcon,
} from "lucide-react";
import { Seal } from "../blue";
import { useDash } from "./state";
import { branches, format, number, condition, summary } from "./data";
import { Trend, Health } from "./charts";
import { AdminHome } from "./admin";
import { Pack } from "./art";
function Spark({ values }: { values: number[] }) {
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const points = values.map((x, i) => [
    (i * 90) / (values.length - 1),
    32 - (28 * (x - lo)) / Math.max(hi - lo, 0.01),
  ]);
  const d = points
    .map(([x, y], i) => {
      if (!i) return "M0 " + y;
      const [px, py] = points[i - 1],
        mid = (px + x) / 2;
      return "C " + mid + " " + py + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
  return (
    <svg className="spark" aria-hidden viewBox="-1 0 92 38">
      <path d={d + "V39H0Z"} opacity=".10" fill="currentColor" />
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
function Change({ current, prior }: { current: number; prior: number }) {
  const { t } = useDash();
  const positive = current >= prior;
  return (
    <span className="change">
      <strong className={positive ? "" : "down"}>
        {positive ? <ArrowUpRight /> : <ArrowDownRight />}
        {prior ? Math.abs(100 * (current / prior - 1)).toFixed(1) + "%" : "—"}
      </strong>{" "}
      {t("vs yesterday")}
    </span>
  );
}
function Metrics() {
  const { t, go, days, now, prev, stock, p } = useDash();
  const low = stock.filter(
    (item) => condition(item, p.window) === "Low stock",
  ).length;
  const cards = [
    {
      label: "Today's sales",
      icon: Wallet,
      value: format(now.total),
      metric: "total" as const,
      unit: "ETB",
      to: "Sales",
      key: "today",
    },
    {
      label: "Transactions",
      icon: ReceiptText,
      value: number(now.count),
      metric: "count" as const,
      to: "Sales",
      key: "today",
    },
    {
      label: "Gross margin",
      icon: BadgePercent,
      value: now.margin.toFixed(1) + "%",
      metric: "margin" as const,
      to: "Reports",
      key: "Profit and margin",
    },
    {
      label: "Low stock",
      icon: Boxes,
      value: low,
      to: "Inventory",
      key: "Low stock",
    },
  ];
  return (
    <div className="metricGrid">
      {cards.map(({ label, icon: Icon, value, metric, unit, to, key }) => (
        <button className="tile metric" key={label} onClick={() => go(to, key)}>
          <div>
            <span>
              <Icon size={17} />
            </span>
            {t(label)}
            <ArrowUpRight size={17} />
          </div>
          <strong>
            {value}
            {unit && <small> {unit}</small>}
          </strong>
          {metric ? (
            <>
              <Change current={now[metric]} prior={prev[metric]} />
              <Spark values={days.slice(-7).map((d) => d[metric])} />
            </>
          ) : (
            <span className="lowNote">
              <span />
              {t("Below reorder level")}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
function Campaign() {
  const { now, prev, t, go, manager } = useDash();
  return (
    <section className="campaign">
      <div className="leadText">
        <span>{t("Today's sales")}</span>
        <h1>
          {format(now.total)} <small>ETB</small>
        </h1>
        <Change current={now.total} prior={prev.total} />
        <div className="pair">
          <button onClick={() => go("Sales", "today")}>
            {number(now.count)}
            <small>{t("Transactions")}</small>
          </button>
          {manager && (
            <button onClick={() => go("Reports", "Profit and margin")}>
              {now.margin.toFixed(1)}%<small>{t("Gross margin")}</small>
            </button>
          )}
        </div>
      </div>
      <img src="/images/reach.webp" alt="" />
      <Seal />
    </section>
  );
}
function Queue() {
  const { t, stock, go, p, near, pending, cost } = useDash();
  const actions = [
    {
      icon: PackageX,
      count: stock.filter((b) => !b.qty).length,
      key: "Out of stock",
      info: "Unavailable",
    },
    {
      icon: Boxes,
      count: stock.filter((b) => condition(b, p.window) === "Low stock").length,
      key: "Low stock",
      info: "Below reorder level",
    },
    {
      icon: Clock3,
      count: near.length,
      key: "Near expiry",
      info:
        format(near.reduce((s, b) => s + b.qty * cost(b.id), 0)) +
        " ETB · " +
        p.window +
        " " +
        t("days"),
    },
    {
      icon: ClipboardCheck,
      count: pending.length,
      key: "Requests",
      info: "Awaiting approval",
    },
  ];
  return (
    <section className="tile queue">
      <div className="tileTitle">
        <h2>{t("Needs attention")}</h2>
        <button className="textLink" onClick={() => go("Alerts")}>
          {t("Alerts")}
          <ArrowUpRight size={16} />
        </button>
      </div>
      <div>
        {actions.map(({ icon: Icon, key, count, info }) => (
          <button
            key={key}
            onClick={() =>
              key === "Requests"
                ? go("Requests", "Pending")
                : go("Inventory", key)
            }
          >
            <span className="sq">
              <Icon />
            </span>
            <span>
              {t(key)}
              <small>{t(info)}</small>
            </span>
            <strong>{count}</strong>
            <ChevronRight size={17} />
          </button>
        ))}
      </div>
    </section>
  );
}
function Movers({ second }: { second: boolean }) {
  const { top, t, p, open } = useDash();
  const [more, expand] = useState(false);
  return (
    <section className="tile movers">
      <div className="tileTitle">
        <h2>
          {t("Top movers")}
          <small>
            {p.period} {t("days")}
          </small>
        </h2>
        <button className="textLink" onClick={() => expand(!more)}>
          {t(more ? "Show less" : "View top 10")} <ArrowRight size={15} />
        </button>
      </div>
      {!second && (
        <div className="moverRow colHead">
          <span>#</span>
          <span>{t("Product")}</span>
          <span>{t("Units sold")}</span>
          <span>{t("Sales")} (ETB)</span>
        </div>
      )}
      {top.slice(0, more ? 10 : 5).map((r, i) => (
        <button
          key={r.id}
          className="moverRow"
          onClick={() => open("Product", String(r.id))}
        >
          <small>{String(i + 1).padStart(2, "0")}</small>
          <span>
            <Pack id={r.id} />
            {r.name}
          </span>
          <div>
            <i style={{ width: (100 * r.qty) / top[0].qty + "%" }} />
          </div>
          <b>
            {number(r.qty)}
            {second && " " + t("units")}
          </b>
          {!second && <strong>{format(r.total)}</strong>}
        </button>
      ))}
    </section>
  );
}
function Requests() {
  const { t, go, pending, open } = useDash();
  const options: Record<string, LucideIcon> = {
    "Stock transfer": Truck,
    "Price change": BadgePercent,
    "Write-off": PackageX,
    Refund: ReceiptText,
  };
  return (
    <section className="tile pending">
      <div className="tileTitle">
        <h2>{t("Pending requests")}</h2>
        <button className="textLink" onClick={() => go("Requests")}>
          {t("View all")}
          <ArrowRight size={15} />
        </button>
      </div>
      {pending.slice(0, 4).map((r) => {
        const Icon = options[r.type] || ClipboardCheck;
        return (
          <button
            className="requestRow"
            key={r.key}
            onClick={() => open("Request", r.key)}
          >
            <span className="sq">
              <Icon />
            </span>
            <span>
              {t(r.type)}
              <small>
                {t(branches[r.branch])} · {r.key}
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        );
      })}
      {!pending.length && <p className="blank">{t("All requests reviewed")}</p>}
    </section>
  );
}
function Comparison() {
  const { t, recent, go, p } = useDash();
  const all = summary(recent);
  return (
    <section className="tile comparison">
      <div className="tileTitle">
        <h2>
          {t("Branch comparison")}
          <small>
            {p.period} {t("days")}
          </small>
        </h2>
        <button
          className="textLink"
          onClick={() => go("Reports", "Branch comparison")}
        >
          {t("Full report")}
          <ArrowRight size={15} />
        </button>
      </div>
      <div>
        {branches.map((name, i) => {
          const b = summary(recent.filter((s) => s.branch === i));
          return (
            <div key={name}>
              <div>
                <Store size={17} />
                {t(name)}
                <b>{format(b.total)} ETB</b>
              </div>
              <div className="line">
                <i style={{ width: (100 * b.total) / all.total + "%" }} />
              </div>
              <small>
                {number(b.count)} {t("transactions")} · {b.margin.toFixed(1)}%{" "}
                {t("margin")}
              </small>
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Other({ second }: { second: boolean }) {
  const {
    counter,
    store,
    supplier,
    orderValue,
    open,
    now,
    stock,
    orders,
    go,
    sales,
    t,
    p,
    cashier,
    pending,
  } = useDash();
  type Tile = [LucideIcon, string, string | number, string];
  const cards: Tile[] = counter
    ? [
        [Wallet, "Today's sales", format(now.total) + " ETB", "Sales"],
        [ReceiptText, "Transactions", now.count, "Sales"],
        [
          ShoppingBag,
          "Average sale",
          format(now.total / (now.count || 1)) + " ETB",
          "Sales",
        ],
        cashier
          ? [
              Wallet,
              "Cash received",
              format(
                summary(sales.filter((s) => !s.ago && s.method === "Cash"))
                  .total,
              ) + " ETB",
              "Cash drawer",
            ]
          : [
              Boxes,
              "Low stock",
              stock.filter((b) => condition(b, p.window) === "Low stock")
                .length,
              "Inventory",
            ],
      ]
    : [
        [
          ClipboardCheck,
          "Open orders",
          orders.filter((o) => o.status !== "Received").length,
          "Purchasing",
        ],
        [
          Truck,
          "In transit",
          orders.filter((o) => o.status === "In transit").length,
          "Purchasing",
        ],
        [
          PackageCheck,
          "Received",
          orders.filter((o) => o.status === "Received").length,
          "Purchasing",
        ],
        [FileCheck2, "Requests", pending.length, "Requests"],
      ];
  return (
    <>
      <div className="metricGrid">
        {cards.map(([Icon, label, value, to]) => (
          <button className="tile metric" key={label} onClick={() => go(to)}>
            <div>
              <span>
                <Icon size={17} />
              </span>
              {t(label)}
              <ArrowUpRight size={17} />
            </div>
            <strong>{value}</strong>
          </button>
        ))}
      </div>
      <div className="dashGrid">
        {counter && <Trend second={second} />}
        {(supplier || store) && (
          <section className="tile pending">
            <div className="tileTitle">
              <h2>{t("Purchase orders")}</h2>
              <button className="textLink" onClick={() => go("Purchasing")}>
                {t("View all")}
                <ArrowRight size={15} />
              </button>
            </div>
            {orders.slice(0, 5).map((o) => (
              <button
                key={o.key}
                className="requestRow"
                onClick={() => open("Purchase order", o.key)}
              >
                <span className="sq">
                  <Package />
                </span>
                <span>
                  {o.key} · {t(o.status)}
                  <small>
                    {o.vendor} · {t(branches[o.branch])}
                  </small>
                </span>
                {format(orderValue(o))} ETB
                <ChevronRight size={17} />
              </button>
            ))}
          </section>
        )}
        {(store || (counter && !cashier)) && <Health />}
        {cashier && (
          <section className="tile pending">
            <h2>{t("Recent sales")}</h2>
            {sales.slice(0, 4).map((s) => (
              <button
                className="requestRow"
                key={s.key}
                onClick={() => open("Receipt", s.key)}
              >
                {s.key} · {t(s.method)}
                <b>{format(s.total)} ETB</b>
                <ChevronRight size={16} />
              </button>
            ))}
          </section>
        )}
        {supplier && <Requests />}
      </div>
    </>
  );
}
export function Home({ second }: { second: boolean }) {
  const { manager, p, admin } = useDash();
  if (admin) return <AdminHome />;
  if (!manager) return <Other second={second} />;
  return (
    <div className="dashboardMain">
      {second ? (
        <div className="dashGrid campaignGrid">
          <Campaign />
          <Queue />
        </div>
      ) : (
        <Metrics />
      )}
      <div className="dashGrid">
        <Trend second={second} />
        {second ? <Movers second /> : <Health />}
        {second ? p.scope === -1 && <Comparison /> : <Movers second={false} />}
        <Requests />
      </div>
      {!second && p.scope === -1 && <Comparison />}
    </div>
  );
}
