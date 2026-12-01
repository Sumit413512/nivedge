import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { isDevelopmentMutationOrigin } from "@/modules/identity/development-auth";
import { invokeZerodhaEdge, verifiedDevelopmentAccessToken } from "@/modules/brokers/zerodha-edge-server";

export const dynamic = "force-dynamic";

const returnOrigin = "https://nivedge.jagtapsumit192005.workers.dev";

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
    return NextResponse.redirect(new URL("/development?error=signin", returnOrigin), 303);
  }

  const result = await invokeZerodhaEdge("disconnect", verified.accessToken);
  const body = result.body as {
    error?: unknown;
    revocationPending?: unknown;
    result?: unknown;
  } | null;

  if (result.ok) {
    const code = body?.revocationPending === true
      ? "revocation-pending"
      : body?.result === "already_disconnected"
        ? "already-disconnected"
        : body?.result === "expired_cleaned"
          ? "expired-cleaned"
          : "disconnected";
    return NextResponse.redirect(new URL("/development/brokers?zerodha=" + code, returnOrigin), 303);
  }

  const code = body?.error === "fresh_aal2_required"
    ? "verify-session"
    : body?.error === "provider_revocation_manual_required"
      ? "revocation-manual"
      : body?.error === "connection_state_changed"
        ? "connection-changed"
        : body?.error === "provider_configuration_required"
          ? "configuration-required"
          : "unavailable";
  return NextResponse.redirect(new URL("/development/brokers?zerodha=" + code, returnOrigin), 303);
}
