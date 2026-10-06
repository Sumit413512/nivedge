import type { VerifiedIdentity } from "../identity/auth-context";
import {
  loadPaperTradeDetail,
  loadPaperTradePortfolio,
  type PaperTradeDetailLoadResult,
  type PaperTradePortfolioLoadResult,
  type PaperTradeReadSource
} from "./read-loader";
import { createPaperTradeReadScopeFromVerifiedIdentity } from "./verified-read-scope";

export interface PaperTradeAuthenticationRequiredResult {
  readonly status: "authentication_required";
}

export type PaperTradesRouteResult =
  | PaperTradePortfolioLoadResult
  | PaperTradeAuthenticationRequiredResult;

export type PaperTradeDetailRouteResult =
  | PaperTradeDetailLoadResult
  | PaperTradeAuthenticationRequiredResult;

export interface PaperTradeRouteRuntime {
  readonly source: PaperTradeReadSource;
  readonly loadVerifiedIdentity: () => Promise<VerifiedIdentity | null>;
  readonly now: () => string;
}

/**
 * Route-facing coordinator for the Paper Trades list.
 *
 * The persistence gate intentionally runs before authentication and before the
 * clock. While the dedicated NIVEDGE persistence environment is unverified, a
 * route can render the honest unavailable state without activating Supabase
 * Auth or inventing an owner identity.
 */
export async function loadPaperTradesRoute(
  runtime: PaperTradeRouteRuntime
): Promise<PaperTradesRouteResult> {
  if (runtime.source.status === "persistence_unavailable") {
    return {
      status: "persistence_unavailable",
      reason: runtime.source.reason
    };
  }

  const identity = await runtime.loadVerifiedIdentity();
  if (identity === null) {
    return { status: "authentication_required" };
  }

  const scope = createPaperTradeReadScopeFromVerifiedIdentity(identity);
  const evaluatedAt = runtime.now();

  return loadPaperTradePortfolio(
    runtime.source,
    scope,
    evaluatedAt
  );
}

/**
 * Route-facing coordinator for one Paper Trade detail page.
 *
 * Unknown and cross-user request IDs remain masked as not_found by the existing
 * owner-scoped repository/read-loader contract. Detail reads do not need the
 * portfolio mark clock.
 */
export async function loadPaperTradeDetailRoute(
  runtime: PaperTradeRouteRuntime,
  requestId: string
): Promise<PaperTradeDetailRouteResult> {
  if (runtime.source.status === "persistence_unavailable") {
    return {
      status: "persistence_unavailable",
      reason: runtime.source.reason
    };
  }

  const identity = await runtime.loadVerifiedIdentity();
  if (identity === null) {
    return { status: "authentication_required" };
  }

  const scope = createPaperTradeReadScopeFromVerifiedIdentity(identity);

  return loadPaperTradeDetail(
    runtime.source,
    scope,
    requestId
  );
}
