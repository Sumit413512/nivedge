import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-options-empty-"));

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
    `Options empty-chain test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { validateOptionChainObservation } = require(
    join(tempDir, "domain", "options-market-data.js")
  );

  let thrown = null;
  try {
    validateOptionChainObservation({
      underlying: "NIFTY",
      exchange: "NSE",
      segment: "NFO",
      expiry: "2026-10-08",
      underlyingPrice: 22000,
      indiaVix: null,
      sourceReference: "fixture:empty-chain",
      sourceLabel: "Fixture",
      observedAt: "2026-10-06T10:00:00+00:00",
      receivedAt: "2026-10-06T10:00:00+00:00",
      strikes: []
    });
  } catch (error) {
    thrown = error;
  }

  assert(thrown instanceof TypeError, "Empty Option Chain must throw TypeError.");
  assert(
    /at least one option strike/.test(thrown.message),
    `Unexpected empty-chain error: ${thrown.message}`
  );

  console.log(
    "Options empty-chain test passed: a provider cannot mark an empty strike set as a connected fresh Option Chain."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
