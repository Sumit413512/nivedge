import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const dir = mkdtempSync(join(tmpdir(), "nivedge-research-read-"));
try {
  const c = spawnSync(process.execPath, [resolve("node_modules/typescript/bin/tsc"),
    "src/modules/evidence/research-read.ts", "--target", "ES2022", "--module", "commonjs",
    "--rootDir", "src", "--outDir", dir, "--strict", "--skipLibCheck", "--ignoreConfig"],
    { encoding: "utf8", timeout: 60000 });
  assert.equal(c.status, 0, c.stdout + c.stderr);
  const load = createRequire(import.meta.url);
  const { emptyResearchHistory, appendAssumptionRevision, appendResearchObservation } =
    load(join(dir, "modules/evidence/research-records.js"));
  const { readResearchAudit, checkResearchAudit } = load(join(dir, "modules/evidence/research-read.js"));
  const scope = { tenantId: "tenant-a", publicationId: "p1", contentSha256: "a".repeat(64),
    publishedAt: "2026-11-25T00:00:00Z" };
  const t1 = "2026-11-25T01:00:00Z", t2 = "2026-11-25T02:00:00Z", t3 = "2026-11-25T03:00:00Z";
  const h1 = appendAssumptionRevision(emptyResearchHistory(scope), scope, 0, t1, [{ id: "a", maxEvidenceAgeMs: 86400000 }]);
  const obs = { id: "e1", assumptionId: "a", sourceId: "source-1", observedAt: t1, availableAt: t1,
    recordedAt: t2, stance: "supports", sourceRights: "permitted", artifactSha256: "c".repeat(64) };
  const history = appendResearchObservation(h1, scope, 1, obs);
  let grants = new Set(["source-1"]);
  let generation = 0, calls = 0, membership = true, revokeDuringRead = false;
  const store = {
    async withAuthorizedSnapshot(actor, target, project) {
      calls++;
      if (!membership || actor !== "actor-a" || JSON.stringify(target) !== JSON.stringify(scope)) throw Error("denied");
      const initial = generation;
      const pending = project({ history, permittedSources: new Set(grants), serverNow: t2 });
      if (revokeDuringRead) { grants.clear(); generation++; }
      const result = await pending;
      if (!membership || generation !== initial) throw Error("authorization changed");
      return result;
    }
  };
  const audit = await readResearchAudit(store, "actor-a", scope, t2);
  const receipt = JSON.stringify(audit);
  const verify = (actor = "actor-a", target = scope, cutoff = t2, text = receipt, digest = audit.auditSha256) =>
    checkResearchAudit(store, actor, target, cutoff, text, digest);
  assert.equal(audit.artifacts.length, 1);
  assert.equal(await verify(), true);
  assert.equal(await verify("actor-b"), false);
  assert.equal(await verify("actor-a", { ...scope, tenantId: "tenant-b" }), false);
  await assert.rejects(readResearchAudit(store, "actor-a", scope, t3), /Future/);
  assert.equal(await verify("actor-a", scope, t3), false);
  await assert.rejects(readResearchAudit(store, "actor-a", scope, "2026-11-24T00:00:00Z"), /precedes/);
  assert.equal(await verify("actor-a", scope, t2, receipt, "d".repeat(64)), false);
  const before = calls;
  assert.equal(await verify("actor-a", scope, t2, "x".repeat(524289)), false);
  await assert.rejects(readResearchAudit(store, "actor-a", {...scope, tenantId: ""}, t2), /Invalid research scope/);
  assert.equal(await verify("actor-a", {...scope, contentSha256: "invalid"}), false);
  assert.equal(calls, before);
  membership = false;
  await assert.rejects(readResearchAudit(store, "actor-a", scope, t2), /denied/);
  assert.equal(await verify(), false);
  membership = true;
  revokeDuringRead = true;
  await assert.rejects(readResearchAudit(store, "actor-a", scope, t2), /authorization changed/);
  grants = new Set(["source-1"]);
  assert.equal(await verify(), false);
  revokeDuringRead = false;
  const filtered = await readResearchAudit(store, "actor-a", scope, t2);
  assert.equal(filtered.artifacts.length, 0);
  assert.equal(filtered.replay.input.observations.length, 0);
  assert.equal(await verify(), false);
  console.log("Research read fixture: scope denial, trusted clock, digest, current grants, mid-read revocation and bounded receipt passed.");
} finally { rmSync(dir, { recursive: true, force: true }); }
