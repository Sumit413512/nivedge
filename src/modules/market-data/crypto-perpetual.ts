import {
  cryptoMarketAssets,
  type CryptoMarketAsset,
  type CryptoMarketSymbol
} from "./crypto-market";
import { isExternalMarketDataDisabled } from "./external-data-policy";

export interface CryptoPerpetualQuote {
  readonly symbol: CryptoMarketSymbol;
  readonly venueSymbol: string;
  readonly pair: string;
  readonly markPrice: number;
  readonly indexPrice: number;
  readonly bid: number | null;
  readonly ask: number | null;
  readonly openInterest: number;
  readonly volume24h: number;
  readonly change24h: number;
  readonly fundingRate: number | null;
  readonly fundingRatePrediction: number | null;
  readonly suspended: boolean;
  readonly postOnly: boolean;
  readonly asOf: string;
  readonly source: "Kraken Futures REST";
}

export interface CryptoPerpetualRow {
  readonly asset: CryptoMarketAsset;
  readonly quote: CryptoPerpetualQuote | null;
}

export interface CryptoPerpetualSnapshot {
  readonly rows: readonly CryptoPerpetualRow[];
  readonly externalDataDisabled: boolean;
}

type MarketFetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function positiveNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function nonNegativeNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function signedNumber(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function booleanValue(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function marketSymbolForPair(value: unknown): CryptoMarketSymbol | null {
  if (typeof value !== "string") return null;
  const normalized = value
    .trim()
    .toUpperCase()
    .replace("XBT:", "BTC:")
    .replace(":", "");
  return cryptoMarketAssets.some((asset) => asset.symbol === normalized)
    ? normalized as CryptoMarketSymbol
    : null;
}

function normalizeServerTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

function normalizePerpetualTicker(
  tickerValue: unknown,
  serverTime: string
): CryptoPerpetualQuote | null {
  const ticker = record(tickerValue);
  if (!ticker || ticker.tag !== "perpetual") return null;

  const symbol = marketSymbolForPair(ticker.pair);
  const venueSymbol =
    typeof ticker.symbol === "string" && /^[A-Z0-9_.-]{3,80}$/i.test(ticker.symbol)
      ? ticker.symbol.toUpperCase()
      : null;
  const pair = typeof ticker.pair === "string" ? ticker.pair.toUpperCase() : null;
  const markPrice = positiveNumber(ticker.markPrice);
  const indexPrice = positiveNumber(ticker.indexPrice);
  const bid = ticker.bid === undefined || ticker.bid === null
    ? null
    : positiveNumber(ticker.bid);
  const ask = ticker.ask === undefined || ticker.ask === null
    ? null
    : positiveNumber(ticker.ask);
  const openInterest = nonNegativeNumber(ticker.openInterest);
  const volume24h = nonNegativeNumber(ticker.vol24h);
  const change24h = signedNumber(ticker.change24h);
  const fundingRate =
    ticker.fundingRate === undefined || ticker.fundingRate === null
      ? null
      : signedNumber(ticker.fundingRate);
  const fundingRatePrediction =
    ticker.fundingRatePrediction === undefined || ticker.fundingRatePrediction === null
      ? null
      : signedNumber(ticker.fundingRatePrediction);
  const suspended = booleanValue(ticker.suspended);
  const postOnly = booleanValue(ticker.postOnly);

  if (
    !symbol ||
    !venueSymbol ||
    !pair ||
    markPrice === null ||
    indexPrice === null ||
    openInterest === null ||
    volume24h === null ||
    change24h === null ||
    suspended === null ||
    postOnly === null ||
    (ticker.bid !== undefined && ticker.bid !== null && bid === null) ||
    (ticker.ask !== undefined && ticker.ask !== null && ask === null) ||
    (ticker.fundingRate !== undefined && ticker.fundingRate !== null && fundingRate === null) ||
    (ticker.fundingRatePrediction !== undefined &&
      ticker.fundingRatePrediction !== null &&
      fundingRatePrediction === null)
  ) {
    return null;
  }

  if (bid !== null && ask !== null && ask < bid) return null;

  return Object.freeze({
    symbol,
    venueSymbol,
    pair,
    markPrice,
    indexPrice,
    bid,
    ask,
    openInterest,
    volume24h,
    change24h,
    fundingRate,
    fundingRatePrediction,
    suspended,
    postOnly,
    asOf: serverTime,
    source: "Kraken Futures REST" as const
  });
}

export function normalizeKrakenPerpetualTickers(
  payload: unknown
): readonly CryptoPerpetualQuote[] | null {
  const envelope = record(payload);
  if (!envelope || envelope.result !== "success") return null;
  const serverTime = normalizeServerTime(envelope.serverTime);
  if (!serverTime || !Array.isArray(envelope.tickers) || envelope.tickers.length > 5_000) {
    return null;
  }

  const candidates = envelope.tickers
    .map((ticker) => normalizePerpetualTicker(ticker, serverTime))
    .filter((ticker): ticker is CryptoPerpetualQuote => ticker !== null);

  const bySymbol = new Map<CryptoMarketSymbol, CryptoPerpetualQuote>();
  for (const asset of cryptoMarketAssets) {
    const matching = candidates.filter((candidate) => candidate.symbol === asset.symbol);
    if (!matching.length) continue;
    const preferred =
      matching.find((candidate) => candidate.venueSymbol.startsWith("PF_")) ??
      matching.find((candidate) => candidate.venueSymbol.startsWith("PI_")) ??
      matching[0];
    bySymbol.set(asset.symbol, preferred);
  }

  return Object.freeze(
    cryptoMarketAssets
      .map((asset) => bySymbol.get(asset.symbol))
      .filter((quote): quote is CryptoPerpetualQuote => quote !== undefined)
  );
}

export async function readKrakenPerpetualMarket(
  transport: MarketFetch = fetch,
  externalDataDisabled = isExternalMarketDataDisabled()
): Promise<CryptoPerpetualSnapshot> {
  if (externalDataDisabled) {
    return Object.freeze({
      rows: Object.freeze(
        cryptoMarketAssets.map((asset) => Object.freeze({ asset, quote: null }))
      ),
      externalDataDisabled: true
    });
  }

  const endpoint = new URL(
    "https://futures.kraken.com/derivatives/api/v3/tickers"
  );
  let response: Response;
  try {
    response = await transport(endpoint, {
      method: "GET",
      headers: { accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(4_500)
    });
  } catch {
    return Object.freeze({
      rows: Object.freeze(
        cryptoMarketAssets.map((asset) => Object.freeze({ asset, quote: null }))
      ),
      externalDataDisabled: false
    });
  }

  if (
    !response.ok ||
    response.redirected ||
    !/^application\/json(?:;|$)/i.test(
      response.headers.get("content-type") ?? ""
    )
  ) {
    void response.body?.cancel().catch(() => undefined);
    return Object.freeze({
      rows: Object.freeze(
        cryptoMarketAssets.map((asset) => Object.freeze({ asset, quote: null }))
      ),
      externalDataDisabled: false
    });
  }

  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 1024 * 1024) {
    void response.body?.cancel().catch(() => undefined);
    return Object.freeze({
      rows: Object.freeze(
        cryptoMarketAssets.map((asset) => Object.freeze({ asset, quote: null }))
      ),
      externalDataDisabled: false
    });
  }

  try {
    const quotes = normalizeKrakenPerpetualTickers(await response.json());
    if (!quotes) {
      return Object.freeze({
        rows: Object.freeze(
          cryptoMarketAssets.map((asset) => Object.freeze({ asset, quote: null }))
        ),
        externalDataDisabled: false
      });
    }
    const bySymbol = new Map(quotes.map((quote) => [quote.symbol, quote] as const));
    return Object.freeze({
      rows: Object.freeze(
        cryptoMarketAssets.map((asset) =>
          Object.freeze({ asset, quote: bySymbol.get(asset.symbol) ?? null })
        )
      ),
      externalDataDisabled: false
    });
  } catch {
    return Object.freeze({
      rows: Object.freeze(
        cryptoMarketAssets.map((asset) => Object.freeze({ asset, quote: null }))
      ),
      externalDataDisabled: false
    });
  }
}
