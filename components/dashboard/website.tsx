import { useState, useEffect, useRef } from "react";
import {
  Check,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  Monitor,
  Smartphone,
  RotateCcw,
  ImagePlus,
  Globe2,
  Eye,
  X,
  History,
  Plus,
  Store,
  EyeOff,
  Trash2,
  Download,
} from "lucide-react";
import { useDash } from "./state";
import {
  findSite,
  saveSite,
  mainSite,
  siteDirectory,
  createSite,
  publicPath,
  newSite,
  themes,
  type Field,
  type SiteStore,
  type Photo,
  type StudioPreview,
} from "../site-content";
import { type Locale } from "../copy";
import { serviceKeys } from "../base";
import { Preview } from "./site-preview";
import { downloadSite } from "./site-file";
import { CopySiteLink, PalettePicker } from "./sites";

const sections = {
  hero: "Hero",
  appearance: "Logo & colors",
  navigation: "Brand & navigation",
  photos: "Images",
  services: "Services",
  about: "About us",
  branches: "Branches & contact",
  faq: "FAQs",
  check: "Visit checklist",
  notice: "Announcement",
  search: "Page title & description",
};
type Section = keyof typeof sections;
const heroFields: [Field, string, number][][] = [
  [
    ["headline", "Headline", 30],
    ["intro", "Introduction", 74],
    ["explore", "Button label", 24],
    ["ourBranches", "Branch heading", 25],
  ],
  [
    ["near", "First line", 16],
    ["here", "Second line", 16],
    ["mapGuide", "Introduction", 96],
    ["legend", "Map caption", 55],
    ["talkBody", "Branch information", 150],
  ],
  [
    ["humans", "First line", 18],
    ["side", "Second line", 22],
    ["issue", "Section title", 28],
    ["addis", "City", 40],
  ],
  [
    ["guide", "Section title", 22],
    ["ready", "Headline", 40],
    ["return", "Back button", 24],
    ["motion", "Rotation hint", 30],
  ],
];
const photos: Photo[][] = [
  ["reach", "smile"],
  ["city"],
  ["paper", "witness", "listen", "still"],
  [],
];
const alt: Partial<Record<Photo, Field>> = {
  reach: "picture",
  smile: "together",
  paper: "frame1",
  witness: "frame2",
  listen: "frame3",
  still: "frame4",
};

export function Website() {
  const { screen, t, go } = useDash();
  const [slug] = useState(() => {
    if (screen.key === "branches") return mainSite;
    if (screen.key?.startsWith("site:")) return screen.key.slice(5);
    try {
      return sessionStorage.getItem("pharmacy-editor") || mainSite;
    } catch {
      return mainSite;
    }
  });
  const [initial] = useState(() => findSite(slug));
  useEffect(() => {
    if (initial)
      try {
        sessionStorage.setItem("pharmacy-editor", slug);
      } catch {}
  }, [slug, initial]);
  if (!initial)
    return (
      <div className="tile emptySites">
        <h2>{t("No matching pharmacies")}</h2>
        <button className="d-btn" onClick={() => go("Pharmacy sites")}>
          {t("Pharmacy sites")}
        </button>
      </div>
    );
  return <Editor slug={slug} initial={initial} />;
}
function Editor({ slug, initial }: { slug: string; initial: SiteStore }) {
  const { p, t, record, screen, go, flushEditor } = useDash();
  const [directory] = useState(() =>
    siteDirectory().map(({ slug, store }) => ({
      slug,
      name: (store.draft || store.published).en.brand,
      suffix: (store.draft || store.published).en.suffix,
    })),
  );

  const [saved, save] = useState(initial);
  const [site, set] = useState(saved.draft || saved.published);
  const [lang, language] = useState<Locale>(p.am ? "am" : "en");
  const design = site.design;
  const [section, choose] = useState<Section>(
    screen.key === "branches" ? "branches" : "hero",
  );
  const [phone, toggle] = useState(false);
  const [expanded, expand] = useState(false);
  const [error, fail] = useState("");
  const [busy, upload] = useState(false);
  const [confirm, ask] = useState<
    "Discard draft" | "Restore defaults" | "Undo publish" | "Unpublish" | null
  >(null);
  const text = site[lang];
  const changed = site !== (saved.draft || saved.published);
  const dirty = changed || !!saved.draft;
  const full = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const defaults =
    slug === mainSite
      ? newSite()
      : createSite(
          saved.published.en.brand,
          saved.published.en.address,
          saved.published.en[("branch" + saved.published.branches[0]) as Field],
          saved.published.design,
          saved.published.palette,
        );
  useEffect(() => {
    area.current?.scrollTo(0, 0);
  }, [section, design]);
  useEffect(() => {
    if (!expanded) return;
    const box = full.current!;
    box.showModal();
    return () => box.close();
  }, [expanded]);
  const writes = useRef(Promise.resolve(true));
  const revision = useRef(initial.revision || 0);
  const lastEnqueued = useRef<SiteStore["published"] | undefined>(undefined);
  function store(value: SiteStore, action?: string) {
    lastEnqueued.current = value.draft || value.published;
    const task = writes.current.then(async () => {
      const next = { ...value, revision: revision.current + 1 };
      try {
        await saveSite(slug, next);
        revision.current = next.revision;
        save(next);
        if (action)
          await record({}, action, slug + " · " + themes[design - 1], 0);
        if (action) fail("");
        return true;
      } catch (e) {
        lastEnqueued.current = undefined;
        fail(
          (e as Error).message.includes("Data changed")
            ? t("A newer version exists. Reopen the editor.")
            : (e as Error).message,
        );
        return false;
      }
    });
    writes.current = task;
    return task;
  }
  // The next screen must see the same revision that was just saved.
  useEffect(() => {
    const persist = () =>
      changed && lastEnqueued.current !== site
        ? store({ ...saved, draft: site })
        : writes.current;
    flushEditor.current = persist;
    const timer = changed ? setTimeout(persist, 450) : undefined;
    const hide = () => {
      void persist();
    };
    window.addEventListener("pagehide", hide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", hide);
      flushEditor.current = null;
    };
  }, [site, saved, changed, flushEditor]);
  function addFAQ() {
    const id = Math.max(4, ...site.faq) + 1;
    const pair = { ["q" + id]: "", ["a" + id]: "" };
    set({
      ...site,
      faq: [...site.faq, id],
      en: { ...site.en, ...pair },
      am: { ...site.am, ...pair },
    });
    requestAnimationFrame(() => {
      const input = area.current?.querySelector<HTMLTextAreaElement>(
        ".cmsSet:last-of-type textarea",
      );
      input?.focus();
    });
  }
  function addBranch() {
    const id = Array.from("ABCDEFGHIJKL").find(
      (id) => !site.branches.includes(id),
    );
    if (!id) return;
    const blank = {
      ["branch" + id]: "",
      ["street" + id]: "",
      ["hours" + id]: "",
      ["phone" + id]: "",
    };
    set({
      ...site,
      branches: [...site.branches, id],
      en: { ...site.en, ...blank },
      am: { ...site.am, ...blank },
    });
    requestAnimationFrame(() =>
      area.current
        ?.querySelector<HTMLInputElement>(".cmsSet:last-of-type input")
        ?.focus(),
    );
  }
  function addService() {
    const id = Math.max(3, ...site.services) + 1;
    const [name, body] = serviceKeys(id);
    const blank = { [name]: "", [body]: "" };
    set({
      ...site,
      services: [...site.services, id],
      en: { ...site.en, ...blank },
      am: { ...site.am, ...blank },
    });
    requestAnimationFrame(() =>
      area.current
        ?.querySelector<HTMLInputElement>(".cmsSet:last-of-type input")
        ?.focus(),
    );
  }
  function publish() {
    for (const l of ["en", "am"] as const) {
      for (const [i, id] of site.branches.entries()) {
        if (!site[l][("branch" + id) as Field]?.trim()) {
          language(l);
          choose("branches");
          fail(t("Branch name") + " · " + (i + 1) + " · " + l.toUpperCase());
          return;
        }
      }
      for (const [i, id] of site.services.entries()) {
        if (serviceKeys(id).some((k) => !site[l][k]?.trim())) {
          language(l);
          choose("services");
          fail(
            t("Complete the service title and description.") +
              " · " +
              (i + 1) +
              " · " +
              l.toUpperCase(),
          );
          return;
        }
      }
    }
    for (const id of site.faq) {
      const hasEntry = (l: Locale) => [
        site[l][("q" + id) as Field]?.trim(),
        site[l][("a" + id) as Field]?.trim(),
      ];
      const entries = [hasEntry("en"), hasEntry("am")];
      if (
        !entries.some((v) => v.every(Boolean)) ||
        entries.some((v) => v.some(Boolean) && !v.every(Boolean))
      ) {
        choose("faq");
        fail(
          t("Complete the question and answer") +
            " · " +
            (site.faq.indexOf(id) + 1),
        );
        return;
      }
    }
    for (const l of ["en", "am"] as const) {
      for (const [k, v] of Object.entries(site[l])) {
        if (/^[qa]\d+$/.test(k) && !site.faq.includes(Number(k.slice(1))))
          continue;
        const contact = /^(branch|street|phone|hours)([A-L])$/.exec(k);
        if (contact && !site.branches.includes(contact[2])) continue;
        if (
          !contact &&
          !v.trim() &&
          defaults[l][k as Field]?.trim() &&
          ![0, 1, 2, 3].some((id) => serviceKeys(id).includes(k as Field))
        ) {
          fail(
            t("Complete the empty field") + " · " + l.toUpperCase() + " · " + k,
          );
          return;
        }
        if (
          k.startsWith("phone") &&
          v &&
          (!/^\+?[\d ()-]{6,24}$/.test(v) || v.replace(/\D/g, "").length < 6)
        ) {
          choose("branches");
          language(l);
          fail(t("Check the branch phone number") + " · " + l.toUpperCase());
          return;
        }
      }
    }
    store(
      {
        published: site,
        previous: saved.offline && !saved.changed ? undefined : saved.published,
        changed: new Date().toISOString(),
      },
      "Website published",
    );
  }
  async function revert() {
    if (confirm === "Unpublish") {
      store(
        { ...saved, offline: true, draft: changed ? site : saved.draft },
        "Website unpublished",
      );
    }
    if (confirm === "Discard draft") {
      if (await store({ ...saved, draft: undefined }, "Draft discarded"))
        set(saved.published);
    }
    if (confirm === "Restore defaults") {
      set(defaults);
      fail("");
    }
    if (confirm === "Undo publish" && saved.previous) {
      if (
        await store(
          {
            published: saved.previous,
            previous: saved.published,
            changed: new Date().toISOString(),
          },
          "Publication reversed",
        )
      )
        set(saved.previous);
    }
    ask(null);
  }
  function field(key: Field, label: string, max = 36, shared = false) {
    const attrs = {
      lang,
      value: text[key] ?? "",
      maxLength: max,
      placeholder: defaults[lang][key] || t("Optional"),
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => {
        const value = e.target.value;
        set((s) => {
          const other = lang === "en" ? "am" : "en";
          const source =
            s.sharedSource[key] ?? (s.en[key] || s.am[key] ? "en" : lang);
          const mirror =
            shared && source === lang && s[other][key] === s[lang][key];
          const update = (l: Locale) => ({
            ...s[l],
            [key]: value,
            ...(key === "brand" && s[l].headline === s[l].brand
              ? { headline: value }
              : {}),
          });
          return {
            ...s,
            [lang]: update(lang),
            ...(mirror
              ? {
                  [other]: update(other),
                  sharedSource: { ...s.sharedSource, [key]: source },
                }
              : {}),
          };
        });
        fail("");
      },
    };
    return (
      <label key={key}>
        <span>{t(label)}</span>
        {max > 60 ? (
          <textarea rows={max > 160 ? 4 : 2} {...attrs} />
        ) : (
          <input {...attrs} />
        )}
      </label>
    );
  }
  function order(key: "services" | "faq", idx: number, delta: number) {
    const arr = [...site[key]];
    const [item] = arr.splice(idx, 1);
    arr.splice(idx + delta, 0, item);
    set({ ...site, [key]: arr });
  }
  async function image(slot: Photo | "logo", file?: File) {
    if (!file) return;
    upload(true);
    try {
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 6000000
      )
        throw Error();
      const photo = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(
        1,
        (slot === "logo" ? 384 : 1440) / Math.max(photo.width, photo.height),
      );
      canvas.width = Math.max(1, Math.round(photo.width * scale));
      canvas.height = Math.max(1, Math.round(photo.height * scale));
      canvas
        .getContext("2d")!
        .drawImage(photo, 0, 0, canvas.width, canvas.height);
      photo.close();
      const src = canvas.toDataURL("image/webp", 0.8);
      if (
        JSON.stringify({ ...site.images, logo: site.logo, [slot]: src })
          .length > 1050000
      ) {
        fail(t("Images are too large. Choose a smaller file."));
        return;
      }
      set((s) =>
        slot === "logo"
          ? { ...s, logo: src }
          : { ...s, images: { ...s.images, [slot]: src } },
      );
      fail("");
    } catch {
      fail(t("Choose a PNG, JPG or WebP under 6 MB."));
    } finally {
      upload(false);
    }
  }
  function removeBranch(id: string) {
    const clear = (locale: Locale) => {
      const text = { ...site[locale] };
      for (const k of ["branch", "phone", "street", "hours"])
        delete text[(k + id) as Field];
      return text;
    };
    const sharedSource = { ...site.sharedSource };
    for (const k of ["branch", "phone", "street", "hours"])
      delete sharedSource[k + id];
    set({
      ...site,
      sharedSource,
      en: clear("en"),
      am: clear("am"),
      branches: site.branches.filter((n) => n !== id),
    });
    fail("");
  }
  const data: StudioPreview = { type: "gelead-preview", site, lang, section };
  const controls = (
    <div className="cmsDevices">
      {[Monitor, Smartphone].map((Icon, index) => (
        <button
          key={index}
          aria-pressed={phone === !!index}
          aria-label={t(index ? "Mobile preview" : "Desktop preview")}
          onClick={() => toggle(!!index)}
        >
          <Icon size={17} />
        </button>
      ))}
    </div>
  );
  return (
    <div className="cms">
      <div className="cmsToolbar">
        <div className="siteCurrent">
          <button
            className="d-round"
            title={t("Pharmacy sites")}
            aria-label={t("Pharmacy sites")}
            onClick={() => go("Pharmacy sites")}
          >
            <Store size={18} />
          </button>
          <select
            aria-label={t("Current pharmacy")}
            value={slug}
            disabled={busy}
            onChange={(e) => go("Landing page", "site:" + e.target.value)}
          >
            {directory.map((s) => (
              <option value={s.slug} key={s.slug}>
                {s.slug === slug
                  ? text.brand + " " + text.suffix
                  : s.name + " " + s.suffix}
                {directory.some(
                  (other) => other.name === s.name && other.slug !== s.slug,
                )
                  ? " · " + s.slug
                  : ""}
              </option>
            ))}
          </select>
        </div>
        <span className={"cmsState" + (dirty || saved.offline ? " draft" : "")}>
          <i />
          {t(
            changed
              ? "Editing"
              : saved.draft
                ? "Draft saved"
                : saved.offline
                  ? "Unpublished"
                  : "Published",
          )}
        </span>
        <span className="dim">{t("Database")}</span>
        <div className="cmsButtons">
          <button className="d-btn" onClick={() => expand(true)}>
            <Eye size={16} />
            {t("Preview")}
          </button>
          <button
            className="d-btn"
            disabled={busy || !dirty}
            onClick={() => store({ ...saved, draft: site }, "Draft saved")}
          >
            {t("Save draft")}
          </button>
          <button
            className="d-btn primary"
            disabled={busy || (!dirty && !saved.offline)}
            onClick={publish}
          >
            <Check size={16} />
            {t("Publish")}
          </button>
        </div>
      </div>
      {error && (
        <p className="formError" role="alert">
          {error}
        </p>
      )}
      <div className="cmsBody">
        <section className="tile cmsForm">
          <div className="cmsLine">
            <h2>{t("Content")}</h2>
            <div className="cmsDevices">
              {(["en", "am"] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => language(l)}
                  aria-pressed={lang === l}
                >
                  {l === "en" ? "EN" : "አማ"}
                </button>
              ))}
            </div>
          </div>
          <select
            value={section}
            aria-label={t("Section")}
            onChange={(e) => choose(e.target.value as Section)}
          >
            {Object.entries(sections).map(([k, v]) => (
              <option key={k} value={k}>
                {t(v)}
              </option>
            ))}
          </select>
          <div className="d-form cmsFields" ref={area}>
            {section === "hero" &&
              heroFields[design - 1].map(([k, v, n]) => field(k, v, n))}
            {section === "appearance" && (
              <>
                <PalettePicker
                  value={site.color ? -1 : site.palette}
                  choose={(n) => set({ ...site, palette: n, color: "" })}
                />
                <label className="customColor">
                  {t("Custom color")}
                  <input
                    aria-label={t("Custom color")}
                    type="color"
                    value={site.color || "#1031ba"}
                    onChange={(e) => set({ ...site, color: e.target.value })}
                  />
                  <span>{site.color || t("Optional")}</span>
                </label>
                <div className="cmsSet">
                  <span>{t("Logo")}</span>
                  <div className="choiceRow">
                    {site.logo && (
                      <img
                        src={site.logo}
                        alt={t("Logo")}
                        className="cmsLogo"
                      />
                    )}
                    <label className="d-btn">
                      <ImagePlus size={16} />
                      {t("Upload logo")}
                      <input
                        type="file"
                        hidden
                        accept="image/png,image/jpeg,image/webp"
                        disabled={busy}
                        onChange={(e) => {
                          image("logo", e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {site.logo && (
                      <button
                        className="textLink"
                        onClick={() => set({ ...site, logo: "" })}
                      >
                        {t("Remove")}
                      </button>
                    )}
                  </div>
                </div>
                <label>
                  {t("Default language")}
                  <select
                    aria-label={t("Default language")}
                    value={site.language}
                    onChange={(e) =>
                      set({ ...site, language: e.target.value as Locale })
                    }
                  >
                    <option value="en">English</option>
                    <option value="am">አማርኛ</option>
                  </select>
                </label>
                <button
                  className="textLink"
                  onClick={() => choose("navigation")}
                >
                  {t("Brand & navigation")} →
                </button>
              </>
            )}
            {section === "search" && (
              <>
                {field("pageTitle", "Page title", 60)}
                {field("description", "Page description", 160)}
                <div className="metaPreview">
                  <small>{publicPath(slug)}</small>
                  <h3>
                    {text.pageTitle.trim() ||
                      text.brand + " " + text.suffix + " — " + text.addis}
                  </h3>
                  <p>{text.description.trim() || text.aboutBody}</p>
                </div>
              </>
            )}
            {section === "navigation" && (
              <>
                {field("brand", "Pharmacy name", 24, slug !== mainSite)}
                {field("suffix", "Name suffix", 16)}
                {field("services", "Services", 20)}
                {field("about", "About us", 20)}
                {field("faq", "FAQs", 18)}
                {field("find", "Find a branch", 22)}
                {field("visitUs", "Visit button", 22)}
                {field("addis", "City", 40)}
                {field("address", "City name", 24)}
              </>
            )}
            {section === "notice" && (
              <>
                {field("notice", "Announcement", 120)}
                <small>{t("Leave blank to hide the announcement.")}</small>
              </>
            )}
            {section === "branches" && (
              <>
                {site.branches.length < 12 && (
                  <button className="d-btn" onClick={addBranch}>
                    <Plus size={16} />
                    {t("Add branch")}
                  </button>
                )}
                {field("branchIntro", "Introduction", 210)}
                {site.branches.map((n, i) => (
                  <div className="cmsSet" key={n}>
                    <div className="cmsLine">
                      <h3>
                        {t("Branch")} {i + 1}
                      </h3>
                      {site.branches.length > 1 && (
                        <button
                          className="textLink"
                          aria-label={t("Remove branch") + " " + (i + 1)}
                          onClick={() => removeBranch(n)}
                        >
                          <Trash2 size={16} />
                          {t("Remove")}
                        </button>
                      )}
                    </div>
                    {field(("branch" + n) as Field, "Branch name", 25, true)}
                    {field(("street" + n) as Field, "Address", 90, true)}
                    {field(("phone" + n) as Field, "Phone", 24, true)}
                    {field(("hours" + n) as Field, "Opening hours", 55, true)}
                  </div>
                ))}
              </>
            )}
            {section === "about" && (
              <>
                {field("team", "Heading", 36)}
                {field("aboutBody", "About us", 520)}
                {field("visit", "Button label", 22)}
              </>
            )}
            {section === "check" && (
              <>
                {field("check", "Checklist button", 23)}
                {field("checklist", "Heading", 35)}
                {[1, 2, 3].map((n) =>
                  field(("check" + n) as Field, "Item " + n, 95),
                )}
              </>
            )}
            {section === "photos" && (
              <>
                {!photos[design - 1].length && (
                  <p>{t("Capsule uses an interactive 3D model.")}</p>
                )}
                {photos[design - 1].map((slot, i) => (
                  <div className="cmsSet" key={slot}>
                    {site.images[slot] ? (
                      <img
                        className="cmsPhoto"
                        src={site.images[slot]}
                        alt={t("Image") + " " + (i + 1)}
                      />
                    ) : (
                      <small>
                        {t("The bottle uses your pharmacy name and logo.")}
                      </small>
                    )}
                    <div className="choiceRow">
                      <label className="d-btn">
                        <ImagePlus size={16} />
                        {t("Replace image")}
                        <input
                          hidden
                          type="file"
                          disabled={busy}
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => {
                            image(slot, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <button
                        className="textLink"
                        onClick={() =>
                          set({
                            ...site,
                            images: {
                              ...site.images,
                              [slot]: defaults.images[slot],
                            },
                          })
                        }
                      >
                        {t("Reset")}
                      </button>
                    </div>
                    {slot === "reach" && site.images.reach && (
                      <button
                        className="textLink"
                        onClick={() =>
                          set({
                            ...site,
                            images: { ...site.images, reach: "" },
                          })
                        }
                      >
                        {t("Use branded bottle")}
                      </button>
                    )}
                    {alt[slot] &&
                      field(
                        alt[slot]!,
                        design === 3 ? "Caption" : "Image description",
                        120,
                      )}
                  </div>
                ))}
              </>
            )}
            {(section === "services" || section === "faq") && (
              <>
                {section === "services" && site.services.length < 8 && (
                  <button className="d-btn" onClick={addService}>
                    <Plus size={16} />
                    {t("Add service")}
                  </button>
                )}
                {section === "faq"
                  ? field("ask", "Heading", 36)
                  : field("ready", "Heading", 40)}
                {site[section].map((id, i) => {
                  const faq = section === "faq",
                    title = faq ? (("q" + id) as Field) : serviceKeys(id)[0],
                    body = faq ? (("a" + id) as Field) : serviceKeys(id)[1];
                  return (
                    <div key={id} className="cmsSet">
                      <div className="cmsLine">
                        <h3>
                          {t(faq ? "Question" : "Service")} {i + 1}
                        </h3>
                        <div className="choiceRow">
                          <button
                            aria-label={t("Move up")}
                            disabled={!i}
                            onClick={() => order(section, i, -1)}
                          >
                            <ChevronUp size={18} />
                          </button>
                          <button
                            aria-label={t("Move down")}
                            disabled={i === site[section].length - 1}
                            onClick={() => order(section, i, 1)}
                          >
                            <ChevronDown size={18} />
                          </button>
                        </div>
                      </div>
                      {faq && site.faq.length > 1 && (
                        <button
                          className="textLink"
                          onClick={() =>
                            set({
                              ...site,
                              faq: site.faq.filter((n) => n !== id),
                            })
                          }
                        >
                          {t("Remove question")}
                        </button>
                      )}
                      {!faq && site.services.length > 1 && (
                        <button
                          className="textLink"
                          onClick={() =>
                            set({
                              ...site,
                              services: site.services.filter((n) => n !== id),
                            })
                          }
                        >
                          {t("Remove service")}
                        </button>
                      )}
                      {field(
                        title,
                        faq ? "Question" : "Title",
                        faq ? 115 : 35,
                        !faq && id >= 4,
                      )}
                      {field(
                        body,
                        faq ? "Answer" : "Description",
                        460,
                        !faq && id >= 4,
                      )}
                    </div>
                  );
                })}

                {section === "faq" && site.faq.length < 12 && (
                  <button className="d-btn" onClick={addFAQ}>
                    {t("Add question")}
                  </button>
                )}
              </>
            )}
          </div>
        </section>
        <div className="cmsRight">
          <section className="tile cmsLive">
            <div className="cmsLine">
              <div className="choiceRow">
                <Globe2 size={18} />
                <select
                  aria-label={t("Landing design")}
                  value={design}
                  onChange={(e) =>
                    set({ ...site, design: Number(e.target.value) })
                  }
                >
                  {themes.map((v, i) => (
                    <option value={i + 1} key={v}>
                      {"0" + (i + 1) + " · " + v}
                    </option>
                  ))}
                </select>
              </div>
              {controls}
            </div>
            <div className="cmsStage">
              <Preview data={data} design={design} phone={phone} />
            </div>
            <div className="cmsLine">
              <small className="sitePath">{publicPath(slug)}</small>
              {saved.offline ? (
                <small>{t("Unpublished")}</small>
              ) : (
                <div className="choiceRow">
                  <CopySiteLink slug={slug} />
                  <a
                    className="textLink"
                    href={publicPath(slug)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t("View published site")} <ExternalLink size={14} />
                  </a>
                </div>
              )}
            </div>
          </section>
          <div className="cmsHistory">
            <button disabled={busy} onClick={() => downloadSite(slug, site)}>
              <Download size={15} />
              {t("Export site")}
            </button>
            {dirty && (
              <button onClick={() => ask("Discard draft")}>
                <X size={15} />
                {t("Discard draft")}
              </button>
            )}
            {!saved.offline && (
              <button onClick={() => ask("Unpublish")}>
                <EyeOff size={15} />
                {t("Unpublish")}
              </button>
            )}
            {saved.previous && !saved.offline && (
              <button onClick={() => ask("Undo publish")}>
                <History size={15} />
                {t("Undo publish")}
              </button>
            )}
            <button onClick={() => ask("Restore defaults")}>
              <RotateCcw size={15} />
              {t("Restore defaults")}
            </button>
          </div>
          {confirm && (
            <div className="tile choiceRow">
              <strong>{t(confirm)}?</strong>
              <button className="d-btn" onClick={() => ask(null)}>
                {t("Cancel")}
              </button>
              <button className="d-btn primary" onClick={revert}>
                {t("Confirm")}
              </button>
            </div>
          )}
        </div>
      </div>
      {expanded && (
        <dialog
          ref={full}
          className="cmsExpanded"
          onCancel={() => expand(false)}
        >
          <div className="cmsLine">
            <strong>
              {t("Preview")} · {themes[design - 1]}
            </strong>
            {controls}
            <button
              aria-label={t("Close")}
              className="d-round"
              onClick={() => expand(false)}
            >
              <X size={17} />
            </button>
          </div>
          <Preview data={data} design={design} phone={phone} />
        </dialog>
      )}
    </div>
  );
}
