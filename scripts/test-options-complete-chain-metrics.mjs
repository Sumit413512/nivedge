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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-complete-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compile = spawnSync(
    tscBinary,
    [
      "src/modules/options/complete-chain-metrics.ts",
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
    `Complete-chain metrics test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { deriveCompleteOptionChainMetrics } = require(
    join(tempDir, "modules", "options", "complete-chain-metrics.js")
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
    expiry: "2026-10-22",
    underlyingPrice: 22025,
    indiaVix: 11.5,
    sourceReference: "licensed-feed:nfo:nifty:2026-10-22:obs-1",
    sourceLabel: "Approved feed",
    observedAt: "2026-10-16T05:00:00+00:00",
    receivedAt: "2026-10-16T05:00:00.100+00:00",
    strikes: [
      {
        strike: 22050,
        call: leg({ openInterest: 200 }),
        put: leg({ openInterest: 300, delta: -0.45 })
      },
      {
        strike: 22000,
        call: leg({ openInterest: 100 }),
        put: leg({ openInterest: 150, delta: -0.5 })
      }
    ]
  };

  const evidence = {
    completeness: "complete",
    coverageReference: "approved-feed-full-chain-contract-v1",
    underlying: "NIFTY",
    expiry: "2026-10-22",
    sourceReference: observation.sourceReference,
    observedAt: observation.observedAt,
    strikeCount: 2,
    lowestStrike: 22000,
    highestStrike: 22050
  };

  const metrics = deriveCompleteOptionChainMetrics(observation, evidence);
  assert(
    metrics.totalCallOpenInterest === 300 &&
      metrics.totalPutOpenInterest === 450,
    "Complete-chain metrics must expose safely aggregated call and put OI."
  );
  assert(
    metrics.putCallRatio === 1.5,
    "PCR must be derived only after explicit complete-chain evidence is bound."
  );
  assert(
    metrics.maxPain === 22050,
    "Max Pain must minimize total option-holder intrinsic payout across the complete strike set."
  );
  assert(
    metrics.coverageReference === evidence.coverageReference,
    "Derived metrics must preserve the reviewed completeness reference."
  );

  const tieObservation = {
    ...observation,
    sourceReference: "licensed-feed:nfo:nifty:2026-10-22:obs-tie",
    observedAt: "2026-10-16T05:01:00+00:00",
    receivedAt: "2026-10-16T05:01:00.050+00:00",
    strikes: [
      {
        strike: 100,
        call: leg({ openInterest: 1 }),
        put: leg({ openInterest: 0, delta: -0.5 })
      },
      {
        strike: 200,
        call: leg({ openInterest: 0 }),
        put: leg({ openInterest: 1, delta: -0.5 })
      }
    ]
  };
  const tieEvidence = {
    ...evidence,
    sourceReference: tieObservation.sourceReference,
    observedAt: tieObservation.observedAt,
    lowestStrike: 100,
    highestStrike: 200
  };
  const tieMetrics = deriveCompleteOptionChainMetrics(
    tieObservation,
    tieEvidence
  );
  assert(
    tieMetrics.maxPain === 100,
    "Max Pain ties must resolve deterministically to the lower strike."
  );

  const missingOiObservation = {
    ...observation,
    strikes: [
      {
        ...observation.strikes[0],
        call: leg({ openInterest: null })
      },
      observation.strikes[1]
    ]
  };
  const missingOiMetrics = deriveCompleteOptionChainMetrics(
    missingOiObservation,
    evidence
  );
  assert(
    missingOiMetrics.totalCallOpenInterest === null &&
      missingOiMetrics.totalPutOpenInterest === null &&
      missingOiMetrics.putCallRatio === null &&
      missingOiMetrics.maxPain === null,
    "Chain-wide metrics must fail closed when any required OI value is missing."
  );

  const unsafeOiObservation = {
    ...observation,
    strikes: [
      {
        strike: 22000,
        call: leg({ openInterest: Number.MAX_SAFE_INTEGER }),
        put: leg({ openInterest: 0, delta: -0.5 })
      },
      {
        strike: 22050,
        call: leg({ openInterest: 1 }),
        put: leg({ openInterest: 0, delta: -0.5 })
      }
    ]
  };
  const unsafeMetrics = deriveCompleteOptionChainMetrics(
    unsafeOiObservation,
    evidence
  );
  assert(
    unsafeMetrics.totalCallOpenInterest === null &&
      unsafeMetrics.putCallRatio === null &&
      unsafeMetrics.maxPain === null,
    "Unsafe aggregate OI must fail closed instead of losing numeric precision."
  );

  const zeroOiObservation = {
    ...observation,
    strikes: observation.strikes.map((row) => ({
      ...row,
      call: leg({ openInterest: 0 }),
      put: leg({ openInterest: 0, delta: -0.5 })
    }))
  };
  const zeroMetrics = deriveCompleteOptionChainMetrics(
    zeroOiObservation,
    evidence
  );
  assert(
    zeroMetrics.totalCallOpenInterest === 0 &&
      zeroMetrics.totalPutOpenInterest === 0 &&
      zeroMetrics.putCallRatio === null &&
      zeroMetrics.maxPain === null,
    "Zero-OI complete chains must not fabricate PCR or Max Pain."
  );

  for (const [mutate, expected] of [
    [
      (base) => ({ ...base, completeness: "partial" }),
      /must explicitly be complete/
    ],
    [
      (base) => ({ ...base, coverageReference: "   " }),
      /coverageReference/
    ],
    [
      (base) => ({ ...base, underlying: "BANKNIFTY" }),
      /different underlying/
    ],
    [
      (base) => ({ ...base, expiry: "2026-10-29" }),
      /different expiry/
    ],
    [
      (base) => ({ ...base, sourceReference: "other-observation" }),
      /different source observation/
    ],
    [
      (base) => ({ ...base, observedAt: "2026-10-16T05:00:01+00:00" }),
      /different observation timestamp/
    ],
    [
      (base) => ({ ...base, strikeCount: 3 }),
      /strike count does not match/
    ],
    [
      (base) => ({ ...base, lowestStrike: 21950 }),
      /strike bounds do not match/
    ]
  ]) {
    await assertTypeError(
      () => Promise.resolve(
        deriveCompleteOptionChainMetrics(observation, mutate(evidence))
      ),
      expected
    );
  }

  const source = readFileSync(
    "src/modules/options/complete-chain-metrics.ts",
    "utf8"
  );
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
      `Complete-chain metrics must remain pure and side-effect free: ${forbidden}`
    );
  }

  console.log(
    "Complete Option Chain metrics tests passed: evidence binding, safe OI aggregation, PCR, deterministic Max Pain and fail-closed behavior verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
