import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-attention-persist-"));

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
      "src/modules/watchlists/broker-connection-attention-alert.ts",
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
    "Broker attention persistence compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const evaluator = require(
    join(temp, "modules/watchlists/background-alert-evaluation.js"),
  );
  const brokerAlerts = require(
    join(temp, "modules/watchlists/broker-connection-attention-alert.js"),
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

  const accountScopeReference = "account-scope:broker-attention-persist";
  const policy = Object.freeze({
    policyReference: "broker-attention:persistence-v1",
    maximumSnapshotAgeSeconds: 120,
    maximumActiveSyncAgeSeconds: 300,
  });

  function snapshot({
    status = "degraded",
    requiresReauthorization = false,
    lastSuccessfulSyncAt = "2026-12-05T10:00:00+05:30",
    includeLastSuccessfulSyncAt = true,
    observedAt = "2026-12-05T10:01:00+05:30",
    sourceReference = "fixture:broker-attention:persist",
    unexpectedDisruption,
  } = {}) {
    return {
      snapshotVersion:
        "nivedge-broker-connection-attention-snapshot-v1",
      connection: {
        id: "broker-connection-persist-001",
        brokerCode: "zerodha_kite",
        status,
        capabilities: ["read_positions", "read_holdings"],
        ...(includeLastSuccessfulSyncAt
          ? { lastSuccessfulSyncAt }
          : {}),
        requiresReauthorization,
      },
      observedAt,
      sourceReference,
      ...(unexpectedDisruption === undefined
        ? {}
        : { unexpectedDisruption }),
    };
  }

  const unrelatedPriceEpisode = {
    alertId: "price-existing",
    alertDefinitionReference: "price-definition:existing",
    episodeReference: "price-episode:existing",
    firstTriggeredAt: "2026-12-05T09:45:00+05:30",
    lastEvaluatedAt: "2026-12-05T09:50:00+05:30",
    deliveryState: "deferred_intent",
  };
  const unrelatedSetupEpisode = {
    alertId:
      "setup-reminder:0123456789abcdef0123456789abcdef0123456789abcdef",
    alertDefinitionReference:
      "nivedge-paper-setup-expiry-definition-v1:" + "1".repeat(64),
    episodeReference:
      "nivedge-paper-setup-expiry-episode-v1:" + "2".repeat(64),
    firstTriggeredAt: "2026-12-05T09:51:00+05:30",
    lastEvaluatedAt: "2026-12-05T09:52:00+05:30",
    deliveryState: "deferred_intent",
    triggerEvidenceReference:
      "nivedge-paper-setup-expiry-evidence-v1:" + "3".repeat(64),
  };
  const previousState = {
    version: 1,
    accountScopeReference,
    episodes: [unrelatedPriceEpisode, unrelatedSetupEpisode],
  };

  function evaluate({
    currentSnapshot = snapshot(),
    evaluatedAt = "2026-12-05T10:01:05+05:30",
    notificationIntent = true,
    state = previousState,
    cycleReference = "cycle:broker-attention-persist",
  } = {}) {
    return brokerAlerts.evaluateBrokerConnectionAttentionAlerts({
      accountScopeReference,
      cycleReference,
      evaluatedAt,
      notificationIntent,
      snapshot: currentSnapshot,
      state,
      policy,
    });
  }

  const degraded = evaluate();
  assert.equal(degraded.attentionKind, "degraded");
  assert.equal(degraded.deliveryIntents.length, 1);
  assert.equal(
    degraded.state.episodes.some((item) => item.alertId === "price-existing"),
    true,
  );
  assert.equal(
    degraded.state.episodes.some((item) =>
      item.alertId.startsWith("setup-reminder:"),
    ),
    true,
  );

  const commandInput = {
    family: "broker_connection_attention",
    cycleReference: "cycle:broker-attention-persist",
    occurredAt: "2026-12-05T10:01:06+05:30",
    previousState,
    result: degraded,
  };
  const command =
    persistence.createBackgroundAlertNonPricePersistenceCommand(commandInput);
  const retry =
    persistence.createBackgroundAlertNonPricePersistenceCommand(commandInput);

  assert.equal(command.family, "broker_connection_attention");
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
    degraded.audit.length,
  );
  assert.equal(writes("replace_evaluation_state").length, 1);
  assert.equal(writes("insert_delivery_intent").length, 1);
  assert.equal(writes("record_command_receipt").length, 1);
  assert.equal(
    preconditions("evaluation_state_matches")[0].expectedSnapshotReference,
    pricePersistence.backgroundAlertEvaluationStateSnapshotReference(
      previousState,
    ),
    "Broker attention persistence must reuse the exact shared evaluation-state CAS fingerprint.",
  );
  assert.equal(
    writes("insert_delivery_intent")[0].family,
    "broker_connection_attention",
  );

  const intentionalDisconnected = evaluate({
    cycleReference: "cycle:broker-intentional-disconnect",
    evaluatedAt: "2026-12-05T10:02:05+05:30",
    currentSnapshot: snapshot({
      status: "disconnected",
      observedAt: "2026-12-05T10:02:00+05:30",
      sourceReference: "fixture:broker:intentional-disconnect",
    }),
  });
  assert.equal(intentionalDisconnected.attentionKind, null);
  assert.equal(intentionalDisconnected.deliveryIntents.length, 0);
  const intentionalCommand =
    persistence.createBackgroundAlertNonPricePersistenceCommand({
      family: "broker_connection_attention",
      cycleReference: "cycle:broker-intentional-disconnect",
      occurredAt: "2026-12-05T10:02:06+05:30",
      previousState,
      result: intentionalDisconnected,
    });
  assert.equal(
    intentionalCommand.writes.filter(
      (item) => item.kind === "insert_delivery_intent",
    ).length,
    0,
    "Intentional disconnect must not become a persisted notification intent.",
  );

  const unexpectedDisconnected = evaluate({
    cycleReference: "cycle:broker-unexpected-disconnect",
    evaluatedAt: "2026-12-05T10:03:05+05:30",
    currentSnapshot: snapshot({
      status: "disconnected",
      observedAt: "2026-12-05T10:03:00+05:30",
      sourceReference: "fixture:broker:unexpected-disconnect",
      unexpectedDisruption: {
        evidenceVersion:
          "nivedge-broker-connection-disruption-evidence-v1",
        kind: "disconnected",
        observedAt: "2026-12-05T10:02:59+05:30",
        sourceReference: "fixture:broker:disconnect-failure",
      },
    }),
  });
  assert.equal(unexpectedDisconnected.attentionKind, "disconnected");
  assert.equal(unexpectedDisconnected.deliveryIntents.length, 1);
  const unexpectedCommand =
    persistence.createBackgroundAlertNonPricePersistenceCommand({
      family: "broker_connection_attention",
      cycleReference: "cycle:broker-unexpected-disconnect",
      occurredAt: "2026-12-05T10:03:06+05:30",
      previousState,
      result: unexpectedDisconnected,
    });
  assert.equal(
    unexpectedCommand.writes.filter(
      (item) => item.kind === "insert_delivery_intent",
    ).length,
    1,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...degraded,
          state: {
            ...degraded.state,
            episodes: degraded.state.episodes.map((episode) =>
              episode.alertId === "price-existing"
                ? {
                    ...episode,
                    lastEvaluatedAt: "2026-12-05T09:51:00+05:30",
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
          ...degraded,
          state: {
            ...degraded.state,
            episodes: degraded.state.episodes.map((episode) =>
              episode.alertId.startsWith("setup-reminder:")
                ? {
                    ...episode,
                    lastEvaluatedAt: "2026-12-05T09:53:00+05:30",
                  }
                : episode,
            ),
          },
        },
      }),
    /must not modify unrelated alert episodes/,
    "Broker persistence must not mutate setup-expiry episodes.",
  );

  const brokerEpisode = degraded.state.episodes.find((item) =>
    item.alertId.startsWith("broker-degraded:"),
  );
  assert.ok(brokerEpisode);

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...degraded,
          state: {
            ...degraded.state,
            episodes: degraded.state.episodes.map((episode) =>
              episode.alertId === brokerEpisode.alertId
                ? {
                    ...episode,
                    triggerEvidenceReference: "wrong-broker-evidence",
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
          ...degraded,
          deliveryIntents: [
            {
              ...degraded.deliveryIntents[0],
              sourceReference: "wrong-broker-evidence",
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
          ...degraded,
          audit: degraded.audit.map((item) =>
            item.eventType === "alert_delivery_planned"
              ? {
                  ...item,
                  decisionReason: "paper_target_transport_intent_ready",
                }
              : item,
          ),
        },
      }),
    /event\/reason is not allowed/,
    "Broker persistence must reject another family's audit reason.",
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        result: {
          ...degraded,
          audit: degraded.audit.filter(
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
          ...degraded,
          deliveryIntents: [],
        },
      }),
    /planned non-price alert audit does not match a new delivery intent/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        occurredAt: "2026-12-05T10:01:04+05:30",
      }),
    /cannot precede delivery-intent evaluation/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertNonPricePersistenceCommand({
        ...commandInput,
        family: "future_alert_family",
      }),
    /non-price alert family is unsupported/,
  );

  const serialized = JSON.stringify({
    command,
    intentionalCommand,
    unexpectedCommand,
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
      `Broker attention persistence leaked forbidden material: ${forbidden}`,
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
      `Broker attention persistence must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Broker attention persistence tests passed: explicit family namespace validation, shared state CAS, unrelated-family isolation, intentional disconnect suppression, unexpected-disruption intent persistence, audit binding and side-effect-free safety verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
