import { useContext, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowUpRight,
  ChevronRight,
  Navigation,
  LocateFixed,
  ArrowLeft,
  MapPin,
  Plus,
  ListChecks,
} from "lucide-react";
import { address } from "./site-content";
import { Header, Clock, UI } from "./base";
export function Atlas() {
  const t = useTranslations().raw,
    { open, site, lang } = useContext(UI),
    [selected, set] = useState<number | null>(null);
  const contact = address(site, selected ?? 0, lang);
  const locations = site.branches.map((_, i) => address(site, i, lang).label);
  return (
    <div className="cityPage">
      <Header />
      <main
        id="main"
        className={
          "atlas " + (selected === null ? "overview" : "focus-" + selected)
        }
      >
        <div className="cityWindow">
          <div className="town">
            <img
              src={site.images.city}
              alt=""
              fetchPriority="high"
              draggable={false}
            />
            {locations.slice(0, 2).map((key, i) => (
              <button
                aria-pressed={selected === i}
                key={site.branches[i]}
                className={"pin pin" + i}
                onClick={() => set(selected === i ? null : i)}
              >
                <span>
                  <Plus strokeWidth={4} size={15} />
                </span>
                {key}
              </button>
            ))}
          </div>
          <div className="mapTools">
            <span>{t("legend")}</span>
            <button
              className="locate"
              aria-label={t("both")}
              title={t("both")}
              onClick={() => set(null)}
              disabled={selected === null}
            >
              <LocateFixed size={21} />
            </button>
          </div>
        </div>
        <div className="routeSheet">
          <div className="sheetHead">
            <span>
              <MapPin size={15} />
              {t("address")}
            </span>
            <Clock />
          </div>
          <div className="sheetMain enter" key={selected ?? "both"}>
            {selected === null ? (
              <>
                <h1>
                  {t("near")} <br />
                  {t("here")}
                </h1>
                <p>{t("mapGuide")}</p>
                <div
                  className={
                    "destinations" +
                    (locations.length > 2 ? " manyLocations" : "")
                  }
                >
                  {locations.map((b, i) => (
                    <button key={site.branches[i]} onClick={() => set(i)}>
                      <span>0{i + 1}</span>
                      {b}
                      <ChevronRight size={21} />
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <button className="returnMap" onClick={() => set(null)}>
                  <ArrowLeft size={16} />
                  {t("both")}
                </button>
                <h1>{contact.label}</h1>
                <p>
                  {[contact.street, contact.hours]
                    .filter(Boolean)
                    .join(" · ") || t("talkBody")}
                </p>
                {contact.phone && (
                  <a
                    className="contactNumber"
                    href={"tel:" + contact.phone.replace(/[^+0-9]/g, "")}
                  >
                    {contact.phone}
                  </a>
                )}
                <a
                  className="mapsGo"
                  href={contact.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Navigation size={17} />
                  {t("viewMap")}
                  <ArrowUpRight size={18} />
                </a>
              </>
            )}
          </div>
          <button className="showChecklist" onClick={() => open("check")}>
            <ListChecks size={18} />
            {t("check")}
            <ArrowUpRight size={17} />
          </button>
        </div>
      </main>
    </div>
  );
}
