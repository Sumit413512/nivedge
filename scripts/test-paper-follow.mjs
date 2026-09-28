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

  assert(thrown instanceof TypeError, `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`);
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
  const { createPaperFillEvidence } = require(join(tempDir, "paper-follow.js"));

  const validEvidence = {
    paperFollowRequestId: "paper-follow-001",
    executionMode: "paper",
    methodologyVersion: " paper-fill-v1 ",
    marketDataSourceReference: " vendor-feed:instrument:2026-09-28 ",
    referenceTimestamp: "2026-09-28T09:15:00.000Z",
    simulatedFillTimestamp: "2026-09-28T14:45:00+05:30",
    simulatedFillPrice: 100.25,
    quantity: 5,
    assumptions: ["No hidden liquidity model."]
  };

  const created = createPaperFillEvidence(validEvidence);
  assert(created.executionMode === "paper", "Paper evidence must remain permanently paper-labelled.");
  assert(created.methodologyVersion === "paper-fill-v1", "Methodology version should be trimmed.");
  assert(
    created.marketDataSourceReference === "vendor-feed:instrument:2026-09-28",
    "Market-data provenance should be trimmed."
  );
  assert(
    created.simulatedFillTimestamp === "2026-09-28T14:45:00+05:30",
    "Valid timezone-aware timestamps should be preserved."
  );

  for (const invalidPrice of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1]) {
    assertTypeError(
      () => createPaperFillEvidence({ ...validEvidence, simulatedFillPrice: invalidPrice }),
      /simulatedFillPrice must be a finite number greater than zero/
    );
  }

  for (const invalidQuantity of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1]) {
    assertTypeError(
      () => createPaperFillEvidence({ ...validEvidence, quantity: invalidQuantity }),
      /quantity must be a finite number greater than zero/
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
      () => createPaperFillEvidence({ ...validEvidence, referenceTimestamp: invalidTimestamp }),
      /referenceTimestamp must be a valid ISO 8601 timestamp with an explicit timezone/
    );
    assertTypeError(
      () => createPaperFillEvidence({ ...validEvidence, simulatedFillTimestamp: invalidTimestamp }),
      /simulatedFillTimestamp must be a valid ISO 8601 timestamp with an explicit timezone/
    );
  }

  assertTypeError(
    () => createPaperFillEvidence({ ...validEvidence, executionMode: "live" }),
    /executionMode=paper/
  );

  console.log(
    "Paper Follow runtime tests passed: paper labeling, finite price/quantity, provenance, and timezone-aware calendar validation verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
