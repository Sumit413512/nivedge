import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-broker-attention-alert-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/watchlists/broker-connection-attention-alert.ts",
      "src/modules/watchlists/background-alert-transport-lifecycle.ts",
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
    "Broker attention alert compilation failed.\n" +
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
  const transport = require(
    join(temp, "modules/watchlists/background-alert-transport-lifecycle.js"),
  );

  const accountScopeReference = "account-scope:broker-attention";
  const policy = Object.freeze({
    policyReference: "broker-attention:test-v1",
    maximumSnapshotAgeSeconds: 120,
    maximumActiveSyncAgeSeconds: 300,
  });

  function emptyState() {
    return evaluator.emptyBackgroundAlertEvaluationState(
      accountScopeReference,
    );
  }

  function snapshot({
    status = "active",
    requiresReauthorization = false,
    lastSuccessfulSyncAt = "2026-12-05T10:00:00+05:30",
    includeLastSuccessfulSyncAt = true,
    observedAt = "2026-12-05T10:01:00+05:30",
    sourceReference = "fixture:broker-connection:1",
    capabilities = ["read_positions", "read_holdings"],
    unexpectedDisruption,
  } = {}) {
    return {
      snapshotVersion:
        "nivedge-broker-connection-attention-snapshot-v1",
      connection: {
        id: "broker-connection-001",
        brokerCode: "zerodha_kite",
        status,
        capabilities,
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

  function evaluate({
    evaluatedAt = "2026-12-05T10:01:05+05:30",
    notificationIntent = true,
    currentSnapshot = snapshot(),
    state = emptyState(),
    currentPolicy = policy,
    cycleReference = "cycle:broker-attention",
  } = {}) {
    return brokerAlerts.evaluateBrokerConnectionAttentionAlerts({
      accountScopeReference,
      cycleReference,
      evaluatedAt,
      notificationIntent,
      snapshot: currentSnapshot,
      state,
      policy: currentPolicy,
    });
  }

  const pending = evaluate({
    currentSnapshot: snapshot({
      status: "pending_authorization",
      includeLastSuccessfulSyncAt: false,
    }),
  });
  assert.equal(pending.attentionKind, null);
  assert.equal(pending.deliveryIntents.length, 0);
  assert.equal(pending.state.episodes.length, 0);
  assert.equal(pending.audit.length, 0);

  const healthy = evaluate();
  assert.equal(healthy.attentionKind, null);
  assert.equal(healthy.deliveryIntents.length, 0);
  assert.equal(healthy.state.episodes.length, 0);

  const unrelatedState = {
    version: 1,
    accountScopeReference,
    episodes: [
      {
        alertId: "price-existing",
        alertDefinitionReference: "price-definition:existing",
        episodeReference: "price-episode:existing",
        firstTriggeredAt: "2026-12-05T09:50:00+05:30",
        lastEvaluatedAt: "2026-12-05T09:55:00+05:30",
        deliveryState: "deferred_intent",
      },
    ],
  };

  const missingDeferred = evaluate({
    evaluatedAt: "2026-12-05T10:02:05+05:30",
    notificationIntent: false,
    currentSnapshot: snapshot({
      observedAt: "2026-12-05T10:02:00+05:30",
      includeLastSuccessfulSyncAt: false,
      sourceReference: "fixture:broker:sync-missing",
    }),
    state: unrelatedState,
  });
  assert.equal(missingDeferred.attentionKind, "sync_missing");
  assert.equal(missingDeferred.deliveryIntents.length, 0);
  assert.equal(
    missingDeferred.state.episodes.some(
      (item) => item.alertId === "price-existing",
    ),
    true,
  );
  const missingEpisode = missingDeferred.state.episodes.find((item) =>
    item.alertId.startsWith("broker-sync-missing:"),
  );
  assert.ok(missingEpisode);
  assert.equal(missingEpisode.deliveryState, "deferred_intent");
  assert.ok(missingEpisode.triggerEvidenceReference);

  const missingEnabled = evaluate({
    evaluatedAt: "2026-12-05T10:02:20+05:30",
    notificationIntent: true,
    currentSnapshot: snapshot({
      observedAt: "2026-12-05T10:02:15+05:30",
      includeLastSuccessfulSyncAt: false,
      sourceReference: "fixture:broker:sync-missing-sustained",
    }),
    state: missingDeferred.state,
  });
  assert.equal(missingEnabled.deliveryIntents.length, 1);
  assert.equal(
    missingEnabled.deliveryIntents[0].observedAt,
    "2026-12-05T10:02:00+05:30",
    "Enabling notifications must preserve the first missing-sync trigger time.",
  );
  assert.equal(
    missingEnabled.deliveryIntents[0].sourceReference,
    missingEpisode.triggerEvidenceReference,
    "Enabling notifications must preserve first missing-sync evidence.",
  );

  const transportState =
    transport.createBackgroundAlertTransportLifecycleState(
      missingEnabled.deliveryIntents[0],
    );
  const transportPlan = transport.planBackgroundAlertTransportAttempt({
    intent: missingEnabled.deliveryIntents[0],
    state: transportState,
    permit: {
      permitVersion: "nivedge-background-alert-channel-permit-v1",
      permitReference: "permit:broker-attention-1",
      accountScopeReference,
      deliveryIntentReference:
        missingEnabled.deliveryIntents[0].deliveryIntentReference,
      channel: "web_push",
      issuedAt: "2026-12-05T10:02:10+05:30",
      validUntil: "2026-12-05T10:10:00+05:30",
    },
    policy: {
      policyReference: "transport:broker-attention-test-v1",
      maxAttempts: 2,
      baseRetryDelaySeconds: 30,
      maxRetryDelaySeconds: 120,
    },
    plannedAt: "2026-12-05T10:02:21+05:30",
  });
  assert.equal(transportPlan.state.status, "attempt_planned");

  const missingSustained = evaluate({
    evaluatedAt: "2026-12-05T10:02:35+05:30",
    currentSnapshot: snapshot({
      observedAt: "2026-12-05T10:02:30+05:30",
      includeLastSuccessfulSyncAt: false,
      sourceReference: "fixture:broker:sync-missing-still",
    }),
    state: missingEnabled.state,
  });
  assert.equal(missingSustained.deliveryIntents.length, 0);
  assert.ok(
    missingSustained.audit.some(
      (item) => item.eventType === "alert_trigger_deduplicated",
    ),
  );

  const recovered = evaluate({
    evaluatedAt: "2026-12-05T10:03:05+05:30",
    currentSnapshot: snapshot({
      observedAt: "2026-12-05T10:03:00+05:30",
      lastSuccessfulSyncAt: "2026-12-05T10:02:55+05:30",
      sourceReference: "fixture:broker:healthy-again",
    }),
    state: missingSustained.state,
  });
  assert.equal(recovered.attentionKind, null);
  assert.equal(
    recovered.state.episodes.some((item) =>
      item.alertId.startsWith("broker-sync-missing:"),
    ),
    false,
  );
  assert.ok(
    recovered.audit.some(
      (item) =>
        item.eventType === "alert_rearmed" &&
        item.decisionReason === "broker_connection_attention_cleared",
    ),
  );

  const staleSync = evaluate({
    evaluatedAt: "2026-12-05T10:10:00+05:30",
    currentSnapshot: snapshot({
      observedAt: "2026-12-05T10:09:55+05:30",
      lastSuccessfulSyncAt: "2026-12-05T10:00:00+05:30",
      sourceReference: "fixture:broker:sync-stale",
    }),
  });
  assert.equal(staleSync.attentionKind, "sync_stale");
  assert.equal(staleSync.deliveryIntents.length, 1);
  assert.match(staleSync.deliveryIntents[0].alertId, /^broker-sync-stale:/);

  const degraded = evaluate({
    evaluatedAt: "2026-12-05T10:20:05+05:30",
    currentSnapshot: snapshot({
      status: "degraded",
      observedAt: "2026-12-05T10:20:00+05:30",
      lastSuccessfulSyncAt: "2026-12-05T10:19:30+05:30",
      sourceReference: "fixture:broker:degraded",
    }),
  });
  assert.equal(degraded.attentionKind, "degraded");
  assert.equal(degraded.deliveryIntents.length, 1);

  const reauth = evaluate({
    evaluatedAt: "2026-12-05T10:21:05+05:30",
    currentSnapshot: snapshot({
      status: "reauthorization_required",
      requiresReauthorization: true,
      observedAt: "2026-12-05T10:21:00+05:30",
      lastSuccessfulSyncAt: "2026-12-05T10:19:30+05:30",
      sourceReference: "fixture:broker:reauth",
    }),
    state: degraded.state,
  });
  assert.equal(reauth.attentionKind, "reauthorization_required");
  assert.equal(reauth.deliveryIntents.length, 1);
  assert.equal(
    reauth.state.episodes.some((item) =>
      item.alertId.startsWith("broker-degraded:"),
    ),
    false,
  );
  assert.equal(
    reauth.state.episodes.some((item) =>
      item.alertId.startsWith("broker-reauth:"),
    ),
    true,
  );
  assert.ok(
    reauth.audit.some(
      (item) =>
        item.eventType === "alert_rearmed" &&
        item.alertId.startsWith("broker-degraded:"),
    ),
    "Changing the authoritative attention condition must re-arm the prior issue.",
  );

  for (const [status, prefix] of [
    ["disconnected", "broker-disconnected:"],
    ["revoked", "broker-revoked:"],
  ]) {
    const intentional = evaluate({
      evaluatedAt: "2026-12-05T10:30:05+05:30",
      currentSnapshot: snapshot({
        status,
        observedAt: "2026-12-05T10:30:00+05:30",
        lastSuccessfulSyncAt: "2026-12-05T10:29:00+05:30",
        sourceReference: `fixture:broker:${status}:intentional`,
      }),
    });
    assert.equal(
      intentional.attentionKind,
      null,
      `${status} without explicit unexpected-disruption evidence must not alert.`,
    );
    assert.equal(intentional.deliveryIntents.length, 0);

    const result = evaluate({
      evaluatedAt: "2026-12-05T10:30:05+05:30",
      currentSnapshot: snapshot({
        status,
        observedAt: "2026-12-05T10:30:00+05:30",
        lastSuccessfulSyncAt: "2026-12-05T10:29:00+05:30",
        sourceReference: `fixture:broker:${status}:unexpected`,
        unexpectedDisruption: {
          evidenceVersion:
            "nivedge-broker-connection-disruption-evidence-v1",
          kind: status,
          observedAt: "2026-12-05T10:29:59+05:30",
          sourceReference: `fixture:broker:${status}:failure-evidence`,
        },
      }),
    });
    assert.equal(result.attentionKind, status);
    assert.equal(result.deliveryIntents.length, 1);
    assert.ok(result.deliveryIntents[0].alertId.startsWith(prefix));
  }

  const staleSnapshot = evaluate({
    evaluatedAt: "2026-12-05T10:25:00+05:30",
    currentSnapshot: snapshot({
      status: "reauthorization_required",
      requiresReauthorization: true,
      observedAt: "2026-12-05T10:20:00+05:30",
      lastSuccessfulSyncAt: "2026-12-05T10:19:30+05:30",
      sourceReference: "fixture:broker:stale-snapshot",
    }),
    state: reauth.state,
  });
  assert.equal(staleSnapshot.availability, "stale");
  assert.equal(staleSnapshot.deliveryIntents.length, 0);
  assert.equal(
    staleSnapshot.state.episodes.find((item) =>
      item.alertId.startsWith("broker-reauth:"),
    )?.episodeReference,
    reauth.state.episodes.find((item) =>
      item.alertId.startsWith("broker-reauth:"),
    )?.episodeReference,
    "Stale connection evidence must preserve an active attention episode.",
  );
  assert.ok(
    staleSnapshot.audit.some(
      (item) =>
        item.eventType === "alert_unavailable" &&
        item.decisionReason === "broker_connection_snapshot_stale",
    ),
  );

  const futureSnapshot = evaluate({
    evaluatedAt: "2026-12-05T10:40:00+05:30",
    currentSnapshot: snapshot({
      status: "degraded",
      observedAt: "2026-12-05T10:40:01+05:30",
      lastSuccessfulSyncAt: "2026-12-05T10:39:00+05:30",
      sourceReference: "fixture:broker:future",
    }),
  });
  assert.equal(futureSnapshot.availability, "future");
  assert.equal(futureSnapshot.deliveryIntents.length, 0);
  assert.ok(
    futureSnapshot.audit.some(
      (item) =>
        item.eventType === "alert_unavailable" &&
        item.decisionReason === "broker_connection_snapshot_from_future",
    ),
  );

  assert.throws(
    () =>
      evaluate({
        currentSnapshot: snapshot({
          status: "reauthorization_required",
          requiresReauthorization: false,
        }),
      }),
    /requires requiresReauthorization/,
  );

  assert.throws(
    () =>
      evaluate({
        currentSnapshot: snapshot({
          capabilities: ["read_positions", "read_positions"],
        }),
      }),
    /connection\.capabilities is invalid/,
  );

  assert.throws(
    () =>
      evaluate({
        currentSnapshot: snapshot({
          status: "disconnected",
          unexpectedDisruption: {
            evidenceVersion:
              "nivedge-broker-connection-disruption-evidence-v1",
            kind: "revoked",
            observedAt: "2026-12-05T10:00:59+05:30",
            sourceReference: "fixture:broker:wrong-disruption-kind",
          },
        }),
      }),
    /must match connection\.status/,
  );

  assert.throws(
    () =>
      evaluate({
        currentSnapshot: snapshot({
          status: "revoked",
          observedAt: "2026-12-05T10:01:00+05:30",
          unexpectedDisruption: {
            evidenceVersion:
              "nivedge-broker-connection-disruption-evidence-v1",
            kind: "revoked",
            observedAt: "2026-12-05T10:01:01+05:30",
            sourceReference: "fixture:broker:future-disruption-evidence",
          },
        }),
      }),
    /cannot postdate snapshot\.observedAt/,
  );


  assert.throws(
    () =>
      evaluate({
        currentSnapshot: snapshot({
          observedAt: "2026-12-05T10:01:00+05:30",
          lastSuccessfulSyncAt: "2026-12-05T10:01:01+05:30",
        }),
      }),
    /lastSuccessfulSyncAt cannot be later/,
  );

  assert.throws(
    () =>
      evaluate({
        currentSnapshot: {
          ...snapshot(),
          connection: {
            ...snapshot().connection,
            status: "future_status",
          },
        },
      }),
    /connection\.status is unsupported/,
  );

  const serialized = JSON.stringify({
    state: reauth.state,
    deliveryIntents: reauth.deliveryIntents,
    audit: reauth.audit,
    snapshot: reauth.snapshot,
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
      `Broker attention alert leaked forbidden material: ${forbidden}`,
    );
  }

  const source = readFileSync(
    "src/modules/watchlists/broker-connection-attention-alert.ts",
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
      `Broker attention contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Broker connection attention tests passed: validated current connection snapshots, prioritized issue selection, intent deferral/resume, dedupe/re-arm, stale/future evidence preservation, transport reuse and side-effect-free safety verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
