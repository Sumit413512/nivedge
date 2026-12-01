import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-factor-removal-"));
const outDir = join(tempDir, "out");
const repoRoot = process.cwd();
const tsconfigPath = join(tempDir, "tsconfig.json");

try {
  writeFileSync(tsconfigPath, JSON.stringify({
    extends: resolve(repoRoot, "tsconfig.json"),
    compilerOptions: {
      noEmit: false,
      incremental: false,
      module: "Node16",
      moduleResolution: "Node16",
      rootDir: repoRoot,
      outDir
    },
    files: [resolve(repoRoot, "src/modules/identity/customer-factor-removal-policy.ts")],
    include: [],
    exclude: []
  }, null, 2));

  const tscBinary = resolve("node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  const compile = spawnSync(tscBinary, ["-p", tsconfigPath], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: process.platform === "win32"
  });
  if (compile.error) throw compile.error;
  assert(compile.status === 0, `Factor-removal policy compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`);

  const require = createRequire(import.meta.url);
  const {
    customerFactorRemovalCandidate,
    canRemoveCustomerFactor
  } = require(join(outDir, "src", "modules", "identity", "customer-factor-removal-policy.js"));

  assert(customerFactorRemovalCandidate([]) === null, "Empty factor set must not expose a removal candidate.");
  assert(customerFactorRemovalCandidate(["only"]) === null, "The final factor must never be removable.");
  assert(customerFactorRemovalCandidate(["same", "same"]) === null, "Duplicate observations must not manufacture a backup factor.");

  const permutations = [
    ["factor-c", "factor-a", "factor-b"],
    ["factor-b", "factor-c", "factor-a"],
    ["factor-a", "factor-b", "factor-c"]
  ];
  for (const factors of permutations) {
    assert(customerFactorRemovalCandidate(factors) === "factor-a", "Removal candidate must not depend on provider ordering.");
    assert(factors.filter((id) => canRemoveCustomerFactor(factors, id)).length === 1, "Exactly one factor may be removable from a multi-factor snapshot.");
  }

  const concurrentSnapshot = ["factor-a", "factor-b"];
  const concurrentlyAllowed = concurrentSnapshot.filter((id) => canRemoveCustomerFactor(concurrentSnapshot, id));
  assert(concurrentlyAllowed.length === 1 && concurrentlyAllowed[0] === "factor-a", "Concurrent requests must converge on the same factor.");

  const afterFirstRemoval = concurrentSnapshot.filter((id) => id !== concurrentlyAllowed[0]);
  assert(customerFactorRemovalCandidate(afterFirstRemoval) === null, "Removing the shared candidate must leave the remaining factor protected.");
  assert(!canRemoveCustomerFactor(afterFirstRemoval, "factor-a"), "A stale request must not authorize a removed factor.");
  assert(!canRemoveCustomerFactor(afterFirstRemoval, "factor-b"), "A one-factor snapshot must reject every removal request.");

  let rolling = ["factor-d", "factor-b", "factor-c", "factor-a"];
  while (rolling.length > 1) {
    const candidate = customerFactorRemovalCandidate(rolling);
    assert(candidate, "Multi-factor state must expose one deterministic candidate.");
    rolling = rolling.filter((id) => id !== candidate);
  }
  assert(rolling.length === 1 && customerFactorRemovalCandidate(rolling) === null, "Serial removals must terminate with one protected authenticator.");

  console.log("Customer factor-removal policy tests passed: order independence, single-candidate concurrency safety, stale-request rejection and final-factor preservation verified.");
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
