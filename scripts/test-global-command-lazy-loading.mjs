import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const launcher = readFileSync("src/components/global-command.tsx", "utf8");
const dialog = readFileSync("src/components/global-command-dialog.tsx", "utf8");
const symbolSearch = readFileSync("src/modules/market-data/market-symbol-search.ts", "utf8");
const browserPerformance = readFileSync("scripts/smoke-browser-performance.mjs", "utf8");

assert.match(
  launcher,
  /lazy\(\(\) => import\("\.\/global-command-dialog"\)\)/,
  "Global Find must keep its dialog/search payload behind a dynamic import."
);
assert.match(launcher, /<Suspense/);
assert.match(launcher, /event\.key === "\/"/);
assert.match(launcher, /event\.key === "Escape"/);
assert.match(launcher, /aria-expanded=\{open\}/);
assert.match(
  launcher,
  /setOpen\(false\);\s*triggerRef\.current\?\.focus\(\);/,
  "Closing lazy Find must restore trigger focus synchronously."
);
assert.ok(
  !launcher.includes("requestAnimationFrame(() => triggerRef.current?.focus())"),
  "Find close must not defer focus restoration past the dismissal event."
);
assert.ok(
  !launcher.includes("searchMarketSymbols") &&
    !launcher.includes("market-symbol-search") &&
    !launcher.includes("const destinations"),
  "The always-loaded Find launcher must not retain destination or reviewed-symbol search payload."
);

assert.ok(
  dialog.includes("searchMarketSymbols") && dialog.includes("market-symbol-search"),
  "The lazy dialog must own reviewed-symbol search."
);
assert.match(dialog, /const destinations = \[/);
assert.match(dialog, /role="dialog"/);
assert.match(dialog, /aria-modal="true"/);
assert.match(dialog, /autoFocus/);
assert.match(dialog, /No matching Nivedge destination or reviewed instrument/);
assert.match(symbolSearch, /marketSymbolSearchCatalog/);

assert.ok(
  browserPerformance.includes("scriptTransferBytes: 185_000") &&
    browserPerformance.includes("const commandOpenStartedAt") &&
    browserPerformance.includes("performance.now() - startedAt"),
  "Mobile performance acceptance must protect the measured cold-JS reduction and measure Find readiness from the user open action."
);

console.log("Global Find lazy-payload checks passed.");
