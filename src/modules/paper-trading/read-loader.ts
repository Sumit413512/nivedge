import { requireNonEmptyText } from "../../domain/validation";
import type { MarketQuoteProvider } from "../market-data/provider";
import type { PaperJournalRepository } from "./journal-repository";
import {
  readPaperPortfolioFromMarketProvider,
  type PaperPortfolioMarkPolicy,
  type PaperPortfolioReadModel
} from "./portfolio-read-model";
import type { PaperTradingRepository } from "./repository";
import {
  readPaperTradeDetail,
  type PaperTradeDetailReadModel
} from "./trade-detail-read-model";

export type PaperTradePersistenceUnavailableReason =
  | "not_configured"
  | "environment_unverified";

export interface PaperTradeReadSourceUnavailable {
  readonly status: "persistence_unavailable";
  readonly reason: PaperTradePersistenceUnavailableReason;
}

export interface PaperTradeMarketDataAvailable {
  readonly status: "available";
  readonly provider: MarketQuoteProvider;
}

export interface PaperTradeMarketDataUnavailable {
  readonly status: "unavailable";
}

export type PaperTradeMarketDataSource =
  | PaperTradeMarketDataAvailable
  | PaperTradeMarketDataUnavailable;

export interface PaperTradeReadSourceReady {
  readonly status: "ready";
  readonly tradingRepository: PaperTradingRepository;
  readonly journalRepository: PaperJournalRepository;
  readonly marketData: PaperTradeMarketDataSource;
  readonly portfolioPolicy: PaperPortfolioMarkPolicy;
}

export type PaperTradeReadSource =
  | PaperTradeReadSourceUnavailable
  | PaperTradeReadSourceReady;

export interface PaperTradeReadScope {
  /**
   * Must come from an already verified server-side identity.
   * This module deliberately does not read cookies, sessions or Supabase Auth.
   */
  readonly userId: string;
}

export interface PaperTradeReadUnavailableResult {
  readonly status: "persistence_unavailable";
  readonly reason: PaperTradePersistenceUnavailableReason;
}

export interface PaperTradePortfolioLoadedResult {
  readonly status: "ok";
  readonly marketDataStatus: "available" | "unavailable";
  readonly portfolio: PaperPortfolioReadModel;
}

export type PaperTradePortfolioLoadResult =
  | PaperTradeReadUnavailableResult
  | PaperTradePortfolioLoadedResult;

export interface PaperTradeDetailLoadedResult {
  readonly status: "ok";
  readonly trade: PaperTradeDetailReadModel;
}

export interface PaperTradeDetailLoadNotFoundResult {
  readonly status: "not_found";
}

export type PaperTradeDetailLoadResult =
  | PaperTradeReadUnavailableResult
  | PaperTradeDetailLoadedResult
  | PaperTradeDetailLoadNotFoundResult;

const unavailableMarketQuoteProvider: MarketQuoteProvider = Object.freeze({
  async readQuote() {
    return null;
  }
});

function requireReadScope(
  scope: PaperTradeReadScope
): PaperTradeReadScope {
  return {
    userId: requireNonEmptyText(scope.userId, "userId")
  };
}

function marketProviderFor(
  marketData: PaperTradeMarketDataSource
): MarketQuoteProvider {
  return marketData.status === "available"
    ? marketData.provider
    : unavailableMarketQuoteProvider;
}

/**
 * Loads the owner-scoped Paper Trades portfolio for a route/application layer.
 *
 * The evaluatedAt timestamp is injected by the caller so tests and routes do
 * not depend on hidden wall-clock reads. Missing market data is safe and
 * explicit: closed/pending/history rows still load while open P&L remains
 * unavailable through the existing freshness-bound portfolio read model.
 */
export async function loadPaperTradePortfolio(
  source: PaperTradeReadSource,
  scopeInput: PaperTradeReadScope,
  evaluatedAt: string
): Promise<PaperTradePortfolioLoadResult> {
  const scope = requireReadScope(scopeInput);

  if (source.status === "persistence_unavailable") {
    return {
      status: "persistence_unavailable",
      reason: source.reason
    };
  }

  const portfolio = await readPaperPortfolioFromMarketProvider(
    source.tradingRepository,
    marketProviderFor(source.marketData),
    scope.userId,
    evaluatedAt,
    source.portfolioPolicy
  );

  return {
    status: "ok",
    marketDataStatus: source.marketData.status,
    portfolio
  };
}

/**
 * Loads one owner-scoped Paper Trade detail projection.
 *
 * Detail loading deliberately performs no market-data read because the detail
 * read model never fabricates a live mark. Cross-user/unknown request IDs remain
 * masked as not_found by the owner-scoped repository contract.
 */
export async function loadPaperTradeDetail(
  source: PaperTradeReadSource,
  scopeInput: PaperTradeReadScope,
  requestIdInput: string
): Promise<PaperTradeDetailLoadResult> {
  const scope = requireReadScope(scopeInput);
  const requestId = requireNonEmptyText(
    requestIdInput,
    "requestId"
  );

  if (source.status === "persistence_unavailable") {
    return {
      status: "persistence_unavailable",
      reason: source.reason
    };
  }

  const result = await readPaperTradeDetail(
    source.tradingRepository,
    source.journalRepository,
    scope.userId,
    requestId
  );

  return result.status === "not_found"
    ? { status: "not_found" }
    : {
        status: "ok",
        trade: result.trade
      };
}
