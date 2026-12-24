"use client";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Plus,
  PackageX,
  PackageOpen,
  CalendarClock,
  TriangleAlert,
} from "lucide-react";
import { useDash } from "./state";
import { condition, dayLabel, format, summary, type Rx } from "./data";
import { Pack } from "./art";
import { Dates } from "./workspace";
import { Lookup, Status } from "./counter";

const steps = ["To review", "Preparing", "Ready"];
const initials = (name: string) =>
  name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2);
// The database runs on Addis Ababa time (UTC+3), so the clock follows it.
const clock = () => {
  const d = new Date(Date.now() + 3 * 3600000);
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes() };
};
const hhmm = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return (
    String(Math.floor(m / 60)).padStart(2, "0") +
    ":" +
    String(m % 60).padStart(2, "0")
  );
};
function useClock() {
  const [now, set] = useState<ReturnType<typeof clock> | null>(null);
  useEffect(() => {
    set(clock());
    const id = setInterval(() => set(clock()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}
function useWaited() {
  const { t } = useDash();
  return (rx: Rx) => {
    const m = Math.max(0, rx.wait ?? 0);
    if (m < 60) return m + " " + t("min");
    if (m < 1440)
      return (
        Math.floor(m / 60) + " " + t("h") + " " + (m % 60) + " " + t("min")
      );
    return Math.floor(m / 1440) + " " + t("d");
  };
}
// Moves a prescription one step on, or opens checkout when it is ready.
export function useAdvance() {
  const { sample, record, go } = useDash();
  return (rx: Rx) => {
    if (rx.status === "Ready") return go("Point of sale", rx.key);
    const status = rx.status === "To review" ? "Preparing" : "Ready";
    return record(
      {
        queue: sample.queue.map((r) =>
          r.key === rx.key ? { ...r, status } : r,
        ),
      },
      status,
      rx.key,
      0,
    );
  };
}

function Timeline({
  chosen,
  choose,
}: {
  chosen?: string;
  choose: (key: string) => void;
}) {
  const { t, sample, go } = useDash();
  const now = useClock();
  const waited = useWaited();
  const [filter, pick] = useState("All");
  const rows = sample.queue.filter(
    (r) => filter === "All" || r.status === filter,
  );
  // The axis covers the longest wait, at least half an hour, in tens of minutes.
  const span = Math.max(
    30,
    Math.ceil(Math.max(0, ...sample.queue.map((r) => r.wait ?? 0)) / 10) * 10,
  );
  const minutes = now ? now.hour * 60 + now.minute : 0;
  // Clock times read well within a few hours; older queues show how long ago.
  const tick = (ago: number) =>
    span <= 180
      ? hhmm(minutes - ago)
      : waited({ wait: Math.round(ago) } as Rx).replace(/ 0 min$/, "");
  return (
    <section className="tile pulseQueue">
      <div className="counterHead">
        <h2>{t("Prescription queue")}</h2>
        <button className="textLink" onClick={() => go("Prescriptions")}>
          {t("View all")}
          <ArrowRight size={15} />
        </button>
      </div>
      <div className="rxTabs pulseTabs" role="group" aria-label={t("Status")}>
        {["All", ...steps].map((s) => (
          <button key={s} aria-pressed={s === filter} onClick={() => pick(s)}>
            {t(s)}
            <b>
              {s === "All"
                ? sample.queue.length
                : sample.queue.filter((r) => r.status === s).length}
            </b>
          </button>
        ))}
      </div>
      <div className="lane laneHead" aria-hidden>
        <span>{t("Customer")}</span>
        <span className="track">
          {[3, 2, 1].map((n) => (
            <i key={n} style={{ left: ((3 - n) / 3) * 100 + "%" }}>
              {now && tick((span * n) / 3)}
            </i>
          ))}
          <i className="now">
            {t("Now")} {now && hhmm(minutes)}
          </i>
        </span>
        <span />
      </div>
      {rows.map((r) => {
        const share = Math.min(1, Math.max(0, r.wait ?? 0) / span);
        const tone =
          r.status === "Ready"
            ? "done"
            : r.status === "Preparing"
              ? "filling"
              : "review";
        return (
          <button
            key={r.key}
            className="lane rxLine"
            aria-pressed={r.key === chosen}
            onClick={() => choose(r.key)}
          >
            <span className="rxPerson">
              <span className={"monogram mono" + (sample.queue.indexOf(r) % 5)}>
                {initials(r.customer)}
              </span>
              <span>
                {r.customer}
                <small>
                  {r.key} <i>·</i> {r.items.length}{" "}
                  {t(r.items.length > 1 ? "items" : "item")}
                </small>
              </span>
            </span>
            <span className="track">
              {[1, 2].map((n) => (
                <i
                  key={n}
                  className="grid"
                  style={{ left: (n / 3) * 100 + "%" }}
                />
              ))}
              <span
                className={"bar " + tone + (share < 0.22 ? " short" : "")}
                style={{ width: Math.max(share * 100, 3) + "%" }}
              >
                <em>{waited(r)}</em>
              </span>
            </span>
            <Status status={r.status} />
          </button>
        );
      })}
      {!rows.length && <p className="blank">{t("Nothing waiting here")}</p>}
    </section>
  );
}

export function Ticket({ rx }: { rx?: Rx }) {
  const { t, catalog, stock, price } = useDash();
  const advance = useAdvance();
  const waited = useWaited();
  if (!rx)
    return (
      <section className="tile pulseTicket">
        <p className="blank">{t("Nothing waiting here")}</p>
      </section>
    );
  const step = steps.indexOf(rx.status);
  const lines = [...new Set(rx.items)].map((id) => ({
    id,
    qty: rx.items.filter((v) => v === id).length,
  }));
  const total = lines.reduce((n, l) => n + l.qty * price(l.id), 0);
  return (
    <section className="tile pulseTicket" aria-label={rx.key}>
      <div className="ticketTop">
        <small>{rx.key}</small>
        <Status status={rx.status} />
      </div>
      <div className="ticketWho">
        <span className="monogram">{initials(rx.customer)}</span>
        <span>
          <b>{rx.customer}</b>
          <small>
            {t("Received")} {rx.time}, {t("waiting")} {waited(rx)}
          </small>
        </span>
      </div>
      <ol className="ticketSteps">
        {["Review", "Prepare", "Hand over"].map((s, i) => (
          <li
            key={s}
            className={i <= step ? "done" : ""}
            aria-current={i === step}
          >
            {t(s)}
          </li>
        ))}
      </ol>
      {(rx.prescriber || rx.note) && (
        <p className="ticketNote">
          {rx.prescriber}
          {rx.prescriber && rx.note && " · "}
          {rx.note}
        </p>
      )}
      <div className="ticketItems">
        {lines.map((l) => (
          <div key={l.id}>
            <Pack id={l.id} />
            <span>
              <b>{catalog[l.id]}</b>
              <small>
                {stock
                  .filter((b) => b.id === l.id && b.days > 0)
                  .reduce((n, b) => n + b.qty, 0)}{" "}
                {t("in stock")}
              </small>
            </span>
            <em>× {l.qty}</em>
          </div>
        ))}
      </div>
      <div className="ticketTotal">
        <span>{t("Total")}</span>
        <strong>
          {format(total, true)} <small>ETB</small>
        </strong>
      </div>
      <button className="d-btn primary" onClick={() => advance(rx)}>
        {t(
          rx.status === "To review"
            ? "Start preparing"
            : rx.status === "Preparing"
              ? "Mark ready"
              : "Hand over",
        )}
      </button>
    </section>
  );
}

function Shift() {
  const { t, sales, employee, go } = useDash();
  const now = useClock();
  const mine = sales.filter(
    (s) => s.ago === 0 && s.staff === employee && !s.refundOf,
  );
  const totals = summary(mine);
  const hourOf = (s: { time: string }) => Number(s.time.slice(0, 2)) || 0;
  const last = [...mine].sort((a, b) => b.time.localeCompare(a.time))[0];
  const first = Math.min(8, ...mine.map(hourOf));
  const end = Math.max(first + 7, now?.hour ?? 0, ...mine.map(hourOf));
  const hours = Array.from(
    { length: Math.min(end - first + 1, 16) },
    (_, i) => {
      const hour = first + i;
      const list = mine.filter((s) => hourOf(s) === hour);
      return { hour, count: list.length, total: summary(list).total };
    },
  );
  const peak = hours.reduce((a, b) => (b.total > a.total ? b : a), hours[0]);
  const [focus, look] = useState<number | null>(null);
  const shown = hours.find((h) => h.hour === focus) ?? peak;
  const label = (h: (typeof hours)[number]) =>
    String(h.hour).padStart(2, "0") +
    ":00, " +
    format(h.total, true) +
    " ETB, " +
    h.count +
    " " +
    t(h.count === 1 ? "sale" : "sales");
  return (
    <section className="tile pulseShift">
      <div className="counterHead">
        <h2>{t("My shift")}</h2>
        <button className="textLink" onClick={() => go("Sales", "mine")}>
          {t("Sales history")}
          <ArrowRight size={15} />
        </button>
      </div>
      <div className="shiftBody">
        <div className="shiftNumbers">
          <div>
            <span>{t("Today's sales")}</span>
            <strong className="big">{format(totals.total, true)}</strong>
            <small>
              ETB
              {last ? ", " + t("last sale at") + " " + last.time : ""}
            </small>
          </div>
          <div className="pair">
            <div>
              <span>{t("Transactions")}</span>
              <strong>{totals.count}</strong>
            </div>
            <div>
              <span>{t("Average sale")}</span>
              <strong>
                {format(totals.total / (totals.count || 1), true)}{" "}
                <small>ETB</small>
              </strong>
            </div>
          </div>
        </div>
        <div className="hourChart">
          <div className="hourHead">
            <span>{t("Sales by hour")}</span>
            <b aria-live="polite">
              {peak.total ? label(shown) : t("No sales yet")}
            </b>
          </div>
          <div className="hourBars">
            {hours.map((h) => (
              <button
                key={h.hour}
                className={h === peak && h.total ? "peak" : ""}
                aria-label={label(h)}
                onMouseEnter={() => look(h.hour)}
                onMouseLeave={() => look(null)}
                onFocus={() => look(h.hour)}
                onBlur={() => look(null)}
              >
                <i
                  style={{
                    height:
                      (peak.total ? (h.total / peak.total) * 100 : 0) + "%",
                  }}
                />
                <span>{h.hour}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Alerts() {
  const { alerts, t, p, open, go, today, catalog } = useDash();
  const groups = ["Expired", "Out of stock", "Low stock", "Near expiry"];
  const icons = [TriangleAlert, PackageX, PackageOpen, CalendarClock];
  const flags = groups.flatMap((s) =>
    alerts
      .filter((b) => condition(b, p.window) === s)
      .sort((a, b) => a.id - b.id)
      .slice(0, 1),
  );
  return (
    <section className="tile pulseAlerts">
      <div className="counterHead">
        <h2>{t("Stock alerts")}</h2>
        <button className="textLink" onClick={() => go("Alerts")}>
          {t("View all")}
          <ArrowRight size={15} />
        </button>
      </div>
      {flags.map((b) => {
        const status = condition(b, p.window);
        const Icon = icons[groups.indexOf(status)];
        const units = b.onHand ?? b.qty;
        const minimum = b.minimum ?? b.min;
        const stocked = status === "Out of stock" || status === "Low stock";
        return (
          <div key={b.key} className={"pulseAlert a" + groups.indexOf(status)}>
            <div className="alertTop">
              <Pack id={b.id} />
              <b>{catalog[b.id]}</b>
              <button
                className="textLink"
                onClick={() =>
                  stocked ? open("New request", b.key) : open("Batch", b.key)
                }
              >
                {t(stocked ? "Request" : "View")}
              </button>
            </div>
            {stocked && (
              <span className="meter" aria-hidden>
                <i
                  style={{
                    width: minimum
                      ? Math.min(100, (units / minimum) * 100) + "%"
                      : 0,
                  }}
                />
              </span>
            )}
            <div className="alertBottom">
              <span>
                <Icon size={14} />
                {t(status)}
              </span>
              <small>
                {status === "Low stock"
                  ? units + " " + t("of") + " " + minimum + " " + t("minimum")
                  : status === "Out of stock"
                    ? "0 " + t("units")
                    : dayLabel(today, b.days, p.am)}
              </small>
            </div>
          </div>
        );
      })}
      {!alerts.length && <p className="blank">{t("Nothing waiting here")}</p>}
    </section>
  );
}

export function Pulse() {
  const { t, employee, sample, go } = useDash();
  const now = useClock();
  const [chosen, choose] = useState<string>();
  const rx = sample.queue.find((r) => r.key === chosen) ?? sample.queue[0];
  const greeting = !now
    ? "Hello"
    : now.hour < 12
      ? "Good morning"
      : now.hour < 17
        ? "Good afternoon"
        : "Good evening";
  return (
    <div className="counterHome pulse">
      <section className="pulseHero">
        <div>
          <h1>
            {t(greeting)}, {employee.split(" ")[0]}
          </h1>
          <Dates />
          <div className="lookupRow">
            <Lookup compact />
            <button
              className="d-btn primary saleNow"
              onClick={() => go("Point of sale")}
            >
              <Plus size={19} />
              {t("New sale")} <kbd>F2</kbd>
            </button>
          </div>
        </div>
        <img alt="" src="/images/lookup.webp" />
      </section>
      <div className="pulseGrid">
        <Timeline chosen={rx?.key} choose={choose} />
        <Ticket rx={rx} />
        <Shift />
        <Alerts />
      </div>
    </div>
  );
}
