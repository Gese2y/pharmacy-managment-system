import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowUpRight,
  ArrowUp,
  ChevronDown,
  Check,
  MapPin,
  Globe2,
  Menu,
  X,
  Plus,
  ArrowRight,
  ArrowLeft,
  ListChecks,
  LayoutDashboard,
} from "lucide-react";
import { type Locale } from "./copy";
import { address, newSite, type Field, type Site } from "./site-content";
import Link from "next/link";
import { useRouter } from "next/navigation";
export type Design = 1 | 2 | 3 | 4;
export type Panel =
  "about" | "services" | "branches" | "faq" | "check" | number;
export const UI = createContext<{
  open: (p: Panel) => void;
  design: Design;
  site: Site;
  lang: Locale;
  change: (l: Locale) => void;
}>({
  design: 1,
  site: newSite(),
  lang: "en",
  open: () => {},
  change: () => {},
});
const list: [Field, Field][] = [
  ["prescription", "rxBody"],
  ["refill", "refillBody"],
  ["advice", "adviceBody"],
  ["everyday", "everydayBody"],
];
export function serviceKeys(id: number): [Field, Field] {
  return (
    list[id] ?? [("serviceTitle" + id) as Field, ("serviceText" + id) as Field]
  );
}

export function Clock() {
  const [time, setTime] = useState("");
  useEffect(() => {
    const date = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Addis_Ababa",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const tick = () => setTime(date.format(new Date()));
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);
  return <time>{time} EAT</time>;
}
export function Mark() {
  const { design } = useContext(UI);
  if (design === 4)
    return (
      <svg
        aria-hidden
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      >
        {[0, 45, 90, 135].map((a) => (
          <ellipse
            key={a}
            cx="24"
            cy="24"
            rx="10"
            ry="22"
            transform={"rotate(" + a + " 24 24)"}
          />
        ))}
      </svg>
    );
  if (design === 2)
    return (
      <svg aria-hidden viewBox="0 0 40 44" fill="currentColor">
        <path
          fillRule="evenodd"
          d="M0 20a20 20 0 0 1 40 0c0 11-13 20-20 24C13 40 0 31 0 20Zm16-12v8H8v8h8v8h8v-8h8v-8h-8V8z"
        />
      </svg>
    );
  return (
    <svg aria-hidden viewBox="0 0 48 48" fill="currentColor">
      {[0, 90, 180, 270].map((a) => (
        <path
          key={a}
          transform={"rotate(" + a + " 24 24)"}
          d="M15 1H33V10C33 18 28 22 24 22C20 22 15 18 15 10Z"
        />
      ))}
      <circle cx="24" cy="24" r="5" />
    </svg>
  );
}
export function Brand({ staticMark = false }: { staticMark?: boolean }) {
  const { design, site } = useContext(UI);
  const t = useTranslations().raw;
  const signature = (
    <>
      {site.logo && <img className="siteLogo" src={site.logo} alt="" />}
      {design === 3 ? (
        <span>
          {t("brand")} <i>{t("suffix")}</i>
        </span>
      ) : (
        <>
          {!site.logo && <Mark />}
          <span>
            {t("brand")}
            <small>{t("suffix")}</small>
          </span>
        </>
      )}
    </>
  );
  return staticMark ? (
    <div className="brand">{signature}</div>
  ) : (
    <a
      className="brand"
      href="#home"
      aria-label={t("brand") + " " + t("suffix")}
    >
      {signature}
    </a>
  );
}
const entries = ["services", "about", "faq"] as const;
export function Header() {
  const { design, change, open } = useContext(UI),
    t = useTranslations().raw,
    lang = useLocale();
  const [pop, setPop] = useState<"lang" | "menu" | null>(null),
    ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!pop) return;
    const click = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setPop(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPop(null);
    };
    document.addEventListener("pointerdown", click);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", click);
      document.removeEventListener("keydown", key);
    };
  }, [pop]);
  const visit = () => {
    setPop(null);
    open(design === 2 ? "check" : "branches");
  };
  const visitText = t(
    design === 2 ? "check" : design === 3 ? "visitUs" : "find",
  );
  return (
    <header className="mast" ref={ref}>
      <div onClick={() => setPop(null)}>
        <Brand />
      </div>
      <nav
        className={"links" + (pop === "menu" ? " visible" : "")}
        aria-label={t("mainNav")}
      >
        {entries.map((key) =>
          (design === 1 || design === 3) && key !== "faq" ? (
            <a key={key} href={"#" + key} onClick={() => setPop(null)}>
              {t(key)}
            </a>
          ) : (
            <button
              key={key}
              onClick={() => {
                setPop(null);
                open(key);
              }}
            >
              {t(key)}
            </button>
          ),
        )}
        <button className="mobVisit" onClick={visit}>
          {visitText}
          <ArrowUpRight size={16} />
        </button>
      </nav>
      <div className="endNav">
        <div className="language">
          <button
            aria-label={t("language")}
            aria-expanded={pop === "lang"}
            onClick={() => setPop(pop === "lang" ? null : "lang")}
          >
            <Globe2 size={17} />
            {lang === "en" ? "EN" : "አማ"}
            <ChevronDown size={13} />
          </button>
          {pop === "lang" && (
            <div className="locales">
              {(["en", "am"] as const).map((l) => (
                <button
                  key={l}
                  lang={l}
                  onClick={() => {
                    change(l);
                    setPop(null);
                  }}
                >
                  {l === "en" ? "English" : "አማርኛ"}
                  {lang === l && <Check size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <button onClick={visit} className="mainVisit">
          {design === 2 ? <ListChecks size={19} /> : null}
          {visitText}
          {design !== 2 && <ArrowUpRight size={17} />}
        </button>
        <button
          onClick={() => setPop(pop === "menu" ? null : "menu")}
          className="menuButton"
          aria-label={t("menu")}
          aria-expanded={pop === "menu"}
        >
          {pop === "menu" ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
export function Switcher() {
  const router = useRouter();
  const locale = useLocale();
  const dashboard = locale === "am" ? "የሰራተኞች ዳሽቦርድ" : "Staff dashboard";
  const { design } = useContext(UI),
    t = useTranslations().raw;
  const [small, setSmall] = useState(false);
  return (
    <nav
      className={"concepts" + (small ? " compact" : "")}
      aria-label={t("chooseDesign")}
    >
      <button
        aria-label={t(small ? "show" : "hide")}
        onClick={() => setSmall(!small)}
      >
        {small ? (
          <>
            <span>{t("designs")}</span>0{design}
            <Plus size={13} />
          </>
        ) : (
          <>
            <span>{t("designs")}</span>
            <ChevronDown size={13} />
          </>
        )}
      </button>
      {!small &&
        ["/", "/2", "/3", "/4"].map((path, i) => (
          <Link
            key={path}
            href={path}
            onNavigate={() => window.scrollTo({ top: 0, behavior: "instant" })}
            aria-label={t("designs") + " " + (i + 1)}
            aria-current={design === i + 1 ? "page" : undefined}
          >
            0{i + 1}
          </Link>
        ))}
      {!small && design === 1 && (
        <button
          className="showDashboard"
          aria-label={dashboard}
          title={dashboard}
          onClick={() => router.push("/dashboard")}
        >
          <LayoutDashboard size={16} />
        </button>
      )}
    </nav>
  );
}
export function BranchLinks() {
  const { site, lang } = useContext(UI);
  const t = useTranslations().raw;
  return (
    <div className="addresses">
      {site.branches.map((key, i) => {
        const { label, href, street, hours, phone } = address(site, i, lang);
        return (
          <div key={key}>
            <a href={href} target="_blank" rel="noreferrer">
              <MapPin size={20} />
              <span>
                {label}
                {street && <small>{street}</small>}
                {hours && <small>{hours}</small>}
                <small>{t("viewMap")}</small>
              </span>
              <ArrowUpRight size={21} />
            </a>
            {phone && (
              <a
                className="contactNumber"
                href={"tel:" + phone.replace(/[^+0-9]/g, "")}
              >
                {phone}
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}
export function Questions() {
  const t = useTranslations().raw;
  const { site, lang } = useContext(UI);
  const published = site.faq.filter((i) => {
    const fields: Record<string, string> = site[lang];
    return fields["q" + i]?.trim() && fields["a" + i]?.trim();
  });
  return (
    <div className="questions">
      {published.map((i) => (
        <details name="faq" key={i}>
          <summary>
            {t("q" + i)}
            <Plus size={19} />
          </summary>
          <p>{t("a" + i)}</p>
        </details>
      ))}
    </div>
  );
}
export function ServiceList() {
  const t = useTranslations().raw,
    { open } = useContext(UI);
  return (
    <div className="serviceList">
      {useContext(UI).site.services.map((i) => {
        const item = serviceKeys(i)[0];
        return (
          <button key={item} onClick={() => open(i)}>
            <span>{t(item)}</span>
            <ArrowRight size={20} />
          </button>
        );
      })}
    </div>
  );
}
export function Checklist() {
  const t = useTranslations().raw;
  return (
    <div className="checklist">
      {[1, 2, 3].map((i) => (
        <label key={i}>
          <input type="checkbox" />
          <span>{t("check" + i)}</span>
        </label>
      ))}
    </div>
  );
}
export function Dialog({ panel, close }: { panel: Panel; close: () => void }) {
  const t = useTranslations().raw,
    ref = useRef<HTMLDialogElement>(null),
    { open } = useContext(UI);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
    ref.current?.querySelector("h2")?.focus();
  }, [panel]);
  const title =
    typeof panel === "number"
      ? serviceKeys(panel)[0]
      : (
          {
            about: "team",
            faq: "ask",
            branches: "find",
            services: "explore",
            check: "checklist",
          } as const
        )[panel];
  return (
    <dialog
      aria-labelledby="panelTitle"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="panelBody">
        <div className="panelTop">
          <Brand staticMark />
          <button onClick={close} aria-label={t("close")}>
            <X size={21} />
          </button>
        </div>
        <div key={panel} className="enter">
          <h2 id="panelTitle" tabIndex={-1}>
            {t(title)}
          </h2>
          {typeof panel === "number" && <p>{t(serviceKeys(panel)[1])}</p>}
          {panel === "branches" && (
            <>
              <p>{t("branchIntro")}</p>
              <BranchLinks />
            </>
          )}
          {panel === "about" && <p>{t("aboutBody")}</p>}
          {panel === "services" && <ServiceList />}
          {panel === "faq" && <Questions />}
          {panel === "check" && <Checklist />}
          {panel !== "branches" && (
            <button className="panelAction" onClick={() => open("branches")}>
              {t("find")}
              <ArrowRight size={18} />
            </button>
          )}
          {typeof panel === "number" && (
            <button className="return" onClick={() => open("services")}>
              <ArrowLeft size={16} />
              {t("return")}
            </button>
          )}
        </div>
      </section>
    </dialog>
  );
}
export function End() {
  const t = useTranslations().raw,
    { open } = useContext(UI);
  return (
    <footer>
      <Brand />
      <button onClick={() => open("faq")}>{t("faq")}</button>
      <button onClick={() => open("branches")}>{t("branches")}</button>
      <a href="#home" aria-label={t("back")}>
        <ArrowUp />
      </a>
    </footer>
  );
}
