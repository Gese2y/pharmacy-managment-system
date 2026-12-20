"use client";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { branches, condition, dayLabel, format, states, summary } from "./data";
import { useDash } from "./state";
const paint = ["#1946db", "#efa438"];
export function Trend({ second }: { second: boolean }) {
  const { days, p, t, prefs, go, today, recent, manager } = useDash();
  const series = [0, 1].filter((i) => p.scope === -1 || p.scope === i);
  const colors = second ? ["#fff", "#ffdc42"] : paint;
  const tick = second ? "#d2e1ff" : "#707c95";
  const rows = days.map((d) => ({ ...d, date: dayLabel(today, -d.ago, p.am) }));
  return (
    <section className="tile trend">
      <div className="tileTitle">
        <h2>{t("Sales trend")}</h2>
        <div className="period">
          {[7, 30].map((period) => (
            <button
              key={period}
              aria-pressed={p.period === period}
              onClick={() => prefs({ period })}
            >
              {period} {t("days")}
            </button>
          ))}
        </div>
      </div>
      <div className="plotCaption">
        <button
          className="plotSum"
          onClick={() =>
            go(
              manager ? "Reports" : "Sales",
              manager ? "Sales by day" : undefined,
            )
          }
        >
          {format(summary(recent).total)} <small>ETB</small>
          <ArrowUpRight size={15} />
        </button>
        <div className="plotKeys">
          {series.map((i) => (
            <span key={i}>
              <i style={{ background: colors[i] }} />
              {t(branches[i])}
            </span>
          ))}
        </div>
      </div>
      <div className="plot" key={p.period + "-" + p.scope}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ComposedChart
            data={rows}
            margin={{ top: 13, left: 0, bottom: 0, right: 18 }}
            barCategoryGap={p.period === 30 ? "10%" : "25%"}
            barGap={3}
          >
            <defs>
              {series.map((i) => (
                <linearGradient
                  key={i}
                  id={"shade" + i}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={colors[i]} stopOpacity={0.17} />
                  <stop
                    offset="100%"
                    stopColor={colors[i]}
                    stopOpacity={0.006}
                  />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 4"
              stroke={second ? "#ffffff39" : "#e2e7f0"}
            />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              minTickGap={18}
              tickMargin={12}
              tick={{ fill: tick, fontSize: 11 }}
              height={30}
              interval="preserveStartEnd"
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: tick, fontSize: 11 }}
              tickFormatter={(v) =>
                v === 0 ? "0" : Math.round(v / 100000) + "k"
              }
              width={43}
              tickMargin={8}
              tickCount={5}
            />
            <Tooltip
              cursor={
                second
                  ? { fill: "#ffffff17" }
                  : { stroke: "#94a5d5", strokeDasharray: "3 4" }
              }
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="d-tip">
                    <b>{label}</b>
                    {payload.map((item) => (
                      <div key={String(item.name)}>
                        {item.name}{" "}
                        <strong>{format(Number(item.value))} ETB</strong>
                      </div>
                    ))}
                  </div>
                ) : null
              }
            />
            {series.map((i) =>
              second ? (
                <Bar
                  key={i}
                  isAnimationActive={false}
                  dataKey={i ? "b" : "a"}
                  name={t(branches[i])}
                  fill={colors[i]}
                  radius={[8, 8, 3, 3]}
                  maxBarSize={29}
                />
              ) : (
                <Area
                  key={i}
                  isAnimationActive={false}
                  dataKey={i ? "b" : "a"}
                  type="monotone"
                  name={t(branches[i])}
                  fill={"url(#shade" + i + ")"}
                  stroke={colors[i]}
                  strokeWidth={3}
                  dot={
                    p.period === 7
                      ? { strokeWidth: 2, r: 3.5, fill: "white" }
                      : false
                  }
                  activeDot={{ r: 5, strokeWidth: 2 }}
                />
              ),
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
export function Health() {
  const { p, stock, near, go, t, cost } = useDash();
  const total = stock.length;
  const buckets = states.map(
    (s) => stock.filter((item) => condition(item, p.window) === s).length,
  );
  const colors = ["#204bd8", "#f6b53c", "#79aefa", "#f27764", "#bd365a"];
  return (
    <section className="tile health">
      <div className="tileTitle">
        <h2>{t("Stock health")}</h2>
        <button
          aria-label={t("Inventory")}
          className="d-round"
          onClick={() => go("Inventory")}
        >
          <ArrowUpRight size={17} />
        </button>
      </div>
      <div className="ringRow">
        <button className="stockRing" onClick={() => go("Inventory")}>
          <svg viewBox="0 0 120 120" aria-hidden>
            {buckets.map((n, i) => {
              const part = (100 * n) / total,
                off =
                  (buckets.slice(0, i).reduce((a, b) => a + b, 0) * 100) /
                  total;
              return n ? (
                <circle
                  key={i}
                  cx="60"
                  cy="60"
                  r="49"
                  fill="none"
                  stroke={colors[i]}
                  strokeWidth="16"
                  pathLength="100"
                  strokeDasharray={Math.max(part - 0.55, 0.1) + " 100"}
                  strokeDashoffset={-off}
                  transform="rotate(-90 60 60)"
                />
              ) : null;
            })}
          </svg>
          <span>
            {total}
            <small>{t("Batches")}</small>
          </span>
        </button>
        <div className="ringLabels">
          {states.map((s, i) => (
            <button onClick={() => go("Inventory", s)} key={s}>
              <i style={{ background: colors[i] }} />
              {t(s)}
              <b>{buckets[i]}</b>
            </button>
          ))}
        </div>
      </div>
      <button className="risk" onClick={() => go("Inventory", "Near expiry")}>
        <span>
          {t("Expiring in")} {p.window} {t("days")}
        </span>
        <strong>
          {format(near.reduce((s, b) => s + b.qty * cost(b.id), 0))} ETB
        </strong>
        <ArrowRight size={16} />
      </button>
    </section>
  );
}
