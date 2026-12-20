import { copy, type Locale } from "./copy";

export const siteKey = "gelead-site-v1";
export const mainSite = "gelead";
export const siteStorageKey = (slug: string) =>
  slug === mainSite ? siteKey : siteKey + ":" + slug;
export const publicPath = (slug: string) => "/pharmacy/" + slug;
export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const palette = [
  { name: "Original", ink: "#1031ba", soft: "#d8eaff", bright: "#abfff0" },
  { name: "Pine", ink: "#065b4c", soft: "#ccf0e5", bright: "#77f0c1" },
  { name: "Ocean", ink: "#075684", soft: "#cfeeff", bright: "#78dbff" },
  { name: "Berry", ink: "#842549", soft: "#fbe0eb", bright: "#ffa5ce" },
  { name: "Plum", ink: "#573392", soft: "#e9e0ff", bright: "#c4acff" },
  { name: "Copper", ink: "#993a16", soft: "#ffe4d2", bright: "#ffc48f" },
] as const;
// Keep dark text readable on light surfaces and use a lighter tint on Capsule.
export function siteColors(site: Site) {
  if (!site.color) return palette[site.palette];
  const rgb = site.color
    .slice(1)
    .match(/../g)!
    .map((n) => parseInt(n, 16));
  const mix = (target: number, f: number) =>
    "#" +
    rgb
      .map((n) =>
        Math.round(n * (1 - f) + target * f)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const light = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000;
  return {
    ink: light > 105 ? mix(0, 1 - 105 / light) : site.color,
    soft: mix(255, 0.82),
    bright: mix(255, 0.6),
  };
}
export const themes = ["Cobalt", "Atlas", "Journal", "Capsule"];
export const templatePath = (design: number) =>
  design === 1 ? "/" : "/" + design;
export const media = [
  "reach",
  "smile",
  "city",
  "paper",
  "witness",
  "listen",
  "still",
] as const;
export type Photo = (typeof media)[number];
const contact = () => ({
  hoursA: "",
  hoursB: "",
  streetA: "",
  streetB: "",
  phoneA: "",
  phoneB: "",
  headline: "Gelead",
  brand: "Gelead",
  suffix: "Pharmacy",
  notice: "",
  pageTitle: "",
  description: "",
});
export function newSite() {
  return {
    en: { ...copy.en, ...contact() },
    am: { ...copy.am, ...contact() },
    images: Object.fromEntries(
      media.map((n) => [n, "/images/" + n + ".webp"]),
    ) as Record<Photo, string>,
    logo: "",
    palette: 0,
    color: "",
    design: 1,
    language: "en" as Locale,
    branches: ["A", "B"],
    // New shared fields can be entered in either language. Once a translation
    // differs, edits to one language must leave the other alone.
    sharedSource: {} as Partial<Record<string, Locale>>,
    faq: [1, 2, 3, 4],
    services: [0, 1, 2, 3],
  };
}
export type Site = ReturnType<typeof newSite>;
export type Field = keyof Site["en"];
export type SiteStore = {
  published: Site;
  draft?: Site;
  previous?: Site;
  offline?: boolean;
  changed?: string;
  revision?: number;
};
export type StudioPreview = {
  type: "gelead-preview";
  site: Site;
  lang: Locale;
  section: string;
};
// Keep the original storage key and address fields so existing Gelead drafts
// and downloaded backups still work after adding independent pharmacy sites.
export function normalizeSite(value: Site): Site {
  const initial = newSite();
  return {
    ...initial,
    ...value,
    en: { ...initial.en, ...value.en },
    am: { ...initial.am, ...value.am },
  };
}
export function createSite(
  brand: string,
  city: string,
  branch: string,
  design: number,
  color: number,
): Site {
  const site = newSite();
  site.design = design;
  site.palette = color;
  site.images.reach = "";
  site.branches = ["A"];
  const common = {
    brand,
    headline: brand,
    branchA: branch,
    branchB: "",
    address: city,
    addis: city,
  };
  Object.assign(site.en, common, {
    team: "About us",
    allRights: brand + " Pharmacy",
    caption: "Your local pharmacy",
    picture: "A pharmacy bottle with the " + brand + " label",
    intro: "Your neighborhood pharmacy in " + city + ".",
    mapGuide: "Select a location to plan your visit.",
    both: "Show all branches",
    branchIntro: "Check the address and opening hours before you visit.",
    talkBody:
      "Visit the pharmacy counter with questions about a medicine or refill.",
    aboutBody:
      "Visit our team for prescriptions, refills and everyday essentials. We can answer your questions at the pharmacy counter.",
    q2: "Where can I find directions?",
    a2: "Choose a location and select View on Google Maps for directions.",
    a3: "Yes. Visit the pharmacy counter with the package or label you have a question about.",
  });
  Object.assign(site.am, common, {
    suffix: "ፋርማሲ",
    team: "ስለ እኛ",
    allRights: brand + " ፋርማሲ",
    caption: "የሰፈርዎ ፋርማሲ",
    picture: "የፋርማሲው ስም ያለበት የመድኃኒት ጠርሙስ",
    intro: "የሰፈርዎ ፋርማሲ።",
    mapGuide: "የሚሄዱበትን ቅርንጫፍ ይምረጡ።",
    both: "ሁሉንም ቅርንጫፎች አሳይ",
    branchIntro: "ከመምጣትዎ በፊት አድራሻውንና የሥራ ሰዓቱን ይመልከቱ።",
    talkBody: "ስለ መድኃኒትዎ ጥያቄ ካለዎት ፋርማሲስቱን ያነጋግሩ።",
    aboutBody:
      "በሐኪም የታዘዘልዎትን መድኃኒትና የዕለት ተዕለት የጤና እቃዎችን በፋርማሲያችን ያገኛሉ። ጥያቄ ካለዎት ፋርማሲስቶቻችንን ያነጋግሩ።",
    q2: "የፋርማሲውን አድራሻ የት ማግኘት እችላለሁ?",
    a2: "ቅርንጫፉን ይምረጡና አድራሻውን በGoogle Maps ላይ ይመልከቱ።",
  });
  return site;
}
import { api } from "./api";
let sites = new Map<string, SiteStore>();
export function hydrateSites(values: Record<string, SiteStore> = {}) {
  sites = new Map(Object.entries(values));
}
export function findSite(slug: string) {
  return sites.get(slug);
}
export function readSite() {
  return sites.get(mainSite)!;
}
export function siteDirectory() {
  return Array.from(sites, ([slug, store]) => ({ slug, store })).sort((a, b) =>
    a.slug === mainSite ? -1 : b.slug === mainSite ? 1 : 0,
  );
}
export async function refreshSites() {
  hydrateSites(await api<Record<string, SiteStore>>("sites"));
  return siteDirectory();
}
export async function saveSite(slug: string, value: SiteStore) {
  await api("sites/" + encodeURIComponent(slug), value, "PUT");
  sites.set(slug, value);
  try {
    localStorage.setItem(
      siteStorageKey(slug) + ":signal",
      String(value.revision),
    );
  } catch {}
}
export function address(site: Site, i: number, lang: Locale) {
  const text = site[lang];
  const id = site.branches[i];
  const value = (key: string) => text[(key + id) as Field] || "";
  const label = value("branch"),
    street = value("street"),
    hours = value("hours"),
    phone = value("phone");
  const query = [text.brand + " " + text.suffix, label, street, text.addis]
    .filter(Boolean)
    .join(", ");
  return {
    label,
    street,
    hours,
    phone,
    href:
      "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(query),
  };
}
