import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  applyKrakenBookStream,
  createKrakenBookState,
  krakenPublicWebSocketUrl,
  krakenSubscribeRequests,
  marketStreamProtocol,
  normalizeKrakenTickerStream,
  normalizeMarketStreamSymbol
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

const state=createKrakenBookState();
const snapshot=applyKrakenBookStream({
  channel:"book",type:"snapshot",data:[{
    symbol:"BTC/USD",checksum:123,timestamp:"2026-12-01T10:00:00.000Z",
    bids:[{price:60500,qty:1.2},{price:60499,qty:2.3}],
    asks:[{price:60501,qty:0.8},{price:60502,qty:1.1}]
  }]
},"BTCUSD",state);
assert.equal(snapshot?.bids[0].price,60500);
assert.equal(snapshot?.asks[0].price,60501);
assert.equal(snapshot?.spread,1);
const update=applyKrakenBookStream({
  channel:"book",type:"update",data:[{
    symbol:"BTC/USD",checksum:456,timestamp:"2026-12-01T10:00:01.000Z",
    bids:[{price:60500,qty:0},{price:60500.5,qty:0.5}],
    asks:[{price:60501,qty:0.6}]
  }]
},"BTCUSD",state);
assert.equal(update?.bids[0].price,60500.5);
assert.equal(update?.asks[0].qty,0.6);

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
const workerSource=readFileSync("cloudflare-worker.mjs","utf8");
const websocketProbe=readFileSync("scripts/probe-market-stream-websocket.sh","utf8");
const config=JSON.parse(readFileSync("wrangler.jsonc","utf8"));
assert(room.includes("new WebSocket(krakenPublicWebSocketUrl)") && room.includes("ctx.acceptWebSocket") &&
  room.includes("krakenSubscribeRequests"), "Durable Object must connect only through reviewed provider protocol helpers.");
assert(room.includes("maxClientsPerRoom=100") && room.includes("reconnectDelays") && room.includes("heartbeatMs=45_000"),
  "Streaming room must bound clients and implement reconnect/heartbeat behavior.");
assert(!room.includes("ws-auth.kraken.com") && !room.toLowerCase().includes("add_order") && !room.toLowerCase().includes("cancel_order"),
  "Public stream gateway must not contain private trading endpoints.");
assert(worker.includes("routeMarketStream(correlated.request, env)") && worker.includes("MarketStreamRoom"),
  "Root Worker must route the stream before OpenNext and export the Durable Object class.");
assert(workerSource.includes('import { MarketStreamRoom } from "./market-stream-room.mjs"') &&
  workerSource.includes("export { MarketStreamRoom };"),
  "Custom OpenNext Worker must explicitly import and export the Durable Object class.");
assert(websocketProbe.includes("Sec-WebSocket-Protocol: nivedge-market-v1") &&
  websocketProbe.includes("HTTP/1\\.[01] 101") &&
  websocketProbe.includes("x-nivedge-correlation-id"),
  "Cloudflare release probe must prove a real 101 upgrade through the Durable Object route.");
assert(client.includes("new WebSocket(") && client.includes('"nivedge-market-v1"') && client.includes("retrying automatically"),
  "Crypto UI must consume the normalized same-origin stream with reconnect behavior.");
assert.deepEqual(config.durable_objects.bindings,[{name:"MARKET_STREAM_ROOMS",class_name:"MarketStreamRoom"}]);
assert.deepEqual(config.previews.durable_objects.bindings,[{name:"MARKET_STREAM_ROOMS",class_name:"MarketStreamRoom"}]);
assert.deepEqual(config.migrations,[{tag:"market-stream-v1",new_sqlite_classes:["MarketStreamRoom"]}]);

console.log("Live market stream gateway tests passed: reviewed Kraken v2 ticker/book normalization, same-origin protocol gate, shared Durable Object routing, reconnect controls and no private execution surface verified.");
