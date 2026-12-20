let renewing: Promise<boolean> | undefined;
const headers = { "Content-Type": "application/json", "X-Pharmacy": "1" };
export function renew() {
  const rotate = async () => {
    const me = await fetch("/api/v1/me", { cache: "no-store" });
    if (me.ok) return true;
    if (me.status !== 401) return false;
    return (
      await fetch("/api/v1/refresh", {
        method: "POST",
        headers,
        body: "{}",
        cache: "no-store",
      })
    ).ok;
  };
  if (!renewing)
    renewing = (
      navigator.locks
        ? Promise.resolve(navigator.locks.request("pharmacy-session", rotate))
        : rotate()
    ).finally(() => {
      renewing = undefined;
    });
  return renewing;
}
export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const send = () =>
    fetch("/api/v1/" + path, {
      method,
      headers,
      cache: "no-store",
      body: payload,
      keepalive:
        method === "PUT" && !!payload && new Blob([payload]).size < 60000,
    });
  let res = await send();
  if (res.status === 401 && !["session", "password", "logout"].includes(path)) {
    if (await renew()) res = await send();
    if (res.status === 401) location.replace("/signin");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null)
    throw new Error(
      res.status === 401
        ? "Sign-in failed. Check your credentials."
        : (res.status < 500 && data?.error) ||
            "Service unavailable. Please retry.",
    );
  return data;
}
export async function logout() {
  await api("logout", {});
  try {
    const channel = new BroadcastChannel("pharmacy-auth");
    channel.postMessage("logout");
    channel.close();
  } finally {
    location.replace("/signin");
  }
}
