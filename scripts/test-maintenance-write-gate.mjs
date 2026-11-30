import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-maintenance-gate-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );
  const compile = spawnSync(
    tscBinary,
    [
      "src/modules/operations/maintenance.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--outDir",
      tempDir,
      "--skipLibCheck",
      "--types",
      "node",
      "--ignoreConfig"
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert.equal(
    compile.status,
    0,
    `Maintenance gate compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    isMaintenanceWriteGateEnabled,
    isSafeRequestMethod,
    readMaintenanceModeEnvironment,
    shouldBlockMutationForMaintenance,
    maintenanceModeEnvironmentKey,
    maintenanceRetryAfterSeconds
  } = require(join(tempDir, "maintenance.js"));

  assert.equal(
    maintenanceModeEnvironmentKey,
    "NIVEDGE_MAINTENANCE_MODE"
  );
  assert.equal(maintenanceRetryAfterSeconds, 60);

  assert.equal(
    readMaintenanceModeEnvironment({}),
    undefined,
    "Dynamic maintenance reader must tolerate an unset runtime flag."
  );
  assert.equal(
    readMaintenanceModeEnvironment({ NIVEDGE_MAINTENANCE_MODE: "true" }),
    "true",
    "Dynamic maintenance reader must use request-time environment state."
  );

  for (const value of [undefined, "", "   ", "false", " false "]) {
    assert.equal(
      isMaintenanceWriteGateEnabled(value),
      false,
      `Maintenance must be disabled for ${String(value)}`
    );
  }

  for (const value of ["true", "TRUE", "1", "on", "tru", "false-ish", "FALSE", "False"]) {
    assert.equal(
      isMaintenanceWriteGateEnabled(value),
      true,
      `Configured non-false maintenance value must fail closed: ${value}`
    );
  }

  for (const method of ["GET", "get", "HEAD", "OPTIONS", " options "]) {
    assert.equal(isSafeRequestMethod(method), true, `${method} must be safe`);
    assert.equal(
      shouldBlockMutationForMaintenance(method, "true"),
      false,
      `${method} must remain readable during maintenance`
    );
  }

  for (const method of ["POST", "PUT", "PATCH", "DELETE", "TRACE", "PROPFIND"]) {
    assert.equal(isSafeRequestMethod(method), false, `${method} must be unsafe`);
    assert.equal(
      shouldBlockMutationForMaintenance(method, "true"),
      true,
      `${method} must fail closed during maintenance`
    );
    assert.equal(
      shouldBlockMutationForMaintenance(method, "false"),
      false,
      `${method} must be allowed when maintenance is explicitly disabled`
    );
  }

  const proxy = readFileSync("src/proxy.ts", "utf8");
  const functionStart = proxy.indexOf("export async function proxy");
  const runtimeReaderIndex = proxy.indexOf(
    "readMaintenanceModeEnvironment()",
    functionStart
  );
  const gateIndex = proxy.indexOf(
    "shouldBlockMutationForMaintenance(",
    functionStart
  );
  const sessionIndex = proxy.indexOf(
    "updateSupabaseSession(request",
    functionStart
  );
  const developmentAuthIndex = proxy.indexOf(
    "!isDevelopmentAuthEnabled()",
    functionStart
  );

  assert.ok(functionStart >= 0, "Proxy function is missing.");
  assert.ok(runtimeReaderIndex > functionStart, "Proxy must read maintenance state dynamically at request time.");
  assert.ok(gateIndex > functionStart, "Maintenance gate is missing from proxy.");
  assert.ok(
    sessionIndex > gateIndex,
    "Maintenance mutation gate must run before Supabase session handling."
  );
  assert.ok(
    developmentAuthIndex > gateIndex,
    "Maintenance mutation gate must run before development Auth/runtime checks."
  );

  for (const marker of [
    '{ error: "maintenance_mode" }',
    "status: 503",
    '"Cache-Control": "private, no-store"',
    '"Retry-After": String(maintenanceRetryAfterSeconds)',
    '"Vary": "Cookie"',
    '"X-Content-Type-Options": "nosniff"'
  ]) {
    assert.ok(
      proxy.includes(marker),
      `Proxy maintenance response is missing: ${marker}`
    );
  }

  for (const matcher of [
    '"/api/development/:path*"',
    '"/account/:path*"',
    '"/broker/:path*"',
    '"/paper/:path*"',
    '"/execution/:path*"',
    '"/admin/:path*"'
  ]) {
    assert.ok(
      proxy.includes(matcher),
      `Maintenance gate matcher coverage is missing: ${matcher}`
    );
  }

  console.log(
    "Maintenance write-gate tests passed: safe reads remain available, every unsafe method fails closed for configured maintenance, typos cannot re-enable writes, and proxy ordering blocks before Auth/Supabase."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
