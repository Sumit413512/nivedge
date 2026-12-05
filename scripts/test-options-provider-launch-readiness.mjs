import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-option-launch-readiness-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/options/provider-launch-readiness.ts",
      "src/modules/options/public-options-runtime.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--rootDir",
      "src",
      "--outDir",
      temp,
      "--skipLibCheck",
      "--strict",
      "--lib",
      "ES2022,DOM",
      "--types",
      "node",
      "--ignoreConfig",
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );
  assert.equal(
    compiled.status,
    0,
    "Option Chain production launch-readiness compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const readiness = require(
    join(temp, "modules/options/provider-launch-readiness.js"),
  );
  const runtime = require(
    join(temp, "modules/options/public-options-runtime.js"),
  );
  const registration = require(
    join(temp, "modules/options/provider-registration.js"),
  );
  const registryModule = require(
    join(temp, "modules/options/provider-registry.js"),
  );
  const capabilitiesModule = require(
    join(temp, "modules/options/provider-capabilities.js"),
  );

  const observation = Object.freeze({
    underlying: "NIFTY",
    exchange: "NSE",
    segment: "NFO",
    expiry: "2026-12-31",
    underlyingPrice: 25_000,
    indiaVix: 12,
    sourceReference: "fixture:production-readiness",
    sourceLabel: "Reviewed production acceptance fixture",
    observedAt: "2026-12-06T04:29:59.000Z",
    receivedAt: "2026-12-06T04:29:59.100Z",
    strikes: [
      {
        strike: 25_000,
        call: {
          ltp: 100,
          bid: 99.5,
          ask: 100.5,
          volume: 1000,
          openInterest: 200,
          changeInOpenInterest: 10,
          impliedVolatility: 15,
          delta: 0.5,
          gamma: 0.01,
          theta: -2,
          vega: 1.5,
        },
        put: {
          ltp: 102,
          bid: 101.5,
          ask: 102.5,
          volume: 1200,
          openInterest: 250,
          changeInOpenInterest: 12,
          impliedVolatility: 16,
          delta: -0.5,
          gamma: 0.01,
          theta: -2.1,
          vega: 1.6,
        },
      },
    ],
  });

  let providerReads = 0;
  const providerReference = "licensed-production-adapter-v1";
  const identifiedProvider = Object.freeze({
    providerReference,
    provider: {
      async readOptionChainSnapshot(request) {
        providerReads += 1;
        assert.deepEqual(request, {
          underlying: "NIFTY",
          expiry: "2026-12-31",
        });
        return {
          observation,
          completenessEvidence: null,
        };
      },
    },
  });

  const capabilities = Object.freeze({
    contractVersion:
      capabilitiesModule.optionChainProviderCapabilityContractVersion,
    providerReference,
    reviewReference: "review/provider-capabilities/production-v1",
    coverage: { mode: "partial_or_unknown" },
  });

  const reviewedRegistration = Object.freeze({
    contractVersion:
      registration.optionChainProviderRegistrationContractVersion,
    registrationReference: "registration/production-provider/v2",
    providerReference,
    capabilities,
    activation: {
      state: "enabled",
      activationReference: "activation/production-provider/v1",
      marketDataRightsReference: "rights/platform-redistribution/production-v1",
      marketDataRightsScope: "platform_redistribution",
      complianceReviewReference: "compliance/production-provider/v1",
      environments: ["development", "preview", "production"],
    },
  });

  const registry = Object.freeze({
    contractVersion:
      registryModule.optionChainProviderRegistryContractVersion,
    registryReference: "registry/options/production-v2",
    registrations: [reviewedRegistration],
  });

  const reviewedLaunchReadiness = Object.freeze({
    contractVersion:
      readiness.optionChainProductionLaunchReadinessContractVersion,
    readinessReference: "launch-readiness/options/production-v1",
    registryReference: registry.registryReference,
    registrationReference: reviewedRegistration.registrationReference,
    providerReference,
    capabilityReviewReference: capabilities.reviewReference,
    marketDataRightsReference:
      reviewedRegistration.activation.marketDataRightsReference,
    complianceReviewReference:
      reviewedRegistration.activation.complianceReviewReference,
    productionEnvironmentReference: "environment/nivedge-production/v1",
    transportAdapterReviewReference: "review/transport-adapter/production-v1",
    credentialBindingReference: "secret-binding/market-provider/production-v1",
    rateLimitPolicyReference: "policy/rate-limit/provider-production-v1",
    reconnectPolicyReference: "policy/reconnect/provider-production-v1",
    cachePolicyReference: "policy/cache/provider-production-v1",
    outagePolicyReference: "policy/outage/provider-production-v1",
    instrumentIdentityAcceptanceReference:
      "acceptance/instrument-identity/production-v1",
    freshnessCompletenessAcceptanceReference:
      "acceptance/freshness-completeness/production-v1",
    browserAcceptanceReference: "acceptance/browser/production-v1",
    operationsOwnerReference: "operations/market-data-owner/v1",
    rollbackReference: "runbook/market-data-rollback/v1",
    reviewedAt: "2026-12-06T04:20:00.000Z",
  });

  const normalized =
    readiness.validateReviewedOptionChainProductionLaunchReadiness(
      reviewedLaunchReadiness,
    );
  assert.equal(
    normalized.readinessReference,
    reviewedLaunchReadiness.readinessReference,
  );
  assert.equal(
    normalized.credentialBindingReference,
    "secret-binding/market-provider/production-v1",
  );

  const accepted = readiness.requireOptionChainProductionLaunchReadiness({
    registry,
    providerReference,
    readiness: reviewedLaunchReadiness,
    evaluatedAt: "2026-12-06T04:30:00.000Z",
  });
  assert.equal(accepted.providerReference, providerReference);
  assert.equal(providerReads, 0, "Readiness validation must perform no provider I/O.");

  function configuredRuntime(options = {}) {
    const environment = options.environment ?? "production";
    const runtimeRegistry = options.runtimeRegistry ?? registry;
    const productionLaunchReadiness =
      Object.prototype.hasOwnProperty.call(
        options,
        "productionLaunchReadiness",
      )
        ? options.productionLaunchReadiness
        : reviewedLaunchReadiness;

    return {
      status: "configured",
      registry: runtimeRegistry,
      providers: [identifiedProvider],
      providerReference,
      environment,
      freshnessPolicy: {
        policyReference: "public-options-freshness-v1",
        maxAgeMs: 5_000,
        maxFutureSkewMs: 500,
      },
      ...(productionLaunchReadiness === undefined
        ? {}
        : { productionLaunchReadiness }),
      now: () => "2026-12-06T04:30:00.000Z",
    };
  }

  const fresh = await runtime.readPublicOptionsWorkspace(
    configuredRuntime(),
    { underlying: "NIFTY", expiry: "2026-12-31" },
  );
  assert.equal(fresh.status, "fresh");
  assert.equal(providerReads, 1);
  assert.equal(fresh.environment, "production");

  const readsBeforeMissingEvidence = providerReads;
  await assert.rejects(
    () =>
      runtime.readPublicOptionsWorkspace(
        configuredRuntime({ productionLaunchReadiness: undefined }),
        { underlying: "NIFTY", expiry: "2026-12-31" },
      ),
    /requires reviewed launch-readiness evidence/,
  );
  assert.equal(
    providerReads,
    readsBeforeMissingEvidence,
    "Production runtime must fail before provider I/O when readiness evidence is absent.",
  );

  const readsBeforeMismatch = providerReads;
  await assert.rejects(
    () =>
      runtime.readPublicOptionsWorkspace(
        configuredRuntime({
          productionLaunchReadiness: {
            ...reviewedLaunchReadiness,
            marketDataRightsReference: "rights/other",
          },
        }),
        { underlying: "NIFTY", expiry: "2026-12-31" },
      ),
    /does not match marketDataRightsReference/,
  );
  assert.equal(providerReads, readsBeforeMismatch);

  const readsBeforeFutureReview = providerReads;
  await assert.rejects(
    () =>
      runtime.readPublicOptionsWorkspace(
        configuredRuntime({
          productionLaunchReadiness: {
            ...reviewedLaunchReadiness,
            reviewedAt: "2026-12-06T04:31:00.000Z",
          },
        }),
        { underlying: "NIFTY", expiry: "2026-12-31" },
      ),
    /cannot be reviewed in the future/,
  );
  assert.equal(providerReads, readsBeforeFutureReview);

  const readsBeforeMissingOperationalPolicy = providerReads;
  await assert.rejects(
    () =>
      runtime.readPublicOptionsWorkspace(
        configuredRuntime({
          productionLaunchReadiness: {
            ...reviewedLaunchReadiness,
            outagePolicyReference: " ",
          },
        }),
        { underlying: "NIFTY", expiry: "2026-12-31" },
      ),
    /outagePolicyReference/,
  );
  assert.equal(providerReads, readsBeforeMissingOperationalPolicy);

  const noProductionRegistration = {
    ...reviewedRegistration,
    activation: {
      ...reviewedRegistration.activation,
      environments: ["development", "preview"],
    },
  };
  const readsBeforeEnvironmentFailure = providerReads;
  await assert.rejects(
    () =>
      runtime.readPublicOptionsWorkspace(
        configuredRuntime({
          runtimeRegistry: {
            ...registry,
            registrations: [noProductionRegistration],
          },
        }),
        { underlying: "NIFTY", expiry: "2026-12-31" },
      ),
    /requires the registration to include production/,
  );
  assert.equal(providerReads, readsBeforeEnvironmentFailure);

  const privateRegistration = {
    ...reviewedRegistration,
    activation: {
      ...reviewedRegistration.activation,
      marketDataRightsReference: "rights/account-private-only/v1",
      marketDataRightsScope: "account_private_only",
    },
  };
  const readsBeforePrivateRights = providerReads;
  await assert.rejects(
    () =>
      runtime.readPublicOptionsWorkspace(
        configuredRuntime({
          runtimeRegistry: {
            ...registry,
            registrations: [privateRegistration],
          },
          productionLaunchReadiness: {
            ...reviewedLaunchReadiness,
            marketDataRightsReference:
              privateRegistration.activation.marketDataRightsReference,
          },
        }),
        { underlying: "NIFTY", expiry: "2026-12-31" },
      ),
    /requires platform redistribution rights/,
  );
  assert.equal(providerReads, readsBeforePrivateRights);

  const development = await runtime.readPublicOptionsWorkspace(
    configuredRuntime({
      environment: "development",
      productionLaunchReadiness: undefined,
    }),
    { underlying: "NIFTY", expiry: "2026-12-31" },
  );
  assert.equal(
    development.status,
    "fresh",
    "Development/preview validation remains governed by registration/rights gates without fake production evidence.",
  );
  assert.equal(providerReads, 2);

  const serialized = JSON.stringify(reviewedLaunchReadiness).toLowerCase();
  for (const forbidden of [
    "\"authorization\"",
    "\"api-key\"",
    "\"access-token\"",
    "\"password\"",
    "\"secret\"",
    "bearer ",
  ]) {
    assert.ok(
      !serialized.includes(forbidden),
      `Launch readiness must contain only opaque evidence references, not secret material: ${forbidden}`,
    );
  }

  const source =
    readFileSync(
      "src/modules/options/provider-launch-readiness.ts",
      "utf8",
    ) +
    "\n" +
    readFileSync(
      "src/modules/options/public-options-runtime.ts",
      "utf8",
    );
  for (const forbidden of [
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "placeOrder(",
    "setInterval(",
    "setTimeout(",
    "Math.random(",
  ]) {
    assert.ok(
      !source.includes(forbidden),
      `Production launch-readiness gate must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Option Chain production launch-readiness tests passed: exact registry/provider/rights/capability binding, production-environment requirement, operational evidence references, future-review rejection, fail-before-I/O semantics and development separation verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
