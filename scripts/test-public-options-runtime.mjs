import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-public-options-runtime-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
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
    "Public Options runtime compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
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

  const request = Object.freeze({
    underlying: "NIFTY",
    expiry: "2026-12-31",
  });

  let providerReads = 0;
  const observation = Object.freeze({
    underlying: "NIFTY",
    exchange: "NSE",
    segment: "NFO",
    expiry: "2026-12-31",
    underlyingPrice: 25_000,
    indiaVix: 12,
    sourceReference: "fixture:public-options-runtime",
    sourceLabel: "Reviewed licensed fixture",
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

  const identifiedProvider = Object.freeze({
    providerReference: "licensed-fixture-adapter-v1",
    provider: {
      async readOptionChainSnapshot(receivedRequest) {
        providerReads += 1;
        assert.deepEqual(receivedRequest, request);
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
    providerReference: identifiedProvider.providerReference,
    reviewReference: "review/public-options-runtime/v1",
    coverage: { mode: "partial_or_unknown" },
  });

  function reviewedRegistration(rightsScope) {
    return {
      contractVersion:
        registration.optionChainProviderRegistrationContractVersion,
      registrationReference:
        rightsScope === "platform_redistribution"
          ? "registration/licensed-public/v2"
          : "registration/private-broker/v2",
      providerReference: identifiedProvider.providerReference,
      capabilities,
      activation: {
        state: "enabled",
        activationReference: "activation/public-options/dev/v2",
        marketDataRightsReference:
          rightsScope === "platform_redistribution"
            ? "rights/platform-redistribution/v1"
            : "rights/account-private/v1",
        marketDataRightsScope: rightsScope,
        complianceReviewReference:
          "compliance/public-options-runtime/v1",
        environments: ["development"],
      },
    };
  }

  function configuredRuntime(rightsScope, overrides = {}) {
    return {
      status: "configured",
      registry: {
        contractVersion:
          registryModule.optionChainProviderRegistryContractVersion,
        registryReference: "registry/public-options-runtime/v2",
        registrations: [reviewedRegistration(rightsScope)],
      },
      providers: [identifiedProvider],
      providerReference: identifiedProvider.providerReference,
      environment: "development",
      freshnessPolicy: {
        policyReference: "public-options-freshness-v1",
        maxAgeMs: 5_000,
        maxFutureSkewMs: 500,
      },
      now: () => "2026-12-06T04:30:00.000Z",
      ...overrides,
    };
  }

  const defaultRuntime = runtime.createPublicOptionsRuntime();
  assert.equal(defaultRuntime.status, "unconfigured");

  const disconnected = await runtime.readPublicOptionsWorkspace(
    defaultRuntime,
    request,
  );
  assert.equal(disconnected.status, "market_data_provider_unconfigured");
  assert.equal(disconnected.model.marketDataConnected, false);
  assert.equal(disconnected.model.brokerConnected, false);
  assert.equal(disconnected.model.snapshot.underlying, "NIFTY");
  assert.equal(disconnected.model.snapshot.underlyingPrice, null);
  assert.equal(providerReads, 0);

  await assert.rejects(
    () =>
      runtime.readPublicOptionsWorkspace(
        configuredRuntime("account_private_only"),
        request,
      ),
    /requires platform redistribution/,
  );
  assert.equal(
    providerReads,
    0,
    "Private-only rights must fail at registry binding before provider I/O.",
  );

  const fresh = await runtime.readPublicOptionsWorkspace(
    configuredRuntime("platform_redistribution"),
    request,
  );
  assert.equal(fresh.status, "fresh");
  assert.equal(fresh.model.marketDataConnected, true);
  assert.equal(fresh.model.brokerConnected, false);
  assert.equal(fresh.model.snapshot.underlyingPrice, 25_000);
  assert.equal(fresh.model.snapshot.putCallRatio, null);
  assert.equal(fresh.marketDataRightsReference, "rights/platform-redistribution/v1");
  assert.equal(fresh.complianceReviewReference, "compliance/public-options-runtime/v1");
  assert.equal(providerReads, 1);

  const unavailableProvider = {
    ...identifiedProvider,
    provider: {
      async readOptionChainSnapshot() {
        providerReads += 1;
        return null;
      },
    },
  };
  const unavailableRuntime = {
    ...configuredRuntime("platform_redistribution"),
    providers: [unavailableProvider],
  };
  const unavailable = await runtime.readPublicOptionsWorkspace(
    unavailableRuntime,
    request,
  );
  assert.equal(unavailable.status, "market_data_unavailable");
  assert.equal(unavailable.model.marketDataConnected, false);
  assert.equal(unavailable.model.snapshot.underlyingPrice, null);

  const stale = await runtime.readPublicOptionsWorkspace(
    configuredRuntime("platform_redistribution", {
      now: () => "2026-12-06T04:30:06.000Z",
    }),
    request,
  );
  assert.equal(stale.status, "market_data_stale");
  assert.equal(stale.model.marketDataConnected, false);

  const future = await runtime.readPublicOptionsWorkspace(
    configuredRuntime("platform_redistribution", {
      now: () => "2026-12-06T04:29:58.000Z",
    }),
    request,
  );
  assert.equal(future.status, "market_data_future");
  assert.equal(future.model.marketDataConnected, false);

  const routeSource = readFileSync("src/app/options/page.tsx", "utf8");
  assert.ok(
    routeSource.includes("createPublicOptionsRuntime") &&
      routeSource.includes("readPublicOptionsWorkspace") &&
      !routeSource.includes("readOptionsWorkspace"),
    "Public /options must route through the entitlement-gated runtime seam.",
  );

  const source = readFileSync(
    "src/modules/options/public-options-runtime.ts",
    "utf8",
  );
  assert.ok(
    source.includes('usageSurface: "public_product"'),
    "Public runtime must hard-code the public usage surface.",
  );
  assert.ok(
    source.includes("platform_redistribution"),
    "Public runtime must retain an explicit platform-redistribution assertion.",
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
      `Public Options runtime seam must not own transport/execution: ${forbidden}`,
    );
  }

  console.log(
    "Public Options runtime tests passed: unconfigured fail-closed behavior, public-only entitlement binding, private-rights rejection before I/O, fresh projection, stale/future/unavailable suppression and route wiring verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
