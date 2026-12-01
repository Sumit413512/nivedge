import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv, getSupabasePublicConfig } from "@/lib/config/env";
import { parseSignedAuthenticationEvidence } from "@/modules/identity/authentication-evidence";
import { evaluateStepUp } from "@/modules/identity/step-up-policy";
import { validateOptionChainObservation, type OptionChainObservation } from "@/domain/options-market-data";

const functionName = "broker-zerodha";

export interface ZerodhaReadiness {
  readonly provider: "zerodha_kite";
  readonly runtimeReady: boolean;
  readonly callbackUrl: string | null;
  readonly missingConfiguration: readonly string[];
  readonly orderSubmission: "disabled";
  readonly dataScope: readonly string[];
}
export interface ZerodhaConnectionStatus {
  readonly connected: boolean;
  readonly state: "not_connected" | "connected" | "expired" | "revocation_pending";
  readonly revocationPending: boolean;
  readonly provider: "zerodha_kite";
  readonly account?: string;
  readonly expiresAt?: string;
  readonly revokedAt?: string;
  readonly orderSubmission: "disabled";
}
export interface ZerodhaInstrumentMetadata {
  readonly provider: "zerodha_kite";
  readonly account: string;
  readonly asOf: string;
  readonly source: "Zerodha Kite instruments v3";
  readonly providerGeneratedDaily: true;
  readonly retrievedAt: string;
  readonly refreshAfter: string;
  readonly masterCache: "edge-memory-hit" | "provider-fetch";
  readonly metadata: {
    readonly instrument: string;
    readonly instrumentToken: number;
    readonly exchangeToken: string;
    readonly symbol: string;
    readonly name: string | null;
    readonly expiry: string | null;
    readonly strike: number | null;
    readonly tickSize: number;
    readonly lotSize: number;
    readonly instrumentType: string;
    readonly segment: string;
    readonly exchange: string;
  };
  readonly orderSubmission: "disabled";
  readonly accountPersistence: "none";
  readonly instrumentMasterPersistence: "ephemeral_edge_memory";
}

export interface ZerodhaMarketQuote {
  readonly provider: "zerodha_kite";
  readonly account: string;
  readonly asOf: string;
  readonly quote: {
    readonly instrument: string;
    readonly instrumentToken: number;
    readonly exchangeTimestamp: string;
    readonly lastPrice: number;
    readonly lastQuantity: number;
    readonly averagePrice: number;
    readonly volume: number;
    readonly buyQuantity: number;
    readonly sellQuantity: number;
    readonly open: number;
    readonly high: number;
    readonly low: number;
    readonly close: number;
    readonly openInterest: number | null;
    readonly buyDepth: readonly { price: number; quantity: number; orders: number }[];
    readonly sellDepth: readonly { price: number; quantity: number; orders: number }[];
  };
  readonly orderSubmission: "disabled";
  readonly persistence: "none";
}

export interface ZerodhaOptionContractMetadata {
  readonly instrument: string;
  readonly symbol: string;
  readonly expiry: string;
  readonly strike: number;
  readonly tickSize: number;
  readonly lotSize: number;
  readonly instrumentType: "CE" | "PE";
  readonly segment: "NFO-OPT";
  readonly exchange: "NFO";
}

export interface ZerodhaOptionChainContractPair {
  readonly strike: number;
  readonly call: ZerodhaOptionContractMetadata;
  readonly put: ZerodhaOptionContractMetadata;
}

export interface ZerodhaOptionChainSnapshot {
  readonly provider: "zerodha_kite";
  readonly account: string;
  readonly asOf: string;
  readonly chain: OptionChainObservation;
  readonly coverage: "partial_or_unknown";
  readonly contracts: readonly ZerodhaOptionChainContractPair[];
  readonly selection: {
    readonly mode: "nearest_strikes";
    readonly requestedExpiry: string | null;
    readonly selectedExpiry: string;
    readonly strikeCount: number;
    readonly maxStrikeCount: 31;
  };
  readonly source: "Zerodha Kite instruments v3 + full quote";
  readonly providerGeneratedDailyInstrumentMaster: true;
  readonly instrumentMasterRetrievedAt: string;
  readonly instrumentMasterRefreshAfter: string;
  readonly instrumentMasterCache: "edge-memory-hit" | "provider-fetch";
  readonly orderSubmission: "disabled";
  readonly persistence: "none";
  readonly instrumentMasterPersistence: "ephemeral_edge_memory";
}

function parseZerodhaOptionContractMetadata(
  value: unknown,
  expectedExpiry: string,
  expectedStrike: number,
  expectedType: "CE" | "PE"
): ZerodhaOptionContractMetadata | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.instrument !== "string" ||
    typeof raw.symbol !== "string" ||
    raw.expiry !== expectedExpiry ||
    raw.strike !== expectedStrike ||
    typeof raw.tickSize !== "number" ||
    !Number.isFinite(raw.tickSize) ||
    raw.tickSize <= 0 ||
    typeof raw.lotSize !== "number" ||
    !Number.isSafeInteger(raw.lotSize) ||
    raw.lotSize <= 0 ||
    raw.lotSize > 10_000_000 ||
    raw.instrumentType !== expectedType ||
    raw.segment !== "NFO-OPT" ||
    raw.exchange !== "NFO"
  ) {
    return null;
  }
  const symbol = raw.symbol.trim().toUpperCase();
  if (
    !/^[A-Z0-9][A-Z0-9._& -]{0,79}$/.test(symbol) ||
    raw.instrument !== "NFO:" + symbol
  ) {
    return null;
  }
  return Object.freeze({
    instrument: raw.instrument,
    symbol,
    expiry: expectedExpiry,
    strike: expectedStrike,
    tickSize: raw.tickSize,
    lotSize: raw.lotSize,
    instrumentType: expectedType,
    segment: "NFO-OPT",
    exchange: "NFO"
  });
}

function parseZerodhaOptionContracts(
  value: unknown,
  chain: OptionChainObservation
): readonly ZerodhaOptionChainContractPair[] | null {
  if (!Array.isArray(value) || value.length !== chain.strikes.length) return null;
  const expectedStrikes = new Set(chain.strikes.map(row => row.strike));
  const seen = new Set<number>();
  const pairs: ZerodhaOptionChainContractPair[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const raw = item as Record<string, unknown>;
    if (
      typeof raw.strike !== "number" ||
      !Number.isFinite(raw.strike) ||
      raw.strike <= 0 ||
      !expectedStrikes.has(raw.strike) ||
      seen.has(raw.strike)
    ) {
      return null;
    }
    const call = parseZerodhaOptionContractMetadata(
      raw.call,
      chain.expiry,
      raw.strike,
      "CE"
    );
    const put = parseZerodhaOptionContractMetadata(
      raw.put,
      chain.expiry,
      raw.strike,
      "PE"
    );
    if (
      !call ||
      !put ||
      call.lotSize !== put.lotSize ||
      call.tickSize !== put.tickSize
    ) {
      return null;
    }
    seen.add(raw.strike);
    pairs.push(Object.freeze({ strike: raw.strike, call, put }));
  }

  if (seen.size !== expectedStrikes.size) return null;
  pairs.sort((left, right) => left.strike - right.strike);
  return Object.freeze(pairs);
}

export function parseZerodhaOptionChainSnapshot(value: unknown): ZerodhaOptionChainSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (raw.provider !== "zerodha_kite" || typeof raw.account !== "string" || raw.account.length < 1 || raw.account.length > 64 ||
      typeof raw.asOf !== "string" || !Number.isFinite(Date.parse(raw.asOf)) ||
      raw.coverage !== "partial_or_unknown" || raw.source !== "Zerodha Kite instruments v3 + full quote" ||
      raw.providerGeneratedDailyInstrumentMaster !== true || raw.orderSubmission !== "disabled" ||
      raw.persistence !== "none" || raw.instrumentMasterPersistence !== "ephemeral_edge_memory" ||
      (raw.instrumentMasterCache !== "edge-memory-hit" && raw.instrumentMasterCache !== "provider-fetch") ||
      typeof raw.instrumentMasterRetrievedAt !== "string" || !Number.isFinite(Date.parse(raw.instrumentMasterRetrievedAt)) ||
      typeof raw.instrumentMasterRefreshAfter !== "string" || !Number.isFinite(Date.parse(raw.instrumentMasterRefreshAfter)) ||
      !Array.isArray(raw.contracts) ||
      !raw.selection || typeof raw.selection !== "object" || Array.isArray(raw.selection)) return null;

  const selection = raw.selection as Record<string, unknown>;
  if (selection.mode !== "nearest_strikes" ||
      !(selection.requestedExpiry === null || (typeof selection.requestedExpiry === "string" && /^\d{4}-\d{2}-\d{2}$/.test(selection.requestedExpiry))) ||
      typeof selection.selectedExpiry !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(selection.selectedExpiry) ||
      !Number.isSafeInteger(selection.strikeCount) || Number(selection.strikeCount) < 1 || Number(selection.strikeCount) > 31 ||
      selection.maxStrikeCount !== 31) return null;

  let chain: OptionChainObservation;
  try {
    chain = validateOptionChainObservation(raw.chain as OptionChainObservation);
  } catch {
    return null;
  }
  if (chain.expiry !== selection.selectedExpiry || chain.strikes.length !== selection.strikeCount) return null;
  const contracts = parseZerodhaOptionContracts(raw.contracts, chain);
  if (!contracts || contracts.length !== selection.strikeCount) return null;

  return Object.freeze({
    provider: "zerodha_kite",
    account: raw.account,
    asOf: raw.asOf,
    chain,
    coverage: "partial_or_unknown",
    contracts,
    selection: Object.freeze({
      mode: "nearest_strikes",
      requestedExpiry: selection.requestedExpiry as string | null,
      selectedExpiry: selection.selectedExpiry,
      strikeCount: Number(selection.strikeCount),
      maxStrikeCount: 31
    }),
    source: "Zerodha Kite instruments v3 + full quote",
    providerGeneratedDailyInstrumentMaster: true,
    instrumentMasterRetrievedAt: raw.instrumentMasterRetrievedAt,
    instrumentMasterRefreshAfter: raw.instrumentMasterRefreshAfter,
    instrumentMasterCache: raw.instrumentMasterCache as "edge-memory-hit" | "provider-fetch",
    orderSubmission: "disabled",
    persistence: "none",
    instrumentMasterPersistence: "ephemeral_edge_memory"
  });
}

export interface ZerodhaPortfolio {
  readonly provider: "zerodha_kite";
  readonly account: string;
  readonly asOf: string;
  readonly holdings: readonly {
    symbol: string; exchange: string; product: string; quantity: number;
    averagePrice: number; lastPrice: number; pnl: number; dayChangePercentage: number;
  }[];
  readonly positions: readonly {
    symbol: string; exchange: string; product: string; quantity: number;
    averagePrice: number; lastPrice: number; pnl: number; m2m: number; unrealised: number; realised: number;
  }[];
  readonly orderSubmission: "disabled";
  readonly persistence: "none";
}

function edgeUrl(action: string, query?: { readonly instrument?: string; readonly underlying?: string; readonly expiry?: string }): string {
  const { url } = getSupabasePublicConfig();
  const endpoint = new URL("/functions/v1/" + functionName, url);
  endpoint.searchParams.set("action", action);
  if (query?.instrument) endpoint.searchParams.set("instrument", query.instrument);
  if (query?.underlying) endpoint.searchParams.set("underlying", query.underlying);
  if (query?.expiry) endpoint.searchParams.set("expiry", query.expiry);
  return endpoint.toString();
}

async function boundedJson(response: Response): Promise<unknown> {
  const type = response.headers.get("content-type") ?? "";
  if (!/^application\/json(?:;|$)/i.test(type)) return null;
  const length = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 512 * 1024) return null;
  try { return await response.json(); } catch { return null; }
}

export async function invokeZerodhaEdge(
  action: "readiness" | "start" | "status" | "disconnect" | "portfolio" | "market-quote" | "instrument-metadata" | "option-chain",
  accessToken?: string,
  query?: { readonly instrument?: string; readonly underlying?: string; readonly expiry?: string }
) {
  const { publishableKey } = getSupabasePublicConfig();
  const method = action === "readiness" ? "GET" : "POST";
  const headers: Record<string, string> = {
    apikey: publishableKey,
    accept: "application/json"
  };
  if (accessToken) headers.authorization = "Bearer " + accessToken;
  try {
    const response = await fetch(edgeUrl(action, query), {
      method,
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10_000)
    });
    return { ok: response.ok, status: response.status, body: await boundedJson(response) };
  } catch {
    return { ok: false, status: 503, body: { error: "broker_control_plane_unavailable" } };
  }
}

export async function verifiedDevelopmentAccessToken(
  client: SupabaseClient,
  expectedUserId: string
): Promise<{ accessToken: string; assurance: string | null; freshTotp: boolean } | null> {
  const [userResult, claimsResult] = await Promise.all([
    client.auth.getUser(),
    client.auth.getClaims()
  ]);
  if (userResult.error || claimsResult.error || userResult.data.user?.id !== expectedUserId ||
      claimsResult.data?.claims.sub !== expectedUserId) return null;

  const evidence = parseSignedAuthenticationEvidence(claimsResult.data.claims);
  if (!evidence) return null;
  const freshTotp = evaluateStepUp(evidence, "broker.connect").satisfied;

  // getSession() is used only to transport the already-verified raw access token
  // to the server-side Edge Function. It is never used as an authorization proof.
  const sessionResult = await client.auth.getSession();
  const accessToken = sessionResult.data.session?.access_token;
  if (sessionResult.error || typeof accessToken !== "string" || accessToken.length < 20) return null;
  return { accessToken, assurance: evidence.assuranceLevel, freshTotp };
}

export async function getZerodhaReadiness(): Promise<ZerodhaReadiness> {
  if (getPublicEnv().appEnv === "nivedge-product-rehearsal") {
    return {
      provider: "zerodha_kite", runtimeReady: false, callbackUrl: null,
      missingConfiguration: ["isolated-rehearsal"], orderSubmission: "disabled",
      dataScope: ["profile", "holdings", "positions", "market_quote_depth", "market_stream", "instrument_metadata", "option_chain_snapshot"]
    };
  }
  const result = await invokeZerodhaEdge("readiness");
  const body = result.body as Partial<ZerodhaReadiness> | null;
  if (!result.ok || !body || body.provider !== "zerodha_kite" || body.orderSubmission !== "disabled" ||
      typeof body.runtimeReady !== "boolean" || !Array.isArray(body.missingConfiguration) || !Array.isArray(body.dataScope)) {
    return {
      provider: "zerodha_kite", runtimeReady: false, callbackUrl: null,
      missingConfiguration: ["broker-control-plane-unavailable"], orderSubmission: "disabled",
      dataScope: ["profile", "holdings", "positions", "market_quote_depth", "market_stream", "instrument_metadata", "option_chain_snapshot"]
    };
  }
  return {
    provider: "zerodha_kite",
    runtimeReady: body.runtimeReady,
    callbackUrl: typeof body.callbackUrl === "string" ? body.callbackUrl : null,
    missingConfiguration: body.missingConfiguration.filter(value => typeof value === "string"),
    orderSubmission: "disabled",
    dataScope: body.dataScope.filter(value => typeof value === "string")
  };
}
