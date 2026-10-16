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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-data-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/options-market-data.ts",
      "src/modules/options/complete-chain-metrics.ts",
      "src/modules/options/provider.ts",
      "src/modules/options/option-chain-read-model.ts",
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
    `Options market-data test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    validateOptionChainObservation,
    evaluateOptionChainFreshness
  } = require(join(tempDir, "domain", "options-market-data.js"));
  const { readFreshOptionChain } = require(
    join(tempDir, "modules", "options", "provider.js")
  );
  const {
    createOptionsWorkspaceFromFreshChain,
    readOptionsWorkspace
  } = require(
    join(tempDir, "modules", "options", "option-chain-read-model.js")
  );

  const leg = (overrides = {}) => ({
    ltp: 100,
    bid: 99.5,
    ask: 100.5,
    volume: 1000,
    openInterest: 100,
    changeInOpenInterest: 5,
    impliedVolatility: 12,
    delta: 0.5,
    gamma: 0.01,
    theta: -3,
    vega: 2,
    ...overrides
  });

  const observation = {
    underlying: "NIFTY",
    exchange: "NSE",
    segment: "NFO",
    expiry: "2026-10-08",
    underlyingPrice: 22025,
    indiaVix: 11.5,
    sourceReference: "licensed-feed:nfo:nifty:2026-10-08",
    sourceLabel: "Approved feed",
    observedAt: "2026-10-06T09:59:59+00:00",
    receivedAt: "2026-10-06T09:59:59.100+00:00",
    strikes: [
      {
        strike: 22050,
        call: leg({ openInterest: 200, impliedVolatility: 16 }),
        put: leg({
          openInterest: 300,
          impliedVolatility: 18,
          delta: -0.45,
          changeInOpenInterest: -10
        })
      },
      {
        strike: 22000,
        call: leg({ openInterest: 100, impliedVolatility: 12 }),
        put: leg({
          openInterest: 150,
          impliedVolatility: 14,
          delta: -0.5
        })
      }
    ]
  };

  const normalized = validateOptionChainObservation(observation);
  assert(
    normalized.strikes.map((row) => row.strike).join(",") ===
      "22000,22050",
    "Option Chain normalization must sort strikes ascending."
  );
  assert(
    normalized.strikes[1].put.changeInOpenInterest === -10,
    "Change in OI must support signed safe integers."
  );

  const policy = {
    policyReference: "options-chain-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 500
  };
  const evaluatedAt = "2026-10-06T10:00:00+00:00";
  const freshEvaluation = evaluateOptionChainFreshness(
    observation,
    evaluatedAt,
    policy
  );
  assert(
    freshEvaluation.status === "fresh" &&
      freshEvaluation.ageMs === 1000,
    "Fresh Option Chain must use the shared age/future-skew policy semantics."
  );

  let readCount = 0;
  const provider = {
    async readOptionChain(request) {
      readCount += 1;
      assert(
        request.underlying === "NIFTY" &&
          request.expiry === "2026-10-08",
        "Provider must receive the normalized underlying and expiry request."
      );
      return observation;
    }
  };

  const read = await readFreshOptionChain(
    provider,
    { underlying: "NIFTY", expiry: "2026-10-08" },
    evaluatedAt,
    policy
  );
  assert(readCount === 1, "Fresh Option Chain reader must call the provider exactly once.");
  assert(read.status === "fresh", "Valid current Option Chain must return fresh.");

  const model = createOptionsWorkspaceFromFreshChain(read.permit);
  assert(
    model.marketDataConnected === true &&
      model.brokerConnected === false &&
      model.snapshot.underlying === "NIFTY" &&
      model.snapshot.expiry === "2026-10-08" &&
      model.snapshot.daysToExpiry === 2,
    "Fresh chain must map into the connected India-first workspace projection."
  );
  assert(
    model.snapshot.strikes[0].strike === 22000 &&
      model.snapshot.strikes[0].isAtm === true &&
      model.snapshot.strikes[1].isAtm === false,
    "ATM selection must be deterministic and choose the lower strike on an exact tie."
  );
  assert(
    model.snapshot.putCallRatio === null &&
      model.snapshot.maxPain === null,
    "A generic fresh chain must not expose chain-wide PCR or Max Pain without explicit completeness evidence."
  );
  assert(
    model.snapshot.atmImpliedVolatility === 13,
    "ATM IV must be the mean of available ATM call and put IV."
  );

  const incompleteOiModel = createOptionsWorkspaceFromFreshChain({
    ...read.permit,
    observation: validateOptionChainObservation({
      ...observation,
      strikes: [
        {
          ...observation.strikes[0],
          call: leg({ openInterest: null })
        }
      ]
    })
  });
  assert(
    incompleteOiModel.snapshot.putCallRatio === null &&
      incompleteOiModel.snapshot.maxPain === null,
    "Generic workspace projection must keep chain-wide metrics unavailable regardless of partial-row OI shape."
  );

  const incompleteIvModel = createOptionsWorkspaceFromFreshChain({
    ...read.permit,
    observation: validateOptionChainObservation({
      ...observation,
      underlyingPrice: 22050,
      strikes: [
        {
          strike: 22050,
          call: leg({ impliedVolatility: null }),
          put: leg({ impliedVolatility: 18, delta: -0.45 })
        }
      ]
    })
  });
  assert(
    incompleteIvModel.snapshot.atmImpliedVolatility === null,
    "ATM IV must fail closed unless both ATM call and put IV are present."
  );

  const stale = await readFreshOptionChain(
    { async readOptionChain() { return observation; } },
    { underlying: "NIFTY", expiry: "2026-10-08" },
    "2026-10-06T10:00:10+00:00",
    policy
  );
  assert(
    stale.status === "stale" && stale.ageMs === 11000,
    "Old Option Chain data must return stale rather than connected/fresh."
  );

  const futureObservation = {
    ...observation,
    observedAt: "2026-10-06T10:00:01+00:00",
    receivedAt: "2026-10-06T10:00:01+00:00"
  };
  const future = await readFreshOptionChain(
    { async readOptionChain() { return futureObservation; } },
    { underlying: "NIFTY", expiry: "2026-10-08" },
    evaluatedAt,
    policy
  );
  assert(
    future.status === "future",
    "Future-dated Option Chain data outside skew tolerance must fail closed."
  );

  const unavailable = await readFreshOptionChain(
    { async readOptionChain() { return null; } },
    { underlying: "NIFTY", expiry: null },
    evaluatedAt,
    policy
  );
  assert(
    unavailable.status === "unavailable",
    "Missing provider data must remain explicitly unavailable."
  );

  await assertTypeError(
    () => readFreshOptionChain(
      {
        async readOptionChain() {
          return { ...observation, underlying: "BANKNIFTY" };
        }
      },
      { underlying: "NIFTY", expiry: "2026-10-08" },
      evaluatedAt,
      policy
    ),
    /different underlying/
  );

  await assertTypeError(
    () => readFreshOptionChain(
      { async readOptionChain() { return observation; } },
      { underlying: "NIFTY", expiry: "2026-10-15" },
      evaluatedAt,
      policy
    ),
    /different expiry/
  );

  for (const [mutate, expected] of [
    [
      (base) => ({
        ...base,
        strikes: [base.strikes[0], { ...base.strikes[0] }]
      }),
      /Duplicate option strike/
    ],
    [
      (base) => ({
        ...base,
        strikes: [{
          ...base.strikes[0],
          call: leg({ bid: 101, ask: 100 })
        }]
      }),
      /bid cannot be greater/
    ],
    [
      (base) => ({
        ...base,
        strikes: [{
          ...base.strikes[0],
          call: leg({ delta: 1.2 })
        }]
      }),
      /delta must be between -1 and 1/
    ],
    [
      (base) => ({
        ...base,
        strikes: [{
          ...base.strikes[0],
          call: leg({ openInterest: -1 })
        }]
      }),
      /openInterest must be a non-negative safe integer/
    ],
    [
      (base) => ({ ...base, expiry: "2026-02-30" }),
      /expiry must be a valid YYYY-MM-DD date/
    ],
    [
      (base) => ({
        ...base,
        receivedAt: "2026-10-06T09:59:58+00:00"
      }),
      /receivedAt cannot be earlier/
    ]
  ]) {
    await assertTypeError(
      () => Promise.resolve(validateOptionChainObservation(mutate(observation))),
      expected
    );
  }

  await assertTypeError(
    () => Promise.resolve(createOptionsWorkspaceFromFreshChain({
      ...read.permit,
      evaluatedAt: "2026-10-09T04:00:00+00:00"
    })),
    /expiry cannot be earlier/
  );

  const productionModel = await readOptionsWorkspace();
  assert(
    productionModel.marketDataConnected === false &&
      productionModel.snapshot.underlyingPrice === null &&
      productionModel.snapshot.strikes.length === 0,
    "Production Options route must remain disconnected until an approved adapter is explicitly mounted."
  );

  for (const path of [
    "src/domain/options-market-data.ts",
    "src/modules/options/complete-chain-metrics.ts",
    "src/modules/options/provider.ts",
    "src/modules/options/option-chain-read-model.ts"
  ]) {
    const source = readFileSync(path, "utf8");
    for (const forbidden of [
      "fetch(",
      "createClient(",
      "supabase.",
      "submitOrder(",
      "setTimeout(",
      "setInterval(",
      "Math.random("
    ]) {
      assert(
        !source.includes(forbidden),
        `Options data foundation must not activate external behavior: ${path} -> ${forbidden}`
      );
    }
  }

  console.log(
    "Options market-data tests passed: canonical validation, exact provider binding, freshness, deterministic ATM/IV projection, completeness-gated chain metrics and disconnected production safety verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
