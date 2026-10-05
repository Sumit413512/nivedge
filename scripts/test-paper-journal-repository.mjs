import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    await action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected TypeError message: ${thrown.message}`
  );
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-journal-repo-")
);

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/modules/paper-trading/in-memory-journal-repository.ts",
      "src/modules/paper-trading/journal-commands.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--outDir",
      tempDir,
      "--skipLibCheck",
      "--ignoreConfig"
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Paper journal repository compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    InMemoryPaperJournalRepository
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "in-memory-journal-repository.js"
    )
  );
  const {
    planCreatePaperJournalMutation,
    planAppendPaperJournalMutation
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "journal-commands.js"
    )
  );
  const {
    createPaperSetupSnapshot
  } = require(
    join(tempDir, "domain", "paper-setup-snapshot.js")
  );
  const {
    createPaperFollowRequest
  } = require(
    join(tempDir, "domain", "paper-follow.js")
  );

  function fixture(
    suffix,
    capturedAt,
    userId = "user-001"
  ) {
    const instrument = {
      market: "NFO",
      symbol: "NIFTY26OCT22000CE",
      instrumentId: "NFO:NIFTY26OCT22000CE"
    };
    const setupSnapshot = createPaperSetupSnapshot({
      snapshotVersion: "paper-setup-snapshot-v1",
      opportunityId: `opportunity-${suffix}`,
      opportunityVersionId:
        `opportunity-version-${suffix}`,
      opportunityVersionNumber: 1,
      instrument,
      direction: "long",
      executionMode: "live",
      publishedAt: "2026-10-04T09:00:00+05:30",
      validUntil: "2026-10-04T15:30:00+05:30",
      source: {
        expertProfileId: "expert-001",
        displayName: "A. Trader",
        organizationName: "Example Research",
        legalName: "Example Research Private Limited",
        registrationType: "research_analyst",
        registrationNumber: "INH000000001",
        registrationStatus: "active",
        publicationPermission: "allowed",
        sourceLabel: "Example Research"
      },
      capturedAt
    });

    const request = createPaperFollowRequest({
      id: `paper-journal-${suffix}`,
      userId,
      opportunityVersionId:
        setupSnapshot.opportunityVersionId,
      orderDraft: {
        instrument,
        side: "buy",
        quantity: 50,
        orderType: "market",
        productType: "intraday",
        validity: "day"
      },
      setupSnapshot,
      createdAt: capturedAt,
      expiresAt: "2026-10-04T15:00:00+05:30"
    });

    return { request, setupSnapshot };
  }

  const repository =
    new InMemoryPaperJournalRepository();
  const { request } = fixture(
    "001",
    "2026-10-04T09:15:00+05:30"
  );

  const createMutation =
    planCreatePaperJournalMutation({
      mutationId: "journal-create-001",
      request
    });

  const created =
    await repository.compareAndSet(
      createMutation
    );
  assert(
    created.status === "applied" &&
      created.aggregate.revision === 1 &&
      created.aggregate.context.journal.length === 0,
    "Journal create must atomically create revision 1 with an empty journal."
  );

  const createReplay =
    await repository.compareAndSet(
      createMutation
    );
  assert(
    createReplay.status === "already_applied" &&
      createReplay.aggregate.revision === 1,
    "Exact journal create retry must be idempotent."
  );

  const createReceipt =
    await repository.findMutationReceipt(
      request.userId,
      createMutation.mutationId
    );
  assert(
    createReceipt !== null &&
      createReceipt.requestId === request.id &&
      createReceipt.aggregate.revision === 1 &&
      createReceipt.operationFingerprint.startsWith(
        "paper-journal-operation-v1:"
      ),
    "Applied journal mutation must expose a versioned owner-scoped replay receipt."
  );
  assert(
    (await repository.findMutationReceipt(
      "user-002",
      createMutation.mutationId
    )) === null,
    "Journal mutation receipts must not leak across users."
  );

  createReceipt.aggregate.context.userId =
    "tampered-user";
  const receiptAgain =
    await repository.findMutationReceipt(
      request.userId,
      createMutation.mutationId
    );
  assert(
    receiptAgain?.aggregate.context.userId ===
      request.userId,
    "Journal receipt reads must return defensive clones."
  );

  const firstAppend =
    planAppendPaperJournalMutation(
      created.aggregate,
      {
        mutationId: "journal-append-001",
        entry: {
          id: "note-001",
          kind: "plan_note",
          note: "Wait for the planned entry.",
          createdAt:
            "2026-10-04T09:16:00+05:30"
        }
      }
    );

  const staleSecondAppend =
    planAppendPaperJournalMutation(
      created.aggregate,
      {
        mutationId: "journal-append-stale",
        entry: {
          id: "note-stale",
          kind: "management_note",
          note: "This candidate was planned from revision 1.",
          createdAt:
            "2026-10-04T09:17:00+05:30"
        }
      }
    );

  const appended =
    await repository.compareAndSet(
      firstAppend
    );
  assert(
    appended.status === "applied" &&
      appended.aggregate.revision === 2 &&
      appended.aggregate.context.journal.length === 1 &&
      appended.aggregate.context.journal[0].id ===
        "note-001",
    "First note must append atomically at revision 2."
  );

  const appendReplay =
    await repository.compareAndSet(
      firstAppend
    );
  assert(
    appendReplay.status === "already_applied" &&
      appendReplay.aggregate.revision === 2 &&
      appendReplay.aggregate.context.journal.length === 1,
    "Exact note retry must not append a duplicate."
  );

  await assertTypeError(
    () =>
      repository.compareAndSet({
        ...firstAppend,
        nextContext: {
          ...firstAppend.nextContext,
          journal: [
            {
              ...firstAppend.nextContext.journal[0],
              note: "Changed after apply."
            }
          ]
        }
      }),
    /different paper journal data/
  );

  const staleResult =
    await repository.compareAndSet(
      staleSecondAppend
    );
  assert(
    staleResult.status === "conflict" &&
      staleResult.currentRevision === 2,
    "A stale journal append must return the current revision without writing."
  );

  const secondAppend =
    planAppendPaperJournalMutation(
      appended.aggregate,
      {
        mutationId: "journal-append-002",
        entry: {
          id: "note-002",
          kind: "management_note",
          note: "Stop remains unchanged.",
          createdAt:
            "2026-10-04T09:20:00+05:30"
        }
      }
    );

  const secondApplied =
    await repository.compareAndSet(
      secondAppend
    );
  assert(
    secondApplied.status === "applied" &&
      secondApplied.aggregate.revision === 3 &&
      secondApplied.aggregate.context.journal.length === 2,
    "Second note must append atomically at revision 3."
  );

  await assertTypeError(
    () =>
      repository.compareAndSet({
        mutationId: "journal-rewrite-001",
        userId: request.userId,
        requestId: request.id,
        expectedRevision: 3,
        nextContext: {
          ...secondApplied.aggregate.context,
          journal: [
            {
              ...secondApplied.aggregate.context.journal[0],
              note: "Rewritten old note."
            },
            secondApplied.aggregate.context.journal[1],
            {
              id: "note-003",
              paperFollowRequestId: request.id,
              opportunityVersionId:
                request.opportunityVersionId,
              kind: "review_note",
              note: "New note.",
              createdAt:
                "2026-10-04T09:30:00+05:30"
            }
          ]
        }
      }),
    /Existing paper journal entries are immutable/
  );

  assert(
    (await repository.findByRequestId(
      "user-002",
      request.id
    )) === null,
    "Cross-user journal reads must be masked as not found."
  );

  const foreign = fixture(
    "001",
    "2026-10-04T09:15:00+05:30",
    "user-002"
  );
  const foreignMutation =
    planCreatePaperJournalMutation({
      mutationId: "journal-foreign-001",
      request: foreign.request
    });
  const foreignConflict =
    await repository.compareAndSet(
      foreignMutation
    );
  assert(
    foreignConflict.status === "conflict" &&
      foreignConflict.currentRevision === null,
    "Cross-user journal mutation must not reveal another user's revision."
  );

  const secondFixture = fixture(
    "002",
    "2026-10-04T09:25:00+05:30"
  );
  const secondCreate =
    await repository.compareAndSet(
      planCreatePaperJournalMutation({
        mutationId: "journal-create-002",
        request: secondFixture.request
      })
    );
  assert(
    secondCreate.status === "applied",
    "Second journal aggregate create failed."
  );

  const list =
    await repository.listForUser("user-001");
  assert(
    list.length === 2 &&
      list[0].context.paperFollowRequestId ===
        request.id &&
      list[1].context.paperFollowRequestId ===
        secondFixture.request.id,
    "Owner journal list must be deterministically ordered by setup capture time."
  );

  list[0].context.userId = "tampered-list";
  const originalAfterListMutation =
    await repository.findByRequestId(
      request.userId,
      request.id
    );
  assert(
    originalAfterListMutation?.context.userId ===
      request.userId,
    "Journal list reads must be defensive clones."
  );

  const source = readFileSync(
    "src/modules/paper-trading/in-memory-journal-repository.ts",
    "utf8"
  );
  for (const forbidden of [
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `In-memory journal repository must not activate external behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper journal repository tests passed: owner masking, separate revision CAS, append-only history, idempotent receipts, stale conflicts, defensive reads and no external I/O verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
