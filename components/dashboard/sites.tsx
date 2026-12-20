import { useEffect, useRef, useState } from "react";
import {
  Check,
  Plus,
  Search,
  Pencil,
  MapPin,
  ExternalLink,
  Copy,
  X,
  Store,
  Upload,
  Palette,
} from "lucide-react";
import { useDash } from "./state";
import {
  createSite,
  findSite,
  saveSite,
  refreshSites,
  siteDirectory,
  slugPattern,
  themes,
  publicPath,
  palette,
  type Site,
  type SiteStore,
} from "../site-content";
import { parseSiteFile } from "./site-file";
import { Preview } from "./site-preview";

export function PalettePicker({
  value,
  choose,
}: {
  value: number;
  choose: (n: number) => void;
}) {
  const { t } = useDash();
  return (
    <fieldset className="brandPicker">
      <legend>
        {t("Brand color")}{" "}
        <small>· {t(palette[value]?.name ?? "Custom color")}</small>
      </legend>
      <div>
        {palette.map((color, i) => (
          <button
            type="button"
            key={color.name}
            aria-label={t(color.name)}
            title={t(color.name)}
            aria-pressed={i === value}
            style={{
              background: i
                ? color.ink
                : "conic-gradient(#1031ba 25%,#f2491c 25% 50%,#491625 50% 75%,#086556 75%)",
            }}
            onClick={() => choose(i)}
          >
            {value === i && <Check size={17} />}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function CopySiteLink({ slug }: { slug: string }) {
  const { t, toast } = useDash();
  const [show, showUrl] = useState(false);
  const label = t("Copy local link");
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + publicPath(slug));
      toast(t("Local link copied"));
    } catch {
      showUrl(true);
    }
  }
  return (
    <>
      <button
        className="d-round"
        type="button"
        onClick={copy}
        title={label}
        aria-label={label}
      >
        <Copy size={16} />
      </button>
      {show && (
        <input
          readOnly
          aria-label={t("Site address")}
          onFocus={(e) => e.target.select()}
          value={location.origin + publicPath(slug)}
        />
      )}
    </>
  );
}

function CreatePharmacy({
  close,
  source,
}: {
  close: () => void;
  source?: { slug: string; site: Site };
}) {
  const { go, t, record } = useDash();
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, rename] = useState("");
  const [slug, url] = useState(source?.slug || "");
  const [manual, edited] = useState(false);
  const [theme, design] = useState(1);
  const [color, choose] = useState(1);
  const [error, fail] = useState("");
  const brand = name
    .trim()
    .replace(/\s+(pharmacy|ፋርማሲ)$/i, "")
    .trim();
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const branch = String(form.get("branch")).trim(),
      city = String(form.get("city")).trim();
    if (!source && (!branch || !city || !brand))
      return fail(t("Enter a pharmacy name, city and branch."));
    if (brand.length > 24)
      return fail(t("Use a shorter pharmacy name (24 characters)."));
    if (!slugPattern.test(slug) || slug.length > 48)
      return fail(t("Use lowercase letters, numbers and single hyphens."));
    if (findSite(slug))
      return fail(
        t(
          source
            ? "Use a different site address to keep the existing site."
            : "This address is already in use.",
        ),
      );
    const published =
      source?.site ?? createSite(brand, city, branch, theme, color);
    const store: SiteStore = { published, offline: true, revision: 1 };
    try {
      await saveSite(slug, store);
    } catch (e) {
      return fail((e as Error).message);
    }
    record({}, "Pharmacy site created", slug, 0);
    go("Landing page", "site:" + slug);
  }
  return (
    <dialog
      className="d-modal siteCreate"
      ref={dialog}
      aria-labelledby="newSiteTitle"
      onCancel={close}
    >
      <div className="d-body">
        <div className="tileTitle">
          <h2 id="newSiteTitle">
            {t(source ? "Import site" : "New pharmacy")}
          </h2>
          <button className="d-round" aria-label={t("Close")} onClick={close}>
            <X size={18} />
          </button>
        </div>
        <form className="d-form" onSubmit={submit} onChange={() => fail("")}>
          {source ? (
            <>
              <div className="siteSample" inert>
                <Preview
                  data={{
                    type: "gelead-preview",
                    lang: source.site.language,
                    section: "hero",
                    site: source.site,
                  }}
                  design={source.site.design}
                  phone={false}
                />
              </div>
              <strong>
                {source.site.en.brand} {source.site.en.suffix} ·{" "}
                {themes[source.site.design - 1]}
              </strong>
            </>
          ) : (
            <label>
              {t("Pharmacy name")}
              <input
                autoFocus
                required
                value={name}
                maxLength={33}
                placeholder="Merit Pharmacy"
                onChange={(e) => {
                  rename(e.target.value);
                  if (!manual)
                    url(
                      e.target.value
                        .trim()
                        .toLowerCase()
                        .replace(/\s+pharmacy$/, "")
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, ""),
                    );
                }}
              />
            </label>
          )}
          <label>
            {t("Site address")}
            <span className="siteAddress">
              <span>/pharmacy/</span>
              <input
                aria-label={t("Site address")}
                required
                maxLength={48}
                placeholder="merit"
                value={slug}
                onChange={(e) => {
                  edited(true);
                  url(e.target.value.toLowerCase().trim());
                }}
              />
            </span>
          </label>
          {!source && (
            <>
              <div className="sitePair">
                <label>
                  {t("City")}
                  <input
                    required
                    name="city"
                    maxLength={24}
                    placeholder={t("Addis Ababa")}
                  />
                </label>
                <label>
                  {t("First branch")}
                  <input
                    required
                    name="branch"
                    maxLength={25}
                    placeholder="Bole"
                  />
                </label>
              </div>
              <label>
                {t("Landing design")}
                <select
                  aria-label={t("Landing design")}
                  value={theme}
                  onChange={(e) => design(Number(e.target.value))}
                >
                  {themes.map((v, i) => (
                    <option key={v} value={i + 1}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <PalettePicker value={color} choose={choose} />
            </>
          )}
          <p className="dim">
            {t(
              "This creates a private draft. You can edit it before publishing.",
            )}
          </p>
          {error && (
            <p role="alert" className="formError">
              {error}
            </p>
          )}
          <div className="siteDialogActions">
            <button className="d-btn" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="d-btn primary" type="submit">
              <Plus size={16} />
              {t("Create draft")}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}

function SiteCard({ slug, store }: { slug: string; store: SiteStore }) {
  const { t, go } = useDash();
  const site = store.draft || store.published;
  const lang = site.language;
  const edit = () => go("Landing page", "site:" + slug);
  return (
    <article className="tile siteCard">
      <div className="siteSample" inert aria-hidden="true">
        <Preview
          data={{ type: "gelead-preview", section: "hero", lang, site }}
          design={site.design}
          phone={false}
        />
      </div>
      <div className="siteInfo">
        <div className="cmsLine">
          <h2>
            {site[lang].brand} {site[lang].suffix}
          </h2>
          <span
            className={
              "cmsState" + (store.offline || store.draft ? " draft" : "")
            }
          >
            <i />
            {t(
              store.offline
                ? "Unpublished"
                : store.draft
                  ? "Draft saved"
                  : "Published",
            )}
          </span>
        </div>
        <p className="sitePath">{publicPath(slug)}</p>
        <div className="siteFacts">
          <span>
            <MapPin size={15} />
            {site.branches.length}{" "}
            {t(site.branches.length === 1 ? "Branch" : "Branches")}
          </span>
          <span>
            <Palette size={15} />
            {themes[site.design - 1]}
          </span>
        </div>
        <div className="siteActions">
          <button className="d-btn" onClick={edit}>
            <Pencil size={15} />
            {t("Edit site")}
          </button>
          {!store.offline && (
            <>
              <CopySiteLink slug={slug} />
              <a
                className="d-round"
                title={t("View published site")}
                aria-label={t("View published site")}
                href={publicPath(slug)}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={16} />
              </a>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export function PharmacySites() {
  const { t } = useDash();
  const [sites, load] = useState(siteDirectory);
  const [newSite, show] = useState(false);
  const [source, loadSource] = useState<{ slug: string; site: Site }>();
  const [error, fail] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  async function importFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 1600000) throw Error();
      loadSource(parseSiteFile(await file.text()));
      fail(false);
      show(true);
    } catch {
      fail(true);
    }
  }
  const [query, setQuery] = useState("");
  const [filter, choose] = useState("All sites");
  const [limit, more] = useState(6);
  useEffect(() => {
    const refresh = () => {
      refreshSites()
        .then(load)
        .catch(() => fail(true));
    };
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const results = sites.filter(({ slug, store }) => {
    const s = store.draft || store.published;
    const match = [slug, s.en.brand, s.am.brand, s.en.addis, s.am.addis].some(
      (n) => n.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return (
      match &&
      (filter === "All sites" ||
        (filter === "Published" && !store.offline) ||
        (filter === "Drafts" && (store.offline || store.draft)))
    );
  });
  return (
    <div className="sitesPage">
      <div className="siteTools">
        <label>
          <Search size={17} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("Search pharmacies")}
            placeholder={t("Search pharmacies")}
          />
        </label>
        <select
          aria-label={t("Site status")}
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          {["All sites", "Published", "Drafts"].map((v) => (
            <option value={v} key={v}>
              {t(v)}
            </option>
          ))}
        </select>
        <input
          ref={fileInput}
          hidden
          type="file"
          accept="application/json,.json"
          aria-label={t("Website file")}
          onChange={(e) => {
            importFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button className="d-btn" onClick={() => fileInput.current?.click()}>
          <Upload size={16} />
          {t("Import site")}
        </button>
        <button
          className="d-btn primary"
          onClick={() => {
            fail(false);
            loadSource(undefined);
            show(true);
          }}
        >
          <Plus size={18} />
          {t("New pharmacy")}
        </button>
      </div>
      {error && (
        <p className="formError" role="alert">
          {t("Choose a valid website JSON file exported from the editor.")}
        </p>
      )}
      <div className="siteGrid">
        {results.slice(0, limit).map(({ slug, store }) => (
          <SiteCard key={slug} store={store} slug={slug} />
        ))}
      </div>
      {!results.length && (
        <div className="tile emptySites">
          <Store size={32} />
          <h2>{t("No matching pharmacies")}</h2>
          <button
            className="textLink"
            onClick={() => {
              setQuery("");
              choose("All sites");
            }}
          >
            {t("Clear filters")}
          </button>
        </div>
      )}
      {limit < results.length && (
        <button className="d-btn" onClick={() => more(limit + 6)}>
          {t("Show more")}
        </button>
      )}
      <p className="siteNote">
        {t("Only published sites are visible to visitors.")}
      </p>
      {newSite && <CreatePharmacy source={source} close={() => show(false)} />}
    </div>
  );
}
