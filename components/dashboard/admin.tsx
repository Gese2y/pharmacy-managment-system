import { useState } from "react";
import {
  CheckCircle2,
  Circle,
  ChevronRight,
  Globe2,
  ArrowUpRight,
  Plus,
  Download,
  Save,
  ArchiveRestore,
  Users,
  Store,
  ClipboardList,
} from "lucide-react";
import { useDash } from "./state";
import { branches, roles, accessible, type Role, type Staff } from "./data";
import { DataTable } from "./table";
import { readSite, mainSite } from "../site-content";

export function Backups() {
  const { sample, t, record } = useDash();
  const backup = sample.backupDate ? { date: sample.backupDate } : null;
  const [confirm, ask] = useState("");
  const [message, notify] = useState("");
  async function commit() {
    if (await record({}, confirm, "Database", 0))
      notify(
        t(confirm === "Restore backup" ? "Backup restored" : "Backup created"),
      );
    ask("");
  }
  function download() {
    location.assign("/api/v1/backup");
  }
  return (
    <section className="tile settingsBox">
      <h2>{t("Database backup")}</h2>
      <p className="dim">
        {t(
          "Download an encrypted snapshot. Online restore covers websites, receipt settings and unprovisioned staff additions.",
        )}
      </p>
      <div className="quickRow">
        {t("Last backup")}
        <b>{backup ? new Date(backup.date).toLocaleString() : t("None")}</b>
      </div>
      <div className="choiceRow">
        <button
          className="d-btn primary"
          onClick={() => ask(backup ? "Replace backup" : "Create backup")}
        >
          <Save size={16} />
          {t("Create backup")}
        </button>
        {backup && (
          <>
            <button className="d-btn" onClick={download}>
              <Download size={16} />
              JSON
            </button>
            <button className="d-btn" onClick={() => ask("Restore backup")}>
              <ArchiveRestore size={16} />
              {t("Restore backup")}
            </button>
          </>
        )}
      </div>
      {confirm && (
        <div className="d-form confirmBox">
          <strong>{t(confirm)}?</strong>
          {confirm === "Restore backup" && (
            <p>
              {t(
                "This replaces websites and settings. Posted transactions and account changes require supervised recovery.",
              )}
            </p>
          )}
          <div className="choiceRow">
            <button className="d-btn" onClick={() => ask("")}>
              {t("Cancel")}
            </button>
            <button className="d-btn primary" onClick={commit}>
              {t("Confirm")}
            </button>
          </div>
        </div>
      )}
      {message && (
        <div role="status" className="confirmBox">
          {message}
        </div>
      )}
    </section>
  );
}

export function Team() {
  const { t, sample, p, open, screen } = useDash();
  const list = sample.staff
    .map((s, index) => ({ ...s, index }))
    .filter(
      (s) =>
        p.scope === -1 ||
        s.area === branches[p.scope] ||
        s.area === "All branches",
    );
  return (
    <DataTable
      title="Users"
      filter={1}
      initial={screen.key}
      grid={{
        titles: ["Staff", "Role", "Branch", "Status", "Staff ID"],
        rows: list.map((s) => [
          s.name,
          s.role,
          s.area,
          s.active ? "Active" : "Inactive",
          s.id ?? "—",
        ]),
      }}
      onSelect={(i) => open("Edit staff", String(list[i].index))}
      actions={
        <button className="d-btn primary" onClick={() => open("Add staff")}>
          <Plus size={16} />
          {t("Add staff")}
        </button>
      }
    />
  );
}
export function StaffForm({ id }: { id: string }) {
  const { sample, t, record, close } = useDash();
  const index = id === "" ? -1 : Number(id),
    current = sample.staff[index];
  const [role, choose] = useState<Role>(current?.role || "Pharmacist");
  const [error, fail] = useState("");
  const options =
    role === "Supplier"
      ? sample.suppliers.filter((v) => v.active).map((v) => v.name)
      : ["System admin", "Manager"].includes(role)
        ? ["All branches"]
        : branches;
  return (
    <form
      className="d-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const row: Staff = {
          name: String(form.get("name")).trim(),
          role,
          area: String(form.get("area")),
          active: form.has("active"),
        };
        if (
          row.name.length < 2 ||
          sample.staff.some(
            (s, i) =>
              i !== index && s.name.toLowerCase() === row.name.toLowerCase(),
          )
        ) {
          fail(t("Choose a unique name"));
          return;
        }
        const staff = current
          ? sample.staff.map((s, i) => (i === index ? row : s))
          : [...sample.staff, row];
        if (!staff.some((s) => s.active && s.role === "System admin")) {
          fail(t("Keep an active administrator"));
          return;
        }
        record(
          { staff },
          current ? "Staff updated" : "Staff added",
          row.name,
          row.area === branches[1] ? 1 : 0,
          (current ? current.role + " · " + current.area + " → " : "") +
            row.role +
            " · " +
            row.area,
        );
        close();
      }}
    >
      <label>
        {t("Full name")}
        <input
          name="name"
          required
          maxLength={55}
          defaultValue={current?.name}
        />
      </label>
      <label>
        {t("Role")}
        <select value={role} onChange={(e) => choose(e.target.value as Role)}>
          {roles.map((r) => (
            <option value={r} key={r}>
              {t(r)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t(role === "Supplier" ? "Supplier" : "Branch")}
        <select key={role} name="area" defaultValue={current?.area}>
          {options.map((n) => (
            <option key={n} value={n}>
              {t(n)}
            </option>
          ))}
        </select>
      </label>
      <label className="inlineCheck">
        <input
          type="checkbox"
          name="active"
          defaultChecked={current?.active ?? true}
        />
        {t("Active")}
      </label>
      <div className="confirmBox">
        <b>{t("Access by role")}</b>
        <p>{accessible[role].map(t).join(" · ")}</p>
      </div>
      <small className="dim">
        {t(
          "This changes staff access. No login is created or invitation sent.",
        )}
      </small>
      {error && (
        <p role="alert" className="formError">
          {error}
        </p>
      )}
      <button className="d-btn primary">{t("Save changes")}</button>
    </form>
  );
}
export function Rules() {
  const { t, sample, record } = useDash();
  const r = sample.rules;
  return (
    <section className="tile settingsBox">
      <h2>{t("Receipts & loyalty")}</h2>
      <form
        className="d-form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          record(
            {
              rules: {
                earn: Number(f.get("earn")),
                redeem: Number(f.get("redeem")),
                tins: branches.map((b) => String(f.get(b)).trim()),
                configured: true,
              },
            },
            "Settings saved",
            "ETB",
            0,
          );
        }}
      >
        {branches.map((b, i) => (
          <label key={b}>
            {t(b)} · TIN
            <input name={b} required maxLength={24} defaultValue={r.tins[i]} />
          </label>
        ))}
        <div className="formPair">
          <label>
            {t("ETB per point earned")}
            <input
              name="earn"
              required
              min="1"
              max="10000"
              type="number"
              defaultValue={r.earn}
            />
          </label>
          <label>
            {t("ETB per point redeemed")}
            <input
              name="redeem"
              required
              min="0.01"
              step=".01"
              max="100"
              type="number"
              defaultValue={r.redeem}
            />
          </label>
        </div>
        <button className="d-btn primary">{t("Save changes")}</button>
      </form>
    </section>
  );
}
export function AdminHome() {
  const { sample, t, go, p, open } = useDash();
  const site = readSite();
  const steps: [string, string, boolean, string?][] = [
    [
      "Add opening hours",
      "Landing page",
      !!(site.published.en.hoursA || site.published.am.hoursA),
      "branches",
    ],
    [
      "Set up staff",
      "Users",
      sample.log.some((l) => l.action.startsWith("Staff ")),
    ],
    ["Add or import products", "Products", sample.products.length > 0],
    ["Set receipt and loyalty rules", "Settings", sample.rules.configured],
    ["Create a backup", "Backups", !!sample.backupDate],
  ];
  const done = steps.filter((s) => s[2]).length;
  const log = sample.log.filter((l) => p.scope === -1 || l.branch === p.scope);
  return (
    <div className="setupGrid">
      <section className="tile setupMain">
        <div className="cmsLine">
          <h2>{t("Pharmacy setup")}</h2>
          <span className="dim">
            {done} / {steps.length}
          </span>
        </div>
        <div className="setupTrack">
          <span style={{ width: (done / steps.length) * 100 + "%" }} />
        </div>
        {steps.map(([title, to, ok, key]) => (
          <button key={title} className="quickRow" onClick={() => go(to, key)}>
            {ok ? (
              <CheckCircle2 size={19} color="#13876a" />
            ) : (
              <Circle size={19} color="#a4b3cb" />
            )}
            {t(title)}
            <ChevronRight size={17} />
          </button>
        ))}
      </section>
      <section className="tile setupWeb">
        <div className="cmsLine">
          <Globe2 size={23} />
          <span>
            {t(
              site.offline
                ? "Unpublished"
                : site.draft
                  ? "Draft saved"
                  : "Published",
            )}
          </span>
        </div>
        <h2>{t("Pharmacy sites")}</h2>
        <p>
          {t("Manage each pharmacy’s brand, locations and public website.")}
        </p>
        <button className="d-btn primary" onClick={() => go("Pharmacy sites")}>
          {t("Manage pharmacies")} <ArrowUpRight size={16} />
        </button>
        <button
          className="textLink editMainSite"
          onClick={() => go("Landing page", "site:" + mainSite)}
        >
          {t("Edit landing page")}
          <ArrowUpRight size={16} />
        </button>
        <img src="/images/lookup.webp" alt="" />
      </section>
      <section className="tile setupMain">
        <div className="cmsLine">
          <h2>{t("Recent activity")}</h2>
          <button className="textLink" onClick={() => go("Audit log")}>
            {t("View all")}
          </button>
        </div>
        {!log.length && (
          <p className="blank">{t("Activity will appear here")}</p>
        )}
        {log.slice(0, 4).map((l, i) => (
          <button className="quickRow" key={i} onClick={() => go("Audit log")}>
            <span>
              {t(l.action)}
              <small>{l.key}</small>
            </span>
            <b>{l.time}</b>
          </button>
        ))}
      </section>
      <section className="tile setupMain">
        <h2>{t("Team & locations")}</h2>
        <button className="quickRow" onClick={() => go("Users")}>
          <Users size={19} />
          {t("Users")}
          <b>{sample.staff.filter((s) => s.active).length}</b>
          <ChevronRight size={16} />
        </button>
        <button className="quickRow" onClick={() => go("Branches")}>
          <Store size={19} />
          {t("Branches")}
          <b>{branches.length}</b>
          <ChevronRight size={16} />
        </button>
        <button className="quickRow" onClick={() => open("Add staff")}>
          <ClipboardList size={19} />
          {t("Add staff")}
          <ChevronRight size={16} />
        </button>
      </section>
    </div>
  );
}
