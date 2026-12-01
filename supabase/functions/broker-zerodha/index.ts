import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import {
  brokerEnvelopeVersion,
  brokerKeyVersion,
  brokerStateTtlMs,
  buildKiteLoginUrl,
  classifyKiteLogoutResponse,
  findKiteInstrumentMetadata,
  findKiteOptionChainContracts,
  fromHex,
  hex,
  kiteChecksum,
  kiteIndexSpotInstrument,
  kitePriceDivisor,
  maskBrokerAccount,
  nextKiteAccessExpiryMs,
  nextKiteInstrumentMasterRefreshMs,
  normalizeKiteHoldings,
  normalizeKiteIndexQuote,
  normalizeKiteMarketQuote,
  normalizeKiteOptionChainQuotes,
  normalizeKitePositions,
  parseKiteBinaryFrame,
  selectKiteOptionChainWindow,
  sha256Hex,
  validAccountId,
  validKiteInstrument,
  validProviderValue,
  validState,
  verifyDevelopmentClaims,
  type VerifiedDevelopmentClaims
} from "./core.ts";

const stableReturnOrigin = "https://nivedge.jagtapsumit192005.workers.dev";
const provider = "zerodha_kite";
const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const databaseUrl = Deno.env.get("SUPABASE_DB_URL") ?? "";
let publishableKey = "";
try {
  const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
  publishableKey = typeof keys?.default === "string" ? keys.default : "";
} catch {}

const apiKey = (Deno.env.get("NIVEDGE_ZERODHA_API_KEY") ?? "").trim();
const apiSecret = Deno.env.get("NIVEDGE_ZERODHA_API_SECRET") ?? "";
const brokerKeyHex = (Deno.env.get("NIVEDGE_BROKER_KEY_V1_HEX") ?? "").trim().toLowerCase();
const providerConfigured = validProviderValue(apiKey) && apiSecret.length >= 8 && apiSecret.length <= 512;
const encryptionConfigured = /^[0-9a-f]{64}$/.test(brokerKeyHex);
const databaseConfigured = /^postgres(?:ql)?:\/\//.test(databaseUrl);
const authConfigured = /^https:\/\/.+\.supabase\.co$/.test(supabaseUrl) && publishableKey.startsWith("sb_publishable_");
const runtimeReady = providerConfigured && encryptionConfigured && databaseConfigured && authConfigured;
const callbackUrl = supabaseUrl ? supabaseUrl + "/functions/v1/broker-zerodha?action=callback" : null;

const sql = databaseConfigured ? postgres(databaseUrl, {
  prepare: false,
  max: 1,
  idle_timeout: 20,
  connect_timeout: 10
}) : null;

const authClient = authConfigured ? createClient(supabaseUrl, publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
}) : null;

type KiteInstrumentMasterCacheEntry = {
  readonly csv: string;
  readonly fetchedAt: number;
  readonly refreshAfter: number;
};
const kiteInstrumentMasterCache = new Map<string, KiteInstrumentMasterCacheEntry>();
const kiteInstrumentMasterMaxBytes = 24 * 1024 * 1024;
const kiteInstrumentMasterMaxCachedExchanges = 2;


function responseHeaders(extra: HeadersInit = {}): Headers {
  return new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    ...Object.fromEntries(new Headers(extra))
  });
}
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: responseHeaders() });
}
function redirectBack(code: string): Response {
  const url = new URL("/development/brokers", stableReturnOrigin);
  url.searchParams.set("zerodha", code);
  return Response.redirect(url, 303);
}
function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}
function authorizationToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  return token.length >= 20 && token.length <= 16_384 ? token : null;
}
function approvedUser(user: unknown): user is { id: string; is_anonymous?: boolean; app_metadata: Record<string, unknown>; banned_until?: string | null } {
  if (!user || typeof user !== "object" || Array.isArray(user)) return false;
  const value = user as Record<string, unknown>;
  if (typeof value.id !== "string" || value.is_anonymous === true ||
      !value.app_metadata || typeof value.app_metadata !== "object" ||
      (value.app_metadata as Record<string, unknown>).nivedge_development !== true) return false;
  if (typeof value.banned_until === "string" && Date.parse(value.banned_until) > Date.now()) return false;
  return true;
}

async function verifiedIdentityToken(token: string, freshTotp: boolean): Promise<VerifiedDevelopmentClaims | null> {
  if (!authClient || token.length < 20 || token.length > 16_384) return null;
  const [userResult, claimsResult] = await Promise.all([
    authClient.auth.getUser(token),
    authClient.auth.getClaims(token)
  ]);
  if (userResult.error || claimsResult.error || !approvedUser(userResult.data.user)) return null;
  return verifyDevelopmentClaims(userResult.data.user.id, claimsResult.data?.claims, nowSeconds(), freshTotp);
}

async function verifiedIdentity(req: Request, freshTotp: boolean): Promise<VerifiedDevelopmentClaims | null> {
  const token = authorizationToken(req);
  return token ? verifiedIdentityToken(token, freshTotp) : null;
}

async function setRuntimeContext(tx: postgres.TransactionSql, claims: VerifiedDevelopmentClaims) {
  await tx.unsafe("set local statement_timeout = '8s'");
  await tx.unsafe("set local lock_timeout = '2s'");
  await tx.unsafe("set local role nivedge_broker_runtime");
  await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}::text, true) as configured`;
}

async function issueState(claims: VerifiedDevelopmentClaims, state: string): Promise<boolean> {
  if (!sql || !validState(state)) return false;
  const digest = await sha256Hex(state);
  const issuedAt = Date.now();
  const expiresAt = issuedAt + brokerStateTtlMs;
  const result = await sql.begin(async tx => {
    await setRuntimeContext(tx, claims);
    return tx`
      select private.runtime_issue_broker_state(
        ${claims.session_id}::uuid,
        ${digest}::text,
        ${claims.sub}::uuid,
        'zerodha_kite'::text,
        ${issuedAt}::bigint,
        ${expiresAt}::bigint
      ) as issued
    `;
  });
  return result.length === 1 && result[0]?.issued === true;
}

async function consumeCallbackState(rawState: string): Promise<{ userId: string; sessionId: string } | null> {
  if (!sql || !validState(rawState)) return null;
  const digest = await sha256Hex(rawState);
  const result = await sql.begin(async tx => {
    await tx.unsafe("set local statement_timeout = '8s'");
    await tx.unsafe("set local lock_timeout = '2s'");
    return tx`
      with eligible as materialized (
        select a.digest, a.user_id, a.session_id
        from private.broker_authorization_states a
        join auth.sessions s on s.id=a.session_id and s.user_id=a.user_id
        join auth.users u on u.id=a.user_id
        where a.digest=${digest}
          and a.provider_code='zerodha_kite'
          and a.issued_at_ms <= floor(extract(epoch from clock_timestamp())*1000)
          and a.expires_at_ms > floor(extract(epoch from clock_timestamp())*1000)
          and s.aal='aal2'
          and (s.not_after is null or s.not_after>clock_timestamp())
          and u.is_anonymous is not true
          and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
          and (u.banned_until is null or u.banned_until<=clock_timestamp())
        for update of a,s,u
      ), removed as (
        delete from private.broker_authorization_states a
        using eligible e
        where a.digest=e.digest
        returning a.user_id::text as "userId", a.session_id::text as "sessionId"
      )
      select "userId","sessionId" from removed
    `;
  });
  if (result.length !== 1 || typeof result[0]?.userId !== "string" || typeof result[0]?.sessionId !== "string") return null;
  return { userId: result[0].userId, sessionId: result[0].sessionId };
}

async function readJsonLimited(response: Response, limit = 2 * 1024 * 1024): Promise<unknown> {
  if (!/^application\/json(?:;|$)/i.test(response.headers.get("content-type") ?? "")) throw new Error("provider_invalid_content_type");
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > limit) throw new Error("provider_response_too_large");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("provider_empty_body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "", bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) {
        text += decoder.decode();
        return JSON.parse(text);
      }
      bytes += chunk.value.byteLength;
      if (bytes > limit) throw new Error("provider_response_too_large");
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

async function readTextLimited(response: Response, limit: number): Promise<string> {
  const type = (response.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (!["text/csv", "text/plain", "application/octet-stream"].includes(type)) {
    throw new Error("provider_invalid_content_type");
  }
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > limit) throw new Error("provider_response_too_large");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("provider_empty_body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "", bytes = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) {
        text += decoder.decode();
        return text;
      }
      bytes += chunk.value.byteLength;
      if (bytes > limit) throw new Error("provider_response_too_large");
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
}

function instrumentExchange(instrument: string): string {
  return instrument.slice(0, instrument.indexOf(":")).toUpperCase();
}

function cacheInstrumentMaster(exchange: string, csv: string, fetchedAt: number) {
  const entry: KiteInstrumentMasterCacheEntry = {
    csv,
    fetchedAt,
    refreshAfter: nextKiteInstrumentMasterRefreshMs(fetchedAt)
  };
  kiteInstrumentMasterCache.delete(exchange);
  kiteInstrumentMasterCache.set(exchange, entry);
  while (kiteInstrumentMasterCache.size > kiteInstrumentMasterMaxCachedExchanges) {
    const oldest = kiteInstrumentMasterCache.keys().next().value;
    if (typeof oldest !== "string") break;
    kiteInstrumentMasterCache.delete(oldest);
  }
  return entry;
}

async function kiteInstrumentMasterCsvRequest(
  exchange: string,
  accessToken: string
): Promise<{ csv: string; fetchedAt: number; refreshAfter: number; cache: "edge-memory-hit" | "provider-fetch" }> {
  if (!["NSE", "BSE", "NFO", "BFO", "MCX", "CDS"].includes(exchange) ||
      !validProviderValue(accessToken) || !validProviderValue(apiKey)) {
    throw new Error("invalid_instrument");
  }
  const now = Date.now();
  const cached = kiteInstrumentMasterCache.get(exchange);
  if (cached && cached.refreshAfter > now) {
    return { csv: cached.csv, fetchedAt: cached.fetchedAt, refreshAfter: cached.refreshAfter, cache: "edge-memory-hit" };
  }
  kiteInstrumentMasterCache.delete(exchange);

  const endpoint = new URL("https://api.kite.trade/instruments/" + encodeURIComponent(exchange));
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "GET",
      headers: {
        "X-Kite-Version": "3",
        "Authorization": "token " + apiKey + ":" + accessToken,
        "Accept": "text/csv"
      },
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(12_000)
    });
  } catch {
    throw new Error("provider_unavailable");
  }
  if (!response.ok || response.redirected) {
    void response.body?.cancel().catch(() => undefined);
    if (response.status === 401 || response.status === 403) throw new Error("reauthorization_required");
    if (response.status === 429) throw new Error("rate_limited");
    throw new Error("provider_unavailable");
  }
  const fetchedAt = Date.now();
  const csv = await readTextLimited(response, kiteInstrumentMasterMaxBytes);
  const entry = cacheInstrumentMaster(exchange, csv, fetchedAt);
  return { csv: entry.csv, fetchedAt: entry.fetchedAt, refreshAfter: entry.refreshAfter, cache: "provider-fetch" };
}

async function kiteInstrumentMasterRequest(
  instrument: string,
  accessToken: string
): Promise<{ metadata: ReturnType<typeof findKiteInstrumentMetadata>; fetchedAt: number; refreshAfter: number; cache: "edge-memory-hit" | "provider-fetch" }> {
  if (!validKiteInstrument(instrument)) throw new Error("invalid_instrument");
  const master = await kiteInstrumentMasterCsvRequest(instrumentExchange(instrument), accessToken);
  return {
    metadata: findKiteInstrumentMetadata(master.csv, instrument),
    fetchedAt: master.fetchedAt,
    refreshAfter: master.refreshAfter,
    cache: master.cache
  };
}


async function kiteRequest(path: "/user/profile" | "/portfolio/holdings" | "/portfolio/positions", accessToken: string): Promise<unknown> {
  if (!validProviderValue(accessToken) || !validProviderValue(apiKey)) throw new Error("provider_configuration_required");
  let response: Response;
  try {
    response = await fetch("https://api.kite.trade" + path, {
      method: "GET",
      headers: {
        "X-Kite-Version": "3",
        "Authorization": "token " + apiKey + ":" + accessToken,
        "Accept": "application/json"
      },
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    throw new Error("provider_unavailable");
  }
  if (!response.ok || response.redirected) {
    void response.body?.cancel().catch(() => undefined);
    if (response.status === 401 || response.status === 403) throw new Error("reauthorization_required");
    if (response.status === 429) throw new Error("rate_limited");
    throw new Error("provider_unavailable");
  }
  return readJsonLimited(response);
}


async function kiteQuoteRequest(instrument: string, accessToken: string): Promise<unknown> {
  if (!validKiteInstrument(instrument) || !validProviderValue(accessToken) || !validProviderValue(apiKey)) {
    throw new Error("invalid_instrument");
  }
  const endpoint = new URL("https://api.kite.trade/quote");
  endpoint.searchParams.append("i", instrument);
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "GET",
      headers: {
        "X-Kite-Version": "3",
        "Authorization": "token " + apiKey + ":" + accessToken,
        "Accept": "application/json"
      },
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    throw new Error("provider_unavailable");
  }
  if (!response.ok || response.redirected) {
    void response.body?.cancel().catch(() => undefined);
    if (response.status === 401 || response.status === 403) throw new Error("reauthorization_required");
    if (response.status === 429) throw new Error("rate_limited");
    throw new Error("provider_unavailable");
  }
  return readJsonLimited(response, 512 * 1024);
}

async function kiteBatchQuoteRequest(
  instruments: readonly string[],
  accessToken: string
): Promise<unknown> {
  if (!Array.isArray(instruments) || instruments.length < 1 || instruments.length > 122 ||
      new Set(instruments).size !== instruments.length ||
      instruments.some(instrument => !validKiteInstrument(instrument)) ||
      !validProviderValue(accessToken) || !validProviderValue(apiKey)) {
    throw new Error("invalid_instrument");
  }
  const endpoint = new URL("https://api.kite.trade/quote");
  for (const instrument of instruments) endpoint.searchParams.append("i", instrument);
  if (endpoint.toString().length > 16_000) throw new Error("provider_request_too_large");

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "GET",
      headers: {
        "X-Kite-Version": "3",
        "Authorization": "token " + apiKey + ":" + accessToken,
        "Accept": "application/json"
      },
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    throw new Error("provider_unavailable");
  }
  if (!response.ok || response.redirected) {
    void response.body?.cancel().catch(() => undefined);
    if (response.status === 401 || response.status === 403) throw new Error("reauthorization_required");
    if (response.status === 429) throw new Error("rate_limited");
    throw new Error("provider_unavailable");
  }
  return readJsonLimited(response, 2 * 1024 * 1024);
}

function profileAccount(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const envelope = payload as Record<string, unknown>;
  if (envelope.status !== "success" || !envelope.data || typeof envelope.data !== "object" || Array.isArray(envelope.data)) return null;
  const data = envelope.data as Record<string, unknown>;
  return data.broker === "ZERODHA" && validAccountId(data.user_id) ? data.user_id : null;
}

async function importBrokerKey(usage: "encrypt" | "decrypt"): Promise<CryptoKey | null> {
  if (!encryptionConfigured) return null;
  const material = fromHex(brokerKeyHex);
  try {
    return await crypto.subtle.importKey("raw", material, { name: "AES-GCM" }, false, [usage]);
  } finally {
    material.fill(0);
  }
}

function aad(userId: string, connectionId: string, expiresAtMs: number): Uint8Array {
  return new TextEncoder().encode(JSON.stringify([
    brokerEnvelopeVersion, "read_evidence", userId, connectionId, provider, brokerKeyVersion, expiresAtMs
  ]));
}

async function sealAccessToken(userId: string, connectionId: string, expiresAtMs: number, accessToken: string) {
  const key = await importBrokerKey("encrypt");
  if (!key || !validProviderValue(accessToken)) throw new Error("encryption_unavailable");
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({
    name: "AES-GCM", iv: nonce, additionalData: aad(userId, connectionId, expiresAtMs), tagLength: 128
  }, key, new TextEncoder().encode(accessToken));
  return { keyVersion: brokerKeyVersion, nonceHex: hex(nonce), ciphertextHex: hex(new Uint8Array(encrypted)) };
}

async function openAccessToken(row: {
  userId: string; connectionId: string; keyVersion: string; nonceHex: string; ciphertextHex: string; expiresAtMs: number
}): Promise<string | null> {
  if (row.keyVersion !== brokerKeyVersion || row.nonceHex.length !== 24 || !/^[0-9a-f]+$/.test(row.nonceHex) ||
      row.ciphertextHex.length < 34 || row.ciphertextHex.length > 16_416 || row.ciphertextHex.length % 2 !== 0 ||
      !/^[0-9a-f]+$/.test(row.ciphertextHex) || row.expiresAtMs <= Date.now()) return null;
  const key = await importBrokerKey("decrypt");
  if (!key) return null;
  try {
    const decrypted = await crypto.subtle.decrypt({
      name: "AES-GCM", iv: fromHex(row.nonceHex),
      additionalData: aad(row.userId, row.connectionId, row.expiresAtMs), tagLength: 128
    }, key, fromHex(row.ciphertextHex));
    const token = new TextDecoder("utf-8", { fatal: true }).decode(decrypted);
    return validProviderValue(token) ? token : null;
  } catch {
    return null;
  }
}

async function completeConnection(
  state: { userId: string; sessionId: string },
  providerAccountId: string,
  accessToken: string
): Promise<boolean> {
  if (!sql || !validAccountId(providerAccountId)) return false;
  const connectionId = crypto.randomUUID();
  const approvalId = crypto.randomUUID();
  const expiresAtMs = nextKiteAccessExpiryMs(Date.now());
  const envelope = await sealAccessToken(state.userId, connectionId, expiresAtMs, accessToken);
  const rows = await sql.begin(async tx => {
    await tx.unsafe("set local statement_timeout = '8s'");
    await tx.unsafe("set local lock_timeout = '2s'");
    const live = await tx`
      select exists(
        select 1 from auth.sessions s join auth.users u on u.id=s.user_id
        where s.id=${state.sessionId}::uuid and s.user_id=${state.userId}::uuid
          and s.aal='aal2' and (s.not_after is null or s.not_after>clock_timestamp())
          and u.is_anonymous is not true
          and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
          and (u.banned_until is null or u.banned_until<=clock_timestamp())
        for share of s,u
      ) as active
    `;
    if (live.length !== 1 || live[0]?.active !== true) throw new Error("session_expired");
    await tx`select pg_advisory_xact_lock(hashtextextended(${"zerodha-read:" + state.userId},0))`;
    const pending = await tx`
      select exists(
        select 1
        from private.broker_read_connections c
        join private.broker_read_credentials k on k.connection_id=c.id
        where c.owner_id=${state.userId}::uuid and c.provider_code='zerodha_kite'
          and c.enabled is false and c.revoked_at is not null
      ) as pending
    `;
    if (pending.length !== 1 || pending[0]?.pending === true) throw new Error("provider_revocation_pending");
    await tx`
      update private.broker_evidence_capture_approvals
      set enabled=false
      where owner_id=${state.userId}::uuid and provider_code='zerodha_kite' and enabled
    `;
    await tx`
      delete from private.broker_read_credentials k
      using private.broker_read_connections c
      where k.connection_id=c.id and c.owner_id=${state.userId}::uuid and c.provider_code='zerodha_kite'
        and c.enabled and c.revoked_at is null
    `;
    await tx`
      update private.broker_read_connections
      set enabled=false,
          revoked_at=coalesce(revoked_at,clock_timestamp()),
          revision=case when revision<9007199254740991 then revision+1 else revision end
      where owner_id=${state.userId}::uuid and provider_code='zerodha_kite' and enabled and revoked_at is null
    `;
    await tx`
      insert into private.broker_read_connections(id,owner_id,provider_code,provider_account_id,revision,enabled,revoked_at)
      values(${connectionId}::uuid,${state.userId}::uuid,'zerodha_kite',${providerAccountId},1,true,null)
    `;
    await tx`
      insert into private.broker_evidence_capture_approvals(
        id,owner_id,connection_id,provider_code,provider_account_id,rights_reference,valid_until,enabled
      ) values(
        ${approvalId}::uuid,${state.userId}::uuid,${connectionId}::uuid,'zerodha_kite',
        ${providerAccountId},'zerodha-readonly-portfolio-v1',
        to_timestamp(${expiresAtMs}::double precision/1000.0),true
      )
    `;
    await tx`
      insert into private.broker_read_credentials(
        connection_id,owner_id,provider_code,key_version,nonce_hex,ciphertext_hex,expires_at_ms
      ) values(
        ${connectionId}::uuid,${state.userId}::uuid,'zerodha_kite',
        ${envelope.keyVersion},${envelope.nonceHex},${envelope.ciphertextHex},${expiresAtMs}::bigint
      )
    `;
    return [{ stored: true }];
  });
  return rows.length === 1 && rows[0]?.stored === true;
}

type CurrentConnection = {
  connectionId: string;
  providerAccountId: string;
  expiresAtMs: number;
  revision: number;
  approvalId: string;
  approvalEnabled: boolean;
  approvalValidUntilMs: number;
};

type PendingRevocation = {
  connectionId: string;
  providerAccountId: string;
  expiresAtMs: number;
  revokedAt: string;
};

async function activeConnectionState(userId: string): Promise<CurrentConnection | null> {
  if (!sql) return null;
  const rows = await sql`
    select c.id::text as "connectionId", c.provider_account_id as "providerAccountId",
      c.revision::text as revision, k.expires_at_ms::text as "expiresAtMs",
      a.id::text as "approvalId", a.enabled as "approvalEnabled",
      floor(extract(epoch from a.valid_until)*1000)::bigint::text as "approvalValidUntilMs"
    from private.broker_read_connections c
    join private.broker_read_credentials k on k.connection_id=c.id and k.owner_id=c.owner_id and k.provider_code=c.provider_code
    join private.broker_evidence_capture_approvals a on a.connection_id=c.id and a.owner_id=c.owner_id and a.provider_code=c.provider_code
    where c.owner_id=${userId}::uuid and c.provider_code='zerodha_kite' and c.enabled and c.revoked_at is null
    order by c.id
    limit 2
  `;
  if (rows.length === 0) return null;
  if (rows.length !== 1 || typeof rows[0]?.connectionId !== "string" ||
      !validAccountId(rows[0]?.providerAccountId)) throw new Error("connection_state_ambiguous");
  const expiry = Number(rows[0].expiresAtMs);
  const revision = Number(rows[0].revision);
  const approvalValidUntilMs = Number(rows[0].approvalValidUntilMs);
  if (!Number.isSafeInteger(expiry) || !Number.isSafeInteger(revision) || revision < 1 ||
      !Number.isSafeInteger(approvalValidUntilMs) || typeof rows[0].approvalEnabled !== "boolean") {
    throw new Error("connection_state_invalid");
  }
  return {
    connectionId: rows[0].connectionId,
    providerAccountId: rows[0].providerAccountId,
    expiresAtMs: expiry,
    revision,
    approvalId: rows[0].approvalId,
    approvalEnabled: rows[0].approvalEnabled,
    approvalValidUntilMs
  };
}

async function pendingRevocation(userId: string): Promise<PendingRevocation | null> {
  if (!sql) return null;
  const rows = await sql`
    select c.id::text as "connectionId", c.provider_account_id as "providerAccountId",
      k.expires_at_ms::text as "expiresAtMs", c.revoked_at::text as "revokedAt"
    from private.broker_read_connections c
    join private.broker_read_credentials k on k.connection_id=c.id and k.owner_id=c.owner_id and k.provider_code=c.provider_code
    where c.owner_id=${userId}::uuid and c.provider_code='zerodha_kite'
      and c.enabled is false and c.revoked_at is not null
    order by c.revoked_at desc, c.id desc
    limit 2
  `;
  if (rows.length === 0) return null;
  if (rows.length !== 1 || typeof rows[0]?.connectionId !== "string" ||
      !validAccountId(rows[0]?.providerAccountId) || typeof rows[0]?.revokedAt !== "string") {
    throw new Error("pending_revocation_state_ambiguous");
  }
  const expiry = Number(rows[0].expiresAtMs);
  if (!Number.isSafeInteger(expiry)) throw new Error("pending_revocation_state_invalid");
  return {
    connectionId: rows[0].connectionId,
    providerAccountId: rows[0].providerAccountId,
    expiresAtMs: expiry,
    revokedAt: rows[0].revokedAt
  };
}

async function connectionSnapshot(userId: string) {
  const [active, pending] = await Promise.all([
    activeConnectionState(userId),
    pendingRevocation(userId)
  ]);
  return { active, pending };
}

async function currentConnection(userId: string): Promise<CurrentConnection | null> {
  const connection = await activeConnectionState(userId);
  if (!connection) return null;
  const now = Date.now();
  if (connection.expiresAtMs <= now || !connection.approvalEnabled || connection.approvalValidUntilMs <= now) return null;
  return connection;
}

async function assertFreshAal2DatabaseSession(tx: postgres.TransactionSql, claims: VerifiedDevelopmentClaims) {
  const live = await tx`
    select exists(
      select 1 from auth.sessions s join auth.users u on u.id=s.user_id
      where s.id=${claims.session_id}::uuid and s.user_id=${claims.sub}::uuid
        and s.aal='aal2' and (s.not_after is null or s.not_after>clock_timestamp())
        and u.is_anonymous is not true
        and u.raw_app_meta_data->'nivedge_development'='true'::jsonb
        and (u.banned_until is null or u.banned_until<=clock_timestamp())
      for share of s,u
    ) as active
  `;
  if (live.length !== 1 || live[0]?.active !== true) throw new Error("session_expired");
}

async function revocationCredential(
  claims: VerifiedDevelopmentClaims,
  connectionId: string,
  expiresAtMs: number
) {
  if (!sql) return null;
  const rows = await sql.begin(async tx => {
    await tx.unsafe("set local statement_timeout = '8s'");
    await tx.unsafe("set local lock_timeout = '2s'");
    await assertFreshAal2DatabaseSession(tx, claims);
    return tx`
      select k.key_version as "keyVersion", k.nonce_hex as "nonceHex",
        k.ciphertext_hex as "ciphertextHex", k.expires_at_ms::text as "expiresAtMs"
      from private.broker_read_connections c
      join private.broker_read_credentials k on k.connection_id=c.id and k.owner_id=c.owner_id and k.provider_code=c.provider_code
      where c.id=${connectionId}::uuid and c.owner_id=${claims.sub}::uuid and c.provider_code='zerodha_kite'
      limit 2
    `;
  });
  if (rows.length !== 1 || Number(rows[0]?.expiresAtMs) !== expiresAtMs) return null;
  return {
    userId: claims.sub,
    connectionId,
    keyVersion: rows[0]?.keyVersion,
    nonceHex: rows[0]?.nonceHex,
    ciphertextHex: rows[0]?.ciphertextHex,
    expiresAtMs
  };
}

async function stageLocalDisconnect(claims: VerifiedDevelopmentClaims, connectionId: string): Promise<boolean> {
  if (!sql) return false;
  return sql.begin(async tx => {
    await tx.unsafe("set local statement_timeout = '8s'");
    await tx.unsafe("set local lock_timeout = '2s'");
    await assertFreshAal2DatabaseSession(tx, claims);
    await tx`select pg_advisory_xact_lock(hashtextextended(${"zerodha-read:" + claims.sub},0))`;
    await tx`
      update private.broker_evidence_capture_approvals
      set enabled=false
      where owner_id=${claims.sub}::uuid and connection_id=${connectionId}::uuid and provider_code='zerodha_kite'
    `;
    const disabled = await tx`
      update private.broker_read_connections
      set enabled=false, revoked_at=coalesce(revoked_at,clock_timestamp()),
        revision=case when revision<9007199254740991 then revision+1 else revision end
      where id=${connectionId}::uuid and owner_id=${claims.sub}::uuid and provider_code='zerodha_kite'
        and enabled and revoked_at is null
      returning id
    `;
    return disabled.length === 1;
  });
}

async function finalizeLocalCredential(claims: VerifiedDevelopmentClaims, connectionId: string): Promise<void> {
  if (!sql) throw new Error("database_unavailable");
  await sql.begin(async tx => {
    await tx.unsafe("set local statement_timeout = '8s'");
    await tx.unsafe("set local lock_timeout = '2s'");
    await assertFreshAal2DatabaseSession(tx, claims);
    await tx`select pg_advisory_xact_lock(hashtextextended(${"zerodha-read:" + claims.sub},0))`;
    await tx`
      update private.broker_evidence_capture_approvals
      set enabled=false
      where owner_id=${claims.sub}::uuid and connection_id=${connectionId}::uuid and provider_code='zerodha_kite'
    `;
    await tx`
      update private.broker_read_connections
      set enabled=false, revoked_at=coalesce(revoked_at,clock_timestamp()),
        revision=case when enabled and revision<9007199254740991 then revision+1 else revision end
      where id=${connectionId}::uuid and owner_id=${claims.sub}::uuid and provider_code='zerodha_kite'
    `;
    await tx`
      delete from private.broker_read_credentials
      where connection_id=${connectionId}::uuid and owner_id=${claims.sub}::uuid and provider_code='zerodha_kite'
    `;
  });
}

async function readCredential(claims: VerifiedDevelopmentClaims, connection: CurrentConnection) {
  if (!sql) return null;
  const rows = await sql.begin(async tx => {
    await setRuntimeContext(tx, claims);
    return tx`
      select * from private.runtime_read_broker_credential(
        ${claims.session_id}::uuid,${claims.sub}::uuid,${connection.connectionId}::uuid,'zerodha_kite'::text
      )
    `;
  });
  if (rows.length !== 1) return null;
  const expiry = Number(rows[0]?.expiresAtMs);
  if (!Number.isSafeInteger(expiry) || expiry !== connection.expiresAtMs) return null;
  return {
    userId: claims.sub,
    connectionId: connection.connectionId,
    keyVersion: rows[0]?.keyVersion,
    nonceHex: rows[0]?.nonceHex,
    ciphertextHex: rows[0]?.ciphertextHex,
    expiresAtMs: expiry
  };
}

async function exchangeRequestToken(requestToken: string): Promise<{ accessToken: string; accountId: string } | null> {
  if (!providerConfigured || !validProviderValue(requestToken)) return null;
  const checksum = await kiteChecksum(apiKey, requestToken, apiSecret);
  let response: Response;
  try {
    response = await fetch("https://api.kite.trade/session/token", {
      method: "POST",
      headers: {
        "X-Kite-Version": "3",
        "Accept": "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({ api_key: apiKey, request_token: requestToken, checksum }),
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    return null;
  }
  if (!response.ok || response.redirected) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  const payload = await readJsonLimited(response, 256 * 1024).catch(() => null);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const envelope = payload as Record<string, unknown>;
  if (envelope.status !== "success" || !envelope.data || typeof envelope.data !== "object" || Array.isArray(envelope.data)) return null;
  const data = envelope.data as Record<string, unknown>;
  if (data.broker !== "ZERODHA" || !validAccountId(data.user_id) || !validProviderValue(data.access_token) ||
      (typeof data.api_key === "string" && data.api_key !== apiKey)) return null;
  return { accessToken: data.access_token, accountId: data.user_id };
}

async function readiness() {
  const missing: string[] = [];
  if (!validProviderValue(apiKey)) missing.push("NIVEDGE_ZERODHA_API_KEY");
  if (!(apiSecret.length >= 8 && apiSecret.length <= 512)) missing.push("NIVEDGE_ZERODHA_API_SECRET");
  if (!encryptionConfigured) missing.push("NIVEDGE_BROKER_KEY_V1_HEX");
  if (!databaseConfigured) missing.push("SUPABASE_DB_URL");
  if (!authConfigured) missing.push("SUPABASE_PUBLISHABLE_KEYS");
  return json({
    provider: provider,
    runtimeReady,
    callbackUrl,
    missingConfiguration: missing,
    orderSubmission: "disabled",
    dataScope: ["profile", "holdings", "positions", "market_quote_depth", "market_stream", "instrument_metadata", "option_chain_snapshot"],
    reviewedFlow: "zerodha-kite-connect-v3"
  });
}

async function invalidateKiteSession(accessToken: string) {
  if (!providerConfigured || !validProviderValue(accessToken)) return "retry" as const;
  const url = new URL("https://api.kite.trade/session/token");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("access_token", accessToken);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "DELETE",
      headers: { "X-Kite-Version": "3", "Accept": "application/json" },
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(8_000)
    });
  } catch {
    return "retry" as const;
  }
  if (response.redirected) {
    void response.body?.cancel().catch(() => undefined);
    return "retry" as const;
  }
  if (response.status === 401 || response.status === 403) {
    void response.body?.cancel().catch(() => undefined);
    return classifyKiteLogoutResponse(response.status, null);
  }
  const payload = await readJsonLimited(response, 64 * 1024).catch(() => null);
  return classifyKiteLogoutResponse(response.status, payload);
}

async function start(req: Request) {
  if (!runtimeReady || !sql) return json({ error: "provider_configuration_required" }, 503);
  const claims = await verifiedIdentity(req, true);
  if (!claims) return json({ error: "fresh_aal2_required" }, 403);

  const snapshot = await connectionSnapshot(claims.sub);
  if (snapshot.pending) return json({ error: "provider_revocation_pending" }, 409);
  if (snapshot.active) {
    const now = Date.now();
    const usable = snapshot.active.expiresAtMs > now &&
      snapshot.active.approvalEnabled && snapshot.active.approvalValidUntilMs > now;
    if (usable) return json({ error: "already_connected" }, 409);
    await finalizeLocalCredential(claims, snapshot.active.connectionId);
  }

  const state = hex(crypto.getRandomValues(new Uint8Array(32)));
  if (!await issueState(claims, state)) return json({ error: "authorization_state_unavailable" }, 503);
  return json({ loginUrl: buildKiteLoginUrl(apiKey, state), expiresInSeconds: brokerStateTtlMs / 1000 });
}

async function status(req: Request) {
  const claims = await verifiedIdentity(req, false);
  if (!claims) return json({ error: "authentication_required" }, 401);
  const snapshot = await connectionSnapshot(claims.sub);
  if (snapshot.pending) {
    return json({
      connected: false,
      state: "revocation_pending",
      revocationPending: true,
      provider,
      account: maskBrokerAccount(snapshot.pending.providerAccountId),
      expiresAt: new Date(snapshot.pending.expiresAtMs).toISOString(),
      revokedAt: snapshot.pending.revokedAt,
      orderSubmission: "disabled"
    });
  }
  if (snapshot.active) {
    const now = Date.now();
    const usable = snapshot.active.expiresAtMs > now &&
      snapshot.active.approvalEnabled && snapshot.active.approvalValidUntilMs > now;
    return json({
      connected: usable,
      state: usable ? "connected" : "expired",
      revocationPending: false,
      provider,
      account: maskBrokerAccount(snapshot.active.providerAccountId),
      expiresAt: new Date(snapshot.active.expiresAtMs).toISOString(),
      orderSubmission: "disabled"
    });
  }
  return json({
    connected: false,
    state: "not_connected",
    revocationPending: false,
    provider,
    orderSubmission: "disabled"
  });
}

async function disconnect(req: Request) {
  if (!runtimeReady || !sql) return json({ error: "provider_configuration_required" }, 503);
  const claims = await verifiedIdentity(req, true);
  if (!claims) return json({ error: "fresh_aal2_required" }, 403);

  const snapshot = await connectionSnapshot(claims.sub);
  const target = snapshot.active ?? snapshot.pending;
  if (!target) {
    return json({
      disconnected: true,
      state: "not_connected",
      providerRevoked: true,
      revocationPending: false,
      result: "already_disconnected"
    });
  }

  if (target.expiresAtMs <= Date.now()) {
    await finalizeLocalCredential(claims, target.connectionId);
    const remaining = await pendingRevocation(claims.sub);
    return json({
      disconnected: true,
      state: remaining ? "revocation_pending" : "not_connected",
      providerRevoked: true,
      revocationPending: Boolean(remaining),
      result: "expired_cleaned"
    });
  }

  if (snapshot.active) {
    const staged = await stageLocalDisconnect(claims, target.connectionId);
    if (!staged) return json({ error: "connection_state_changed" }, 409);
  }

  const envelope = await revocationCredential(claims, target.connectionId, target.expiresAtMs);
  if (!envelope) {
    return json({
      error: "provider_revocation_manual_required",
      disconnected: true,
      revocationPending: true
    }, 409);
  }
  const accessToken = await openAccessToken(envelope);
  if (!accessToken) {
    return json({
      error: "provider_revocation_manual_required",
      disconnected: true,
      revocationPending: true
    }, 409);
  }

  const providerOutcome = await invalidateKiteSession(accessToken);
  if (providerOutcome === "retry") {
    return json({
      disconnected: true,
      state: "revocation_pending",
      providerRevoked: false,
      revocationPending: true,
      result: "provider_retry_required"
    }, 202);
  }

  await finalizeLocalCredential(claims, target.connectionId);
  const remaining = await pendingRevocation(claims.sub);
  return json({
    disconnected: true,
    state: remaining ? "revocation_pending" : "not_connected",
    providerRevoked: true,
    revocationPending: Boolean(remaining),
    result: providerOutcome
  });
}

async function portfolio(req: Request) {
  if (!runtimeReady) return json({ error: "provider_configuration_required" }, 503);
  const claims = await verifiedIdentity(req, true);
  if (!claims) return json({ error: "fresh_aal2_required" }, 403);
  const snapshot = await connectionSnapshot(claims.sub);
  if (snapshot.pending) return json({ error: "provider_revocation_pending" }, 409);
  const connection = await currentConnection(claims.sub);
  if (!connection) return json({ error: snapshot.active ? "reauthorization_required" : "not_connected" }, 409);
  const envelope = await readCredential(claims, connection);
  if (!envelope) return json({ error: "credential_unavailable" }, 409);
  const accessToken = await openAccessToken(envelope);
  if (!accessToken) {
    await finalizeLocalCredential(claims, connection.connectionId);
    return json({ error: "reauthorization_required" }, 401);
  }

  try {
    const profile = await kiteRequest("/user/profile", accessToken);
    if (profileAccount(profile) !== connection.providerAccountId) {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: "broker_account_mismatch" }, 409);
    }
    const [holdingsPayload, positionsPayload] = await Promise.all([
      kiteRequest("/portfolio/holdings", accessToken),
      kiteRequest("/portfolio/positions", accessToken)
    ]);
    const holdings = normalizeKiteHoldings(holdingsPayload);
    const positions = normalizeKitePositions(positionsPayload);
    if (!holdings || !positions) return json({ error: "provider_response_invalid" }, 502);
    return json({
      provider,
      account: maskBrokerAccount(connection.providerAccountId),
      asOf: new Date().toISOString(),
      holdings,
      positions,
      orderSubmission: "disabled",
      persistence: "none"
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "provider_unavailable";
    if (code === "reauthorization_required") {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: code }, 401);
    }
    const statusCode = code === "rate_limited" ? 429 : 502;
    return json({ error: code }, statusCode);
  }
}


async function marketQuote(req: Request) {
  if (!runtimeReady) return json({ error: "provider_configuration_required" }, 503);
  const claims = await verifiedIdentity(req, true);
  if (!claims) return json({ error: "fresh_aal2_required" }, 403);
  const instrument = new URL(req.url).searchParams.get("instrument");
  if (!validKiteInstrument(instrument)) return json({ error: "invalid_instrument" }, 400);

  const snapshot = await connectionSnapshot(claims.sub);
  if (snapshot.pending) return json({ error: "provider_revocation_pending" }, 409);
  const connection = await currentConnection(claims.sub);
  if (!connection) return json({ error: snapshot.active ? "reauthorization_required" : "not_connected" }, 409);
  const envelope = await readCredential(claims, connection);
  if (!envelope) return json({ error: "credential_unavailable" }, 409);
  const accessToken = await openAccessToken(envelope);
  if (!accessToken) {
    await finalizeLocalCredential(claims, connection.connectionId);
    return json({ error: "reauthorization_required" }, 401);
  }

  try {
    const profile = await kiteRequest("/user/profile", accessToken);
    if (profileAccount(profile) !== connection.providerAccountId) {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: "broker_account_mismatch" }, 409);
    }
    const providerPayload = await kiteQuoteRequest(instrument, accessToken);
    const quote = normalizeKiteMarketQuote(providerPayload, instrument);
    if (!quote) return json({ error: "provider_response_invalid" }, 502);
    return json({
      provider,
      account: maskBrokerAccount(connection.providerAccountId),
      asOf: new Date().toISOString(),
      quote,
      orderSubmission: "disabled",
      persistence: "none"
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "provider_unavailable";
    if (code === "reauthorization_required") {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: code }, 401);
    }
    const statusCode = code === "invalid_instrument" ? 400 : code === "rate_limited" ? 429 : 502;
    return json({ error: code }, statusCode);
  }
}


function validRequestedExpiry(value: string | null): value is string | null {
  if (value === null) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

async function optionChain(req: Request) {
  if (!runtimeReady) return json({ error: "provider_configuration_required" }, 503);
  const claims = await verifiedIdentity(req, true);
  if (!claims) return json({ error: "fresh_aal2_required" }, 403);

  const url = new URL(req.url);
  const underlying = (url.searchParams.get("underlying") ?? "").trim().toUpperCase();
  const requestedExpiry = url.searchParams.get("expiry");
  const spotInstrument = kiteIndexSpotInstrument(underlying);
  if (!spotInstrument || !validRequestedExpiry(requestedExpiry)) {
    return json({ error: "invalid_option_chain_request" }, 400);
  }

  const snapshot = await connectionSnapshot(claims.sub);
  if (snapshot.pending) return json({ error: "provider_revocation_pending" }, 409);
  const connection = await currentConnection(claims.sub);
  if (!connection) return json({ error: snapshot.active ? "reauthorization_required" : "not_connected" }, 409);
  const envelope = await readCredential(claims, connection);
  if (!envelope) return json({ error: "credential_unavailable" }, 409);
  const accessToken = await openAccessToken(envelope);
  if (!accessToken) {
    await finalizeLocalCredential(claims, connection.connectionId);
    return json({ error: "reauthorization_required" }, 401);
  }

  try {
    const profile = await kiteRequest("/user/profile", accessToken);
    if (profileAccount(profile) !== connection.providerAccountId) {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: "broker_account_mismatch" }, 409);
    }

    const master = await kiteInstrumentMasterCsvRequest("NFO", accessToken);
    const contracts = findKiteOptionChainContracts(
      master.csv,
      underlying,
      requestedExpiry,
      Date.now()
    );
    if (!contracts) return json({ error: "option_chain_contracts_unavailable" }, 404);

    const spot = normalizeKiteIndexQuote(
      await kiteQuoteRequest(spotInstrument, accessToken),
      spotInstrument
    );
    if (!spot) return json({ error: "provider_response_invalid" }, 502);

    const selectedPairs = selectKiteOptionChainWindow(
      contracts.pairs,
      spot.lastPrice,
      31
    );
    const instruments = selectedPairs.flatMap(pair => [
      pair.call.instrument,
      pair.put.instrument
    ]);
    const quoteSnapshot = normalizeKiteOptionChainQuotes(
      await kiteBatchQuoteRequest(instruments, accessToken),
      selectedPairs
    );
    if (!quoteSnapshot) return json({ error: "provider_response_invalid" }, 502);

    const asOf = new Date().toISOString();
    const observedAt = new Date(Math.min(
      Date.parse(spot.observedAt),
      Date.parse(quoteSnapshot.observedAt)
    )).toISOString();

    return json({
      provider,
      account: maskBrokerAccount(connection.providerAccountId),
      asOf,
      chain: {
        underlying,
        exchange: "NSE",
        segment: "NFO",
        expiry: contracts.expiry,
        underlyingPrice: spot.lastPrice,
        indiaVix: null,
        sourceReference: "zerodha-kite-user-scoped:" + underlying + ":" + contracts.expiry,
        sourceLabel: "Zerodha Kite user-scoped full quote snapshot",
        observedAt,
        receivedAt: asOf,
        strikes: quoteSnapshot.strikes.map(row => ({
          strike: row.strike,
          call: {
            ltp: row.call.ltp,
            bid: row.call.bid,
            ask: row.call.ask,
            volume: row.call.volume,
            openInterest: row.call.openInterest,
            changeInOpenInterest: null,
            impliedVolatility: null,
            delta: null,
            gamma: null,
            theta: null,
            vega: null
          },
          put: {
            ltp: row.put.ltp,
            bid: row.put.bid,
            ask: row.put.ask,
            volume: row.put.volume,
            openInterest: row.put.openInterest,
            changeInOpenInterest: null,
            impliedVolatility: null,
            delta: null,
            gamma: null,
            theta: null,
            vega: null
          }
        }))
      },
      coverage: "partial_or_unknown",
      selection: {
        mode: "nearest_strikes",
        requestedExpiry,
        selectedExpiry: contracts.expiry,
        strikeCount: selectedPairs.length,
        maxStrikeCount: 31
      },
      contracts: selectedPairs.map(pair => ({
        strike: pair.strike,
        call: {
          exchange: pair.call.exchange,
          instrument: pair.call.instrument,
          symbol: pair.call.symbol,
          instrumentToken: pair.call.instrumentToken,
          exchangeToken: pair.call.exchangeToken,
          name: pair.call.name,
          expiry: pair.call.expiry,
          strike: pair.call.strike,
          tickSize: pair.call.tickSize,
          lotSize: pair.call.lotSize,
          instrumentType: pair.call.instrumentType,
          segment: pair.call.segment
        },
        put: {
          exchange: pair.put.exchange,
          instrument: pair.put.instrument,
          symbol: pair.put.symbol,
          instrumentToken: pair.put.instrumentToken,
          exchangeToken: pair.put.exchangeToken,
          name: pair.put.name,
          expiry: pair.put.expiry,
          strike: pair.put.strike,
          tickSize: pair.put.tickSize,
          lotSize: pair.put.lotSize,
          instrumentType: pair.put.instrumentType,
          segment: pair.put.segment
        }
      })),
      source: "Zerodha Kite instruments v3 + full quote",
      providerGeneratedDailyInstrumentMaster: true,
      instrumentMasterRetrievedAt: new Date(master.fetchedAt).toISOString(),
      instrumentMasterRefreshAfter: new Date(master.refreshAfter).toISOString(),
      instrumentMasterCache: master.cache,
      orderSubmission: "disabled",
      persistence: "none",
      instrumentMasterPersistence: "ephemeral_edge_memory"
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "provider_unavailable";
    if (code === "reauthorization_required") {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: code }, 401);
    }
    const statusCode = code === "invalid_instrument" || code === "provider_request_too_large"
      ? 400
      : code === "rate_limited"
        ? 429
        : 502;
    return json({ error: code }, statusCode);
  }
}



async function instrumentMetadata(req: Request) {
  if (!runtimeReady) return json({ error: "provider_configuration_required" }, 503);
  const claims = await verifiedIdentity(req, true);
  if (!claims) return json({ error: "fresh_aal2_required" }, 403);
  const instrument = new URL(req.url).searchParams.get("instrument");
  if (!validKiteInstrument(instrument)) return json({ error: "invalid_instrument" }, 400);

  const snapshot = await connectionSnapshot(claims.sub);
  if (snapshot.pending) return json({ error: "provider_revocation_pending" }, 409);
  const connection = await currentConnection(claims.sub);
  if (!connection) return json({ error: snapshot.active ? "reauthorization_required" : "not_connected" }, 409);
  const envelope = await readCredential(claims, connection);
  if (!envelope) return json({ error: "credential_unavailable" }, 409);
  const accessToken = await openAccessToken(envelope);
  if (!accessToken) {
    await finalizeLocalCredential(claims, connection.connectionId);
    return json({ error: "reauthorization_required" }, 401);
  }

  try {
    const profile = await kiteRequest("/user/profile", accessToken);
    if (profileAccount(profile) !== connection.providerAccountId) {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: "broker_account_mismatch" }, 409);
    }
    const result = await kiteInstrumentMasterRequest(instrument, accessToken);
    if (!result.metadata) return json({ error: "instrument_not_found" }, 404);
    return json({
      provider,
      account: maskBrokerAccount(connection.providerAccountId),
      asOf: new Date().toISOString(),
      source: "Zerodha Kite instruments v3",
      providerGeneratedDaily: true,
      retrievedAt: new Date(result.fetchedAt).toISOString(),
      refreshAfter: new Date(result.refreshAfter).toISOString(),
      masterCache: result.cache,
      metadata: result.metadata,
      orderSubmission: "disabled",
      accountPersistence: "none",
      instrumentMasterPersistence: "ephemeral_edge_memory"
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "provider_unavailable";
    if (code === "reauthorization_required") {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: code }, 401);
    }
    const statusCode = code === "invalid_instrument" ? 400 :
      code === "rate_limited" ? 429 :
      code === "provider_response_too_large" || code === "provider_invalid_content_type" ? 502 : 502;
    return json({ error: code }, statusCode);
  }
}


const zerodhaStreamProtocol = "nivedge-zerodha-v1";
const zerodhaStreamStaleAfterMs = 25_000;
const zerodhaStreamWatchdogEveryMs = 5_000;

function streamJwt(req: Request): string | null {
  const raw = req.headers.get("sec-websocket-protocol");
  if (!raw || raw.length > 20_000) return null;
  const protocols = raw.split(",").map(value => value.trim()).filter(Boolean);
  if (!protocols.includes(zerodhaStreamProtocol)) return null;
  const jwtProtocol = protocols.find(value => value.startsWith("jwt-"));
  if (!jwtProtocol) return null;
  const token = jwtProtocol.slice(4);
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) &&
    token.length >= 20 && token.length <= 16_384 ? token : null;
}

function socketSend(socket: WebSocket, payload: unknown): boolean {
  if (socket.readyState !== WebSocket.OPEN) return false;
  try {
    socket.send(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

async function zerodhaMarketStream(req: Request): Promise<Response> {
  if (!runtimeReady) return json({ error: "provider_configuration_required" }, 503);
  if ((req.headers.get("upgrade") ?? "").toLowerCase() !== "websocket") {
    return json({ error: "websocket_upgrade_required" }, 426);
  }
  if (req.headers.get("origin") !== stableReturnOrigin) {
    return json({ error: "origin_denied" }, 403);
  }
  const token = streamJwt(req);
  if (!token) return json({ error: "stream_authentication_required" }, 403);
  const claims = await verifiedIdentityToken(token, true);
  if (!claims) return json({ error: "fresh_aal2_required" }, 403);

  const url = new URL(req.url);
  const instrument = url.searchParams.get("instrument");
  if (!validKiteInstrument(instrument)) return json({ error: "invalid_instrument" }, 400);
  const priceDivisor = kitePriceDivisor(instrument);
  if (!priceDivisor) return json({ error: "invalid_instrument" }, 400);

  const snapshot = await connectionSnapshot(claims.sub);
  if (snapshot.pending) return json({ error: "provider_revocation_pending" }, 409);
  const connection = await currentConnection(claims.sub);
  if (!connection) return json({ error: snapshot.active ? "reauthorization_required" : "not_connected" }, 409);
  const envelope = await readCredential(claims, connection);
  if (!envelope) return json({ error: "credential_unavailable" }, 409);
  const accessToken = await openAccessToken(envelope);
  if (!accessToken) {
    await finalizeLocalCredential(claims, connection.connectionId);
    return json({ error: "reauthorization_required" }, 401);
  }

  let marketQuote;
  try {
    const profile = await kiteRequest("/user/profile", accessToken);
    if (profileAccount(profile) !== connection.providerAccountId) {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: "broker_account_mismatch" }, 409);
    }
    marketQuote = normalizeKiteMarketQuote(await kiteQuoteRequest(instrument, accessToken), instrument);
    if (!marketQuote) return json({ error: "provider_response_invalid" }, 502);
  } catch (error) {
    const code = error instanceof Error ? error.message : "provider_unavailable";
    if (code === "reauthorization_required") {
      await finalizeLocalCredential(claims, connection.connectionId);
      return json({ error: code }, 401);
    }
    return json({ error: code }, code === "rate_limited" ? 429 : 502);
  }

  const edgeRuntime = (globalThis as typeof globalThis & {
    EdgeRuntime?: { waitUntil(promise: Promise<void>): void }
  }).EdgeRuntime;
  if (!edgeRuntime?.waitUntil) return json({ error: "websocket_runtime_unavailable" }, 503);

  const { socket: browserSocket, response } = Deno.upgradeWebSocket(req, {
    protocol: zerodhaStreamProtocol,
    idleTimeout: 60
  });
  let providerSocket: WebSocket | null = null;
  let providerWatchdog: ReturnType<typeof setInterval> | null = null;
  let lastProviderActivityAt = 0;
  let resolved = false;
  let resolveLifetime: () => void = () => undefined;
  const lifetime = new Promise<void>(resolve => { resolveLifetime = resolve; });
  const finish = () => {
    if (resolved) return;
    resolved = true;
    if (providerWatchdog !== null) {
      clearInterval(providerWatchdog);
      providerWatchdog = null;
    }
    resolveLifetime();
  };
  const closeBoth = (reason: string) => {
    try {
      if (providerSocket && providerSocket.readyState < WebSocket.CLOSING) providerSocket.close(1000, reason.slice(0, 120));
    } catch {}
    try {
      if (browserSocket.readyState < WebSocket.CLOSING) browserSocket.close(1011, reason.slice(0, 120));
    } catch {}
    finish();
  };

  browserSocket.addEventListener("open", () => {
    socketSend(browserSocket, {
      type: "stream_status",
      provider,
      instrument,
      account: maskBrokerAccount(connection.providerAccountId),
      state: "connecting",
      orderSubmission: "disabled",
      persistence: "none"
    });
    const providerUrl = new URL("wss://ws.kite.trade");
    providerUrl.searchParams.set("api_key", apiKey);
    providerUrl.searchParams.set("access_token", accessToken);
    providerSocket = new WebSocket(providerUrl);
    providerSocket.binaryType = "arraybuffer";

    providerSocket.addEventListener("open", () => {
      if (!providerSocket) return;
      lastProviderActivityAt = Date.now();
      if (providerWatchdog !== null) clearInterval(providerWatchdog);
      providerWatchdog = setInterval(() => {
        if (resolved || !providerSocket || providerSocket.readyState !== WebSocket.OPEN) return;
        if (Date.now() - lastProviderActivityAt <= zerodhaStreamStaleAfterMs) return;
        socketSend(browserSocket, {
          type: "stream_status", provider, instrument, state: "degraded",
          detail: "Market data stopped arriving from Zerodha. Restart the stream after verifying connectivity.",
          reason: "provider_stream_stale",
          orderSubmission: "disabled", persistence: "none"
        });
        closeBoth("provider_stream_stale");
      }, zerodhaStreamWatchdogEveryMs);
      providerSocket.send(JSON.stringify({ a: "subscribe", v: [marketQuote.instrumentToken] }));
      providerSocket.send(JSON.stringify({ a: "mode", v: ["full", [marketQuote.instrumentToken]] }));
      socketSend(browserSocket, {
        type: "stream_status",
        provider,
        instrument,
        state: "live",
        orderSubmission: "disabled",
        persistence: "none"
      });
    });

    providerSocket.addEventListener("message", async event => {
      lastProviderActivityAt = Date.now();
      if (typeof event.data === "string") {
        let message: Record<string, unknown> | null = null;
        try {
          const parsed = JSON.parse(event.data);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) message = parsed as Record<string, unknown>;
        } catch {}
        if (message?.type === "error") {
          socketSend(browserSocket, {
            type: "stream_status", provider, instrument, state: "degraded",
            detail: "Zerodha rejected the market-data stream.",
            orderSubmission: "disabled", persistence: "none"
          });
          closeBoth("provider_stream_error");
        }
        // Order postbacks and broker messages are intentionally not relayed.
        return;
      }

      let frame: ArrayBuffer | null = null;
      if (event.data instanceof ArrayBuffer) frame = event.data;
      else if (event.data instanceof Blob && event.data.size <= 512 * 1024) {
        try { frame = await event.data.arrayBuffer(); } catch { frame = null; }
      }
      if (!frame) {
        closeBoth("invalid_market_frame");
        return;
      }
      const ticks = parseKiteBinaryFrame(frame, marketQuote.instrumentToken, priceDivisor);
      if (!ticks) {
        socketSend(browserSocket, {
          type: "stream_status", provider, instrument, state: "degraded",
          detail: "Invalid Zerodha market-data frame rejected.",
          orderSubmission: "disabled", persistence: "none"
        });
        closeBoth("invalid_market_frame");
        return;
      }
      for (const tick of ticks) {
        socketSend(browserSocket, {
          type: "market_tick",
          provider,
          source: "Zerodha Kite WebSocket v3",
          instrument,
          account: maskBrokerAccount(connection.providerAccountId),
          asOf: new Date().toISOString(),
          tick,
          orderSubmission: "disabled",
          persistence: "none"
        });
      }
    });

    providerSocket.addEventListener("error", () => {
      socketSend(browserSocket, {
        type: "stream_status", provider, instrument, state: "degraded",
        detail: "Zerodha market-data transport failed.",
        orderSubmission: "disabled", persistence: "none"
      });
      closeBoth("provider_transport_error");
    });
    providerSocket.addEventListener("close", () => closeBoth("provider_stream_closed"));
  });

  browserSocket.addEventListener("message", event => {
    if (event.data === "ping") {
      socketSend(browserSocket, { type: "pong", asOf: new Date().toISOString() });
      return;
    }
    try { browserSocket.close(1008, "client_messages_not_supported"); } catch {}
  });
  browserSocket.addEventListener("error", () => closeBoth("browser_stream_error"));
  browserSocket.addEventListener("close", () => closeBoth("browser_stream_closed"));

  edgeRuntime.waitUntil(lifetime);
  return response;
}

async function callback(req: Request) {
  if (!runtimeReady) return redirectBack("configuration-required");
  const url = new URL(req.url);
  if (url.searchParams.get("status") !== "success") return redirectBack("cancelled");
  const state = url.searchParams.get("nivedge_state");
  const requestToken = url.searchParams.get("request_token");
  if (!validState(state) || !validProviderValue(requestToken)) return redirectBack("invalid-callback");

  const consumed = await consumeCallbackState(state);
  if (!consumed) return redirectBack("state-expired");

  const exchanged = await exchangeRequestToken(requestToken);
  if (!exchanged) return redirectBack("token-exchange-failed");

  try {
    const profile = await kiteRequest("/user/profile", exchanged.accessToken);
    if (profileAccount(profile) !== exchanged.accountId) return redirectBack("account-mismatch");
    if (!await completeConnection(consumed, exchanged.accountId, exchanged.accessToken)) {
      return redirectBack("storage-failed");
    }
    return redirectBack("connected");
  } catch (error) {
    if (error instanceof Error && error.message === "provider_revocation_pending") {
      return redirectBack("revocation-pending");
    }
    return redirectBack("provider-verification-failed");
  }
}

Deno.serve(async req => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") ?? "readiness";
  try {
    if (req.method === "GET" && action === "readiness") return readiness();
    if (req.method === "GET" && action === "callback") return callback(req);
    if (req.method === "GET" && action === "stream") return zerodhaMarketStream(req);
    if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    if (action === "start") return start(req);
    if (action === "status") return status(req);
    if (action === "disconnect") return disconnect(req);
    if (action === "portfolio") return portfolio(req);
    if (action === "market-quote") return marketQuote(req);
    if (action === "instrument-metadata") return instrumentMetadata(req);
    if (action === "option-chain") return optionChain(req);
    return json({ error: "not_found" }, 404);
  } catch {
    return json({ error: "broker_control_plane_unavailable" }, 503);
  }
});
