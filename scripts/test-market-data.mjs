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

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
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

  for (const drift of [
    { market: "NSE" },
    { symbol: "DIFFERENT" },
    { instrumentId: "NFO:DIFFERENT" },
    { brokerInstrumentId: "different-provider-token" }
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
    "Market data tests passed: quote/freshness validation, immutable request and policy binding across provider waits, no retry on identity drift, permit revalidation and unavailable states verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
