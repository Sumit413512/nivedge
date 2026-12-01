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


const reviewedKiteExchanges = new Set(["NSE", "BSE", "NFO", "BFO", "MCX", "CDS"]);

export function validKiteInstrument(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 5 || value.length > 96) return false;
  const separator = value.indexOf(":");
  if (separator <= 0 || separator !== value.lastIndexOf(":")) return false;
  const exchange = value.slice(0, separator).toUpperCase();
  const symbol = value.slice(separator + 1);
  return reviewedKiteExchanges.has(exchange) &&
    /^[A-Za-z0-9][A-Za-z0-9._& -]{0,79}$/.test(symbol);
}


export function nextKiteInstrumentMasterRefreshMs(nowMs: number): number {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0) throw new TypeError("Invalid clock.");
  const ist = new Date(nowMs + 19_800_000);
  let refresh = Date.UTC(
    ist.getUTCFullYear(),
    ist.getUTCMonth(),
    ist.getUTCDate(),
    8,
    35,
    0,
    0
  ) - 19_800_000;
  if (refresh <= nowMs) {
    refresh = Date.UTC(
      ist.getUTCFullYear(),
      ist.getUTCMonth(),
      ist.getUTCDate() + 1,
      8,
      35,
      0,
      0
    ) - 19_800_000;
  }
  if (!Number.isSafeInteger(refresh) || refresh <= nowMs || refresh - nowMs > 25 * 60 * 60 * 1000) {
    throw new TypeError("Invalid instrument master refresh.");
  }
  return refresh;
}

export interface ReadonlyKiteInstrumentMetadata {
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
}

function csvFields(line: string): string[] | null {
  if (line.length > 2048) return null;
  const fields: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index]!;
    if (quoted) {
      if (char === '"') {
        if (line[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        value += char;
      }
      continue;
    }
    if (char === '"') {
      if (value.length !== 0) return null;
      quoted = true;
    } else if (char === ",") {
      fields.push(value);
      value = "";
      if (fields.length > 12) return null;
    } else {
      value += char;
    }
  }
  if (quoted) return null;
  fields.push(value);
  return fields.length <= 12 ? fields : null;
}

function csvNumber(value: string, allowBlank: boolean): number | null {
  if (allowBlank && value === "") return null;
  if (!/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanInstrumentLabel(value: string): string | null {
  if (value === "") return null;
  return value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value) ? value : null;
}

function validExpiry(value: string): string | null {
  if (value === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value ? value : null;
}

const kiteInstrumentHeaders = [
  "instrument_token", "exchange_token", "tradingsymbol", "name", "last_price", "expiry",
  "strike", "tick_size", "lot_size", "instrument_type", "segment", "exchange"
] as const;

export function findKiteInstrumentMetadata(
  csv: string,
  instrument: string
): ReadonlyKiteInstrumentMetadata | null {
  if (!validKiteInstrument(instrument) || typeof csv !== "string" || csv.length < 20 ||
      csv.length > 24 * 1024 * 1024 || /\u0000/.test(csv)) return null;
  const separator = instrument.indexOf(":");
  const expectedExchange = instrument.slice(0, separator).toUpperCase();
  const expectedSymbol = instrument.slice(separator + 1).toUpperCase();
  const lines = csv.split(/\r?\n/);
  if (lines.length < 2 || lines.length > 250_000) return null;
  const header = csvFields(lines[0] ?? "");
  if (!header || header.length !== kiteInstrumentHeaders.length ||
      header.some((value, index) => value.trim() !== kiteInstrumentHeaders[index])) return null;

  let match: ReadonlyKiteInstrumentMetadata | null = null;
  for (let index = 1; index < lines.length; index++) {
    const line = lines[index]!;
    if (!line) continue;
    const fields = csvFields(line);
    if (!fields || fields.length !== kiteInstrumentHeaders.length) return null;
    const symbol = fields[2]!.trim().toUpperCase();
    const exchange = fields[11]!.trim().toUpperCase();
    if (symbol !== expectedSymbol || exchange !== expectedExchange) continue;
    if (match) return null;

    const instrumentToken = csvNumber(fields[0]!.trim(), false);
    const exchangeToken = fields[1]!.trim();
    const lastPrice = csvNumber(fields[4]!.trim(), false);
    const expiry = validExpiry(fields[5]!.trim());
    const strike = csvNumber(fields[6]!.trim(), true);
    const tickSize = csvNumber(fields[7]!.trim(), false);
    const lotSize = csvNumber(fields[8]!.trim(), false);
    const instrumentType = fields[9]!.trim().toUpperCase();
    const segment = fields[10]!.trim().toUpperCase();
    const name = cleanInstrumentLabel(fields[3]!);
    if (instrumentToken === null || !Number.isSafeInteger(instrumentToken) || instrumentToken <= 0 ||
        instrumentToken > 0xffff_ffff || !/^\d{1,20}$/.test(exchangeToken) ||
        lastPrice === null || lastPrice < 0 || tickSize === null || tickSize <= 0 ||
        lotSize === null || !Number.isSafeInteger(lotSize) || lotSize <= 0 || lotSize > 10_000_000 ||
        !/^[A-Z0-9_-]{1,24}$/.test(instrumentType) || !/^[A-Z0-9_-]{1,24}$/.test(segment) ||
        (fields[5]!.trim() !== "" && expiry === null) || (strike !== null && strike < 0)) return null;
    if ((instrumentType === "CE" || instrumentType === "PE") && (expiry === null || strike === null || strike <= 0)) return null;
    if (instrumentType === "FUT" && expiry === null) return null;

    match = Object.freeze({
      instrument: expectedExchange + ":" + symbol,
      instrumentToken,
      exchangeToken,
      symbol,
      name,
      expiry,
      strike: strike === 0 ? null : strike,
      tickSize,
      lotSize,
      instrumentType,
      segment,
      exchange
    });
  }
  return match;
}

export interface ReadonlyMarketDepthLevel {
  readonly price: number;
  readonly quantity: number;
  readonly orders: number;
}

export interface ReadonlyKiteMarketQuote {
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
  readonly buyDepth: readonly ReadonlyMarketDepthLevel[];
  readonly sellDepth: readonly ReadonlyMarketDepthLevel[];
}

function normalizeDepthSide(value: unknown): readonly ReadonlyMarketDepthLevel[] | null {
  if (!Array.isArray(value) || value.length > 20) return null;
  const levels: ReadonlyMarketDepthLevel[] = [];
  for (const raw of value.slice(0, 5)) {
    const row = object(raw);
    if (!row) return null;
    const price = finite(row.price);
    const quantity = finite(row.quantity);
    const orders = finite(row.orders);
    if (price === null || price < 0 || quantity === null || quantity < 0 ||
        orders === null || orders < 0 || !Number.isSafeInteger(quantity) || !Number.isSafeInteger(orders)) {
      return null;
    }
    levels.push(Object.freeze({ price, quantity, orders }));
  }
  return Object.freeze(levels);
}

export function normalizeKiteMarketQuote(
  payload: unknown,
  instrument: string
): ReadonlyKiteMarketQuote | null {
  if (!validKiteInstrument(instrument)) return null;
  const envelope = object(payload);
  const data = object(envelope?.data);
  if (!envelope || envelope.status !== "success" || !data ||
      Object.keys(data).length !== 1 || !(instrument in data)) return null;
  const quote = object(data[instrument]);
  const ohlc = object(quote?.ohlc);
  const depth = object(quote?.depth);
  const instrumentToken = finite(quote?.instrument_token);
  if (!quote || !ohlc || !depth || typeof quote.timestamp !== "string" ||
      quote.timestamp.length < 5 || quote.timestamp.length > 64 ||
      instrumentToken === null || !Number.isSafeInteger(instrumentToken) ||
      instrumentToken <= 0 || instrumentToken > 0xffff_ffff) return null;

  const values = [
    finite(quote.last_price), finite(quote.last_quantity), finite(quote.average_price),
    finite(quote.volume), finite(quote.buy_quantity), finite(quote.sell_quantity),
    finite(ohlc.open), finite(ohlc.high), finite(ohlc.low), finite(ohlc.close)
  ];
  if (values.some(value => value === null)) return null;
  if (!Number.isSafeInteger(values[1]!) || !Number.isSafeInteger(values[3]!) ||
      !Number.isSafeInteger(values[4]!) || !Number.isSafeInteger(values[5]!)) return null;

  const buyDepth = normalizeDepthSide(depth.buy);
  const sellDepth = normalizeDepthSide(depth.sell);
  if (!buyDepth || !sellDepth) return null;

  const oi = quote.oi === undefined || quote.oi === null ? null : finite(quote.oi);
  if (quote.oi !== undefined && quote.oi !== null && oi === null) return null;

  return Object.freeze({
    instrument,
    instrumentToken,
    exchangeTimestamp: quote.timestamp,
    lastPrice: values[0]!,
    lastQuantity: values[1]!,
    averagePrice: values[2]!,
    volume: values[3]!,
    buyQuantity: values[4]!,
    sellQuantity: values[5]!,
    open: values[6]!,
    high: values[7]!,
    low: values[8]!,
    close: values[9]!,
    openInterest: oi,
    buyDepth,
    sellDepth
  });
}


export type KiteStreamMode = "ltp" | "quote" | "full" | "index_quote" | "index_full";

export interface ReadonlyKiteStreamTick {
  readonly instrumentToken: number;
  readonly mode: KiteStreamMode;
  readonly lastPrice: number;
  readonly lastQuantity: number | null;
  readonly averagePrice: number | null;
  readonly volume: number | null;
  readonly buyQuantity: number | null;
  readonly sellQuantity: number | null;
  readonly open: number | null;
  readonly high: number | null;
  readonly low: number | null;
  readonly close: number | null;
  readonly priceChange: number | null;
  readonly lastTradeTimestamp: string | null;
  readonly exchangeTimestamp: string | null;
  readonly openInterest: number | null;
  readonly openInterestHigh: number | null;
  readonly openInterestLow: number | null;
  readonly buyDepth: readonly ReadonlyMarketDepthLevel[];
  readonly sellDepth: readonly ReadonlyMarketDepthLevel[];
}

export function kitePriceDivisor(instrument: string): number | null {
  if (!validKiteInstrument(instrument)) return null;
  const exchange = instrument.slice(0, instrument.indexOf(":")).toUpperCase();
  return exchange === "CDS" ? 10_000_000 : 100;
}

function unixSecondsIso(value: number): string | null {
  if (!Number.isSafeInteger(value) || value <= 0 || value > 4_102_444_800) return null;
  return new Date(value * 1000).toISOString();
}

function packetPrice(view: DataView, offset: number, divisor: number): number | null {
  if (offset < 0 || offset + 4 > view.byteLength || !Number.isFinite(divisor) || divisor <= 0) return null;
  const value = view.getInt32(offset, false) / divisor;
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function packetSignedPrice(view: DataView, offset: number, divisor: number): number | null {
  if (offset < 0 || offset + 4 > view.byteLength || !Number.isFinite(divisor) || divisor <= 0) return null;
  const value = view.getInt32(offset, false) / divisor;
  return Number.isFinite(value) ? value : null;
}

function emptyDepth(): readonly ReadonlyMarketDepthLevel[] {
  return Object.freeze([]);
}

function parseKitePacket(
  packet: DataView,
  expectedInstrumentToken: number,
  priceDivisor: number
): ReadonlyKiteStreamTick | null {
  if (packet.byteLength < 8) return null;
  const instrumentToken = packet.getUint32(0, false);
  if (instrumentToken !== expectedInstrumentToken) return null;
  const lastPrice = packetPrice(packet, 4, priceDivisor);
  if (lastPrice === null) return null;

  if (packet.byteLength === 8) {
    return Object.freeze({
      instrumentToken, mode: "ltp", lastPrice,
      lastQuantity: null, averagePrice: null, volume: null, buyQuantity: null, sellQuantity: null,
      open: null, high: null, low: null, close: null, priceChange: null,
      lastTradeTimestamp: null, exchangeTimestamp: null,
      openInterest: null, openInterestHigh: null, openInterestLow: null,
      buyDepth: emptyDepth(), sellDepth: emptyDepth()
    });
  }

  if (packet.byteLength === 28 || packet.byteLength === 32) {
    const high = packetPrice(packet, 8, priceDivisor);
    const low = packetPrice(packet, 12, priceDivisor);
    const open = packetPrice(packet, 16, priceDivisor);
    const close = packetPrice(packet, 20, priceDivisor);
    const priceChange = packetSignedPrice(packet, 24, priceDivisor);
    if ([high, low, open, close, priceChange].some(value => value === null) || low! > high!) return null;
    const exchangeTimestamp = packet.byteLength === 32 ? unixSecondsIso(packet.getUint32(28, false)) : null;
    return Object.freeze({
      instrumentToken,
      mode: packet.byteLength === 32 ? "index_full" : "index_quote",
      lastPrice,
      lastQuantity: null, averagePrice: null, volume: null, buyQuantity: null, sellQuantity: null,
      open, high, low, close, priceChange,
      lastTradeTimestamp: null, exchangeTimestamp,
      openInterest: null, openInterestHigh: null, openInterestLow: null,
      buyDepth: emptyDepth(), sellDepth: emptyDepth()
    });
  }

  if (packet.byteLength !== 44 && packet.byteLength !== 184) return null;
  const lastQuantity = packet.getUint32(8, false);
  const averagePrice = packetPrice(packet, 12, priceDivisor);
  const volume = packet.getUint32(16, false);
  const buyQuantity = packet.getUint32(20, false);
  const sellQuantity = packet.getUint32(24, false);
  const open = packetPrice(packet, 28, priceDivisor);
  const high = packetPrice(packet, 32, priceDivisor);
  const low = packetPrice(packet, 36, priceDivisor);
  const close = packetPrice(packet, 40, priceDivisor);
  if ([averagePrice, open, high, low, close].some(value => value === null) || low! > high!) return null;

  if (packet.byteLength === 44) {
    return Object.freeze({
      instrumentToken, mode: "quote", lastPrice, lastQuantity, averagePrice, volume, buyQuantity, sellQuantity,
      open, high, low, close, priceChange: null,
      lastTradeTimestamp: null, exchangeTimestamp: null,
      openInterest: null, openInterestHigh: null, openInterestLow: null,
      buyDepth: emptyDepth(), sellDepth: emptyDepth()
    });
  }

  const lastTradeTimestamp = unixSecondsIso(packet.getUint32(44, false));
  const openInterest = packet.getUint32(48, false);
  const openInterestHigh = packet.getUint32(52, false);
  const openInterestLow = packet.getUint32(56, false);
  const exchangeTimestamp = unixSecondsIso(packet.getUint32(60, false));
  const buyDepth: ReadonlyMarketDepthLevel[] = [];
  const sellDepth: ReadonlyMarketDepthLevel[] = [];

  for (let index = 0; index < 10; index++) {
    const offset = 64 + index * 12;
    const quantity = packet.getUint32(offset, false);
    const price = packetPrice(packet, offset + 4, priceDivisor);
    const orders = packet.getUint16(offset + 8, false);
    if (price === null) return null;
    const level = Object.freeze({ price, quantity, orders });
    if (index < 5) buyDepth.push(level);
    else sellDepth.push(level);
  }

  return Object.freeze({
    instrumentToken, mode: "full", lastPrice, lastQuantity, averagePrice, volume, buyQuantity, sellQuantity,
    open, high, low, close, priceChange: null,
    lastTradeTimestamp, exchangeTimestamp,
    openInterest, openInterestHigh, openInterestLow,
    buyDepth: Object.freeze(buyDepth),
    sellDepth: Object.freeze(sellDepth)
  });
}

export function parseKiteBinaryFrame(
  input: ArrayBuffer | Uint8Array,
  expectedInstrumentToken: number,
  priceDivisor: number
): readonly ReadonlyKiteStreamTick[] | null {
  if (!Number.isSafeInteger(expectedInstrumentToken) || expectedInstrumentToken <= 0 ||
      expectedInstrumentToken > 0xffff_ffff || !Number.isFinite(priceDivisor) || priceDivisor <= 0) return null;
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength === 1) return Object.freeze([]);
  if (bytes.byteLength < 2 || bytes.byteLength > 512 * 1024) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const packetCount = view.getUint16(0, false);
  if (packetCount < 1 || packetCount > 64) return null;
  let offset = 2;
  const ticks: ReadonlyKiteStreamTick[] = [];

  for (let index = 0; index < packetCount; index++) {
    if (offset + 2 > view.byteLength) return null;
    const packetLength = view.getUint16(offset, false);
    offset += 2;
    if (![8, 28, 32, 44, 184].includes(packetLength) || offset + packetLength > view.byteLength) return null;
    const packet = new DataView(bytes.buffer, bytes.byteOffset + offset, packetLength);
    const tick = parseKitePacket(packet, expectedInstrumentToken, priceDivisor);
    if (!tick) return null;
    ticks.push(tick);
    offset += packetLength;
  }
  if (offset !== view.byteLength) return null;
  return Object.freeze(ticks);
}
