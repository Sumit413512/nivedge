import {
  parseBrokerDerivativePaperPosition,
  type BrokerDerivativePaperClosedPosition
} from "./broker-derivative-paper-positions";

export interface BrokerDerivativePaperJournalNote {
  readonly id: string;
  readonly kind: "review_note";
  readonly note: string;
  readonly createdAt: string;
}

export interface BrokerDerivativePaperJournalEntry {
  readonly id: string;
  readonly positionId: string;
  readonly archivedAt: string;
  readonly position: BrokerDerivativePaperClosedPosition;
  readonly notes: readonly BrokerDerivativePaperJournalNote[];
}

const storageKey = "nivedge.broker-derivative-paper-journal.v1";
export const brokerDerivativePaperJournalEntryLimit = 100;
export const brokerDerivativePaperJournalNoteLimit = 40;
const storageByteLimit = 768_000;
const noteByteLimit = 2_000;

export const brokerDerivativePaperJournalChangedEventName =
  "nivedge:broker-derivative-paper-journal-changed";

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function journalId(positionId: string) {
  return "broker-derivative-journal:" + positionId;
}

function validNote(value: unknown): BrokerDerivativePaperJournalNote | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "createdAt,id,kind,note" ||
      typeof raw.id !== "string" ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(raw.id) ||
      raw.kind !== "review_note" ||
      typeof raw.note !== "string" ||
      raw.note !== raw.note.trim() ||
      !raw.note ||
      new TextEncoder().encode(raw.note).byteLength > noteByteLimit ||
      !validTimestamp(raw.createdAt)) {
    return null;
  }
  return Object.freeze({
    id: raw.id,
    kind: "review_note",
    note: raw.note,
    createdAt: new Date(raw.createdAt).toISOString()
  });
}

export function parseBrokerDerivativePaperJournalEntry(value: unknown): BrokerDerivativePaperJournalEntry | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "archivedAt,id,notes,position,positionId" ||
      typeof raw.id !== "string" ||
      typeof raw.positionId !== "string" ||
      !validTimestamp(raw.archivedAt) ||
      !Array.isArray(raw.notes) ||
      raw.notes.length > brokerDerivativePaperJournalNoteLimit) {
    return null;
  }
  const position = parseBrokerDerivativePaperPosition(raw.position);
  if (!position || position.status !== "closed" ||
      raw.positionId !== position.id ||
      raw.id !== journalId(position.id) ||
      Date.parse(raw.archivedAt) < Date.parse(position.closedAt)) {
    return null;
  }
  const notes = raw.notes.map(validNote);
  if (notes.some(note => note === null) ||
      notes.some(note => Date.parse(note!.createdAt) < Date.parse(raw.archivedAt as string))) {
    return null;
  }
  const noteIds = new Set(notes.map(note => note!.id));
  if (noteIds.size !== notes.length) return null;
  return Object.freeze({
    id: raw.id,
    positionId: position.id,
    archivedAt: new Date(raw.archivedAt).toISOString(),
    position,
    notes: Object.freeze(notes as BrokerDerivativePaperJournalNote[])
  });
}

export function readBrokerDerivativePaperJournal(): BrokerDerivativePaperJournalEntry[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw || new TextEncoder().encode(raw).byteLength > storageByteLimit) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(parsed)) return [];
  const valid = parsed.slice(0, brokerDerivativePaperJournalEntryLimit).map(parseBrokerDerivativePaperJournalEntry)
    .filter((entry): entry is BrokerDerivativePaperJournalEntry => entry !== null);
  return [...new Map(valid.map(entry => [entry.id, entry])).values()]
    .sort((a, b) => Date.parse(b.archivedAt) - Date.parse(a.archivedAt));
}

function writeJournal(entries: readonly BrokerDerivativePaperJournalEntry[]) {
  if (entries.length > brokerDerivativePaperJournalEntryLimit) {
    throw new RangeError("Browser derivative review journal capacity reached.");
  }
  const encoded = JSON.stringify(entries);
  if (new TextEncoder().encode(encoded).byteLength > storageByteLimit) {
    throw new RangeError("Browser derivative review journal storage limit reached.");
  }
  localStorage.setItem(storageKey, encoded);
}

export function replaceBrokerDerivativePaperJournal(
  entriesInput: readonly unknown[]
): BrokerDerivativePaperJournalEntry[] {
  if (!Array.isArray(entriesInput) ||
      entriesInput.length > brokerDerivativePaperJournalEntryLimit) {
    throw new RangeError("Browser derivative review journal capacity reached.");
  }
  const parsed = entriesInput.map(parseBrokerDerivativePaperJournalEntry);
  if (parsed.some(entry => entry === null)) {
    throw new TypeError("Browser derivative review journal contains an invalid record.");
  }
  const entries = parsed as BrokerDerivativePaperJournalEntry[];
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new TypeError("Browser derivative review journal contains duplicate identities.");
  }
  const sorted = [...entries].sort(
    (a, b) => Date.parse(b.archivedAt) - Date.parse(a.archivedAt)
  );
  writeJournal(sorted);
  return sorted;
}

export function archiveBrokerDerivativePaperPosition(
  positionInput: BrokerDerivativePaperClosedPosition,
  nowMs = Date.now()
): {
  readonly status: "archived" | "already_archived";
  readonly entry: BrokerDerivativePaperJournalEntry;
  readonly entries: BrokerDerivativePaperJournalEntry[];
} {
  const position = parseBrokerDerivativePaperPosition(positionInput);
  if (!position || position.status !== "closed") {
    throw new TypeError("Only a valid closed broker derivative paper position can be archived.");
  }
  if (!Number.isFinite(nowMs) || nowMs < Date.parse(position.closedAt)) {
    throw new RangeError("Derivative review archive time cannot predate the simulated close.");
  }
  const archivedAt = new Date(nowMs).toISOString();
  const existing = readBrokerDerivativePaperJournal();
  const id = journalId(position.id);
  const prior = existing.find(entry => entry.id === id);
  if (prior) {
    if (JSON.stringify(prior.position) !== JSON.stringify(position)) {
      throw new TypeError("Archived derivative position identity conflicts with the validated closed result.");
    }
    return { status: "already_archived", entry: prior, entries: existing };
  }
  if (existing.length >= brokerDerivativePaperJournalEntryLimit) {
    throw new RangeError("Browser derivative review journal capacity reached.");
  }
  const entry: BrokerDerivativePaperJournalEntry = Object.freeze({
    id,
    positionId: position.id,
    archivedAt,
    position,
    notes: Object.freeze([])
  });
  const entries = [entry, ...existing];
  writeJournal(entries);
  return { status: "archived", entry, entries };
}

export function appendBrokerDerivativePaperJournalNote(
  journalEntryId: string,
  noteId: string,
  noteInput: string,
  nowMs = Date.now()
): {
  readonly status: "appended" | "already_applied";
  readonly entry: BrokerDerivativePaperJournalEntry;
  readonly entries: BrokerDerivativePaperJournalEntry[];
} {
  if (typeof journalEntryId !== "string" || !journalEntryId.startsWith("broker-derivative-journal:") ||
      typeof noteId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(noteId) ||
      typeof noteInput !== "string") {
    throw new TypeError("Invalid derivative review note identity.");
  }
  const note = noteInput.trim();
  if (!note || new TextEncoder().encode(note).byteLength > noteByteLimit) {
    throw new RangeError("Derivative review note must contain between 1 and 2000 UTF-8 bytes.");
  }
  const entries = readBrokerDerivativePaperJournal();
  const index = entries.findIndex(entry => entry.id === journalEntryId);
  if (index < 0) throw new RangeError("Derivative review journal entry was not found.");
  const target = entries[index];
  if (!Number.isFinite(nowMs) || nowMs < Date.parse(target.archivedAt)) {
    throw new RangeError("Derivative review note time cannot predate the archive.");
  }
  const duplicate = target.notes.find(item => item.id === noteId);
  if (duplicate) {
    if (duplicate.note !== note) {
      throw new TypeError("Derivative review note id was already used with different content.");
    }
    return { status: "already_applied", entry: target, entries };
  }
  if (target.notes.length >= brokerDerivativePaperJournalNoteLimit) {
    throw new RangeError("Derivative review note limit reached for this position.");
  }
  const nextNote: BrokerDerivativePaperJournalNote = Object.freeze({
    id: noteId,
    kind: "review_note",
    note,
    createdAt: new Date(nowMs).toISOString()
  });
  const nextEntry: BrokerDerivativePaperJournalEntry = Object.freeze({
    ...target,
    notes: Object.freeze([...target.notes, nextNote])
  });
  const next = entries.map(entry => entry.id === journalEntryId ? nextEntry : entry);
  writeJournal(next);
  return { status: "appended", entry: nextEntry, entries: next };
}
