import { isExternalMarketDataDisabled } from "./external-data-policy";

export const cryptoMarketAssets = [
  { symbol: "BTCUSD", name: "Bitcoin", base: "BTC", quote: "USD", krakenPair: "XBTUSD", tradingViewSymbol: "KRAKEN:BTCUSD" },
  { symbol: "ETHUSD", name: "Ethereum", base: "ETH", quote: "USD", krakenPair: "ETHUSD", tradingViewSymbol: "KRAKEN:ETHUSD" },
  { symbol: "SOLUSD", name: "Solana", base: "SOL", quote: "USD", krakenPair: "SOLUSD", tradingViewSymbol: "KRAKEN:SOLUSD" },
  { symbol: "XRPUSD", name: "XRP", base: "XRP", quote: "USD", krakenPair: "XRPUSD", tradingViewSymbol: "KRAKEN:XRPUSD" }
] as const;

export type CryptoMarketSymbol = typeof cryptoMarketAssets[number]["symbol"];
export type CryptoMarketAsset = typeof cryptoMarketAssets[number];

export interface CryptoSpotQuote {
  readonly symbol: CryptoMarketSymbol;
  readonly last: number;
  readonly bid: number;
  readonly ask: number;
  readonly open24h: number;
  readonly high24h: number;
  readonly low24h: number;
  readonly volume24h: number;
  readonly change24hPercent: number;
  readonly asOf: string;
  readonly source: "Kraken Spot REST";
}

export interface CryptoMarketRow {
  readonly asset: CryptoMarketAsset;
  readonly quote: CryptoSpotQuote | null;
}

export interface CryptoMarketSnapshot {
  readonly rows: readonly CryptoMarketRow[];
  readonly externalDataDisabled: boolean;
}

type MarketFetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function arrayNumber(value: unknown, index: number): number | null {
  return Array.isArray(value) ? finiteNumber(value[index]) : null;
}

export function readCryptoMarketSymbol(value: unknown): CryptoMarketSymbol | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toUpperCase();
  return cryptoMarketAssets.some(asset => asset.symbol === normalized)
    ? normalized as CryptoMarketSymbol
    : null;
}

export function normalizeKrakenTicker(
  asset: CryptoMarketAsset,
  payload: unknown,
  asOfMs = Date.now()
): CryptoSpotQuote | null {
  const envelope = record(payload);
  if (!envelope || !Array.isArray(envelope.error) || envelope.error.length !== 0) return null;
  const result = record(envelope.result);
  if (!result) return null;
  const entries = Object.values(result);
  if (entries.length !== 1) return null;
  const ticker = record(entries[0]);
  if (!ticker) return null;

  const ask = arrayNumber(ticker.a, 0);
  const bid = arrayNumber(ticker.b, 0);
  const last = arrayNumber(ticker.c, 0);
  const volume24h = arrayNumber(ticker.v, 1);
  const low24h = arrayNumber(ticker.l, 1);
  const high24h = arrayNumber(ticker.h, 1);
  const open24h = finiteNumber(ticker.o);
  if ([ask,bid,last,volume24h,low24h,high24h,open24h].some(value => value === null) ||
      !Number.isSafeInteger(asOfMs) || asOfMs < 0 || open24h === 0) return null;

  const change24hPercent = ((last! - open24h!) / open24h!) * 100;
  if (!Number.isFinite(change24hPercent)) return null;

  return Object.freeze({
    symbol: asset.symbol,
    last: last!,
    bid: bid!,
    ask: ask!,
    open24h: open24h!,
    high24h: high24h!,
    low24h: low24h!,
    volume24h: volume24h!,
    change24hPercent,
    asOf: new Date(asOfMs).toISOString(),
    source: "Kraken Spot REST" as const
  });
}

async function readOneAsset(
  asset: CryptoMarketAsset,
  transport: MarketFetch
): Promise<CryptoSpotQuote | null> {
  const endpoint = new URL("https://api.kraken.com/0/public/Ticker");
  endpoint.searchParams.set("pair", asset.krakenPair);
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
    return null;
  }

  if (!response.ok || response.redirected ||
      !/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 256 * 1024) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  try {
    return normalizeKrakenTicker(asset, await response.json(), Date.now());
  } catch {
    return null;
  }
}

export async function readKrakenCryptoMarket(
  transport: MarketFetch = fetch,
  externalDataDisabled = isExternalMarketDataDisabled()
): Promise<CryptoMarketSnapshot> {
  if (externalDataDisabled) {
    return Object.freeze({
      rows: Object.freeze(cryptoMarketAssets.map(asset => Object.freeze({ asset, quote: null }))),
      externalDataDisabled: true
    });
  }
  const quotes = await Promise.all(cryptoMarketAssets.map(asset => readOneAsset(asset, transport)));
  return Object.freeze({
    rows: Object.freeze(cryptoMarketAssets.map((asset,index) => Object.freeze({ asset, quote: quotes[index] }))),
    externalDataDisabled: false
  });
}


export interface CryptoDepthLevel {
  readonly price: number;
  readonly volume: number;
  readonly timestampSeconds: number;
}

export interface CryptoOrderBook {
  readonly symbol: CryptoMarketSymbol;
  readonly bids: readonly CryptoDepthLevel[];
  readonly asks: readonly CryptoDepthLevel[];
  readonly spread: number | null;
  readonly spreadPercent: number | null;
  readonly asOf: string;
  readonly source: "Kraken Spot REST";
}

function normalizeKrakenDepthSide(value: unknown): readonly CryptoDepthLevel[] | null {
  if (!Array.isArray(value) || value.length > 10) return null;
  const result: CryptoDepthLevel[] = [];
  for (const raw of value.slice(0, 5)) {
    if (!Array.isArray(raw) || raw.length < 3) return null;
    const price = finiteNumber(raw[0]);
    const volume = finiteNumber(raw[1]);
    const timestampSeconds = finiteNumber(raw[2]);
    if (price === null || price <= 0 || volume === null || timestampSeconds === null) return null;
    result.push(Object.freeze({ price, volume, timestampSeconds }));
  }
  return Object.freeze(result);
}

export function normalizeKrakenDepth(
  asset: CryptoMarketAsset,
  payload: unknown,
  asOfMs = Date.now()
): CryptoOrderBook | null {
  const envelope = record(payload);
  if (!envelope || !Array.isArray(envelope.error) || envelope.error.length !== 0 ||
      !Number.isSafeInteger(asOfMs) || asOfMs < 0) return null;
  const result = record(envelope.result);
  if (!result) return null;
  const books = Object.values(result);
  if (books.length !== 1) return null;
  const book = record(books[0]);
  if (!book) return null;
  const bids = normalizeKrakenDepthSide(book.bids);
  const asks = normalizeKrakenDepthSide(book.asks);
  if (!bids || !asks) return null;
  const bestBid = bids[0]?.price ?? null;
  const bestAsk = asks[0]?.price ?? null;
  const spread = bestBid !== null && bestAsk !== null && bestAsk >= bestBid ? bestAsk - bestBid : null;
  const midpoint = bestBid !== null && bestAsk !== null ? (bestBid + bestAsk) / 2 : null;
  const spreadPercent = spread !== null && midpoint && midpoint > 0 ? (spread / midpoint) * 100 : null;
  return Object.freeze({
    symbol: asset.symbol,
    bids,
    asks,
    spread,
    spreadPercent,
    asOf: new Date(asOfMs).toISOString(),
    source: "Kraken Spot REST" as const
  });
}

export async function readKrakenOrderBook(
  asset: CryptoMarketAsset,
  transport: MarketFetch = fetch,
  externalDataDisabled = isExternalMarketDataDisabled()
): Promise<CryptoOrderBook | null> {
  if (externalDataDisabled) return null;
  const endpoint = new URL("https://api.kraken.com/0/public/Depth");
  endpoint.searchParams.set("pair", asset.krakenPair);
  endpoint.searchParams.set("count", "5");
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
    return null;
  }
  if (!response.ok || response.redirected ||
      !/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "")) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > 256 * 1024) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  try {
    return normalizeKrakenDepth(asset, await response.json(), Date.now());
  } catch {
    return null;
  }
}
