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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-provider-registration-"));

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
      "src/modules/options/provider-registration.ts",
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
    `Provider registration test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    optionChainProviderCapabilityContractVersion,
    completeOptionChainEvidenceContractVersion
  } = require(
    join(tempDir, "modules", "options", "provider-capabilities.js")
  );
  const {
    optionChainProviderRegistrationContractVersion,
    validateReviewedOptionChainProviderRegistration,
    bindActiveOptionChainSnapshotProvider,
    readFreshRegisteredOptionChainSnapshot
  } = require(
    join(tempDir, "modules", "options", "provider-registration.js")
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
    sourceReference: "fixture-feed:nfo:nifty:2026-10-22:registered-1",
    sourceLabel: "Reviewed fixture feed",
    observedAt: "2026-10-16T06:59:59+00:00",
    receivedAt: "2026-10-16T06:59:59.100+00:00",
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
  const evidence = {
    completeness: "complete",
    coverageReference: "fixture-full-chain-contract-v1",
    underlying: "NIFTY",
    expiry: "2026-10-22",
    sourceReference: observation.sourceReference,
    observedAt: observation.observedAt,
    strikeCount: 2,
    lowestStrike: 22000,
    highestStrike: 22050
  };
  const completeCapabilities = {
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference: "fixture-option-chain-adapter-v1",
    reviewReference: "review/provider-capability/fixture-v1",
    coverage: {
      mode: "complete_evidence",
      evidenceContractVersion: completeOptionChainEvidenceContractVersion,
      coverageReference: evidence.coverageReference,
      underlyings: ["NIFTY"]
    }
  };
  const enabledRegistration = {
    contractVersion: optionChainProviderRegistrationContractVersion,
    registrationReference: "registration/fixture-option-chain/v1",
    providerReference: "fixture-option-chain-adapter-v1",
    capabilities: completeCapabilities,
    activation: {
      state: "enabled",
      activationReference: "activation/fixture/dev-preview/v1",
      marketDataRightsReference: "rights/fixture-market-data/v1",
      marketDataRightsScope: "platform_redistribution",
      complianceReviewReference: "compliance/fixture-market-data/v1",
      environments: ["development", "preview"]
    }
  };
  const disabledRegistration = {
    ...enabledRegistration,
    activation: {
      state: "disabled",
      reasonReference: "blocked/pending-external-approval"
    }
  };
  const policy = {
    policyReference: "options-chain-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 500
  };

  const normalizedDisabled =
    validateReviewedOptionChainProviderRegistration(
      disabledRegistration
    );
  assert(
    normalizedDisabled.activation.state === "disabled" &&
      normalizedDisabled.activation.reasonReference ===
        "blocked/pending-external-approval",
    "Disabled provider registration must preserve an explicit blocker reference."
  );

  let readCount = 0;
  const identifiedProvider = {
    providerReference: "fixture-option-chain-adapter-v1",
    provider: {
      async readOptionChainSnapshot(request) {
        readCount += 1;
        assert(
          request.underlying === "NIFTY" &&
            request.expiry === "2026-10-22",
          "Registered provider must receive the normalized exact read request."
        );
        return {
          observation,
          completenessEvidence: evidence
        };
      }
    }
  };

  await assertTypeError(
    () => Promise.resolve(
      bindActiveOptionChainSnapshotProvider(
        identifiedProvider,
        disabledRegistration,
        "development",
        "public_product"
      )
    ),
    /registration is disabled/
  );
  assert(
    readCount === 0,
    "Disabled registration must fail before the injected provider is called."
  );

  const binding = bindActiveOptionChainSnapshotProvider(
    identifiedProvider,
    enabledRegistration,
    "development",
    "public_product"
  );
  assert(
    binding.registrationReference ===
      "registration/fixture-option-chain/v1" &&
      binding.providerReference ===
        "fixture-option-chain-adapter-v1" &&
      binding.environment === "development" &&
      binding.usageSurface === "public_product" &&
      binding.marketDataRightsScope === "platform_redistribution" &&
      binding.marketDataRightsReference === "rights/fixture-market-data/v1" &&
      binding.complianceReviewReference === "compliance/fixture-market-data/v1" &&
      binding.capabilities.coverage.mode === "complete_evidence",
    "Active binding must preserve reviewed registration, provider identity, environment and capabilities."
  );

  const registeredRead = await readFreshRegisteredOptionChainSnapshot(
    binding,
    { underlying: "NIFTY", expiry: "2026-10-22" },
    "2026-10-16T07:00:00+00:00",
    policy
  );
  assert(
    readCount === 1 &&
      registeredRead.registrationReference ===
        "registration/fixture-option-chain/v1" &&
      registeredRead.providerReference ===
        "fixture-option-chain-adapter-v1" &&
      registeredRead.environment === "development" &&
      registeredRead.usageSurface === "public_product" &&
      registeredRead.marketDataRightsScope === "platform_redistribution" &&
      registeredRead.marketDataRightsReference === "rights/fixture-market-data/v1" &&
      registeredRead.complianceReviewReference === "compliance/fixture-market-data/v1" &&
      registeredRead.read.status === "fresh" &&
      registeredRead.read.completenessEvidence?.coverageReference ===
        evidence.coverageReference,
    "Registered read must perform exactly one provider call and preserve registration provenance around the validated fresh result."
  );

  const workspace = createOptionsWorkspaceFromFreshSnapshot(
    registeredRead.read
  );
  assert(
    workspace.snapshot.putCallRatio === 1.5 &&
      workspace.snapshot.maxPain === 22050,
    "A registered, capability-authorized complete snapshot must still flow through completeness-gated workspace metrics."
  );

  await assertTypeError(
    () => Promise.resolve(
      bindActiveOptionChainSnapshotProvider(
        identifiedProvider,
        enabledRegistration,
        "production",
        "public_product"
      )
    ),
    /not enabled for this runtime environment/
  );
  assert(
    readCount === 1,
    "Environment-ineligible registration must fail before another provider read occurs."
  );

  await assertTypeError(
    () => Promise.resolve(
      bindActiveOptionChainSnapshotProvider(
        {
          ...identifiedProvider,
          providerReference: "different-adapter"
        },
        enabledRegistration,
        "development",
        "public_product"
      )
    ),
    /identity does not match the reviewed registration/
  );

  const partialCapabilities = {
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference: "partial-option-chain-adapter-v1",
    reviewReference: "review/provider-capability/partial-v1",
    coverage: { mode: "partial_or_unknown" }
  };
  const partialRegistration = {
    contractVersion: optionChainProviderRegistrationContractVersion,
    registrationReference: "registration/partial-option-chain/v1",
    providerReference: "partial-option-chain-adapter-v1",
    capabilities: partialCapabilities,
    activation: {
      state: "enabled",
      activationReference: "activation/partial/dev/v1",
      marketDataRightsReference: "rights/partial-market-data/v1",
      marketDataRightsScope: "platform_redistribution",
      complianceReviewReference: "compliance/partial-market-data/v1",
      environments: ["development"]
    }
  };
  const partialBinding = bindActiveOptionChainSnapshotProvider(
    {
      providerReference: "partial-option-chain-adapter-v1",
      provider: {
        async readOptionChainSnapshot() {
          return {
            observation,
            completenessEvidence: null
          };
        }
      }
    },
    partialRegistration,
    "development",
    "public_product"
  );
  const partialRegisteredRead =
    await readFreshRegisteredOptionChainSnapshot(
      partialBinding,
      { underlying: "NIFTY", expiry: "2026-10-22" },
      "2026-10-16T07:00:00+00:00",
      policy
    );
  assert(
    partialRegisteredRead.read.status === "fresh" &&
      partialRegisteredRead.read.completenessEvidence === null,
    "Registration enables runtime access but must not upgrade a partial capability into complete coverage."
  );

  const privateOnlyRegistration = {
    ...enabledRegistration,
    registrationReference: "registration/private-option-chain/v2",
    activation: {
      ...enabledRegistration.activation,
      activationReference: "activation/private-option-chain/dev/v2",
      marketDataRightsReference: "rights/private-broker-market-data/v1",
      marketDataRightsScope: "account_private_only",
      complianceReviewReference: "compliance/private-broker-market-data/v1",
      environments: ["development"]
    }
  };

  await assertTypeError(
    () => Promise.resolve(
      bindActiveOptionChainSnapshotProvider(
        identifiedProvider,
        privateOnlyRegistration,
        "development",
        "public_product"
      )
    ),
    /requires platform redistribution/
  );
  assert(
    readCount === 1,
    "Private-only market-data rights must fail public binding before another provider read occurs."
  );

  const privateBinding = bindActiveOptionChainSnapshotProvider(
    identifiedProvider,
    privateOnlyRegistration,
    "development",
    "verified_account_private"
  );
  assert(
    privateBinding.usageSurface === "verified_account_private" &&
      privateBinding.marketDataRightsScope === "account_private_only" &&
      privateBinding.marketDataRightsReference ===
        "rights/private-broker-market-data/v1",
    "Verified account-private usage must preserve private-only rights provenance."
  );

  for (const [mutate, expected] of [
    [
      (base) => ({
        ...base,
        contractVersion: "nivedge-option-chain-provider-registration/v3"
      }),
      /registration contract version is not supported/
    ],
    [
      (base) => ({ ...base, registrationReference: " " }),
      /registrationReference/
    ],
    [
      (base) => ({ ...base, providerReference: "different-provider" }),
      /does not match the reviewed capability provider reference/
    ],
    [
      (base) => ({
        ...base,
        activation: {
          ...base.activation,
          activationReference: ""
        }
      }),
      /activation.activationReference/
    ],
    [
      (base) => ({
        ...base,
        activation: {
          ...base.activation,
          marketDataRightsReference: "   "
        }
      }),
      /activation.marketDataRightsReference/
    ],
    [
      (base) => ({
        ...base,
        activation: {
          ...base.activation,
          marketDataRightsScope: "magic"
        }
      }),
      /market-data rights scope/
    ],
    [
      (base) => ({
        ...base,
        activation: {
          ...base.activation,
          complianceReviewReference: ""
        }
      }),
      /activation.complianceReviewReference/
    ],
    [
      (base) => ({
        ...base,
        activation: {
          ...base.activation,
          environments: []
        }
      }),
      /at least one runtime environment/
    ],
    [
      (base) => ({
        ...base,
        activation: {
          ...base.activation,
          environments: ["development", "development"]
        }
      }),
      /Duplicate Option Chain runtime environment development/
    ],
    [
      (base) => ({
        ...base,
        activation: {
          ...base.activation,
          environments: ["development", "staging"]
        }
      }),
      /is not a supported Option Chain runtime environment/
    ],
    [
      (base) => ({
        ...base,
        activation: { state: "magic" }
      }),
      /activation state is not supported/
    ]
  ]) {
    await assertTypeError(
      () => Promise.resolve(
        validateReviewedOptionChainProviderRegistration(
          mutate(enabledRegistration)
        )
      ),
      expected
    );
  }

  for (const path of [
    "src/modules/options/provider-capabilities.ts",
    "src/modules/options/provider-registration.ts",
    "src/modules/options/provider.ts"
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
        `Provider registration foundation must remain transport/persistence/execution free: ${path} -> ${forbidden}`
      );
    }
  }

  console.log(
    "Option Chain provider registration tests passed: registration versioning, public-vs-private rights gating, disabled fail-before-read behavior, provider identity binding, rights/compliance provenance, environment gating and registered read provenance verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
