import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyKrakenBookStream,
  createKrakenBookState,
  krakenBookChecksum,
  krakenPublicWebSocketUrl,
  krakenSubscribeRequests,
  marketStreamProtocol,
  normalizeKrakenTickerStream,
  normalizeMarketStreamSymbol,
  parseKrakenStreamMessage
} from "../market-stream-protocol.mjs";
import { routeMarketStream } from "../market-stream-route.mjs";

assert.equal(krakenPublicWebSocketUrl,"wss://ws.kraken.com/v2");
assert.equal(marketStreamProtocol,"nivedge-market-v1");
assert.equal(normalizeMarketStreamSymbol("btcusd"),"BTCUSD");
assert.equal(normalizeMarketStreamSymbol("DOGEUSD"),null);
const subscriptions=krakenSubscribeRequests("BTCUSD");
assert.equal(subscriptions?.[0].params.channel,"ticker");
assert.equal(subscriptions?.[0].params.event_trigger,"bbo");
assert.equal(subscriptions?.[1].params.channel,"book");
assert.equal(subscriptions?.[1].params.depth,10);
assert.equal(subscriptions?.[1].params.symbol[0],"BTC/USD");

const ticker=normalizeKrakenTickerStream({
  channel:"ticker",type:"update",data:[{
    symbol:"BTC/USD",ask:60501,ask_qty:0.8,bid:60500,bid_qty:1.2,
    change:900,change_pct:1.51,high:61200,last:60500,low:58800,
    volume:1250.25,vwap:60050,timestamp:"2026-12-01T10:00:00.000Z"
  }]
},"BTCUSD");
assert.equal(ticker?.last,60500);
assert.equal(ticker?.bid,60500);
assert.equal(ticker?.ask,60501);
assert.equal(ticker?.changePercent,1.51);

// Kraken's official WebSocket v2 checksum vector. Price/qty are deliberately
// numeric JSON tokens so the lossless parser must preserve trailing zeroes
// before JSON.parse can collapse them into binary numbers.
const officialSnapshotRaw=String.raw`{
  "channel":"book",
  "type":"snapshot",
  "data":[{
    "symbol":"BTC/USD",
    "bids":[
      {"price":45283.5,"qty":0.10000000},
      {"price":45283.4,"qty":1.54582015},
      {"price":45282.1,"qty":0.10000000},
      {"price":45281.0,"qty":0.10000000},
      {"price":45280.3,"qty":1.54592586},
      {"price":45279.0,"qty":0.07990000},
      {"price":45277.6,"qty":0.03310103},
      {"price":45277.5,"qty":0.30000000},
      {"price":45277.3,"qty":1.54602737},
      {"price":45276.6,"qty":0.15445238}
    ],
    "asks":[
      {"price":45285.2,"qty":0.00100000},
      {"price":45286.4,"qty":1.54571953},
      {"price":45286.6,"qty":1.54571109},
      {"price":45289.6,"qty":1.54560911},
      {"price":45290.2,"qty":0.15890660},
      {"price":45291.8,"qty":1.54553491},
      {"price":45294.7,"qty":0.04454749},
      {"price":45296.1,"qty":0.35380000},
      {"price":45297.5,"qty":0.09945542},
      {"price":45299.5,"qty":0.18772827}
    ],
    "checksum":3310070434,
    "timestamp":"2026-12-01T10:00:00.000Z"
  }]
}`;
const officialSnapshot=parseKrakenStreamMessage(officialSnapshotRaw);
assert.equal(officialSnapshot?.data?.[0]?.bids?.[0]?.qty,"0.10000000");
assert.equal(officialSnapshot?.data?.[0]?.bids?.[3]?.price,"45281.0");
const state=createKrakenBookState();
const snapshot=applyKrakenBookStream(officialSnapshot,"BTCUSD",state);
assert.equal(snapshot?.type,"depth");
assert.equal(snapshot?.integrity,"crc32-verified");
assert.equal(snapshot?.checksum,3310070434);
assert.equal(krakenBookChecksum(state),3310070434);
assert.equal(snapshot?.bids[0].price,45283.5);
assert.equal(snapshot?.asks[0].price,45285.2);

// A no-op update with the same preserved decimal lexeme must remain verified.
const validUpdate=parseKrakenStreamMessage(String.raw`{
  "channel":"book","type":"update","data":[{
    "symbol":"BTC/USD",
    "bids":[{"price":45283.5,"qty":0.10000000}],
    "checksum":3310070434,
    "timestamp":"2026-12-01T10:00:01.000Z"
  }]
}`);
const update=applyKrakenBookStream(validUpdate,"BTCUSD",state);
assert.equal(update?.type,"depth");
assert.equal(update?.integrity,"crc32-verified");
assert.equal(update?.checksum,3310070434);

// A changed level paired with the old checksum is corruption. Fail closed and
// erase the local L2 state so the room can reconnect for a fresh snapshot.
const mismatch=parseKrakenStreamMessage(String.raw`{
  "channel":"book","type":"update","data":[{
    "symbol":"BTC/USD",
    "bids":[{"price":45283.5,"qty":0.20000000}],
    "checksum":3310070434,
    "timestamp":"2026-12-01T10:00:02.000Z"
  }]
}`);
const failed=applyKrakenBookStream(mismatch,"BTCUSD",state);
assert.equal(failed?.type,"integrity_failure");
assert.equal(failed?.expectedChecksum,3310070434);
assert.notEqual(failed?.actualChecksum,3310070434);
assert.equal(state.ready,false);
assert.equal(state.bids.size,0);
assert.equal(state.asks.size,0);
assert.equal(parseKrakenStreamMessage("{bad-json"),null);

const origin="https://nivedge.example";
const request=(extra={})=>new Request(origin+"/api/market-stream?symbol=BTCUSD",{
  headers:{Upgrade:"websocket",Origin:origin,"Sec-WebSocket-Protocol":"nivedge-market-v1",...extra}
});
assert.equal((await routeMarketStream(new Request(origin+"/markets"),{})),null);
assert.equal((await routeMarketStream(new Request(origin+"/api/market-stream?symbol=BTCUSD"),{})).status,426);
assert.equal((await routeMarketStream(request({Origin:"https://evil.example"}),{})).status,403);
assert.equal((await routeMarketStream(new Request(origin+"/api/market-stream?symbol=DOGEUSD",{headers:{Upgrade:"websocket",Origin:origin,"Sec-WebSocket-Protocol":"nivedge-market-v1"}}),{})).status,400);
const calls=[];
const forwarded=await routeMarketStream(request(),{
  MARKET_STREAM_ROOMS:{
    idFromName(name){calls.push(["id",name]);return "fixture-id";},
    get(id){calls.push(["get",id]);return{fetch(req){calls.push(["fetch",new URL(req.url).searchParams.get("symbol")]);return new Response("fixture");}};}
  }
});
assert.equal(await forwarded.text(),"fixture");
assert.deepEqual(calls,[["id","kraken:BTCUSD"],["get","fixture-id"],["fetch","BTCUSD"]]);

const room=readFileSync("market-stream-room.mjs","utf8");
const worker=readFileSync("cloudflare-worker.mjs","utf8");
const client=readFileSync("src/components/market/live-crypto-stream.tsx","utf8");
const websocketProbe=readFileSync("scripts/probe-market-stream-websocket.sh","utf8");
const config=JSON.parse(readFileSync("wrangler.jsonc","utf8"));
assert(room.includes("new WebSocket(krakenPublicWebSocketUrl)") && room.includes("ctx.acceptWebSocket") &&
  room.includes("krakenSubscribeRequests"), "Durable Object must connect only through reviewed provider protocol helpers.");
assert(room.includes("parseKrakenStreamMessage(event.data)") &&
  room.includes('upstream.close(1011,"book_checksum_mismatch")') &&
  room.includes('upstream.close(1011,"provider_stale")') &&
  room.includes("staleAfterMs=95_000"),
  "Durable Object must preserve decimal lexemes and reconnect on checksum mismatch or stale provider traffic.");
assert(room.includes("maxClientsPerRoom=100") && room.includes("reconnectDelays") && room.includes("heartbeatMs=45_000"),
  "Streaming room must bound clients and implement reconnect/heartbeat behavior.");
assert(room.includes("this.ctx.waitUntil(Promise.resolve().then(()=>this.startUpstreamSafely()))") &&
  room.includes("startUpstreamSafely()") &&
  room.includes("Provider connection could not start; NIVEDGE will retry.") &&
  room.includes("this.startUpstreamSafely();"),
  "Inbound WebSocket 101 must be independent of provider startup; synchronous provider failures must degrade and retry instead of escaping Durable Object fetch/alarm.");
assert(!room.includes("ws-auth.kraken.com") && !room.toLowerCase().includes("add_order") && !room.toLowerCase().includes("cancel_order"),
  "Public stream gateway must not contain private trading endpoints.");
assert(worker.includes("routeMarketStream(correlated.request, env)") && worker.includes("MarketStreamRoom"),
  "Root Worker must route the stream before OpenNext and export the Durable Object class.");
assert(worker.includes('import { MarketStreamRoom } from "./market-stream-room.mjs"') &&
  worker.includes("export { MarketStreamRoom };"),
  "Custom OpenNext Worker must explicitly import and export the Durable Object class.");
assert(websocketProbe.includes("Sec-WebSocket-Protocol: nivedge-market-v1") &&
  websocketProbe.includes("HTTP/1\\.[01] 101") &&
  websocketProbe.includes("x-nivedge-correlation-id"),
  "Cloudflare release probe must prove a real 101 upgrade through the Durable Object route.");
assert(client.includes('message.integrity!=="crc32-verified"') &&
  client.includes("live L2 depth CRC32 verified"),
  "Crypto UI must accept only CRC32-verified live depth and disclose its integrity state.");
assert.deepEqual(config.durable_objects.bindings,[{name:"MARKET_STREAM_ROOMS",class_name:"MarketStreamRoom"}]);
assert.deepEqual(config.previews.durable_objects.bindings,[{name:"MARKET_STREAM_ROOMS",class_name:"MarketStreamRoom"}]);
assert.deepEqual(config.migrations,[{tag:"market-stream-v1",new_sqlite_classes:["MarketStreamRoom"]}]);

console.log("Live market stream gateway tests passed: official Kraken CRC32 vector, lossless decimal parsing, mismatch recovery, stale-stream controls, same-origin Durable Object routing and no private execution surface verified.");
