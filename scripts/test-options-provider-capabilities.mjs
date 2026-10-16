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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-provider-capabilities-"));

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
    `Provider capabilities test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    optionChainProviderCapabilityContractVersion,
    completeOptionChainEvidenceContractVersion,
    validateReviewedOptionChainProviderCapabilities,
    requireReviewedCompleteCoverageCapability
  } = require(
    join(tempDir, "modules", "options", "provider-capabilities.js")
  );

  const completeCapabilities = {
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference: "approved-feed-adapter-v1",
    reviewReference: "market-data-review/options-chain/2026-10-16",
    coverage: {
      mode: "complete_evidence",
      evidenceContractVersion: completeOptionChainEvidenceContractVersion,
      coverageReference: "approved-feed-full-chain-contract-v1",
      underlyings: ["NIFTY", "BANKNIFTY"]
    }
  };
  const evidence = {
    completeness: "complete",
    coverageReference: "approved-feed-full-chain-contract-v1",
    underlying: "NIFTY",
    expiry: "2026-10-22",
    sourceReference: "approved-feed:nifty:2026-10-22:obs-1",
    observedAt: "2026-10-16T06:30:00+00:00",
    strikeCount: 2,
    lowestStrike: 22000,
    highestStrike: 22050
  };

  const normalized = validateReviewedOptionChainProviderCapabilities(
    completeCapabilities
  );
  assert(
    normalized.contractVersion ===
      "nivedge-option-chain-provider-capabilities/v1" &&
      normalized.coverage.mode === "complete_evidence" &&
      normalized.coverage.evidenceContractVersion ===
        "nivedge-complete-option-chain-evidence/v1" &&
      normalized.coverage.underlyings.join(",") ===
        "NIFTY,BANKNIFTY",
    "Known capability/evidence contract versions and reviewed coverage scope must normalize unchanged."
  );

  const accepted = requireReviewedCompleteCoverageCapability(
    completeCapabilities,
    "NIFTY",
    evidence
  );
  assert(
    accepted.providerReference === "approved-feed-adapter-v1",
    "Reviewed complete-coverage capability must authorize matching evidence for an allowed underlying."
  );

  const partial = validateReviewedOptionChainProviderCapabilities({
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference: "partial-feed-adapter-v1",
    reviewReference: "market-data-review/options-chain/partial-v1",
    coverage: { mode: "partial_or_unknown" }
  });
  assert(
    partial.coverage.mode === "partial_or_unknown",
    "Explicit partial/unknown capability must remain first-class and must not gain complete-coverage fields."
  );

  await assertTypeError(
    () => Promise.resolve(
      requireReviewedCompleteCoverageCapability(
        null,
        "NIFTY",
        evidence
      )
    ),
    /requires reviewed provider coverage capability metadata/
  );

  await assertTypeError(
    () => Promise.resolve(
      requireReviewedCompleteCoverageCapability(
        partial,
        "NIFTY",
        evidence
      )
    ),
    /does not allow complete Option Chain evidence/
  );

  await assertTypeError(
    () => Promise.resolve(
      requireReviewedCompleteCoverageCapability(
        completeCapabilities,
        "FINNIFTY",
        { ...evidence, underlying: "FINNIFTY" }
      )
    ),
    /does not include this underlying/
  );

  await assertTypeError(
    () => Promise.resolve(
      requireReviewedCompleteCoverageCapability(
        completeCapabilities,
        "NIFTY",
        { ...evidence, coverageReference: "unreviewed-contract-v2" }
      )
    ),
    /coverage reference does not match/
  );

  for (const [mutate, expected] of [
    [
      (base) => ({ ...base, contractVersion: "nivedge-option-chain-provider-capabilities/v2" }),
      /capability contract version is not supported/
    ],
    [
      (base) => ({ ...base, providerReference: "   " }),
      /providerReference/
    ],
    [
      (base) => ({ ...base, reviewReference: "" }),
      /reviewReference/
    ],
    [
      (base) => ({
        ...base,
        coverage: {
          ...base.coverage,
          evidenceContractVersion: "nivedge-complete-option-chain-evidence/v2"
        }
      }),
      /evidence contract version is not supported/
    ],
    [
      (base) => ({
        ...base,
        coverage: {
          ...base.coverage,
          coverageReference: " "
        }
      }),
      /coverage.coverageReference/
    ],
    [
      (base) => ({
        ...base,
        coverage: {
          ...base.coverage,
          underlyings: []
        }
      }),
      /at least one supported underlying/
    ],
    [
      (base) => ({
        ...base,
        coverage: {
          ...base.coverage,
          underlyings: ["NIFTY", "NIFTY"]
        }
      }),
      /Duplicate coverage underlying NIFTY/
    ],
    [
      (base) => ({
        ...base,
        coverage: {
          ...base.coverage,
          underlyings: ["NIFTY", "SENSEX"]
        }
      }),
      /is not supported by the Indian Options contract/
    ],
    [
      (base) => ({
        ...base,
        coverage: { mode: "magic_complete" }
      }),
      /coverage capability mode is not supported/
    ]
  ]) {
    await assertTypeError(
      () => Promise.resolve(
        validateReviewedOptionChainProviderCapabilities(
          mutate(completeCapabilities)
        )
      ),
      expected
    );
  }

  console.log(
    "Option Chain provider capability tests passed: version pinning, review provenance, explicit partial mode, underlying scope, coverage-reference binding and fail-closed unknown contracts verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
