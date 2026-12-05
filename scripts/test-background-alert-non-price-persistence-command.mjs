import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-non-price-alert-persistence-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/watchlists/background-alert-non-price-persistence-command.ts",
      "src/modules/watchlists/paper-position-boundary-alert.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--rootDir",
      "src",
      "--outDir",
      temp,
      "--skipLibCheck",
      "--strict",
      "--lib",
      "ES2022,DOM",
      "--types",
      "node",
      "--ignoreConfig",
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32",
    },
  );
  assert.equal(
    compiled.status,
    0,
    "Non-price alert persistence compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const follow = require(join(temp, "domain/paper-follow.js"));
  const paper = require(join(temp, "domain/paper-trading.js"));
  const evaluator = require(
    join(temp, "modules/watchlists/background-alert-evaluation.js"),
  );
  const boundary = require(
    join(temp, "modules/watchlists/paper-position-boundary-alert.js"),
  );
  const persistence = require(
    join(
      temp,
      "modules/watchlists/background-alert-non-price-persistence-command.js",
    ),
  );
  const pricePersistence = require(
    join(temp, "modules/watchlists/background-alert-persistence-command.js"),
  );

  const instrument = {
    market: "NFO",
    symbol: "NIFTY26OCT22000CE",
    instrumentId: "NFO:NIFTY26OCT22000CE",
    optionContract: {
      kind: "option",
      underlying: "NIFTY",
      expiry: "2026-10-29",
      strike: 22000,
      optionSide: "call",
    },
  };

  const draft = follow.createPaperFollowRequest({
    id: "paper-follow-persist-001",
    userId: "user-persist-001",
    opportunityVersionId: "opportunity-persist-001",
    orderDraft: {
      instrument,
      side: "buy",
      quantity: 50,
      orderType: "limit",
      productType: "intraday",
      validity: "day",
      limitPrice: 100,
    },
    createdAt: "2026-10-03T09:15:00+05:30",
    expiresAt: "2026-10-03T15:30:00+05:30",
  });
  const awaiting = follow.preparePaperFollowForMarketData(
    draft,
    "2026-10-03T09:16:00+05:30",
  );
  const plan = paper.createPaperTradePlan({
    opportunityVersionId: awaiting.opportunityVersionId,
    direction: "long",
    quantity: 50,
    intendedEntry: 100,
    stopLoss: 95,
    target: 110,
  });
  const opened = paper.openPaperPosition({
    id: "paper-position-persist-001",
    request: awaiting,
    plan,
    entryEvidence: follow.createPaperFillEvidence({
      paperFollowRequestId: awaiting.id,
      executionMode: "paper",
      methodologyVersion: "paper-fill-v1",
      marketDataSourceReference: "fixture:persistence-entry",
      referenceTimestamp: "2026-10-03T09:16:00+05:30",
      simulatedFillTimestamp: "2026-10-03T09:16:01+05:30",
      simulatedFillPrice: 101,
      quantity: 50,
      assumptions: ["Fixture only."],
    }),
  });

  const accountScopeReference = "account-scope:non-price-persist";
  const cycleReference = "cycle:non-price-persist";
  const policy = {
    policyReference: "paper-boundary-alert:persistence-v1",
    maximumMarkAgeSeconds: 60,
  };

  const unrelatedPriceEpisode = {
    alertId: "price-existing",
    alertDefinitionReference: "price-definition:existing",
    episodeReference: "price-episode:existing",
    firstTriggeredAt: "2026-10-03T09:19:00+05:30",
    lastEvaluatedAt: "2026-10-03T09:19:30+05:30",
    deliveryState: "deferred_intent",
  };
  const previousState = {
    version: 1,
    accountScopeReference,
    episodes: [unrelatedPriceEpisode],
  };

  const result = boundary.evaluatePaperPositionBoundaryAlerts({
    accountScopeReference,
    cycleReference,
    evaluatedAt: "2026-10-03T09:21:05+05:30",
    notificationIntent: true,
    position: opened.position,
    markEvidence: {
      positionId: opened.position.id,
      methodologyVersion: "paper-mark-v1",
      marketDataSourceReference: "fixture:persistence-target",
      markedAt: "2026-10-03T09:21:00+05:30",
      markPrice: 111,
    },
    state: previousState,
    policy,
  });
  assert.equal(result.deliveryIntents.length, 1);
  assert.equal(
    result.state.episodes.some((item) => item.alertId === "price-existing"),
    true,
  );

  const commandInput = {
    family: "paper_position_boundary",
    cycleReference,
    occurredAt: "2026-10-03T09:21:06+05:30",
    previousState,
    result,
  };
  const command =
    persistence.createBackgroundAlertNonPricePersistenceCommand(commandInput);
  const retry =
    persistence.createBackgroundAlertNonPricePersistenceCommand(commandInput);

  assert.equal(
    command.commandReference,
    retry.commandReference,
    "Equivalent non-price persistence input must be receipt-idempotent.",
  );
  assert.equal(command.family, "paper_position_boundary");
  assert.equal(command.atomicity, "all_or_nothing");
  assert.equal(command.retrySemantics, "receipt_idempotent");
  assert.equal(command.conflictSemantics, "reload_and_recompute");
  assert.equal(command.databaseExecutedByContract, false);
  assert.equal(command.transportExecutedByContract, false);
  assert.equal(command.orderExecutionAllowed, false);

  const preconditions = (kind) =>
    command.preconditions.filter((item) => item.kind === kind);
  const writes = (kind) =>
    command.writes.filter((item) => item.kind === kind);

  assert.equal(preconditions("command_receipt_absent").length, 1);
  assert.equal(preconditions("evaluation_state_matches").length, 1);
  assert.equal(preconditions("delivery_intent_reference_absent").length, 1);
  assert.equal(
    preconditions("audit_reference_absent").length,
    result.audit.length,
  );
  assert.equal(writes("replace_evaluation_state").length, 1);
  assert.equal(writes("insert_delivery_intent").length, 1);
  assert.equal(writes("append_evaluation_audit").length, result.audit.length);
  assert.equal(writes("record_command_receipt").length, 1);
  assert.equal(
    preconditions("evaluation_state_matches")[0].expectedSnapshotReference,
    pricePersistence.backgroundAlertEvaluationStateSnapshotReference(
      previousState,
    ),
    "Non-price persistence must share the exact existing evaluation-state CAS fingerprint.",
  );
  assert.equal(
    writes("insert_delivery_intent")[0].family,
    "paper_position_boundary",
  );

  const waitingPrevious =
    evaluator.emptyBackgroundAlertEvaluationState(accountScopeReference);
  const waiting = boundary.evaluatePaperPositionBoundaryAlerts({
    accountScopeReference,
    cycleReference: "cycle:waiting",
    evaluatedAt: "2026-10-03T09:22:05+05:30",
    notificationIntent: true,
    position: opened.position,
    markEvidence: {
      positionId: opened.position.id,
      methodologyVersion: "paper-mark-v1",
      marketDataSourceReference: "fixture:waiting",
      markedAt: "2026-10-03T09:22:00+05:30",
      markPrice: 104,
    },
    state: waitingPrevious,
    policy,
  });
  const waitingCommand =
    persistence.createBackgroundAlertNonPricePersistenceCommand({
      family: "paper_position_boundary",
      cycleReference: "cycle:waiting",
      occurredAt: "2026-10-03T09:22:06+05:30",
      previousState: waitingPrevious,
      result: waiting,
    });
  assert.equal(writes.call({ command: waitingCommand }, "x"), undefined);
  assert.equal(
    waitingCommand.writes.filter(
      (item) => item.kind === "insert_delivery_intent",
    ).length,
    0,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        family: "future_family",
      }),
    /family is unsupported/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          state: {
            ...result.state,
            episodes: result.state.episodes.map((episode) =>
              episode.alertId === "price-existing"
                ? {
                    ...episode,
                    lastEvaluatedAt: "2026-10-03T09:20:00+05:30",
                  }
                : episode,
            ),
          },
        },
      }),
    /must not modify unrelated alert episodes/,
  );

  const paperEpisode = result.state.episodes.find((item) =>
    item.alertId.startsWith("paper-target:"),
  );
  assert.ok(paperEpisode);

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        previousState: {
          version: 1,
          accountScopeReference,
          episodes: [
            unrelatedPriceEpisode,
            {
              ...paperEpisode,
              deliveryState: "deferred_intent",
              deliveryIntentReference: undefined,
              plannedAt: undefined,
              triggerEvidenceReference: "wrong-family-evidence",
            },
          ],
        },
        result,
      }),
    /triggerEvidenceReference does not match the reviewed family namespace/,
  );

  const badIntent = {
    ...result.deliveryIntents[0],
    sourceReference: "not-paper-evidence",
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          deliveryIntents: [badIntent],
        },
      }),
    /intent.sourceReference does not match the reviewed family namespace/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          deliveryIntents: [
            result.deliveryIntents[0],
            result.deliveryIntents[0],
          ],
        },
      }),
    /duplicate delivery-intent references/,
  );

  const plannedAudit = result.audit.find(
    (item) => item.eventType === "alert_delivery_planned",
  );
  assert.ok(plannedAudit);

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          audit: result.audit.filter(
            (item) => item.eventType !== "alert_delivery_planned",
          ),
        },
      }),
    /missing its planned-delivery audit/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          deliveryIntents: [],
        },
      }),
    /planned non-price alert audit does not match a new delivery intent/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          audit: result.audit.map((item) =>
            item.eventType === "alert_delivery_planned"
              ? {
                  ...item,
                  decisionReason: "user_received_notification",
                }
              : item,
          ),
        },
      }),
    /event/reason is not allowed/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          audit: result.audit.map((item) =>
            item.eventType === "alert_delivery_planned"
              ? {
                  ...item,
                  auditReference: "nivedge-background-alert-audit-v1:tampered",
                }
              : item,
          ),
        },
      }),
    /audit reference does not match its reviewed content/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...result,
          audit: [result.audit[0], result.audit[0]],
        },
      }),
    /duplicate audit references/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        occurredAt: "2026-10-03T09:21:04+05:30",
      }),
    /cannot precede delivery-intent evaluation/,
  );

  const serialized = JSON.stringify(command).toLowerCase();
  for (const forbidden of [
    "\"authorization\"",
    "\"cookie\"",
    "\"api-key\"",
    "\"access-token\"",
    "\"destination\"",
    "\"recipient\"",
    "bearer actual-",
    "token actual-",
  ]) {
    assert.ok(
      !serialized.includes(forbidden),
      `Non-price persistence leaked forbidden material: ${forbidden}`,
    );
  }

  const source = readFileSync(
    "src/modules/watchlists/background-alert-non-price-persistence-command.ts",
    "utf8",
  );
  for (const forbidden of [
    "fetch(",
    "createSupabase",
    "setInterval(",
    "setTimeout(",
    "serviceWorker",
    "Notification(",
    "sendEmail(",
    "sendSms(",
    "submitOrder(",
    "placeOrder(",
  ]) {
    assert.ok(
      !source.includes(forbidden),
      `Non-price persistence contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Non-price alert persistence tests passed: shared state CAS, paper-family namespaces, unrelated-family preservation, intent/audit atomic binding, deterministic receipts and side-effect-free safety verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
