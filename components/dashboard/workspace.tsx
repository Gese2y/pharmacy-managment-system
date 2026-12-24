"use client";
import { logout } from "../api";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  PanelsTopLeft,
  DatabaseBackup,
  PackagePlus,
  LayoutDashboard,
  ChartNoAxesCombined,
  UsersRound,
  FileCheck2,
  Package,
  CalendarDays,
  Wallet,
  ClipboardList,
  ArrowLeftRight,
  PanelLeft,
  Globe2,
  Search,
  ShoppingBag,
  Bell,
  Menu,
  Settings2,
  Store,
  ChevronDown,
  ArrowDownToLine,
  ClipboardCheck,
  Boxes,
  ContactRound,
  History,
  ScanLine,
  CornerUpLeft,
  Truck,
  ShoppingCart,
  BookOpen,
  Check,
  ArrowUpRight,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";
import { Mark } from "../base";
import { Seal } from "../blue";
import { Skyline } from "./art";
import { useDash, type Scope } from "./state";
import { branches, dayLabel, roles } from "./data";
import { Counter } from "./counter";
import { Home } from "./home";
import { Work, Overlay } from "./work";
import { purchasingPages } from "./purchasing";
import { productPages } from "./products";
const icons: Record<string, LucideIcon> = {
  Overview: LayoutDashboard,
  "Landing page": Globe2,
  "Pharmacy sites": PanelsTopLeft,
  Backups: DatabaseBackup,
  Products: PackagePlus,
  Sales: ShoppingBag,
  Inventory: Package,
  Purchasing: ShoppingCart,
  Customers: UsersRound,
  Suppliers: Truck,
  Requests: ClipboardCheck,
  Reports: ChartNoAxesCombined,
  Alerts: Bell,
  Settings: Settings2,
  Users: ContactRound,
  Branches: Store,
  "Audit log": History,
  "Point of sale": ScanLine,
  Prescriptions: FileCheck2,
  Register: BookOpen,
  "Cash drawer": Wallet,
  Returns: CornerUpLeft,
  "Stock counts": ClipboardList,
  Transfers: ArrowLeftRight,
};
function Logo() {
  return (
    <Link className="brand" href="/" aria-label="Gelead Pharmacy">
      <Mark />
      <span>
        Gelead<small>Pharmacy</small>
      </span>
    </Link>
  );
}
export function Nav() {
  const {
    nav,
    go,
    screen,
    t,
    pending,
    unread,
    supplier,
    store,
    admin,
    p,
    sample,
    messages,
  } = useDash();
  return (
    <nav aria-label={t("Workspace")}>
      {nav.map((name, i) => {
        const Icon = icons[name] || Boxes;
        const count =
          name === "Prescriptions"
            ? sample.queue.length
            : name === "Requests" && p.role !== "Pharmacist"
              ? pending.length
              : name === "Alerts" && p.role !== "Pharmacist"
                ? unread.length + messages.length
                : 0;
        return (
          <div key={name}>
            {(i === 0 || (!supplier && !admin && i === (store ? 2 : 4))) && (
              <p>{t(i === 0 ? "Workspace" : "Management")}</p>
            )}
            <button
              onClick={() => go(name)}
              aria-current={screen.name === name ? "page" : undefined}
              title={t(name)}
            >
              <Icon />
              <span>{t(name === "Register" ? "Drug register" : name)}</span>
              {count > 0 && <b>{count}</b>}
            </button>
          </div>
        );
      })}
    </nav>
  );
}
export function BranchFilter() {
  const { loaded, p, t, prefs, branch, manager, admin, supplier } = useDash();
  return supplier ? null : (
    <label className="d-btn scope">
      <Store size={17} />
      {t(branch)}
      {(manager || admin) && (
        <>
          <ChevronDown size={15} />
          <select
            disabled={!loaded}
            aria-label={t("Branch")}
            value={p.scope}
            onChange={(e) => prefs({ scope: Number(e.target.value) as Scope })}
          >
            {["All branches", ...branches].map((v, i) => (
              <option key={v} value={i - 1}>
                {t(v)}
              </option>
            ))}
          </select>
        </>
      )}
    </label>
  );
}
export function Dates() {
  const { p, today } = useDash();
  return (
    <div className="dashDates">
      <CalendarDays size={15} />
      {dayLabel(today, 0, p.am, false, true)}
      {p.ethiopian && (
        <>
          <i />
          {dayLabel(today, 0, p.am, true, true)}
        </>
      )}
    </div>
  );
}
function Head({ second }: { second: boolean }) {
  const {
    open,
    p,
    prefs,
    employee,
    t,
    online,
    nav,
    unread,
    go,
    admin,
    supplier,
    messages,
  } = useDash();
  const [profile, toggle] = useState(false);
  useEffect(() => {
    if (!profile) return;
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest(".profile")) toggle(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") toggle(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [profile]);
  const { changeRole, sample, branch, screen } = useDash();
  return (
    <header className="dashHead">
      <button
        className="d-icon d-menu"
        aria-label={t("Menu")}
        onClick={() => open("Menu")}
      >
        <Menu />
      </button>
      <div className="d-mobile-logo">
        <Logo />
      </div>
      <button
        className="d-icon d-collapse"
        onClick={() => prefs({ collapsed: !p.collapsed })}
        aria-label={t("Toggle sidebar")}
        aria-expanded={!p.collapsed}
      >
        <PanelLeft />
      </button>
      {p.role === "Pharmacist" && !second && screen.name === "Overview" ? (
        <div className="postName">
          <Store size={18} />
          {t(branch)}
          <i className={online ? "" : "offline"} />
          {t(online ? "Online" : "Offline")}
        </div>
      ) : (
        <button
          className="d-search"
          onClick={() => open("Search")}
          aria-label={t("Search")}
        >
          <Search size={18} />
          <span>
            {t(
              supplier || admin
                ? "Search tools"
                : "Search products, receipts, tools",
            )}
          </span>
          <kbd>⌘ K</kbd>
        </button>
      )}
      <div className="headEnd">
        <div className="layoutSwitch" aria-label={t("Design")}>
          <small>{t("Staff")}</small>
          <span>{t("Design")}</span>
          {[1, 2].map((i) => (
            <Link
              href={i === 1 ? "/dashboard" : "/dashboard/2"}
              key={i}
              aria-current={second === (i === 2) ? "page" : undefined}
              onClick={() => go("Overview")}
              aria-label={t("Design") + " " + i}
            >
              0{i}
            </Link>
          ))}
        </div>
        <button
          className="d-lang"
          aria-label={t("Language")}
          onClick={() => prefs({ am: !p.am })}
        >
          <Globe2 size={17} />
          {p.am ? "አማ" : "EN"}
        </button>
        {nav.includes("Alerts") && (
          <button
            className="d-icon bell"
            aria-label={
              t("Alerts") +
              (messages.length
                ? " · " + messages.length + " " + t("New message")
                : "")
            }
            onClick={() => go("Alerts")}
          >
            <Bell />
            {!!(unread.length || messages.length) && <i />}
          </button>
        )}
        <div className="profile">
          <button
            className="who"
            aria-label={t("Switch role")}
            aria-expanded={profile}

            onClick={() => toggle(!profile)}
          >
            <span className="avatar">
              {p.role === "Manager" || p.role === "Pharmacist" ? (
                <img src="/images/witness.webp" alt="" />
              ) : (
                employee.split(" ").map((w) => w[0])
              )}
              <i className={online ? "" : "offline"} />
            </span>
            <span>
              {employee}
              <small>
                {t(p.role)} · {t("Staff")}
              </small>
            </span>
            <ChevronDown size={15} />
          </button>
          {profile && (
            <div className="roleList">
              {sample.profiles && (
                <>
                  <strong>{t("Preview as")}</strong>
                  {roles.map((r) => (
                    <button
                      key={r}
                      onClick={() => {
                        changeRole(r);
                        toggle(false);
                      }}
                    >
                      {t(r)}
                      {r === p.role && <Check size={16} />}
                    </button>
                  ))}
                </>
              )}
              <button onClick={() => location.assign("/signin?change=1")}>
                Change password
              </button>
              <button
                onClick={() =>
                  logout().catch(() =>
                    window.alert("Unable to sign out. Retry."),
                  )
                }
              >
                Sign out
              </button>
              <hr />
              <button
                onClick={() => {
                  toggle(false);
                  go("Settings");
                }}
              >
                <Settings2 size={16} />
                {t("Settings")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
export function Workspace({ design }: { design: 1 | 2 }) {
  const second = design === 2;
  const {
    p,
    open,
    screen,
    modal,
    t,
    notice,
    go,
    employee,
    manager,
    online,
    counter,
    store,
    supplier,
    admin,
    messages,
  } = useDash();
  const home = screen.name === "Overview";
  const pharmacist = p.role === "Pharmacist";
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        const lookup =
          document.querySelector<HTMLInputElement>("#findMedicine");
        if (lookup && !modal) lookup.focus();
        else open("Search");
      }
      if (e.key === "F2" && counter && !modal) {
        e.preventDefault();
        go("Point of sale");
      }
    };
    document.addEventListener("keydown", keyboard);
    return () => document.removeEventListener("keydown", keyboard);
  }, [counter, modal]);
  return (
    <div
      lang={p.am ? "am" : "en"}
      className={
        "dash " +
        (second ? "vista" : "ledger") +
        (p.collapsed ? " slim" : "") +
        (pharmacist || admin ? " pharmacy" : "")
      }
    >
      <a className="skip" href="#workspace">
        {t("Skip to content")}
      </a>
      <aside className="rail">
        <Logo />
        <Nav />
        <div className="railBottom">
          {!admin && (
            <button
              className="d-setting"
              onClick={() => go("Settings")}
              title={t("Settings")}
            >
              <Settings2 />
              <span>{t("Settings")}</span>
            </button>
          )}
          {!pharmacist && !admin && <Skyline />}
          <div className="signal">
            <i className={online ? "" : "offline"} />
            {t(online ? "Online" : "Offline")}
            <span>·</span>
            {t("Connected database")}
          </div>
        </div>
      </aside>
      <div className="desk">
        <Head second={second} />
        <main id="workspace">
          {!(home && pharmacist) &&
            !purchasingPages.includes(screen.name) &&
            !productPages.includes(screen.name) &&
            screen.name !== "Prescriptions" && (
              <div className="workTitle">
                <div>
                  {home ? (
                    <>
                      {" "}
                      {!second && (
                        <h1>
                          {t("Hello")}, {employee.split(" ")[0]} <Seal />
                        </h1>
                      )}
                      <Dates />
                    </>
                  ) : (
                    <>
                      <h1>{t(screen.name)}</h1>
                      <button
                        className="backHome"
                        onClick={() => go("Overview")}
                      >
                        ← {t("Overview")}
                      </button>
                    </>
                  )}
                </div>
                <div className="workActions">
                  {second && screen.name !== "Landing page" && (
                    <div className="signal">
                      <i className={online ? "" : "offline"} />
                      {t(online ? "Online" : "Offline")} ·{" "}
                      {t("Connected database")}
                    </div>
                  )}
                  {![
                    "Landing page",
                    "Pharmacy sites",
                    "Settings",
                    "Backups",
                  ].includes(screen.name) && <BranchFilter />}
                  {screen.name === "Purchasing" && (store || supplier) && (
                    <button className="d-btn" onClick={() => go("Messages")}>
                      <MessageSquare size={16} />
                      {t("Messages")}
                      {messages.length > 0 && (
                        <b className="count">{messages.length}</b>
                      )}
                    </button>
                  )}
                  {home && manager && (
                    <button
                      className="d-btn primary"
                      onClick={() => open("Export report")}
                    >
                      <ArrowDownToLine size={16} />
                      {t("Export report")}
                    </button>
                  )}
                  {home && (counter || store || supplier) && (
                    <button
                      className="d-btn primary"
                      onClick={() =>
                        go(counter ? "Point of sale" : "Purchasing")
                      }
                    >
                      <ArrowUpRight size={16} />
                      {t(counter ? "New sale" : "Purchasing")}
                    </button>
                  )}
                </div>
              </div>
            )}
          {home && pharmacist ? (
            <Counter second={second} />
          ) : home ? (
            <Home second={second} />
          ) : (
            <Work key={screen.name + (screen.key || "") + p.scope} />
          )}
          <div className="d-foot">
            <span>Gelead Pharmacy · {t("Connected database")}</span>
            <button onClick={() => go("Settings")}>{t("Settings")}</button>
            <Link href="/">{t("Public site")} ↗</Link>
          </div>
        </main>
      </div>
      {modal && <Overlay key={modal.name + modal.key} />}
      {notice && (
        <div role="status" className="d-toast">
          <Check size={16} />
          {notice}
        </div>
      )}
    </div>
  );
}
