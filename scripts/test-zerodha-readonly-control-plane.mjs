import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const edge = readFileSync("supabase/functions/broker-zerodha/index.ts", "utf8");
const coreSource = readFileSync("supabase/functions/broker-zerodha/core.ts", "utf8");
const controlPlane = edge + "\n" + coreSource;
const deno = readFileSync("supabase/functions/broker-zerodha/deno.json", "utf8");
const page = readFileSync("src/app/development/brokers/page.tsx", "utf8");
const connect = readFileSync("src/app/development/brokers/zerodha/connect/route.ts", "utf8");
const disconnect = readFileSync("src/app/development/brokers/zerodha/disconnect/route.ts", "utf8");
const server = readFileSync("src/modules/brokers/zerodha-edge-server.ts", "utf8");
const securityPage = readFileSync("src/app/development/security/page.tsx", "utf8");
const securityManager = readFileSync("src/components/account/account-security-manager.tsx", "utf8");
const streamClient = readFileSync("src/app/development/brokers/zerodha-live-stream.tsx", "utf8");

for (const contract of [
  "https://api.kite.trade/session/token",
  '"/user/profile"',
  '"/portfolio/holdings"',
  '"/portfolio/positions"',
  "runtime_issue_broker_state",
  "nivedge_broker_runtime",
  "broker-read-evidence-aes-gcm-v1",
  "NIVEDGE_ZERODHA_API_KEY",
  "NIVEDGE_ZERODHA_API_SECRET",
  "NIVEDGE_BROKER_KEY_V1_HEX",
  "orderSubmission: \"disabled\"",
  'method: "DELETE"',
  "provider_revocation_pending",
  "stageLocalDisconnect",
  "market-quote",
  "kiteQuoteRequest",
  "instrument-metadata",
  "kiteInstrumentMasterRequest",
  "findKiteInstrumentMetadata",
  "https://api.kite.trade/instruments/",
  "instrument_metadata",
  "ephemeral_edge_memory",
  "nivedge-zerodha-v1",
  "wss://ws.kite.trade",
  "parseKiteBinaryFrame",
  "option-chain",
  "kiteBatchQuoteRequest",
  "findKiteOptionChainContracts",
  "normalizeKiteOptionChainQuotes",
  "option_chain_snapshot"
]) assert(controlPlane.includes(contract), "Zerodha control plane is missing: " + contract);

for (const forbidden of ["/orders", "/gtt", "place_order", "modify_order", "cancel_order", 'method: "PUT"']) {
  assert(!controlPlane.toLowerCase().includes(forbidden.toLowerCase()), "Read-only control plane contains forbidden order capability: " + forbidden);
}
assert(!edge.includes("service_role"), "Edge Function must not depend on a service-role credential.");
assert(deno.includes("npm:@supabase/supabase-js@2.117.1") && deno.includes("npm:postgres@3.4.3"),
  "Edge Function dependencies must be explicitly pinned.");
assert(page.includes("Live order submission stays disabled") && page.includes("portfolio response") &&
  page.includes("never pasted into NIVEDGE or chat"), "Development broker workspace must state read-only and secret boundaries.");
assert(page.includes("Portfolio intelligence") &&
  page.includes("Displayed exposure is a simple price × quantity view for orientation.") &&
  page.includes("brokerQuoteHref") &&
  page.includes('brokerWorkflowHref("/trader"') &&
  page.includes('brokerWorkflowHref("/research"') &&
  page.includes("Paper plan"),
  "Broker workspace must expose read-only portfolio intelligence plus validated quote/chart/research/paper-plan handoffs without execution language.");
assert(page.includes("Broker market workbench") &&
  page.includes("TradingViewAdvancedChart") &&
  page.includes("buildBrokerMarketWorkbench") &&
  page.includes("Zerodha provides the authenticated quote, depth and live stream.") &&
  page.includes("TradingView · separate from Zerodha snapshot") &&
  page.includes("Open Trader") &&
  page.includes("Research") &&
  page.includes("Paper Trades") &&
  page.includes("No reviewed external chart mapping for this instrument."),
  "Broker quote workspace must compose the reviewed external chart with Zerodha snapshot/live data while preserving source separation and fail-closed mapping.");
assert(connect.includes("isDevelopmentMutationOrigin") && connect.includes('login.origin === "https://kite.zerodha.com"') &&
  connect.includes("method") === false, "Connect route must enforce same-origin mutation and exact broker redirect host.");
assert(disconnect.includes("isDevelopmentMutationOrigin") && disconnect.includes('invokeZerodhaEdge("disconnect"') &&
  disconnect.includes("provider_revocation_manual_required"),
  "Disconnect route must enforce same-origin mutation and preserve explicit provider-revocation states.");
const disconnectFunction = edge.slice(edge.indexOf("async function disconnect(req: Request)"), edge.indexOf("async function portfolio(req: Request)"));
assert(disconnectFunction.includes("stageLocalDisconnect") && disconnectFunction.includes("revocationCredential") &&
  disconnectFunction.includes("invalidateKiteSession(accessToken)") &&
  disconnectFunction.indexOf("stageLocalDisconnect") < disconnectFunction.indexOf("revocationCredential") &&
  disconnectFunction.indexOf("stageLocalDisconnect") < disconnectFunction.indexOf("invalidateKiteSession(accessToken)"),
  "Disconnect must cut local read access before credential handling and provider logout.");
assert(edge.includes('state: "revocation_pending"') && edge.includes("finalizeLocalCredential"),
  "Transient provider logout must preserve a retryable encrypted revocation state.");
assert(edge.includes('new URL("https://api.kite.trade/quote")') &&
  edge.includes('if (action === "market-quote") return marketQuote(req);'),
  "Broker market-depth reads must use the reviewed Kite quote endpoint and explicit action routing.");
const marketQuoteFunction = edge.slice(edge.indexOf("async function marketQuote(req: Request)"), edge.indexOf("async function callback(req: Request)"));
assert(marketQuoteFunction.includes("verifiedIdentity(req, true)") &&
  marketQuoteFunction.includes("readCredential(claims, connection)") &&
  marketQuoteFunction.includes("normalizeKiteMarketQuote") &&
  marketQuoteFunction.includes('orderSubmission: "disabled"'),
  "Broker quote/depth must require fresh AAL2, the bound encrypted credential and read-only response semantics.");
const instrumentMetadataFunction = edge.slice(
  edge.indexOf("async function instrumentMetadata(req: Request)"),
  edge.indexOf('const zerodhaStreamProtocol = "nivedge-zerodha-v1"')
);
assert(instrumentMetadataFunction.includes("verifiedIdentity(req, true)") &&
  instrumentMetadataFunction.includes("readCredential(claims, connection)") &&
  instrumentMetadataFunction.includes('kiteRequest("/user/profile", accessToken)') &&
  instrumentMetadataFunction.includes("kiteInstrumentMasterRequest(instrument, accessToken)") &&
  instrumentMetadataFunction.includes('orderSubmission: "disabled"') &&
  instrumentMetadataFunction.includes('accountPersistence: "none"') &&
  instrumentMetadataFunction.includes('instrumentMasterPersistence: "ephemeral_edge_memory"'),
  "Instrument metadata must require fresh AAL2, validate the bound broker account and remain read-only/non-account-persistent.");
const optionChainFunction = edge.slice(
  edge.indexOf("async function optionChain(req: Request)"),
  edge.indexOf("async function instrumentMetadata(req: Request)")
);
assert(optionChainFunction.includes("verifiedIdentity(req, true)") &&
  optionChainFunction.includes("readCredential(claims, connection)") &&
  optionChainFunction.includes('kiteRequest("/user/profile", accessToken)') &&
  optionChainFunction.includes('kiteInstrumentMasterCsvRequest("NFO", accessToken)') &&
  optionChainFunction.includes("kiteIndexSpotInstrument") &&
  optionChainFunction.includes("selectKiteOptionChainWindow") &&
  optionChainFunction.includes("kiteBatchQuoteRequest") &&
  optionChainFunction.includes("contracts: selectedPairs.map") &&
  optionChainFunction.includes("pair.call.lotSize") &&
  optionChainFunction.includes("pair.call.tickSize") &&
  optionChainFunction.includes("pair.put.lotSize") &&
  optionChainFunction.includes("pair.put.tickSize") &&
  optionChainFunction.includes('coverage: "partial_or_unknown"') &&
  optionChainFunction.includes('orderSubmission: "disabled"') &&
  optionChainFunction.includes('persistence: "none"'),
  "Option Chain snapshot must require fresh AAL2, exact broker identity, bounded NFO contracts, paired lot/tick metadata and read-only partial coverage.");
assert(edge.includes('if (action === "option-chain") return optionChain(req);') &&
  edge.includes("instruments.length > 122") &&
  edge.includes('new URL("https://api.kite.trade/quote")'),
  "Option Chain must use explicit routing and one bounded multi-instrument full-quote request.");
assert(page.includes("Zerodha index Option Chain") &&
  page.includes('name="chain" value="1"') &&
  page.includes("nearest 31 paired CE/PE strikes") &&
  page.includes("NIVEDGE does not calculate PCR or Max Pain from this partial window") &&
  page.includes("IV or Greeks") &&
  page.includes("Live order submission remains disabled"),
  "Broker workspace must expose the bounded Option Chain with explicit non-complete/non-execution boundaries.");
assert(server.includes("parseZerodhaOptionChainSnapshot") &&
  server.includes("validateOptionChainObservation") &&
  server.includes("parseZerodhaOptionContracts") &&
  server.includes("parseZerodhaOptionContractMetadata") &&
  server.includes("!Array.isArray(raw.contracts)") &&
  server.includes("contracts.length !== selection.strikeCount") &&
  server.includes("call.lotSize !== put.lotSize") &&
  server.includes("call.tickSize !== put.tickSize") &&
  server.includes('raw.segment !== "NFO-OPT"') &&
  server.includes('raw.exchange !== "NFO"') &&
  server.includes('coverage: "partial_or_unknown"'),
  "Server boundary must validate the Option Chain plus exact paired contract lot/tick metadata before development paper planning.");
assert(edge.includes('new URL("https://api.kite.trade/instruments/" + encodeURIComponent(exchange))') &&
  edge.includes('if (action === "instrument-metadata") return instrumentMetadata(req);') &&
  edge.includes("kiteInstrumentMasterMaxBytes = 24 * 1024 * 1024") &&
  edge.includes("kiteInstrumentMasterMaxCachedExchanges = 2") &&
  edge.includes("nextKiteInstrumentMasterRefreshMs(fetchedAt)"),
  "Instrument master reads must use a bounded exchange-scoped provider fetch with bounded ephemeral cache and explicit routing.");
assert(page.includes("Contract specification") &&
  page.includes("Verified Kite instrument master") &&
  page.includes("instrumentMetadata.metadata.lotSize") &&
  page.includes("instrumentMetadata.metadata.tickSize") &&
  page.includes("instrumentMetadata.metadata.expiry") &&
  page.includes("instrumentMetadata.metadata.strike") &&
  page.includes("instrumentMetadata.metadata.instrumentToken !== marketQuote.quote.instrumentToken") &&
  page.includes('params.contract === "1" && params.quote === "1"') &&
  page.includes("This metadata is not margin, underlying notional, delta exposure, a fill, or permission to place an order."),
  "Broker UI must show verified contract fields only inside an explicit quote workbench and reject quote/master identity mismatches.");
assert(server.includes("getSession() is used only to transport") && server.includes("client.auth.getUser()") &&
  server.includes("client.auth.getClaims()"), "Raw session token transport must follow verified user/claims checks.");
assert(server.includes('evaluateStepUp(evidence, "broker.connect")') && server.includes("freshTotp"),
  "Broker UI readiness must derive recent TOTP from the signed step-up policy.");
assert(page.includes('verified?.freshTotp === true') && page.includes('/development/security?reauth=broker'),
  "Broker controls must fail closed on stale TOTP and route users to reauthentication.");
const streamFunction = edge.slice(edge.indexOf("async function zerodhaMarketStream(req: Request)"), edge.indexOf("async function callback(req: Request)"));
assert(streamFunction.includes('req.headers.get("origin") !== stableReturnOrigin') &&
  streamFunction.includes("verifiedIdentityToken(token, true)") &&
  streamFunction.includes("readCredential(claims, connection)") &&
  streamFunction.includes('new URL("wss://ws.kite.trade")') &&
  streamFunction.includes('{ a: "subscribe", v: [marketQuote.instrumentToken] }') &&
  streamFunction.includes('{ a: "mode", v: ["full", [marketQuote.instrumentToken]] }') &&
  streamFunction.includes("Order postbacks and broker messages are intentionally not relayed.") &&
  streamFunction.includes("zerodhaStreamStaleAfterMs") &&
  streamFunction.includes("lastProviderActivityAt") &&
  streamFunction.includes("provider_stream_stale") &&
  streamFunction.includes("clearInterval(providerWatchdog)") &&
  streamFunction.includes('orderSubmission: "disabled"') &&
  streamFunction.includes('persistence: "none"'),
  "Live broker relay must enforce origin + fresh TOTP, keep credential server-side, use fixed Kite WebSocket and relay market data only.");
assert(streamClient.includes('new WebSocket(endpoint.toString(), ["nivedge-zerodha-v1","jwt-" + accessToken])') &&
  !streamClient.includes("ws.kite.trade") &&
  !streamClient.includes("NIVEDGE_ZERODHA_API_KEY") &&
  !streamClient.includes('searchParams.set("api_key"') &&
  streamClient.includes("No automatic reconnect") &&
  streamClient.includes("Last broker tick") &&
  streamClient.includes("Relay delivery") &&
  streamClient.includes("server-side stale-feed watchdog") &&
  streamClient.includes("live order submission disabled"),
  "Browser stream must authenticate by custom protocol without provider credential exposure or automatic connection amplification.");
assert(securityPage.includes('reauth === "broker"') && securityPage.includes('returnPath: "/development/brokers"'),
  "Development security must expose only the explicit broker reauthentication mode.");
assert(securityManager.includes("Refresh verification") && securityManager.includes("window.location.replace(reauthentication.returnPath)"),
  "A verified AAL2 session must still be able to re-challenge TOTP and return to the broker workspace.");

const temp = mkdtempSync(join(tmpdir(), "nivedge-zerodha-core-"));
try {
  const config = join(temp, "tsconfig.json");
  writeFileSync(config, JSON.stringify({
    extends: resolve("tsconfig.json"),
    compilerOptions: { noEmit: false, incremental: false, module: "Node16", moduleResolution: "Node16", rootDir: resolve("."), outDir: temp },
    files: [resolve("supabase/functions/broker-zerodha/core.ts")],
    include: [], exclude: []
  }, null, 2));
  const tsc = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compile = spawnSync(tsc, ["-p", config], { cwd: process.cwd(), encoding: "utf8", shell: process.platform === "win32" });
  assert.equal(compile.status, 0, compile.stdout + compile.stderr);
  const require = createRequire(import.meta.url);
  const core = require(join(temp, "supabase/functions/broker-zerodha/core.js"));

  const state = "a".repeat(64);
  const login = new URL(core.buildKiteLoginUrl("kite_key_123", state));
  assert.equal(login.origin, "https://kite.zerodha.com");
  assert.equal(login.pathname, "/connect/login");
  assert.equal(login.searchParams.get("v"), "3");
  assert.equal(login.searchParams.get("api_key"), "kite_key_123");
  assert.equal(new URLSearchParams(login.searchParams.get("redirect_params")).get("nivedge_state"), state);
  assert.ok(!login.toString().includes("secret"));

  const checksum = await core.kiteChecksum("kite_key_123", "request_123", "secret-value-123");
  assert.match(checksum, /^[0-9a-f]{64}$/);

  const sample = Date.UTC(2026, 11, 1, 8, 0, 0);
  assert.equal(new Date(core.nextKiteAccessExpiryMs(sample)).toISOString(), "2026-12-02T00:30:00.000Z");
  assert.equal(core.classifyKiteLogoutResponse(200, {status:"success",data:true}), "revoked");
  assert.equal(core.classifyKiteLogoutResponse(401, null), "already_revoked");
  assert.equal(core.classifyKiteLogoutResponse(403, {status:"error"}), "already_revoked");
  assert.equal(core.classifyKiteLogoutResponse(429, {status:"error"}), "retry");
  assert.equal(core.classifyKiteLogoutResponse(503, null), "retry");
  assert.equal(core.classifyKiteLogoutResponse(200, {status:"success",data:false}), "retry");

  const user = "11111111-1111-4111-8111-111111111111";
  const session = "22222222-2222-4222-8222-222222222222";
  const now = 1_800_000_000;
  const claims = { sub:user, session_id:session, aal:"aal2", exp:now+3600, is_anonymous:false,
    app_metadata:{nivedge_development:true}, amr:[{method:"password",timestamp:now-100},{method:"totp",timestamp:now-10}] };
  assert.ok(core.verifyDevelopmentClaims(user, claims, now, true));
  assert.equal(core.verifyDevelopmentClaims(user, {...claims,aal:"aal1"}, now, true), null);
  assert.equal(core.verifyDevelopmentClaims(user, {...claims,amr:[{method:"totp",timestamp:now-601}]}, now, true), null);
  assert.equal(core.verifyDevelopmentClaims(user, {...claims,amr:[{method:"totp",timestamp:now-20},{method:"password",timestamp:now-10}]}, now, true), null);

  const holdings = core.normalizeKiteHoldings({status:"success",data:[{
    tradingsymbol:"INFY",exchange:"NSE",product:"CNC",quantity:2,average_price:100,last_price:110,pnl:20,day_change_percentage:1.2
  }]});
  assert.equal(holdings?.[0].symbol, "INFY");
  const positions = core.normalizeKitePositions({status:"success",data:{net:[{
    tradingsymbol:"NIFTY26DEC25000CE",exchange:"NFO",product:"NRML",quantity:1,average_price:100,last_price:120,pnl:20,m2m:20,unrealised:20,realised:0
  }],day:[]}});
  assert.equal(positions?.[0].exchange, "NFO");
  assert.equal(core.maskBrokerAccount("AB1234"), "AB••••34");
  assert.equal(core.validKiteInstrument("NSE:INFY"), true);
  assert.equal(core.validKiteInstrument("NSE:NIFTY 50"), true);
  assert.equal(core.validKiteInstrument("NSE:<script>"), false);
  assert.equal(core.validKiteInstrument("UNSAFE:INFY"), false);

  const quotePayload = {status:"success",data:{"NSE:INFY":{
    instrument_token:408065,timestamp:"2026-12-01 15:20:00",last_price:1600,last_quantity:5,
    average_price:1595,volume:100000,buy_quantity:25000,sell_quantity:21000,oi:0,
    ohlc:{open:1580,high:1610,low:1570,close:1590},
    depth:{
      buy:[
        {price:1599.9,quantity:100,orders:3},{price:1599.8,quantity:200,orders:4}
      ],
      sell:[
        {price:1600.1,quantity:120,orders:2},{price:1600.2,quantity:220,orders:5}
      ]
    }
  }}};
  const quote = core.normalizeKiteMarketQuote(quotePayload,"NSE:INFY");
  assert.equal(quote?.instrumentToken,408065);
  assert.equal(quote?.lastPrice,1600);
  assert.equal(quote?.buyDepth[0].price,1599.9);
  assert.equal(quote?.sellDepth[0].orders,2);
  assert.equal(core.normalizeKiteMarketQuote(quotePayload,"NSE:TCS"),null);
  assert.equal(core.kitePriceDivisor("NSE:INFY"),100);
  assert.equal(core.kitePriceDivisor("CDS:USDINR26DEC"),10_000_000);

  const beforeRefresh = Date.UTC(2026,11,1,3,4,0);
  const afterRefresh = Date.UTC(2026,11,1,3,6,0);
  assert.equal(new Date(core.nextKiteInstrumentMasterRefreshMs(beforeRefresh)).toISOString(), "2026-12-01T03:05:00.000Z");
  assert.equal(new Date(core.nextKiteInstrumentMasterRefreshMs(afterRefresh)).toISOString(), "2026-12-02T03:05:00.000Z");

  const instrumentHeader = "instrument_token,exchange_token,tradingsymbol,name,last_price,expiry,strike,tick_size,lot_size,instrument_type,segment,exchange";
  const instrumentCsv = [
    instrumentHeader,
    '408065,1594,INFY,INFOSYS,0,,0,0.05,1,EQ,NSE,NSE',
    '123456,98765,NIFTY26DEC25000CE,NIFTY,0,2026-12-31,25000,0.05,65,CE,NFO-OPT,NFO',
    '123457,98766,NIFTY26DECFUT,NIFTY,0,2026-12-31,0,0.05,65,FUT,NFO-FUT,NFO',
    '500001,5555,RELIANCE,"Reliance, Industries",0,,0,0.05,1,EQ,BSE,BSE'
  ].join("\n");
  const optionMetadata = core.findKiteInstrumentMetadata(instrumentCsv, "NFO:NIFTY26DEC25000CE");
  assert.deepEqual(optionMetadata, {
    instrument: "NFO:NIFTY26DEC25000CE",
    instrumentToken: 123456,
    exchangeToken: "98765",
    symbol: "NIFTY26DEC25000CE",
    name: "NIFTY",
    expiry: "2026-12-31",
    strike: 25000,
    tickSize: 0.05,
    lotSize: 65,
    instrumentType: "CE",
    segment: "NFO-OPT",
    exchange: "NFO"
  });
  assert.equal("lastPrice" in optionMetadata, false, "Daily instrument-master last_price must not be exposed as live market data.");
  assert.equal(core.findKiteInstrumentMetadata(instrumentCsv, "NFO:NIFTY26DECFUT")?.strike, null);
  assert.equal(core.findKiteInstrumentMetadata(instrumentCsv, "BSE:RELIANCE")?.name, "Reliance, Industries");
  assert.equal(core.findKiteInstrumentMetadata(instrumentCsv, "NFO:MISSING"), null);
  assert.equal(core.findKiteInstrumentMetadata(instrumentCsv.replace("tick_size", "tick"), "NSE:INFY"), null);
  assert.equal(core.findKiteInstrumentMetadata(instrumentCsv + "\n123456,98765,NIFTY26DEC25000CE,NIFTY,0,2026-12-31,25000,0.05,65,CE,NFO-OPT,NFO", "NFO:NIFTY26DEC25000CE"), null);
  assert.equal(core.findKiteInstrumentMetadata(instrumentCsv.replace(",65,CE,NFO-OPT,NFO", ",0,CE,NFO-OPT,NFO"), "NFO:NIFTY26DEC25000CE"), null);
  assert.equal(core.findKiteInstrumentMetadata(instrumentCsv.replace("2026-12-31,25000", "2026-99-99,25000"), "NFO:NIFTY26DEC25000CE"), null);

  const chainCsv = [
    instrumentHeader,
    "710001,7101,NIFTY26D0324900CE,NIFTY,0,2026-12-03,24900,0.05,65,CE,NFO-OPT,NFO",
    "710002,7102,NIFTY26D0324900PE,NIFTY,0,2026-12-03,24900,0.05,65,PE,NFO-OPT,NFO",
    "710003,7103,NIFTY26D0325000CE,NIFTY,0,2026-12-03,25000,0.05,65,CE,NFO-OPT,NFO",
    "710004,7104,NIFTY26D0325000PE,NIFTY,0,2026-12-03,25000,0.05,65,PE,NFO-OPT,NFO",
    "710005,7105,NIFTY26D0325100CE,NIFTY,0,2026-12-03,25100,0.05,65,CE,NFO-OPT,NFO",
    "710006,7106,NIFTY26D0325100PE,NIFTY,0,2026-12-03,25100,0.05,65,PE,NFO-OPT,NFO",
    "720001,7201,NIFTY26D1025000CE,NIFTY,0,2026-12-10,25000,0.05,65,CE,NFO-OPT,NFO",
    "720002,7202,NIFTY26D1025000PE,NIFTY,0,2026-12-10,25000,0.05,65,PE,NFO-OPT,NFO",
    "810001,8101,BANKNIFTY26D0352000CE,BANKNIFTY,0,2026-12-03,52000,0.05,30,CE,NFO-OPT,NFO",
    "810002,8102,BANKNIFTY26D0352000PE,BANKNIFTY,0,2026-12-03,52000,0.05,30,PE,NFO-OPT,NFO"
  ].join("\n");
  const contracts = core.findKiteOptionChainContracts(
    chainCsv,
    "NIFTY",
    null,
    Date.UTC(2026, 11, 1, 6, 0, 0)
  );
  assert.equal(contracts?.expiry, "2026-12-03");
  assert.deepEqual(contracts?.pairs.map(pair => pair.strike), [24900, 25000, 25100]);
  assert.equal(contracts?.pairs[1].call.instrument, "NFO:NIFTY26D0325000CE");
  assert.equal(core.kiteIndexSpotInstrument("NIFTY"), "NSE:NIFTY 50");
  assert.equal(core.kiteIndexSpotInstrument("SENSEX"), null);
  const selectedPairs = core.selectKiteOptionChainWindow(contracts.pairs, 25020, 2);
  assert.deepEqual(selectedPairs.map(pair => pair.strike), [25000, 25100]);

  const indexQuote = core.normalizeKiteIndexQuote({status:"success",data:{"NSE:NIFTY 50":{
    instrument_token:256265,timestamp:"2026-12-01 15:20:05",last_price:25020
  }}},"NSE:NIFTY 50");
  assert.equal(indexQuote?.lastPrice, 25020);
  assert.equal(indexQuote?.observedAt, "2026-12-01T09:50:05.000Z");

  const optionRow = (instrumentToken, lastPrice, bid, ask, oi, timestamp) => ({
    instrument_token:instrumentToken,timestamp,last_price:lastPrice,volume:1000,oi,
    depth:{
      buy:[{price:bid,quantity:100,orders:2}],
      sell:[{price:ask,quantity:120,orders:3}]
    }
  });
  const optionQuotes = {status:"success",data:{
    "NFO:NIFTY26D0325000CE":optionRow(710003,120,119.5,120.5,50000,"2026-12-01 15:20:04"),
    "NFO:NIFTY26D0325000PE":optionRow(710004,95,94.5,95.5,54000,"2026-12-01 15:20:03"),
    "NFO:NIFTY26D0325100CE":optionRow(710005,75,74.5,75.5,42000,"2026-12-01 15:20:02"),
    "NFO:NIFTY26D0325100PE":optionRow(710006,150,149.5,150.5,45000,"2026-12-01 15:20:01")
  }};
  const chainQuotes = core.normalizeKiteOptionChainQuotes(optionQuotes, selectedPairs);
  assert.equal(chainQuotes?.observedAt, "2026-12-01T09:50:01.000Z");
  assert.equal(chainQuotes?.strikes[0].call.bid, 119.5);
  assert.equal(chainQuotes?.strikes[1].put.openInterest, 45000);
  assert.equal(core.normalizeKiteOptionChainQuotes({
    ...optionQuotes,
    data: {...optionQuotes.data, "NFO:EXTRA": optionRow(999999,1,1,1,1,"2026-12-01 15:20:01")}
  }, selectedPairs), null, "Unexpected provider quote keys must fail closed.");

  const packet = Buffer.alloc(184);
  packet.writeUInt32BE(408065,0);
  packet.writeInt32BE(160000,4);
  packet.writeUInt32BE(5,8);
  packet.writeInt32BE(159500,12);
  packet.writeUInt32BE(100000,16);
  packet.writeUInt32BE(25000,20);
  packet.writeUInt32BE(21000,24);
  packet.writeInt32BE(158000,28);
  packet.writeInt32BE(161000,32);
  packet.writeInt32BE(157000,36);
  packet.writeInt32BE(159000,40);
  packet.writeUInt32BE(1796118600,44);
  packet.writeUInt32BE(12000,48);
  packet.writeUInt32BE(14000,52);
  packet.writeUInt32BE(9000,56);
  packet.writeUInt32BE(1796118600,60);
  for (let index=0; index<10; index++) {
    const offset=64+index*12;
    packet.writeUInt32BE(100+index,offset);
    packet.writeInt32BE(index<5 ? 159990-index*10 : 160010+(index-5)*10,offset+4);
    packet.writeUInt16BE(index+1,offset+8);
  }
  const frame = Buffer.alloc(188);
  frame.writeUInt16BE(1,0);
  frame.writeUInt16BE(184,2);
  packet.copy(frame,4);
  const ticks = core.parseKiteBinaryFrame(frame,408065,100);
  assert.equal(ticks?.length,1);
  assert.equal(ticks?.[0].mode,"full");
  assert.equal(ticks?.[0].lastPrice,1600);
  assert.equal(ticks?.[0].buyDepth.length,5);
  assert.equal(ticks?.[0].sellDepth.length,5);
  assert.equal(ticks?.[0].buyDepth[0].orders,1);
  assert.equal(ticks?.[0].buyDepth[0].price,1599.9);
  assert.equal(ticks?.[0].sellDepth[0].price,1600.1);
  assert.equal(core.parseKiteBinaryFrame(frame,999999,100),null);
  assert.deepEqual(core.parseKiteBinaryFrame(Buffer.from([0]),408065,100),[]);
} finally {
  rmSync(temp, { recursive: true, force: true });
}

console.log("Zerodha read-only control-plane tests passed: fresh AAL2, one-time login state, official read/logout/market-quote/instrument-master/option-chain endpoints, exact contract metadata, paired Option Chain lot/tick parsing, bounded daily master cache, server-only authenticated WebSocket streaming, stale-feed watchdog, 5-level depth normalization, expiry, two-phase revocation, pinned Edge dependencies and no live-order surface verified.");
