import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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
  assert(expectedMessage.test(thrown.message), `Unexpected TypeError message: ${thrown.message}`);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-execution-lifecycle-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/execution.ts",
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
    `Execution lifecycle test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    confirmExecutionIntent,
    consumeExecutionConfirmationForSubmission,
    createExecutionIntent,
    prepareExecutionIntentForConfirmation,
    reviseExecutionIntentOrderDraft
  } = require(join(tempDir, "execution.js"));

  const marketOrder = {
    instrument: {
      market: "NSE",
      symbol: " INFY ",
      instrumentId: " NSE_EQ|INE009A01021 "
    },
    side: "buy",
    quantity: 10,
    orderType: "market",
    productType: "delivery",
    validity: "day"
  };

  const created = createExecutionIntent({
    id: " intent-001 ",
    userId: " user-001 ",
    brokerConnectionId: " broker-001 ",
    opportunityVersionId: " opp-v1 ",
    orderDraft: marketOrder,
    createdAt: "2026-09-28T10:00:00+05:30",
    expiresAt: "2026-09-28T10:15:00+05:30"
  });

  assert(created.id === "intent-001", "Intent ID should be normalized.");
  assert(created.userId === "user-001", "User ID should be normalized.");
  assert(created.status === "draft", "New execution intent must start in draft.");
  assert(created.orderDraftVersion === 1, "New execution intent must start at order draft version 1.");
  assert(created.orderDraft.instrument.symbol === "INFY", "Order draft must be canonicalized on intent creation.");

  assertTypeError(
    () =>
      createExecutionIntent({
        id: "intent-002",
        userId: "user-001",
        brokerConnectionId: "broker-001",
        opportunityVersionId: "opp-v1",
        orderDraft: marketOrder,
        createdAt: "2026-09-28T10:00:00+05:30",
        expiresAt: "2026-09-28T10:00:00+05:30"
      }),
    /expiresAt must be later than createdAt/
  );

  assertTypeError(
    () =>
      createExecutionIntent({
        id: "   ",
        userId: "user-001",
        brokerConnectionId: "broker-001",
        opportunityVersionId: "opp-v1",
        orderDraft: marketOrder,
        createdAt: "2026-09-28T10:00:00+05:30",
        expiresAt: "2026-09-28T10:15:00+05:30"
      }),
    /id is required/
  );

  const awaiting = prepareExecutionIntentForConfirmation(
    created,
    "2026-09-28T10:01:00+05:30"
  );
  assert(
    awaiting.status === "awaiting_confirmation",
    "Draft should move to awaiting_confirmation for review."
  );

  assertTypeError(
    () =>
      prepareExecutionIntentForConfirmation(
        created,
        "2026-09-28T10:15:00+05:30"
      ),
    /preparedAt must be earlier than intent\.expiresAt/
  );

  const revised = reviseExecutionIntentOrderDraft(
    awaiting,
    {
      ...marketOrder,
      orderType: "limit",
      limitPrice: 1500
    },
    "2026-09-28T10:02:00+05:30"
  );
  assert(revised.status === "draft", "Editing an order must return the intent to draft.");
  assert(revised.orderDraftVersion === 2, "Editing an order must increment the draft version.");
  assert(revised.orderDraft.limitPrice === 1500, "Revised draft should retain validated limit price.");

  const reviewedV2 = prepareExecutionIntentForConfirmation(
    revised,
    "2026-09-28T10:03:00+05:30"
  );

  assertTypeError(
    () =>
      confirmExecutionIntent(reviewedV2, {
        id: "confirmation-001",
        userId: "user-other",
        orderDraftVersion: 2,
        confirmedAt: "2026-09-28T10:04:00+05:30",
        confirmationNonceHash: "nonce-hash"
      }),
    /userId must match/
  );

  assertTypeError(
    () =>
      confirmExecutionIntent(reviewedV2, {
        id: "confirmation-001",
        userId: "user-001",
        orderDraftVersion: 1,
        confirmedAt: "2026-09-28T10:04:00+05:30",
        confirmationNonceHash: "nonce-hash"
      }),
    /orderDraftVersion must match/
  );

  assertTypeError(
    () =>
      confirmExecutionIntent(reviewedV2, {
        id: "confirmation-001",
        userId: "user-001",
        orderDraftVersion: 2,
        confirmedAt: "2026-09-28T10:15:00+05:30",
        confirmationNonceHash: "nonce-hash"
      }),
    /confirmedAt must be earlier than intent\.expiresAt/
  );

  const confirmed = confirmExecutionIntent(reviewedV2, {
    id: " confirmation-001 ",
    userId: "user-001",
    orderDraftVersion: 2,
    confirmedAt: "2026-09-28T10:04:00+05:30",
    confirmationNonceHash: " nonce-hash "
  });

  assert(confirmed.intent.status === "confirmed", "Reviewed intent should become confirmed.");
  assert(confirmed.confirmation.id === "confirmation-001", "Confirmation ID should be normalized.");
  assert(
    confirmed.confirmation.intentId === "intent-001" &&
      confirmed.confirmation.orderDraftVersion === 2,
    "Confirmation must bind to the exact intent and reviewed draft version."
  );

  assertTypeError(
    () =>
      confirmExecutionIntent(confirmed.intent, {
        id: "confirmation-duplicate",
        userId: "user-001",
        orderDraftVersion: 2,
        confirmedAt: "2026-09-28T10:05:00+05:30",
        confirmationNonceHash: "nonce-hash-2"
      }),
    /confirmExecutionIntent is not allowed while execution intent status=confirmed/
  );

  assertTypeError(
    () =>
      confirmExecutionIntent(
        {
          ...reviewedV2,
          orderDraft: {
            ...reviewedV2.orderDraft,
            quantity: 0
          }
        },
        {
          id: "confirmation-invalid-draft",
          userId: "user-001",
          orderDraftVersion: 2,
          confirmedAt: "2026-09-28T10:05:00+05:30",
          confirmationNonceHash: "nonce-hash-3"
        }
      ),
    /quantity must be a positive safe integer/
  );

  assertTypeError(
    () =>
      consumeExecutionConfirmationForSubmission(
        confirmed.intent,
        confirmed.confirmation,
        "2026-09-28T10:03:59+05:30"
      ),
    /consumedAt cannot be earlier/
  );

  assertTypeError(
    () =>
      consumeExecutionConfirmationForSubmission(
        confirmed.intent,
        {
          ...confirmed.confirmation,
          orderDraftVersion: 1
        },
        "2026-09-28T10:05:00+05:30"
      ),
    /does not match the exact intent\/user\/order-draft version/
  );

  const consumed = consumeExecutionConfirmationForSubmission(
    confirmed.intent,
    confirmed.confirmation,
    "2026-09-28T10:05:00+05:30"
  );

  assert(consumed.intent.status === "submitting", "Consumed confirmation must move intent to submitting.");
  assert(
    consumed.confirmation.consumedAt === "2026-09-28T10:05:00+05:30",
    "Confirmation consumption timestamp must be recorded."
  );

  assertTypeError(
    () =>
      consumeExecutionConfirmationForSubmission(
        { ...confirmed.intent, status: "confirmed" },
        consumed.confirmation,
        "2026-09-28T10:06:00+05:30"
      ),
    /already been consumed/
  );

  assertTypeError(
    () =>
      reviseExecutionIntentOrderDraft(
        confirmed.intent,
        marketOrder,
        "2026-09-28T10:06:00+05:30"
      ),
    /reviseExecutionIntentOrderDraft is not allowed while execution intent status=confirmed/
  );

  console.log(
    "Execution confirmation lifecycle tests passed: creation, review, version invalidation, exact confirmation binding and single-use submission consumption verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
