import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-complete-workspace-"));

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
    `Complete workspace test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { requireFreshOptionChain } = require(
    join(tempDir, "domain", "options-market-data.js")
  );
  const {
    createOptionsWorkspaceFromFreshChain,
    createOptionsWorkspaceFromCompleteFreshChain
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
    expiry: "2026-10-22",
    underlyingPrice: 22025,
    indiaVix: 11.5,
    sourceReference: "licensed-feed:nfo:nifty:2026-10-22:obs-workspace",
    sourceLabel: "Approved feed",
    observedAt: "2026-10-16T05:00:00+00:00",
    receivedAt: "2026-10-16T05:00:00.100+00:00",
    strikes: [
      {
        strike: 22050,
        call: leg({ openInterest: 200, impliedVolatility: 16 }),
        put: leg({ openInterest: 300, impliedVolatility: 18, delta: -0.45 })
      },
      {
        strike: 22000,
        call: leg({ openInterest: 100, impliedVolatility: 12 }),
        put: leg({ openInterest: 150, impliedVolatility: 14, delta: -0.5 })
      }
    ]
  };
  const policy = {
    policyReference: "options-chain-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 500
  };
  const permit = requireFreshOptionChain(
    observation,
    "2026-10-16T05:00:01+00:00",
    policy
  );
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

  const generic = createOptionsWorkspaceFromFreshChain(permit);
  assert(
    generic.snapshot.putCallRatio === null &&
      generic.snapshot.maxPain === null,
    "A generic fresh chain must keep chain-wide metrics unavailable even when every returned row has OI."
  );
  assert(
    generic.snapshot.atmImpliedVolatility === 13,
    "Local ATM IV derivation must remain available without chain-completeness evidence."
  );

  const complete = createOptionsWorkspaceFromCompleteFreshChain(
    permit,
    evidence
  );
  assert(
    complete.snapshot.putCallRatio === 1.5 &&
      complete.snapshot.maxPain === 22050,
    "A completeness-bound fresh chain must project PCR and Max Pain from the exact proven observation."
  );
  assert(
    complete.snapshot.atmImpliedVolatility === 13 &&
      complete.snapshot.strikes[0].isAtm === true,
    "Complete projection must preserve the base fresh-chain ATM/local-row semantics."
  );

  await assertTypeError(
    () => Promise.resolve(
      createOptionsWorkspaceFromCompleteFreshChain(
        permit,
        { ...evidence, sourceReference: "different-observation" }
      )
    ),
    /different source observation/
  );

  const missingOiPermit = requireFreshOptionChain(
    {
      ...observation,
      sourceReference: "licensed-feed:nfo:nifty:2026-10-22:obs-missing-oi",
      strikes: [
        {
          ...observation.strikes[0],
          call: leg({ openInterest: null })
        },
        observation.strikes[1]
      ]
    },
    "2026-10-16T05:00:01+00:00",
    policy
  );
  const missingOiEvidence = {
    ...evidence,
    sourceReference: missingOiPermit.observation.sourceReference
  };
  const missingOiComplete = createOptionsWorkspaceFromCompleteFreshChain(
    missingOiPermit,
    missingOiEvidence
  );
  assert(
    missingOiComplete.snapshot.putCallRatio === null &&
      missingOiComplete.snapshot.maxPain === null,
    "Even explicit completeness must not fabricate chain-wide metrics when required OI is missing."
  );

  console.log(
    "Complete Options workspace tests passed: generic fresh chains hide PCR/Max Pain, exact completeness evidence unlocks proven chain-wide metrics, and missing OI still fails closed."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
