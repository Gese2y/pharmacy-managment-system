import { useContext, useRef } from "react";
import { useTranslations } from "next-intl";
import { ArrowUpRight, ArrowDown, MapPin, MoveRight } from "lucide-react";
import { BrandedBottle } from "./branded-bottle";
import { address } from "./site-content";
import { UI, Header, serviceKeys, End, Mark } from "./base";

export function Seal({
  label = "GELEAD PHARMACY ✳ ADDIS ABABA ✳ ",
}: {
  label?: string;
}) {
  return (
    <svg className="seal" aria-hidden viewBox="0 0 140 140">
      <circle cx="70" cy="70" r="69" fill="#ffdf49" />
      <defs>
        <path
          id="orbit"
          d="M70,70 m-51,0 a51,51 0 1,1 102,0 a51,51 0 1,1 -102,0"
        />
      </defs>
      <text
        fill="currentColor"
        fontSize="12"
        fontWeight="680"
        letterSpacing="1.3"
      >
        <textPath href="#orbit" textLength="319">
          {label}
        </textPath>
      </text>
      <g transform="rotate(-16 70 70)" fill="currentColor">
        <ellipse cx="57" cy="58" rx="4.7" ry="10" />
        <ellipse cx="83" cy="58" rx="4.7" ry="10" />
        <path
          d="M39 77Q70 123 101 77"
          stroke="currentColor"
          strokeWidth="5.5"
          strokeLinecap="round"
          fill="none"
        />
      </g>
    </svg>
  );
}
export function Blue() {
  const t = useTranslations().raw,
    { open, site, lang } = useContext(UI),
    hero = useRef<HTMLElement>(null);
  return (
    <>
      <main id="main">
        <section
          className="sky"
          ref={hero}
          onPointerMove={(e) => {
            if (e.pointerType === "mouse")
              hero.current?.style.setProperty(
                "--bend",
                (e.clientX / window.innerWidth - 0.5) * 6 + "deg",
              );
          }}
          onPointerLeave={() =>
            hero.current?.style.setProperty("--bend", "0deg")
          }
        >
          <Header />
          <div className="billboard">
            <h1
              style={
                t("headline") === "Gelead"
                  ? undefined
                  : {
                      fontSize:
                        Math.min(29, 150 / Math.max(t("headline").length, 1)) +
                        "vw",
                    }
              }
            >
              {t("headline")}
            </h1>
            <div className="bottle">
              {site.images.reach ? (
                <img
                  src={site.images.reach}
                  alt={t("picture")}
                  fetchPriority="high"
                  draggable={false}
                />
              ) : (
                <BrandedBottle
                  name={site[lang].brand}
                  label={site[lang].picture}
                  logo={site.logo}
                />
              )}
            </div>
            <Seal
              label={(
                t("brand") +
                " " +
                t("suffix") +
                " ✳ " +
                t("address") +
                " ✳ "
              ).toUpperCase()}
            />
            <div className="blueTag enter">
              <p>{t("intro")}</p>
              <a href="#services">
                {t("explore")}
                <ArrowDown size={19} />
              </a>
            </div>
            <div className="bluePlaces">
              <span>
                <MapPin size={16} />
                {t("ourBranches")}
              </span>
              {site.branches.slice(0, 2).map((b, i) => (
                <a
                  key={b}
                  href={address(site, i, lang).href}
                  target="_blank"
                  rel="noreferrer"
                >
                  {address(site, i, lang).label}
                  <ArrowUpRight size={20} />
                </a>
              ))}
              {site.branches.length > 2 && (
                <button
                  className="moreBranches"
                  onClick={() => open("branches")}
                >
                  {t("both")} <ArrowUpRight size={16} />
                </button>
              )}
            </div>
          </div>
        </section>
        <section id="services" className="blueServices">
          <h2>
            <Mark />
            {t("ready")}
          </h2>
          <div className="blueRows">
            {site.services.map((i, position) => (
              <button key={i} onClick={() => open(i)}>
                <span className="rowNo">0{position + 1}</span>
                <span>{t(serviceKeys(i)[0])}</span>
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </section>
        <section id="about" className="blueAbout">
          <img src={site.images.smile} alt={t("together")} loading="lazy" />
          <div>
            <h2>
              {t("team")}
              <span>.</span>
            </h2>
            <p>{t("aboutBody")}</p>
            <button onClick={() => open("branches")}>
              {t("visit")}
              <MoveRight />
            </button>
          </div>
        </section>
      </main>
      <End />
    </>
  );
}
