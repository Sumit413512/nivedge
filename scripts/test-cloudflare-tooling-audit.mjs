import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { auditCloudflareTooling, cloudflareToolingDependencies } from "./check-cloudflare-tooling-audit.mjs";

const root = mkdtempSync(join(tmpdir(), "nivedge-tooling-audit-test-"));
const prepare = "npm install --no-save --package-lock=false @opennextjs/cloudflare@1.20.19 wrangler@4.170.0";
const clean = { status: 0, stdout: JSON.stringify({ metadata: { vulnerabilities: { high: 0, critical: 0 } } }) };
try {
  mkdirSync(join(root, ".github/workflows"), { recursive: true });
  mkdirSync(join(root, "temporary"));
  const manifest = JSON.stringify({
    dependencies: { next: "16.3.8" },
    devDependencies: { typescript: "7.0.2" },
    overrides: { "@node-minify/core": { glob: "10.5.0" }, ws: "8.23.1" },
    scripts: { "cloudflare:prepare": prepare, postinstall: "must never run" }
  });
  writeFileSync(join(root, "package.json"), manifest);
  writeFileSync(join(root, "package-lock.json"), "application-lock-sentinel\n");
  const workflowPath = join(root, ".github/workflows/cloudflare-preview.yml");
  const cleanup = "npx --yes --package=wrangler@4.170.0 wrangler preview delete";
  writeFileSync(workflowPath, cleanup);

  function exercise(results, resolvedVersion = "4.170.0") {
    const calls = [];
    const run = (command, args, options) => {
      calls.push({ command, args, options });
      assert.notEqual(options.cwd, root);
      assert.ok(options.cwd.startsWith(join(root, "temporary")));
      assert.ok(options.timeout > 0 && options.timeout <= 180_000);
      const tooling = JSON.parse(readFileSync(join(options.cwd, "package.json"), "utf8"));
      assert.deepEqual(tooling.dependencies, { next: "16.3.8", "@opennextjs/cloudflare": "1.20.19", wrangler: "4.170.0" });
      assert.deepEqual(tooling.devDependencies, { typescript: "7.0.2" });
      assert.deepEqual(tooling.overrides, { "@node-minify/core": { glob: "10.5.0" }, ws: "8.23.1" });
      if (calls.length === 1) {
        assert.equal(readFileSync(join(options.cwd, "package-lock.json"), "utf8"), "application-lock-sentinel\n");
        writeFileSync(join(options.cwd, "package-lock.json"), JSON.stringify({
          packages: {
            "": { dependencies: tooling.dependencies },
            "node_modules/@opennextjs/cloudflare": { version: "1.20.19" },
            "node_modules/wrangler": { version: resolvedVersion }
          }
        }));
      }
      assert.equal(tooling.private, true);
      assert.equal(tooling.scripts, undefined);
      return results[calls.length - 1];
    };
    try {
      auditCloudflareTooling({ root, tempRoot: join(root, "temporary"), run, log() {} });
    } finally {
      assert.equal(readFileSync(join(root, "package.json"), "utf8"), manifest);
      assert.equal(readFileSync(join(root, "package-lock.json"), "utf8"), "application-lock-sentinel\n");
      assert.deepEqual(readdirSync(join(root, "temporary")), []);
    }
    return calls;
  }

  const calls = exercise([{ status: 0, stdout: "resolved" }, clean]);
  assert.throws(() => exercise([{ status: 0 }, clean], "4.142.0"), /did not lock the reviewed wrangler pin/);
  assert.equal(calls.length, 2);
  assert.ok(calls[0].args.includes("--package-lock-only"));
  assert.ok(calls[0].args.includes("--ignore-scripts"));
  assert.ok(calls[0].args.includes("--no-audit"));
  assert.ok(calls[1].args.includes("--audit-level=high"));
  for (const call of calls) {
    for (const kind of ["dev", "optional", "peer"]) assert.ok(call.args.includes(`--include=${kind}`));
    assert.ok(!call.args.some(arg => /^(?:--omit|fix|--force|--legacy-peer-deps)/.test(arg)));
  }

  for (const failure of [
    { status: 1, stdout: "high vulnerability" },
    { status: null, signal: "SIGTERM" },
    { status: null, error: new Error("ETIMEDOUT") },
    { status: null, error: new Error("ENOENT") }
  ]) {
    assert.throws(() => exercise([failure]), /dependency resolution failed/);
    assert.throws(() => exercise([{ status: 0 }, failure]), /tooling audit failed/);
  }
  for (const output of [
    "invalid-json", "{}", "null",
    JSON.stringify({ error: "registry unavailable" }),
    JSON.stringify({ metadata: { vulnerabilities: { high: 1, critical: 0 } } }),
    JSON.stringify({ metadata: { vulnerabilities: { high: 0, critical: 1 } } }),
    JSON.stringify({ metadata: { vulnerabilities: { high: "0", critical: 0 } } })
  ]) {
    assert.throws(() => exercise([{ status: 0 }, { status: 0, stdout: output }]));
  }
  for (const command of [undefined, prepare.replace("4.170.0", "^4.170.0"), prepare + " && echo unsafe", prepare.replace("--package-lock=false ", "")]) {
    assert.throws(() => cloudflareToolingDependencies(command), /exact pinned/);
  }
  writeFileSync(workflowPath, cleanup.replace("4.170.0", "4.142.0"));
  let reads = 0;
  assert.throws(() => auditCloudflareTooling({ root, run() { reads++; } }), /same audited Wrangler pin/);
  assert.equal(reads, 0);
  console.log("Cloudflare tooling audit tests passed: failures reject, temporary files clean up, app files stay intact, and cleanup pin drift is blocked.");
} finally {
  rmSync(root, { recursive: true, force: true });
}
