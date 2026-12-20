"use client";
import { api } from "./api";
import { useState, useEffect } from "react";
import { NextIntlClientProvider } from "next-intl";
import { UI, Switcher, Dialog, type Design, type Panel } from "./base";
import { type Locale } from "./copy";
import { Blue } from "./blue";
import { Atlas } from "./atlas";
import { Journal } from "./journal";
import { Orbit } from "./orbit";
import {
  newSite,
  type SiteStore,
  siteStorageKey,
  mainSite,
  siteColors,
  type StudioPreview,
} from "./site-content";

export function Landing({
  design: template,
  slug,
}: {
  design: Design;
  slug?: string;
}) {
  const id = slug ?? mainSite;
  const languageKey = slug ? "pharmacy-language:" + id : "gelead-language";
  const [visible, show] = useState<boolean | null>(null);
  const [error, fail] = useState("");
  const [lang, setLang] = useState<Locale>("en");
  const [site, setSite] = useState(newSite);
  const design = slug ? (site.design as Design) : template;
  const [panel, open] = useState<Panel | null>(null);
  const [embedded, embed] = useState(false);
  useEffect(() => {
    if (
      window.parent !== window &&
      new URLSearchParams(location.search).has("studio")
    ) {
      embed(true);
      let previous = "";
      const receive = (e: MessageEvent<StudioPreview>) => {
        if (
          e.source !== window.parent ||
          e.origin !== location.origin ||
          e.data?.type !== "gelead-preview"
        )
          return;
        const { site, lang, section } = e.data;
        setSite(site);
        show(true);
        setLang(lang);
        if (previous === section) return;
        previous = section;
        const target = section === "services" || section === "about";
        const anchor = target && (design === 1 || design === 3);
        if (
          anchor ||
          section === "hero" ||
          section === "photos" ||
          section === "navigation" ||
          section === "notice" ||
          section === "appearance" ||
          section === "search"
        )
          open(null);
        else if (
          ["faq", "branches", "check", "services", "about"].includes(section)
        )
          open(section as Panel);
        requestAnimationFrame(() =>
          window.scrollTo({
            top: anchor ? document.getElementById(section)?.offsetTop || 0 : 0,
            behavior: "instant",
          }),
        );
      };
      window.addEventListener("message", receive);
      window.parent.postMessage("gelead-ready", location.origin);
      return () => window.removeEventListener("message", receive);
    }
    let previousPublication: string | undefined;
    const load = async () => {
      let store: SiteStore | undefined;
      try {
        store = await api<SiteStore>("public/" + encodeURIComponent(id));
        fail("");
      } catch (e) {
        if ((e as Error).message !== "Record unavailable") {
          fail("Unable to load website");
          return;
        }
        fail("");
      }
      show(!!store && !store.offline);
      if (!store || store.offline) {
        previousPublication = undefined;
        return;
      }
      // Draft autosaves also trigger storage events in other tabs. Leave
      // visitors' open dialogs and selected branch alone during those saves.
      const signature = JSON.stringify(store.published);
      if (previousPublication === signature) return;
      previousPublication = signature;
      setSite(store.published);
      open(null);
      let preference: string | null = null;
      try {
        preference = localStorage.getItem(languageKey);
      } catch {}
      setLang(
        preference === "am" || preference === "en"
          ? preference
          : store.published.language,
      );
    };
    load();
    const update = (event: StorageEvent) => {
      if (event.key === siteStorageKey(id) + ":signal" || event.key === null)
        load();
    };
    window.addEventListener("storage", update);
    window.addEventListener("pageshow", load);
    return () => {
      window.removeEventListener("storage", update);
      window.removeEventListener("pageshow", load);
    };
  }, [id, slug, template, languageKey]);
  useEffect(() => {
    if (!visible) return;
    document.documentElement.lang = lang;
    const text = site[lang];
    const original = document.title;
    document.title =
      text.pageTitle.trim() ||
      text.brand + " " + text.suffix + " — " + text.addis;
    const description = document.querySelector<HTMLMetaElement>(
      'meta[name="description"]',
    );
    const before = description?.content;
    if (description)
      description.content = text.description.trim() || text.aboutBody;
    const icons = slug
      ? Array.from(
          document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]'),
        )
      : [];
    const originals = icons.map((i) => i.href);
    const icon =
      site.logo ||
      "data:image/svg+xml," +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="' +
            siteColors(site).ink +
            '" d="M10 0h12v10h10v12H22v10H10V22H0V10h10Z"/></svg>',
        );
    icons.forEach((i) => {
      i.href = icon;
    });
    return () => {
      document.title = original;
      if (description && before !== undefined) description.content = before;
      icons.forEach((i, n) => {
        i.href = originals[n];
      });
    };
  }, [lang, site, visible, slug]);
  function change(l: Locale) {
    setLang(l);
    if (!embedded)
      try {
        localStorage.setItem(languageKey, l);
      } catch {}
  }
  if (error)
    return (
      <main role="alert">
        {error} <button onClick={() => location.reload()}>Retry</button>
      </main>
    );
  if (visible === null) return <main aria-busy="true" />;
  if (!visible)
    return (
      <main className="noPharmacy">
        <h1>Site unavailable</h1>
        <p>This site is unpublished or unavailable in this browser.</p>
      </main>
    );
  const color = siteColors(site);
  const style =
    site.palette || site.color
      ? ({
          "--ink": design === 4 ? "#f5f8ff" : color.ink,
          "--hot": color.ink,
          "--mint": color.bright,
          "--tint": color.soft,
          "--tone": color.ink,
        } as React.CSSProperties)
      : undefined;
  const Page = [Blue, Atlas, Journal, Orbit][design - 1];
  return (
    <NextIntlClientProvider
      locale={lang}
      messages={site[lang]}
      timeZone="Africa/Addis_Ababa"
    >
      <UI.Provider value={{ design, open, change, site, lang }}>
        <div
          id="home"
          lang={lang}
          style={style}
          className={
            "site d" +
            design +
            (site.palette || site.color ? " customPalette" : "") +
            (slug || embedded ? " pharmacyPublic" : "")
          }
        >
          <a className="skip" href="#main">
            {site[lang].skip}
          </a>
          {site[lang].notice && (
            <aside className="siteNotice">{site[lang].notice}</aside>
          )}
          <Page key={site.branches.join() + ":" + site.services.join()} />
          {!embedded && !slug && <Switcher />}
          {panel !== null && <Dialog panel={panel} close={() => open(null)} />}
        </div>
      </UI.Provider>
    </NextIntlClientProvider>
  );
}
