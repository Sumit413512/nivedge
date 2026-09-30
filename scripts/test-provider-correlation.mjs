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

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-provider-correlation-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/validation.ts",
      "src/domain/provider-correlation.ts",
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
    `Provider correlation test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const correlation = require(join(tempDir, "provider-correlation.js"));

  const base = {
    executionIntentId: "intent-001",
    submissionAttemptId: "attempt-001",
    brokerConnectionId: "connection-001",
    providerCode: "upstox",
    idempotencyReference:
      "nivedge-submission-v1:intent-001:1:confirmation-001"
  };

  const first = correlation.createProviderCorrelationReference(base);
  const second = correlation.createProviderCorrelationReference({ ...base });

  assert(first === second, "Equivalent logical submission identity must be deterministic.");
  assert(
    /^NV[A-F0-9]{18}$/.test(first) && first.length === 20,
    "Provider correlation reference must fit the strictest reviewed provider tag limit."
  );

  for (const [field, value] of [
    ["executionIntentId", "intent-002"],
    ["submissionAttemptId", "attempt-002"],
    ["brokerConnectionId", "connection-002"],
    ["providerCode", "zerodha_kite"],
    ["idempotencyReference", "nivedge-submission-v1:intent-001:2:confirmation-001"]
  ]) {
    const changed = correlation.createProviderCorrelationReference({
      ...base,
      [field]: value
    });
    assert(
      changed !== first,
      `Changing ${field} must change the provider correlation reference.`
    );
  }

  assert(
    correlation.requireProviderCorrelationReference(first) === first,
    "Canonical provider correlation reference must validate."
  );

  assertTypeError(
    () => correlation.requireProviderCorrelationReference("NVnotcanonical"),
    /canonical NV \+ 18 uppercase hex/
  );

  assertTypeError(
    () =>
      correlation.createProviderCorrelationReference({
        ...base,
        brokerConnectionId: "   "
      }),
    /brokerConnectionId is required/
  );

  console.log(
    "Provider correlation tests passed: deterministic compact identity, resource sensitivity and canonical validation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
