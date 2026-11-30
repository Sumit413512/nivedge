import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected TypeError message: ${thrown.message}`
  );
}

async function assertTypeErrorAsync(action, expectedMessage) {
  let thrown = null;
  try {
    await action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected TypeError message: ${thrown.message}`
  );
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-market-data-")
);

try {
  const tscBinary = resolve("node_modules/typescript/bin/tsc");

  const compile = spawnSync(
    process.execPath,
    [
      tscBinary,
      "src/modules/market-data/provider.ts",
      "src/modules/market-data/kite-paper-quote.ts",
      "src/modules/market-data/development-kite-paper-batch.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--outDir",
      tempDir,
      "--skipLibCheck",
      "--ignoreConfig"
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 60_000,
      windowsHide: true
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Market data test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createMarketDataFreshnessPolicy,
    evaluateMarketQuoteFreshness,
    requireFreshMarketQuote,
    validateFreshMarketQuotePermit,
    MarketDataFreshnessError,
    validateMarketQuoteObservation
  } = require(join(tempDir, "domain", "market-data.js"));
  const {
    readFreshMarketQuote
  } = require(
    join(tempDir, "modules", "market-data", "provider.js")
  );

  {
    const { createKitePaperQuoteProvider, ingestApprovedKitePaperQuote } = require(
      join(tempDir, "modules", "market-data", "kite-paper-quote.js")
    );
    const equity = { market: "NSE", symbol: "EXAMPLE", instrumentId: "NSE:EXAMPLE" };
    const key = "NSE:EXAMPLE";
    const now = () => new Date("2026-11-23T05:00:01.000Z");
    const payload = {
      instrument_token: 42, timestamp: "2026-11-23 10:30:00", last_price: 105,
      depth: { buy: [{ price: 104, quantity: 12 }], sell: [{ price: 106, quantity: 15 }] },
    };
    let reads = 0;
    let vendorData = { [key]: payload };
    const provider = createKitePaperQuoteProvider(
      { instrument: equity, instrumentToken: 42 },
      { apiKey: "fixture_api", accessToken: "fixture_token" },
      async (url, init) => {
        reads++;
        assert(new URL(url).origin === "https://api.kite.trade" && new URL(url).searchParams.get("i") === key, "Only the approved symbol is requested.");
        assert(init.redirect === "error" && init.signal instanceof AbortSignal && init.method==="GET" && init.credentials==="omit", "The transport blocks redirects, omits cookies and has a deadline.");
        return Response.json({ status: "success", data: vendorData });
      }, now,
    );
    const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
    const approval = {
      approvalId: id(1), userId: id(2), requestId: id(3), phase: "entry", providerReference: "kite-connect",
      evidenceKind: "licensed", enabled: true, validUntil: "2026-11-23T05:01:00Z", instrument: equity,
    };
    const writes = [];
    const sink = async value => { writes.push(value); return writes.length === 1 ? "ingested" : "already_ingested"; };
    const run = item => ingestApprovedKitePaperQuote(item, provider, sink, now);
    assert(await run({ ...approval, enabled: false }) === "denied" && reads === 0, "Disabled approval blocks outbound reads.");
    assert(await run({ ...approval, validUntil: now().toISOString() }) === "denied" && reads === 0, "Expired approval blocks outbound reads.");
    assert(await run(approval) === "ingested" && writes[0].observedAt === "2026-11-23T05:00:00.000Z" && writes[0].bid === 104 && writes[0].ask === 106, "Exchange time and bid and ask reach the scoped sink.");
    assert(await run(approval) === "already_ingested" && JSON.stringify(writes[0]) === JSON.stringify(writes[1]), "Same observation retries with identical identity and payload.");
    vendorData = {};
    assert(await run(approval) === "unavailable" && writes.length === 2, "Missing instruments do not create quotes.");
    vendorData = { [key]: { ...payload, timestamp: "2026-11-23 10:29:00" } };
    assert(await run(approval) === "stale" && writes.length === 2, "Stale exchange observations never reach the sink.");
    vendorData = { [key]: { ...payload, instrument_token: 43 } };
    await assertTypeErrorAsync(() => run(approval), /reviewed instrument token/);
    assert(writes.length === 2, "Mismatched quotes never reach the sink.");
    vendorData = { [key]: payload };
    let clocks = 0;
    assert(await ingestApprovedKitePaperQuote(approval, provider, sink,
      () => clocks++ === 0 ? now() : new Date(approval.validUntil)) === "denied" && writes.length === 2,
      "Approval expiry during the provider read prevents ingestion.");
    console.log("Kite paper quote adapter checks passed with approved fixture observations.");

    const { runDevelopmentKiteQuoteBatch } = require(
      join(tempDir, "modules", "market-data", "development-kite-paper-batch.js")
    );
    const job = { ...approval, mapping: { instrument: equity, instrumentToken: 42 } };
    const dbCalls = [];
    let approved = false;
    let writable = true;
    let vendorResolutions = 0;
    const database = { projectRef: "pnnnujpxugsuiqmcatcz", async query(statement, parameters) {
      dbCalls.push({ statement, parameters });
      if (parameters.length === 5) return approved ? [{ validUntil: approval.validUntil }] : [];
      if (!writable) return [];
      const { id: quoteId } = JSON.parse(parameters[5]);
      return [{ result: { quoteId, status: "ingested" } }];
    } };
    const resolveProvider = () => { vendorResolutions++; return provider; };
    const batch = (...jobs) => runDevelopmentKiteQuoteBatch(jobs, database, resolveProvider, now);
    assert((await batch(job))[0].status === "denied" && vendorResolutions === 0, "Approval must exist in the private database before any vendor resolution.");
    approved = true;
    assert((await batch(job))[0].status === "ingested" && vendorResolutions === 1, "An eligible observation reaches the private writer.");
    const { statement, parameters } = dbCalls.at(-1);
    assert(statement.includes("private.ingest_development_paper_quote($6::jsonb)") &&
      !statement.includes(job.requestId) && parameters[2] === job.requestId &&
      JSON.parse(parameters[5]).requestId === job.requestId, "The scoped private SQL write binds values separately.");
    writable = false;
    assert((await batch(job))[0].status === "denied", "Changed eligibility suppresses a write.");
    writable = true;
    const invalidResult = { ...database, query: async (sql, values) => values.length === 6
      ? [{ result: { quoteId: id(99), status: "ingested" } }] : database.query(sql, values) };
    const unknown = (await runDevelopmentKiteQuoteBatch([job], invalidResult, resolveProvider, now))[0];
    assert(unknown.status === "write_unconfirmed" && unknown.quoteId === writes[0].id,
      "A mismatched database receipt requires reconciliation of the deterministic quote identity.");
    let attemptedWrites = 0;
    const lostReceipt = { ...database, async query(sql, values) {
      if (values.length === 5) return database.query(sql, values);
      if (values.length === 1) return []; // not observed is never proof of rollback
      attemptedWrites++;
      throw new Error("Private transport failure after possible commit");
    } };
    const ambiguous = (await runDevelopmentKiteQuoteBatch([job], lostReceipt, resolveProvider, now))[0];
    assert(ambiguous.status === "write_unconfirmed" && ambiguous.quoteId === unknown.quoteId &&
      attemptedWrites === 1 && !JSON.stringify(ambiguous).includes("transport"), "Ambiguous writes are never retried or misreported as safe failures.");
    let reconciliationReads = 0, reconciliationWrites = 0;
    const recovered = { ...database, async query(sql, values) {
      if (values.length === 5) return database.query(sql, values);
      if (values.length === 6) {
        reconciliationWrites++;
        throw new Error("Fixture response lost after possible commit");
      }
      reconciliationReads++;
      assert(values.length === 1 && sql.includes("ingestion_fingerprint") &&
        sql.includes("q.ingestion_approval_id") && sql.includes("q.user_id") &&
        sql.includes("q.request_id") && sql.includes("q.phase") && sql.includes("q.instrument") &&
        !sql.includes("ingest_development_paper_quote") && !sql.includes(job.requestId),
        "Receipt recovery must use read-only parameterized exact-scope matching.");
      const payload = JSON.parse(values[0]);
      assert(JSON.stringify(payload) === JSON.stringify(writes[0]), "Receipt lookup uses the exact attempted observation.");
      return [{quoteId:payload.id,matches:true}];
    }};
    const confirmed = (await runDevelopmentKiteQuoteBatch([job],recovered,resolveProvider,now))[0];
    assert(confirmed.status === "write_reconciled" && confirmed.quoteId === writes[0].id &&
      reconciliationReads === 1 && reconciliationWrites === 1, "One exact read may recover a lost write response without repeating the write.");
    for (const receipt of [[],[{quoteId:writes[0].id,matches:false}],[{quoteId:id(99),matches:true}],
      [{quoteId:writes[0].id,matches:"true"}],[{quoteId:writes[0].id,matches:true},{quoteId:writes[0].id,matches:true}]]) {
      let mutations = 0;
      const adapter = {...database,async query(sql,values) {
        if(values.length===5) return database.query(sql,values);
        if(values.length===6){mutations++;throw Error("fixture lost receipt");}
        return receipt;
      }};
      assert((await runDevelopmentKiteQuoteBatch([job],adapter,resolveProvider,now))[0].status==="write_unconfirmed" &&
        mutations===1, "Missing, mismatched or malformed receipt cannot confirm a write or authorize retry.");
    }
    const corruptRead = { ...database, async query() { return {}; } };
    assert((await runDevelopmentKiteQuoteBatch([job], corruptRead, resolveProvider, now))[0].status === "failed",
      "Malformed approval read is not authorization denial or a write attempt.");
    const corruptWrite = { ...database, async query(sql, values) {
      return values.length === 5 ? database.query(sql, values) : {};
    } };
    assert((await runDevelopmentKiteQuoteBatch([job], corruptWrite, resolveProvider, now))[0].status === "write_unconfirmed",
      "Malformed write response is not proof of denial.");
    const mutateParameters = { ...database, async query(sql, values) {
      if (values.length === 5) {
        values[2] = id(99);
        return [{ validUntil: approval.validUntil }];
      }
      assert(values[2] === job.requestId && JSON.parse(values[5]).requestId === job.requestId,
        "A database adapter must not mutate later write scope.");
      return [{ result: { quoteId: JSON.parse(values[5]).id, status: "already_ingested" } }];
    } };
    assert((await runDevelopmentKiteQuoteBatch([job], mutateParameters, mapping => {
      mapping.instrument.instrumentId = "NSE:CHANGED";
      return provider;
    }, now))[0].status === "already_ingested", "Provider-local mapping changes do not alter the approved scope.");
    const readsBeforeBatch = dbCalls.length;
    await assertTypeErrorAsync(() => batch(job, { ...job, approvalId: id(6) }), /Repeated plan phase/);
    for (const invalid of [
      [job, , { ...job, requestId: id(8) }],
      [job, { ...job, requestId: { toString: () => id(8) } }],
      [job, { ...job, requestId: id(8), mapping: { ...job.mapping, instrumentToken: 0 } }],
    ]) {
      await assertTypeErrorAsync(() => runDevelopmentKiteQuoteBatch(invalid, database, resolveProvider, now),
        /Invalid quote job scope|reviewed Kite equity mapping/);
    }
    assert(dbCalls.length === readsBeforeBatch, "Invalid batch never reaches the database.");
    let failedJobs = 0;
    const results = await runDevelopmentKiteQuoteBatch([job, { ...job, requestId: id(7) }], database, () => {
      if (failedJobs++ === 0) throw new Error("Private fixture credentials must not leak");
      return provider;
    }, now);
    assert(results[0].status === "failed" && results[1].status === "ingested" &&
      !JSON.stringify(results).includes("credentials"), "One provider error neither leaks details nor blocks a separate approved job.");
    const parallelJobs=Array.from({length:8},(_,i)=>({...job,requestId:id(100+i)}));
    let active=0,peak=0,completed=0;
    const delayedProvider=()=>({async readQuote(instrument){
      active++;peak=Math.max(peak,active);
      try{await new Promise(resolve=>setTimeout(resolve,5));completed++;return provider.readQuote(instrument);}
      finally{active--;}
    }});
    const parallel=await runDevelopmentKiteQuoteBatch(parallelJobs,database,delayedProvider,now,{concurrency:3});
    assert(peak===3&&completed===8,"Opt-in concurrency remains bounded and visits every job.");
    assert(parallel.every((r,i)=>r.requestId===parallelJobs[i].requestId&&r.status==="ingested"),"Results retain input order despite concurrent completion.");
    active=0;peak=0;completed=0;
    await runDevelopmentKiteQuoteBatch(parallelJobs.slice(0,4),database,delayedProvider,now);
    assert(peak===1&&completed===4,"Serial remains the default for unapproved parallel provider usage.");
    const previousCalls=dbCalls.length;
    for(const bad of [0,4,1.5,NaN]) {
      let rejected=false;try{await runDevelopmentKiteQuoteBatch(parallelJobs,database,delayedProvider,now,{concurrency:bad});}catch(e){rejected=e instanceof RangeError;}
      assert(rejected,"Invalid concurrency must fail closed.");
    }
    assert(dbCalls.length===previousCalls,"Invalid options must not reach database or provider.");
    assert(dbCalls.filter(x=>x.parameters.length===5).every(x=>x.statement.includes("actor.banned_until")),"Quote preflight must reject banned users.");
    assertTypeError(()=>createKitePaperQuoteProvider({instrument:equity,instrumentToken:42},{apiKey:123,accessToken:"fixture_token"},async()=>{throw Error("Must not fetch");},now),/credentials/);
    console.log("Private development Kite batch checks passed, including bounded opt-in concurrency and default serial processing.");
  }

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE",
    optionContract: {
      kind: "option",
      underlying: "NIFTY",
      expiry: "2026-10-29",
      strike: 22000,
      optionSide: "call"
    }
  };

  const policy = createMarketDataFreshnessPolicy({
    policyReference: "paper-quote-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 1000
  });

  const quote = validateMarketQuoteObservation({
    instrument,
    sourceReference: "provider-a:quote:123",
    observedAt: "2026-10-03T10:00:00+05:30",
    receivedAt: "2026-10-03T10:00:00.100+05:30",
    lastPrice: 101.5,
    bid: 101.45,
    ask: 101.55
  });

  assert(
    quote.lastPrice === 101.5 &&
      quote.bid === 101.45 &&
      quote.ask === 101.55,
    "Valid quote fields changed unexpectedly."
  );

  const exactCutoff = evaluateMarketQuoteFreshness(
    quote,
    "2026-10-03T10:00:05+05:30",
    policy
  );
  assert(
    exactCutoff.status === "fresh" &&
      exactCutoff.ageMs === 5000,
    "Quote at the exact max-age cutoff must remain fresh."
  );

  const stale = evaluateMarketQuoteFreshness(
    quote,
    "2026-10-03T10:00:05.001+05:30",
    policy
  );
  assert(
    stale.status === "stale" &&
      stale.ageMs === 5001,
    "Quote older than maxAgeMs must be stale."
  );

  const smallFutureQuote = {
    ...quote,
    observedAt: "2026-10-03T10:00:05.500+05:30",
    receivedAt: "2026-10-03T10:00:05.600+05:30"
  };
  const toleratedFuture = evaluateMarketQuoteFreshness(
    smallFutureQuote,
    "2026-10-03T10:00:05+05:30",
    policy
  );
  assert(
    toleratedFuture.status === "fresh" &&
      toleratedFuture.ageMs === 0,
    "Future timestamp inside configured skew tolerance must remain usable."
  );

  const futureQuote = {
    ...quote,
    observedAt: "2026-10-03T10:00:06.001+05:30",
    receivedAt: "2026-10-03T10:00:06.100+05:30"
  };
  const future = evaluateMarketQuoteFreshness(
    futureQuote,
    "2026-10-03T10:00:05+05:30",
    policy
  );
  assert(
    future.status === "future",
    "Quote beyond configured future skew must fail closed."
  );

  let freshnessError = null;
  try {
    requireFreshMarketQuote(
      quote,
      "2026-10-03T10:00:06+05:30",
      policy
    );
  } catch (error) {
    freshnessError = error;
  }
  assert(
    freshnessError instanceof MarketDataFreshnessError &&
      freshnessError.code === "market_data_stale",
    "requireFreshMarketQuote must expose a typed stale-data error."
  );

  assertTypeError(
    () =>
      validateMarketQuoteObservation({
        ...quote,
        lastPrice: 0
      }),
    /lastPrice must be a finite number greater than zero/
  );

  assertTypeError(
    () =>
      validateMarketQuoteObservation({
        ...quote,
        bid: 102,
        ask: 101
      }),
    /bid cannot be greater than ask/
  );

  assertTypeError(
    () =>
      validateMarketQuoteObservation({
        ...quote,
        observedAt: "2026-10-03T10:00:01+05:30",
        receivedAt: "2026-10-03T10:00:00+05:30"
      }),
    /receivedAt cannot be earlier than observedAt/
  );

  assertTypeError(
    () =>
      createMarketDataFreshnessPolicy({
        policyReference: "invalid",
        maxAgeMs: 0,
        maxFutureSkewMs: 0
      }),
    /maxAgeMs must be a positive safe integer/
  );

  let providerCalls = 0;
  const provider = {
    async readQuote(requestedInstrument) {
      providerCalls += 1;
      assert(
        requestedInstrument.instrumentId === instrument.instrumentId,
        "Provider received the wrong requested instrument."
      );
      return quote;
    }
  };

  const freshRead = await readFreshMarketQuote(
    provider,
    instrument,
    "2026-10-03T10:00:04+05:30",
    policy
  );
  assert(
    freshRead.status === "fresh" &&
      freshRead.permit.quote.sourceReference ===
        "provider-a:quote:123" &&
      freshRead.permit.policyReference ===
        "paper-quote-freshness-v1",
    "Provider reader must return a policy-bound fresh quote permit."
  );
  assert(
    providerCalls === 1,
    "Provider reader must make exactly one quote request."
  );

  const revalidatedPermit = validateFreshMarketQuotePermit(
    freshRead.permit,
    policy
  );
  assert(
    revalidatedPermit.ageMs === freshRead.permit.ageMs &&
      revalidatedPermit.policyReference ===
        freshRead.permit.policyReference,
    "Fresh quote permit must revalidate against its exact freshness policy."
  );

  for (const tamperedPermit of [
    {
      ...freshRead.permit,
      ageMs: freshRead.permit.ageMs + 1
    },
    {
      ...freshRead.permit,
      policyReference: "different-policy"
    },
    {
      ...freshRead.permit,
      maxAgeMs: freshRead.permit.maxAgeMs + 1
    },
    {
      ...freshRead.permit,
      maxFutureSkewMs: freshRead.permit.maxFutureSkewMs + 1
    }
  ]) {
    assertTypeError(
      () => validateFreshMarketQuotePermit(tamperedPermit, policy),
      /does not match the required freshness policy/
    );
  }

  const unavailable = await readFreshMarketQuote(
    { async readQuote() { return null; } },
    instrument,
    "2026-10-03T10:00:04+05:30",
    policy
  );
  assert(
    unavailable.status === "unavailable",
    "Null provider result must map to unavailable."
  );

  const staleRead = await readFreshMarketQuote(
    { async readQuote() { return quote; } },
    instrument,
    "2026-10-03T10:00:06+05:30",
    policy
  );
  assert(
    staleRead.status === "stale" &&
      staleRead.ageMs === 6000,
    "Provider reader must expose stale state without inventing replacement data."
  );

  await assertTypeErrorAsync(
    () =>
      readFreshMarketQuote(
        {
          async readQuote() {
            return {
              ...quote,
              instrument: {
                ...instrument,
                instrumentId: "NFO:DIFFERENT"
              }
            };
          }
        },
        instrument,
        "2026-10-03T10:00:04+05:30",
        policy
      ),
    /different instrument than requested/
  );

  await assertTypeErrorAsync(
    () => readFreshMarketQuote({
      async readQuote(requestedInstrument) {
        requestedInstrument.market = "NSE";
        return { ...quote, instrument: { ...requestedInstrument } };
      }
    }, instrument, "2026-10-03T10:00:04+05:30", policy),
    /requires an options market/
  );

  for (const drift of [
    { symbol: "DIFFERENT" },
    { instrumentId: "NFO:DIFFERENT" },
    { brokerInstrumentId: "different-provider-token" },
    { optionContract: { ...instrument.optionContract, expiry: "2026-11-26" } },
    { optionContract: { ...instrument.optionContract, strike: 22100 } },
    { optionContract: { ...instrument.optionContract, optionSide: "put" } }
  ]) {
    let calls = 0;
    await assertTypeErrorAsync(
      () => readFreshMarketQuote({
        async readQuote(requestedInstrument) {
          calls += 1;
          await Promise.resolve();
          Object.assign(requestedInstrument, drift);
          return { ...quote, instrument: { ...requestedInstrument } };
        }
      }, instrument, "2026-10-03T10:00:04+05:30", policy),
      /different instrument than requested/
    );
    assert(calls === 1, "Identity drift must not trigger retries or alternate reads.");
  }

  const correctDespiteArgumentMutation = await readFreshMarketQuote({
    async readQuote(requestedInstrument) {
      requestedInstrument.instrumentId = "provider-local-change";
      return quote;
    }
  }, instrument, "2026-10-03T10:00:04+05:30", policy);
  assert(correctDespiteArgumentMutation.status === "fresh" &&
    instrument.instrumentId === "NFO:NIFTY26OCT22000CE",
  "Provider-local argument mutation must not corrupt original identity or reject a correct quote.");

  for (const [evaluatedAt, expectedStatus] of [
    ["2026-10-03T10:00:06+05:30", "stale"],
    ["2026-10-03T09:59:58+05:30", "future"]
  ]) {
    const mutablePolicy = { ...policy };
    let calls = 0;
    const result = await readFreshMarketQuote({
      async readQuote() {
        calls += 1;
        await Promise.resolve();
        mutablePolicy.policyReference = "changed-policy";
        mutablePolicy.maxAgeMs = 60_000;
        mutablePolicy.maxFutureSkewMs = 60_000;
        return quote;
      }
    }, instrument, evaluatedAt, mutablePolicy);
    assert(result.status === expectedStatus &&
      result.policyReference === policy.policyReference && calls === 1,
    "Changing policy during provider wait must not upgrade stale/future quotes to fresh.");
    assert(mutablePolicy.policyReference === "changed-policy",
      "Capturing policy must not freeze or overwrite caller-owned objects.");
  }

  let invalidPolicyReads = 0;
  await assertTypeErrorAsync(() => readFreshMarketQuote({
    async readQuote() { invalidPolicyReads += 1; return quote; }
  }, instrument, "2026-10-03T10:00:04+05:30", { ...policy, maxAgeMs: 0 }),
  /maxAgeMs must be a positive safe integer/);
  assert(invalidPolicyReads === 0, "Invalid freshness policy must fail before provider access.");

  const domainSource = readFileSync(
    "src/domain/market-data.ts",
    "utf8"
  );
  const providerSource = readFileSync(
    "src/modules/market-data/provider.ts",
    "utf8"
  );
  for (const [label, source] of [
    ["market data domain", domainSource],
    ["market data provider boundary", providerSource]
  ]) {
    for (const forbidden of [
      "Date.now",
      "Math.random",
      "fetch(",
      "createClient(",
      "supabase.",
      "submitOrder("
    ]) {
      assert(
        !source.includes(forbidden),
        `${label} must not activate hidden runtime behavior: ${forbidden}`
      );
    }
  }

  console.log(
    "Market data tests passed: quote/freshness validation, durable option-contract identity, immutable request and policy binding across provider waits, no retry on identity drift, permit revalidation and unavailable states verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
