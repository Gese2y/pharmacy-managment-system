"use client";
import { useEffect, useState } from "react";
import { api, renew } from "../../components/api";
import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { Mark } from "../../components/base";
import { Seal } from "../../components/blue";
import "./signin.css";

function PasswordField({
  current,
  change,
}: {
  current?: boolean;
  change: boolean;
}) {
  const [visible, reveal] = useState(false);
  const name = current ? "current" : "password";
  const title = current
    ? "Current password"
    : change
      ? "New password"
      : "Password";
  return (
    <div>
      <label htmlFor={name}>{title}</label>
      <div className="authSecret">
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={
            change && !current ? "new-password" : "current-password"
          }
          required
          minLength={change && !current ? 14 : 1}
          maxLength={72}
          placeholder={"Enter " + title.toLowerCase()}
        />
        <button
          type="button"
          aria-label={(visible ? "Hide " : "Show ") + title.toLowerCase()}
          onClick={() => reveal(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </div>
  );
}

export default function Signin() {
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [change, set] = useState(false);
  function destination() {
    const value = new URLSearchParams(location.search).get("next") || "";
    return /^\/dashboard(\/2)?(\?.*)?$/.test(value) ? value : "/dashboard";
  }
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    set(q.has("change"));
    if (q.has("renew")) {
      wait(true);
      renew()
        .then((ok) => {
          if (ok) location.replace(destination());
        })
        .catch(() => fail("Unable to renew session"))
        .finally(() => wait(false));
    }
  }, []);
  return (
    <main className="authScreen d1">
      <section className="authContent">
        <a className="brand" href="/">
          <Mark />
          <span>
            Gelead<small>Pharmacy</small>
          </span>
        </a>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            fail("");
            const form = e.currentTarget,
              fields = new FormData(form);
            try {
              if (change) {
                await api("password", {
                  current: fields.get("current"),
                  password: fields.get("password"),
                });
                const channel = new BroadcastChannel("pharmacy-auth");
                channel.postMessage("logout");
                channel.close();
                location.replace("/signin");
              } else {
                await api("session", {
                  id: Number(fields.get("id")),
                  password: fields.get("password"),
                });
                location.replace(destination());
              }
            } catch (err) {
              form.reset();
              fail((err as Error).message);
              wait(false);
            }
          }}
        >
          <header>
            <h1>{change ? "Change password" : "Staff sign in"}</h1>
            <p>
              {change
                ? "Choose a new password of 14–72 bytes. You’ll sign in again after saving."
                : "Enter your staff ID and password to open your dashboard."}
            </p>
          </header>
          {change ? (
            <PasswordField current change />
          ) : (
            <label>
              Staff ID
              <input
                name="id"
                placeholder="Enter your staff ID"
                inputMode="numeric"
                pattern="[1-9][0-9]*"
                autoComplete="username"
                required
              />
            </label>
          )}
          <PasswordField change={change} />
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="authSubmit" disabled={busy}>
            {busy ? "Please wait…" : change ? "Save and sign out" : "Sign in"}
            <ArrowRight aria-hidden size={20} />
          </button>
          <a className="authBack" href={change ? "/dashboard" : "/"}>
            <ArrowLeft aria-hidden size={16} />
            {change ? "Cancel" : "Return to pharmacy"}
          </a>
        </form>
      </section>
      <div className="authArt" aria-hidden="true">
        <span>Gelead</span>
        <img
          src="/images/reach.webp"
          alt=""
          fetchPriority="high"
          draggable={false}
        />
        <Seal />
      </div>
    </main>
  );
}
