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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-provider-coverage-"));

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
      "src/modules/options/provider-capabilities.ts",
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
    `Provider coverage test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { readFreshOptionChainSnapshot } = require(
    join(tempDir, "modules", "options", "provider.js")
  );
  const {
    optionChainProviderCapabilityContractVersion,
    completeOptionChainEvidenceContractVersion
  } = require(
    join(tempDir, "modules", "options", "provider-capabilities.js")
  );
  const { createOptionsWorkspaceFromFreshSnapshot } = require(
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
    sourceReference: "licensed-feed:nfo:nifty:2026-10-22:atomic-1",
    sourceLabel: "Approved feed",
    observedAt: "2026-10-16T06:29:59+00:00",
    receivedAt: "2026-10-16T06:29:59.100+00:00",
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

  const completenessEvidence = {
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
  const reviewedCompleteCapabilities = {
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference: "approved-feed-adapter-v1",
    reviewReference: "market-data-review/options-chain/2026-10-16",
    coverage: {
      mode: "complete_evidence",
      evidenceContractVersion: completeOptionChainEvidenceContractVersion,
      coverageReference: completenessEvidence.coverageReference,
      underlyings: ["NIFTY"]
    }
  };
  const policy = {
    policyReference: "options-chain-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 500
  };
  const evaluatedAt = "2026-10-16T06:30:00+00:00";

  let partialReadCount = 0;
  const partial = await readFreshOptionChainSnapshot(
    {
      async readOptionChainSnapshot(request) {
        partialReadCount += 1;
        assert(
          request.underlying === "NIFTY" &&
            request.expiry === "2026-10-22",
          "Atomic snapshot provider must receive the normalized exact request."
        );
        return {
          observation,
          completenessEvidence: null
        };
      }
    },
    { underlying: "NIFTY", expiry: "2026-10-22" },
    evaluatedAt,
    policy
  );
  assert(
    partialReadCount === 1,
    "Atomic partial snapshot read must call the provider exactly once."
  );
  assert(
    partial.status === "fresh" &&
      partial.completenessEvidence === null &&
      partial.providerCapabilities === null,
    "Fresh partial/unknown coverage must remain fresh without manufacturing completeness capability or evidence."
  );
  const partialWorkspace = createOptionsWorkspaceFromFreshSnapshot(partial);
  assert(
    partialWorkspace.snapshot.putCallRatio === null &&
      partialWorkspace.snapshot.maxPain === null &&
      partialWorkspace.snapshot.atmImpliedVolatility === 13,
    "Partial atomic snapshots must keep chain-wide metrics unavailable while preserving safe local ATM IV."
  );

  let completeReadCount = 0;
  const complete = await readFreshOptionChainSnapshot(
    {
      async readOptionChainSnapshot() {
        completeReadCount += 1;
        return {
          observation,
          completenessEvidence
        };
      }
    },
    { underlying: "NIFTY", expiry: "2026-10-22" },
    evaluatedAt,
    policy,
    reviewedCompleteCapabilities
  );
  assert(
    completeReadCount === 1 &&
      complete.status === "fresh" &&
      complete.completenessEvidence?.coverageReference ===
        "approved-feed-full-chain-contract-v1" &&
      complete.providerCapabilities?.providerReference ===
        "approved-feed-adapter-v1",
    "Complete atomic snapshot must preserve validated evidence only with separately reviewed capability metadata."
  );
  const completeWorkspace = createOptionsWorkspaceFromFreshSnapshot(complete);
  assert(
    completeWorkspace.snapshot.putCallRatio === 1.5 &&
      completeWorkspace.snapshot.maxPain === 22050,
    "Complete atomic snapshots must unlock only the completeness-gated PCR and Max Pain projection."
  );

  const nearestExpiry = await readFreshOptionChainSnapshot(
    {
      async readOptionChainSnapshot(request) {
        assert(
          request.expiry === null,
          "Nearest-expiry requests must preserve null through the provider-neutral boundary."
        );
        return {
          observation,
          completenessEvidence: null
        };
      }
    },
    { underlying: "NIFTY", expiry: null },
    evaluatedAt,
    policy
  );
  assert(
    nearestExpiry.status === "fresh" &&
      nearestExpiry.permit.observation.expiry === "2026-10-22",
    "Nearest-expiry provider snapshots may return the concrete supported expiry."
  );

  const stale = await readFreshOptionChainSnapshot(
    {
      async readOptionChainSnapshot() {
        return {
          observation,
          completenessEvidence
        };
      }
    },
    { underlying: "NIFTY", expiry: "2026-10-22" },
    "2026-10-16T06:30:10+00:00",
    policy,
    reviewedCompleteCapabilities
  );
  assert(
    stale.status === "stale" &&
      stale.ageMs === 11000 &&
      !("completenessEvidence" in stale),
    "Stale snapshots must never carry completeness evidence into a fresh workspace projection."
  );

  const unavailable = await readFreshOptionChainSnapshot(
    {
      async readOptionChainSnapshot() {
        return null;
      }
    },
    { underlying: "NIFTY", expiry: "2026-10-22" },
    evaluatedAt,
    policy
  );
  assert(
    unavailable.status === "unavailable",
    "Missing atomic provider snapshot must remain explicitly unavailable."
  );

  await assertTypeError(
    () => readFreshOptionChainSnapshot(
      {
        async readOptionChainSnapshot() {
          return {
            observation,
            completenessEvidence
          };
        }
      },
      { underlying: "NIFTY", expiry: "2026-10-22" },
      evaluatedAt,
      policy
    ),
    /requires reviewed provider coverage capability metadata/
  );

  await assertTypeError(
    () => readFreshOptionChainSnapshot(
      {
        async readOptionChainSnapshot() {
          return {
            observation,
            completenessEvidence: {
              ...completenessEvidence,
              sourceReference: "different-observation"
            }
          };
        }
      },
      { underlying: "NIFTY", expiry: "2026-10-22" },
      evaluatedAt,
      policy,
      reviewedCompleteCapabilities
    ),
    /different source observation/
  );

  await assertTypeError(
    () => readFreshOptionChainSnapshot(
      {
        async readOptionChainSnapshot() {
          return {
            observation: { ...observation, underlying: "BANKNIFTY" },
            completenessEvidence: null
          };
        }
      },
      { underlying: "NIFTY", expiry: "2026-10-22" },
      evaluatedAt,
      policy
    ),
    /different underlying/
  );

  await assertTypeError(
    () => readFreshOptionChainSnapshot(
      {
        async readOptionChainSnapshot() {
          return {
            observation,
            completenessEvidence: null
          };
        }
      },
      { underlying: "NIFTY", expiry: "2026-10-29" },
      evaluatedAt,
      policy
    ),
    /different expiry/
  );

  for (const path of [
    "src/modules/options/complete-chain-metrics.ts",
    "src/modules/options/provider-capabilities.ts",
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
        `Provider coverage foundation must remain transport/persistence/execution free: ${path} -> ${forbidden}`
      );
    }
  }

  console.log(
    "Option Chain provider coverage tests passed: atomic single-read snapshots, reviewed capability gating, partial/complete separation, exact evidence binding, stale evidence suppression and safe workspace selection verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
