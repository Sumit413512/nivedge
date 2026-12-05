import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-setup-expiry-persistence-"));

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
      "src/modules/watchlists/paper-setup-expiry-alert.ts",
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
    "Setup expiry persistence compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const setupDomain = require(join(temp, "domain/paper-setup-snapshot.js"));
  const evaluator = require(
    join(temp, "modules/watchlists/background-alert-evaluation.js"),
  );
  const setupAlerts = require(
    join(temp, "modules/watchlists/paper-setup-expiry-alert.js"),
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

  const accountScopeReference = "account-scope:setup-persist";
  const snapshot = setupDomain.createPaperSetupSnapshot({
    snapshotVersion: "paper-setup-snapshot-v2",
    opportunityId: "opportunity-setup-persist",
    opportunityVersionId: "opportunity-version-setup-persist",
    opportunityVersionNumber: 7,
    instrument: {
      market: "NSE",
      symbol: "INFY",
      instrumentId: "NSE:INFY",
    },
    direction: "long",
    executionMode: "paper",
    publishedAt: "2026-12-05T09:00:00+05:30",
    validUntil: "2026-12-05T15:30:00+05:30",
    source: {
      developmentExpertApplicationId:
        "43210000-0000-0000-0000-000000000001",
      displayName: "Development expert",
      publicationPermission: "development-paper-only",
      sourceLabel: "Reviewed development opportunity",
    },
    capturedAt: "2026-12-05T09:15:00+05:30",
  });
  const policy = Object.freeze({
    policyReference: "setup-expiry-alert:persistence-v1",
    reminderLeadSeconds: 60 * 60,
  });

  const unrelatedPriceEpisode = {
    alertId: "price-existing",
    alertDefinitionReference: "price-definition:existing",
    episodeReference: "price-episode:existing",
    firstTriggeredAt: "2026-12-05T13:00:00+05:30",
    lastEvaluatedAt: "2026-12-05T13:05:00+05:30",
    deliveryState: "deferred_intent",
  };
  const unrelatedPaperEpisode = {
    alertId:
      "paper-target:0123456789abcdef0123456789abcdef0123456789abcdef",
    alertDefinitionReference:
      "nivedge-paper-position-boundary-definition-v1:" +
      "1".repeat(64),
    episodeReference:
      "nivedge-paper-position-boundary-episode-v1:" +
      "2".repeat(64),
    firstTriggeredAt: "2026-12-05T13:10:00+05:30",
    lastEvaluatedAt: "2026-12-05T13:11:00+05:30",
    deliveryState: "deferred_intent",
    triggerEvidenceReference:
      "nivedge-paper-position-boundary-evidence-v1:" +
      "3".repeat(64),
  };

  const previousState = {
    version: 1,
    accountScopeReference,
    episodes: [unrelatedPriceEpisode, unrelatedPaperEpisode],
  };

  function evaluate({
    evaluatedAt,
    notificationIntent = true,
    currentState = previousState,
    setupSnapshot = snapshot,
    cycleReference = "cycle:setup-persist",
  }) {
    return setupAlerts.evaluatePaperSetupExpiryAlerts({
      accountScopeReference,
      cycleReference,
      evaluatedAt,
      notificationIntent,
      setupSnapshot,
      state: currentState,
      policy,
    });
  }

  const reminder = evaluate({
    evaluatedAt: "2026-12-05T14:45:00+05:30",
  });
  assert.equal(reminder.lifecycleState, "reminder_window");
  assert.equal(reminder.deliveryIntents.length, 1);
  assert.equal(
    reminder.state.episodes.some((item) => item.alertId === "price-existing"),
    true,
  );
  assert.equal(
    reminder.state.episodes.some((item) =>
      item.alertId.startsWith("paper-target:"),
    ),
    true,
  );

  const commandInput = {
    family: "paper_setup_expiry",
    cycleReference: "cycle:setup-persist",
    occurredAt: "2026-12-05T14:45:01+05:30",
    previousState,
    result: reminder,
  };
  const command =
    persistence.createBackgroundAlertNonPricePersistenceCommand(commandInput);
  const retry =
    persistence.createBackgroundAlertNonPricePersistenceCommand(commandInput);

  assert.equal(command.family, "paper_setup_expiry");
  assert.equal(command.commandReference, retry.commandReference);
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
    reminder.audit.length,
  );
  assert.equal(writes("replace_evaluation_state").length, 1);
  assert.equal(writes("insert_delivery_intent").length, 1);
  assert.equal(writes("record_command_receipt").length, 1);
  assert.equal(
    preconditions("evaluation_state_matches")[0].expectedSnapshotReference,
    pricePersistence.backgroundAlertEvaluationStateSnapshotReference(
      previousState,
    ),
    "Setup persistence must reuse the exact shared evaluation-state CAS fingerprint.",
  );
  assert.equal(
    writes("insert_delivery_intent")[0].family,
    "paper_setup_expiry",
  );

  const expired = evaluate({
    cycleReference: "cycle:setup-expired",
    evaluatedAt: "2026-12-05T15:31:00+05:30",
    currentState: reminder.state,
  });
  assert.equal(expired.lifecycleState, "expired");
  assert.equal(expired.deliveryIntents.length, 1);
  assert.equal(
    expired.state.episodes.some((item) =>
      item.alertId.startsWith("setup-reminder:"),
    ),
    false,
  );
  assert.equal(
    expired.state.episodes.some((item) =>
      item.alertId.startsWith("setup-expired:"),
    ),
    true,
  );

  const expiredCommand =
    persistence.createBackgroundAlertNonPricePersistenceCommand({
      family: "paper_setup_expiry",
      cycleReference: "cycle:setup-expired",
      occurredAt: "2026-12-05T15:31:01+05:30",
      previousState: reminder.state,
      result: expired,
    });
  assert.equal(
    expiredCommand.writes.filter(
      (item) => item.kind === "insert_delivery_intent",
    ).length,
    1,
  );
  assert.ok(
    expiredCommand.writes.some(
      (item) =>
        item.kind === "append_evaluation_audit" &&
        item.audit.eventType === "alert_rearmed" &&
        item.audit.decisionReason === "setup_expired",
    ),
    "Reminder-to-expired persistence must retain the reminder re-arm audit.",
  );
  assert.ok(
    expiredCommand.writes.some(
      (item) =>
        item.kind === "append_evaluation_audit" &&
        item.audit.eventType === "alert_delivery_planned" &&
        item.audit.decisionReason ===
          "setup_expired_transport_intent_ready",
    ),
    "Expired-state persistence must retain its planned-delivery audit.",
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...reminder,
          state: {
            ...reminder.state,
            episodes: reminder.state.episodes.map((episode) =>
              episode.alertId === "price-existing"
                ? {
                    ...episode,
                    lastEvaluatedAt: "2026-12-05T13:06:00+05:30",
                  }
                : episode,
            ),
          },
        },
      }),
    /must not modify unrelated alert episodes/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...reminder,
          state: {
            ...reminder.state,
            episodes: reminder.state.episodes.map((episode) =>
              episode.alertId.startsWith("paper-target:")
                ? {
                    ...episode,
                    lastEvaluatedAt: "2026-12-05T13:12:00+05:30",
                  }
                : episode,
            ),
          },
        },
      }),
    /must not modify unrelated alert episodes/,
    "Setup persistence must not mutate paper-position alert episodes.",
  );

  const setupEpisode = reminder.state.episodes.find((item) =>
    item.alertId.startsWith("setup-reminder:"),
  );
  assert.ok(setupEpisode);

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...reminder,
          state: {
            ...reminder.state,
            episodes: reminder.state.episodes.map((episode) =>
              episode.alertId === setupEpisode.alertId
                ? {
                    ...episode,
                    triggerEvidenceReference: "wrong-setup-evidence",
                  }
                : episode,
            ),
          },
        },
      }),
    /triggerEvidenceReference does not match the reviewed family namespace/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...reminder,
          deliveryIntents: [
            {
              ...reminder.deliveryIntents[0],
              sourceReference: "wrong-setup-evidence",
            },
          ],
        },
      }),
    /intent\.sourceReference does not match the reviewed family namespace/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...reminder,
          audit: reminder.audit.map((item) =>
            item.eventType === "alert_delivery_planned"
              ? {
                  ...item,
                  decisionReason:
                    "paper_target_transport_intent_ready",
                }
              : item,
          ),
        },
      }),
    /event\/reason is not allowed/,
    "Setup persistence must reject paper-family audit reasons.",
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...reminder,
          audit: reminder.audit.filter(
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
          ...reminder,
          deliveryIntents: [],
        },
      }),
    /planned non-price alert audit does not match a new delivery intent/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        occurredAt: "2026-12-05T14:44:59+05:30",
      }),
    /cannot precede delivery-intent evaluation/,
  );

  const noExpirySnapshot = setupDomain.createPaperSetupSnapshot({
    ...snapshot,
    opportunityVersionId: "opportunity-version-no-expiry-persist",
    validUntil: undefined,
  });
  const noExpiryPrevious =
    evaluator.emptyBackgroundAlertEvaluationState(accountScopeReference);
  const noExpiry = setupAlerts.evaluatePaperSetupExpiryAlerts({
    accountScopeReference,
    cycleReference: "cycle:no-expiry-persist",
    evaluatedAt: "2026-12-05T14:00:00+05:30",
    notificationIntent: true,
    setupSnapshot: noExpirySnapshot,
    state: noExpiryPrevious,
    policy,
  });
  const noExpiryCommand =
    persistence.createBackgroundAlertNonPricePersistenceCommand({
      family: "paper_setup_expiry",
      cycleReference: "cycle:no-expiry-persist",
      occurredAt: "2026-12-05T14:00:01+05:30",
      previousState: noExpiryPrevious,
      result: noExpiry,
    });
  assert.equal(
    noExpiryCommand.writes.filter(
      (item) => item.kind === "insert_delivery_intent",
    ).length,
    0,
  );

  const serialized = JSON.stringify({
    reminder: command,
    expired: expiredCommand,
  }).toLowerCase();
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
      `Setup persistence leaked forbidden material: ${forbidden}`,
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
      `Setup persistence contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Setup expiry persistence tests passed: reminder and expired transitions, shared CAS, setup-family namespaces/audits, cross-family state isolation, intent/audit atomic binding and side-effect-free safety verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
