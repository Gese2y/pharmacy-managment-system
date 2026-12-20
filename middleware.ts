import { NextRequest, NextResponse } from "next/server";
export async function middleware(req: NextRequest) {
  const dashboard = req.nextUrl.pathname.startsWith("/dashboard");
  if (dashboard) {
    const endpoint = process.env.PHARMACY_API || "http://127.0.0.1:8097";
    const check = await fetch(endpoint + "/api/v1/me", {
      headers: { cookie: req.headers.get("cookie") || "" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (check?.status === 401) {
      const link = new URL("/signin", req.url);
      link.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
      if (req.cookies.has("pharmacy_refresh"))
        link.searchParams.set("renew", "1");
      return NextResponse.redirect(link);
    }
    if (!check?.ok)
      return new NextResponse("Workspace unavailable", { status: 503 });
  }
  const nonce = btoa(crypto.randomUUID());
  const policy =
    "default-src 'self'; script-src 'self' 'nonce-" +
    nonce +
    "' 'strict-dynamic'" +
    (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "") +
    "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors " +
    (dashboard || req.nextUrl.pathname === "/signin" ? "'none'" : "'self'");
  const headers = new Headers(req.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: [
    "/",
    "/2",
    "/3",
    "/4",
    "/pharmacy/:path*",
    "/dashboard",
    "/dashboard/2",
    "/signin",
  ],
};
