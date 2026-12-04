import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-background-alert-persistence-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/watchlists/background-alert-persistence-command.ts",
      "src/modules/watchlists/background-alert-evaluation.ts",
      "src/modules/watchlists/browser-market-monitoring.ts",
      "src/domain/validation.ts",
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
    "Background alert persistence module compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const evaluator = require(
    join(temp, "modules/watchlists/background-alert-evaluation.js"),
  );
  const persistence = require(
    join(temp, "modules/watchlists/background-alert-persistence-command.js"),
  );

  const policy = Object.freeze({
    policyReference: "background-alert-policy:persistence-test-v1",
    maxAlertsPerCycle: 100,
    maxObservationsPerCycle: 20,
    maxDeliveryIntentsPerCycle: 10,
    maximumObservationAgeSeconds: 120,
    maximumFutureSkewSeconds: 5,
  });

  function alert({
    id = "alert-1",
    enabled = true,
    target = 100,
  } = {}) {
    return Object.freeze({
      id,
      instrumentKey: "NIFTY",
      direction: "above",
      target,
      enabled,
      createdAt: "2026-12-05T10:00:00+05:30",
    });
  }

  function observation({
    currentPrice = 101,
    sourceReference = "fixture:market:NIFTY:persistence",
  } = {}) {
    return Object.freeze({
      instrumentKey: "NIFTY",
      currentPrice,
      observedAt: "2026-12-05T10:01:00+05:30",
      sourceReference,
    });
  }

  function evaluate({
    accountScopeReference = "account-scope:persistence",
    cycleReference = "cycle:persistence",
    evaluatedAt = "2026-12-05T10:01:05+05:30",
    notificationIntent = true,
    alerts = [alert()],
    observations = [observation()],
    state = evaluator.emptyBackgroundAlertEvaluationState(
      accountScopeReference,
    ),
  } = {}) {
    return evaluator.evaluateBackgroundPriceAlerts({
      accountScopeReference,
      cycleReference,
      evaluatedAt,
      notificationIntent,
      alerts,
      observations,
      state,
      policy,
    });
  }

  const previousState = evaluator.emptyBackgroundAlertEvaluationState(
    "account-scope:persistence",
  );
  const triggered = evaluate({ state: previousState });
  assert.equal(triggered.deliveryIntents.length, 1);

  const commandInput = {
    cycleReference: "cycle:persistence",
    occurredAt: "2026-12-05T10:01:05+05:30",
    previousState,
    result: triggered,
  };
  const command = persistence.createBackgroundAlertPersistenceCommand(
    commandInput,
  );
  const retry = persistence.createBackgroundAlertPersistenceCommand(
    commandInput,
  );

  assert.equal(
    retry.commandReference,
    command.commandReference,
    "Identical persistence input must produce a deterministic command reference.",
  );
  assert.equal(command.atomicity, "all_or_nothing");
  assert.equal(command.retrySemantics, "receipt_idempotent");
  assert.equal(command.conflictSemantics, "reload_and_recompute");
  assert.equal(command.transportExecuted, false);
  assert.equal(command.orderExecutionAllowed, false);

  const preconditions = (kind) =>
    command.preconditions.filter((item) => item.kind === kind);
  const writes = (kind) => command.writes.filter((item) => item.kind === kind);

  assert.equal(preconditions("command_receipt_absent").length, 1);
  assert.equal(preconditions("evaluation_state_matches").length, 1);
  assert.equal(preconditions("delivery_intent_reference_absent").length, 1);
  assert.equal(
    preconditions("audit_reference_absent").length,
    triggered.audit.length,
  );
  assert.equal(writes("replace_evaluation_state").length, 1);
  assert.equal(writes("insert_delivery_intent").length, 1);
  assert.equal(
    writes("append_evaluation_audit").length,
    triggered.audit.length,
  );
  assert.equal(writes("record_command_receipt").length, 1);

  const statePrecondition = preconditions("evaluation_state_matches")[0];
  assert.equal(
    statePrecondition.expectedSnapshotReference,
    persistence.backgroundAlertEvaluationStateSnapshotReference(previousState),
  );
  const receipt = writes("record_command_receipt")[0].receipt;
  assert.equal(receipt.commandReference, command.commandReference);
  assert.equal(receipt.accountScopeReference, "account-scope:persistence");
  assert.equal(receipt.cycleReference, "cycle:persistence");

  const waitingPrevious = evaluator.emptyBackgroundAlertEvaluationState(
    "account-scope:waiting",
  );
  const waiting = evaluate({
    accountScopeReference: "account-scope:waiting",
    cycleReference: "cycle:waiting",
    alerts: [alert({ id: "alert-waiting" })],
    observations: [observation({ currentPrice: 90 })],
    state: waitingPrevious,
  });
  const waitingCommand = persistence.createBackgroundAlertPersistenceCommand({
    cycleReference: "cycle:waiting",
    occurredAt: "2026-12-05T10:01:05+05:30",
    previousState: waitingPrevious,
    result: waiting,
  });
  assert.equal(
    waitingCommand.writes.filter((item) => item.kind === "insert_delivery_intent")
      .length,
    0,
  );
  assert.ok(
    waitingCommand.writes.some(
      (item) =>
        item.kind === "append_evaluation_audit" &&
        item.audit.eventType === "alert_waiting",
    ),
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          state: {
            ...triggered.state,
            accountScopeReference: "account-scope:other",
          },
        },
      }),
    /different account scopes/,
  );

  const badIntentAccount = {
    ...triggered.deliveryIntents[0],
    accountScopeReference: "account-scope:other",
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          deliveryIntents: [badIntentAccount],
        },
      }),
    /another account scope/,
  );

  const badIntentReference = {
    ...triggered.deliveryIntents[0],
    deliveryIntentReference: "nivedge-alert-delivery-intent-v1:wrong",
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          deliveryIntents: [badIntentReference],
        },
      }),
    /does not match a planned trigger episode/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          deliveryIntents: [
            triggered.deliveryIntents[0],
            triggered.deliveryIntents[0],
          ],
        },
      }),
    /duplicate delivery-intent references/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          audit: [triggered.audit[0], triggered.audit[0]],
        },
      }),
    /duplicate audit references/,
  );

  const unsafeAudit = {
    ...triggered.audit[0],
    transportExecuted: true,
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          audit: [unsafeAudit],
        },
      }),
    /violates transport\/execution safety invariants/,
  );

  const badEventAudit = {
    ...triggered.audit[0],
    eventType: "transport_succeeded",
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          audit: [badEventAudit],
        },
      }),
    /audit event type is unsupported/,
  );

  const badInstrumentAudit = {
    ...triggered.audit[0],
    instrumentKey: "UNSUPPORTED",
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          audit: [badInstrumentAudit],
        },
      }),
    /audit instrument is unsupported/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        occurredAt: "2026-12-05T10:00:59+05:30",
      }),
    /cannot precede delivery-intent evaluation evidence/,
  );

  const wrongCycleAudit = {
    ...triggered.audit[0],
    cycleReference: "cycle:other",
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        ...commandInput,
        result: {
          ...triggered,
          audit: [wrongCycleAudit],
        },
      }),
    /does not bind the persistence account\/cycle/,
  );

  const longSourceResult = evaluate({
    accountScopeReference: "account-scope:long-source",
    cycleReference: "cycle:long-source",
    alerts: [alert({ id: "alert-long-source" })],
    observations: [
      observation({
        sourceReference: "x".repeat(300),
      }),
    ],
    state: evaluator.emptyBackgroundAlertEvaluationState(
      "account-scope:long-source",
    ),
  });
  assert.throws(
    () =>
      persistence.createBackgroundAlertPersistenceCommand({
        cycleReference: "cycle:long-source",
        occurredAt: "2026-12-05T10:01:05+05:30",
        previousState: evaluator.emptyBackgroundAlertEvaluationState(
          "account-scope:long-source",
        ),
        result: longSourceResult,
      }),
    /intent.sourceReference is invalid/,
    "Persistence boundary must keep opaque provider/source references bounded.",
  );

  const serialized = JSON.stringify(command).toLowerCase();
  for (const forbidden of [
    "\"authorization\"",
    "\"cookie\"",
    "\"api-key\"",
    "\"access-token\"",
    "bearer actual-",
    "token actual-",
  ]) {
    assert.ok(
      !serialized.includes(forbidden),
      `Persistence command leaked forbidden material: ${forbidden}`,
    );
  }

  const source = readFileSync(
    "src/modules/watchlists/background-alert-persistence-command.ts",
    "utf8",
  );
  for (const forbidden of [
    "fetch(",
    "createSupabase",
    "setInterval(",
    "serviceWorker",
    "Notification(",
    "submitOrder(",
    "placeOrder(",
  ]) {
    assert.ok(
      !source.includes(forbidden),
      `Persistence command contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Background alert persistence command tests passed: deterministic receipt-idempotent commands, state CAS preconditions, intent/audit uniqueness, account/cycle binding, bounded opaque references and transport/execution safety invariants verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
