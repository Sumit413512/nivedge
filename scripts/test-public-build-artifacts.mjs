import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { assertPublicAssetTree } from "./check-public-build-artifacts.mjs";

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), "nivedge-public-assets-"));
  try { run(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

test("permits ordinary nested static files", () => fixture(root => {
  mkdirSync(join(root, "chunks"));
  writeFileSync(join(root, "chunks", "app.js"), "fixture");
  writeFileSync(join(root, "map-icon.svg"), "<svg/>");
  assert.doesNotThrow(() => assertPublicAssetTree(root));
}));

test("rejects direct, nested, and compressed source-map files", () => {
  for (const name of ["app.js.map", "style.CSS.MAP", "app.js.map.gz", "app.js.map.br"]) fixture(root => {
    mkdirSync(join(root, "nested"));
    writeFileSync(join(root, "nested", name), "fixture");
    assert.throws(() => assertPublicAssetTree(root), /source-map artifact/);
  });
});

test("fails closed for missing roots and symbolic links", () => fixture(root => {
  assert.throws(() => assertPublicAssetTree(join(root, "missing")), { code: "ENOENT" });
  symlinkSync(root, join(root, "alias"), "dir");
  assert.throws(() => assertPublicAssetTree(root), /symbolic link/);
  assert.throws(() => assertPublicAssetTree(join(root, "alias")), /real directory/);
}));
