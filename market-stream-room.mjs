import { DurableObject } from "cloudflare:workers";
import {
  applyKrakenBookStream,
  createKrakenBookState,
  krakenPublicWebSocketUrl,
  krakenSubscribeRequests,
  marketStreamProtocol,
  normalizeKrakenTickerStream,
  parseKrakenStreamMessage,
  normalizeMarketStreamSymbol,
  streamStatus
} from "./market-stream-protocol.mjs";

const maxClientsPerRoom=100;
const heartbeatMs=45_000;
const staleAfterMs=95_000;
const reconnectDelays=[1_000,2_000,5_000,10_000,30_000];

export class MarketStreamRoom extends DurableObject {
  constructor(ctx,env) {
    super(ctx,env);
    this.ctx=ctx;
    this.env=env;
    this.symbol=null;
    this.upstream=null;
    this.book=createKrakenBookState();
    this.retryAttempt=0;
    this.lastProviderMessageAt=0;
  }

  async fetch(request) {
    const url=new URL(request.url);
    const symbol=normalizeMarketStreamSymbol(url.searchParams.get("symbol"));
    if (!symbol || request.headers.get("Origin") !== url.origin ||
        !(request.headers.get("Sec-WebSocket-Protocol") ?? "").split(",").map(x=>x.trim()).includes(marketStreamProtocol) ||
        (request.headers.get("Upgrade") ?? "").toLowerCase() !== "websocket") {
      return Response.json({error:"stream_request_denied"},{status:403,headers:{"cache-control":"no-store"}});
    }
    const existing=await this.ctx.storage.get("symbol");
    if (existing && existing !== symbol) return Response.json({error:"stream_room_conflict"},{status:409});
    if (!existing) await this.ctx.storage.put("symbol",symbol);
    this.symbol=symbol;
    if (this.ctx.getWebSockets().length >= maxClientsPerRoom) {
      return Response.json({error:"stream_room_full"},{status:503,headers:{"retry-after":"5"}});
    }

    const pair=new WebSocketPair();
    const client=pair[0], server=pair[1];
    this.ctx.acceptWebSocket(server,[symbol]);
    server.send(JSON.stringify(streamStatus(symbol,"connecting","Shared public market stream is connecting.")));
    // Provider startup must never be able to abort the already-accepted browser
    // WebSocket upgrade. Cloudflare Preview/runtime outages or provider connect
    // failures degrade the room and retry asynchronously instead of throwing 1101.
    this.ctx.waitUntil(Promise.resolve().then(()=>this.startUpstreamSafely()));

    const headers=new Headers({"Sec-WebSocket-Protocol":marketStreamProtocol});
    const correlation=request.headers.get("x-nivedge-correlation-id");
    if (correlation) headers.set("x-nivedge-correlation-id",correlation);
    return new Response(null,{status:101,webSocket:client,headers});
  }

  async resolvedSymbol() {
    if (this.symbol) return this.symbol;
    const stored=await this.ctx.storage.get("symbol");
    this.symbol=normalizeMarketStreamSymbol(stored);
    return this.symbol;
  }

  broadcast(message) {
    if (!message) return;
    const encoded=JSON.stringify(message);
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(encoded); } catch { try { socket.close(1011,"stream_send_failed"); } catch {} }
    }
  }

  schedule(delay) {
    this.ctx.waitUntil(this.ctx.storage.setAlarm(Date.now()+delay));
  }

  startUpstreamSafely() {
    try {
      this.ensureUpstream();
    } catch {
      this.upstream=null;
      this.lastProviderMessageAt=0;
      if (!this.symbol || this.ctx.getWebSockets().length === 0) return;
      this.broadcast(streamStatus(
        this.symbol,
        "degraded",
        "Provider connection could not start; NIVEDGE will retry."
      ));
      const delay=reconnectDelays[Math.min(this.retryAttempt,reconnectDelays.length-1)];
      this.retryAttempt=Math.min(this.retryAttempt+1,reconnectDelays.length-1);
      this.schedule(delay);
    }
  }

  ensureUpstream() {
    if (this.upstream && (this.upstream.readyState === WebSocket.OPEN || this.upstream.readyState === WebSocket.CONNECTING)) return;
    if (!this.symbol || this.ctx.getWebSockets().length === 0) return;
    this.book=createKrakenBookState();
    const upstream=new WebSocket(krakenPublicWebSocketUrl);
    this.upstream=upstream;

    upstream.addEventListener("open",()=>{
      if (this.upstream !== upstream || !this.symbol) return;
      const requests=krakenSubscribeRequests(this.symbol);
      if (!requests) { upstream.close(1008,"unsupported_symbol"); return; }
      for (const subscription of requests) upstream.send(JSON.stringify(subscription));
      this.retryAttempt=0;
      this.lastProviderMessageAt=Date.now();
      this.broadcast(streamStatus(this.symbol,"live","Kraken ticker and depth subscriptions are active."));
      this.schedule(heartbeatMs);
    });

    upstream.addEventListener("message",(event)=>{
      if (this.upstream !== upstream || typeof event.data !== "string" || event.data.length > 512*1024 || !this.symbol) return;
      const payload=parseKrakenStreamMessage(event.data);
      if (!payload) return;
      this.lastProviderMessageAt=Date.now();
      const ticker=normalizeKrakenTickerStream(payload,this.symbol);
      if (ticker) this.broadcast(ticker);
      const depth=applyKrakenBookStream(payload,this.symbol,this.book);
      if (depth?.type === "integrity_failure") {
        this.broadcast(streamStatus(
          this.symbol,
          "degraded",
          "Order-book checksum mismatch; reconnecting for a fresh snapshot."
        ));
        try { upstream.close(1011,"book_checksum_mismatch"); } catch {}
        return;
      }
      if (depth?.type === "depth") this.broadcast(depth);
    });

    const closed=()=>{
      if (this.upstream !== upstream) return;
      this.upstream=null;
      this.lastProviderMessageAt=0;
      if (!this.symbol || this.ctx.getWebSockets().length === 0) return;
      this.broadcast(streamStatus(this.symbol,"reconnecting","Provider stream disconnected; NIVEDGE is reconnecting."));
      const delay=reconnectDelays[Math.min(this.retryAttempt,reconnectDelays.length-1)];
      this.retryAttempt=Math.min(this.retryAttempt+1,reconnectDelays.length-1);
      this.schedule(delay);
    };
    upstream.addEventListener("close",closed);
    upstream.addEventListener("error",()=>{ try { upstream.close(1011,"provider_error"); } catch {} closed(); });
  }

  async alarm() {
    const symbol=await this.resolvedSymbol();
    if (!symbol || this.ctx.getWebSockets().length === 0) {
      if (this.upstream) { try { this.upstream.close(1000,"no_clients"); } catch {} }
      this.upstream=null;
      return;
    }
    if (this.upstream?.readyState === WebSocket.OPEN) {
      if (this.lastProviderMessageAt === 0 || Date.now()-this.lastProviderMessageAt > staleAfterMs) {
        this.broadcast(streamStatus(symbol,"degraded","Provider stream became stale; reconnecting."));
        try { this.upstream.close(1011,"provider_stale"); } catch {}
        this.upstream=null;
        this.lastProviderMessageAt=0;
        this.schedule(reconnectDelays[Math.min(this.retryAttempt,reconnectDelays.length-1)]);
        return;
      }
      try {
        this.upstream.send(JSON.stringify({method:"ping",req_id:9001}));
        this.schedule(heartbeatMs);
        return;
      } catch {
        try { this.upstream.close(1011,"heartbeat_failed"); } catch {}
        this.upstream=null;
        this.lastProviderMessageAt=0;
      }
    }
    this.startUpstreamSafely();
  }

  webSocketMessage(socket,message) {
    if (message === "ping") {
      try { socket.send(JSON.stringify({type:"pong",timestamp:new Date().toISOString()})); } catch {}
      return;
    }
    try { socket.close(1008,"client_messages_not_supported"); } catch {}
  }

  webSocketClose() {
    if (this.ctx.getWebSockets().length === 0) {
      if (this.upstream) { try { this.upstream.close(1000,"no_clients"); } catch {} }
      this.upstream=null;
      this.lastProviderMessageAt=0;
      this.ctx.waitUntil(this.ctx.storage.deleteAlarm());
    }
  }

  webSocketError() {
    this.webSocketClose();
  }
}
