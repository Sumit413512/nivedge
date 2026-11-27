import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const dir = mkdtempSync(join(tmpdir(), "nivedge-research-write-"));
try {
  const c = spawnSync(process.execPath, [resolve("node_modules/typescript/bin/tsc"),
    "src/modules/evidence/research-write.ts", "--target", "ES2022", "--module", "commonjs",
    "--rootDir", "src", "--outDir", dir, "--strict", "--skipLibCheck", "--ignoreConfig"],
    { encoding: "utf8", timeout: 60000 });
  assert.equal(c.status, 0, c.stdout + c.stderr);
  const load = createRequire(import.meta.url);
  const { emptyResearchHistory } = load(join(dir, "modules/evidence/research-records.js"));
  const { writeResearchRecord, ResearchWriteConflict } = load(join(dir, "modules/evidence/research-write.js"));
  const scope = { tenantId: "tenant-a", publicationId: "p1", contentSha256: "a".repeat(64),
    publishedAt: "2026-11-25T00:00:00Z" };
  let history = emptyResearchHistory(scope);
  let tail = Promise.resolve();
  let ticks = 0;
  let failCommit = false;
  let transactions = 0;
  const grants = new Set(["source-1"]);
  // Serialized in-memory fixture only. No database isolation is proven here.
  const store = {
    transact(actor, target, mutate) {
      transactions++;
      const operation = tail.then(() => {
        if (actor !== "actor-a" || JSON.stringify(target) !== JSON.stringify(scope)) throw Error("denied");
        const recordedAt = new Date(Date.parse(scope.publishedAt) + ++ticks * 1000).toISOString();
        const { next, receipt } = mutate({ history, recordedAt, permittedSources: new Set(grants) });
        if (failCommit) throw Error("simulated rollback");
        history = next;
        return receipt;
      });
      tail = operation.then(() => {}, () => {});
      return operation;
    }
  };
  const write = command => writeResearchRecord(store, "actor-a", scope, command);
  const revise = { kind: "revise", expectedVersion: 0, assumptions: [{ id: "a", maxEvidenceAgeMs: 86400000 }] };
  await assert.rejects(writeResearchRecord(store, "actor-a", {...scope, publicationId: ""}, revise), /Invalid research scope/);
  assert.equal(transactions, 0);
  assert.deepEqual(await write(revise), { version: 1, revision: 1 });
  await assert.rejects(writeResearchRecord(store, "actor-b", scope, { ...revise, expectedVersion: 1 }), /denied/);
  await assert.rejects(writeResearchRecord(store, "actor-a", { ...scope, tenantId: "tenant-b" }, revise), /denied/);
  const observation = { id: "e1", assumptionId: "a", sourceId: "source-1", observedAt: scope.publishedAt,
    availableAt: scope.publishedAt, stance: "supports", artifactSha256: "c".repeat(64),
    recordedAt: "2099-01-01T00:00:00Z", sourceRights: "unconfirmed" };
  const observe = { kind: "observe", expectedVersion: 1, observation };
  const parallel = await Promise.allSettled([write(observe), write({ ...observe, observation: { ...observation, id: "e2" } })]);
  assert.equal(parallel.filter(x => x.status === "fulfilled").length, 1);
  assert.ok(parallel.find(x => x.status === "rejected").reason instanceof ResearchWriteConflict);
  assert.equal(history.observations.length, 1);
  assert.equal(history.observations[0].sourceRights, "permitted");
  assert.notEqual(history.observations[0].recordedAt, observation.recordedAt);
  const second = { ...observe, expectedVersion: 2, observation: { ...observation, id: "e2" } };
  grants.clear();
  await assert.rejects(write(second), /source not permitted/);
  assert.equal(history.observations.length, 1);
  grants.add("source-1");
  failCommit = true;
  await assert.rejects(write(second), /rollback/);
  assert.equal(history.observations.length, 1);
  failCommit = false;
  assert.deepEqual(await write(second), { version: 3, revision: 1 });
  await assert.rejects(write({ ...second, expectedVersion: 3 }), /history/);
  assert.equal(history.observations.length, 2);
  assert.deepEqual(await write({ ...revise, expectedVersion: 3 }), { version: 4, revision: 2 });
  await assert.rejects(write({ ...revise, expectedVersion: -1 }), /invalid/i);
  console.log("Research write fixture: concurrent version conflicts, tenant scope, current rights, rollback and trusted clock verified.");
} finally { rmSync(dir, { recursive: true, force: true }); }
