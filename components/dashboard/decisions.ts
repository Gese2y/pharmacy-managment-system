import {
  stamp,
  unitValue,
  type Ticket,
  type Example,
  type Sale,
  type Branch,
} from "./data";

type Outcome =
  { patch: Partial<Example>; details?: string } | { error: string };
export function decision(
  sample: Pick<Example, "stock" | "sales" | "products" | "orders">,
  r: Ticket,
  next: string,
): Outcome {
  if (
    (next === "Received" && r.status !== "In transit") ||
    (next === "In transit" && r.status !== "Approved") ||
    (["Approved", "Rejected"].includes(next) && r.status !== "Pending")
  )
    return { error: "Request already processed" };
  const batch = sample.stock.find(
    (b) => b.key === r.batch && b.id === r.id && b.branch === r.branch,
  );
  const product = sample.products[r.id];
  const blank = { patch: {} };
  if (next === "Rejected" || next === "Pending") return blank;
  if (r.type === "Refund" && r.receipt && next === "Approved") {
    const sale = sample.sales.find((s) => s.key === r.receipt);
    if (
      !sale ||
      sale.refundOf ||
      sample.sales.some((s) => s.refundOf === r.receipt)
    )
      return { error: "Refund already recorded" };
    const lines = sale.lines.map((l) => ({
      ...l,
      qty: -l.qty,
      balance: (sample.stock.find((b) => b.key === l.batch)?.qty || 0) + l.qty,
    }));
    const refund: Sale = {
      ...sale,
      key: "REF-" + r.key,
      refundOf: sale.key,
      lines,
      time: stamp().slice(0, 5),
      total: -sale.total,
      profit: -sale.profit,
      discount: -(sale.discount || 0),
      points: -(sale.points || 0),
      vat: -(sale.vat || 0),
      tenders: sale.tenders?.map((v) => ({ ...v, amount: -v.amount })),
    };
    const stock = sample.stock.map((b) => ({
      ...b,
      qty:
        b.qty +
        sale.lines
          .filter((l) => l.batch === b.key)
          .reduce((n, l) => n + l.qty, 0),
    }));
    return {
      patch: { sales: [refund, ...sample.sales], stock },
      details: sale.key + " · " + sale.total / 100 + " ETB",
    };
  }
  if (next === "Approved" && r.type === "Price change" && r.proposed) {
    return {
      patch: {
        products: sample.products.map((p, i) =>
          i === r.id ? { ...p, price: r.proposed! } : p,
        ),
      },
      details: product.price / 100 + " → " + r.proposed / 100 + " ETB",
    };
  }
  if (!batch) return blank;
  if (next === "Approved" && r.type === "Restock") {
    const order = {
      key: "PO-" + (3862 + sample.orders.length),
      branch: r.branch,
      vendor: batch.vendor,
      status: "Draft",
      lines: [{ id: r.id, qty: r.qty, unitPrice: product.cost }],
    };
    return { patch: { orders: [order, ...sample.orders] }, details: order.key };
  }
  if (next === "Received" && r.type === "Stock transfer") {
    const branch: Branch = r.branch === 0 ? 1 : 0;
    const transferred = {
      ...batch,
      branch,
      key: "TR-" + r.key,
      qty: r.qty,
      shelf:
        sample.stock.find((b) => b.branch === branch && b.id === r.id)?.shelf ||
        batch.shelf,
    };
    return {
      patch: { stock: [transferred, ...sample.stock] },
      details: transferred.key,
    };
  }
  const counting = next === "Approved" && r.type === "Stock count";
  const moving = r.type === "Stock transfer" && next === "In transit";
  if (counting && batch.qty !== r.countedFrom)
    return { error: "Stock changed. Reject this count and recount." };
  if (moving && batch.days <= 0) return { error: "Expired batch" };
  if (
    counting ||
    moving ||
    (next === "Approved" &&
      ["Write-off", "Return to supplier"].includes(r.type))
  ) {
    const qty = counting ? r.qty : batch.qty - r.qty;
    if (qty < 0) return { error: "Insufficient stock" };
    return {
      patch: {
        stock: sample.stock.map((b) =>
          b.key === batch.key ? { ...b, qty } : b,
        ),
      },
      details: batch.key + " · " + batch.qty + " → " + qty,
    };
  }
  return blank;
}
export const lineLabel = (s: Sale, names: string[]) =>
  s.lines
    .map(
      (l) =>
        (l.label || names[l.id]) +
        " × " +
        l.qty +
        " · " +
        (unitValue(l) * l.qty) / 100 +
        " ETB",
    )
    .join(", ");
