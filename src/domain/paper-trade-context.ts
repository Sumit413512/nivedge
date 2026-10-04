import {
  createCanonicalInstrumentRef,
  type CanonicalInstrumentRef
} from "./broker";
import {
  executionModes,
  type ExecutionMode
} from "./evidence";
import type {
  OpportunityDirection,
  OpportunityVersionRef
} from "./opportunity";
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

export interface PaperSetupSnapshot {
  readonly paperFollowRequestId: string;
  readonly userId: string;
  readonly opportunityId: string;
  readonly opportunityVersionId: string;
  readonly opportunityVersionNumber: number;
  readonly expertProfileId: string;
  readonly instrument: CanonicalInstrumentRef;
  readonly direction: Exclude<OpportunityDirection, "neutral">;
  readonly sourceExecutionMode: ExecutionMode;
  readonly sourceStatus: "published";
  readonly publishedAt?: string;
  readonly validUntil?: string;
  readonly capturedAt: string;
  readonly sourceLabel?: string;
}

export interface CreatePaperSetupSnapshotInput {
  readonly request: PaperFollowRequest;
  readonly opportunity: OpportunityVersionRef;
  readonly capturedAt: string;
  readonly sourceLabel?: string;
}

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
  readonly setup: PaperSetupSnapshot;
  readonly journal: readonly PaperJournalEntry[];
}

function requirePositiveSafeInteger(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a positive safe integer.`
    );
  }
  return value;
}

function requireExecutionMode(
  value: ExecutionMode
): ExecutionMode {
  if (!(executionModes as readonly string[]).includes(value)) {
    throw new TypeError(
      "opportunity.executionMode is not supported."
    );
  }
  return value;
}

function requireJournalKind(
  value: PaperJournalKind
): PaperJournalKind {
  if (!(paperJournalKinds as readonly string[]).includes(value)) {
    throw new TypeError("journal kind is not supported.");
  }
  return value;
}

function optionalText(
  value: string | undefined,
  name: string
): string | undefined {
  return value === undefined
    ? undefined
    : requireNonEmptyText(value, name);
}

function sameInstrument(
  left: CanonicalInstrumentRef,
  right: CanonicalInstrumentRef
): boolean {
  return (
    left.market === right.market &&
    left.symbol === right.symbol &&
    left.instrumentId === right.instrumentId &&
    left.brokerInstrumentId ===
      right.brokerInstrumentId
  );
}

function requestDirection(
  request: PaperFollowRequest
): Exclude<OpportunityDirection, "neutral"> {
  return request.orderDraft.side === "buy"
    ? "long"
    : "short";
}

function requirePublishedOpportunityTiming(
  opportunity: OpportunityVersionRef,
  capturedAt: string,
  requestCreatedAt: string
): {
  readonly publishedAt?: string;
  readonly validUntil?: string;
} {
  const capturedAtMs = iso8601TimestampMs(
    capturedAt,
    "capturedAt"
  );
  const requestCreatedAtMs = iso8601TimestampMs(
    requestCreatedAt,
    "request.createdAt"
  );

  if (capturedAtMs > requestCreatedAtMs) {
    throw new TypeError(
      "Paper setup snapshot capturedAt cannot be later than request.createdAt."
    );
  }

  let publishedAt: string | undefined;
  if (opportunity.publishedAt !== undefined) {
    publishedAt = requireIso8601Timestamp(
      opportunity.publishedAt,
      "opportunity.publishedAt"
    );
    const publishedAtMs = iso8601TimestampMs(
      publishedAt,
      "opportunity.publishedAt"
    );
    if (
      capturedAtMs < publishedAtMs ||
      requestCreatedAtMs < publishedAtMs
    ) {
      throw new TypeError(
        "Paper setup snapshot and request cannot predate opportunity publication."
      );
    }
  }

  let validUntil: string | undefined;
  if (opportunity.validUntil !== undefined) {
    validUntil = requireIso8601Timestamp(
      opportunity.validUntil,
      "opportunity.validUntil"
    );
    const validUntilMs = iso8601TimestampMs(
      validUntil,
      "opportunity.validUntil"
    );
    if (
      capturedAtMs >= validUntilMs ||
      requestCreatedAtMs >= validUntilMs
    ) {
      throw new TypeError(
        "Paper setup snapshot and request must occur before opportunity.validUntil."
      );
    }
  }

  return {
    ...(publishedAt === undefined ? {} : { publishedAt }),
    ...(validUntil === undefined ? {} : { validUntil })
  };
}

export function createPaperSetupSnapshot(
  input: CreatePaperSetupSnapshotInput
): PaperSetupSnapshot {
  const request = validatePaperFollowRequest(
    input.request
  );
  const opportunity = input.opportunity;

  if (opportunity.status !== "published") {
    throw new TypeError(
      "Paper setup snapshot requires a published opportunity version."
    );
  }

  const opportunityId = requireNonEmptyText(
    opportunity.opportunityId,
    "opportunity.opportunityId"
  );
  const opportunityVersionId = requireNonEmptyText(
    opportunity.versionId,
    "opportunity.versionId"
  );
  const expertProfileId = requireNonEmptyText(
    opportunity.expertProfileId,
    "opportunity.expertProfileId"
  );
  const opportunityVersionNumber =
    requirePositiveSafeInteger(
      opportunity.versionNumber,
      "opportunity.versionNumber"
    );
  const instrument = createCanonicalInstrumentRef(
    opportunity.instrument
  );
  const expectedDirection = requestDirection(request);

  if (opportunity.direction !== expectedDirection) {
    throw new TypeError(
      "Paper setup snapshot direction must match the paper request order side."
    );
  }
  if (
    opportunityVersionId !==
    request.opportunityVersionId
  ) {
    throw new TypeError(
      "Paper setup snapshot opportunityVersionId must match the paper request."
    );
  }
  if (
    !sameInstrument(
      instrument,
      request.orderDraft.instrument
    )
  ) {
    throw new TypeError(
      "Paper setup snapshot instrument must match the paper request instrument."
    );
  }

  const capturedAt = requireIso8601Timestamp(
    input.capturedAt,
    "capturedAt"
  );
  const timing = requirePublishedOpportunityTiming(
    opportunity,
    capturedAt,
    request.createdAt
  );
  const sourceLabel = optionalText(
    input.sourceLabel,
    "sourceLabel"
  );

  return Object.freeze({
    paperFollowRequestId: request.id,
    userId: request.userId,
    opportunityId,
    opportunityVersionId,
    opportunityVersionNumber,
    expertProfileId,
    instrument,
    direction: expectedDirection,
    sourceExecutionMode: requireExecutionMode(
      opportunity.executionMode
    ),
    sourceStatus: "published",
    ...timing,
    capturedAt,
    ...(sourceLabel === undefined
      ? {}
      : { sourceLabel })
  });
}

export function validatePaperSetupSnapshotForRequest(
  snapshotInput: PaperSetupSnapshot,
  requestInput: PaperFollowRequest
): PaperSetupSnapshot {
  const request = validatePaperFollowRequest(
    requestInput
  );

  return createPaperSetupSnapshot({
    request,
    opportunity: {
      opportunityId: snapshotInput.opportunityId,
      versionId: snapshotInput.opportunityVersionId,
      versionNumber:
        snapshotInput.opportunityVersionNumber,
      status: snapshotInput.sourceStatus,
      expertProfileId: snapshotInput.expertProfileId,
      instrument: snapshotInput.instrument,
      direction: snapshotInput.direction,
      executionMode: snapshotInput.sourceExecutionMode,
      publishedAt: snapshotInput.publishedAt,
      validUntil: snapshotInput.validUntil
    },
    capturedAt: snapshotInput.capturedAt,
    sourceLabel: snapshotInput.sourceLabel
  });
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

export function createPaperJournalEntry(
  setupInput: PaperSetupSnapshot,
  input: CreatePaperJournalEntryInput
): PaperJournalEntry {
  const setup = Object.freeze({
    ...setupInput
  }) as PaperSetupSnapshot;
  const createdAt = requireIso8601Timestamp(
    input.createdAt,
    "journal createdAt"
  );

  if (
    iso8601TimestampMs(
      createdAt,
      "journal createdAt"
    ) <
    iso8601TimestampMs(
      setup.capturedAt,
      "setup.capturedAt"
    )
  ) {
    throw new TypeError(
      "Paper journal entry cannot predate the setup snapshot."
    );
  }

  return Object.freeze({
    id: requireNonEmptyText(
      input.id,
      "journal id"
    ),
    paperFollowRequestId:
      setup.paperFollowRequestId,
    opportunityVersionId:
      setup.opportunityVersionId,
    kind: requireJournalKind(input.kind),
    note: normalizeJournalNote(input.note),
    createdAt
  });
}

export function createPaperTradeContext(
  setupInput: PaperSetupSnapshot
): PaperTradeContext {
  return Object.freeze({
    setup: Object.freeze({ ...setupInput }),
    journal: Object.freeze([])
  });
}

export function appendPaperJournalEntry(
  contextInput: PaperTradeContext,
  input: CreatePaperJournalEntryInput
): PaperTradeContext {
  const setup = contextInput.setup;
  const current = [...contextInput.journal];

  if (
    current.some(
      (entry) => entry.id === input.id.trim()
    )
  ) {
    throw new TypeError(
      "Paper journal entry id must be unique within the paper trade context."
    );
  }

  const entry = createPaperJournalEntry(
    setup,
    input
  );
  const previous = current.at(-1);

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
    setup: Object.freeze({ ...setup }),
    journal: Object.freeze([
      ...current.map((item) =>
        Object.freeze({ ...item })
      ),
      entry
    ])
  });
}
