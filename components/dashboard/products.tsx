import { useState } from "react";
import Papa from "papaparse";
import { z } from "zod";
import { Upload, Plus, Download } from "lucide-react";
import { useDash } from "./state";
import { DataTable, download } from "./table";
import {
  format,
  branches,
  type Product,
  type Branch,
  type Batch,
} from "./data";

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
function check(row: Item, products: Product[], today: string) {
  if (row.Expiry <= today) return "Choose a future expiry date";
  const codes = row.Barcode.toLowerCase().split("|");
  if (
    new Set(codes).size !== codes.length ||
    products.some((p) => p.codes.some((c) => codes.includes(c.toLowerCase())))
  )
    return "Barcode already in use";
  if (products.some((p) => p.name.toLowerCase() === row.Name.toLowerCase()))
    return "Product already exists";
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
  const { sample, record, go, today, p } = useDash();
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
    record(
      {
        stock: [...stock, ...sample.stock],
        products: [...sample.products, ...added],
      },
      items.length === 1 ? "Product added" : "Products imported",
      items.length === 1 ? added[0].name : String(items.length),
      branch,
    );
    go(p.role === "Store keeper" ? "Inventory" : "Products");
  };
}
function Location({
  branch,
  choose,
  vendor,
  select,
}: {
  branch: Branch;
  choose: (v: Branch) => void;
  vendor: string;
  select: (v: string) => void;
}) {
  const { t, admin, manager, sample } = useDash();
  return (
    <div className="formPair">
      {(admin || manager) && (
        <label>
          {t("Branch")}
          <select
            value={branch}
            onChange={(e) => choose(Number(e.target.value) as Branch)}
          >
            {branches.map((b, i) => (
              <option value={i} key={b}>
                {t(b)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        {t("Supplier")}
        <select value={vendor} onChange={(e) => select(e.target.value)}>
          {sample.suppliers
            .filter((v) => v.active || v.name === vendor)
            .map((v) => (
              <option key={v.name}>{v.name}</option>
            ))}
        </select>
      </label>
    </div>
  );
}
export function Products() {
  const { t, open, sample, p } = useDash();
  const rows = sample.products
    .map((item, id) => ({
      item,
      id,
      stock: sample.stock.filter(
        (b) => b.id === id && (p.scope === -1 || p.scope === b.branch),
      ),
    }))
    .filter((v) => v.stock.length);
  return (
    <DataTable
      title="Products"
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
        rows: rows.map(({ item, stock }) => [
          item.name,
          item.codes.join(" · "),
          item.category,
          format(item.price, true),
          stock.reduce((n, b) => n + (b.days > 0 ? b.qty : 0), 0),
          item.controlled ? "Controlled" : item.rx ? "Yes" : "No",
          item.active ? "Active" : "Archived",
        ]),
      }}
      filter={2}
      onSelect={(i) => open("Edit product", String(rows[i].id))}
      actions={
        <>
          <button className="d-btn" onClick={() => open("Import products")}>
            <Upload size={15} />
            {t("Import CSV")}
          </button>
          <button className="d-btn primary" onClick={() => open("New product")}>
            <Plus size={16} />
            {t("New product")}
          </button>
        </>
      }
    />
  );
}
export function ProductForm({ id }: { id: string }) {
  const { sample, p, t, record, today, close, admin, manager } = useDash();
  // Starting stock skips purchasing, so only an admin or manager may set it.
  const opening = admin || manager;
  const index = id === "" ? -1 : Number(id);
  const current = sample.products[index];
  const batches = sample.stock.filter(
    (b) => b.id === index && (p.scope === -1 || b.branch === p.scope),
  );
  const [branch, choose] = useState<Branch>(
    batches[0]?.branch ?? (p.scope === 1 ? 1 : 0),
  );
  const existing = batches.find((b) => b.branch === branch);
  const [vendor, select] = useState(
    existing?.vendor || sample.suppliers.find((v) => v.active)?.name || "",
  );
  const [error, fail] = useState("");
  const add = useItems();
  if (!vendor) return <p>{t("Add supplier")}</p>;
  const input = (
    key: string,
    label: string,
    initial?: number | string,
    type = "text",
    min = 0,
  ) => (
    <label>
      {t(label)}
      <input
        name={key}
        readOnly={!!current && !admin && ["Price", "Cost"].includes(key)}
        defaultValue={initial}
        type={type}
        min={type === "date" ? today : min}
        step={key === "Price" || key === "Cost" ? "0.01" : undefined}
        required
        maxLength={100}
      />
    </label>
  );
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        if (current && !admin) {
          form.set("VAT", String(current.tax));
          if (current.rx) form.set("Rx", "on");
          if (current.controlled) form.set("Controlled", "on");
        }
        const parsed = spec.safeParse({
          Stock: "0",
          Expiry: "2099-01-01",
          ...Object.fromEntries(
            [...form.entries()].map(([k, v]) => [k, String(v).trim()]),
          ),
          Controlled: form.has("Controlled") ? "yes" : "no",
          Rx: form.has("Rx") ? "yes" : "no",
        });
        if (!parsed.success) {
          fail(
            t("Check field") +
              " · " +
              parsed.error.issues[0].path[0].toString(),
          );
          return;
        }
        const row = parsed.data;
        const issue = check(
          row,
          sample.products.filter((_, i) => i !== index),
          today,
        );
        if (issue) {
          fail(t(issue));
          return;
        }
        if (!current) return add([row], vendor, branch);
        const next = product(row, form.has("active"));
        if (!next.active && sample.queue.some((r) => r.items.includes(index))) {
          fail(t("This product is on a waiting prescription."));
          return;
        }
        const stock = sample.stock.map((b) =>
          b.id === index && b.branch === branch
            ? { ...b, min: row.Minimum, shelf: row.Shelf, vendor }
            : b,
        );
        if (!existing)
          stock.unshift({
            key: "IN-" + crypto.randomUUID(),
            id: index,
            branch,
            vendor,
            qty: row.Stock,
            shelf: row.Shelf,
            min: row.Minimum,
            days: (Date.parse(row.Expiry) - Date.parse(today)) / 86400000,
          });
        record(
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
        close();
      }}
    >
      <p>{t("Prices are per unit in ETB and include any selected VAT.")}</p>
      {input("Name", "Product name", current?.name)}
      <div className="formPair">
        {input("Barcode", "Barcode", current?.codes.join("|"))}
        {input("Category", "Category", current?.category || "Medicine")}
      </div>
      <small className="dim">{t("Separate additional barcodes with |")}</small>
      <div className="formPair">
        {input(
          "Cost",
          "Unit cost",
          current ? current.cost / 100 : undefined,
          "number",
        )}
        {input(
          "Price",
          "Selling price",
          current ? current.price / 100 : undefined,
          "number",
          0.01,
        )}
      </div>
      <div className="formPair">
        {input("Pack", "Units per pack", current?.pack ?? 1, "number", 1)}
        <label>
          VAT
          <select
            disabled={!!current && !admin}
            name="VAT"
            defaultValue={current?.tax || 0}
          >
            <option value="0">0%</option>
            <option value="15">15%</option>
          </select>
        </label>
      </div>
      <div className="choiceRow checks">
        <label>
          <input
            disabled={!!current && !admin}
            name="Rx"
            type="checkbox"
            defaultChecked={current?.rx}
          />
          {t("Prescription")}
        </label>
        <label>
          <input
            disabled={!!current && !admin}
            name="Controlled"
            type="checkbox"
            defaultChecked={current?.controlled}
          />
          {t("Controlled")}
        </label>
        {current && (
          <label>
            <input
              type="checkbox"
              name="active"
              defaultChecked={current.active}
            />
            {t("Active")}
          </label>
        )}
      </div>
      <h3>{t("Branch stock")}</h3>
      <Location
        branch={branch}
        choose={(b) => {
          choose(b);
          select(batches.find((v) => v.branch === b)?.vendor || vendor);
        }}
        vendor={vendor}
        select={select}
      />
      <div className="formPair" key={branch}>
        {input("Shelf", "Shelf", existing?.shelf)}
        {input("Minimum", "Reorder level", existing?.min ?? 10, "number")}
      </div>
      {!existing && opening && (
        <div className="formPair">
          {input("Stock", "Opening stock", 0, "number")}
          {input("Expiry", "Expiry", undefined, "date")}
        </div>
      )}
      {!existing && !opening && (
        <small>
          {t(
            "New products start with no stock. Order stock through Purchasing.",
          )}
        </small>
      )}
      {current && admin && (
        <small>{t("Product details apply to both branches.")}</small>
      )}
      {error && (
        <p className="formError" role="alert">
          {error}
        </p>
      )}
      <button className="d-btn primary">
        {t(current ? "Save changes" : "Add product")}
      </button>
    </form>
  );
}
export function ImportProducts() {
  const { t, p, sample, today, store } = useDash();
  const [branch, choose] = useState<Branch>(p.scope === 1 ? 1 : 0);
  const [vendor, select] = useState(
    sample.suppliers.find((v) => v.active)?.name || "",
  );
  const [rows, set] = useState<Item[]>([]);
  const [error, fail] = useState("");
  const add = useItems();
  if (!vendor) return <p>{t("Add supplier")}</p>;
  async function parse(file?: File) {
    set([]);
    fail("");
    if (!file) return;
    if (file.size > 400000) {
      fail(t("Choose a CSV with up to 250 products."));
      return;
    }
    try {
      const result = Papa.parse<Record<string, string>>(await file.text(), {
        header: true,
        skipEmptyLines: "greedy",
        transform: (v) => v.trim(),
      });
      if (
        !result.data.length ||
        result.data.length > 250 ||
        result.errors.length ||
        columns.some((k) => !result.meta.fields?.includes(k))
      ) {
        fail(t("Use the template with 1–250 products."));
        return;
      }
      const goods = [...sample.products];
      const items: Item[] = [];
      for (const [i, item] of result.data.entries()) {
        const parsed = spec.safeParse(item);
        const prefix = t("Row") + " " + (i + 2) + " · ";
        if (!parsed.success || columns.some((c) => !item[c])) {
          fail(
            prefix +
              t("Check field") +
              " · " +
              (!parsed.success
                ? String(parsed.error.issues[0].path[0])
                : columns.find((c) => !item[c])),
          );
          return;
        }
        const problem =
          store && parsed.data.Stock > 0
            ? "Only an admin or manager can add starting stock."
            : check(parsed.data, goods, today);
        if (problem) {
          fail(prefix + t(problem));
          return;
        }
        items.push(parsed.data);
        goods.push(product(parsed.data));
      }
      set(items);
    } catch {
      fail(t("Could not read file"));
    }
  }
  return (
    <div className="d-form">
      <p>
        {t(
          "Import new products with opening stock. Use the exact column names and sample values in the template.",
        )}
      </p>
      <button
        className="textLink"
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
                  50,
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
      <Location
        branch={branch}
        choose={choose}
        vendor={vendor}
        select={select}
      />
      <label>
        {t("CSV file")}
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => parse(e.target.files?.[0])}
        />
      </label>
      {error && (
        <p role="alert" className="formError">
          {error}
        </p>
      )}
      {rows.length > 0 && (
        <>
          <strong>
            {t("Products")} · {rows.length}
          </strong>
          {rows.slice(0, 4).map((r) => (
            <div className="quickRow" key={r.Barcode}>
              {r.Name}
              <b>
                {r.Stock} × {r.Price} ETB
              </b>
            </div>
          ))}
        </>
      )}
      <button
        className="d-btn primary"
        disabled={!rows.length}
        onClick={() => add(rows, vendor, branch)}
      >
        {t("Import products")}
      </button>
    </div>
  );
}

// Creates a draft order, or reworks an existing draft when given its code.
export function PurchaseForm({ code }: { code?: string }) {
  const { sample, t, stock, goods, record, go, orderValue } = useDash();
  const draft = sample.orders.find(
    (o) => o.key === code && o.status === "Draft",
  );
  const [lines, set] = useState<
    { id: number; qty: number; unitPrice: number }[]
  >(
    draft?.lines.map((l) => ({
      id: l.id,
      qty: l.qty,
      unitPrice: l.unitPrice ?? goods(l.id).cost,
    })) ?? [],
  );
  const [vendor, select] = useState(
    draft?.vendor || sample.suppliers.find((v) => v.active)?.name || "",
  );
  if (code && !draft) return <p>{t("No matching records")}</p>;
  if (!vendor || !stock.length) return <p>{t("No matching records")}</p>;
  const options = [...new Set(stock.map((b) => b.id))].filter(
    (id) => goods(id).active && !lines.some((l) => l.id === id),
  );
  const order = {
    ...draft,
    key: draft?.key ?? "PO-" + crypto.randomUUID(),
    vendor,
    lines,
    branch: draft?.branch ?? stock[0].branch,
    status: "Draft",
  };
  return (
    <>
      <label className="d-form">
        {t("Supplier")}
        <select value={vendor} onChange={(e) => select(e.target.value)}>
          {sample.suppliers
            .filter((v) => v.active)
            .map((v) => (
              <option key={v.name}>{v.name}</option>
            ))}
        </select>
      </label>
      <form
        className="d-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const id = Number(data.get("id"));
          if (options.includes(id))
            set([
              ...lines,
              { id, qty: Number(data.get("qty")), unitPrice: goods(id).cost },
            ]);
        }}
      >
        <label>
          {t("Product")}
          <select name="id" required>
            {options.map((id) => (
              <option key={id} value={id}>
                {goods(id).name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Quantity")}
          <input
            type="number"
            required
            defaultValue={1}
            name="qty"
            min={1}
            max={99999}
          />
        </label>
        <button className="d-btn" disabled={!options.length}>
          <Plus size={15} />
          {t("Add item")}
        </button>
      </form>
      <div>
        {lines.map((l) => (
          <div className="quickRow orderLine" key={l.id}>
            <span>
              {goods(l.id).name}
              <small>
                × {format(l.unitPrice, true)} ETB ={" "}
                {format(l.qty * l.unitPrice, true)} ETB
              </small>
            </span>
            <input
              type="number"
              aria-label={t("Quantity") + " · " + goods(l.id).name}
              min={1}
              max={99999}
              required
              value={l.qty || ""}
              onChange={(e) =>
                set(
                  lines.map((v) =>
                    v.id === l.id
                      ? { ...v, qty: Math.trunc(Number(e.target.value)) }
                      : v,
                  ),
                )
              }
            />
            <button
              type="button"
              className="textLink"
              onClick={() => set(lines.filter((v) => v.id !== l.id))}
            >
              {t("Remove")}
            </button>
          </div>
        ))}
      </div>
      <button
        className="d-btn primary"
        disabled={
          !lines.length || lines.some((l) => !(l.qty >= 1 && l.qty <= 99999))
        }
        onClick={() => {
          record(
            {
              orders: draft
                ? sample.orders.map((o) => (o === draft ? order : o))
                : [order, ...sample.orders],
            },
            draft ? "Draft updated" : "Draft orders created",
            order.key,
            order.branch,
          );
          go("Purchasing", "Draft");
        }}
      >
        {t(draft ? "Save draft" : "Create draft")} ·{" "}
        {format(orderValue(order), true)} ETB
      </button>
    </>
  );
}
// Stock bought without a purchase order, such as a local cash purchase or a
// donation. Any active product can be received, including one new to the branch.
export function DirectReceipt() {
  const { sample, t, stock, goods, record, go, today } = useDash();
  const [vendor, select] = useState(
    sample.suppliers.find((v) => v.active)?.name || "",
  );
  const [reference, refer] = useState("");
  const [lines, set] = useState<Batch[]>([]);
  const [shelf, place] = useState("");
  const [id, pick] = useState(-1);
  const branch = (
    sample.actor.Branch === -1 ? 0 : sample.actor.Branch
  ) as Branch;
  const options = sample.products
    .map((_, i) => i)
    .filter((i) => goods(i).active && !lines.some((l) => l.id === i));
  if (!vendor || (!options.length && !lines.length))
    return <p>{t("No matching records")}</p>;
  const chosen = options.includes(id) ? id : options[0];
  const known = stock.find((b) => b.id === chosen && b.branch === branch);
  const total = lines.reduce((n, l) => n + l.qty * (l.cost ?? 0), 0);
  return (
    <>
      <div className="d-form">
        <label>
          {t("Supplier")}
          <select value={vendor} onChange={(e) => select(e.target.value)}>
            {sample.suppliers
              .filter((v) => v.active)
              .map((v) => (
                <option key={v.name}>{v.name}</option>
              ))}
          </select>
        </label>
        <label>
          {t("Receipt or invoice number")}
          <input
            required
            maxLength={60}
            value={reference}
            onChange={(e) => refer(e.target.value)}
          />
        </label>
      </div>
      {!!options.length && (
        <form
          className="d-form"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const days =
              (Date.parse(String(data.get("expiry"))) - Date.parse(today)) /
              86400000;
            set([
              ...lines,
              {
                key: "DR-" + crypto.randomUUID(),
                id: chosen,
                branch,
                qty: Number(data.get("qty")),
                cost: Math.round(Number(data.get("cost")) * 100),
                days,
                min: known?.min ?? 0,
                shelf: shelf.trim() || known?.shelf || "",
                vendor,
              },
            ]);
            place("");
            e.currentTarget.reset();
          }}
        >
          <label>
            {t("Product")}
            <select
              value={chosen}
              onChange={(e) => pick(Number(e.target.value))}
            >
              {options.map((i) => (
                <option key={i} value={i}>
                  {goods(i).name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("Quantity")}
            <input
              type="number"
              required
              defaultValue={1}
              name="qty"
              min={1}
              max={99999}
            />
          </label>
          <label>
            {t("Unit cost (ETB)")}
            <input
              key={chosen}
              type="number"
              required
              name="cost"
              min={0.01}
              max={1000000}
              step={0.01}
              defaultValue={(goods(chosen).cost / 100).toFixed(2)}
            />
          </label>
          <label>
            {t("Expiry")}
            <input
              type="date"
              required
              name="expiry"
              min={new Date(Date.parse(today) + 86400000)
                .toISOString()
                .slice(0, 10)}
            />
          </label>
          <label>
            {t("Shelf")}
            <input
              required={!known}
              maxLength={40}
              placeholder={known?.shelf}
              value={shelf}
              onChange={(e) => place(e.target.value)}
            />
          </label>
          <button className="d-btn">
            <Plus size={15} />
            {t("Add item")}
          </button>
        </form>
      )}
      <div>
        {lines.map((l) => (
          <div className="quickRow orderLine" key={l.key}>
            <span>
              {goods(l.id).name}
              <small>
                {l.qty} × {format(l.cost ?? 0, true)} ETB ={" "}
                {format(l.qty * (l.cost ?? 0), true)} ETB · {l.shelf}
              </small>
            </span>
            <button
              type="button"
              className="textLink"
              onClick={() => set(lines.filter((v) => v.key !== l.key))}
            >
              {t("Remove")}
            </button>
          </div>
        ))}
      </div>
      <button
        className="d-btn primary"
        disabled={!lines.length || !reference.trim()}
        onClick={() => {
          record(
            { stock: [...lines, ...sample.stock] },
            "Direct receipt",
            lines.map((l) => l.key).join(", "),
            branch,
            reference.trim(),
          );
          go("Inventory");
        }}
      >
        {t("Receive goods")} · {format(total, true)} ETB
      </button>
    </>
  );
}
