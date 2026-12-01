export const zerodhaProviderCode = "zerodha_kite" as const;
export const brokerEnvelopeVersion = "broker-read-evidence-aes-gcm-v1";
export const brokerKeyVersion = "zerodha-v1";
export const brokerStateTtlMs = 5 * 60_000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const safeProviderValue = /^[A-Za-z0-9_-]{3,256}$/;
const accountId = /^[A-Za-z0-9]{1,32}$/;
const statePattern = /^[0-9a-f]{64}$/;

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function hex(bytes: Uint8Array): string {
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("");
}

export function fromHex(value: string): Uint8Array<ArrayBuffer> {
  if (value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) throw new TypeError("Invalid hex.");
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index++) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export async function sha256Hex(value: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
}

export function validState(value: unknown): value is string {
  return typeof value === "string" && statePattern.test(value);
}

export function validProviderValue(value: unknown): value is string {
  return typeof value === "string" && safeProviderValue.test(value);
}

export function validAccountId(value: unknown): value is string {
  return typeof value === "string" && accountId.test(value);
}

export function buildKiteLoginUrl(apiKey: string, state: string): string {
  if (!validProviderValue(apiKey) || !validState(state)) throw new TypeError("Invalid Kite login input.");
  const url = new URL("https://kite.zerodha.com/connect/login");
  url.searchParams.set("v", "3");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("redirect_params", new URLSearchParams({ nivedge_state: state }).toString());
  return url.toString();
}

export async function kiteChecksum(apiKey: string, requestToken: string, apiSecret: string): Promise<string> {
  if (!validProviderValue(apiKey) || !validProviderValue(requestToken) ||
      typeof apiSecret !== "string" || apiSecret.length < 8 || apiSecret.length > 512 ||
      /[\u0000-\u001f\u007f]/.test(apiSecret)) {
    throw new TypeError("Invalid Kite token-exchange input.");
  }
  return sha256Hex(apiKey + requestToken + apiSecret);
}

export function nextKiteAccessExpiryMs(nowMs: number): number {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new TypeError("Invalid clock.");
  const ist = new Date(nowMs + 19_800_000);
  const expiry = Date.UTC(
    ist.getUTCFullYear(),
    ist.getUTCMonth(),
    ist.getUTCDate() + 1,
    0,
    30,
    0,
    0
  );
  if (!Number.isSafeInteger(expiry) || expiry <= nowMs || expiry - nowMs > 31 * 60 * 60 * 1000) {
    throw new TypeError("Invalid Kite expiry.");
  }
  return expiry;
}

export type KiteLogoutClassification = "revoked" | "already_revoked" | "retry";

export function classifyKiteLogoutResponse(status: number, payload: unknown): KiteLogoutClassification {
  if (!Number.isInteger(status) || status < 100 || status > 599) return "retry";
  if (status === 401 || status === 403) return "already_revoked";
  if (status !== 200) return "retry";
  const envelope = object(payload);
  return envelope?.status === "success" && envelope.data === true ? "revoked" : "retry";
}

export interface VerifiedDevelopmentClaims {
  readonly sub: string;
  readonly session_id: string;
  readonly aal: "aal1" | "aal2";
  readonly exp: number;
  readonly is_anonymous: false;
  readonly app_metadata: { readonly nivedge_development: true };
  readonly amr: readonly { readonly method: string; readonly timestamp: number }[];
}

export function verifyDevelopmentClaims(
  expectedUserId: string,
  claimsValue: unknown,
  nowSeconds: number,
  requireFreshTotp: boolean
): VerifiedDevelopmentClaims | null {
  const claims = object(claimsValue);
  if (!uuid.test(expectedUserId) || !claims || claims.sub !== expectedUserId ||
      typeof claims.session_id !== "string" || !uuid.test(claims.session_id) ||
      (claims.aal !== "aal1" && claims.aal !== "aal2") ||
      claims.is_anonymous === true || !Number.isSafeInteger(claims.exp) ||
      Number(claims.exp) <= nowSeconds || !Number.isSafeInteger(nowSeconds) || nowSeconds < 0 ||
      object(claims.app_metadata)?.nivedge_development !== true ||
      !Array.isArray(claims.amr) || claims.amr.length > 32) {
    return null;
  }

  const methods: { method: string; timestamp: number }[] = [];
  for (const entry of claims.amr) {
    const item = object(entry);
    if (!item || typeof item.method !== "string" || typeof item.timestamp !== "number" ||
        !Number.isSafeInteger(item.timestamp) || item.timestamp < 0 || item.timestamp > nowSeconds + 30) {
      return null;
    }
    methods.push({ method: item.method, timestamp: item.timestamp });
  }

  if (requireFreshTotp) {
    if (claims.aal !== "aal2" || methods.length === 0) return null;
    const latest = Math.max(...methods.map(method => method.timestamp));
    if (latest + 600 <= nowSeconds || !methods.some(method => method.method === "totp" && method.timestamp === latest)) {
      return null;
    }
  }

  return Object.freeze({
    sub: expectedUserId,
    session_id: claims.session_id,
    aal: claims.aal,
    exp: Number(claims.exp),
    is_anonymous: false,
    app_metadata: Object.freeze({ nivedge_development: true as const }),
    amr: Object.freeze(methods.map(method => Object.freeze({ ...method })))
  });
}

export function maskBrokerAccount(value: string): string {
  if (!validAccountId(value)) throw new TypeError("Invalid broker account.");
  if (value.length <= 4) return value[0] + "••" + value.at(-1);
  return value.slice(0, 2) + "••••" + value.slice(-2);
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function cleanCode(value: unknown, max = 80): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= max &&
    /^[A-Za-z0-9._& -]+$/.test(value) ? value : null;
}

export interface ReadonlyHolding {
  readonly symbol: string;
  readonly exchange: string;
  readonly product: string;
  readonly quantity: number;
  readonly averagePrice: number;
  readonly lastPrice: number;
  readonly pnl: number;
  readonly dayChangePercentage: number;
}
export interface ReadonlyPosition {
  readonly symbol: string;
  readonly exchange: string;
  readonly product: string;
  readonly quantity: number;
  readonly averagePrice: number;
  readonly lastPrice: number;
  readonly pnl: number;
  readonly m2m: number;
  readonly unrealised: number;
  readonly realised: number;
}

export function normalizeKiteHoldings(payload: unknown): readonly ReadonlyHolding[] | null {
  const envelope = object(payload);
  if (!envelope || envelope.status !== "success" || !Array.isArray(envelope.data) || envelope.data.length > 500) return null;
  const result: ReadonlyHolding[] = [];
  for (const raw of envelope.data) {
    const row = object(raw);
    if (!row) return null;
    const symbol = cleanCode(row.tradingsymbol);
    const exchange = cleanCode(row.exchange, 16);
    const product = cleanCode(row.product, 16);
    const values = [finite(row.quantity), finite(row.average_price), finite(row.last_price), finite(row.pnl), finite(row.day_change_percentage)];
    if (!symbol || !exchange || !product || values.some(value => value === null)) return null;
    result.push(Object.freeze({
      symbol, exchange, product,
      quantity: values[0]!, averagePrice: values[1]!, lastPrice: values[2]!,
      pnl: values[3]!, dayChangePercentage: values[4]!
    }));
  }
  return Object.freeze(result);
}

export function normalizeKitePositions(payload: unknown): readonly ReadonlyPosition[] | null {
  const envelope = object(payload);
  const data = object(envelope?.data);
  if (!envelope || envelope.status !== "success" || !data || !Array.isArray(data.net) || data.net.length > 500) return null;
  const result: ReadonlyPosition[] = [];
  for (const raw of data.net) {
    const row = object(raw);
    if (!row) return null;
    const symbol = cleanCode(row.tradingsymbol);
    const exchange = cleanCode(row.exchange, 16);
    const product = cleanCode(row.product, 16);
    const values = [
      finite(row.quantity), finite(row.average_price), finite(row.last_price),
      finite(row.pnl), finite(row.m2m), finite(row.unrealised), finite(row.realised)
    ];
    if (!symbol || !exchange || !product || values.some(value => value === null)) return null;
    result.push(Object.freeze({
      symbol, exchange, product,
      quantity: values[0]!, averagePrice: values[1]!, lastPrice: values[2]!,
      pnl: values[3]!, m2m: values[4]!, unrealised: values[5]!, realised: values[6]!
    }));
  }
  return Object.freeze(result);
}
