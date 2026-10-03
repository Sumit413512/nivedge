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
  join(tmpdir(), "nivedge-paper-exit-market-eval-")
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
      "src/modules/paper-trading/exit-market-evaluation.ts",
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
    `Paper exit market evaluation compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan,
    openPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    evaluatePaperExitFromMarketProvider
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "exit-market-evaluation.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const policy = {
    methodologyVersion: "paper-exit-top-of-book-v1",
    freshnessPolicy: {
      policyReference: "paper-exit-freshness-v1",
      maxAgeMs: 5000,
      maxFutureSkewMs: 1000
    }
  };

  function openedLong() {
    const draft = createPaperFollowRequest({
      id: "exit-market-request-001",
      userId: "user-001",
      opportunityVersionId: "opportunity-exit-market-001",
      orderDraft: {
        instrument,
        side: "buy",
        quantity: 50,
        orderType: "market",
        productType: "intraday",
        validity: "day"
      },
      createdAt: "2026-10-03T09:15:00+05:30",
      expiresAt: "2026-10-03T15:30:00+05:30"
    });
    const request = preparePaperFollowForMarketData(
      draft,
      "2026-10-03T09:15:30+05:30"
    );
    return openPaperPosition({
      id: "position-exit-market-001",
      request,
      plan: createPaperTradePlan({
        opportunityVersionId: request.opportunityVersionId,
        direction: "long",
        quantity: 50,
        intendedEntry: 100,
        stopLoss: 95,
        target: 110
      }),
      entryEvidence: createPaperFillEvidence({
        paperFollowRequestId: request.id,
        executionMode: "paper",
        methodologyVersion: "entry-v1",
        marketDataSourceReference: "fixture:entry",
        referenceTimestamp: "2026-10-03T09:16:00+05:30",
        simulatedFillTimestamp: "2026-10-03T09:16:00.200+05:30",
        simulatedFillPrice: 100,
        quantity: 50,
        assumptions: ["Fixture entry."]
      })
    });
  }

  function quote(overrides = {}) {
    return {
      instrument,
      sourceReference: "provider-a:nfo:exit:001",
      observedAt: "2026-10-03T09:20:00+05:30",
      receivedAt: "2026-10-03T09:20:00.100+05:30",
      lastPrice: 102,
      bid: 101.9,
      ask: 102.1,
      ...overrides
    };
  }

  const opened = openedLong();

  let freshCalls = 0;
  const filled = await evaluatePaperExitFromMarketProvider(
    {
      async readQuote(requestedInstrument) {
        freshCalls += 1;
        assert(
          requestedInstrument.instrumentId === instrument.instrumentId,
          "Exit evaluator requested the wrong instrument."
        );
        return quote();
      }
    },
    opened.position,
    "manual",
    "2026-10-03T09:20:00.200+05:30",
    policy
  );
  assert(
    filled.status === "filled" &&
      filled.evidence.simulatedFillPrice === 101.9 &&
      filled.priceSource === "bid",
    "Fresh quote must flow into the paper exit fill policy."
  );
  assert(
    freshCalls === 1,
    "Fresh exit evaluation must perform exactly one provider read."
  );

  const stopWaiting = await evaluatePaperExitFromMarketProvider(
    { async readQuote() { return quote({ lastPrice: 96 }); } },
    opened.position,
    "stop_loss",
    "2026-10-03T09:20:00.200+05:30",
    policy
  );
  assert(
    stopWaiting.status === "waiting" &&
      stopWaiting.reason === "stop_loss_not_reached",
    "Fresh quote that has not hit stop loss must stay waiting."
  );

  let unavailableCalls = 0;
  const unavailable = await evaluatePaperExitFromMarketProvider(
    {
      async readQuote() {
        unavailableCalls += 1;
        return null;
      }
    },
    opened.position,
    "manual",
    "2026-10-03T09:20:00.200+05:30",
    policy
  );
  assert(
    unavailable.status === "market_data_unavailable" &&
      unavailable.policyReference === "paper-exit-freshness-v1" &&
      unavailableCalls === 1,
    "Null provider quote must remain an explicit one-read unavailable state."
  );

  const stale = await evaluatePaperExitFromMarketProvider(
    {
      async readQuote() {
        return quote({
          observedAt: "2026-10-03T09:19:50+05:30",
          receivedAt: "2026-10-03T09:19:50.100+05:30"
        });
      }
    },
    opened.position,
    "manual",
    "2026-10-03T09:20:00.200+05:30",
    policy
  );
  assert(
    stale.status === "market_data_stale" &&
      stale.ageMs > policy.freshnessPolicy.maxAgeMs,
    "Stale provider quote must remain a distinct blocked state."
  );

  const future = await evaluatePaperExitFromMarketProvider(
    {
      async readQuote() {
        return quote({
          observedAt: "2026-10-03T09:20:02+05:30",
          receivedAt: "2026-10-03T09:20:02.050+05:30"
        });
      }
    },
    opened.position,
    "manual",
    "2026-10-03T09:20:00.200+05:30",
    policy
  );
  assert(
    future.status === "market_data_future",
    "Future-dated provider quote must remain a distinct blocked state."
  );

  let invalidReasonCalls = 0;
  await assertTypeError(
    () =>
      evaluatePaperExitFromMarketProvider(
        {
          async readQuote() {
            invalidReasonCalls += 1;
            return quote();
          }
        },
        opened.position,
        "invalid_reason",
        "2026-10-03T09:20:00.200+05:30",
        policy
      ),
    /exitReason is not supported/
  );
  assert(
    invalidReasonCalls === 0,
    "Invalid exit reason must fail before provider I/O."
  );

  let invalidTimeCalls = 0;
  await assertTypeError(
    () =>
      evaluatePaperExitFromMarketProvider(
        {
          async readQuote() {
            invalidTimeCalls += 1;
            return quote();
          }
        },
        opened.position,
        "manual",
        "not-a-timestamp",
        policy
      ),
    /evaluatedAt/
  );
  assert(
    invalidTimeCalls === 0,
    "Invalid evaluation timestamp must fail before provider I/O."
  );

  let invalidPolicyCalls = 0;
  await assertTypeError(
    () =>
      evaluatePaperExitFromMarketProvider(
        {
          async readQuote() {
            invalidPolicyCalls += 1;
            return quote();
          }
        },
        opened.position,
        "manual",
        "2026-10-03T09:20:00.200+05:30",
        {
          ...policy,
          freshnessPolicy: {
            ...policy.freshnessPolicy,
            maxAgeMs: -1
          }
        }
      ),
    /maxAgeMs/
  );
  assert(
    invalidPolicyCalls === 0,
    "Invalid exit policy must fail before provider I/O."
  );

  const closed = closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence: filled.evidence,
    exitReason: "manual"
  });
  let closedCalls = 0;
  await assertTypeError(
    () =>
      evaluatePaperExitFromMarketProvider(
        {
          async readQuote() {
            closedCalls += 1;
            return quote();
          }
        },
        closed.position,
        "manual",
        "2026-10-03T09:21:00+05:30",
        policy
      ),
    /requires an open paper position/
  );
  assert(
    closedCalls === 0,
    "Closed paper position must fail before provider I/O."
  );

  await assertTypeError(
    () =>
      evaluatePaperExitFromMarketProvider(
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
        opened.position,
        "manual",
        "2026-10-03T09:20:00.200+05:30",
        policy
      ),
    /different instrument than requested/
  );

  const providerError = new Error("provider transport unavailable");
  let observedProviderError = null;
  try {
    await evaluatePaperExitFromMarketProvider(
      {
        async readQuote() {
          throw providerError;
        }
      },
      opened.position,
      "manual",
      "2026-10-03T09:20:00.200+05:30",
      policy
    );
  } catch (error) {
    observedProviderError = error;
  }
  assert(
    observedProviderError === providerError,
    "Provider exception must propagate unchanged rather than become unavailable."
  );

  const source = readFileSync(
    "src/modules/paper-trading/exit-market-evaluation.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "compareAndSet(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper exit market evaluator must not activate hidden execution/persistence behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper exit market evaluation tests passed: pre-I/O validation, exactly-one provider read, unavailable/stale/future separation, fresh exit composition, trigger waiting, identity binding and provider-error transparency verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
