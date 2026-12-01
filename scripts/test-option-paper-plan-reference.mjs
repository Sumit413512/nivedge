import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-option-paper-reference-"));

try {
  const tsc = process.env.NIVEDGE_TEST_TSC ??
    resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compiled = spawnSync(tsc, [
    "src/modules/options/option-paper-plan-reference.ts",
    "--target", "ES2022",
    "--module", "commonjs",
    "--rootDir", "src",
    "--outDir", temp,
    "--skipLibCheck",
    "--strict",
    "--lib", "ES2022,DOM",
    "--ignoreConfig"
  ], {
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  assert.equal(
    compiled.status,
    0,
    "Option paper-plan reference compilation failed.\n" +
      (compiled.stdout ?? "") + "\n" + (compiled.stderr ?? "")
  );

  const require = createRequire(import.meta.url);
  const reference = require(join(
    temp,
    "modules/options/option-paper-plan-reference.js"
  ));

  const valid = reference.createOptionPaperPlanReference({
    underlying: "NIFTY",
    expiry: "2026-12-31",
    strike: 26250,
    optionSide: "call",
    price: 88.05,
    instrument: "NFO:NIFTY26DEC26250CE",
    lotSize: 65,
    tickSize: 0.05,
    sourceLabel: "Zerodha Kite user-scoped full quote snapshot",
    observedAt: "2026-12-01T10:00:00.000Z",
    ageMs: 9_500,
    policyReference: "zerodha-user-scoped-option-chain-preview-v1"
  });

  assert.equal(Object.isFrozen(valid), true);
  assert.equal(valid.lotSize, 65);
  assert.equal(valid.tickSize, 0.05);
  assert.equal(valid.instrument, "NFO:NIFTY26DEC26250CE");
  assert.equal(
    reference.optionPaperPlanReferenceMatches(valid, {
      underlying: "NIFTY",
      expiry: "2026-12-31",
      strike: 26250,
      optionSide: "call"
    }),
    true
  );
  assert.equal(
    reference.optionPaperPlanReferenceMatches(valid, {
      underlying: "NIFTY",
      expiry: "2026-12-31",
      strike: 26250,
      optionSide: "put"
    }),
    false
  );

  assert.equal(reference.optionPaperPlanQuantityAligned(65, 65), true);
  assert.equal(reference.optionPaperPlanQuantityAligned(130, 65), true);
  assert.equal(reference.optionPaperPlanQuantityAligned(64, 65), false);
  assert.equal(reference.optionPaperPlanQuantityAligned(65.5, 65), false);

  assert.equal(reference.optionPaperPlanPriceAligned(88.05, 0.05), true);
  assert.equal(reference.optionPaperPlanPriceAligned(88.1, 0.05), true);
  assert.equal(reference.optionPaperPlanPriceAligned(88.03, 0.05), false);
  assert.equal(reference.optionPaperPlanPriceAligned(0, 0.05), false);
  assert.equal(reference.optionPaperPlanPriceAligned(88.05, 0), false);

  assert.throws(
    () => reference.createOptionPaperPlanReference({
      ...valid,
      lotSize: 0
    }),
    /lotSize must be a positive safe integer/
  );
  assert.throws(
    () => reference.createOptionPaperPlanReference({
      ...valid,
      tickSize: 0
    }),
    /tickSize must be a finite number greater than zero/
  );
  assert.throws(
    () => reference.createOptionPaperPlanReference({
      ...valid,
      price: 88.03
    }),
    /price does not align to the verified tick size/
  );
  assert.throws(
    () => reference.createOptionPaperPlanReference({
      ...valid,
      instrument: "NSE:NIFTY"
    }),
    /instrument is invalid/
  );

  console.log(
    "Option paper-plan reference tests passed: exact contract identity, lot multiples, tick alignment, immutable provenance and invalid sizing/instrument rejection verified."
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
