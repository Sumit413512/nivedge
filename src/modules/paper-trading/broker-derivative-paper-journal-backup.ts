import {
  brokerDerivativePaperJournalEntryLimit,
  brokerDerivativePaperJournalNoteLimit,
  parseBrokerDerivativePaperJournalEntry,
  readBrokerDerivativePaperJournal,
  replaceBrokerDerivativePaperJournal,
  type BrokerDerivativePaperJournalEntry,
  type BrokerDerivativePaperJournalNote
} from "./broker-derivative-paper-journal";

export const brokerDerivativePaperJournalBackupFormat =
  "nivedge-broker-derivative-paper-journal-backup";
export const brokerDerivativePaperJournalBackupVersion = 1;
export const brokerDerivativePaperJournalBackupByteLimit = 1_000_000;

export interface BrokerDerivativePaperJournalBackup {
  readonly format: typeof brokerDerivativePaperJournalBackupFormat;
  readonly version: typeof brokerDerivativePaperJournalBackupVersion;
  readonly exportedAt: string;
  readonly entries: readonly BrokerDerivativePaperJournalEntry[];
}

export interface BrokerDerivativePaperJournalImportResult {
  readonly addedEntries: number;
  readonly mergedNotes: number;
  readonly unchangedEntries: number;
  readonly entries: BrokerDerivativePaperJournalEntry[];
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\\d{2}:\\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function byteLength(value: string) {
  return new TextEncoder().encode(value).byteLength;
}

function parseBackup(serialized: string): BrokerDerivativePaperJournalBackup {
  if (typeof serialized !== "string" ||
      byteLength(serialized) > brokerDerivativePaperJournalBackupByteLimit) {
    throw new RangeError("Derivative review backup is outside the supported size limit.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized);
  } catch {
    throw new TypeError("Derivative review backup is not valid JSON.");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new TypeError("Derivative review backup must be a JSON object.");
  }
  const raw = parsed as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "entries,exportedAt,format,version" ||
      raw.format !== brokerDerivativePaperJournalBackupFormat ||
      raw.version !== brokerDerivativePaperJournalBackupVersion ||
      !validTimestamp(raw.exportedAt) ||
      !Array.isArray(raw.entries) ||
      raw.entries.length > brokerDerivativePaperJournalEntryLimit) {
    throw new TypeError("Derivative review backup format is not supported.");
  }
  const entries = raw.entries.map(parseBrokerDerivativePaperJournalEntry);
  if (entries.some(entry => entry === null)) {
    throw new TypeError("Derivative review backup contains an invalid or tampered journal record.");
  }
  const validEntries = entries as BrokerDerivativePaperJournalEntry[];
  if (new Set(validEntries.map(entry => entry.id)).size !== validEntries.length) {
    throw new TypeError("Derivative review backup contains duplicate journal identities.");
  }
  return Object.freeze({
    format: brokerDerivativePaperJournalBackupFormat,
    version: brokerDerivativePaperJournalBackupVersion,
    exportedAt: new Date(raw.exportedAt).toISOString(),
    entries: Object.freeze(validEntries)
  });
}

function samePosition(
  left: BrokerDerivativePaperJournalEntry,
  right: BrokerDerivativePaperJournalEntry
) {
  return JSON.stringify(left.position) === JSON.stringify(right.position) &&
    left.positionId === right.positionId;
}

function mergeNotes(
  current: readonly BrokerDerivativePaperJournalNote[],
  incoming: readonly BrokerDerivativePaperJournalNote[]
): { notes: BrokerDerivativePaperJournalNote[]; added: number } {
  const byId = new Map(current.map(note => [note.id, note] as const));
  let added = 0;
  for (const note of incoming) {
    const prior = byId.get(note.id);
    if (prior) {
      if (JSON.stringify(prior) !== JSON.stringify(note)) {
        throw new TypeError("Derivative review backup reuses a note identity with conflicting content.");
      }
      continue;
    }
    byId.set(note.id, note);
    added += 1;
  }
  const notes = [...byId.values()]
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  if (notes.length > brokerDerivativePaperJournalNoteLimit) {
    throw new RangeError("Merged derivative review notes exceed the per-position limit.");
  }
  return { notes, added };
}

export function createBrokerDerivativePaperJournalBackup(
  nowMs = Date.now()
): string {
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new RangeError("Derivative review backup time is invalid.");
  }
  const backup: BrokerDerivativePaperJournalBackup = {
    format: brokerDerivativePaperJournalBackupFormat,
    version: brokerDerivativePaperJournalBackupVersion,
    exportedAt: new Date(nowMs).toISOString(),
    entries: readBrokerDerivativePaperJournal()
  };
  const serialized = JSON.stringify(backup, null, 2);
  if (byteLength(serialized) > brokerDerivativePaperJournalBackupByteLimit) {
    throw new RangeError("Derivative review backup is outside the supported size limit.");
  }
  return serialized;
}

export function importBrokerDerivativePaperJournalBackup(
  serialized: string
): BrokerDerivativePaperJournalImportResult {
  const backup = parseBackup(serialized);
  const current = readBrokerDerivativePaperJournal();
  const byId = new Map(current.map(entry => [entry.id, entry] as const));
  let addedEntries = 0;
  let mergedNotes = 0;
  let unchangedEntries = 0;

  for (const incoming of backup.entries) {
    const prior = byId.get(incoming.id);
    if (!prior) {
      byId.set(incoming.id, incoming);
      addedEntries += 1;
      continue;
    }
    if (!samePosition(prior, incoming)) {
      throw new TypeError("Derivative review backup conflicts with an existing validated position identity.");
    }
    const merged = mergeNotes(prior.notes, incoming.notes);
    mergedNotes += merged.added;
    if (merged.added === 0) unchangedEntries += 1;
    const archivedAt = Date.parse(prior.archivedAt) <= Date.parse(incoming.archivedAt)
      ? prior.archivedAt
      : incoming.archivedAt;
    byId.set(prior.id, Object.freeze({
      ...prior,
      archivedAt,
      notes: Object.freeze(merged.notes)
    }));
  }

  const mergedEntries = [...byId.values()];
  if (mergedEntries.length > brokerDerivativePaperJournalEntryLimit) {
    throw new RangeError("Restored derivative review journal exceeds the supported entry limit.");
  }
  const entries = replaceBrokerDerivativePaperJournal(mergedEntries);
  return { addedEntries, mergedNotes, unchangedEntries, entries };
}
