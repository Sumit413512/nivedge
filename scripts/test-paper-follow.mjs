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
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected TypeError message: ${thrown.message}`
  );
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-paper-follow-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/paper-follow.ts",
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
    `Paper Follow test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    cancelPaperFollowRequest,
    expirePaperFollowRequest,
    validatePaperFollowRequest,
    createPaperFillEvidence
  } = require(join(tempDir, "paper-follow.js"));

  const request = createPaperFollowRequest({
    id: " paper-follow-001 ",
    userId: " user-001 ",
    opportunityVersionId: " opportunity-version-001 ",
    orderDraft: {
      instrument: {
        market: "NFO",
        symbol: "NIFTY26OCT22000CE",
        instrumentId: "NFO:NIFTY26OCT22000CE"
      },
      side: "buy",
      quantity: 5,
      orderType: "limit",
      productType: "intraday",
      validity: "day",
      limitPrice: 100
    },
    createdAt: "2026-09-28T09:15:00+05:30",
    expiresAt: "2026-09-28T15:30:00+05:30"
  });

  assert(request.id === "paper-follow-001", "Paper follow id should be normalized.");
  assert(request.userId === "user-001", "Paper follow userId should be normalized.");
  assert(request.status === "draft", "Paper follow must begin as draft.");
  assert(request.orderDraft.quantity === 5, "Paper follow order draft must remain canonical.");

  const awaiting = preparePaperFollowForMarketData(
    request,
    "2026-09-28T09:16:00+05:30"
  );
  assert(
    awaiting.status === "awaiting_market_data",
    "Paper follow must explicitly enter awaiting_market_data before a simulated fill."
  );

  const cancelledDraft = cancelPaperFollowRequest(
    request,
    "2026-09-28T10:00:00+05:30"
  );
  assert(
    cancelledDraft.status === "cancelled" &&
      cancelledDraft.cancelledAt === "2026-09-28T10:00:00+05:30" &&
      cancelledDraft.expiredAt === undefined,
    "Draft paper follow cancellation must retain its explicit cancellation time."
  );

  const cancelledAwaiting = cancelPaperFollowRequest(
    awaiting,
    "2026-09-28T10:05:00+05:30"
  );
  assert(
    cancelledAwaiting.status === "cancelled" &&
      cancelledAwaiting.cancelledAt === "2026-09-28T10:05:00+05:30",
    "Awaiting-market-data paper follow cancellation must be supported before any position opens."
  );

  const expiredDraft = expirePaperFollowRequest(
    request,
    "2026-09-28T15:30:00+05:30"
  );
  assert(
    expiredDraft.status === "expired" &&
      expiredDraft.expiredAt === "2026-09-28T15:30:00+05:30" &&
      expiredDraft.cancelledAt === undefined,
    "Paper follow expiry must be allowed exactly at the request expiry cutoff."
  );

  const expiredAwaiting = expirePaperFollowRequest(
    awaiting,
    "2026-09-28T15:31:00+05:30"
  );
  assert(
    expiredAwaiting.status === "expired" &&
      expiredAwaiting.expiredAt === "2026-09-28T15:31:00+05:30",
    "Awaiting-market-data paper follow expiry must retain the supplied terminal time."
  );

  assertTypeError(
    () =>
      cancelPaperFollowRequest(
        request,
        "2026-09-28T15:30:00+05:30"
      ),
    /cancelledAt must occur inside/
  );

  assertTypeError(
    () =>
      expirePaperFollowRequest(
        request,
        "2026-09-28T15:29:59+05:30"
      ),
    /expiredAt cannot be earlier/
  );

  assertTypeError(
    () =>
      cancelPaperFollowRequest(
        { ...awaiting, status: "active" },
        "2026-09-28T10:10:00+05:30"
      ),
    /status=draft\|awaiting_market_data/
  );

  assertTypeError(
    () =>
      expirePaperFollowRequest(
        { ...awaiting, status: "active" },
        "2026-09-28T15:30:00+05:30"
      ),
    /status=draft\|awaiting_market_data/
  );

  assertTypeError(
    () =>
      validatePaperFollowRequest({
        ...request,
        cancelledAt: "2026-09-28T10:00:00+05:30"
      }),
    /Terminal timestamps are allowed only/
  );

  assertTypeError(
    () =>
      validatePaperFollowRequest({
        ...cancelledDraft,
        cancelledAt: undefined
      }),
    /cancelledAt is required/
  );

  const validEvidence = {
    paperFollowRequestId: "paper-follow-001",
    executionMode: "paper",
    methodologyVersion: " paper-fill-v1 ",
    marketDataSourceReference: " vendor-feed:instrument:2026-09-28 ",
    referenceTimestamp: "2026-09-28T09:16:00.000+05:30",
    simulatedFillTimestamp: "2026-09-28T09:16:01+05:30",
    simulatedFillPrice: 100.25,
    quantity: 5,
    assumptions: [" No hidden liquidity model. "]
  };

  const created = createPaperFillEvidence(validEvidence);
  assert(
    created.executionMode === "paper",
    "Paper evidence must remain permanently paper-labelled."
  );
  assert(
    created.methodologyVersion === "paper-fill-v1",
    "Methodology version should be trimmed."
  );
  assert(
    created.marketDataSourceReference ===
      "vendor-feed:instrument:2026-09-28",
    "Market-data provenance should be trimmed."
  );
  assert(
    created.assumptions[0] === "No hidden liquidity model.",
    "Paper fill assumptions should be normalized."
  );

  for (const invalidPrice of [
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    0,
    -1
  ]) {
    assertTypeError(
      () =>
        createPaperFillEvidence({
          ...validEvidence,
          simulatedFillPrice: invalidPrice
        }),
      /simulatedFillPrice must be a finite number greater than zero/
    );
  }

  for (const invalidQuantity of [
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    0,
    -1,
    1.5
  ]) {
    assertTypeError(
      () =>
        createPaperFillEvidence({
          ...validEvidence,
          quantity: invalidQuantity
        }),
      /quantity must be a positive safe integer/
    );
  }

  for (const invalidTimestamp of [
    "not-a-timestamp",
    "2026-09-28T09:15:00",
    "2026-02-30T09:15:00Z",
    "2026-13-01T09:15:00Z",
    "2026-09-28T24:00:00Z",
    "2026-09-28T09:60:00Z",
    "2026-09-28T09:15:60Z",
    "2026-09-28T09:15:00+24:00"
  ]) {
    assertTypeError(
      () =>
        createPaperFillEvidence({
          ...validEvidence,
          referenceTimestamp: invalidTimestamp
        }),
      /referenceTimestamp must be a valid ISO 8601 timestamp with an explicit timezone/
    );
    assertTypeError(
      () =>
        createPaperFillEvidence({
          ...validEvidence,
          simulatedFillTimestamp: invalidTimestamp
        }),
      /simulatedFillTimestamp must be a valid ISO 8601 timestamp with an explicit timezone/
    );
  }

  assertTypeError(
    () =>
      createPaperFillEvidence({
        ...validEvidence,
        referenceTimestamp: "2026-09-28T09:17:00+05:30",
        simulatedFillTimestamp: "2026-09-28T09:16:59+05:30"
      }),
    /cannot be earlier than referenceTimestamp/
  );

  assertTypeError(
    () =>
      preparePaperFollowForMarketData(
        request,
        "2026-09-28T15:30:00+05:30"
      ),
    /inside the paper follow request window/
  );

  assertTypeError(
    () =>
      createPaperFillEvidence({
        ...validEvidence,
        assumptions: null
      }),
    /assumptions must be an array of strings/
  );

  assertTypeError(
    () =>
      createPaperFillEvidence({
        ...validEvidence,
        executionMode: "live"
      }),
    /executionMode=paper/
  );

  console.log(
    "Paper Follow runtime tests passed: request lifecycle, explicit cancel/expiry cutoffs, paper labeling, whole quantity, provenance and timezone-aware fill chronology verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
