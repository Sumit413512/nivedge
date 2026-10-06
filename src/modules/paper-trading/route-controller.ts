import {
  loadPaperTradeDetail,
  loadPaperTradePortfolio,
  type PaperTradeDetailLoadResult,
  type PaperTradePortfolioLoadResult,
  type PaperTradeReadSource
} from "./read-loader";

export interface PaperTradeRouteIdentity {
  readonly userId: string;
}

export interface PaperTradeRouteRuntime {
  readonly source: PaperTradeReadSource;
  readonly requireIdentity: () => Promise<PaperTradeRouteIdentity>;
  readonly now: () => string;
}

/**
 * Route-facing coordinator for the Paper Trades list.
 *
 * Persistence availability is checked before authentication. This is
 * intentional: while the dedicated NIVEDGE persistence environment is not
 * verified, the route can render an honest unavailable state without touching
 * Supabase/Auth or inventing a user identity.
 */
export async function loadPaperTradesRoute(
  runtime: PaperTradeRouteRuntime
): Promise<PaperTradePortfolioLoadResult> {
  if (runtime.source.status === "persistence_unavailable") {
    return {
      status: "persistence_unavailable",
      reason: runtime.source.reason
    };
  }

  const identity = await runtime.requireIdentity();
  const evaluatedAt = runtime.now();

  return loadPaperTradePortfolio(
    runtime.source,
    { userId: identity.userId },
    evaluatedAt
  );
}

/**
 * Route-facing coordinator for one Paper Trade detail page.
 *
 * The same persistence-first gate prevents an unavailable environment from
 * probing authentication. Once persistence is ready, a verified server-side
 * identity is mandatory before the owner-scoped detail read occurs.
 */
export async function loadPaperTradeDetailRoute(
  runtime: PaperTradeRouteRuntime,
  requestId: string
): Promise<PaperTradeDetailLoadResult> {
  if (runtime.source.status === "persistence_unavailable") {
    return {
      status: "persistence_unavailable",
      reason: runtime.source.reason
    };
  }

  const identity = await runtime.requireIdentity();

  return loadPaperTradeDetail(
    runtime.source,
    { userId: identity.userId },
    requestId
  );
}
