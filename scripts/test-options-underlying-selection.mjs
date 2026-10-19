import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temporary = mkdtempSync(join(tmpdir(), "nivedge-options-selection-"));
try {
  const tsc = resolve("node_modules", "typescript", "bin", "tsc");
  const compiled = spawnSync(process.execPath, [tsc,
    "src/modules/options/option-chain-read-model.ts",
    "--target", "ES2022", "--module", "commonjs", "--outDir", temporary,
    "--skipLibCheck", "--ignoreConfig"
  ], { encoding: "utf8", timeout: 60_000 });
  if (compiled.error) throw compiled.error;
  assert.equal(compiled.status, 0, `${compiled.stdout ?? ""}\n${compiled.stderr ?? ""}`);

  const require = createRequire(import.meta.url);
  const { readOptionsWorkspace } = require(
    join(temporary, "modules/options/option-chain-read-model.js")
  );
  const { selectOptionsWorkspaceUnderlying } = require(
    join(temporary, "modules/options/workspace-selection.js")
  );
  const underlyings = Object.freeze(["NIFTY", "BANKNIFTY", "FINNIFTY"]);
  const leg = Object.freeze({
    ltp: 100, bid: 99, ask: 101, volume: 1000, openInterest: 100,
    changeInOpenInterest: 5, impliedVolatility: 12, delta: 0.5,
    gamma: 0.01, theta: -3, vega: 2
  });
  let mismatchCases = 0;
  for (const sourceUnderlying of underlyings) {
    const model = Object.freeze({
      supportedUnderlyings: underlyings,
      marketDataConnected: true,
      brokerConnected: true,
      snapshot: Object.freeze({
        underlying: sourceUnderlying,
        underlyingPrice: 22025,
        expiry: "2026-10-22",
        daysToExpiry: 4,
        indiaVix: 11.5,
        putCallRatio: 1.2,
        maxPain: 22000,
        atmImpliedVolatility: 12,
        sourceLabel: `test-only ${sourceUnderlying} fixture`,
        asOf: "2026-10-18T06:00:00Z",
        strikes: Object.freeze([Object.freeze({
          strike: 22000, call: leg, put: Object.freeze({ ...leg, delta: -0.5 }), isAtm: true
        })])
      })
    });
    const original = JSON.stringify(model);
    assert.equal(selectOptionsWorkspaceUnderlying(model, sourceUnderlying), model,
      "Matching selection must preserve the exact reviewed snapshot and status.");

    for (const selected of underlyings.filter(value => value !== sourceUnderlying)) {
      const projected = selectOptionsWorkspaceUnderlying(model, selected);
      mismatchCases++;
      assert.equal(projected.marketDataConnected, false,
        "An unmatched selected chain must not be presented as connected.");
      assert.equal(projected.brokerConnected, true, "Selection must not change independent broker state.");
      assert.equal(projected.supportedUnderlyings, model.supportedUnderlyings);
      assert.deepEqual(projected.snapshot, {
        underlying: selected,
        underlyingPrice: null,
        expiry: null,
        daysToExpiry: null,
        indiaVix: null,
        putCallRatio: null,
        maxPain: null,
        atmImpliedVolatility: null,
        sourceLabel: null,
        asOf: null,
        strikes: []
      }, "No metrics, quotes, timestamps or source from the previous underlying may leak.");
      assert.equal(JSON.stringify(model), original, "Selection must not mutate the source snapshot.");
      assert.equal(selectOptionsWorkspaceUnderlying(model, sourceUnderlying), model,
        "Switching back must recover the unchanged matching snapshot.");
    }
  }
  assert.equal(mismatchCases, 6);

  const disconnected = await readOptionsWorkspace();
  assert.equal(selectOptionsWorkspaceUnderlying(disconnected, "NIFTY"), disconnected);
  const disconnectedBank = selectOptionsWorkspaceUnderlying(disconnected, "BANKNIFTY");
  assert.equal(disconnectedBank.marketDataConnected, false);
  assert.equal(disconnectedBank.brokerConnected, false);
  assert.equal(disconnectedBank.snapshot.sourceLabel, null);
  assert.deepEqual(disconnectedBank.snapshot.strikes, []);
  for (const invalid of ["SENSEX", "nifty", " NIFTY ", "", null, undefined]) {
    assert.throws(() => selectOptionsWorkspaceUnderlying(disconnected, invalid), TypeError);
  }
  assert.throws(() => selectOptionsWorkspaceUnderlying({
    ...disconnected, supportedUnderlyings: ["NIFTY"]
  }, "BANKNIFTY"), /not supported/);
  assert.throws(() => selectOptionsWorkspaceUnderlying({
    ...disconnected, supportedUnderlyings: ["SENSEX"]
  }, "SENSEX"), /not supported/);

  const workspace = readFileSync("src/app/options/options-workspace.tsx", "utf8");
  assert.ok(workspace.includes("selectOptionsWorkspaceUnderlying(model, underlying)"),
    "Options UI must consume the underlying-bound projection.");
  assert.ok(workspace.includes("activeModel.marketDataConnected"),
    "Selected-chain connection status must use that same projection.");
  console.log("Options selection tests passed: six cross-underlying switches clear all data/provenance, matching snapshots stay intact, and unsupported selections fail closed.");
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
