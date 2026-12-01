export const marketStreamProtocol = "nivedge-market-v1";
export const krakenPublicWebSocketUrl = "wss://ws.kraken.com/v2";

export const publicMarketStreams = Object.freeze({
  BTCUSD: Object.freeze({ symbol: "BTCUSD", provider: "kraken", providerSymbol: "BTC/USD" }),
  ETHUSD: Object.freeze({ symbol: "ETHUSD", provider: "kraken", providerSymbol: "ETH/USD" }),
  SOLUSD: Object.freeze({ symbol: "SOLUSD", provider: "kraken", providerSymbol: "SOL/USD" }),
  XRPUSD: Object.freeze({ symbol: "XRPUSD", provider: "kraken", providerSymbol: "XRP/USD" })
});

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
}
function finite(value) {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? number : null;
}
function nonNegative(value) {
  const number = finite(value);
  return number !== null && number >= 0 ? number : null;
}
function positive(value) {
  const number = finite(value);
  return number !== null && number > 0 ? number : null;
}
function safeTimestamp(value) {
  if (typeof value !== "string" || value.length < 10 || value.length > 64) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function normalizeMarketStreamSymbol(value) {
  if (typeof value !== "string") return null;
  const symbol = value.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(publicMarketStreams, symbol) ? symbol : null;
}

export function marketStreamDefinition(value) {
  const symbol = normalizeMarketStreamSymbol(value);
  return symbol ? publicMarketStreams[symbol] : null;
}

export function krakenSubscribeRequests(symbol) {
  const definition = marketStreamDefinition(symbol);
  if (!definition) return null;
  return Object.freeze([
    Object.freeze({
      method: "subscribe",
      params: Object.freeze({
        channel: "ticker",
        symbol: Object.freeze([definition.providerSymbol]),
        event_trigger: "bbo",
        snapshot: true
      }),
      req_id: 1
    }),
    Object.freeze({
      method: "subscribe",
      params: Object.freeze({
        channel: "book",
        symbol: Object.freeze([definition.providerSymbol]),
        depth: 10,
        snapshot: true
      }),
      req_id: 2
    })
  ]);
}

export function normalizeKrakenTickerStream(payload, symbol) {
  const definition = marketStreamDefinition(symbol);
  const message = record(payload);
  if (!definition || !message || message.channel !== "ticker" ||
      (message.type !== "snapshot" && message.type !== "update") ||
      !Array.isArray(message.data) || message.data.length !== 1) return null;
  const row = record(message.data[0]);
  if (!row || row.symbol !== definition.providerSymbol) return null;
  const last = positive(row.last);
  const bid = positive(row.bid);
  const ask = positive(row.ask);
  const bidQty = nonNegative(row.bid_qty);
  const askQty = nonNegative(row.ask_qty);
  const changePercent = finite(row.change_pct);
  const high = positive(row.high);
  const low = positive(row.low);
  const volume = nonNegative(row.volume);
  const vwap = positive(row.vwap);
  const timestamp = safeTimestamp(row.timestamp);
  if ([last,bid,ask,bidQty,askQty,changePercent,high,low,volume,vwap].some(value => value === null) ||
      !timestamp || bid > ask || low > high) return null;
  return Object.freeze({
    type: "ticker",
    provider: "kraken",
    source: "Kraken Spot WebSocket v2",
    symbol: definition.symbol,
    providerSymbol: definition.providerSymbol,
    last, bid, ask, bidQty, askQty, changePercent, high, low, volume, vwap,
    timestamp
  });
}

export function createKrakenBookState() {
  return { ready: false, bids: new Map(), asks: new Map() };
}

function applyLevels(target, levels) {
  if (!Array.isArray(levels) || levels.length > 64) return false;
  for (const raw of levels) {
    const level = record(raw);
    if (!level) return false;
    const price = positive(level.price);
    const qty = nonNegative(level.qty);
    if (price === null || qty === null) return false;
    const key = String(price);
    if (qty === 0) target.delete(key);
    else target.set(key, Object.freeze({ price, qty }));
  }
  return true;
}

function truncateBook(map, direction, depth = 10) {
  const rows = [...map.values()].sort((a,b) => direction === "desc" ? b.price - a.price : a.price - b.price);
  map.clear();
  for (const row of rows.slice(0, depth)) map.set(String(row.price), row);
}

export function applyKrakenBookStream(payload, symbol, state) {
  const definition = marketStreamDefinition(symbol);
  const message = record(payload);
  if (!definition || !state || !(state.bids instanceof Map) || !(state.asks instanceof Map) ||
      !message || message.channel !== "book" ||
      (message.type !== "snapshot" && message.type !== "update") ||
      !Array.isArray(message.data) || message.data.length !== 1) return null;
  const row = record(message.data[0]);
  if (!row || row.symbol !== definition.providerSymbol || !Number.isSafeInteger(row.checksum)) return null;
  const timestamp = safeTimestamp(row.timestamp);
  if (!timestamp) return null;

  if (message.type === "snapshot") {
    if (!Array.isArray(row.bids) || !Array.isArray(row.asks)) return null;
    state.bids.clear();
    state.asks.clear();
    if (!applyLevels(state.bids,row.bids) || !applyLevels(state.asks,row.asks)) return null;
    state.ready = true;
  } else {
    if (!state.ready || (!Array.isArray(row.bids) && !Array.isArray(row.asks))) return null;
    if (Array.isArray(row.bids) && !applyLevels(state.bids,row.bids)) return null;
    if (Array.isArray(row.asks) && !applyLevels(state.asks,row.asks)) return null;
  }

  truncateBook(state.bids,"desc",10);
  truncateBook(state.asks,"asc",10);
  const bids=[...state.bids.values()].sort((a,b)=>b.price-a.price).slice(0,5);
  const asks=[...state.asks.values()].sort((a,b)=>a.price-b.price).slice(0,5);
  const bestBid=bids[0]?.price ?? null;
  const bestAsk=asks[0]?.price ?? null;
  if (bestBid !== null && bestAsk !== null && bestBid > bestAsk) {
    state.ready=false; state.bids.clear(); state.asks.clear(); return null;
  }
  const spread=bestBid !== null && bestAsk !== null ? bestAsk-bestBid : null;
  const midpoint=bestBid !== null && bestAsk !== null ? (bestBid+bestAsk)/2 : null;
  return Object.freeze({
    type: "depth",
    provider: "kraken",
    source: "Kraken Spot WebSocket v2",
    symbol: definition.symbol,
    providerSymbol: definition.providerSymbol,
    bids: Object.freeze(bids.map(level=>Object.freeze({...level}))),
    asks: Object.freeze(asks.map(level=>Object.freeze({...level}))),
    spread,
    spreadPercent: spread !== null && midpoint && midpoint > 0 ? spread/midpoint*100 : null,
    timestamp,
    integrity: "provider-checksum-present"
  });
}

export function streamStatus(symbol,state,detail) {
  const definition=marketStreamDefinition(symbol);
  if (!definition || !["connecting","live","reconnecting","idle","degraded"].includes(state)) return null;
  return Object.freeze({
    type:"stream_status", provider:"kraken", source:"Kraken Spot WebSocket v2",
    symbol:definition.symbol, state,
    detail: typeof detail === "string" && detail.length <= 120 ? detail : undefined,
    timestamp:new Date().toISOString()
  });
}
