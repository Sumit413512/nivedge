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

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-paper-setup-snapshot-")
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
      "src/domain/paper-setup-snapshot.ts",
      "src/domain/paper-follow.ts",
      "src/domain/paper-trading.ts",
      "src/modules/paper-trading/aggregate.ts",
      "src/modules/paper-trading/execution-friction.ts",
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
    `Paper setup snapshot compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const {
    createPaperSetupSnapshot
  } = require(join(tempDir, "domain", "paper-setup-snapshot.js"));
  const {
    createPaperFollowRequest,
    preparePaperFollowForMarketData,
    createPaperFillEvidence
  } = require(join(tempDir, "domain", "paper-follow.js"));
  const {
    createPaperTradePlan,
    openPaperPosition,
    closePaperPosition
  } = require(join(tempDir, "domain", "paper-trading.js"));
  const {
    validatePaperTradingTransition
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "aggregate.js"
    )
  );
  const {
    createPaperExecutionFrictionEvidence
  } = require(
    join(
      tempDir,
      "modules",
      "paper-trading",
      "execution-friction.js"
    )
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE"
  };

  const baseSnapshot = createPaperSetupSnapshot({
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

  assert(
    Object.isFrozen(baseSnapshot) &&
      Object.isFrozen(baseSnapshot.instrument) &&
      Object.isFrozen(baseSnapshot.source),
    "Paper setup snapshot and nested identity records must be runtime frozen."
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        ...baseSnapshot,
        capturedAt: "2026-10-04T08:59:00+05:30"
      }),
    /cannot be earlier than publishedAt/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        ...baseSnapshot,
        capturedAt: "2026-10-04T15:30:00+05:30"
      }),
    /must be earlier than validUntil/
  );

  assertTypeError(
    () =>
      createPaperSetupSnapshot({
        ...baseSnapshot,
        evidence: {
          ...baseSnapshot.evidence,
          coverageRatio: 0.75
        }
      }),
    /coverageRatio must match/
  );

  const request = createPaperFollowRequest({
    id: "paper-snapshot-request-001",
    userId: "user-001",
    opportunityVersionId: baseSnapshot.opportunityVersionId,
    orderDraft: {
      instrument,
      side: "buy",
      quantity: 10,
      orderType: "market",
      productType: "intraday",
      validity: "day"
    },
    setupSnapshot: baseSnapshot,
    createdAt: baseSnapshot.capturedAt,
    expiresAt: "2026-10-04T15:00:00+05:30"
  });

  assert(
    request.setupSnapshot?.opportunityVersionNumber === 3 &&
      request.setupSnapshot.source.registrationNumber ===
        "INH000000001",
    "Valid setup snapshot must be retained on the paper request."
  );

  assertTypeError(
    () =>
      createPaperFollowRequest({
        ...request,
        opportunityVersionId: "different-version"
      }),
    /opportunityVersionId must match/
  );

  assertTypeError(
    () =>
      createPaperFollowRequest({
        ...request,
        orderDraft: {
          ...request.orderDraft,
          side: "sell"
        }
      }),
    /direction must match orderDraft.side/
  );

  assertTypeError(
    () =>
      createPaperFollowRequest({
        ...request,
        createdAt: "2026-10-04T09:16:00+05:30"
      }),
    /capturedAt must match request createdAt/
  );

  assertTypeError(
    () =>
      createPaperFollowRequest({
        ...request,
        expiresAt: "2026-10-04T15:31:00+05:30"
      }),
    /cannot be later than setupSnapshot.validUntil/
  );

  const prepared = preparePaperFollowForMarketData(
    request,
    "2026-10-04T09:16:00+05:30"
  );

  validatePaperTradingTransition(
    { request, position: null },
    { request: prepared, position: null }
  );

  const changedSnapshot = createPaperSetupSnapshot({
    ...baseSnapshot,
    source: {
      ...baseSnapshot.source,
      sourceLabel: "Changed Source"
    }
  });

  assertTypeError(
    () =>
      validatePaperTradingTransition(
        { request, position: null },
        {
          request: {
            ...prepared,
            setupSnapshot: changedSnapshot
          },
          position: null
        }
      ),
    new RegExp("identity/order fields are immutable")
  );

  const frictionPolicy = {
    policyReference: "paper-snapshot-friction-v1",
    entrySlippageBps: 100,
    exitSlippageBps: 0,
    fixedChargePerOrder: 10,
    turnoverChargeBps: 10,
    assumptions: ["Fixture friction policy."]
  };
  const changedChargePolicy = {
    ...frictionPolicy,
    policyReference: "paper-snapshot-friction-v2",
    fixedChargePerOrder: 20
  };

  function entryEvidence(policy) {
    const friction = createPaperExecutionFrictionEvidence(
      {
        phase: "entry",
        side: "buy",
        quantity: 10,
        observedPrice: 100
      },
      policy
    );
    return createPaperFillEvidence({
      paperFollowRequestId: request.id,
      executionMode: "paper",
      methodologyVersion: "paper-entry-v1",
      marketDataSourceReference: "fixture:entry",
      referenceTimestamp: "2026-10-04T09:17:00+05:30",
      simulatedFillTimestamp: "2026-10-04T09:17:00+05:30",
      simulatedFillPrice: friction.simulatedPrice,
      quantity: 10,
      assumptions: ["Fixture paper entry."],
      executionFriction: friction
    });
  }

  const opened = openPaperPosition({
    id: "paper-position-snapshot-001",
    request: prepared,
    plan: createPaperTradePlan({
      opportunityVersionId: request.opportunityVersionId,
      direction: "long",
      quantity: 10,
      intendedEntry: 100,
      stopLoss: 95,
      target: 110
    }),
    entryEvidence: entryEvidence(frictionPolicy)
  });

  const closed = closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence: createPaperFillEvidence({
      paperFollowRequestId: request.id,
      executionMode: "paper",
      methodologyVersion: "paper-exit-v1",
      marketDataSourceReference: "fixture:exit",
      referenceTimestamp: "2026-10-04T09:30:00+05:30",
      simulatedFillTimestamp: "2026-10-04T09:30:00+05:30",
      simulatedFillPrice: 105,
      quantity: 10,
      assumptions: ["Fixture paper exit."]
    }),
    exitReason: "manual"
  });

  const tamperedClosedPosition = {
    ...closed.position,
    entryEvidence: entryEvidence(changedChargePolicy)
  };

  assert(
    tamperedClosedPosition.entryPrice ===
      opened.position.entryPrice,
    "Tamper fixture must preserve the same simulated entry price."
  );
  assert(
    tamperedClosedPosition.entryEvidence.executionFriction
      .totalSimulatedCharges !==
      opened.position.entryEvidence.executionFriction
        .totalSimulatedCharges,
    "Tamper fixture must change only valid friction history."
  );

  assertTypeError(
    () =>
      validatePaperTradingTransition(
        {
          request: opened.request,
          position: opened.position
        },
        {
          request: closed.request,
          position: tamperedClosedPosition
        }
      ),
    /preserve its original open-position identity/
  );

  const linked = createPaperSetupSnapshot({
    ...baseSnapshot,
    snapshotVersion: "paper-setup-snapshot-v2",
    executionMode: "paper",
    instrument: { market: "NSE", symbol: "TEST-BRIDGE", instrumentId: "NSE:TEST-BRIDGE" },
    source: {
      developmentExpertApplicationId: "43210000-0000-0000-0000-000000000001",
      displayName: "Development expert",
      publicationPermission: "development-paper-only",
      sourceLabel: "Reviewed development opportunity",
    },
  });
  assert(linked.source.developmentExpertApplicationId === "43210000-0000-0000-0000-000000000001", "Linked snapshot preserves its expert application ID.");
  assertTypeError(() => createPaperSetupSnapshot({ ...linked, source: baseSnapshot.source }), /own paper source identity/);
  assertTypeError(() => createPaperSetupSnapshot({ ...linked, instrument: { ...linked.instrument, instrumentId: "BSE:WRONG" } }), /published equity setup/);

  console.log(
    "Paper setup snapshot tests passed: snapshot chronology/coverage/request binding is fail-closed, setup history is immutable across transitions, and entry execution-friction history cannot be rewritten during close."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
