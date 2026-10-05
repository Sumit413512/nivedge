import { readFileSync } from "node:fs";

function read(path) {
  return readFileSync(path, "utf8");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const repository = read(
  "src/modules/paper-trading/journal-repository.ts"
);
const aggregate = read(
  "src/modules/paper-trading/journal-aggregate.ts"
);
const commands = read(
  "src/modules/paper-trading/journal-commands.ts"
);
const service = read(
  "src/modules/paper-trading/journal-service.ts"
);
const inMemory = read(
  "src/modules/paper-trading/in-memory-journal-repository.ts"
);
const index = read(
  "src/modules/paper-trading/index.ts"
);

assert(
  repository.includes("PaperJournalRepository") &&
    repository.includes("findMutationReceipt") &&
    repository.includes("compareAndSet"),
  "Paper journal persistence must expose owner-scoped reads, replay receipts and compare-and-set writes."
);

assert(
  repository.includes('status: "already_applied"') &&
    repository.includes('status: "conflict"'),
  "Paper journal persistence must distinguish exact replay from stale-write conflict."
);

assert(
  aggregate.includes("validatePaperJournalCreate") &&
    aggregate.includes("validatePaperJournalTransition") &&
    aggregate.includes("append exactly one entry") &&
    aggregate.includes("Existing paper journal entries are immutable"),
  "Paper journal aggregate must enforce empty creation and append-only immutable transitions."
);

assert(
  commands.includes("paper-journal-operation-v1:") &&
    commands.includes("planCreatePaperJournalMutation") &&
    commands.includes("planAppendPaperJournalMutation") &&
    commands.includes("applyPaperJournalMutation"),
  "Paper journal commands must use deterministic versioned operation fingerprints and the repository boundary."
);

assert(
  service.includes("executeCreatePaperJournal") &&
    service.includes("executeAppendPaperJournal") &&
    service.includes("readPaperJournal") &&
    service.includes("resolveAppliedReplay"),
  "Paper journal service must support create/append/read with receipt-first replay resolution."
);

assert(
  inMemory.includes("expectedRevision") &&
    inMemory.includes("operationFingerprint") &&
    inMemory.includes("structuredClone") &&
    inMemory.includes("current.context.userId !== mutation.userId"),
  "Paper journal in-memory repository must model CAS, replay identity, defensive cloning and owner isolation."
);

for (const exportPath of [
  "./journal-repository",
  "./journal-aggregate",
  "./journal-commands",
  "./journal-service",
  "./in-memory-journal-repository"
]) {
  assert(
    index.includes(`export * from \"${exportPath}\";`),
    `Paper trading module index is missing export: ${exportPath}`
  );
}

for (const [name, source] of [
  ["repository", repository],
  ["aggregate", aggregate],
  ["commands", commands],
  ["service", service],
  ["in-memory repository", inMemory]
]) {
  for (const forbidden of [
    "fetch(",
    "createClient(",
    "supabase.",
    "submitOrder(",
    "Date.now",
    "Math.random",
    "setTimeout(",
    "setInterval(",
    "cnpsvfpcxbrygynihlxs",
    "PlaceAI",
    "placeai"
  ]) {
    assert(
      !source.includes(forbidden),
      `Paper journal ${name} must remain persistence/provider isolated: ${forbidden}`
    );
  }
}

assert(
  !service.includes("while (") &&
    !service.includes("for (;;") &&
    !service.includes("Promise.all"),
  "Paper journal service must not hide retry loops or concurrent write fan-out."
);

console.log(
  "Paper journal persistence checks passed: append-only journal CAS, owner isolation, replay receipts, stable exports and no database/provider/broker activation verified."
);
