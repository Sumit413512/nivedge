import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    action();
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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-provider-readiness-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/provider-execution-readiness.ts",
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
    `Provider readiness test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const readiness = require(
    join(tempDir, "provider-execution-readiness.js")
  );

  const evaluatedAt = "2026-09-28T10:04:30+05:30";
  const requirements = {
    providerCode: "upstox",
    policyReference: "broker-provider-policy:upstox:2026-09-28",
    serverCredentialRequired: true,
    staticIpRequiredForOrderMutation: true
  };
  const environment = {
    providerCode: "upstox",
    checkedAt: evaluatedAt,
    evidenceReference: "provider-env:upstox:dispatch",
    liveAccessApproved: true,
    serverCredentialConfigured: true,
    outboundStaticIp: "203.0.113.10",
    registeredStaticIps: [
      "203.0.113.10",
      "203.0.113.10",
      "203.0.113.11"
    ],
    staticIpEvidenceReference: "provider-static-ip:upstox:user-001"
  };

  const allowed = readiness.evaluateProviderExecutionReadiness({
    requirements,
    environment,
    evaluatedAt
  });

  assert(allowed.allowed === true, "Ready provider environment should pass.");
  assert(
    allowed.providerCode === "upstox" &&
      allowed.staticIpRequiredForOrderMutation === true &&
      allowed.outboundStaticIp === "203.0.113.10" &&
      allowed.matchedRegisteredStaticIp === "203.0.113.10",
    "Allowed permit must bind provider and exact registered outbound IP."
  );

  for (const [patch, code] of [
    [{ liveAccessApproved: false }, "live_access_not_approved"],
    [{ serverCredentialConfigured: false }, "server_credential_missing"],
    [
      {
        outboundStaticIp: undefined,
        registeredStaticIps: undefined,
        staticIpEvidenceReference: undefined
      },
      "static_ip_evidence_missing"
    ],
    [
      { outboundStaticIp: "203.0.113.99" },
      "outbound_static_ip_not_registered"
    ]
  ]) {
    const evaluation = readiness.evaluateProviderExecutionReadiness({
      requirements,
      environment: { ...environment, ...patch },
      evaluatedAt
    });
    assert(evaluation.allowed === false, `${code} must block readiness.`);
    assert(
      evaluation.blockers.some((blocker) => blocker.code === code),
      `Expected readiness blocker ${code}.`
    );
  }

  const multipleBlockers = readiness.evaluateProviderExecutionReadiness({
    requirements,
    environment: {
      ...environment,
      liveAccessApproved: false,
      serverCredentialConfigured: false,
      outboundStaticIp: "203.0.113.99"
    },
    evaluatedAt
  });

  assert(
    multipleBlockers.allowed === false &&
      multipleBlockers.blockers.length === 3,
    "Provider readiness should retain all simultaneous blockers."
  );

  let blockedError = null;
  try {
    readiness.requireProviderExecutionReadinessForLiveSubmission({
      requirements,
      environment: {
        ...environment,
        liveAccessApproved: false
      },
      evaluatedAt
    });
  } catch (error) {
    blockedError = error;
  }

  assert(
    blockedError?.name === "ProviderExecutionNotReadyError" &&
      blockedError.blockers?.[0]?.code === "live_access_not_approved",
    "Final provider readiness boundary must expose typed blocking evidence."
  );

  const noStaticIpRequired =
    readiness.requireProviderExecutionReadinessForLiveSubmission({
      requirements: {
        ...requirements,
        providerCode: "future_read_only_provider",
        policyReference: "broker-provider-policy:future_read_only_provider:v1",
        staticIpRequiredForOrderMutation: false
      },
      environment: {
        providerCode: "future_read_only_provider",
        checkedAt: evaluatedAt,
        evidenceReference: "provider-env:future",
        liveAccessApproved: true,
        serverCredentialConfigured: true
      },
      evaluatedAt
    });

  assert(
    noStaticIpRequired.allowed === true &&
      noStaticIpRequired.outboundStaticIp === undefined,
    "A provider policy that does not require static IP must not invent IP evidence."
  );

  assertTypeError(
    () =>
      readiness.evaluateProviderExecutionReadiness({
        requirements,
        environment: {
          ...environment,
          providerCode: "zerodha_kite"
        },
        evaluatedAt
      }),
    /does not match requirements\.providerCode/
  );

  assertTypeError(
    () =>
      readiness.evaluateProviderExecutionReadiness({
        requirements,
        environment: {
          ...environment,
          checkedAt: "2026-09-28T10:04:29+05:30"
        },
        evaluatedAt
      }),
    /must be checked at the dispatch evaluation timestamp/
  );

  assertTypeError(
    () =>
      readiness.evaluateProviderExecutionReadiness({
        requirements,
        environment: {
          ...environment,
          evidenceReference: "   "
        },
        evaluatedAt
      }),
    /environment\.evidenceReference is required/
  );

  assertTypeError(
    () =>
      readiness.evaluateProviderExecutionReadiness({
        requirements,
        environment: {
          ...environment,
          registeredStaticIps: ["203.0.113.10", "   "]
        },
        evaluatedAt
      }),
    /environment\.registeredStaticIps\[1\] is required/
  );

  console.log(
    "Provider execution readiness tests passed: approval, server credential, exact static-IP registration, multi-blocker and dispatch-time evidence semantics verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
