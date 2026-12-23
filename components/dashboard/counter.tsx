import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Plus,
  Search,
  ScanBarcode,
  PackageOpen,
  CalendarClock,
  PackageX,
  TriangleAlert,
  Store,
} from "lucide-react";
import { useDash } from "./state";
import { format, condition, dayLabel, summary } from "./data";
import { Pack } from "./art";
import { Dates } from "./workspace";
import { DataTable } from "./table";
import { Pulse } from "./pulse";

export function Lookup({ compact }: { compact: boolean }) {
  const { t, stock, open, loaded, catalog, price, goods } = useDash();
  const [q, search] = useState(""),
    [cursor, select] = useState(0);
  const results = q.trim()
    ? catalog
        .map((name, id) => ({
          id,
          name,
          batch: stock
            .filter((b) => b.id === id && b.days > 0)
            .sort((a, b) => a.days - b.days),
        }))
        .filter(
          (x) =>
            stock.some((b) => b.id === x.id) &&
            goods(x.id).active &&
            (x.name + " " + goods(x.id).codes.join(" "))
              .toLowerCase()
              .includes(q.trim().toLowerCase()),
        )
        .slice(0, 5)
    : [];
  const show = (id: number) => {
    open("Product", String(id));
    search("");
  };
  return (
    <section
      className={"lookup" + (compact ? " plain" : "")}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) search("");
      }}
    >
      {!compact && (
        <>
          <h2>{t("Find a medicine")}</h2>
          <img alt="" src="/images/lookup.webp" />
        </>
      )}
      <div className="lookupBox">
        <label>
          <Search size={21} />
          <input
            id="findMedicine"
            disabled={!loaded}
            autoComplete="off"
            aria-label={t("Find a medicine")}
            placeholder={t("Search by name or scan a barcode")}
            value={q}
            onChange={(e) => {
              search(e.target.value);
              select(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                search("");
                e.stopPropagation();
              }
              if (!results.length) return;
              if (e.key === "Enter") {
                e.preventDefault();
                show(results[cursor].id);
              }
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                select(
                  (cursor + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                    results.length,
                );
              }
            }}
          />
          <ScanBarcode size={21} />
          <kbd>⌘ K</kbd>
        </label>
        {q.trim() && (
          <div className="results">
            {results.length ? (
              results.map(({ id, name, batch }, i) => (
                <button
                  key={id}
                  className={cursor === i ? "active" : ""}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => show(id)}
                >
                  <Pack id={id} />
                  <span>
                    {name}
                    <small>
                      {batch.reduce((a, b) => a + b.qty, 0)} {t("units")} ·{" "}
                      {t("Shelf")} {batch[0]?.shelf || "—"}
                    </small>
                  </span>
                  <b>{format(price(id))} ETB</b>
                  <ChevronRight size={16} />
                </button>
              ))
            ) : (
              <div className="blank">{t("No matching records")}</div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
export function Status({ status }: { status: string }) {
  const { t } = useDash();
  return (
    <span
      className={
        "rxStatus " +
        (status === "Ready"
          ? "done"
          : status === "Preparing"
            ? "filling"
            : "review")
      }
    >
      <i />
      {t(status)}
    </span>
  );
}
export function PrescriptionPanel({ code }: { code: string }) {
  const { sample, record, close, go, stock, t, catalog } = useDash();
  const rx = sample.queue.find((row) => row.key === code);
  if (!rx) return null;
  const action =
    rx.status === "To review"
      ? "Start preparing"
      : rx.status === "Preparing"
        ? "Mark ready"
        : "Go to checkout";
  return (
    <>
      <div className="rxIdentity">
        <div>
          <h3>{rx.customer}</h3>
          <small>
            {rx.key} · {rx.time}
          </small>
        </div>
        <Status status={rx.status} />
      </div>
      <p>
        {t("Prescription")} · {t(sample.actor.Area)}{" "}
        {rx.prescriber && " · " + rx.prescriber}
        {rx.note && (
          <>
            <br />
            {rx.note}
          </>
        )}
      </p>
      <div>
        {rx.items.map((id) => (
          <div className="quickRow" key={id}>
            <Pack id={id} />
            <span>
              {catalog[id]}
              <small>
                {t("Shelf")} {stock.find((b) => b.id === id)?.shelf}
              </small>
            </span>
            <b>
              {stock
                .filter((b) => b.id === id && b.days > 0)
                .reduce((s, b) => s + b.qty, 0)}{" "}
              {t("in stock")}
            </b>
          </div>
        ))}
      </div>
      <button
        className="d-btn primary"
        onClick={() => {
          if (rx.status === "Ready") return go("Point of sale", rx.key);
          const status = rx.status === "To review" ? "Preparing" : "Ready";
          record(
            {
              queue: sample.queue.map((r) =>
                r.key === code ? { ...r, status } : r,
              ),
            },
            status,
            code,
            0,
          );
          close();
        }}
      >
        {t(action)}
        <ArrowRight size={17} />
      </button>
    </>
  );
}
function Queue({ tabs }: { tabs: boolean }) {
  const { t, sample, open, go } = useDash();
  const [filter, pick] = useState("All");
  const rows = sample.queue.filter(
    (r) => filter === "All" || r.status === filter,
  );
  return (
    <section className="boardSheet rxSheet">
      <div className="counterHead">
        <h2>
          {t("Prescription queue")} <span>{sample.queue.length}</span>
        </h2>
        <button className="textLink" onClick={() => go("Prescriptions")}>
          {t("View all")}
          <ArrowRight size={15} />
        </button>
      </div>
      {tabs && (
        <div className="rxTabs">
          {["All", "To review", "Preparing", "Ready"].map((s) => (
            <button key={s} aria-pressed={s === filter} onClick={() => pick(s)}>
              {t(s)}
            </button>
          ))}
        </div>
      )}
      <div className="rxLine labels">
        <span>{t("Customer")}</span>
        <span>{t("Received")}</span>
        <span>{t("Status")}</span>
        <span />
      </div>
      {rows.map((r) => (
        <button
          key={r.key}
          className="rxLine"
          onClick={() => open("Review prescription", r.key)}
        >
          <span className="rxPerson">
            <span className={"monogram mono" + sample.queue.indexOf(r)}>
              {r.customer
                .split(" ")
                .map((n) => n[0])
                .join("")}
            </span>
            <span>
              {r.customer}
              <small>
                {r.key} <i>·</i> {r.items.length}{" "}
                {t(r.items.length > 1 ? "items" : "item")}
              </small>
            </span>
          </span>
          <span className="arrival">{r.time}</span>
          <Status status={r.status} />
          <ChevronRight size={17} />
        </button>
      ))}
      {!rows.length && <p className="blank">{t("Nothing waiting here")}</p>}
    </section>
  );
}
export function PrescriptionList() {
  const { sample, t, open, sales, needsRx } = useDash();
  const [history, show] = useState(false);
  const rows = sales.filter(
    (s) => !s.refundOf && (s.rx || s.lines.some((l) => needsRx(l.id))),
  );
  return (
    <>
      <div className="rxTabs pages">
        <button aria-pressed={!history} onClick={() => show(false)}>
          {t("Prescription queue")}
        </button>
        <button aria-pressed={history} onClick={() => show(true)}>
          {t("Dispensed")}
        </button>
      </div>
      {history ? (
        <DataTable
          key="history"
          title="Dispensed"
          grid={{
            titles: ["Receipt", "Customer", "Staff", "Total (ETB)"],
            rows: rows.map((s) => [
              s.key,
              s.customer,
              s.staff,
              format(s.total, true),
            ]),
          }}
          filter={2}
          onSelect={(i) => open("Receipt", rows[i].key)}
        />
      ) : (
        <DataTable
          key="current"
          title="Prescription queue"
          actions={
            <button
              className="d-btn primary"
              onClick={() => open("New prescription")}
            >
              <Plus size={16} />
              {t("New prescription")}
            </button>
          }
          grid={{
            titles: ["Prescription", "Customer", "Received", "Units", "Status"],
            rows: sample.queue.map((s) => [
              s.key,
              s.customer,
              s.time,
              s.items.length,
              s.status,
            ]),
          }}
          filter={4}
          onSelect={(i) => open("Review prescription", sample.queue[i].key)}
        />
      )}
    </>
  );
}
function Risks({ compact }: { compact: boolean }) {
  const { alerts, t, p, open, go, today, catalog } = useDash();
  const groups = ["Out of stock", "Low stock", "Near expiry", "Expired"];
  const icons = [PackageX, PackageOpen, CalendarClock, TriangleAlert];
  const flags = groups.flatMap((s) =>
    alerts
      .filter((b) => condition(b, p.window) === s)
      .sort((a, b) => a.id - b.id)
      .slice(0, 1),
  );
  return (
    <section className="boardSheet alertSheet">
      <div className="counterHead">
        <h2>{t("Stock alerts")}</h2>
        <button className="textLink" onClick={() => go("Alerts")}>
          {t("View all")}
          <ArrowRight size={15} />
        </button>
      </div>
      {compact
        ? groups.map((s, i) => {
            const Icon = icons[i];
            return (
              <button
                key={s}
                className="watchLine"
                onClick={() => go("Inventory", s)}
              >
                <Icon size={18} />
                {t(s)}
                <b>
                  {alerts.filter((b) => condition(b, p.window) === s).length}
                </b>
                <ChevronRight size={16} />
              </button>
            );
          })
        : flags.map((b) => {
            const status = condition(b, p.window);
            const Icon = icons[groups.indexOf(status)];
            return (
              <button
                key={b.key}
                className="alertLine"
                onClick={() => open("Batch", b.key)}
              >
                <span className={"alertSymbol mark" + groups.indexOf(status)}>
                  <Icon size={20} />
                </span>
                <span>
                  {catalog[b.id]}
                  <small
                    className={
                      ["Expired", "Out of stock"].includes(status)
                        ? "critical"
                        : ""
                    }
                  >
                    <i />
                    {t(status)}
                    {status === "Low stock"
                      ? " · " + (b.onHand ?? b.qty) + " " + t("units")
                      : status === "Near expiry" || status === "Expired"
                        ? " · " + dayLabel(today, b.days, p.am)
                        : ""}
                  </small>
                </span>
                <ChevronRight size={17} />
              </button>
            );
          })}
      {!alerts.length && <p className="blank">{t("Nothing waiting here")}</p>}
    </section>
  );
}
function Shift({ second }: { second: boolean }) {
  const { t, sales, employee, go } = useDash();
  const mine = summary(
    sales.filter((s) => s.ago === 0 && s.staff === employee),
  );
  return (
    <section className="boardSheet shiftSheet">
      <div className="counterHead">
        <h2>{t("My shift")}</h2>
        <button className="textLink" onClick={() => go("Sales", "mine")}>
          {t("Sales history")}
          <ArrowRight size={15} />
        </button>
      </div>
      <div className="shiftNumbers">
        <div>
          <span>{t("Today's sales")}</span>
          <strong>
            {format(mine.total)} <small>ETB</small>
          </strong>
        </div>
        <div>
          <span>{t("Transactions")}</span>
          <strong>{mine.count}</strong>
        </div>
        {!second && (
          <div>
            <span>{t("Average sale")}</span>
            <strong>
              {format(mine.total / (mine.count || 1))} <small>ETB</small>
            </strong>
          </div>
        )}
      </div>
    </section>
  );
}
export function Counter({ second }: { second: boolean }) {
  const { t, employee, branch, go } = useDash();
  if (!second) return <Pulse />;
  const action = (
    <button
      className="d-btn primary saleNow"
      onClick={() => go("Point of sale")}
    >
      <Plus size={19} />
      {t("New sale")} <kbd>F2</kbd>
    </button>
  );
  return (
    <div className="counterHome">
      <div className="dayHead">
        <div>
          <h1>
            {second
              ? t("My workspace")
              : t("Good afternoon") + ", " + employee.split(" ")[0]}
          </h1>
          <div className="captionLine">
            <span className="phLocation">
              <Store size={15} />
              {t(branch)}
            </span>
            <Dates />
          </div>
        </div>
        {!second && action}
      </div>
      <div className="lookupRow">
        <Lookup compact={second} />
        {second && action}
      </div>
      <div className="counterColumns">
        <Queue tabs={second} />
        {second ? (
          <div className="counterSide">
            <Shift second />
            <Risks compact />
          </div>
        ) : (
          <Risks compact={false} />
        )}
      </div>
      {!second && <Shift second={false} />}
    </div>
  );
}
