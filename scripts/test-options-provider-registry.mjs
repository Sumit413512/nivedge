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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-provider-registry-"));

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
      "src/modules/options/provider-registry.ts",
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
    `Provider registry test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    optionChainProviderCapabilityContractVersion
  } = require(
    join(tempDir, "modules", "options", "provider-capabilities.js")
  );
  const {
    optionChainProviderRegistrationContractVersion
  } = require(
    join(tempDir, "modules", "options", "provider-registration.js")
  );
  const {
    optionChainProviderRegistryContractVersion,
    validateReviewedOptionChainProviderRegistry,
    resolveActiveOptionChainProviderFromRegistry,
    readFreshOptionChainSnapshotFromRegistry
  } = require(
    join(tempDir, "modules", "options", "provider-registry.js")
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
    sourceReference: "fixture-feed:nfo:nifty:2026-10-22:registry-1",
    sourceLabel: "Reviewed fixture feed",
    observedAt: "2026-10-16T06:59:59+00:00",
    receivedAt: "2026-10-16T06:59:59.100+00:00",
    strikes: [
      {
        strike: 22000,
        call: leg(),
        put: leg({ delta: -0.5 })
      }
    ]
  };
  const primaryCapabilities = {
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference: "fixture-primary-adapter-v1",
    reviewReference: "review/provider-capability/primary-v1",
    coverage: { mode: "partial_or_unknown" }
  };
  const secondaryCapabilities = {
    contractVersion: optionChainProviderCapabilityContractVersion,
    providerReference: "fixture-secondary-adapter-v1",
    reviewReference: "review/provider-capability/secondary-v1",
    coverage: { mode: "partial_or_unknown" }
  };
  const primaryRegistration = {
    contractVersion: optionChainProviderRegistrationContractVersion,
    registrationReference: "registration/fixture-primary/v1",
    providerReference: "fixture-primary-adapter-v1",
    capabilities: primaryCapabilities,
    activation: {
      state: "enabled",
      activationReference: "activation/fixture-primary/dev-preview/v1",
      marketDataRightsReference: "rights/fixture-primary/v1",
      marketDataRightsScope: "platform_redistribution",
      complianceReviewReference: "compliance/fixture-primary/v1",
      environments: ["development", "preview"]
    }
  };
  const secondaryRegistration = {
    contractVersion: optionChainProviderRegistrationContractVersion,
    registrationReference: "registration/fixture-secondary/v1",
    providerReference: "fixture-secondary-adapter-v1",
    capabilities: secondaryCapabilities,
    activation: {
      state: "enabled",
      activationReference: "activation/fixture-secondary/dev/v1",
      marketDataRightsReference: "rights/fixture-secondary/v1",
      marketDataRightsScope: "platform_redistribution",
      complianceReviewReference: "compliance/fixture-secondary/v1",
      environments: ["development"]
    }
  };
  const registry = {
    contractVersion: optionChainProviderRegistryContractVersion,
    registryReference: "registry/options/fixture-v1",
    registrations: [primaryRegistration, secondaryRegistration]
  };
  const policy = {
    policyReference: "options-chain-freshness-v1",
    maxAgeMs: 5000,
    maxFutureSkewMs: 500
  };

  const normalizedRegistry = validateReviewedOptionChainProviderRegistry(registry);
  assert(
    normalizedRegistry.registryReference === "registry/options/fixture-v1" &&
      normalizedRegistry.registrations.length === 2,
    "Registry validation must preserve reviewed registry provenance and registrations."
  );

  let primaryReads = 0;
  let secondaryReads = 0;
  let primaryMode = "fresh";
  const primaryProvider = {
    providerReference: "fixture-primary-adapter-v1",
    provider: {
      async readOptionChainSnapshot(request) {
        primaryReads += 1;
        assert(
          request.underlying === "NIFTY" && request.expiry === "2026-10-22",
          "Selected provider must receive the exact normalized request."
        );
        if (primaryMode === "unavailable") return null;
        return {
          observation,
          completenessEvidence: null
        };
      }
    }
  };
  const secondaryProvider = {
    providerReference: "fixture-secondary-adapter-v1",
    provider: {
      async readOptionChainSnapshot() {
        secondaryReads += 1;
        return {
          observation: {
            ...observation,
            sourceReference: "fixture-feed:secondary"
          },
          completenessEvidence: null
        };
      }
    }
  };
  const providers = [primaryProvider, secondaryProvider];

  const resolved = resolveActiveOptionChainProviderFromRegistry(
    registry,
    providers,
    {
      providerReference: "fixture-primary-adapter-v1",
      environment: "development",
      usageSurface: "public_product"
    }
  );
  assert(
    resolved.registryReference === "registry/options/fixture-v1" &&
      resolved.binding.registrationReference === "registration/fixture-primary/v1" &&
      resolved.binding.providerReference === "fixture-primary-adapter-v1" &&
      primaryReads === 0 &&
      secondaryReads === 0,
    "Registry resolution must preserve exact provenance and must not read any provider."
  );

  const freshRead = await readFreshOptionChainSnapshotFromRegistry(
    registry,
    providers,
    {
      providerReference: "fixture-primary-adapter-v1",
      environment: "development",
      usageSurface: "public_product"
    },
    { underlying: "NIFTY", expiry: "2026-10-22" },
    "2026-10-16T07:00:00+00:00",
    policy
  );
  assert(
    freshRead.registryReference === "registry/options/fixture-v1" &&
      freshRead.registrationReference === "registration/fixture-primary/v1" &&
      freshRead.providerReference === "fixture-primary-adapter-v1" &&
      freshRead.environment === "development" &&
      freshRead.usageSurface === "public_product" &&
      freshRead.marketDataRightsScope === "platform_redistribution" &&
      freshRead.marketDataRightsReference === "rights/fixture-primary/v1" &&
      freshRead.complianceReviewReference === "compliance/fixture-primary/v1" &&
      freshRead.read.status === "fresh" &&
      primaryReads === 1 &&
      secondaryReads === 0,
    "Registry read must call exactly the explicitly selected provider and preserve registry/registration provenance."
  );

  primaryMode = "unavailable";
  const unavailableRead = await readFreshOptionChainSnapshotFromRegistry(
    registry,
    providers,
    {
      providerReference: "fixture-primary-adapter-v1",
      environment: "development",
      usageSurface: "public_product"
    },
    { underlying: "NIFTY", expiry: "2026-10-22" },
    "2026-10-16T07:00:00+00:00",
    policy
  );
  assert(
    unavailableRead.read.status === "unavailable" &&
      primaryReads === 2 &&
      secondaryReads === 0,
    "Unavailable selected provider must remain unavailable; registry orchestration must not silently fall back to another provider."
  );

  const readsBeforeFailures = primaryReads + secondaryReads;
  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        registry,
        providers,
        {
          providerReference: "unregistered-adapter",
          environment: "development",
          usageSurface: "public_product"
        }
      )
    ),
    /No reviewed Option Chain provider registration exists/
  );
  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        registry,
        [secondaryProvider],
        {
          providerReference: "fixture-primary-adapter-v1",
          environment: "development",
          usageSurface: "public_product"
        }
      )
    ),
    /No injected Option Chain provider implementation exists/
  );
  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        registry,
        providers,
        {
          providerReference: "fixture-primary-adapter-v1",
          environment: "production",
          usageSurface: "public_product"
        }
      )
    ),
    /not enabled for this runtime environment/
  );
  assert(
    primaryReads + secondaryReads === readsBeforeFailures,
    "Missing or environment-ineligible registry selection must fail before any provider read."
  );

  const disabledRegistry = {
    ...registry,
    registrations: [
      {
        ...primaryRegistration,
        activation: {
          state: "disabled",
          reasonReference: "blocked/external-market-data-approval"
        }
      }
    ]
  };
  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        disabledRegistry,
        [primaryProvider],
        {
          providerReference: "fixture-primary-adapter-v1",
          environment: "development",
          usageSurface: "public_product"
        }
      )
    ),
    /registration is disabled/
  );

  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        registry,
        providers,
        {
          providerReference: "fixture-primary-adapter-v1",
          environment: "development",
          usageSurface: "future_surface"
        }
      )
    ),
    /usageSurface is not a supported Option Chain usage surface/
  );

  const privateOnlyRegistry = {
    ...registry,
    registryReference: "registry/options/private-only-v2",
    registrations: [
      {
        ...primaryRegistration,
        registrationReference: "registration/fixture-primary-private/v2",
        activation: {
          ...primaryRegistration.activation,
          activationReference: "activation/fixture-primary/private-dev/v2",
          marketDataRightsReference: "rights/fixture-primary/private-v1",
          marketDataRightsScope: "account_private_only",
          complianceReviewReference: "compliance/fixture-primary/private-v1",
          environments: ["development"]
        }
      }
    ]
  };

  const readsBeforeRightsFailure = primaryReads + secondaryReads;
  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        privateOnlyRegistry,
        [primaryProvider],
        {
          providerReference: "fixture-primary-adapter-v1",
          environment: "development",
          usageSurface: "public_product"
        }
      )
    ),
    /requires platform redistribution/
  );
  assert(
    primaryReads + secondaryReads === readsBeforeRightsFailure,
    "Private-only rights must reject public registry resolution before provider I/O."
  );

  const privateResolved = resolveActiveOptionChainProviderFromRegistry(
    privateOnlyRegistry,
    [primaryProvider],
    {
      providerReference: "fixture-primary-adapter-v1",
      environment: "development",
      usageSurface: "verified_account_private"
    }
  );
  assert(
    privateResolved.binding.usageSurface === "verified_account_private" &&
      privateResolved.binding.marketDataRightsScope === "account_private_only" &&
      privateResolved.binding.marketDataRightsReference ===
        "rights/fixture-primary/private-v1",
    "Verified account-private selection must preserve private-only market-data rights."
  );

  for (const [mutate, expected] of [
    [
      (base) => ({
        ...base,
        contractVersion: "nivedge-option-chain-provider-registry/v3"
      }),
      /registry contract version is not supported/
    ],
    [
      (base) => ({ ...base, registryReference: " " }),
      /registryReference/
    ],
    [
      (base) => ({
        ...base,
        registrations: [
          base.registrations[0],
          {
            ...base.registrations[1],
            registrationReference: base.registrations[0].registrationReference
          }
        ]
      }),
      /Duplicate Option Chain provider registration reference/
    ],
    [
      (base) => ({
        ...base,
        registrations: [
          base.registrations[0],
          {
            ...base.registrations[1],
            providerReference: base.registrations[0].providerReference,
            capabilities: {
              ...base.registrations[1].capabilities,
              providerReference: base.registrations[0].providerReference
            }
          }
        ]
      }),
      /Duplicate Option Chain provider reference/
    ]
  ]) {
    await assertTypeError(
      () => Promise.resolve(
        validateReviewedOptionChainProviderRegistry(mutate(registry))
      ),
      expected
    );
  }

  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        registry,
        [primaryProvider, { ...primaryProvider }],
        {
          providerReference: "fixture-primary-adapter-v1",
          environment: "development",
          usageSurface: "public_product"
        }
      )
    ),
    /Duplicate injected Option Chain provider reference/
  );

  await assertTypeError(
    () => Promise.resolve(
      resolveActiveOptionChainProviderFromRegistry(
        {
          contractVersion: optionChainProviderRegistryContractVersion,
          registryReference: "registry/options/disconnected-v1",
          registrations: []
        },
        [],
        {
          providerReference: "fixture-primary-adapter-v1",
          environment: "development",
          usageSurface: "public_product"
        }
      )
    ),
    /No reviewed Option Chain provider registration exists/
  );

  for (const path of [
    "src/modules/options/provider-registry.ts",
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
        `Provider registry foundation must remain transport/persistence/execution free: ${path} -> ${forbidden}`
      );
    }
  }

  console.log(
    "Option Chain provider registry tests passed: explicit selection, public-vs-private market-data rights gating, ambiguity rejection, disabled/environment fail-before-read behavior, exact-provider reads and no-fallback semantics verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
