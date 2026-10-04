import {
  validatePaperTradeContext,
  type PaperTradeContext,
  type PaperJournalEntry
} from "../../domain/paper-trade-context";
import { samePaperSetupSnapshot } from "../../domain/paper-setup-snapshot";

export interface ValidatedPaperJournalState {
  readonly context: PaperTradeContext;
}

function sameJournalEntry(
  left: PaperJournalEntry,
  right: PaperJournalEntry
): boolean {
  return (
    left.id === right.id &&
    left.paperFollowRequestId === right.paperFollowRequestId &&
    left.opportunityVersionId === right.opportunityVersionId &&
    left.kind === right.kind &&
    left.note === right.note &&
    left.createdAt === right.createdAt
  );
}

function requireContextIdentityStable(
  current: PaperTradeContext,
  next: PaperTradeContext
): void {
  if (
    current.userId !== next.userId ||
    current.paperFollowRequestId !==
      next.paperFollowRequestId ||
    current.opportunityVersionId !==
      next.opportunityVersionId ||
    !samePaperSetupSnapshot(
      current.setupSnapshot,
      next.setupSnapshot
    )
  ) {
    throw new TypeError(
      "Paper journal context identity and setup snapshot are immutable after creation."
    );
  }
}

export function validatePaperJournalState(
  contextInput: PaperTradeContext
): ValidatedPaperJournalState {
  return {
    context: validatePaperTradeContext(contextInput)
  };
}

export function validatePaperJournalCreate(
  nextInput: ValidatedPaperJournalState
): void {
  const next = validatePaperJournalState(
    nextInput.context
  );

  if (next.context.journal.length !== 0) {
    throw new TypeError(
      "A new paper journal aggregate must begin with an empty journal."
    );
  }
}

export function validatePaperJournalTransition(
  currentInput: ValidatedPaperJournalState,
  nextInput: ValidatedPaperJournalState
): void {
  const current = validatePaperJournalState(
    currentInput.context
  );
  const next = validatePaperJournalState(
    nextInput.context
  );

  requireContextIdentityStable(
    current.context,
    next.context
  );

  if (
    next.context.journal.length !==
    current.context.journal.length + 1
  ) {
    throw new TypeError(
      "Paper journal transitions must append exactly one entry."
    );
  }

  for (
    let index = 0;
    index < current.context.journal.length;
    index += 1
  ) {
    if (
      !sameJournalEntry(
        current.context.journal[index],
        next.context.journal[index]
      )
    ) {
      throw new TypeError(
        "Existing paper journal entries are immutable."
      );
    }
  }
}
