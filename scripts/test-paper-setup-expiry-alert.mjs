import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-setup-expiry-alert-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/watchlists/paper-setup-expiry-alert.ts",
      "src/modules/watchlists/paper-position-boundary-alert.ts",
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
    "Setup expiry alert compilation failed.\n" +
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
  const transport = require(
    join(temp, "modules/watchlists/background-alert-transport-lifecycle.js"),
  );

  const snapshot = setupDomain.createPaperSetupSnapshot({
    snapshotVersion: "paper-setup-snapshot-v2",
    opportunityId: "opportunity-expiry-001",
    opportunityVersionId: "opportunity-version-expiry-001",
    opportunityVersionNumber: 4,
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
    policyReference: "setup-expiry-alert:test-v1",
    reminderLeadSeconds: 60 * 60,
  });

  function state() {
    return evaluator.emptyBackgroundAlertEvaluationState(
      "account-scope:setup-expiry",
    );
  }

  function evaluate({
    evaluatedAt,
    notificationIntent = true,
    setupSnapshot = snapshot,
    currentState = state(),
    currentPolicy = policy,
  }) {
    return setupAlerts.evaluatePaperSetupExpiryAlerts({
      accountScopeReference: "account-scope:setup-expiry",
      cycleReference: "cycle:setup-expiry",
      evaluatedAt,
      notificationIntent,
      setupSnapshot,
      state: currentState,
      policy: currentPolicy,
    });
  }

  const unrelatedState = {
    version: 1,
    accountScopeReference: "account-scope:setup-expiry",
    episodes: [
      {
        alertId: "price-existing",
        alertDefinitionReference: "price-definition:existing",
        episodeReference: "price-episode:existing",
        firstTriggeredAt: "2026-12-05T13:00:00+05:30",
        lastEvaluatedAt: "2026-12-05T13:05:00+05:30",
        deliveryState: "deferred_intent",
      },
    ],
  };

  const beforeReminder = evaluate({
    evaluatedAt: "2026-12-05T14:00:00+05:30",
    currentState: unrelatedState,
  });
  assert.equal(beforeReminder.lifecycleState, "before_reminder");
  assert.equal(beforeReminder.deliveryIntents.length, 0);
  assert.equal(
    beforeReminder.state.episodes.some(
      (item) => item.alertId === "price-existing",
    ),
    true,
    "Setup expiry evaluation must preserve unrelated alert episodes.",
  );

  const reminderDeferred = evaluate({
    evaluatedAt: "2026-12-05T14:45:00+05:30",
    notificationIntent: false,
  });
  assert.equal(reminderDeferred.lifecycleState, "reminder_window");
  assert.equal(reminderDeferred.deliveryIntents.length, 0);
  assert.equal(reminderDeferred.state.episodes.length, 1);
  assert.match(reminderDeferred.state.episodes[0].alertId, /^setup-reminder:/);
  assert.equal(
    reminderDeferred.state.episodes[0].deliveryState,
    "deferred_intent",
  );
  assert.ok(reminderDeferred.state.episodes[0].triggerEvidenceReference);
  assert.ok(
    reminderDeferred.audit.some(
      (item) =>
        item.eventType === "alert_delivery_deferred_intent" &&
        item.decisionReason === "account_notification_intent_off",
    ),
  );

  const reminderEnabled = evaluate({
    evaluatedAt: "2026-12-05T14:50:00+05:30",
    notificationIntent: true,
    currentState: reminderDeferred.state,
  });
  assert.equal(reminderEnabled.deliveryIntents.length, 1);
  assert.equal(reminderEnabled.state.episodes[0].deliveryState, "planned");
  assert.equal(
    reminderEnabled.state.episodes[0].episodeReference,
    reminderDeferred.state.episodes[0].episodeReference,
    "Enabling notifications inside the reminder window must reuse the first episode.",
  );
  assert.equal(
    reminderEnabled.deliveryIntents[0].observedAt,
    "2026-12-05T14:45:00+05:30",
    "Deferred setup reminder must retain the first evaluated trigger time.",
  );
  assert.equal(
    reminderEnabled.deliveryIntents[0].sourceReference,
    reminderDeferred.state.episodes[0].triggerEvidenceReference,
    "Deferred setup reminder must retain first trigger evidence.",
  );

  const transportState =
    transport.createBackgroundAlertTransportLifecycleState(
      reminderEnabled.deliveryIntents[0],
    );
  const transportPlan = transport.planBackgroundAlertTransportAttempt({
    intent: reminderEnabled.deliveryIntents[0],
    state: transportState,
    permit: {
      permitVersion: "nivedge-background-alert-channel-permit-v1",
      permitReference: "permit:setup-expiry-reminder",
      accountScopeReference: "account-scope:setup-expiry",
      deliveryIntentReference:
        reminderEnabled.deliveryIntents[0].deliveryIntentReference,
      channel: "web_push",
      issuedAt: "2026-12-05T14:49:00+05:30",
      validUntil: "2026-12-05T15:20:00+05:30",
    },
    policy: {
      policyReference: "transport:setup-expiry-test-v1",
      maxAttempts: 2,
      baseRetryDelaySeconds: 30,
      maxRetryDelaySeconds: 120,
    },
    plannedAt: "2026-12-05T14:50:01+05:30",
  });
  assert.equal(transportPlan.state.status, "attempt_planned");

  const reminderSustained = evaluate({
    evaluatedAt: "2026-12-05T15:00:00+05:30",
    currentState: reminderEnabled.state,
  });
  assert.equal(reminderSustained.deliveryIntents.length, 0);
  assert.ok(
    reminderSustained.audit.some(
      (item) => item.eventType === "alert_trigger_deduplicated",
    ),
  );

  const recapturedSnapshot = setupDomain.createPaperSetupSnapshot({
    ...snapshot,
    capturedAt: "2026-12-05T09:20:00+05:30",
  });
  const recapturedSustained = evaluate({
    evaluatedAt: "2026-12-05T15:02:00+05:30",
    setupSnapshot: recapturedSnapshot,
    currentState: reminderSustained.state,
  });
  assert.equal(recapturedSustained.deliveryIntents.length, 0);
  assert.equal(
    recapturedSustained.state.episodes.find((item) =>
      item.alertId.startsWith("setup-reminder:"),
    )?.episodeReference,
    reminderSustained.state.episodes.find((item) =>
      item.alertId.startsWith("setup-reminder:"),
    )?.episodeReference,
    "Recapturing the same opportunity version must not manufacture definition drift or a duplicate reminder.",
  );

  assert.throws(
    () =>
      evaluate({
        evaluatedAt: "2026-12-05T15:04:00+05:30",
        currentState: reminderSustained.state,
        currentPolicy: {
          ...policy,
          policyReference: "setup-expiry-alert:test-v2",
        },
      }),
    /does not match the current definition/,
    "Changing the reminder policy reference during an active episode must fail closed.",
  );

  assert.throws(
    () =>
      evaluate({
        evaluatedAt: "2026-12-05T15:05:00+05:30",
        currentState: reminderSustained.state,
        currentPolicy: {
          ...policy,
          reminderLeadSeconds: 2 * 60 * 60,
        },
      }),
    /does not match the current definition/,
    "Changing reminder policy during an active episode must fail closed.",
  );

  const expired = evaluate({
    evaluatedAt: "2026-12-05T15:31:00+05:30",
    currentState: reminderSustained.state,
  });
  assert.equal(expired.lifecycleState, "expired");
  assert.equal(expired.deliveryIntents.length, 1);
  assert.match(expired.deliveryIntents[0].alertId, /^setup-expired:/);
  assert.equal(
    expired.state.episodes.some(
      (item) => item.alertId.startsWith("setup-reminder:"),
    ),
    false,
    "Reminder episode must be re-armed/removed once the setup expires.",
  );
  assert.equal(
    expired.state.episodes.some(
      (item) => item.alertId.startsWith("setup-expired:"),
    ),
    true,
  );
  assert.ok(
    expired.audit.some(
      (item) =>
        item.eventType === "alert_rearmed" &&
        item.decisionReason === "setup_expired",
    ),
  );
  assert.ok(
    expired.audit.some(
      (item) =>
        item.eventType === "alert_trigger_started" &&
        item.decisionReason === "setup_validity_expired",
    ),
  );

  const expiredSustained = evaluate({
    evaluatedAt: "2026-12-05T15:40:00+05:30",
    currentState: expired.state,
  });
  assert.equal(expiredSustained.deliveryIntents.length, 0);
  assert.ok(
    expiredSustained.audit.some(
      (item) => item.eventType === "alert_trigger_deduplicated",
    ),
  );

  const noExpirySnapshot = setupDomain.createPaperSetupSnapshot({
    ...snapshot,
    opportunityVersionId: "opportunity-version-no-expiry",
    validUntil: undefined,
  });
  const noExpiry = evaluate({
    evaluatedAt: "2026-12-05T15:00:00+05:30",
    setupSnapshot: noExpirySnapshot,
  });
  assert.equal(noExpiry.lifecycleState, "no_expiry");
  assert.equal(noExpiry.deliveryIntents.length, 0);
  assert.equal(noExpiry.state.episodes.length, 0);

  assert.throws(
    () =>
      evaluate({
        evaluatedAt: "2026-12-05T09:14:59+05:30",
      }),
    /cannot precede setupSnapshot\.capturedAt/,
  );

  const oversizedIdentitySnapshot = setupDomain.createPaperSetupSnapshot({
    ...snapshot,
    opportunityVersionId: "x".repeat(300),
  });
  assert.throws(
    () =>
      evaluate({
        evaluatedAt: "2026-12-05T14:45:00+05:30",
        setupSnapshot: oversizedIdentitySnapshot,
      }),
    /setupSnapshot\.opportunityVersionId is invalid/,
    "Alert boundary must bound setup identity fields independently of display-domain text.",
  );

  assert.throws(
    () =>
      setupAlerts.evaluatePaperSetupExpiryAlerts({
        accountScopeReference: "account-scope:setup-expiry",
        cycleReference: "cycle:wrong-scope",
        evaluatedAt: "2026-12-05T14:45:00+05:30",
        notificationIntent: true,
        setupSnapshot: snapshot,
        state: evaluator.emptyBackgroundAlertEvaluationState(
          "account-scope:other",
        ),
        policy,
      }),
    /another account scope/,
  );

  const changedSnapshot = setupDomain.createPaperSetupSnapshot({
    ...snapshot,
    validUntil: "2026-12-05T16:00:00+05:30",
  });
  assert.throws(
    () =>
      evaluate({
        evaluatedAt: "2026-12-05T15:05:00+05:30",
        setupSnapshot: changedSnapshot,
        currentState: reminderSustained.state,
      }),
    /does not match the current definition/,
    "Changing immutable setup validity during an active reminder episode must fail closed.",
  );

  const serialized = JSON.stringify({
    state: expired.state,
    deliveryIntents: expired.deliveryIntents,
    audit: expired.audit,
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
      `Setup expiry alert leaked forbidden material: ${forbidden}`,
    );
  }

  const source =
    readFileSync(
      "src/modules/watchlists/paper-setup-expiry-alert.ts",
      "utf8",
    ) +
    "\n" +
    readFileSync(
      "src/modules/watchlists/background-domain-alert-condition.ts",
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
      `Setup expiry alert contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Setup expiry alert tests passed: validated setup chronology, reminder/expired state, shared domain-alert transitions, notification-intent deferral, sustained deduplication, immutable definition binding, transport reuse and side-effect-free boundaries verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
