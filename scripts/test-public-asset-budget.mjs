import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  assertPublicAssetBudget,
  formatPublicAssetBudgetEvidence,
  measurePublicAssetTree,
  publicAssetBudget
} from "./check-public-asset-budget.mjs";

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), "nivedge-asset-budget-"));
  try {
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

assert.deepEqual(
  publicAssetBudget,
  {
    maxTotalJavaScriptGzipBytes: 550_000,
    maxLargestJavaScriptGzipBytes: 100_000,
    maxTotalCssGzipBytes: 80_000,
    maxLargestCssGzipBytes: 30_000,
    maxTotalStaticRawBytes: 2_250_000
  },
  "Production public-asset budgets must change only through an explicit regression update."
);

const generous = {
  maxTotalJavaScriptGzipBytes: 50_000,
  maxLargestJavaScriptGzipBytes: 30_000,
  maxTotalCssGzipBytes: 20_000,
  maxLargestCssGzipBytes: 15_000,
  maxTotalStaticRawBytes: 100_000
};

test("measures JS/CSS gzip and total static raw bytes", () =>
  fixture((root) => {
    mkdirSync(join(root, "chunks"));
    writeFileSync(
      join(root, "chunks", "app.js"),
      "console.log('nivedge');\n".repeat(50)
    );
    writeFileSync(
      join(root, "app.css"),
      ".card{display:grid}\n".repeat(30)
    );
    writeFileSync(join(root, "logo.png"), Buffer.alloc(64, 1));

    const metrics = measurePublicAssetTree(root);
    assert.equal(metrics.fileCount, 3);
    assert.equal(metrics.javascript.fileCount, 1);
    assert.equal(metrics.css.fileCount, 1);
    assert.equal(metrics.javascript.largestFile, "chunks/app.js");
    assert.equal(metrics.css.largestFile, "app.css");
    assert.ok(metrics.javascript.gzipBytes > 0);
    assert.ok(metrics.css.gzipBytes > 0);
    assert.ok(metrics.totalStaticRawBytes > 64);
    assert.doesNotThrow(() =>
      assertPublicAssetBudget(metrics, generous)
    );

    const evidence = formatPublicAssetBudgetEvidence(
      metrics,
      generous
    );
    assert.equal(
      evidence.kind,
      "nivedge-public-asset-budget-v1"
    );
    assert.match(evidence.scope, /not route-specific/i);
  }));

test("fails independently for JS, CSS and total static thresholds", () =>
  fixture((root) => {
    writeFileSync(
      join(root, "app.js"),
      "export const value = 'NIVEDGE';\n".repeat(100)
    );
    writeFileSync(
      join(root, "app.css"),
      ".x{padding:4px}\n".repeat(100)
    );
    writeFileSync(join(root, "asset.bin"), Buffer.alloc(2048, 7));

    const metrics = measurePublicAssetTree(root);

    assert.throws(
      () =>
        assertPublicAssetBudget(metrics, {
          ...generous,
          maxTotalJavaScriptGzipBytes: 1
        }),
      /total JavaScript gzip/
    );

    assert.throws(
      () =>
        assertPublicAssetBudget(metrics, {
          ...generous,
          maxLargestJavaScriptGzipBytes: 1
        }),
      /largest JavaScript gzip/
    );

    assert.throws(
      () =>
        assertPublicAssetBudget(metrics, {
          ...generous,
          maxTotalCssGzipBytes: 1
        }),
      /total CSS gzip/
    );

    assert.throws(
      () =>
        assertPublicAssetBudget(metrics, {
          ...generous,
          maxLargestCssGzipBytes: 1
        }),
      /largest CSS gzip/
    );

    assert.throws(
      () =>
        assertPublicAssetBudget(metrics, {
          ...generous,
          maxTotalStaticRawBytes: 1
        }),
      /total static raw/
    );
  }));

test("fails closed for missing roots and symbolic links", () =>
  fixture((root) => {
    assert.throws(
      () => measurePublicAssetTree(join(root, "missing")),
      { code: "ENOENT" }
    );

    mkdirSync(join(root, "nested"));
    symlinkSync(
      join(root, "nested"),
      join(root, "alias"),
      "dir"
    );
    assert.throws(
      () => measurePublicAssetTree(root),
      /symbolic link/
    );
  }));
