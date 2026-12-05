import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-option-chain-window-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compile = spawnSync(
    tsc,
    [
      "src/domain/options-market-data.ts",
      "src/modules/options/option-chain-presentation.ts",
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
      "--ignoreConfig",
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );
  assert.equal(
    compile.status,
    0,
    "Option Chain presentation compilation failed.\n" +
      compile.stdout +
      compile.stderr,
  );

  const require = createRequire(import.meta.url);
  const marketData = require(
    join(temp, "domain/options-market-data.js"),
  );
  const presentation = require(
    join(temp, "modules/options/option-chain-presentation.js"),
  );

  const rows = Array.from({ length: 401 }, (_, index) =>
    Object.freeze({
      strike: 20_000 + index * 50,
      isAtm: index === 200,
    }),
  );

  const centered = presentation.selectOptionChainPresentationWindow(rows);
  assert.equal(centered.rows.length, 81);
  assert.equal(centered.totalRows, 401);
  assert.equal(centered.firstVisibleIndex, 160);
  assert.equal(centered.lastVisibleIndex, 240);
  assert.equal(centered.hiddenBefore, 160);
  assert.equal(centered.hiddenAfter, 160);
  assert.equal(centered.focusStrike, rows[200].strike);
  assert.equal(centered.expanded, false);

  const requested = presentation.selectOptionChainPresentationWindow(rows, {
    preferredStrike: rows[330].strike,
  });
  assert.equal(requested.rows.length, 81);
  assert.ok(
    requested.rows.some((row) => row.strike === rows[330].strike),
    "Requested strike must stay inside the bounded initial render window.",
  );
  assert.equal(requested.focusStrike, rows[330].strike);

  const lowEdge = presentation.selectOptionChainPresentationWindow(rows, {
    preferredStrike: rows[2].strike,
  });
  assert.equal(lowEdge.firstVisibleIndex, 0);
  assert.equal(lowEdge.rows.length, 81);

  const highEdge = presentation.selectOptionChainPresentationWindow(rows, {
    preferredStrike: rows[399].strike,
  });
  assert.equal(highEdge.lastVisibleIndex, 400);
  assert.equal(highEdge.rows.length, 81);

  const expanded = presentation.selectOptionChainPresentationWindow(rows, {
    expanded: true,
    preferredStrike: rows[330].strike,
  });
  assert.equal(expanded.rows.length, 401);
  assert.equal(expanded.hiddenBefore, 0);
  assert.equal(expanded.hiddenAfter, 0);
  assert.equal(expanded.expanded, true);

  const small = presentation.selectOptionChainPresentationWindow(
    rows.slice(0, 25),
  );
  assert.equal(small.rows.length, 25);
  assert.equal(small.expanded, true);

  const empty = presentation.selectOptionChainPresentationWindow([]);
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.lastVisibleIndex, -1);
  assert.equal(empty.focusStrike, null);

  assert.throws(
    () =>
      presentation.selectOptionChainPresentationWindow(rows, {
        windowSize: 80,
      }),
    /odd integer between 3 and 501/,
  );

  const leg = Object.freeze({
    ltp: 100,
    bid: 99.5,
    ask: 100.5,
    volume: 100,
    openInterest: 100,
    changeInOpenInterest: 0,
    impliedVolatility: 12,
    delta: 0.5,
    gamma: 0.01,
    theta: -2,
    vega: 1,
  });
  const oversizedObservation = {
    underlying: "NIFTY",
    exchange: "NSE",
    segment: "NFO",
    expiry: "2026-12-31",
    underlyingPrice: 25_000,
    indiaVix: 12,
    sourceReference: "fixture:oversized-chain",
    sourceLabel: "Fixture",
    observedAt: "2026-12-05T10:00:00+05:30",
    receivedAt: "2026-12-05T10:00:00.100+05:30",
    strikes: Array.from(
      { length: marketData.maxOptionChainStrikes + 1 },
      (_, index) => ({
        strike: 1_000 + index,
        call: leg,
        put: { ...leg, delta: -0.5 },
      }),
    ),
  };
  assert.throws(
    () => marketData.validateOptionChainObservation(oversizedObservation),
    /bounded option-chain limit/,
    "Provider payloads above the explicit strike ceiling must fail closed before UI projection.",
  );

  console.log(
    "Option Chain presentation tests passed: 1024-strike provider cap, 81-row contextual window, requested-strike/ATM centering, edge clamping and explicit full expansion verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
