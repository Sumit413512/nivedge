import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function assertTypeError(action, expectedMessage) {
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
  join(tmpdir(), "nivedge-paper-entry-market-evaluation-")
);

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/modules/paper-trading/entry-market-evaluation.ts",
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
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Paper entry market evaluation compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    evaluatePaperEntryFromMarketProvider
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "entry-market-evaluation.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const policy = {
    methodologyVersion: "paper-top-of-book-fill-v1",
    freshnessPolicy: {
      policyReference: "paper-quote-freshness-v1",
      maxAgeMs: 5000,
      maxFutureSkewMs: 1000
    }
  };

  function draftFor(overrides = {}) {
    return createPaperFollowRequest({
      id: "paper-entry-eval-001",
      userId: "user-001",
      opportunityVersionId: "opportunity-version-001",
      orderDraft: {
        instrument,
        side: "buy",
        quantity: 50,
        orderType: "market",
        productType: "intraday",
        validity: "day",
        ...overrides
      },
      createdAt: "2026-10-03T09:15:00+05:30",
      expiresAt: "2026-10-03T15:30:00+05:30"
    });
  }

  function waitingForMarket(overrides = {}) {
    return preparePaperFollowForMarketData(
      draftFor(overrides),
      "2026-10-03T09:15:30+05:30"
    );
  }

  function quote(overrides = {}) {
    return {
      instrument,
      sourceReference: "provider-a:nfo:quote:entry-001",
      observedAt: "2026-10-03T09:16:00+05:30",
      receivedAt: "2026-10-03T09:16:00.100+05:30",
      lastPrice: 101,
      bid: 100.9,
      ask: 101.1,
      ...overrides
    };
  }

  let freshCalls = 0;
  const filled = await evaluatePaperEntryFromMarketProvider(
    {
      async readQuote(requestedInstrument) {
        freshCalls += 1;
        assert(
          requestedInstrument.instrumentId === instrument.instrumentId,
          "Entry evaluator requested the wrong instrument."
        );
        return quote();
      }
    },
    waitingForMarket(),
    "2026-10-03T09:16:00.200+05:30",
    policy
  );
  assert(
    filled.status === "filled" &&
      filled.evidence.simulatedFillPrice === 101.1 &&
      filled.evidence.executionMode === "paper",
    "Fresh market quote must flow into the paper fill decision."
  );
  assert(
    freshCalls === 1,
    "Fresh entry evaluation must make exactly one provider quote read."
  );

  let unavailableCalls = 0;
  const unavailable = await evaluatePaperEntryFromMarketProvider(
    {
      async readQuote() {
        unavailableCalls += 1;
        return null;
      }
    },
    waitingForMarket(),
    "2026-10-03T09:16:00.200+05:30",
    policy
  );
  assert(
    unavailable.status === "market_data_unavailable" &&
      unavailable.policyReference === "paper-quote-freshness-v1",
    "Null quote must remain a distinct unavailable market-data state."
  );
  assert(
    unavailableCalls === 1,
    "Unavailable evaluation must still perform only one provider read."
  );

  const stale = await evaluatePaperEntryFromMarketProvider(
    {
      async readQuote() {
        return quote({
          observedAt: "2026-10-03T09:15:50+05:30",
          receivedAt: "2026-10-03T09:15:50.100+05:30"
        });
      }
    },
    waitingForMarket(),
    "2026-10-03T09:16:00.200+05:30",
    policy
  );
  assert(
    stale.status === "market_data_stale" &&
      stale.ageMs === 10200 &&
      stale.observation.sourceReference ===
        "provider-a:nfo:quote:entry-001",
    "Stale quote must remain market_data_stale and must not become a paper fill."
  );

  const future = await evaluatePaperEntryFromMarketProvider(
    {
      async readQuote() {
        return quote({
          observedAt: "2026-10-03T09:16:01.500+05:30",
          receivedAt: "2026-10-03T09:16:01.600+05:30"
        });
      }
    },
    waitingForMarket(),
    "2026-10-03T09:16:00.200+05:30",
    policy
  );
  assert(
    future.status === "market_data_future",
    "Future-dated quote outside policy skew must remain blocked."
  );

  const waitingLimit = await evaluatePaperEntryFromMarketProvider(
    {
      async readQuote() {
        return quote();
      }
    },
    waitingForMarket({
      orderType: "limit",
      limitPrice: 100
    }),
    "2026-10-03T09:16:00.200+05:30",
    policy
  );
  assert(
    waitingLimit.status === "waiting" &&
      waitingLimit.reason === "limit_not_reached",
    "Fresh but unfilled limit order must stay waiting."
  );

  const unsupportedStop =
    await evaluatePaperEntryFromMarketProvider(
      {
        async readQuote() {
          return quote();
        }
      },
      waitingForMarket({
        orderType: "stop_market",
        triggerPrice: 102
      }),
      "2026-10-03T09:16:00.200+05:30",
      policy
    );
  assert(
    unsupportedStop.status === "unsupported" &&
      unsupportedStop.reason ===
        "stop_order_requires_trigger_state",
    "Stop order must retain the fill-policy unsupported state."
  );

  let draftProviderCalls = 0;
  await assertTypeError(
    () =>
      evaluatePaperEntryFromMarketProvider(
        {
          async readQuote() {
            draftProviderCalls += 1;
            return quote();
          }
        },
        draftFor(),
        "2026-10-03T09:16:00.200+05:30",
        policy
      ),
    /requires paper follow status=awaiting_market_data/
  );
  assert(
    draftProviderCalls === 0,
    "Invalid paper request state must fail before provider I/O."
  );

  let badTimestampCalls = 0;
  await assertTypeError(
    () =>
      evaluatePaperEntryFromMarketProvider(
        {
          async readQuote() {
            badTimestampCalls += 1;
            return quote();
          }
        },
        waitingForMarket(),
        "not-a-timestamp",
        policy
      ),
    /evaluatedAt/
  );
  assert(
    badTimestampCalls === 0,
    "Invalid evaluation timestamp must fail before provider I/O."
  );

  let badPolicyCalls = 0;
  await assertTypeError(
    () =>
      evaluatePaperEntryFromMarketProvider(
        {
          async readQuote() {
            badPolicyCalls += 1;
            return quote();
          }
        },
        waitingForMarket(),
        "2026-10-03T09:16:00.200+05:30",
        {
          ...policy,
          freshnessPolicy: {
            ...policy.freshnessPolicy,
            maxAgeMs: 0
          }
        }
      ),
    /maxAgeMs/
  );
  assert(
    badPolicyCalls === 0,
    "Invalid freshness policy must fail before provider I/O."
  );

  await assertTypeError(
    () =>
      evaluatePaperEntryFromMarketProvider(
        {
          async readQuote() {
            return quote({
              instrument: {
                ...instrument,
                instrumentId: "NFO:DIFFERENT"
              }
            });
          }
        },
        waitingForMarket(),
        "2026-10-03T09:16:00.200+05:30",
        policy
      ),
    /different instrument than requested/
  );

  const providerFailure = new Error("provider transport unavailable");
  let thrownProviderFailure = null;
  try {
    await evaluatePaperEntryFromMarketProvider(
      {
        async readQuote() {
          throw providerFailure;
        }
      },
      waitingForMarket(),
      "2026-10-03T09:16:00.200+05:30",
      policy
    );
  } catch (error) {
    thrownProviderFailure = error;
  }
  assert(
    thrownProviderFailure === providerFailure,
    "Provider exceptions must propagate instead of being mislabeled as market-data unavailable."
  );

  const source = readFileSync(
    "src/modules/paper-trading/entry-market-evaluation.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval(",
    "while (",
    "for (;;"
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper entry market evaluator must not activate hidden execution/polling behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper entry market evaluation tests passed: pre-I/O validation, exactly-one provider read, unavailable/stale/future separation, fresh fill composition, wait/unsupported propagation, identity binding and provider-error transparency verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
