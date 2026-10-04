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
  join(tmpdir(), "nivedge-paper-trade-context-")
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
    createPaperSetupSnapshot,
    samePaperSetupSnapshot
  } = require(
    join(tempDir, "paper-setup-snapshot.js")
  );
  const {
    createPaperFollowRequest
  } = require(
    join(tempDir, "paper-follow.js")
  );
  const {
    createPaperTradeContext,
    appendPaperJournalEntry,
    validatePaperTradeContext,
    validatePaperTradeContextForRequest
  } = require(
    join(tempDir, "paper-trade-context.js")
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const setupSnapshot = createPaperSetupSnapshot({
    snapshotVersion: "paper-setup-snapshot-v1",
    opportunityId: "opportunity-001",
    opportunityVersionId: "opportunity-version-001",
    opportunityVersionNumber: 3,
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
    evidence: {
      evidenceId: "evidence-001",
      evidencedRecords: 2,
      eligibleRecords: 4,
      coverageRatio: 0.5,
      methodologyVersion: "evidence-v1",
      calculatedAt: "2026-10-04T09:10:00+05:30"
    },
    capturedAt: "2026-10-04T09:15:00+05:30"
  });

  const request = createPaperFollowRequest({
    id: "paper-context-request-001",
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

  let context = createPaperTradeContext(request);

  assert(
    context.userId === request.userId &&
      context.paperFollowRequestId === request.id &&
      context.opportunityVersionId ===
        request.opportunityVersionId &&
      samePaperSetupSnapshot(
        context.setupSnapshot,
        request.setupSnapshot
      ) &&
      context.journal.length === 0,
    "Paper trade context must derive identity and the canonical setup snapshot from the request."
  );

  context = appendPaperJournalEntry(context, {
    id: "journal-001",
    kind: "plan_note",
    note: "Enter only if the setup still looks valid.",
    createdAt: "2026-10-04T09:15:30+05:30"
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
      context.journal[0].paperFollowRequestId === request.id &&
      context.journal[0].opportunityVersionId ===
        request.opportunityVersionId &&
      context.journal[2].kind === "review_note",
    "Journal entries must remain bound to the same paper request and opportunity version."
  );

  assert(
    Object.isFrozen(context) &&
      Object.isFrozen(context.journal) &&
      context.journal.every(Object.isFrozen),
    "Paper trade context and journal entries must be runtime frozen."
  );

  const validated =
    validatePaperTradeContextForRequest(
      context,
      request
    );
  assert(
    validated.journal.length === 3 &&
      validated.setupSnapshot.opportunityVersionId ===
        request.opportunityVersionId,
    "Persisted paper context must fully revalidate against the request."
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
        kind: "management_note",
        note: "Out of order.",
        createdAt: "2026-10-04T09:59:59+05:30"
      }),
    /chronological order/
  );

  assertTypeError(
    () =>
      appendPaperJournalEntry(
        createPaperTradeContext(request),
        {
          id: "journal-before-setup",
          kind: "plan_note",
          note: "Too early.",
          createdAt: "2026-10-04T09:14:59+05:30"
        }
      ),
    /cannot predate the setup snapshot/
  );

  assertTypeError(
    () =>
      appendPaperJournalEntry(
        createPaperTradeContext(request),
        {
          id: "journal-too-long",
          kind: "plan_note",
          note: "x".repeat(4001),
          createdAt: "2026-10-04T09:15:30+05:30"
        }
      ),
    /must not exceed 4000/
  );

  assertTypeError(
    () =>
      validatePaperTradeContext({
        ...context,
        opportunityVersionId: "tampered-version"
      }),
    /setup snapshot must match the context opportunity version/
  );

  assertTypeError(
    () =>
      validatePaperTradeContext({
        ...context,
        journal: [
          context.journal[0],
          {
            ...context.journal[1],
            paperFollowRequestId: "other-request"
          }
        ]
      }),
    /must match the paper trade context request/
  );

  assertTypeError(
    () =>
      validatePaperTradeContext({
        ...context,
        journal: [
          context.journal[0],
          {
            ...context.journal[1],
            id: context.journal[0].id
          }
        ]
      }),
    /ids must be unique/
  );

  assertTypeError(
    () =>
      validatePaperTradeContext({
        ...context,
        journal: [
          context.journal[1],
          context.journal[0]
        ]
      }),
    /chronological order/
  );

  const otherUserRequest = createPaperFollowRequest({
    ...request,
    id: "paper-context-request-002",
    userId: "user-002"
  });
  assertTypeError(
    () =>
      validatePaperTradeContextForRequest(
        context,
        otherUserRequest
      ),
    /identity must match/
  );

  const alteredSnapshot = createPaperSetupSnapshot({
    ...setupSnapshot,
    source: {
      ...setupSnapshot.source,
      sourceLabel: "Changed Source"
    }
  });
  const alteredRequest = createPaperFollowRequest({
    ...request,
    setupSnapshot: alteredSnapshot
  });
  assertTypeError(
    () =>
      validatePaperTradeContextForRequest(
        context,
        alteredRequest
      ),
    /setup snapshot must match/
  );

  const requestWithoutSnapshot =
    createPaperFollowRequest({
      id: "legacy-request",
      userId: "user-001",
      opportunityVersionId:
        "opportunity-version-legacy",
      orderDraft: {
        instrument,
        side: "buy",
        quantity: 50,
        orderType: "market",
        productType: "intraday",
        validity: "day"
      },
      createdAt: "2026-10-04T09:15:00+05:30",
      expiresAt: "2026-10-04T15:00:00+05:30"
    });

  assertTypeError(
    () => createPaperTradeContext(requestWithoutSnapshot),
    /requires a setup snapshot/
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
      `Paper trade context must remain pure: ${forbidden}`
    );
  }

  console.log(
    "Paper trade context tests passed: canonical setup reuse, request/user/version binding, append-only chronology, duplicate/note limits, snapshot consistency and pure isolation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
