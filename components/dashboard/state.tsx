"use client";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";
import {
  accessible,
  branches,
  condition,
  withTotals,
  movers,
  account,
  type Role,
  type Branch,
  type Example,
  type Message,
} from "./data";
import { submit } from "./commands";
import { api } from "../api";
import { hydrateSites } from "../site-content";
import { amharic } from "./translation";
export type Screen = { name: string; key?: string };
export type Scope = Branch | -1;
const initial = {
  role: "Pharmacist" as Role,
  scope: 0 as Scope,
  am: false,
  ethiopian: true,
  period: 7,
  window: 90,
  collapsed: false,
};
type Prefs = typeof initial;
async function workspace() {
  const s = await api<Example>("workspace");
  branches.splice(0, branches.length, ...s.branches);
  hydrateSites(s.sites);
  return s;
}
function useStore(first: Example) {
  const [sample, replace] = useState(first);
  const today = sample.today;
  const [p, update] = useState(() => ({
    ...initial,
    role: first.actor.Role,
    scope: first.actor.Branch,
  }));
  const waiting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "Overview" });
  const [modal, show] = useState<Screen | null>(null);
  const [online, onlineNow] = useState(true);
  const [loaded, load] = useState(false);
  const [notice, notify] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const storage = "pharmacy-prefs-" + first.actor.ID;
  const prefs = (patch: Partial<Prefs>) => update((s) => ({ ...s, ...patch }));
  const toast = (message: string) => {
    notify(message);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => notify(""), 3200);
  };
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(storage) || "null");
      if (data)
        prefs({
          ...data,
          role: first.actor.Role,
          scope:
            first.actor.Branch === -1 && [-1, 0, 1].includes(data.scope)
              ? data.scope
              : first.actor.Branch,
        });
      else if (localStorage.getItem("gelead-language") === "am")
        prefs({ am: true });
    } catch {}
    const query = new URLSearchParams(location.search);
    const edit = query.get("edit");
    if (first.actor.Role === "System admin") {
      if (edit === "sites") setScreen({ name: "Pharmacy sites" });
      if (edit === "website")
        setScreen({
          name: "Landing page",
          key: query.get("pharmacy")
            ? "site:" + query.get("pharmacy")
            : undefined,
        });
      window.history.replaceState(window.history.state, "", location.pathname);
    }
    load(true);
    const sync = () => onlineNow(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [storage]);
  useEffect(() => {
    if (!loaded) return;
    document.documentElement.lang = p.am ? "am" : "en";
    try {
      localStorage.setItem(storage, JSON.stringify(p));
    } catch {
      notify("Changes stay in this tab");
    }
  }, [loaded, p, sample, storage]);
  const t = (message: string) =>
    p.am && Object.hasOwn(amharic, message) ? amharic[message] : message;
  const { role, scope } = p;
  const employee = sample.actor.Name;
  const manager = role === "Manager";
  const admin = role === "System admin";
  const supplier = role === "Supplier";
  const cashier = role === "Cashier";
  const counter = cashier || role === "Pharmacist";
  const store = role === "Store keeper";
  const nav = accessible[role];
  // Unread order messages from others. Polled so a new message shows up without
  // a reload; reading them changes no business data and needs no revision.
  const [messages, setMessages] = useState<Message[]>(first.messages ?? []);
  const seen = useRef(new Set((first.messages ?? []).map((m) => m.id)));
  const arrived = (list: Message[]) => {
    const fresh = list.filter((m) => !seen.current.has(m.id));
    list.forEach((m) => seen.current.add(m.id));
    setMessages(list);
    if (fresh.length)
      toast(
        t("New message") +
          " · " +
          fresh[0].by +
          ": " +
          (fresh[0].body.length > 60
            ? fresh[0].body.slice(0, 60) + "…"
            : fresh[0].body),
      );
  };
  useEffect(() => {
    if (!store && !supplier) return;
    const poll = () => {
      if (!document.hidden)
        api<Message[]>("messages")
          .then(arrived)
          .catch(() => {});
    };
    const timer = setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [store, supplier]);
  useEffect(() => {
    if (sample.messages) arrived(sample.messages);
  }, [sample]);
  const readMessages = (order: string) => {
    if (!messages.some((m) => m.order === order)) return;
    setMessages((list) => list.filter((m) => m.order !== order));
    // The message may be newer than the loaded orders, so refresh them too.
    api("messages", { order })
      .then(workspace)
      .then(replace)
      .catch(() => {});
  };
  // Forms call navigation immediately after record. Wait for a successful commit.
  const afterWrite = useRef<(() => void) | null>(null);
  const navigate = (fn: () => void) => {
    if (waiting.current) afterWrite.current = fn;
    else fn();
  };
  const flushEditor = useRef<null | (() => Promise<boolean>)>(null);
  const go = (target: string, key?: string) =>
    navigate(async () => {
      // Store keepers see batches under Stock counts, not a separate Inventory.
      const name =
        target === "Inventory" &&
        !nav.includes(target) &&
        nav.includes("Stock counts")
          ? "Stock counts"
          : target;
      if (flushEditor.current && !(await flushEditor.current())) return;
      show(null);
      setScreen({ name, key });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  const open = (name: string, key?: string) =>
    navigate(() => show({ name, key }));
  const close = () => navigate(() => show(null));
  const changeRole = async (next: Role) => {
    if (!sample.profiles || waiting.current) return;
    if (flushEditor.current && !(await flushEditor.current())) return;
    waiting.current = true;
    setBusy(true);
    try {
      await api("session", { role: next });
      location.assign(location.pathname);
    } catch (e) {
      toast((e as Error).message);
      waiting.current = false;
      setBusy(false);
    }
  };
  const reset = () => {
    update({ ...initial, role, scope: first.actor.Branch });
    go("Overview");
  };
  const record = async (
    change: Partial<Example>,
    action: string,
    key: string,
    branch: Branch,
    details?: string,
    amount?: number,
  ) => {
    if (waiting.current) return false;
    waiting.current = true;
    setBusy(true);
    let committed = false;
    try {
      await submit(sample, change, action, key, branch, details, amount);
      committed = true;
      const fresh = await workspace();
      if (
        fresh.actor.ID !== sample.actor.ID ||
        fresh.actor.Role !== role ||
        fresh.actor.Branch !== sample.actor.Branch
      ) {
        location.reload();
        return false;
      }
      replace(fresh);
      afterWrite.current?.();
      toast(t(action));
      return true;
    } catch (e) {
      if (committed) {
        location.reload();
        return false;
      }
      const msg = (e as Error).message;
      toast(msg);
      if (msg.includes("Data changed")) {
        show(null);
        const fresh = await workspace().catch(() => null);
        if (fresh && fresh.actor.ID === sample.actor.ID) replace(fresh);
        else location.reload();
      }
      return false;
    } finally {
      afterWrite.current = null;
      waiting.current = false;
      setBusy(false);
    }
  };
  const stats = useMemo(() => {
    const catalog = sample.products.map((v) => v.name);
    const customers = ["Walk-in", ...sample.clients.map((c) => c.name)];
    const goods = (id: number) => sample.products[id];
    const price = (id: number) => goods(id).price;
    const cost = (id: number) => goods(id).cost;
    const needsRx = (id: number) => goods(id).rx || goods(id).controlled;
    const vendors = sample.suppliers.map((v) => v.name);
    const orderValue = (o: Example["orders"][number]) =>
      o.lines.reduce((n, l) => n + (l.unitPrice ?? cost(l.id)) * l.qty, 0);
    const inScope = (r: { branch: Branch }) =>
      scope === -1 || r.branch === scope;
    const stock =
      admin || supplier || cashier
        ? []
        : withTotals(sample.stock.filter(inScope));
    const orders = sample.orders.filter(inScope);
    const tickets = sample.tickets.filter(inScope);
    const demand = sample.demand;
    const sales = sample.sales.filter(inScope);
    const accountSales = sales;
    const collections = sample.collections.filter(inScope);
    const recent = sales.filter((s) => s.ago < p.period);
    const days = Array.from({ length: p.period }, (_, i) => {
      const ago = p.period - i - 1,
        rows = sample.days.filter((r) => inScope(r) && r.ago === ago);
      const total = rows.reduce((n, r) => n + r.total, 0),
        profit = rows.reduce((n, r) => n + r.profit, 0);
      return {
        ago,
        total,
        profit,
        count: rows.reduce((n, r) => n + r.count, 0),
        margin: total ? (100 * profit) / total : 0,
        a: rows.find((r) => r.branch === 0)?.total || 0,
        b: rows.find((r) => r.branch === 1)?.total || 0,
      };
    });
    const alerts = stock.filter((b) => condition(b, p.window) !== "Available");
    const pending = tickets.filter((q) => q.status === "Pending");
    const near = stock.filter((b) => condition(b, p.window) === "Near expiry");
    return {
      catalog,
      goods,
      customers,
      price,
      cost,
      needsRx,
      vendors,
      orderValue,
      accounts: (name: string) =>
        (scope === sample.actor.Branch
          ? sample.accounts?.find((x) => x.name === name)
          : undefined) ?? account(name, accountSales, collections),
      collections,
      stock,
      demand,
      orders,
      tickets,
      pending,
      alerts,
      unread: alerts.filter((b) => !sample.read.includes(b.key)),
      near,
      sales,
      recent,
      days,
      top: movers(recent, catalog),
      now: days.at(-1)!,
      prev: days.at(-2)!,
    };
  }, [sample, p.period, p.window, scope, role]);
  return {
    loaded,
    p,
    t,
    prefs,
    today,
    sample,
    record,
    busy,
    flushEditor,
    screen,
    modal,
    online,
    notice,
    toast,
    messages,
    readMessages,
    nav,
    manager,
    store,
    admin,
    supplier,
    cashier,
    counter,
    employee,
    go,
    open,
    close,
    changeRole,
    reset,
    branch: scope === -1 ? "All branches" : branches[scope],
    ...stats,
  };
}
type Store = ReturnType<typeof useStore>;
const Context = createContext<Store | null>(null);
export const useDash = () => useContext(Context)!;
function Ready({
  first,
  children,
}: {
  first: Example;
  children: React.ReactNode;
}) {
  const value = useStore(first);
  return (
    <Context.Provider value={value}>
      <div
        style={{ display: "contents" }}
        inert={value.busy}
        aria-busy={value.busy}
      >
        {children}
      </div>
    </Context.Provider>
  );
}
export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const [first, set] = useState<Example>();
  const [error, fail] = useState("");
  useEffect(() => {
    let live = true;
    const channel = new BroadcastChannel("pharmacy-auth");
    channel.onmessage = () => location.replace("/signin");
    const check = () => {
      if (!document.hidden) api("me").catch(() => location.replace("/signin"));
    };
    const timer = setInterval(check, 240000);
    document.addEventListener("visibilitychange", check);
    async function start() {
      const q = new URLSearchParams(location.search);
      if (
        q.get("role") === "admin" ||
        ["website", "sites"].includes(q.get("edit") || "")
      )
        if ((await api<{ profiles: boolean }>("me")).profiles)
          await api("session", { role: "System admin" });
      const s = await workspace();
      if (live) set(s);
    }
    start().catch((e) => {
      if (live) fail(e.message);
    });
    return () => {
      live = false;
      channel.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  if (!first)
    return (
      <main style={{ padding: 32 }} aria-busy={!error}>
        {error ? (
          <div role="alert">
            {error} <button onClick={() => location.reload()}>Retry</button>
          </div>
        ) : (
          "Loading workspace…"
        )}
      </main>
    );
  return <Ready first={first}>{children}</Ready>;
}
