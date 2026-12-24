"use client";
import { useState } from "react";
import { Pill, Plus, Printer } from "lucide-react";
import { useDash } from "./state";
import { dayLabel, format, type Sale } from "./data";
import { DataTable, printGrid } from "./table";
import { Ticket } from "./pulse";

// On narrow screens the panel sits below the table, so bring it into view.
const reveal = () => {
  if (window.innerWidth < 1100)
    requestAnimationFrame(() =>
      document
        .querySelector(".rxBody > aside, .rxBody .pulseTicket")
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
};
function Stats({ items }: { items: [string, React.ReactNode, string?][] }) {
  const { t } = useDash();
  return (
    <dl className="rxStats">
      {items.map(([label, value, unit]) => (
        <div key={label}>
          <dt>{t(label)}</dt>
          <dd>
            {value}
            {unit && <small>{t(unit)}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Dispensed() {
  const { t, sales, needsRx, catalog, open, price, today, p } = useDash();
  const date = (offset: number) => dayLabel(today, offset, p.am);
  const rows = sales.filter(
    (s) => !s.refundOf && (s.rx || s.lines.some((l) => needsRx(l.id))),
  );
  const [chosen, choose] = useState<string>();
  const [page, view] = useState<number[]>([]);
  const sale = rows.find((s) => s.key === chosen) ?? rows[page[0] ?? 0];
  const name = (l: Sale["lines"][number]) => l.label || catalog[l.id];
  const each = (l: Sale["lines"][number]) => l.unitPrice ?? price(l.id);
  const others = sale
    ? rows.filter(
        (s) =>
          s.customer === sale.customer &&
          s.key !== sale.key &&
          s.customer !== "Walk-in",
      )
    : [];
  return (
    <>
      <Stats
        items={[
          ["All receipts", rows.length.toLocaleString("en-US")],
          ["Shown on this page", page.length, "receipts"],
          [
            "Total on this page",
            format(
              page.reduce((n, i) => n + rows[i].total, 0),
              true,
            ),
            "ETB",
          ],
        ]}
      />
      <DataTable
        key="history"
        title="Dispensed"
        grid={{
          titles: ["Receipt", "Customer", "Medicines", "Staff", "Total (ETB)"],
          rows: rows.map((s) => [
            s.key,
            s.customer,
            name(s.lines[0]) +
              (s.lines.length > 1
                ? " + " + (s.lines.length - 1) + " " + t("more")
                : ""),
            s.staff,
            format(s.total, true),
          ]),
        }}
        filter={3}
        selected={sale ? rows.indexOf(sale) : undefined}
        onView={view}
        onSelect={(i) => {
          choose(rows[i].key);
          reveal();
        }}
      />
      {sale ? (
        <aside className="rxCard" aria-label={sale.key}>
          <div className="ticketTop">
            <span className="rxStatus done">
              <i />
              {t("Dispensed")}
            </span>
            <small>{sale.key}</small>
          </div>
          <div>
            <h2>{sale.customer}</h2>
            <small>
              {t("Dispensed by")} {sale.staff} · {date(-sale.ago)} {sale.time}
            </small>
          </div>
          <div className="rxCardLines">
            {sale.lines.map((l, i) => (
              <div key={i}>
                <span className="sq">
                  <Pill size={17} />
                </span>
                <span>
                  <b>{name(l)}</b>
                  <small>
                    {format(each(l), true)} {t("each")}
                  </small>
                </span>
                <em>× {l.qty}</em>
                <b>{format(each(l) * l.qty, true)}</b>
              </div>
            ))}
          </div>
          <div className="rxCardTotal">
            <small>{t("Total")}</small>
            <strong>
              {format(sale.total, true)} <span>ETB</span>
            </strong>
          </div>
          <div className="rxCardActions">
            <button
              className="d-btn primary"
              onClick={() =>
                printGrid(
                  {
                    titles: [t("Medicine"), t("Quantity"), t("Total (ETB)")],
                    rows: [
                      ...sale.lines.map((l) => [
                        name(l),
                        l.qty,
                        format(each(l) * l.qty, true),
                      ]),
                      [t("Total"), "", format(sale.total, true)],
                    ],
                  },
                  sale.key,
                  sale.customer +
                    " · " +
                    sale.staff +
                    " · " +
                    date(-sale.ago) +
                    " " +
                    sale.time,
                )
              }
            >
              {t("Print receipt")}
              <i>
                <Printer size={16} />
              </i>
            </button>
            <button className="d-btn" onClick={() => open("Receipt", sale.key)}>
              {t("Open sale")}
            </button>
          </div>
          {others.length > 0 && (
            <div className="rxOthers">
              <small>{t("Other receipts for this customer")}</small>
              <div>
                {others.slice(0, 6).map((s) => (
                  <button key={s.key} onClick={() => choose(s.key)}>
                    {s.key}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      ) : (
        <aside className="rxCard">
          <p className="blank">{t("No matching records")}</p>
        </aside>
      )}
    </>
  );
}

function Waiting() {
  const { t, sample } = useDash();
  const [chosen, choose] = useState<string>();
  const [page, view] = useState<number[]>([]);
  const rows = sample.queue;
  const rx = rows.find((r) => r.key === chosen) ?? rows[page[0] ?? 0];
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  return (
    <>
      <Stats
        items={[
          ["Waiting", rows.length, "prescriptions"],
          ["To review", count("To review")],
          ["Ready", count("Ready"), "to hand over"],
        ]}
      />
      <DataTable
        key="current"
        title="Prescription queue"
        grid={{
          titles: ["Prescription", "Customer", "Received", "Items", "Status"],
          rows: rows.map((s) => [
            s.key,
            s.customer,
            s.time,
            s.items.length,
            s.status,
          ]),
        }}
        filter={4}
        selected={rx ? rows.indexOf(rx) : undefined}
        onView={view}
        onSelect={(i) => {
          choose(rows[i].key);
          reveal();
        }}
      />
      <Ticket rx={rx} />
    </>
  );
}

export function PrescriptionList() {
  const { t, sample, sales, needsRx, open, screen } = useDash();
  const [history, show] = useState(screen.key === "Dispensed");
  const dispensed = sales.filter(
    (s) => !s.refundOf && (s.rx || s.lines.some((l) => needsRx(l.id))),
  ).length;
  return (
    <div className="rxPage">
      <div className="rxPageHead">
        <h1>{t("Prescriptions")}</h1>
        <div className="rxSwitch" role="group" aria-label={t("Prescriptions")}>
          <button aria-pressed={!history} onClick={() => show(false)}>
            {t("Queue")} <b>{sample.queue.length}</b>
          </button>
          <button aria-pressed={history} onClick={() => show(true)}>
            {t("Dispensed")} <b>{dispensed.toLocaleString("en-US")}</b>
          </button>
        </div>
        <button
          className="d-btn primary rxNew"
          onClick={() => open("New prescription")}
        >
          <Plus size={16} />
          {t("New prescription")}
        </button>
      </div>
      <div className="rxBody">{history ? <Dispensed /> : <Waiting />}</div>
    </div>
  );
}
