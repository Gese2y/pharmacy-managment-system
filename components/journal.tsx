import { useContext, useState, useRef } from "react";
import {
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  MoveHorizontal,
  Plus,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { UI, Header, End, serviceKeys } from "./base";
const innerLimit = () =>
  typeof window === "undefined" ? 450 : window.innerWidth * 0.36;
const frames = ["paper", "witness", "listen", "still"] as const;
export function Journal() {
  const { open, site } = useContext(UI),
    t = useTranslations().raw,
    [position, set] = useState(1);
  const current = ((position % 4) + 4) % 4;
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const change = (delta: number) => set((c) => c + delta);
  return (
    <>
      <Header />
      <main id="main">
        <section className="photoIntro">
          <div className="folio">
            <span>{t("addis")}</span>
            <h1>
              {t("humans")} <i>{t("side")}</i>
            </h1>
            <span>{t("issue")}</span>
          </div>
          <div
            className="film"
            tabIndex={0}
            role="group"
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") change(-1);
              if (e.key === "ArrowRight") change(1);
            }}
            aria-label={t("issue")}
            onPointerDown={(e) => {
              start.current = e.clientX;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (start.current !== null) setDrag(e.clientX - start.current);
            }}
            onPointerCancel={() => {
              start.current = null;
              setDrag(0);
            }}
            onPointerUp={(e) => {
              if (start.current === null) return;
              const delta = e.clientX - start.current;
              if (Math.abs(delta) > 38) change(delta > 0 ? -1 : 1);
              else if (
                e.clientX <
                innerWidth *
                  (innerWidth <= 650 ? 0.105 : innerWidth <= 870 ? 0.15 : 0.24)
              )
                change(-1);
              else if (
                e.clientX >
                innerWidth *
                  (innerWidth <= 650 ? 0.895 : innerWidth <= 870 ? 0.85 : 0.76)
              )
                change(1);
              start.current = null;
              setDrag(0);
            }}
          >
            <div
              className={"strip" + (drag ? " grabbing" : "")}
              style={{
                transform:
                  "translateX(" +
                  Math.min(innerLimit(), Math.max(-innerLimit(), drag * 0.68)) +
                  "px)",
              }}
            >
              {[-2, -1, 0, 1, 2].map((offset) => {
                const n = position + offset;
                const i = ((n % 4) + 4) % 4;
                const asset = frames[i];
                return (
                  <figure
                    key={n}
                    className={"shot place" + (offset + 1)}
                    aria-hidden={offset !== 0}
                  >
                    <img
                      draggable={false}
                      src={site.images[asset]}
                      fetchPriority={offset === 0 ? "high" : "auto"}
                      alt={t("frame" + (i + 1))}
                    />
                  </figure>
                );
              })}
            </div>
          </div>
          <div className="filmTools">
            <div className="counterNo">
              0{current + 1}
              <div>
                <div
                  style={{ transform: "translateX(" + current * 100 + "%)" }}
                />
              </div>
              04
            </div>
            <div className="filmCaption" aria-live="polite" key={current}>
              {t("frame" + (current + 1))}
            </div>
            <div className="filmArrows">
              <span>
                <MoveHorizontal size={18} />
                {t("drag")}
              </span>
              <button onClick={() => change(-1)} aria-label={t("previous")}>
                <ArrowLeft size={21} />
              </button>
              <button onClick={() => change(1)} aria-label={t("next")}>
                <ArrowRight size={21} />
              </button>
            </div>
          </div>
        </section>
        <section id="about" className="letter">
          <span>
            {t("brand")} <i>{t("suffix")}</i>
          </span>
          <p>{t("aboutBody")}</p>
          <button onClick={() => open("branches")}>
            {t("visitUs")}
            <ArrowUpRight size={18} />
          </button>
        </section>
        <section id="services" className="index">
          <h2>{t("issue")}</h2>
          <div>
            {site.services.map((i) => {
              const [s, b] = serviceKeys(i);
              return (
                <details key={s} name="care">
                  <summary>
                    {t(s)}
                    <Plus size={22} />
                  </summary>
                  <p>{t(b)}</p>
                </details>
              );
            })}
          </div>
        </section>
      </main>
      <End />
    </>
  );
}
