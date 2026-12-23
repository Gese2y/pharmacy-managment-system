import { useRef, useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import {
  Upload,
  Plus,
  Download,
  Box,
  TriangleAlert,
  CircleX,
  FilePlus2,
  CirclePause,
  FileText,
  X,
  Check,
} from "lucide-react";
import { useDash } from "./state";
import { DataTable, download } from "./table";
import { Pack } from "./art";
import { PageHead, VendorPicker, Facts } from "./purchasing";
import {
  format,
  branches,
  type Product,
  type Branch,
  type Batch,
} from "./data";

// Product screens that replace the default page title with their own header.
export const productPages = ["New product", "Edit product", "Import products"];

const columns = [
  "Name",
  "Barcode",
  "Category",
  "Cost",
  "Price",
  "Stock",
  "Expiry",
  "Shelf",
  "Minimum",
  "Rx",
  "Controlled",
  "Pack",
  "VAT",
];
// Plain names for template columns, used in messages about a row.
const labels: Record<string, string> = {
  Name: "Product name",
  Barcode: "Barcode",
  Category: "Category",
  Cost: "Unit cost",
  Price: "Selling price",
  Stock: "Opening stock",
  Expiry: "Expiry",
  Shelf: "Shelf",
  Minimum: "Minimum stock",
  Rx: "Prescription",
  Controlled: "Controlled",
  Pack: "Units per pack",
  VAT: "VAT",
};
const code = /^[a-zA-Z0-9_-]{3,36}$/;
const amount = z.coerce.number().min(0).max(1000000).multipleOf(0.01);
const quantity = z.coerce.number().int().min(0).max(999999);
const flag = z
  .string()
  .toLowerCase()
  .pipe(z.enum(["yes", "no"]))
  .transform((v) => v === "yes");
const spec = z.object({
  Name: z.string().min(2).max(70),
  Barcode: z.string().regex(/^[a-zA-Z0-9_-]{3,36}(\|[a-zA-Z0-9_-]{3,36})*$/),
  Category: z.string().min(1).max(32),
  Cost: amount,
  Price: amount.positive(),
  Stock: quantity,
  Expiry: z.iso.date(),
  Shelf: z.string().min(1).max(20),
  Minimum: quantity,
  Rx: flag,
  Controlled: flag,
  Pack: quantity.positive(),
  VAT: z.enum(["0", "15"]),
});
type Item = z.infer<typeof spec>;
type Translate = (s: string) => string;
function check(row: Item, products: Product[], today: string, t: Translate) {
  if (row.Expiry <= today) return t("Choose a future expiry date");
  const codes = row.Barcode.toLowerCase().split("|");
  if (new Set(codes).size !== codes.length) return t("Barcode already in use");
  for (const c of row.Barcode.split("|")) {
    const owner = products.find((p) =>
      p.codes.some((v) => v.toLowerCase() === c.toLowerCase()),
    );
    if (owner)
      return (
        t("Barcode") +
        " " +
        c +
        " " +
        t("already belongs to") +
        " " +
        owner.name
      );
  }
  if (products.some((p) => p.name.toLowerCase() === row.Name.toLowerCase()))
    return t("Product already exists");
}
// Explains the first problem zod found, e.g. "Selling price is missing".
function problem(
  error: z.ZodError,
  raw: Record<string, string | undefined>,
  t: Translate,
) {
  const key = String(error.issues[0].path[0]);
  const label = t(labels[key] ?? key);
  return raw[key] ? t("Check") + " · " + label : label + " " + t("is missing");
}
function product(row: Item, active = true): Product {
  return {
    name: row.Name,
    codes: row.Barcode.split("|"),
    category: row.Category,
    price: Math.round(row.Price * 100),
    cost: Math.round(row.Cost * 100),
    pack: row.Pack,
    tax: Number(row.VAT),
    rx: row.Rx || row.Controlled,
    controlled: row.Controlled,
    active,
  };
}
function useItems() {
  const { sample, record, today } = useDash();
  return (items: Item[], vendor: string, branch: Branch) => {
    const added = items.map((row) => product(row));
    const stock: Batch[] = items.map((row, index) => ({
      id: sample.products.length + index,
      key: "IN-" + crypto.randomUUID(),
      branch,
      qty: row.Stock,
      days: (Date.parse(row.Expiry) - Date.parse(today)) / 86400000,
      shelf: row.Shelf,
      min: row.Minimum,
      vendor,
    }));
    return record(
      {
        stock: [...stock, ...sample.stock],
        products: [...sample.products, ...added],
      },
      items.length === 1 ? "Product added" : "Products imported",
      items.length === 1 ? added[0].name : String(items.length),
      branch,
    );
  };
}
const home = (actor: { Branch: number }, scope: number) =>
  (scope === 1 || (scope === -1 && actor.Branch === 1) ? 1 : 0) as Branch;
function BranchSelect({
  value,
  onChange,
}: {
  value: Branch;
  onChange: (b: Branch) => void;
}) {
  const { t, admin, manager } = useDash();
  if (!admin && !manager) return null;
  return (
    <label className="poField">
      {t("Branch")}
      <select
        value={value}
        onChange={(e) => onChange(Number(e.target.value) as Branch)}
      >
        {branches.map((b, i) => (
          <option value={i} key={b}>
            {t(b)}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Products() {
  const { t, go, sample, stock, screen } = useDash();
  const rows = sample.products
    .map((item, id) => {
      const batches = stock.filter((b) => b.id === id);
      const units = batches.reduce((n, b) => n + (b.days > 0 ? b.qty : 0), 0);
      return {
        item,
        id,
        batches,
        units,
        // At or below the minimum at any branch in view, with some units left.
        low:
          item.active &&
          units > 0 &&
          batches.some(
            (b) =>
              b.lead && (b.minimum ?? 0) > 0 && (b.onHand ?? 0) <= b.minimum!,
          ),
        out: item.active && units === 0,
      };
    })
    .filter((v) => v.batches.length);
  type Group = [
    string,
    typeof Box,
    string,
    (r: (typeof rows)[number]) => boolean,
  ];
  const groups: Group[] = [
    ["All", Box, "In all categories", () => true],
    ["Low stock", TriangleAlert, "At or below the minimum", (r) => r.low],
    ["Out of stock", CircleX, "No units left", (r) => r.out],
    ["Prescription", FilePlus2, "Prescription needed", (r) => r.item.rx],
    ["Inactive", CirclePause, "Turned off", (r) => !r.item.active],
  ];
  const [group, pick] = useState(
    groups.some((g) => g[0] === screen.key) ? screen.key! : "All",
  );
  const shown = rows.filter(groups.find((g) => g[0] === group)![3]);
  return (
    <>
      <div className="poCards">
        {groups.map(([name, Icon, hint, test]) => (
          <button
            key={name}
            className={"tile poCard pc-" + name.replaceAll(" ", "")}
            aria-pressed={group === name}
            onClick={() => pick(name)}
          >
            <span className="sq">
              <Icon size={20} />
            </span>
            <span>
              <b>{rows.filter(test).length}</b> {t(name)}
              <small>{t(hint)}</small>
            </span>
          </button>
        ))}
      </div>
      <DataTable
        key={group}
        title="Products"
        filter={2}
        grid={{
          titles: [
            "Product",
            "Barcode",
            "Category",
            "Price (ETB)",
            "Available units",
            "Prescription",
            "Status",
          ],
          rows: shown.map(({ item, units }) => [
            item.name,
            item.codes.join(" · "),
            item.category,
            format(item.price, true),
            units,
            item.controlled ? "Controlled" : item.rx ? "Yes" : "No",
            item.active ? "Active" : "Inactive",
          ]),
        }}
        mark={[
          4,
          (i) => shown[i].low && <span className="chip low">{t("Low")}</span>,
        ]}
        onSelect={(i) => go("Edit product", String(shown[i].id))}
        actions={
          <>
            <button className="d-btn primary" onClick={() => go("New product")}>
              <Plus size={16} />
              {t("New product")}
            </button>
            <button className="d-btn" onClick={() => go("Import products")}>
              <Upload size={15} />
              {t("Import CSV")}
            </button>
          </>
        }
      />
    </>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const { t } = useDash();
  return (
    <label className="toggleRow">
      <span>
        <b>{t(label)}</b>
        <small>{t(hint)}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}
function Field({
  label,
  unit,
  ...input
}: {
  label: string;
  unit?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const { t } = useDash();
  return (
    <label className="poField">
      {t(label)}
      <span className="unitInput">
        <input maxLength={100} aria-label={t(label)} {...input} />
        {unit && <i aria-hidden>{t(unit)}</i>}
      </span>
    </label>
  );
}
function Barcodes({
  value,
  onChange,
}: {
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const { t } = useDash();
  const [text, type] = useState("");
  const [error, fail] = useState("");
  const add = () => {
    const v = text.trim();
    if (!v) return true;
    if (!code.test(v)) {
      fail(t("Use 3–36 letters, numbers, - or _."));
      return false;
    }
    if (value.some((c) => c.toLowerCase() === v.toLowerCase())) {
      fail(t("Barcode already in use"));
      return false;
    }
    onChange([...value, v]);
    type("");
    fail("");
    return true;
  };
  return (
    <label className="poField">
      {t("Barcodes")}
      <span className="codeBox">
        {value.map((c) => (
          <span className="codeChip" key={c}>
            {c}
            <button
              type="button"
              aria-label={t("Remove") + " · " + c}
              onClick={() => onChange(value.filter((v) => v !== c))}
            >
              <X size={14} />
            </button>
          </span>
        ))}
        <input
          aria-label={t("Barcodes")}
          placeholder={t(value.length ? "Add another" : "Scan or type")}
          value={text}
          onChange={(e) => {
            type(e.target.value.replace("|", ""));
            fail("");
          }}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            } else if (e.key === "Backspace" && !text && value.length)
              onChange(value.slice(0, -1));
          }}
        />
      </span>
      <small className={error ? "formError" : "dim"}>
        {error || t("Press Enter after each barcode.")}
      </small>
    </label>
  );
}

export function ProductPage({ id }: { id: string }) {
  const { sample, p, t, record, today, go, admin, manager, store } = useDash();
  // Starting stock skips purchasing, so only an admin or manager may set it.
  const opening = admin || manager;
  const index = id === "" ? -1 : Number(id);
  const current = sample.products[index] as Product | undefined;
  const locked = !!current && !admin;
  const batches = sample.stock.filter(
    (b) => b.id === index && (p.scope === -1 || b.branch === p.scope),
  );
  const firstVendor = sample.suppliers.find((v) => v.active)?.name || "";
  const place = (b: Branch) => {
    const here = batches.filter((v) => v.branch === b);
    return {
      vendor: here[0]?.vendor || firstVendor,
      shelf: here[0]?.shelf || "",
      // One minimum per product and branch: the highest on any of its batches.
      minimum: String(
        here.length ? Math.max(0, ...here.map((v) => v.min)) : 10,
      ),
    };
  };
  const [branch, choose] = useState<Branch>(
    batches[0]?.branch ?? home(sample.actor, p.scope),
  );
  const start = {
    name: current?.name ?? "",
    codes: current?.codes ?? [],
    category: current?.category ?? "Medicine",
    cost: current ? (current.cost / 100).toFixed(2) : "",
    price: current ? (current.price / 100).toFixed(2) : "",
    pack: String(current?.pack ?? 1),
    tax: String(current?.tax ?? 0),
    rx: current?.rx ?? false,
    controlled: current?.controlled ?? false,
    active: current?.active ?? true,
    ...place(branch),
  };
  const [initial, reset] = useState(start);
  const [f, set] = useState(start);
  const [stockQty, setStock] = useState("0");
  const [expiry, expire] = useState("");
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const add = useItems();
  if (!firstVendor && !current)
    return (
      <>
        <PageHead back="Products" title={t("New product")} />
        <p className="tile blank">{t("Add supplier")}</p>
      </>
    );
  const here = batches.filter((b) => b.branch === branch);
  const existing = here.length > 0;
  const units = here.reduce((n, b) => n + (b.days > 0 ? b.qty : 0), 0);
  const min = Number(initial.minimum);
  const change = (patch: Partial<typeof f>) => {
    set({ ...f, ...patch });
    fail("");
  };
  const cents = (v: string) => Math.round(Number(v) * 100);
  const qty = Math.trunc(Number(stockQty) || 0);
  const row = {
    Name: f.name.trim(),
    Barcode: f.codes.join("|"),
    Category: f.category.trim(),
    Cost: f.cost.trim(),
    Price: f.price.trim(),
    Stock: existing || !opening ? "0" : String(qty),
    Expiry: !existing && opening && qty > 0 ? expiry : "2099-01-01",
    Shelf: f.shelf.trim(),
    Minimum: f.minimum.trim(),
    Rx: f.rx || f.controlled ? "yes" : "no",
    Controlled: f.controlled ? "yes" : "no",
    Pack: f.pack.trim(),
    VAT: f.tax,
  };
  const yesNo = (v: boolean) => t(v ? "On" : "Off");
  const money = (v: string) => (v ? format(cents(v), true) : "—");
  const changes: [string, string, string][] = (
    [
      ["Product name", initial.name, f.name.trim()],
      ["Barcodes", initial.codes.join(", "), f.codes.join(", ")],
      ["Category", initial.category, f.category.trim()],
      ["Unit cost", money(initial.cost), money(f.cost)],
      ["Selling price", money(initial.price), money(f.price)],
      ["Units per pack", initial.pack, f.pack.trim()],
      ["VAT", initial.tax + "%", f.tax + "%"],
      ["Prescription", yesNo(initial.rx), yesNo(f.rx)],
      ["Controlled", yesNo(initial.controlled), yesNo(f.controlled)],
      ["Active", yesNo(initial.active), yesNo(f.active)],
      ["Supplier", initial.vendor, f.vendor],
      ["Shelf", initial.shelf || "—", f.shelf.trim() || "—"],
      ["Minimum stock", initial.minimum, f.minimum.trim()],
    ] as [string, string, string][]
  ).filter(([, a, b]) => a !== b);
  const checks: [string, boolean][] = [
    ["Product name", row.Name.length >= 2],
    ["Barcode", f.codes.length > 0],
    ["Unit cost", f.cost.trim() !== "" && Number(f.cost) >= 0],
    ["Selling price", Number(f.price) > 0],
    ["Shelf", !!row.Shelf],
    ...(!existing && opening && qty > 0
      ? [["Expiry date", expiry > today] as [string, boolean]]
      : []),
  ];
  const profit = cents(f.price) - cents(f.cost);
  async function save() {
    const parsed = spec.safeParse(row);
    if (!parsed.success) return fail(problem(parsed.error, row, t));
    const item = parsed.data;
    const issue = check(
      item,
      sample.products.filter((_, i) => i !== index),
      today,
      t,
    );
    if (issue) return fail(issue);
    wait(true);
    if (!current) {
      if (await add([item], f.vendor, branch)) go("Products");
      return wait(false);
    }
    const next = product(item, f.active);
    if (locked) {
      next.cost = current.cost;
      next.tax = current.tax;
      next.rx = current.rx;
      next.controlled = current.controlled;
    }
    if (!next.active && sample.queue.some((r) => r.items.includes(index))) {
      wait(false);
      return fail(t("This product is on a waiting prescription."));
    }
    const stock = sample.stock.map((b) =>
      b.id === index && b.branch === branch
        ? { ...b, min: item.Minimum, shelf: item.Shelf, vendor: f.vendor }
        : b,
    );
    if (!existing)
      stock.unshift({
        key: "IN-" + crypto.randomUUID(),
        id: index,
        branch,
        vendor: f.vendor,
        qty: 0,
        shelf: item.Shelf,
        min: item.Minimum,
        days: (Date.parse(item.Expiry) - Date.parse(today)) / 86400000,
      });
    const ok = await record(
      {
        products: sample.products.map((v, i) => (i === index ? next : v)),
        stock,
      },
      "Product updated",
      next.name,
      branch,
      current.name +
        " · " +
        format(current.price, true) +
        " → " +
        format(next.price, true),
    );
    wait(false);
    if (ok) go("Products");
  }
  const where = t(branches[branch]);
  return (
    <>
      <PageHead
        back="Products"
        title={t(current ? "Edit product" : "New product")}
        sub={current?.name}
      />
      <form
        className="poGrid productPage"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="poMain">
          <section className="tile d-form">
            <h2>{t("Product details")}</h2>
            <Field
              label="Product name"
              placeholder="Paracetamol 500 mg"
              maxLength={70}
              value={f.name}
              onChange={(e) => change({ name: e.target.value })}
            />
            <div className="formPair">
              <Barcodes
                value={f.codes}
                onChange={(codes) => change({ codes })}
              />
              <Field
                label="Category"
                maxLength={32}
                value={f.category}
                onChange={(e) => change({ category: e.target.value })}
              />
            </div>
            <div className="toggles">
              <Toggle
                label="Prescription"
                hint="Sold only with a prescription"
                checked={f.rx || f.controlled}
                disabled={locked || f.controlled}
                onChange={(rx) => change({ rx })}
              />
              <Toggle
                label="Controlled"
                hint="Marked as a controlled medicine"
                checked={f.controlled}
                disabled={locked}
                onChange={(controlled) =>
                  change({ controlled, rx: controlled || f.rx })
                }
              />
              {current && (
                <Toggle
                  label="Active"
                  hint="Turn off to stop using this product"
                  checked={f.active}
                  onChange={(active) => change({ active })}
                />
              )}
            </div>
          </section>
          <section className="tile d-form">
            <h2>{t("Price")}</h2>
            <p className="poSub">
              {t("Prices are per unit in ETB and include any selected VAT.")}
            </p>
            <div className="formPair">
              <Field
                label="Unit cost"
                unit="ETB"
                type="number"
                min={0}
                step="0.01"
                placeholder="0.00"
                readOnly={locked}
                value={f.cost}
                onChange={(e) => change({ cost: e.target.value })}
              />
              <Field
                label="Selling price"
                unit="ETB"
                type="number"
                min={0.01}
                step="0.01"
                placeholder="0.00"
                value={f.price}
                onChange={(e) => change({ price: e.target.value })}
              />
            </div>
            <div className="formPair">
              <Field
                label="Units per pack"
                unit="units"
                type="number"
                min={1}
                value={f.pack}
                onChange={(e) => change({ pack: e.target.value })}
              />
              <label className="poField">
                VAT
                <select
                  disabled={locked}
                  value={f.tax}
                  onChange={(e) => change({ tax: e.target.value })}
                >
                  <option value="0">0%</option>
                  <option value="15">15%</option>
                </select>
              </label>
            </div>
            {Number(f.price) > 0 && f.cost !== "" && (
              <p className={"profit" + (profit < 0 ? " loss" : "")}>
                <b>
                  {t(profit < 0 ? "Loss" : "Profit")}{" "}
                  {format(Math.abs(profit), true)} ETB {t("per unit")}
                </b>
                {Math.round((profit / cents(f.price)) * 100)}%{" "}
                {t("of the selling price")}
              </p>
            )}
          </section>
          <section className="tile d-form">
            <h2>{t("Branch stock")}</h2>
            <BranchSelect
              value={branch}
              onChange={(b) => {
                choose(b);
                const next = place(b);
                set({ ...f, ...next });
                reset({ ...initial, ...next });
              }}
            />
            <div className="poField">
              {t("Supplier")}
              {f.vendor ? (
                <VendorPicker
                  value={f.vendor}
                  onChange={(vendor) => change({ vendor })}
                />
              ) : (
                <p className="dim">{t("Add supplier")}</p>
              )}
            </div>
            <div className="formPair">
              <Field
                label="Shelf"
                placeholder="A-1"
                maxLength={20}
                value={f.shelf}
                onChange={(e) => change({ shelf: e.target.value })}
              />
              <Field
                label="Minimum stock"
                unit="units"
                type="number"
                min={0}
                value={f.minimum}
                onChange={(e) => change({ minimum: e.target.value })}
              />
            </div>
            {!existing && opening && (
              <div className="formPair">
                <Field
                  label="Opening stock"
                  unit="units"
                  type="number"
                  min={0}
                  value={stockQty}
                  onChange={(e) => setStock(e.target.value)}
                />
                <Field
                  label="Expiry"
                  type="date"
                  min={today}
                  value={expiry}
                  onChange={(e) => expire(e.target.value)}
                />
              </div>
            )}
            {current && admin && (
              <small className="dim">
                {t("Product details apply to both branches.")}
              </small>
            )}
          </section>
        </div>
        <aside className="poSide">
          {current ? (
            <>
              <div className="tile">
                <div className="productHead">
                  <Pack id={index} />
                  <span>
                    <b>{f.name || current.name}</b>
                    <small>{f.category}</small>
                  </span>
                </div>
                <div className="onHand">
                  <small>
                    {t("Available at")} {where}
                  </small>
                  <strong>
                    {units} <span>{t("units")}</span>
                  </strong>
                </div>
                {existing && min > 0 && units <= min && (
                  <div className="belowMin">
                    <b>
                      {units < min
                        ? min -
                          units +
                          " " +
                          t("below the minimum of") +
                          " " +
                          min
                        : t("At the minimum of") + " " + min}
                    </b>
                    {store && (
                      <button
                        type="button"
                        className="textLink"
                        onClick={() => go("Reorder")}
                      >
                        {t("Reorder")}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="tile">
                <h2>{t("Your changes")}</h2>
                {changes.length ? (
                  <ul className="changes">
                    {changes.map(([k, a, b]) => (
                      <li key={k}>
                        <span>{t(k)}</span>
                        <s>{a || "—"}</s> → <b>{b || "—"}</b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="dim">{t("Nothing changed yet.")}</p>
                )}
                {error && (
                  <p className="formError" role="alert">
                    {error}
                  </p>
                )}
                <button
                  className="d-btn primary"
                  disabled={!changes.length || busy}
                >
                  {t("Save changes")}
                </button>
                <button
                  type="button"
                  className="d-btn"
                  onClick={() => go("Products")}
                >
                  {t("Cancel")}
                </button>
              </div>
            </>
          ) : (
            <div className="tile">
              <h2>{t("Summary")}</h2>
              <div className="productHead">
                <Pack id={sample.products.length} />
                <span>
                  <b>{f.name.trim() || t("New product")}</b>
                  <small>{f.category}</small>
                </span>
              </div>
              <Facts
                rows={[
                  [
                    "Selling price",
                    Number(f.price) > 0 ? money(f.price) + " ETB" : "—",
                  ],
                  ["Supplier", f.vendor],
                  ["Branch", where],
                  ["Minimum stock", (f.minimum || "0") + " " + t("units")],
                  ...(opening && qty > 0
                    ? [
                        ["Opening stock", qty + " " + t("units")] as [
                          string,
                          string,
                        ],
                      ]
                    : []),
                ]}
              />
              <ul className="checks">
                {checks.map(([label, ok]) => (
                  <li key={label} className={ok ? "ok" : ""}>
                    <span>{ok ? <Check size={14} /> : "!"}</span>
                    {t(label)}
                  </li>
                ))}
              </ul>
              {!opening && (
                <p className="dim">
                  {t(
                    "New products start with no stock. Order stock through Purchasing.",
                  )}
                </p>
              )}
              {error && (
                <p className="formError" role="alert">
                  {error}
                </p>
              )}
              <button
                className="d-btn primary"
                disabled={!checks.every(([, ok]) => ok) || busy}
              >
                {t("Add product")}
              </button>
              <button
                type="button"
                className="d-btn"
                onClick={() => go("Products")}
              >
                {t("Cancel")}
              </button>
            </div>
          )}
        </aside>
      </form>
    </>
  );
}

type Parsed = {
  file: string;
  total: number;
  ready: { row: number; item: Item }[];
  issues: {
    row: number;
    name: string;
    text: string;
    raw: Record<string, string>;
  }[];
};
export function ImportPage() {
  const { t, p, sample, today, store, go } = useDash();
  const [branch, choose] = useState<Branch>(home(sample.actor, p.scope));
  const [vendor, select] = useState(
    sample.suppliers.find((v) => v.active)?.name || "",
  );
  const [result, set] = useState<Parsed | null>(null);
  const [error, fail] = useState("");
  const [all, expand] = useState(false);
  const [busy, wait] = useState(false);
  const [over, hover] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const add = useItems();
  async function parse(file?: File) {
    set(null);
    fail("");
    expand(false);
    if (!file) return;
    if (file.size > 400000)
      return fail(t("Choose a CSV with up to 250 products."));
    try {
      const data = Papa.parse<Record<string, string>>(await file.text(), {
        header: true,
        skipEmptyLines: "greedy",
        transform: (v) => v.trim(),
      });
      if (
        !data.data.length ||
        data.data.length > 250 ||
        data.errors.length ||
        columns.some((k) => !data.meta.fields?.includes(k))
      )
        return fail(t("Use the template with 1–250 products."));
      // Products added earlier in the file count, so duplicates inside it show up.
      const goods = [...sample.products];
      const out: Parsed = {
        file: file.name,
        total: data.data.length,
        ready: [],
        issues: [],
      };
      for (const [i, raw] of data.data.entries()) {
        const row = i + 2;
        const parsed = spec.safeParse(raw);
        const missing = columns.find((c) => !raw[c]);
        const text = !parsed.success
          ? problem(parsed.error, raw, t)
          : missing
            ? t(labels[missing]) + " " + t("is missing")
            : store && parsed.data.Stock > 0
              ? t("Only an admin or manager can add starting stock.")
              : check(parsed.data, goods, today, t);
        if (text || !parsed.success) {
          out.issues.push({ row, name: raw.Name || "—", text: text!, raw });
          continue;
        }
        out.ready.push({ row, item: parsed.data });
        goods.push(product(parsed.data));
      }
      set(out);
    } catch {
      fail(t("Could not read file"));
    }
  }
  const ready = result?.ready ?? [];
  const issues = result?.issues ?? [];
  const units = ready.reduce((n, r) => n + r.item.Stock, 0);
  const dash = (v: number) => (result ? v : "—");
  return (
    <>
      <PageHead
        back="Products"
        title={t("Import products")}
        sub={t("Add new products together with their opening stock.")}
      />
      <div className="poGrid importPage">
        <div className="poMain">
          <section className="tile step">
            <span className="stepNo">1</span>
            <div>
              <h2>{t("Get the template")}</h2>
              <p className="poSub">
                {t("Keep the exact column names and follow the sample values.")}
              </p>
            </div>
            <button
              className="d-btn"
              onClick={() =>
                download(
                  {
                    titles: columns,
                    rows: [
                      [
                        "Sample soap",
                        "740120",
                        "Essentials",
                        20,
                        30,
                        store ? 0 : 50,
                        "2029-06-30",
                        "A-1",
                        10,
                        "No",
                        "No",
                        6,
                        15,
                      ],
                    ],
                  },
                  "Product template",
                )
              }
            >
              <Download size={16} />
              {t("Download template")}
            </button>
          </section>
          <section className="tile step">
            <span className="stepNo">2</span>
            <div className="d-form">
              <h2>{t("Choose the supplier")}</h2>
              {vendor ? (
                <VendorPicker value={vendor} onChange={select} />
              ) : (
                <p className="dim">{t("Add supplier")}</p>
              )}
              <BranchSelect value={branch} onChange={choose} />
            </div>
          </section>
          <section className="tile step">
            <span className="stepNo">3</span>
            <div className="d-form">
              <h2>{t("Add your CSV file")}</h2>
              <input
                ref={picker}
                hidden
                type="file"
                aria-label={t("CSV file")}
                accept=".csv,text/csv"
                onChange={(e) => {
                  parse(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {result ? (
                <div className="fileCard">
                  <span className="sq">
                    <FileText size={20} />
                  </span>
                  <span>
                    <b>{result.file}</b>
                    <small>
                      {result.total} {t("products found")}
                    </small>
                  </span>
                  <button
                    className="d-btn"
                    onClick={() => picker.current?.click()}
                  >
                    {t("Change file")}
                  </button>
                </div>
              ) : (
                <div
                  className={"dropZone" + (over ? " over" : "")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    hover(true);
                  }}
                  onDragLeave={() => hover(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    hover(false);
                    parse(e.dataTransfer.files[0]);
                  }}
                >
                  <span className="sq">
                    <Upload size={22} />
                  </span>
                  <b>{t("Drop the file here")}</b>
                  <button
                    className="d-btn"
                    onClick={() => picker.current?.click()}
                  >
                    {t("Browse files")}
                  </button>
                  <small>
                    {t("You can check every product before anything is added.")}
                  </small>
                </div>
              )}
              {error && (
                <p role="alert" className="formError">
                  {error}
                </p>
              )}
              {issues.length > 0 && (
                <div className="fixBox" role="alert">
                  <div>
                    <b>
                      {issues.length}{" "}
                      {t(
                        issues.length === 1
                          ? "product needs fixing"
                          : "products need fixing",
                      )}
                    </b>
                    <button
                      className="textLink"
                      onClick={() =>
                        download(
                          {
                            titles: [...columns, "Issue"],
                            rows: issues.map((v) => [
                              ...columns.map((c) => v.raw[c] ?? ""),
                              v.text,
                            ]),
                          },
                          "Products to fix",
                        )
                      }
                    >
                      {t("Download these rows")}
                    </button>
                  </div>
                  {issues.slice(0, 20).map((v) => (
                    <p key={v.row}>
                      <span>
                        {t("Row")} {v.row}
                      </span>
                      <b>{v.name}</b>
                      <em>{v.text}</em>
                    </p>
                  ))}
                </div>
              )}
              {ready.length > 0 && (
                <>
                  <h3>
                    {ready.length}{" "}
                    {t(
                      ready.length === 1
                        ? "product is ready"
                        : "products are ready",
                    )}
                  </h3>
                  <div className="hScroll">
                    <table className="poTable importTable">
                      <thead>
                        <tr>
                          <th>{t("Row")}</th>
                          <th>{t("Product")}</th>
                          <th>{t("Barcode")}</th>
                          <th>{t("Price (ETB)")}</th>
                          {!store && <th>{t("Opening stock")}</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {(all ? ready : ready.slice(0, 5)).map(
                          ({ row, item }) => (
                            <tr key={row}>
                              <td>{row}</td>
                              <td>
                                <b>{item.Name}</b>
                              </td>
                              <td>{item.Barcode.replaceAll("|", " · ")}</td>
                              <td>
                                {format(Math.round(item.Price * 100), true)}
                              </td>
                              {!store && (
                                <td>
                                  <b>{item.Stock}</b>
                                </td>
                              )}
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>
                  </div>
                  {ready.length > 5 && (
                    <button
                      className="d-btn showAll"
                      onClick={() => expand(!all)}
                    >
                      {all
                        ? t("Show less")
                        : t("Show all") + " " + ready.length}
                    </button>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
        <aside className="poSide">
          <div className="tile">
            <h2>{t("Import summary")}</h2>
            <Facts
              rows={[
                ["Supplier", vendor || "—"],
                ["Into stock at", t(branches[branch])],
                ["Products to add", dash(ready.length)],
                ...(store
                  ? []
                  : [
                      [
                        "Opening stock",
                        result ? units + " " + t("units") : "—",
                      ] as [string, string],
                    ]),
                ["Left out", dash(issues.length)],
              ]}
            />
            <p className="dim sideNote">
              {!result
                ? t("Add a file to see what will be imported.")
                : issues.length
                  ? t(
                      "Products that need fixing are left out. Fix them in your file and import them again.",
                    )
                  : t("Every product in the file is ready.")}
            </p>
            <button
              className="d-btn primary"
              disabled={!ready.length || !vendor || busy}
              onClick={async () => {
                wait(true);
                const ok = await add(
                  ready.map((r) => r.item),
                  vendor,
                  branch,
                );
                wait(false);
                if (ok) go("Products");
              }}
            >
              {ready.length
                ? t("Import") +
                  " " +
                  ready.length +
                  " " +
                  t(ready.length === 1 ? "product" : "products")
                : t("Import products")}
            </button>
            <button className="d-btn" onClick={() => go("Products")}>
              {t("Cancel")}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
