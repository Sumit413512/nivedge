import { requireIso8601Timestamp } from "../../domain/validation";
import { decodePaperTradingAggregate, paperStorageVersion } from "./storage-codec";
import { projectPaperPortfolioFromMarketProvider } from "./portfolio-read-model";
import type { PaperTradingAggregate } from "./repository";
import { sameCanonicalInstrumentRef, validateMarketQuoteObservation, type MarketQuoteObservation } from "../../domain/market-data";

export interface DevelopmentPortfolioSnapshot {
  readonly evaluatedAt: string;
  readonly items: readonly PaperTradingAggregate[];
  readonly quotes: readonly {readonly requestId: string; readonly quote: MarketQuoteObservation}[];
}
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
export function decodeDevelopmentPortfolioSnapshot(value: unknown, userId: string): DevelopmentPortfolioSnapshot {
  if (!object(value) || value.status !== "ok" || Object.keys(value).some(key => !["status", "evaluatedAt", "items", "quotes"].includes(key)) || typeof value.evaluatedAt !== "string" ||
    !Array.isArray(value.items) || value.items.length > 200) throw new TypeError("Invalid portfolio snapshot");
  const evaluatedAt = requireIso8601Timestamp(value.evaluatedAt, "evaluatedAt");
  const seen = new Set<string>();
  const items = value.items.map((item: unknown) => {
    if (!object(item) || !object(item.request) || typeof item.request.id !== "string") throw new TypeError("Invalid portfolio aggregate");
    const aggregate = decodePaperTradingAggregate(JSON.stringify({version: paperStorageVersion, kind: "trading_aggregate", value: item}), {userId, requestId: item.request.id});
    if (seen.has(aggregate.request.id)) throw new TypeError("Duplicate portfolio aggregate");
    seen.add(aggregate.request.id);
    return aggregate;
  });
  if (value.quotes !== undefined && (!Array.isArray(value.quotes) || value.quotes.length > items.length)) throw new TypeError("Invalid portfolio quotes");
  const seenQuotes = new Set<string>();
  const quotes = ((value.quotes ?? []) as unknown[]).map(item => {
    if (!object(item) || Object.keys(item).length !== 2 || typeof item.requestId !== "string" || !object(item.quote)) throw new TypeError("Invalid portfolio quote");
    const aggregate = items.find(aggregate => aggregate.request.id === item.requestId);
    const quote = validateMarketQuoteObservation(item.quote as unknown as MarketQuoteObservation);
    if (!aggregate?.position || aggregate.position.status !== "open" || seenQuotes.has(item.requestId) ||
      !sameCanonicalInstrumentRef(quote.instrument, aggregate.position.instrument) || Date.parse(quote.observedAt) < Date.parse(aggregate.position.openedAt)) throw new TypeError("Unbound portfolio quote");
    seenQuotes.add(item.requestId);
    return {requestId: item.requestId, quote};
  });
  return {evaluatedAt, items, quotes};
}
export function projectDevelopmentPortfolio(snapshot: DevelopmentPortfolioSnapshot, userId: string, elapsedMs = 0) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new TypeError("Invalid portfolio elapsed time");
  const capturedAt = Date.parse(snapshot.evaluatedAt);
  const evaluatedAt = new Date(capturedAt + elapsedMs);
  if (!Number.isFinite(evaluatedAt.getTime())) throw new TypeError("Invalid portfolio evaluation time");
  // Quotes remain bound to their owner-verified request; a second position in the
  // same instrument cannot silently borrow another request's entitlement.
  return projectPaperPortfolioFromMarketProvider(snapshot.items, aggregate => ({readQuote: async () => {
    const quote = snapshot.quotes.find(item => item.requestId === aggregate.request.id)?.quote ?? null;
    // A quote rejected as future at capture cannot become trusted just by waiting.
    if (quote && elapsedMs > 0 && (Date.parse(quote.observedAt) > capturedAt || Date.parse(quote.receivedAt) > capturedAt)) return null;
    return quote;
  }}), userId, evaluatedAt.toISOString(), {
    methodologyVersion: "development-paper-portfolio-v1",
    freshnessPolicy: {policyReference: "development-paper-quote-30s-v1", maxAgeMs: 30_000, maxFutureSkewMs: 0}
  });
}
