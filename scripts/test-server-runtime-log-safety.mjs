import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  inspectServerRuntimeLog
} from "./product-rehearsal/test-server-runtime-log-safety.mjs";

const clean = inspectServerRuntimeLog(
  [
    "▲ Next.js development server",
    "GET / 200",
    "GET /markets 200"
  ].join("\n"),
  [
    { name: "DB", value: "postgresql://fixture-secret" },
    { name: "ADMIN", value: "fixture-admin-secret" }
  ]
);
assert.deepEqual(clean, {
  fatalCodes: [],
  exposedSensitiveNames: []
});

for (const [marker, expected] of [
  ["⨯ route compilation failed", "next_fatal_marker"],
  ["uncaughtException: fixture", "uncaught_exception"],
  ["UnhandledPromiseRejection: fixture", "unhandled_rejection"],
  ["ERR_UNHANDLED_REJECTION", "unhandled_rejection"],
  ["FATAL worker exited", "fatal_runtime"],
  ["Internal Server Error", "internal_server_error"],
  ["listen EADDRINUSE: address already in use", "address_in_use"]
]) {
  const result = inspectServerRuntimeLog(marker);
  assert(
    result.fatalCodes.includes(expected),
    `Expected runtime marker category ${expected}.`
  );
}

const secretResult = inspectServerRuntimeLog(
  "safe-prefix fixture-admin-secret safe-suffix",
  [
    { name: "ADMIN", value: "fixture-admin-secret" },
    { name: "SHORT", value: "short" }
  ]
);
assert.deepEqual(
  secretResult.exposedSensitiveNames,
  ["ADMIN"],
  "Known sensitive values must be detected by name while too-short values are ignored."
);

const source = readFileSync(
  "scripts/product-rehearsal/test-server-runtime-log-safety.mjs",
  "utf8"
);
const workflow = readFileSync(
  ".github/workflows/product-rehearsal.yml",
  "utf8"
);

for (const required of [
  "maxRuntimeLogBytes",
  "5 * 1024 * 1024",
  "NIVEDGE_PRODUCT_REHEARSAL_DB_URL",
  "NIVEDGE_PRODUCT_REHEARSAL_ADMIN_KEY",
  "Log content is intentionally not printed.",
  "Values and log content are intentionally not printed.",
  "inspectServerRuntimeLog"
]) {
  assert(
    source.includes(required),
    `Server runtime log smoke is missing required safety behavior: ${required}`
  );
}

for (const forbidden of [
  "console.log(logContent",
  "console.error(logContent",
  "console.log(item.value",
  "console.error(item.value",
  "throw new Error(logContent",
  "JSON.stringify(logContent"
]) {
  assert(
    !source.includes(forbidden),
    `Server runtime log smoke must never print or embed raw log/secret content: ${forbidden}`
  );
}

const diagnostics =
  "node scripts/product-rehearsal/test-runtime-diagnostics-smoke.mjs";
const logSafety =
  'node scripts/product-rehearsal/test-server-runtime-log-safety.mjs "$PRODUCT_REHEARSAL_DIR/browser-app.log"';

assert(
  workflow.includes(logSafety),
  "Product rehearsal must inspect the captured Next server log before cleanup."
);
assert(
  workflow.indexOf(logSafety) > workflow.indexOf(diagnostics),
  "Server runtime log safety must run after browser runtime diagnostics so it covers the completed browser journey."
);

console.log(
  "Server runtime log source contract passed: bounded scanning, fatal marker detection, configured secret-value detection, redaction-safe failure output and workflow ordering verified."
);
