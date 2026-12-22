import { test } from "./database";
import { expect } from "@playwright/test";
import {
  condition,
  withTotals,
  type Example,
  type Role,
} from "../components/dashboard/data";

test("Stock transfers commit once, stale counts fail, and roles stay scoped", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  const workspace = async () =>
    (await (await request.get("/api/v1/workspace")).json()) as Example;
  async function login(role: Role) {
    const result = await request.post("/api/v1/session", {
      headers,
      data: { role },
    });
    expect(result.ok()).toBeTruthy();
    return workspace();
  }
  const post = (s: Example, action: string, key: string, ticket = {}) =>
    request.post("/api/v1/requests", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action,
        key,
        ticket,
      },
    });
  const store = await login("Store keeper");
  const batch = store.stock.find((b) => b.qty >= 2 && b.days > 0)!;
  const base = { batch: batch.key, id: batch.id, qty: 2 };
  expect(
    (
      await post(store, "Count submitted", "RQ-count", {
        ...base,
        type: "Stock count",
        countedFrom: batch.qty,
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await post(store, "Count submitted", "RQ-count", {
        ...base,
        type: "Stock count",
        countedFrom: batch.qty,
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await post(await workspace(), "Request created", "RQ-transfer", {
        ...base,
        type: "Stock transfer",
      })
    ).status(),
  ).toBe(200);
  expect(
    (await post(await workspace(), "Approved", "RQ-transfer")).status(),
  ).toBe(403);
  expect(
    (await post(await login("Manager"), "Approved", "RQ-transfer")).status(),
  ).toBe(200);
  expect(
    (
      await post(await login("Store keeper"), "In transit", "RQ-transfer")
    ).status(),
  ).toBe(200);
  const dispatched = await workspace();
  expect(dispatched.stock.find((b) => b.key === batch.key)?.qty).toBe(
    batch.qty - 2,
  );
  expect((await post(dispatched, "Received", "RQ-transfer")).status()).toBe(
    200,
  );
  expect(
    (await post(await workspace(), "Received", "RQ-transfer")).status(),
  ).toBe(403);
  const manager = await login("Manager");
  expect(manager.stock.find((b) => b.key === "TR-RQ-transfer")).toMatchObject({
    qty: 2,
    branch: 1,
    id: batch.id,
  });
  expect((await post(manager, "Approved", "RQ-count")).status()).toBe(409);
  const supplier = await login("Supplier");
  expect(
    supplier.orders.every(
      (o) => o.vendor === supplier.actor.Area && o.status !== "Draft",
    ),
  ).toBeTruthy();
  expect(supplier.sales).toHaveLength(0);
  expect(supplier.clients).toHaveLength(0);
  expect((await request.get("/api/v1/backup")).status()).toBe(403);
});
test("Concurrent sales use server prices, reject stale versions and refund exactly once", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  const login = async (role: Role) => {
    await request.post("/api/v1/session", { headers, data: { role } });
    return workspace();
  };
  const workspace = async () =>
    (await (await request.get("/api/v1/workspace")).json()) as Example;
  const ph = await login("Pharmacist");
  const command = (
    s: Example,
    resource: string,
    action: string,
    key: string,
    fields = {},
  ) =>
    request.post("/api/v1/" + resource, {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action,
        key,
        ...fields,
      },
    });
  const total = ph.products[0].price;
  const sale = {
    customer: "Walk-in",
    method: "Cash",
    total,
    lines: [{ id: 0, qty: 1, unitPrice: 0, batch: "invalid" }],
    tenders: [{ method: "Cash", amount: total }],
  };
  const responses = await Promise.all(
    ["SL-a", "SL-b"].map((key) =>
      command(ph, "sales", "Sale recorded", key, { sale }),
    ),
  );
  expect(responses.map((r) => r.status()).sort()).toEqual([200, 409]);
  const posted = await workspace();
  const receipt = posted.sales.find((s) => s.key.startsWith("SL-"))!;
  expect(receipt.lines[0].unitPrice).toBe(total);
  const batch = receipt.lines[0].batch;
  const original = ph.stock.find((b) => b.key === batch)!;
  expect(posted.stock.find((b) => b.key === batch)?.qty).toBe(original.qty - 1);
  const ticket = { type: "Refund", receipt: receipt.key, qty: 1, id: 0 };
  expect(
    (
      await command(posted, "requests", "Request created", "RQ-reverse", {
        ticket,
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await command(
        await login("Manager"),
        "requests",
        "Approved",
        "RQ-reverse",
      )
    ).status(),
  ).toBe(200);
  const result = await workspace();
  expect(result.sales.find((s) => s.refundOf === receipt.key)?.total).toBe(
    -total,
  );
  expect(result.stock.find((b) => b.key === batch)?.qty).toBe(original.qty);
  expect(
    (await command(result, "requests", "Approved", "RQ-reverse")).status(),
  ).toBe(403);
});

test("Goods can only be received against a confirmed purchase order", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  expect(
    (
      await request.post("/api/v1/session", {
        headers,
        data: { role: "Store keeper" },
      })
    ).ok(),
  ).toBeTruthy();
  const store = (await (
    await request.get("/api/v1/workspace")
  ).json()) as Example;
  const batch = store.stock.find((b) => b.branch === 0 && b.days > 0)!;
  const key = "GR-" + crypto.randomUUID();
  const received = await request.post("/api/v1/receiving", {
    headers,
    data: {
      actorID: store.actor.ID,
      branch: 0,
      revision: store.revision,
      action: "Goods received",
      key,
      orders: [],
      stock: [{ ...batch, key, qty: 25, days: 365 }],
    },
  });
  expect(received.status()).toBe(422);
  const after = (await (
    await request.get("/api/v1/workspace")
  ).json()) as Example;
  expect(after.stock.some((b) => b.key === key)).toBeFalsy();
});

test("Only an admin or manager can add starting stock with a new product", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const add = (s: Example, name: string, qty: number) => {
    const id = s.products.length;
    const tag = crypto.randomUUID().slice(0, 8);
    return request.post("/api/v1/products", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action: "Product added",
        key: name,
        index: id,
        products: [
          {
            name: name + " " + tag,
            category: "Test",
            codes: ["T" + tag],
            price: 1000,
            cost: 500,
            rx: false,
            controlled: false,
            pack: 1,
            tax: 0,
            active: true,
          },
        ],
        stock: [
          {
            key: "IN-" + tag,
            id,
            branch: 0,
            vendor: s.suppliers.find((v) => v.active)!.name,
            qty,
            shelf: "T1",
            min: 5,
            days: 365,
          },
        ],
      },
    });
  };
  const keeper = await login("Store keeper");
  expect((await add(keeper, "Keeper stock", 40)).status()).toBe(403);
  expect(
    (await add(await login("Store keeper"), "Keeper empty", 0)).ok(),
  ).toBeTruthy();
  const manager = await login("Manager");
  expect((await add(manager, "Manager stock", 40)).ok()).toBeTruthy();
  const after = await login("Manager");
  const batch = after.stock.find((b) =>
    after.products[b.id]?.name.startsWith("Manager stock"),
  );
  expect(batch?.qty).toBe(40);
});

test("A supplier can quote line prices until confirming, and receiving sets the product cost", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const send = (s: Example, action: string, key: string, order: object) =>
    request.post("/api/v1/orders", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action,
        key,
        orders: [order],
      },
    });
  const vendor = (await login("Supplier")).actor.Area;
  const key = "PO-" + crypto.randomUUID();
  const keeper = await login("Store keeper");
  const id = keeper.products.findIndex((p) => p.active);
  const base = { key, vendor, status: "Draft", eta: "", invoice: "" };
  expect(
    (
      await send(keeper, "Draft orders created", key, {
        ...base,
        lines: [{ id, qty: 12 }],
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await send(await login("Store keeper"), "Sent", key, base)).ok(),
  ).toBeTruthy();
  const quote = (s: Example, unitPrice: number) =>
    send(s, "Delivery updated", key, {
      ...base,
      invoice: "INV-Q",
      lines: [{ id, qty: 12, unitPrice }],
    });
  expect((await quote(await login("Supplier"), 4321)).ok()).toBeTruthy();
  const quoted = await login("Store keeper");
  expect(quoted.orders.find((o) => o.key === key)?.lines[0].unitPrice).toBe(
    4321,
  );
  expect(
    (await send(await login("Supplier"), "Confirmed", key, base)).ok(),
  ).toBeTruthy();
  expect((await quote(await login("Supplier"), 5000)).status()).toBe(422);
  expect((await quote(await login("Store keeper"), 5000)).status()).toBe(422);
  const locked = await login("Store keeper");
  expect(locked.orders.find((o) => o.key === key)?.lines[0].unitPrice).toBe(
    4321,
  );
  const batch = "GR-" + crypto.randomUUID();
  const received = await request.post("/api/v1/receiving", {
    headers,
    data: {
      actorID: locked.actor.ID,
      branch: 0,
      revision: locked.revision,
      action: "Goods received",
      key: batch,
      orders: [{ ...base, status: "Confirmed" }],
      stock: [
        {
          key: batch,
          id,
          branch: 0,
          vendor,
          qty: 12,
          days: 365,
          min: 5,
          shelf: "R1",
        },
      ],
    },
  });
  expect(received.ok()).toBeTruthy();
  expect((await login("Store keeper")).products[id].cost).toBe(4321);
});

test("Store keepers can edit draft orders until they are sent", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const send = (s: Example, action: string, order: object) =>
    request.post("/api/v1/orders", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action,
        key: key,
        orders: [order],
      },
    });
  const key = "PO-" + crypto.randomUUID();
  const keeper = await login("Store keeper");
  const [a, b] = keeper.products.flatMap((p, i) => (p.active ? [i] : []));
  const [first, second] = keeper.suppliers.filter((v) => v.active);
  const base = { key, status: "Draft", eta: "", invoice: "" };
  expect(
    (
      await send(keeper, "Draft orders created", {
        ...base,
        vendor: first.name,
        lines: [{ id: a, qty: 4 }],
      })
    ).ok(),
  ).toBeTruthy();
  const edit = {
    ...base,
    vendor: second.name,
    lines: [
      { id: a, qty: 9 },
      { id: b, qty: 2 },
    ],
  };
  expect(
    (await send(await login("Store keeper"), "Draft updated", edit)).ok(),
  ).toBeTruthy();
  const edited = (await login("Store keeper")).orders.find(
    (o) => o.key === key,
  )!;
  expect(edited.vendor).toBe(second.name);
  expect(edited.lines.map((l) => [l.id, l.qty]).sort()).toEqual(
    [
      [a, 9],
      [b, 2],
    ].sort(),
  );
  expect(
    (await send(await login("Manager"), "Draft updated", edit)).status(),
  ).toBe(403);
  expect(
    (
      await send(await login("Store keeper"), "Sent", {
        ...base,
        vendor: second.name,
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await send(await login("Store keeper"), "Draft updated", {
        ...edit,
        lines: [{ id: a, qty: 1 }],
      })
    ).status(),
  ).toBe(422);
  const sent = (await login("Store keeper")).orders.find((o) => o.key === key)!;
  expect(sent.lines).toHaveLength(2);
});

test("Suppliers propose shortages for approval, chat on orders and deliveries can be partial", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const key = "PO-" + crypto.randomUUID();
  const send = (
    s: Example,
    action: string,
    order: object,
    extra: object = {},
    resource = "orders",
  ) =>
    request.post("/api/v1/" + resource, {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action,
        key,
        orders: [order],
        ...extra,
      },
    });
  const order = async (role: Role) =>
    (await login(role)).orders.find((o) => o.key === key)!;
  const vendor = (await login("Supplier")).actor.Area;
  const keeper = await login("Store keeper");
  const [a, b] = keeper.products.flatMap((p, i) => (p.active ? [i] : []));
  const base = { key, vendor, status: "Draft", eta: "", invoice: "" };
  expect(
    (
      await send(keeper, "Draft orders created", {
        ...base,
        lines: [
          { id: a, qty: 10 },
          { id: b, qty: 5 },
        ],
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await send(await login("Store keeper"), "Sent", base)).ok(),
  ).toBeTruthy();
  const propose = async (qa: number, qb: number) => {
    const o = await order("Supplier");
    const qty = (id: number) => (id === a ? qa : qb);
    return send(await login("Supplier"), "Delivery updated", {
      ...base,
      lines: o.lines.map((l) => ({ ...l, proposed: qty(l.id) })),
    });
  };
  expect((await propose(6, 0)).ok()).toBeTruthy();
  expect(
    (await send(await login("Supplier"), "Confirmed", base)).status(),
  ).toBe(422);
  expect(
    (await send(await login("Store keeper"), "Changes rejected", base)).ok(),
  ).toBeTruthy();
  expect(
    (await order("Store keeper")).lines.every((l) => l.proposed == null),
  ).toBeTruthy();
  expect((await propose(6, 0)).ok()).toBeTruthy();
  expect(
    (await send(await login("Store keeper"), "Changes approved", base)).ok(),
  ).toBeTruthy();
  const approved = await order("Store keeper");
  expect(approved.lines.map((l) => [l.id, l.qty])).toEqual([[a, 6]]);

  const note = async (role: Role, body: string) =>
    send(await login(role), "Note added", base, { details: body });
  const first = await note("Store keeper", "Can you send the rest next week?");
  expect(first.ok()).toBeTruthy();
  expect((await note("Supplier", "Yes, on Monday.")).ok()).toBeTruthy();
  expect((await note("Manager", "Hello")).status()).toBe(403);
  const notes = (await order("Supplier")).notes!;
  // Each proposal also posted an automatic "Updated the order" message.
  const automatic = notes.filter((n) =>
    /^(Updated the order:|Approved the changes|Rejected the changes)/.test(
      n.body,
    ),
  );
  // Two proposals, then the rejection and the approval.
  expect(automatic.map((n) => n.body.split(":")[0])).toEqual([
    "Updated the order",
    "Rejected the changes",
    "Updated the order",
    "Approved the changes",
  ]);
  expect(
    notes.filter((n) => !automatic.includes(n)).map((n) => n.body),
  ).toEqual(["Can you send the rest next week?", "Yes, on Monday."]);

  expect(
    (await send(await login("Supplier"), "Confirmed", base)).ok(),
  ).toBeTruthy();
  const receive = async (qty: number) => {
    const s = await login("Store keeper");
    const batch = "GR-" + crypto.randomUUID();
    return send(
      s,
      "Goods received",
      { ...base, status: "Confirmed" },
      {
        key: batch,
        stock: [
          {
            key: batch,
            id: a,
            branch: 0,
            vendor,
            qty,
            days: 365,
            min: 5,
            shelf: "R1",
          },
        ],
      },
      "receiving",
    );
  };
  expect((await receive(4)).ok()).toBeTruthy();
  const partial = await order("Store keeper");
  expect(partial.status).toBe("Partially received");
  expect(partial.lines[0].received).toBe(4);
  expect((await receive(3)).status()).toBe(422);
  expect(
    (await send(await login("Store keeper"), "Remainder closed", base)).ok(),
  ).toBeTruthy();
  expect((await order("Store keeper")).status).toBe("Received");
  expect((await receive(2)).status()).toBe(422);
});

test("Order messages are unread for the other side until the order is opened", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const unread = async () =>
    (await (await request.get("/api/v1/messages")).json()) as {
      order: string;
      by: string;
      body: string;
    }[];
  const key = "PO-" + crypto.randomUUID();
  const send = (s: Example, action: string, order: object, extra = {}) =>
    request.post("/api/v1/orders", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action,
        key,
        orders: [order],
        ...extra,
      },
    });
  const supplier = await login("Supplier");
  const vendor = supplier.actor.Area;
  const keeper = await login("Store keeper");
  const id = keeper.products.findIndex((p) => p.active);
  const base = { key, vendor, status: "Draft", eta: "", invoice: "" };
  await send(keeper, "Draft orders created", {
    ...base,
    lines: [{ id, qty: 3 }],
  });
  await send(await login("Store keeper"), "Sent", base);
  expect(
    (
      await send(await login("Supplier"), "Note added", base, {
        details: "Only 2 left.",
      })
    ).ok(),
  ).toBeTruthy();
  expect((await unread()).some((m) => m.order === key)).toBeFalsy();
  const before = await login("Store keeper");
  const mine = (await unread()).filter((m) => m.order === key);
  expect(mine.map((m) => [m.by, m.body])).toEqual([
    [supplier.actor.Name, "Only 2 left."],
  ]);
  expect(
    (
      await request.post("/api/v1/messages", {
        headers,
        data: { order: key },
      })
    ).ok(),
  ).toBeTruthy();
  expect((await unread()).some((m) => m.order === key)).toBeFalsy();
  const after = await login("Store keeper");
  expect(after.revision).toBe(before.revision);
  expect(after.messages?.some((m) => m.order === key)).toBeFalsy();
  await send(after, "Note added", base, { details: "Fine, send 2." });
  expect((await unread()).some((m) => m.order === key)).toBeFalsy();
  await login("Supplier");
  expect((await unread()).map((m) => m.body)).toContain("Fine, send 2.");
  await login("Cashier");
  expect(
    (
      await request.post("/api/v1/messages", {
        headers,
        data: { order: key },
      })
    ).status(),
  ).toBe(403);
});

test("A supplier's price and quantity changes notify the store keeper once", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const unread = async () =>
    (
      (await (await request.get("/api/v1/messages")).json()) as {
        order: string;
        body: string;
      }[]
    ).filter((m) => m.order === key);
  const key = "PO-" + crypto.randomUUID();
  const send = (s: Example, action: string, order: object) =>
    request.post("/api/v1/orders", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action,
        key,
        orders: [order],
      },
    });
  const vendor = (await login("Supplier")).actor.Area;
  const keeper = await login("Store keeper");
  const [a, b] = keeper.products.flatMap((p, i) => (p.active ? [i] : []));
  const base = { key, vendor, status: "Draft", eta: "", invoice: "" };
  await send(keeper, "Draft orders created", {
    ...base,
    lines: [
      { id: a, qty: 10 },
      { id: b, qty: 5 },
    ],
  });
  await send(await login("Store keeper"), "Sent", base);
  const update = async () => {
    const s = await login("Supplier");
    const o = s.orders.find((o) => o.key === key)!;
    return send(s, "Delivery updated", {
      ...base,
      lines: o.lines.map((l) =>
        l.id === a
          ? { ...l, unitPrice: 9999, proposed: 10 }
          : { ...l, proposed: 0 },
      ),
    });
  };
  expect((await update()).ok()).toBeTruthy();
  await login("Store keeper");
  const [note] = await unread();
  expect(note.body).toContain("Updated the order:");
  expect(note.body).toContain(keeper.products[a].name + " price");
  expect(note.body).toContain("→ 99.99 ETB");
  expect(note.body).toContain(
    keeper.products[b].name + " unavailable (ordered 5)",
  );
  expect((await update()).ok()).toBeTruthy();
  await login("Store keeper");
  expect(await unread()).toHaveLength(1);
});

test("Only a store keeper can receive stock without an order, with a reference and cost", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const receive = (s: Example, details: string, cost: number) => {
    const key = "DR-" + crypto.randomUUID();
    const id = s.products.findIndex((p) => p.active);
    return request.post("/api/v1/receiving", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action: "Direct receipt",
        key,
        details,
        orders: [],
        stock: [
          {
            key,
            id,
            branch: 0,
            qty: 6,
            days: 400,
            min: 0,
            shelf: "B1",
            vendor: s.suppliers.find((v) => v.active)!.name,
            cost,
          },
        ],
      },
    });
  };
  expect((await receive(await login("Manager"), "INV-1", 900)).status()).toBe(
    403,
  );
  const store = await login("Store keeper");
  expect((await receive(store, " ", 900)).status()).toBe(422);
  expect((await receive(store, "INV-1", 0)).status()).toBe(422);
  expect((await receive(store, "INV-1", 900)).status()).toBe(200);
  const after = (await (
    await request.get("/api/v1/workspace")
  ).json()) as Example;
  const id = after.products.findIndex((p) => p.active);
  expect(after.products[id].cost).toBe(900);
  expect(after.stock.filter((b) => b.key.startsWith("DR-"))).toHaveLength(1);
});

test("Low stock uses the product total at or below its minimum", () => {
  const batch = {
    id: 1,
    branch: 0 as const,
    days: 300,
    shelf: "A",
    vendor: "V",
  };
  const level = (qtys: number[], min: number) =>
    condition(
      withTotals(
        qtys.map((qty, i) => ({ ...batch, key: "B" + i, qty, min })),
      )[0],
      90,
    );
  expect(level([8, 12], 20)).toBe("Low stock");
  expect(level([8, 13], 20)).toBe("Available");
  expect(level([20], 20)).toBe("Low stock");
  expect(level([21], 20)).toBe("Available");
  expect(level([0], 20)).toBe("Out of stock");
  expect(level([3], 0)).toBe("Available");
});

test("Admins, managers and store keepers set selling prices; only the admin changes cost", async ({
  request,
}) => {
  const headers = {
    "X-Pharmacy": "1",
    Origin: new URL(process.env.BASE_URL || "http://127.0.0.1:3097").origin,
  };
  async function login(role: Role) {
    expect(
      (await request.post("/api/v1/session", { headers, data: { role } })).ok(),
    ).toBeTruthy();
    return (await (await request.get("/api/v1/workspace")).json()) as Example;
  }
  const update = (
    s: Example,
    change: { price?: number; cost?: number },
    min?: number,
  ) => {
    const index = s.products.findIndex((p) => p.active);
    const batch = s.stock.find((b) => b.id === index && b.branch === 0)!;
    const { onHand, lead, minimum, ...plain } = batch;
    (void onHand, lead, minimum);
    return request.post("/api/v1/products", {
      headers,
      data: {
        actorID: s.actor.ID,
        branch: 0,
        revision: s.revision,
        action: "Product updated",
        key: s.products[index].name,
        index,
        products: [{ ...s.products[index], ...change }],
        stock: [{ ...plain, min: min ?? plain.min }],
      },
    });
  };
  const price = async () =>
    (await login("Manager")).products.find((p) => p.active)!.price;
  expect(
    (await update(await login("Manager"), { price: 4321 })).ok(),
  ).toBeTruthy();
  expect(await price()).toBe(4321);
  expect(
    (await update(await login("Store keeper"), { price: 5555 })).ok(),
  ).toBeTruthy();
  expect(await price()).toBe(5555);
  // Store keepers also set the minimum of a product that has stock.
  expect((await update(await login("Store keeper"), {}, 77)).ok()).toBeTruthy();
  const after = await login("Store keeper");
  const index = after.products.findIndex((p) => p.active);
  expect(
    after.stock
      .filter((b) => b.id === index && b.branch === 0)
      .every((b) => b.min === 77),
  ).toBeTruthy();
  expect(
    (await update(await login("Store keeper"), { cost: 1 })).status(),
  ).toBe(403);
  expect((await update(await login("Pharmacist"), { price: 1 })).status()).toBe(
    403,
  );
});
