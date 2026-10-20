import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-paper-storage-"));
let checks = 0;
function check(action) { action(); checks += 1; }
function rejects(action) { check(() => assert.throws(action, TypeError)); }
try {
  const compiled = spawnSync(process.execPath, [
    resolve("node_modules/typescript/bin/tsc"),
    "src/modules/paper-trading/storage-codec.ts",
    "src/modules/paper-trading/in-memory-repository.ts",
    "src/modules/paper-trading/commands.ts",
    "src/modules/paper-trading/in-memory-journal-repository.ts",
    "src/modules/paper-trading/journal-commands.ts",
    "--target", "ES2022", "--module", "commonjs", "--outDir", temp,
    "--skipLibCheck", "--strict", "--ignoreConfig"
  ], { encoding: "utf8" });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  const require = createRequire(import.meta.url);
  const load = (path) => require(join(temp, path));
  const codec = load("modules/paper-trading/storage-codec.js");
  const commands = load("modules/paper-trading/commands.js");
  const journalCommands = load("modules/paper-trading/journal-commands.js");
  const { InMemoryPaperTradingRepository } = load("modules/paper-trading/in-memory-repository.js");
  const { InMemoryPaperJournalRepository } = load("modules/paper-trading/in-memory-journal-repository.js");
  const { createPaperFollowRequest } = load("domain/paper-follow.js");
  const { createPaperSetupSnapshot } = load("domain/paper-setup-snapshot.js");
  const instrument = { market: "NFO", symbol: "TEST", instrumentId: "NFO:TEST" };
  const request = createPaperFollowRequest({
    id: "request-1", userId: "owner-1", opportunityVersionId: "version-1",
    orderDraft: { instrument, side: "buy", quantity: 50, orderType: "market", productType: "intraday", validity: "day" },
    createdAt: "2026-10-20T09:15:00+05:30", expiresAt: "2026-10-20T15:00:00+05:30",
    setupSnapshot: createPaperSetupSnapshot({
      snapshotVersion: "paper-setup-snapshot-v1", opportunityId: "opportunity-1",
      opportunityVersionId: "version-1", opportunityVersionNumber: 1,
      instrument, direction: "long", executionMode: "paper",
      capturedAt: "2026-10-20T09:15:00+05:30",
      source: { expertProfileId: "fixture-expert", displayName: "Fixture", organizationName: "Fixture",
        legalName: "Fixture", registrationType: "fixture", registrationNumber: "fixture",
        registrationStatus: "fixture", publicationPermission: "fixture" }
    })
  });
  const scope = { userId: request.userId, requestId: request.id };
  const tradingRepo = new InMemoryPaperTradingRepository();
  const created = await tradingRepo.compareAndSet(commands.planCreatePaperTradingMutation({ mutationId: "create-1", request }));
  const aggregate = created.aggregate;
  const serialized = codec.encodePaperTradingAggregate(aggregate, scope);
  check(() => assert.deepEqual(codec.decodePaperTradingAggregate(serialized, scope), aggregate));
  const prepare = commands.planPreparePaperTradingMutation(aggregate, { mutationId: "prepare-1", preparedAt: "2026-10-20T09:16:00+05:30" });
  const prepared = (await tradingRepo.compareAndSet(prepare)).aggregate;
  check(() => assert.deepEqual(codec.decodePaperTradingAggregate(codec.encodePaperTradingAggregate(prepared, scope), scope), prepared));
  const cancelled = (await tradingRepo.compareAndSet(commands.planCancelPaperTradingMutation(prepared, { mutationId: "cancel-1", cancelledAt: "2026-10-20T09:17:00+05:30" }))).aggregate;
  check(() => assert.deepEqual(codec.decodePaperTradingAggregate(codec.encodePaperTradingAggregate(cancelled, scope), scope), cancelled));
  // Exercise the full position payload, not only requests with no position.
  const lifecycleRepo = new InMemoryPaperTradingRepository();
  await lifecycleRepo.compareAndSet(commands.planCreatePaperTradingMutation({ mutationId: "create-1", request }));
  await lifecycleRepo.compareAndSet(prepare);
  const evidence = (price, minute) => ({
    paperFollowRequestId: request.id, executionMode: "paper", methodologyVersion: "fixture-v1",
    marketDataSourceReference: "fixture:not-live", referenceTimestamp: `2026-10-20T09:${minute}:00+05:30`,
    simulatedFillTimestamp: `2026-10-20T09:${minute}:01+05:30`, simulatedFillPrice: price,
    quantity: 50, assumptions: ["Synthetic test only"]
  });
  const opened = (await lifecycleRepo.compareAndSet(commands.planOpenPaperTradingMutation(prepared, {
    mutationId: "open-1", positionId: "position-1",
    plan: { opportunityVersionId: request.opportunityVersionId, direction: "long", quantity: 50, intendedEntry: 100, stopLoss: 95, target: 110 },
    entryEvidence: evidence(100, "17")
  }))).aggregate;
  const closed = (await lifecycleRepo.compareAndSet(commands.planClosePaperTradingMutation(opened, {
    mutationId: "close-1", exitReason: "manual", exitEvidence: evidence(110, "20")
  }))).aggregate;
  for (const value of [opened, closed]) {
    check(() => assert.deepEqual(codec.decodePaperTradingAggregate(codec.encodePaperTradingAggregate(value, scope), scope), value));
  }
  rejects(() => codec.encodePaperTradingAggregate({ ...closed, position: { ...closed.position, realizedPnl: 99999 } }, scope));
  rejects(() => codec.encodePaperTradingAggregate({ ...opened, position: { ...opened.position, quantity: 1 } }, scope));
  // Historical replay must preserve revision 1 even after the current state advances.
  const receiptScope = { ...scope, mutationId: "create-1" };
  const receipt = await tradingRepo.findMutationReceipt(scope.userId, receiptScope.mutationId);
  const receiptText = codec.encodePaperTradingReceipt(receipt, receiptScope);
  check(() => assert.deepEqual(codec.decodePaperTradingReceipt(receiptText, receiptScope), receipt));
  const journalRepo = new InMemoryPaperJournalRepository();
  const journalScope = { ...scope, request };
  const initialJournal = (await journalRepo.compareAndSet(journalCommands.planCreatePaperJournalMutation({ mutationId: "journal-create", request }))).aggregate;
  const appended = (await journalRepo.compareAndSet(journalCommands.planAppendPaperJournalMutation(initialJournal, {
    mutationId: "journal-append", entry: { id: "note-1", kind: "plan_note", note: "जोखिम की समीक्षा 📝", createdAt: "2026-10-20T09:16:00+05:30" }
  }))).aggregate;
  const journalText = codec.encodePaperJournalAggregate(appended, journalScope);
  check(() => assert.deepEqual(codec.decodePaperJournalAggregate(journalText, journalScope), appended));
  const journalReceiptScope = { ...journalScope, mutationId: "journal-create" };
  const journalReceipt = await journalRepo.findMutationReceipt(scope.userId, "journal-create");
  check(() => assert.deepEqual(codec.decodePaperJournalReceipt(codec.encodePaperJournalReceipt(journalReceipt, journalReceiptScope), journalReceiptScope), journalReceipt));

  function tamper(text, mutate) { const value = JSON.parse(text); mutate(value); return JSON.stringify(value); }
  const badScopes = [{ ...scope, userId: "other" }, { ...scope, requestId: "other" }, { ...scope, userId: " " }];
  for (const bad of badScopes) {
    rejects(() => codec.decodePaperTradingAggregate(serialized, bad));
    rejects(() => codec.encodePaperTradingAggregate(aggregate, bad));
    rejects(() => codec.decodePaperJournalAggregate(journalText, { ...bad, request }));
  }
  for (const bad of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, "1", null]) {
    rejects(() => codec.decodePaperTradingAggregate(tamper(serialized, (e) => { e.value.revision = bad; }), scope));
    rejects(() => codec.encodePaperTradingAggregate({ ...aggregate, revision: bad }, scope));
    rejects(() => codec.decodePaperJournalAggregate(tamper(journalText, (e) => { e.value.revision = bad; }), journalScope));
  }
  for (const mutate of [
    (e) => { e.version = "paper-storage-v2"; },
    (e) => { e.kind = "journal_aggregate"; },
    (e) => { e.extra = true; },
    (e) => { delete e.value.position; },
    (e) => { e.value.request.status = "active"; },
    (e) => { e.value.request.orderDraft.quantity = -1; },
    (e) => { e.value.request.setupSnapshot.opportunityVersionId = "other"; },
    (e) => { e.value.request.setupSnapshot.capturedAt = "invalid"; },
    (e) => { e.value.request.userId = "other"; }
  ]) rejects(() => codec.decodePaperTradingAggregate(tamper(serialized, mutate), scope));
  for (const input of ["{", "null", "[]", "42", "", null, " ".repeat(codec.paperStorageMaxBytes + 1)]) {
    rejects(() => codec.decodePaperTradingAggregate(input, scope));
  }
  rejects(() => codec.decodePaperTradingReceipt(receiptText, { ...receiptScope, mutationId: "other" }));
  rejects(() => codec.decodePaperTradingReceipt(tamper(receiptText, (e) => { e.value.aggregate.request.userId = "other"; }), receiptScope));
  rejects(() => codec.decodePaperTradingReceipt(tamper(receiptText, (e) => { e.value.operationFingerprint = " "; }), receiptScope));
  rejects(() => codec.decodePaperJournalReceipt(codec.encodePaperJournalReceipt(journalReceipt, journalReceiptScope), { ...journalReceiptScope, mutationId: "other" }));
  for (const mutate of [
    (e) => { e.value.context.setupSnapshot.direction = "short"; },
    (e) => { e.value.context.setupSnapshot.source = {}; },
    (e) => { e.value.context.setupSnapshot.snapshotVersion = "unknown"; },
    (e) => { e.value.context.journal[0].paperFollowRequestId = "other"; },
    (e) => { e.value.context.journal[0].createdAt = "2026-10-19T09:15:00+05:30"; },
    (e) => { e.value.context.journal.push(e.value.context.journal[0]); }
  ]) rejects(() => codec.decodePaperJournalAggregate(tamper(journalText, mutate), journalScope));
  // Byte limit counts multi-byte text rather than JavaScript string length.
  const oversized = tamper(serialized, (e) => { e.value.request.id = "📝".repeat(270_000); });
  check(() => assert.ok(oversized.length < codec.paperStorageMaxBytes));
  rejects(() => codec.decodePaperTradingAggregate(oversized, scope));
  rejects(() => codec.encodePaperTradingAggregate({ ...aggregate, request: { ...request, id: "📝".repeat(270_000) } }, { ...scope, requestId: "📝".repeat(270_000) }));
  rejects(() => codec.decodePaperJournalAggregate(journalText, { ...journalScope, request: { ...request, userId: "other" } }));
  // The legacy request shape remains readable, but cannot create a journal without a snapshot.
  const legacy = structuredClone(aggregate);
  delete legacy.request.setupSnapshot;
  check(() => assert.deepEqual(codec.decodePaperTradingAggregate(codec.encodePaperTradingAggregate(legacy, scope), scope), legacy));
  rejects(() => codec.decodePaperJournalAggregate(journalText, { ...journalScope, request: legacy.request }));
  // Returned data cannot mutate the stored text or a later independent read.
  const decoded = codec.decodePaperTradingAggregate(serialized, scope);
  decoded.request.orderDraft.quantity = 1;
  check(() => assert.equal(codec.decodePaperTradingAggregate(serialized, scope).request.orderDraft.quantity, 50));
  console.log(`Paper storage codec: ${checks} assertions passed; no database or runtime activation.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
