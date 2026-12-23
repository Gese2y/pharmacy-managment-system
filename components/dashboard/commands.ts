import { api } from "../api";
import type { Batch, Branch, Example } from "./data";
// Drop the display-only totals withTotals adds; the API rejects unknown fields.
const plain = (b?: Batch) => {
  if (!b) return b;
  const { onHand, lead, minimum, ...batch } = b;
  return batch;
};
const receiving = ["Goods received", "Direct receipt"];
// Accept the existing forms' immutable patches, sending only the intended changes.
export function submit(
  sample: Example,
  v: Partial<Example>,
  action: string,
  key: string,
  branch: Branch,
  details?: string,
  amount?: number,
) {
  const send = (resource: string, values: object = {}) =>
    api<boolean>(resource, {
      action,
      key,
      branch: sample.actor.Branch === -1 ? branch : sample.actor.Branch,
      revision: sample.revision,
      actorID: sample.actor.ID,
      ...values,
    });
  if (v.tickets) {
    const row = v.tickets.find((x) => x.key === key)!;
    const { branch, by, ...ticket } = row;
    return send("requests", { ticket });
  }
  if (v.sales) {
    const {
      customer,
      method,
      rx,
      prescriber,
      reviewed,
      lines,
      tenders,
      total,
      discount,
    } = v.sales[0];
    return send("sales", {
      sale: {
        customer,
        method,
        rx,
        prescriber,
        reviewed,
        lines: lines.map(({ id, qty }) => ({ id, qty })),
        tenders,
        total,
        discount,
      },
    });
  }
  if (v.products) {
    const index = v.products.findIndex((x, i) => sample.products[i] !== x);
    const products = v.products.filter((x, i) => sample.products[i] !== x);
    const stock = products.map((_, i) =>
      plain(v.stock?.find((x) => x.branch === branch && x.id === index + i)),
    );
    return send("products", { index, products, stock });
  }
  if (v.orders || action === "Direct receipt")
    return send(receiving.includes(action) ? "receiving" : "orders", {
      orders: (v.orders ?? [])
        .filter((x) => !sample.orders.includes(x))
        .map(({ branch, notes, ...order }) => order),
      stock: v.stock?.filter((x) => !sample.stock.includes(x)).map(plain),
      ...(details ? { details } : {}),
    });
  if (v.staff) {
    const i = v.staff.findIndex((x, i) => sample.staff[i] !== x);
    return send("staff", { staff: { ...v.staff[i], id: sample.staff[i]?.id } });
  }
  if (v.clients) {
    const { lastReminder, ...customer } = v.clients.find(
      (x) => !sample.clients.includes(x),
    )!;
    return send("customers", { customer });
  }
  if (v.suppliers)
    return send("suppliers", {
      vendor: v.suppliers.find((x) => !sample.suppliers.includes(x)),
    });
  if (v.collections) {
    const { time, branch, ...payment } = v.collections[0];
    return send("collections", { payment });
  }
  if (v.queue) {
    const { time, wait, ...rx } = v.queue.find((x) => x.key === key)!;
    return send("prescriptions", { rx });
  }
  if (v.drawer) return send("drawer", { amount });
  if (v.read) return send("alerts", { read: v.read });
  if (v.rules) {
    const { configured, ...rules } = v.rules;
    return send("settings", { rules });
  }
  if (action === "Restore backup") return send("restore");
  if (action === "Create backup" || action === "Replace backup")
    return send("backup");
  // The site editor persists its own independently versioned document.
  return Promise.resolve(true);
}
