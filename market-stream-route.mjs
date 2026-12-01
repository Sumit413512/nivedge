import { marketStreamProtocol, normalizeMarketStreamSymbol } from "./market-stream-protocol.mjs";

function json(body,status) {
  return Response.json(body,{status,headers:{"cache-control":"no-store"}});
}

export async function routeMarketStream(request, env) {
  const url=new URL(request.url);
  if (url.pathname !== "/api/market-stream") return null;
  if (request.method !== "GET") return json({error:"method_not_allowed"},405);
  if ((request.headers.get("Upgrade") ?? "").toLowerCase() !== "websocket") {
    return json({error:"websocket_upgrade_required"},426);
  }
  if (request.headers.get("Origin") !== url.origin) {
    return json({error:"origin_denied"},403);
  }
  const protocols=(request.headers.get("Sec-WebSocket-Protocol") ?? "")
    .split(",").map(value=>value.trim()).filter(Boolean);
  if (!protocols.includes(marketStreamProtocol)) {
    return json({error:"stream_protocol_required"},426);
  }
  const symbol=normalizeMarketStreamSymbol(url.searchParams.get("symbol"));
  if (!symbol) return json({error:"unsupported_market_stream"},400);
  const namespace=env?.MARKET_STREAM_ROOMS;
  if (typeof namespace?.idFromName !== "function" || typeof namespace?.get !== "function") {
    return json({error:"market_stream_unavailable"},503);
  }
  const id=namespace.idFromName("kraken:"+symbol);
  const stub=namespace.get(id);
  if (typeof stub?.fetch !== "function") return json({error:"market_stream_unavailable"},503);
  return stub.fetch(request);
}
