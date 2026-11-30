import { createCanonicalInstrumentRef, type CanonicalInstrumentRef } from "../../domain/broker";
import {
  validateMarketQuoteObservation, evaluateMarketQuoteFreshness, sameCanonicalInstrumentRef,
} from "../../domain/market-data";
import type { MarketQuoteProvider } from "./provider";

export const kitePaperProviderReference = "kite-connect";
const freshness = { policyReference: "development-paper-ingestion", maxAgeMs: 30_000, maxFutureSkewMs: 0 };
const quoteBytesLimit = 64 * 1024;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type JsonObject = Record<string, unknown>;
function object(value: unknown): JsonObject | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : undefined;
}

function exchangeTimestamp(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    throw new TypeError("Kite exchange timestamp is missing or malformed.");
  }
  const ms = Date.parse(value.replace(" ", "T") + "+05:30");
  if (!Number.isFinite(ms) || new Date(ms + 19_800_000).toISOString().slice(0, 19).replace("T", " ") !== value) {
    throw new TypeError("Kite exchange timestamp is invalid.");
  }
  return new Date(ms).toISOString();
}

function topOfBook(levels: unknown): number | null {
  if (!Array.isArray(levels) || levels.length === 0) return null;
  const first = object(levels[0]);
  if (first?.price === 0 && first.quantity === 0) return null;
  if (typeof first?.price !== "number" || typeof first.quantity !== "number" ||
      !Number.isSafeInteger(first.quantity) || first.quantity <= 0) {
    throw new TypeError("Kite quote depth is malformed.");
  }
  return first.price;
}

async function readQuoteBody(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Kite quote response has no body.");
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0;
    let json = "";
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) return JSON.parse(json + decoder.decode()) as unknown;
      bytes += chunk.value.byteLength;
      if (bytes > quoteBytesLimit) throw new Error("Kite quote response exceeds the permitted size.");
      json += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

export interface KitePaperInstrument {
  readonly instrument: CanonicalInstrumentRef;
  readonly instrumentToken: number;
}

/** Read-only, single-instrument transport; credentials are supplied only by a trusted caller. */
export function createKitePaperQuoteProvider(
  mapping: KitePaperInstrument,
  credentials: { readonly apiKey: string; readonly accessToken: string },
  transport: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): MarketQuoteProvider {
  const instrument = createCanonicalInstrumentRef(mapping.instrument);
  const instrumentToken = mapping.instrumentToken;
  if ((instrument.market !== "NSE" && instrument.market !== "BSE") ||
      !/^[A-Z0-9][A-Z0-9._&-]{0,39}$/.test(instrument.symbol) ||
      !Number.isSafeInteger(instrumentToken) || instrumentToken <= 0 || instrumentToken > 0xffffffff) {
    throw new TypeError("A reviewed Kite equity mapping is required.");
  }
  const { apiKey, accessToken } = credentials;
  if (![apiKey, accessToken].every(value => typeof value === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(value))) {
    throw new TypeError("Kite credentials are missing or malformed.");
  }
  const key = instrument.market + ":" + instrument.symbol;
  const url = new URL("https://api.kite.trade/quote");
  url.searchParams.set("i", key);

  return {
    async readQuote(requested) {
      if (!sameCanonicalInstrumentRef(instrument, requested)) {
        throw new TypeError("Requested instrument does not match the reviewed Kite mapping.");
      }
      const response = await transport(url.toString(), {
        headers: { Authorization: "token " + apiKey + ":" + accessToken, "X-Kite-Version": "3", Accept: "application/json" },
        method: "GET",
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      }).catch(() => { throw new Error("Kite quote request failed."); });
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        throw new Error("Kite quote service returned an unsuccessful response.");
      }
      let payload: JsonObject | undefined;
      try {
        payload = object(await readQuoteBody(response));
      } catch {
        throw new Error("Kite quote response is invalid.");
      }
      const data = object(payload?.data);
      if (payload?.status !== "success" || !data) throw new Error("Kite quote response is invalid.");
      if (!Object.hasOwn(data, key)) return null;
      const row = object(data[key]);
      if (row?.instrument_token !== instrumentToken || typeof row.last_price !== "number") {
        throw new TypeError("Kite quote does not match the reviewed instrument token.");
      }
      const depth = object(row.depth);
      return validateMarketQuoteObservation({
        instrument,
        sourceReference: kitePaperProviderReference,
        observedAt: exchangeTimestamp(row.timestamp),
        receivedAt: now().toISOString(),
        lastPrice: row.last_price,
        bid: topOfBook(depth?.buy),
        ask: topOfBook(depth?.sell),
      });
    },
  };
}

export interface KitePaperQuoteApproval {
  readonly approvalId: string;
  readonly userId: string;
  readonly requestId: string;
  readonly phase: "entry" | "exit";
  readonly providerReference: typeof kitePaperProviderReference;
  readonly evidenceKind: "licensed";
  readonly enabled: boolean;
  readonly validUntil: string;
  readonly instrument: CanonicalInstrumentRef;
}

export interface PaperQuoteIngestionPayload {
  readonly id: string;
  readonly approvalId: string;
  readonly userId: string;
  readonly requestId: string;
  readonly phase: "entry" | "exit";
  readonly instrument: CanonicalInstrumentRef;
  readonly observedAt: string;
  readonly lastPrice: number;
  readonly bid: number | null;
  readonly ask: number | null;
}

export type PaperQuoteIngestionSink = (payload: PaperQuoteIngestionPayload) => Promise<"ingested" | "already_ingested">;

/** One authorized read and at most one write. The database must recheck current rights before writing. */
export async function ingestApprovedKitePaperQuote(
  approval: KitePaperQuoteApproval,
  provider: MarketQuoteProvider,
  ingest: PaperQuoteIngestionSink,
  now: () => Date = () => new Date(),
): Promise<"denied" | "unavailable" | "stale" | "future" | "ingested" | "already_ingested"> {
  const scope = { ...approval, instrument: createCanonicalInstrumentRef(approval.instrument) };
  if (scope.enabled !== true || scope.evidenceKind !== "licensed" || scope.providerReference !== kitePaperProviderReference ||
      ![scope.approvalId, scope.userId, scope.requestId].every(value => uuid.test(value)) ||
      (scope.phase !== "entry" && scope.phase !== "exit")) return "denied";
  const deadline = Date.parse(scope.validUntil);
  if (!Number.isFinite(deadline) || deadline <= now().getTime()) return "denied";

  const observation = await provider.readQuote({ ...scope.instrument });
  const evaluatedAt = now();
  if (deadline <= evaluatedAt.getTime()) return "denied";
  if (!observation) return "unavailable";
  if (observation.sourceReference !== scope.providerReference ||
      !sameCanonicalInstrumentRef(observation.instrument, scope.instrument)) {
    throw new TypeError("Quote does not match the approved provider and instrument.");
  }
  const evaluation = evaluateMarketQuoteFreshness(observation, evaluatedAt.toISOString(), freshness);
  if (evaluation.status !== "fresh") return evaluation.status;
  const { observedAt, lastPrice, bid, ask } = evaluation.quote;
  const payload = {
    approvalId: scope.approvalId, userId: scope.userId, requestId: scope.requestId,
    phase: scope.phase, instrument: scope.instrument, observedAt, lastPrice, bid, ask,
  };
  const bytes = new TextEncoder().encode(JSON.stringify([
    payload.approvalId, payload.userId, payload.requestId, payload.phase, scope.instrument.market,
    scope.instrument.symbol, scope.instrument.instrumentId, scope.instrument.brokerInstrumentId ?? null,
    scope.instrument.optionContract ?? null, observedAt, lastPrice, bid, ask,
  ]));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).map(v => v.toString(16).padStart(2, "0")).join("");
  const id = digest.slice(0, 8) + "-" + digest.slice(8, 12) + "-8" + digest.slice(13, 16) +
    "-8" + digest.slice(17, 20) + "-" + digest.slice(20, 32);
  if (deadline <= now().getTime()) return "denied";
  return ingest({ id, ...payload });
}
