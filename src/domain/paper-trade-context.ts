import {
  samePaperSetupSnapshot,
  type PaperSetupSnapshot
} from "./paper-setup-snapshot";
import {
  validatePaperFollowRequest,
  type PaperFollowRequest
} from "./paper-follow";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const paperJournalKinds = [
  "plan_note",
  "management_note",
  "review_note"
] as const;

export type PaperJournalKind =
  (typeof paperJournalKinds)[number];

export interface PaperJournalEntry {
  readonly id: string;
  readonly paperFollowRequestId: string;
  readonly opportunityVersionId: string;
  readonly kind: PaperJournalKind;
  readonly note: string;
  readonly createdAt: string;
}

export interface CreatePaperJournalEntryInput {
  readonly id: string;
  readonly kind: PaperJournalKind;
  readonly note: string;
  readonly createdAt: string;
}

export interface PaperTradeContext {
  readonly userId: string;
  readonly paperFollowRequestId: string;
  readonly opportunityVersionId: string;
  readonly setupSnapshot: PaperSetupSnapshot;
  readonly journal: readonly PaperJournalEntry[];
}

function requireJournalKind(
  value: PaperJournalKind
): PaperJournalKind {
  if (!(paperJournalKinds as readonly string[]).includes(value)) {
    throw new TypeError("journal kind is not supported.");
  }
  return value;
}

function normalizeJournalNote(noteInput: string): string {
  const note = requireNonEmptyText(
    noteInput,
    "journal note"
  );

  if (note.length > 4000) {
    throw new TypeError(
      "journal note must not exceed 4000 characters."
    );
  }

  return note;
}

function requireSetupSnapshot(
  request: PaperFollowRequest
): PaperSetupSnapshot {
  if (request.setupSnapshot === undefined) {
    throw new TypeError(
      "Paper trade context requires a setup snapshot on the paper follow request."
    );
  }

  return request.setupSnapshot;
}

function normalizeJournalEntry(
  context: Pick<
    PaperTradeContext,
    "paperFollowRequestId" | "opportunityVersionId" | "setupSnapshot"
  >,
  entryInput: PaperJournalEntry
): PaperJournalEntry {
  const id = requireNonEmptyText(
    entryInput.id,
    "journal id"
  );
  const paperFollowRequestId = requireNonEmptyText(
    entryInput.paperFollowRequestId,
    "journal paperFollowRequestId"
  );
  const opportunityVersionId = requireNonEmptyText(
    entryInput.opportunityVersionId,
    "journal opportunityVersionId"
  );

  if (
    paperFollowRequestId !== context.paperFollowRequestId
  ) {
    throw new TypeError(
      "Paper journal entry must match the paper trade context request."
    );
  }

  if (
    opportunityVersionId !== context.opportunityVersionId
  ) {
    throw new TypeError(
      "Paper journal entry must match the paper trade context opportunity version."
    );
  }

  const createdAt = requireIso8601Timestamp(
    entryInput.createdAt,
    "journal createdAt"
  );

  if (
    iso8601TimestampMs(
      createdAt,
      "journal createdAt"
    ) <
    iso8601TimestampMs(
      context.setupSnapshot.capturedAt,
      "setupSnapshot.capturedAt"
    )
  ) {
    throw new TypeError(
      "Paper journal entry cannot predate the setup snapshot."
    );
  }

  return Object.freeze({
    id,
    paperFollowRequestId,
    opportunityVersionId,
    kind: requireJournalKind(entryInput.kind),
    note: normalizeJournalNote(entryInput.note),
    createdAt
  });
}

function normalizeJournal(
  context: Pick<
    PaperTradeContext,
    "paperFollowRequestId" | "opportunityVersionId" | "setupSnapshot"
  >,
  entries: readonly PaperJournalEntry[]
): readonly PaperJournalEntry[] {
  const seenIds = new Set<string>();
  const normalized: PaperJournalEntry[] = [];
  let previousCreatedAtMs: number | null = null;

  for (const entryInput of entries) {
    const entry = normalizeJournalEntry(
      context,
      entryInput
    );

    if (seenIds.has(entry.id)) {
      throw new TypeError(
        "Paper journal entry ids must be unique within the paper trade context."
      );
    }
    seenIds.add(entry.id);

    const createdAtMs = iso8601TimestampMs(
      entry.createdAt,
      "journal createdAt"
    );
    if (
      previousCreatedAtMs !== null &&
      createdAtMs < previousCreatedAtMs
    ) {
      throw new TypeError(
        "Paper journal entries must be in chronological order."
      );
    }

    previousCreatedAtMs = createdAtMs;
    normalized.push(entry);
  }

  return Object.freeze(normalized);
}

export function createPaperTradeContext(
  requestInput: PaperFollowRequest
): PaperTradeContext {
  const request =
    validatePaperFollowRequest(requestInput);
  const setupSnapshot =
    requireSetupSnapshot(request);

  return Object.freeze({
    userId: request.userId,
    paperFollowRequestId: request.id,
    opportunityVersionId:
      request.opportunityVersionId,
    setupSnapshot,
    journal: Object.freeze([])
  });
}

export function createPaperJournalEntry(
  contextInput: PaperTradeContext,
  input: CreatePaperJournalEntryInput
): PaperJournalEntry {
  const context = validatePaperTradeContext(
    contextInput
  );

  return normalizeJournalEntry(context, {
    id: input.id,
    paperFollowRequestId:
      context.paperFollowRequestId,
    opportunityVersionId:
      context.opportunityVersionId,
    kind: input.kind,
    note: input.note,
    createdAt: input.createdAt
  });
}

export function appendPaperJournalEntry(
  contextInput: PaperTradeContext,
  input: CreatePaperJournalEntryInput
): PaperTradeContext {
  const context = validatePaperTradeContext(
    contextInput
  );
  const entry = createPaperJournalEntry(
    context,
    input
  );

  if (
    context.journal.some(
      (current) => current.id === entry.id
    )
  ) {
    throw new TypeError(
      "Paper journal entry id must be unique within the paper trade context."
    );
  }

  const previous = context.journal.at(-1);
  if (
    previous !== undefined &&
    iso8601TimestampMs(
      entry.createdAt,
      "journal createdAt"
    ) <
      iso8601TimestampMs(
        previous.createdAt,
        "previous journal createdAt"
      )
  ) {
    throw new TypeError(
      "Paper journal entries must be appended in chronological order."
    );
  }

  return Object.freeze({
    ...context,
    journal: Object.freeze([
      ...context.journal,
      entry
    ])
  });
}

export function validatePaperTradeContext(
  contextInput: PaperTradeContext
): PaperTradeContext {
  const userId = requireNonEmptyText(
    contextInput.userId,
    "context userId"
  );
  const paperFollowRequestId =
    requireNonEmptyText(
      contextInput.paperFollowRequestId,
      "context paperFollowRequestId"
    );
  const opportunityVersionId =
    requireNonEmptyText(
      contextInput.opportunityVersionId,
      "context opportunityVersionId"
    );
  const setupSnapshot =
    contextInput.setupSnapshot;

  if (
    setupSnapshot.opportunityVersionId !==
    opportunityVersionId
  ) {
    throw new TypeError(
      "Paper trade context setup snapshot must match the context opportunity version."
    );
  }

  const base = {
    userId,
    paperFollowRequestId,
    opportunityVersionId,
    setupSnapshot
  };

  return Object.freeze({
    ...base,
    journal: normalizeJournal(
      base,
      contextInput.journal
    )
  });
}

export function validatePaperTradeContextForRequest(
  contextInput: PaperTradeContext,
  requestInput: PaperFollowRequest
): PaperTradeContext {
  const context =
    validatePaperTradeContext(contextInput);
  const request =
    validatePaperFollowRequest(requestInput);
  const requestSnapshot =
    requireSetupSnapshot(request);

  if (
    context.userId !== request.userId ||
    context.paperFollowRequestId !== request.id ||
    context.opportunityVersionId !==
      request.opportunityVersionId
  ) {
    throw new TypeError(
      "Paper trade context identity must match the paper follow request."
    );
  }

  if (
    !samePaperSetupSnapshot(
      context.setupSnapshot,
      requestSnapshot
    )
  ) {
    throw new TypeError(
      "Paper trade context setup snapshot must match the paper follow request snapshot."
    );
  }

  return context;
}
