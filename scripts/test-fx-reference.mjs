import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "nivedge-fx-"));
try {
  const out = join(dir, "out"), config = join(dir, "tsconfig.json");
  writeFileSync(config, JSON.stringify({
    extends: resolve("tsconfig.json"),
    compilerOptions: { noEmit: false, incremental: false, module: "Node16", moduleResolution: "Node16", rootDir: process.cwd(), outDir: out, types: ["node"], typeRoots: [resolve("node_modules/@types")] },
    files: [resolve("src/modules/market-data/fx-reference.ts")], include: [], exclude: []
  }));
  const compile = spawnSync(resolve("node_modules/.bin", process.platform === "win32" ? "tsc.cmd" : "tsc"), ["-p", config], { encoding: "utf8", shell: process.platform === "win32" });
  assert.equal(compile.status, 0, compile.stdout + compile.stderr);
  const { fxCurrencies, parseFxReferences, readFxReferences } = createRequire(import.meta.url)(join(out, "src/modules/market-data/fx-reference.js"));
  const now = Date.parse("2026-12-02T12:00:00Z");
  const row = { base: "EUR", quote: "INR", rate: 100, date: "2026-12-01" };
  assert.equal(parseFxReferences([row], now).status, "partial");
  assert.equal(parseFxReferences(fxCurrencies.map(quote => ({ ...row, quote })), now).status, "available");
  for (const invalid of [{...row, rate: -1}, {...row, rate: "100"}, {...row, date: "2026-02-30"}, {...row, date: "2026-11-20"}, {...row, date: "2026-12-03"}, {...row, base: "USD"}, {...row, quote: "XXX"}]) {
    assert.equal(parseFxReferences([invalid], now).status, "unavailable");
  }
  assert.equal(parseFxReferences([row, row], now).status, "unavailable");
  assert.equal(parseFxReferences({}, now).status, "unavailable");
  let requests = 0;
  const fetcher = async (url, options) => {
    requests++;
    assert.equal(new URL(url).hostname, "api.frankfurter.dev");
    assert.equal(new URL(url).searchParams.get("providers"), "ECB");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    return new Response(JSON.stringify([row]));
  };
  assert.equal((await readFxReferences(fetcher, () => now, true)).status, "disabled");
  assert.equal(requests, 0);
  assert.equal((await readFxReferences(fetcher, () => now, false)).status, "partial");
  assert.equal(requests, 1);
  assert.equal((await readFxReferences(async () => new Response("", { status: 429 }), () => now, false)).status, "unavailable");
  assert.equal((await readFxReferences(async () => { throw Error("offline"); }, () => now, false)).status, "unavailable");
  console.log("FX reference tests passed: identity, dates, duplicate rejection, coverage, no-network rehearsal, fixed provider and failure handling.");
} finally { rmSync(dir, { recursive: true, force: true }); }
