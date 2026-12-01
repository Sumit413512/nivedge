import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { isDevelopmentMutationOrigin } from "@/modules/identity/development-auth";
import { invokeZerodhaEdge, verifiedDevelopmentAccessToken } from "@/modules/brokers/zerodha-edge-server";

export const dynamic = "force-dynamic";

export async function POST() {
  const requestHeaders = await headers();
  if (!isDevelopmentMutationOrigin(
    requestHeaders.get("origin"),
    requestHeaders.get("host"),
    process.env.NODE_ENV,
    requestHeaders.get("sec-fetch-site")
  )) {
    return NextResponse.json({ error: "origin_denied" }, {
      status: 403,
      headers: { "cache-control": "private, no-store", vary: "Cookie" }
    });
  }

  const { client, userId } = await getApprovedDevelopmentAccount();
  const verified = await verifiedDevelopmentAccessToken(client, userId);
  if (!verified) {
    return NextResponse.redirect(new URL("/development?error=signin", "https://nivedge.jagtapsumit192005.workers.dev"), 303);
  }
  const result = await invokeZerodhaEdge("start", verified.accessToken);
  const body = result.body as { loginUrl?: unknown; error?: unknown } | null;
  if (result.ok && typeof body?.loginUrl === "string") {
    let login: URL;
    try { login = new URL(body.loginUrl); } catch {
      return NextResponse.redirect(new URL("/development/brokers?zerodha=unavailable", "https://nivedge.jagtapsumit192005.workers.dev"), 303);
    }
    if (login.origin === "https://kite.zerodha.com" && login.pathname === "/connect/login") {
      return NextResponse.redirect(login, 303);
    }
  }

  const code = body?.error === "fresh_aal2_required"
    ? "verify-session"
    : body?.error === "provider_configuration_required"
      ? "configuration-required"
      : body?.error === "provider_revocation_pending"
        ? "revocation-pending"
        : body?.error === "already_connected"
          ? "already-connected"
          : "unavailable";
  return NextResponse.redirect(new URL("/development/brokers?zerodha=" + code, "https://nivedge.jagtapsumit192005.workers.dev"), 303);
}
