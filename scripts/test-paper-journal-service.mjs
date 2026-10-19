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
  join(tmpdir(), "nivedge-paper-journal-service-")
);

try {
  const tscBinary = resolve("node_modules/typescript/bin/tsc");

  const compile = spawnSync(
    process.execPath,
    [
      tscBinary,
      "src/modules/paper-trading/journal-service.ts",
      "src/modules/paper-trading/in-memory-journal-repository.ts",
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
      timeout: 60_000,
      windowsHide: true
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Paper journal service compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    executeCreatePaperJournal,
    executeAppendPaperJournal,
    readPaperJournal
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "journal-service.js"
    )
  );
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
    createPaperSetupSnapshot
  } = require(
    join(tempDir, "domain", "paper-setup-snapshot.js")
  );
  const {
    createPaperFollowRequest
  } = require(
    join(tempDir, "domain", "paper-follow.js")
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const setupSnapshot = createPaperSetupSnapshot({
    snapshotVersion: "paper-setup-snapshot-v1",
    opportunityId: "opportunity-journal-service",
    opportunityVersionId:
      "opportunity-version-journal-service",
    opportunityVersionNumber: 2,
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
    capturedAt: "2026-10-04T09:15:00+05:30"
  });

  const request = createPaperFollowRequest({
    id: "paper-journal-service-001",
    userId: "user-001",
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
    createdAt: setupSnapshot.capturedAt,
    expiresAt: "2026-10-04T15:00:00+05:30"
  });

  const repository =
    new InMemoryPaperJournalRepository();
  const scope = {
    userId: request.userId,
    requestId: request.id
  };

  const createInput = {
    mutationId: "journal-service-create-001",
    request
  };

  const created =
    await executeCreatePaperJournal(
      repository,
      createInput
    );
  assert(
    created.status === "applied" &&
      created.aggregate.revision === 1 &&
      created.aggregate.context.journal.length === 0,
    "Journal service create must apply revision 1."
  );

  const createReplay =
    await executeCreatePaperJournal(
      repository,
      createInput
    );
  assert(
    createReplay.status === "already_applied" &&
      createReplay.aggregate.revision === 1,
    "Exact journal create retry must resolve from its receipt."
  );

  await assertTypeError(
    () =>
      executeCreatePaperJournal(repository, {
        ...createInput,
        request: {
          ...request,
          setupSnapshot: {
            ...request.setupSnapshot,
            source: {
              ...request.setupSnapshot.source,
              sourceLabel: "Different Source"
            }
          }
        }
      }),
    /different paper journal operation/
  );

  const firstAppendInput = {
    mutationId: "journal-service-append-001",
    entry: {
      id: "journal-service-note-001",
      kind: "plan_note",
      note: "Take the paper trade only if the setup remains valid.",
      createdAt: "2026-10-04T09:16:00+05:30"
    }
  };

  const firstAppend =
    await executeAppendPaperJournal(
      repository,
      scope,
      firstAppendInput
    );
  assert(
    firstAppend.status === "applied" &&
      firstAppend.aggregate.revision === 2 &&
      firstAppend.aggregate.context.journal.length === 1,
    "Journal service append must advance revision 1 -> 2."
  );

  const firstReplay =
    await executeAppendPaperJournal(
      repository,
      scope,
      firstAppendInput
    );
  assert(
    firstReplay.status === "already_applied" &&
      firstReplay.aggregate.revision === 2 &&
      firstReplay.aggregate.context.journal.length === 1,
    "Retry after a successful append must not duplicate the note."
  );

  await assertTypeError(
    () =>
      executeAppendPaperJournal(
        repository,
        scope,
        {
          ...firstAppendInput,
          entry: {
            ...firstAppendInput.entry,
            note: "Changed semantic payload."
          }
        }
      ),
    /different paper journal operation/
  );

  const secondAppend =
    await executeAppendPaperJournal(
      repository,
      scope,
      {
        mutationId: "journal-service-append-002",
        entry: {
          id: "journal-service-note-002",
          kind: "management_note",
          note: "Stop remains unchanged.",
          createdAt:
            "2026-10-04T09:20:00+05:30"
        }
      }
    );
  assert(
    secondAppend.status === "applied" &&
      secondAppend.aggregate.revision === 3 &&
      secondAppend.aggregate.context.journal.length === 2,
    "Second service append must advance revision 2 -> 3."
  );

  await assertTypeError(
    () =>
      executeAppendPaperJournal(
        repository,
        scope,
        {
          mutationId: "journal-service-out-of-order",
          entry: {
            id: "journal-service-note-old",
            kind: "management_note",
            note: "Earlier note cannot be inserted later.",
            createdAt:
              "2026-10-04T09:19:59+05:30"
          }
        }
      ),
    /chronological order/
  );

  const read = await readPaperJournal(
    repository,
    scope
  );
  assert(
    read.status === "ok" &&
      read.aggregate.revision === 3 &&
      read.context.journal.length === 2,
    "Journal service read must return the owner-scoped aggregate."
  );

  const foreignRead = await readPaperJournal(
    repository,
    {
      userId: "user-002",
      requestId: request.id
    }
  );
  assert(
    foreignRead.status === "not_found",
    "Cross-user journal read must be masked as not_found."
  );

  const foreignAppend =
    await executeAppendPaperJournal(
      repository,
      {
        userId: "user-002",
        requestId: request.id
      },
      {
        mutationId: "journal-service-foreign",
        entry: {
          id: "foreign-note",
          kind: "review_note",
          note: "Must not be accepted.",
          createdAt:
            "2026-10-04T10:00:00+05:30"
        }
      }
    );
  assert(
    foreignAppend.status === "not_found",
    "Cross-user journal append must be masked as not_found."
  );

  let casCalls = 0;
  const conflictRepository = {
    async findByRequestId() {
      return created.aggregate;
    },
    async listForUser() {
      return [];
    },
    async findMutationReceipt() {
      return null;
    },
    async compareAndSet() {
      casCalls += 1;
      return {
        status: "conflict",
        currentRevision: 2
      };
    }
  };

  const conflict =
    await executeAppendPaperJournal(
      conflictRepository,
      scope,
      {
        mutationId: "journal-service-conflict",
        entry: {
          id: "conflict-note",
          kind: "plan_note",
          note: "One CAS attempt only.",
          createdAt:
            "2026-10-04T09:16:30+05:30"
        }
      }
    );
  assert(
    conflict.status === "conflict" &&
      conflict.currentRevision === 2,
    "Journal service must return repository conflict unchanged."
  );
  assert(
    casCalls === 1,
    "Journal service must never auto-retry a CAS conflict."
  );

  for (const waitPhase of ["receipt", "aggregate"]) {
    const mutableInput = structuredClone(firstAppendInput);
    let committed = null;
    let writes = 0;
    const mutate = () => {
      mutableInput.mutationId = "changed-mutation";
      mutableInput.entry.id = "changed-entry";
      mutableInput.entry.note = "Changed during repository wait.";
      mutableInput.entry.kind = "review_note";
      mutableInput.entry.createdAt = "2026-10-04T10:00:00+05:30";
    };
    const result = await executeAppendPaperJournal({
      ...conflictRepository,
      async findMutationReceipt() {
        await Promise.resolve();
        if (waitPhase === "receipt") mutate();
        return null;
      },
      async findByRequestId() {
        await Promise.resolve();
        if (waitPhase === "aggregate") mutate();
        return created.aggregate;
      },
      async compareAndSet(mutation) {
        writes += 1;
        committed = mutation;
        return { status: "conflict", currentRevision: 2 };
      }
    }, scope, mutableInput);
    assert(result.status === "conflict" &&
      writes === 1 &&
      committed?.mutationId === firstAppendInput.mutationId &&
      committed?.nextContext.journal[0]?.note === firstAppendInput.entry.note &&
      committed?.nextContext.journal[0]?.id === firstAppendInput.entry.id &&
      committed?.nextContext.journal[0]?.createdAt === firstAppendInput.entry.createdAt &&
      committed?.nextContext.journal[0]?.kind === firstAppendInput.entry.kind,
    `Journal append must retain its original payload across ${waitPhase} wait.`);
    assert(mutableInput.entry.note === "Changed during repository wait.",
      "Snapshotting must not freeze or overwrite caller-owned journal input.");
  }

  let forbiddenWrites = 0;
  for (const context of [
    { ...created.aggregate.context, userId: "wrong-owner" },
    { ...created.aggregate.context, paperFollowRequestId: "wrong-request" }
  ]) {
    const corruptRepository = {
      ...conflictRepository,
      async findByRequestId() { return { ...created.aggregate, context }; },
      async compareAndSet() {
        forbiddenWrites += 1;
        throw new Error("Out-of-scope journal must never reach persistence.");
      }
    };
    await assertTypeError(
      () => executeAppendPaperJournal(corruptRepository, scope, firstAppendInput),
      /outside the requested owner\/request scope/
    );
    await assertTypeError(() => readPaperJournal(corruptRepository, scope),
      /outside the requested owner\/request scope/);
  }
  assert(forbiddenWrites === 0, "Invalid journal owner/request must stop before writes.");

  const validReceipt = await repository.findMutationReceipt(scope.userId, createInput.mutationId);
  assert(validReceipt !== null, "Fixture must have the create journal receipt.");
  for (const corruptReceipt of [
    { ...validReceipt, userId: "wrong-owner" },
    { ...validReceipt, mutationId: "wrong-mutation" },
    { ...validReceipt, requestId: "wrong-request" },
    { ...validReceipt, operationFingerprint: "wrong-operation" },
    { ...validReceipt, aggregate: { ...validReceipt.aggregate, context: {
      ...validReceipt.aggregate.context, userId: "wrong-owner"
    } } },
    { ...validReceipt, aggregate: { ...validReceipt.aggregate, context: {
      ...validReceipt.aggregate.context, paperFollowRequestId: "wrong-request"
    } } }
  ]) {
    await assertTypeError(() => executeCreatePaperJournal({
      ...conflictRepository,
      async findMutationReceipt() { return corruptReceipt; },
      async findByRequestId() { throw new Error("Invalid receipt must stop before lookup."); },
      async compareAndSet() { throw new Error("Invalid receipt must stop before writes."); }
    }, createInput), /outside the requested|different paper journal operation/);
  }

  const source = readFileSync(
    "src/modules/paper-trading/journal-service.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper journal service must not activate hidden runtime behavior: ${forbidden}`
    );
  }

  console.log(
    "Paper journal service tests passed: immutable append inputs across awaits, aggregate/receipt identity checks, retries without duplicates, owner masking, chronology and single-attempt conflicts verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
