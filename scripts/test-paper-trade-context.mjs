import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;
  try {
    action();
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
  join(tmpdir(), "nivedge-paper-context-")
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
      "src/domain/paper-trade-context.ts",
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
    `Paper trade context compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperSetupSnapshot,
    createPaperTradeContext,
    appendPaperJournalEntry,
    validatePaperTradeContextForRequest,
    validatePaperSetupSnapshotForRequest
  } = require(
    join(tempDir, "domain", "paper-trade-context.js")
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const request = createPaperFollowRequest({
    id: "paper-context-request-001",
    userId: "user-001",
    opportunityVersionId: "opportunity-version-007",
    orderDraft: {
      instrument,
      side: "buy",
      quantity: 50,
      orderType: "limit",
      productType: "intraday",
      validity: "day",
      limitPrice: 100
    },
    createdAt: "2026-10-04T09:20:00+05:30",
    expiresAt: "2026-10-04T15:25:00+05:30"
  });

  const opportunity = {
    opportunityId: "opportunity-001",
    versionId: "opportunity-version-007",
    versionNumber: 7,
    status: "published",
    expertProfileId: "expert-001",
    instrument,
    direction: "long",
    executionMode: "live",
    publishedAt: "2026-10-04T09:00:00+05:30",
    validUntil: "2026-10-04T15:30:00+05:30"
  };

  const snapshot = createPaperSetupSnapshot({
    request,
    opportunity,
    capturedAt: "2026-10-04T09:19:30+05:30",
    sourceLabel: "  Desk A  "
  });

  assert(
    snapshot.paperFollowRequestId === request.id &&
      snapshot.userId === request.userId &&
      snapshot.opportunityId === opportunity.opportunityId &&
      snapshot.opportunityVersionId === opportunity.versionId &&
      snapshot.opportunityVersionNumber === 7 &&
      snapshot.expertProfileId === "expert-001",
    "Setup snapshot must preserve immutable request/opportunity identity."
  );
  assert(
    snapshot.direction === "long" &&
      snapshot.sourceExecutionMode === "live" &&
      snapshot.sourceStatus === "published" &&
      snapshot.sourceLabel === "Desk A",
    "Setup snapshot must retain normalized source context."
  );

  const revalidated = validatePaperSetupSnapshotForRequest(
    snapshot,
    request
  );
  assert(
    revalidated.opportunityVersionId ===
      request.opportunityVersionId,
    "Persisted setup snapshot must revalidate against the paper request."
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        request,
        opportunity: {
          ...opportunity,
          status: "withdrawn"
        },
        capturedAt: "2026-10-04T09:19:30+05:30"
      }),
    /requires a published opportunity/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        request,
        opportunity: {
          ...opportunity,
          direction: "short"
        },
        capturedAt: "2026-10-04T09:19:30+05:30"
      }),
    /direction must match/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        request,
        opportunity: {
          ...opportunity,
          versionId: "different-version"
        },
        capturedAt: "2026-10-04T09:19:30+05:30"
      }),
    /opportunityVersionId must match/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        request,
        opportunity: {
          ...opportunity,
          instrument: {
            ...instrument,
            instrumentId: "NFO:DIFFERENT"
          }
        },
        capturedAt: "2026-10-04T09:19:30+05:30"
      }),
    /instrument must match/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        request,
        opportunity,
        capturedAt: "2026-10-04T09:20:01+05:30"
      }),
    /cannot be later than request.createdAt/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        request,
        opportunity,
        capturedAt: "2026-10-04T08:59:59+05:30"
      }),
    /cannot predate opportunity publication/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        request: {
          ...request,
          createdAt: "2026-10-04T15:30:00+05:30",
          expiresAt: "2026-10-04T15:31:00+05:30"
        },
        opportunity,
        capturedAt: "2026-10-04T15:29:59+05:30"
      }),
    /must occur before opportunity.validUntil/
  );

  let context = createPaperTradeContext(snapshot);
  context = appendPaperJournalEntry(context, {
    id: "journal-001",
    kind: "plan_note",
    note: "  Enter only if the setup still looks valid.  ",
    createdAt: "2026-10-04T09:20:00+05:30"
  });
  context = appendPaperJournalEntry(context, {
    id: "journal-002",
    kind: "management_note",
    note: "Price moved in favour; stop remains unchanged.",
    createdAt: "2026-10-04T09:30:00+05:30"
  });
  context = appendPaperJournalEntry(context, {
    id: "journal-003",
    kind: "review_note",
    note: "Review after the paper trade closes.",
    createdAt: "2026-10-04T10:00:00+05:30"
  });

  assert(
    context.journal.length === 3 &&
      context.journal[0].note ===
        "Enter only if the setup still looks valid." &&
      context.journal[2].kind === "review_note",
    "Paper journal must preserve normalized append-only user notes."
  );

  const validatedContext =
    validatePaperTradeContextForRequest(
      context,
      request
    );
  assert(
    validatedContext.journal.length === 3 &&
      validatedContext.setup.opportunityVersionId ===
        request.opportunityVersionId,
    "Persisted paper context must fully revalidate."
  );

  assertTypeError(
    () =>
      appendPaperJournalEntry(context, {
        id: "journal-003",
        kind: "review_note",
        note: "Duplicate ID.",
        createdAt: "2026-10-04T10:01:00+05:30"
      }),
    /id must be unique/
  );

  assertTypeError(
    () =>
      appendPaperJournalEntry(context, {
        id: "journal-004",
        kind: "review_note",
        note: "Out of order.",
        createdAt: "2026-10-04T09:59:59+05:30"
      }),
    /chronological order/
  );

  assertTypeError(
    () =>
      appendPaperJournalEntry(
        createPaperTradeContext(snapshot),
        {
          id: "journal-before-snapshot",
          kind: "plan_note",
          note: "Too early.",
          createdAt: "2026-10-04T09:19:29+05:30"
        }
      ),
    /cannot predate the setup snapshot/
  );

  assertTypeError(
    () =>
      appendPaperJournalEntry(
        createPaperTradeContext(snapshot),
        {
          id: "journal-too-long",
          kind: "plan_note",
          note: "x".repeat(4001),
          createdAt: "2026-10-04T09:20:00+05:30"
        }
      ),
    /must not exceed 4000/
  );

  assertTypeError(
    () =>
      validatePaperTradeContextForRequest(
        {
          setup: {
            ...snapshot,
            opportunityVersionId:
              "tampered-version"
          },
          journal: context.journal
        },
        request
      ),
    /opportunityVersionId must match/
  );

  assertTypeError(
    () =>
      validatePaperTradeContextForRequest(
        {
          setup: snapshot,
          journal: [
            context.journal[0],
            {
              ...context.journal[1],
              paperFollowRequestId:
                "different-request"
            }
          ]
        },
        request
      ),
    /must match the setup paperFollowRequestId/
  );

  assertTypeError(
    () =>
      validatePaperTradeContextForRequest(
        {
          setup: snapshot,
          journal: [
            context.journal[0],
            {
              ...context.journal[1],
              id: context.journal[0].id
            }
          ]
        },
        request
      ),
    /ids must be unique/
  );

  assertTypeError(
    () =>
      validatePaperTradeContextForRequest(
        {
          setup: snapshot,
          journal: [
            context.journal[1],
            context.journal[0]
          ]
        },
        request
      ),
    /chronological order/
  );

  const source = readFileSync(
    "src/domain/paper-trade-context.ts",
    "utf8"
  );
  for (const forbidden of [
    "Date.now",
    "Math.random",
    "fetch(",
    "compareAndSet(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "setTimeout(",
    "setInterval("
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper setup/journal context must remain pure: ${forbidden}`
    );
  }

  console.log(
    "Paper setup/journal context tests passed: exact published setup binding, instrument/direction/version/timing checks, append-only journal chronology, duplicate/note limits, persistence revalidation and pure isolation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
