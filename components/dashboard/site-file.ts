import { z } from "zod";
import {
  media,
  newSite,
  palette,
  slugPattern,
  type Site,
} from "../site-content";

const format = "pharmacy-website-v1";
const defaults = newSite();
const locale = z.enum(["en", "am"]);
const image = z
  .string()
  .max(1050000)
  .regex(/^data:image\/(webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/);
const textKey = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/);
const localized = z
  .record(textKey, z.string().max(1500))
  .refine((values) =>
    Object.keys(defaults.en).every(
      (k) =>
        typeof values[k] === "string" ||
        /^(branch|phone|street|hours)[AB]$/.test(k),
    ),
  );
const identifiers = z
  .array(z.int().nonnegative().max(1000000))
  .min(1)
  .refine((a) => new Set(a).size === a.length);
const schema = z.object({
  format: z.literal(format),
  slug: z.string().max(48).regex(slugPattern),
  site: z
    .object({
      en: localized,
      am: localized,
      images: z
        .record(z.enum(media), z.string())
        .refine((images) =>
          media.every(
            (slot) =>
              images[slot] === "/images/" + slot + ".webp" ||
              (slot === "reach" && !images[slot]) ||
              image.safeParse(images[slot]).success,
          ),
        ),
      logo: z.union([z.literal(""), image]),
      color: z
        .union([z.literal(""), z.string().regex(/^#[0-9a-f]{6}$/i)])
        .default(""),
      palette: z
        .int()
        .min(0)
        .max(palette.length - 1),
      design: z.int().min(1).max(4),
      language: locale,
      sharedSource: z.record(textKey, locale).default({}),
      branches: z
        .array(z.string().regex(/^[A-L]$/))
        .min(1)
        .max(12)
        .refine((a) => new Set(a).size === a.length),
      faq: identifiers.max(12).refine((a) => a.every((i) => i > 0)),
      services: identifiers.max(8),
    })
    .refine((s) =>
      [s.en, s.am].every(
        (l) =>
          s.branches.every((b) => typeof l["branch" + b] === "string") &&
          s.services.every(
            (id) =>
              id <= 3 ||
              (typeof l["serviceTitle" + id] === "string" &&
                typeof l["serviceText" + id] === "string"),
          ) &&
          s.faq.every(
            (i) =>
              typeof l["q" + i] === "string" && typeof l["a" + i] === "string",
          ),
      ),
    ),
});

export function parseSiteFile(raw: string) {
  const { slug, site } = schema.parse(JSON.parse(raw));
  return { slug, site: site as Site };
}

export function downloadSite(slug: string, site: Site) {
  const a = document.createElement("a");
  a.download = slug + "-website.json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ format, slug, site })], {
      type: "application/json",
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
