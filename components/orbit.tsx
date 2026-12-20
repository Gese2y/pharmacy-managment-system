import { useContext, useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  Move3D,
  Pause,
  Play,
} from "lucide-react";
import { UI, Header, serviceKeys } from "./base";
import { siteColors } from "./site-content";
import { Capsule } from "./capsule";
export function Orbit() {
  const { open, site } = useContext(UI),
    t = useTranslations().raw;
  const [selected, select] = useState<number | null>(null);
  const [hover, highlight] = useState<number | null>(null);
  const [paused, pause] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => pause(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return (
    <div className="space">
      <Header />
      <main id="main" className="orbital">
        <div className="instrument">
          <Capsule
            brand={t("brand")}
            ink={site.palette || site.color ? siteColors(site).ink : undefined}
            mode={selected ?? hover ?? -1}
            paused={paused}
          />
          <div className="controls">
            <button
              onClick={() => pause(!paused)}
              aria-label={t(paused ? "play" : "pause")}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
            <span>
              <Move3D size={16} />
              {t("motion")}
            </span>
          </div>
        </div>
        <section className="chooser enter" key={selected ?? "all"}>
          {selected === null ? (
            <>
              <div className="spectral">
                <span />
                {t("guide")}
              </div>
              <h1>{t("ready")}</h1>
              <div className="options">
                {site.services.map((i, position) => (
                  <button
                    key={i}
                    onClick={() => {
                      select(i);
                      highlight(null);
                    }}
                    onPointerEnter={() => highlight(i)}
                    onPointerLeave={() => highlight(null)}
                    onFocus={() => highlight(i)}
                    onBlur={() => highlight(null)}
                  >
                    <small>0{position + 1}</small>
                    {t(serviceKeys(i)[0])}
                    <ArrowUpRight size={20} />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <button className="orbBack" onClick={() => select(null)}>
                <ArrowLeft size={18} />
                {t("return")}
              </button>
              <h1>{t(serviceKeys(selected)[0])}</h1>
              <p>{t(serviceKeys(selected)[1])}</p>
              <button className="orbGo" onClick={() => open("branches")}>
                {t("find")}
                <ArrowRight size={18} />
              </button>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
