import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-background-alert-transport-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/watchlists/background-alert-transport-lifecycle.ts",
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
    "Background alert transport lifecycle compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const transport = require(
    join(temp, "modules/watchlists/background-alert-transport-lifecycle.js"),
  );

  const intent = Object.freeze({
    deliveryIntentReference: "delivery-intent:test-1",
    episodeReference: "episode:test-1",
    accountScopeReference: "account-scope:test-1",
    alertId: "alert-test-1",
    instrumentKey: "NIFTY",
    direction: "above",
    target: 100,
    currentPrice: 101,
    observedAt: "2026-12-05T10:00:00+05:30",
    evaluatedAt: "2026-12-05T10:00:05+05:30",
    sourceReference: "market-source:test-1",
  });

  const policy = Object.freeze({
    policyReference: "background-alert-transport:test-v1",
    maxAttempts: 2,
    baseRetryDelaySeconds: 30,
    maxRetryDelaySeconds: 120,
  });

  function permit({
    permitReference = "channel-permit:test-1",
    accountScopeReference = intent.accountScopeReference,
    deliveryIntentReference = intent.deliveryIntentReference,
    channel = "web_push",
    issuedAt = "2026-12-05T09:59:00+05:30",
    validUntil = "2026-12-05T11:00:00+05:30",
  } = {}) {
    return Object.freeze({
      permitVersion: "nivedge-background-alert-channel-permit-v1",
      permitReference,
      accountScopeReference,
      deliveryIntentReference,
      channel,
      issuedAt,
      validUntil,
    });
  }

  function observation({
    attemptReference,
    observedAt = "2026-12-05T10:00:10+05:30",
    outcome,
    outcomeReference,
    providerAcknowledgementReference,
    failureCode,
  }) {
    return Object.freeze({
      observationVersion:
        "nivedge-background-alert-transport-observation-v1",
      attemptReference,
      observedAt,
      outcome,
      outcomeReference,
      ...(providerAcknowledgementReference === undefined
        ? {}
        : { providerAcknowledgementReference }),
      ...(failureCode === undefined ? {} : { failureCode }),
    });
  }

  assert.throws(
    () =>
      transport.createBackgroundAlertTransportLifecycleState({
        ...intent,
        evaluatedAt: "2026-12-05T09:59:59+05:30",
      }),
    /cannot precede intent\.observedAt/,
  );

  assert.throws(
    () =>
      transport.createBackgroundAlertTransportLifecycleState({
        ...domainIntent,
        sourceReference: " ",
      }),
    /intent\.sourceReference is required/,
    "Generic transport intent still requires bounded provenance.",
  );

  const domainIntent = Object.freeze({
    deliveryIntentReference: "delivery-intent:domain-alert-1",
    episodeReference: "episode:domain-alert-1",
    accountScopeReference: "account-scope:domain-alert-1",
    alertId: "paper-boundary:position-1",
    observedAt: "2026-12-05T10:00:00+05:30",
    evaluatedAt: "2026-12-05T10:00:02+05:30",
    sourceReference: "paper-mark:position-1:stop-loss",
  });
  const domainInitial =
    transport.createBackgroundAlertTransportLifecycleState(domainIntent);
  const domainPlan = transport.planBackgroundAlertTransportAttempt({
    intent: domainIntent,
    state: domainInitial,
    permit: {
      permitVersion: "nivedge-background-alert-channel-permit-v1",
      permitReference: "channel-permit:domain-alert-1",
      accountScopeReference: domainIntent.accountScopeReference,
      deliveryIntentReference: domainIntent.deliveryIntentReference,
      channel: "web_push",
      issuedAt: "2026-12-05T09:59:00+05:30",
      validUntil: "2026-12-05T11:00:00+05:30",
    },
    policy,
    plannedAt: "2026-12-05T10:00:03+05:30",
  });
  assert.equal(domainInitial.status, "ready");
  assert.equal(domainPlan.state.status, "attempt_planned");
  assert.equal(
    domainPlan.plan.deliveryIntentReference,
    domainIntent.deliveryIntentReference,
    "Transport must accept a valid non-price alert delivery envelope.",
  );

  const initial = transport.createBackgroundAlertTransportLifecycleState(intent);
  assert.equal(initial.status, "ready");
  assert.equal(initial.attemptsPlanned, 0);
  assert.equal(initial.userDeliveryConfirmed, false);
  assert.equal(initial.orderExecutionAllowed, false);
  assert.throws(
    () =>
      transport.validateBackgroundAlertTransportLifecycleState({
        ...initial,
        lastOutcomeReference: "outcome:stale",
      }),
    /ready transport state contains attempt evidence/,
  );
  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: initial,
        permit: permit(),
        policy,
        plannedAt: "2026-12-05T10:00:04+05:30",
      }),
    /cannot precede delivery-intent evaluation/,
  );

  const first = transport.planBackgroundAlertTransportAttempt({
    intent,
    state: initial,
    permit: permit(),
    policy,
    plannedAt: "2026-12-05T10:00:06+05:30",
  });
  const firstAgain = transport.planBackgroundAlertTransportAttempt({
    intent,
    state: initial,
    permit: permit(),
    policy,
    plannedAt: "2026-12-05T10:00:06+05:30",
  });

  assert.equal(first.state.status, "attempt_planned");
  assert.equal(first.state.attemptsPlanned, 1);
  assert.equal(first.plan.attemptNumber, 1);
  assert.equal(first.plan.channel, "web_push");
  assert.equal(first.plan.transportExecutedByContract, false);
  assert.equal(first.plan.userDeliveryConfirmed, false);
  assert.equal(first.plan.orderExecutionAllowed, false);
  assert.equal(first.audit.eventType, "transport_attempt_planned");
  assert.equal(
    first.plan.attemptReference,
    firstAgain.plan.attemptReference,
    "Equivalent plan input must produce the same deterministic attempt identity.",
  );
  assert.equal(
    first.plan.policySnapshotReference,
    first.state.policySnapshotReference,
    "Attempt and state must bind the same exact policy snapshot.",
  );

  const acknowledged = transport.applyBackgroundAlertTransportObservation({
    intent,
    state: first.state,
    plan: first.plan,
    policy,
    observation: observation({
      attemptReference: first.plan.attemptReference,
      outcome: "provider_acknowledged",
      outcomeReference: "transport-outcome:ack-1",
      providerAcknowledgementReference: "provider-ack:1",
    }),
  });
  assert.equal(acknowledged.state.status, "provider_acknowledged");
  assert.equal(acknowledged.state.userDeliveryConfirmed, false);
  assert.equal(acknowledged.state.providerAcknowledgementReference, "provider-ack:1");
  assert.equal(
    acknowledged.audit.decisionReason,
    "provider_acknowledged_transport_not_end_user_delivery",
  );
  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: acknowledged.state,
        permit: permit(),
        policy,
        plannedAt: "2026-12-05T10:00:20+05:30",
      }),
    /not eligible for a new attempt/,
  );

  const retryFirst = transport.planBackgroundAlertTransportAttempt({
    intent,
    state: initial,
    permit: permit({ permitReference: "channel-permit:retry-1" }),
    policy,
    plannedAt: "2026-12-05T10:01:00+05:30",
  });
  const retryable = transport.applyBackgroundAlertTransportObservation({
    intent,
    state: retryFirst.state,
    plan: retryFirst.plan,
    policy,
    observation: observation({
      attemptReference: retryFirst.plan.attemptReference,
      observedAt: "2026-12-05T10:01:05+05:30",
      outcome: "retryable_failure",
      outcomeReference: "transport-outcome:retryable-1",
      failureCode: "provider_rate_limited",
    }),
  });
  assert.equal(retryable.state.status, "retry_wait");
  assert.equal(
    retryable.state.nextAttemptNotBefore,
    "2026-12-05T04:31:35.000Z",
    "First retry delay must be exactly the configured 30 seconds.",
  );
  assert.equal(retryable.audit.eventType, "transport_retry_scheduled");

  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: retryable.state,
        permit: permit({
          permitReference: "channel-permit:retry-early",
          issuedAt: "2026-12-05T10:01:00+05:30",
        }),
        policy,
        plannedAt: "2026-12-05T10:01:34+05:30",
      }),
    /retry is not yet eligible/,
  );

  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: retryable.state,
        permit: permit({
          permitReference: "channel-permit:channel-switch",
          channel: "email",
          issuedAt: "2026-12-05T10:01:00+05:30",
        }),
        policy,
        plannedAt: "2026-12-05T10:01:35+05:30",
      }),
    /must remain bound to the original channel/,
  );

  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: retryable.state,
        permit: permit({
          permitReference: "channel-permit:policy-drift",
          issuedAt: "2026-12-05T10:01:00+05:30",
        }),
        policy: {
          ...policy,
          maxAttempts: 3,
        },
        plannedAt: "2026-12-05T10:01:35+05:30",
      }),
    /policy snapshot changed/,
    "Retry policy values must not drift under an existing lifecycle.",
  );

  const retrySecond = transport.planBackgroundAlertTransportAttempt({
    intent,
    state: retryable.state,
    permit: permit({
      permitReference: "channel-permit:retry-2",
      issuedAt: "2026-12-05T10:01:00+05:30",
    }),
    policy,
    plannedAt: "2026-12-05T10:01:35+05:30",
  });
  assert.equal(retrySecond.plan.attemptNumber, 2);
  assert.notEqual(
    retrySecond.plan.attemptReference,
    retryFirst.plan.attemptReference,
  );

  const exhausted = transport.applyBackgroundAlertTransportObservation({
    intent,
    state: retrySecond.state,
    plan: retrySecond.plan,
    policy,
    observation: observation({
      attemptReference: retrySecond.plan.attemptReference,
      observedAt: "2026-12-05T10:01:40+05:30",
      outcome: "retryable_failure",
      outcomeReference: "transport-outcome:retryable-2",
      failureCode: "provider_temporarily_unavailable",
    }),
  });
  assert.equal(exhausted.state.status, "terminal_failed");
  assert.equal(exhausted.state.terminalReason, "retry_attempt_limit_exhausted");
  assert.equal(exhausted.audit.eventType, "transport_retry_exhausted");

  const terminalPlan = transport.planBackgroundAlertTransportAttempt({
    intent,
    state: initial,
    permit: permit({ permitReference: "channel-permit:terminal" }),
    policy,
    plannedAt: "2026-12-05T10:02:00+05:30",
  });
  const terminal = transport.applyBackgroundAlertTransportObservation({
    intent,
    state: terminalPlan.state,
    plan: terminalPlan.plan,
    policy,
    observation: observation({
      attemptReference: terminalPlan.plan.attemptReference,
      observedAt: "2026-12-05T10:02:05+05:30",
      outcome: "terminal_failure",
      outcomeReference: "transport-outcome:terminal",
      failureCode: "destination_invalid",
    }),
  });
  assert.equal(terminal.state.status, "terminal_failed");
  assert.equal(terminal.state.terminalReason, "destination_invalid");
  assert.equal(terminal.audit.eventType, "transport_terminal_failed");

  const ambiguousPlan = transport.planBackgroundAlertTransportAttempt({
    intent,
    state: initial,
    permit: permit({ permitReference: "channel-permit:ambiguous" }),
    policy,
    plannedAt: "2026-12-05T10:03:00+05:30",
  });
  const ambiguous = transport.applyBackgroundAlertTransportObservation({
    intent,
    state: ambiguousPlan.state,
    plan: ambiguousPlan.plan,
    policy,
    observation: observation({
      attemptReference: ambiguousPlan.plan.attemptReference,
      observedAt: "2026-12-05T10:03:05+05:30",
      outcome: "transport_unknown",
      outcomeReference: "transport-outcome:unknown",
    }),
  });
  assert.equal(ambiguous.state.status, "ambiguous_manual_review");
  assert.equal(
    ambiguous.state.terminalReason,
    "transport_outcome_ambiguous_no_automatic_retry",
  );
  assert.equal(ambiguous.audit.eventType, "transport_ambiguous_manual_review");
  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: ambiguous.state,
        permit: permit({ permitReference: "channel-permit:no-auto-retry" }),
        policy,
        plannedAt: "2026-12-05T10:04:00+05:30",
      }),
    /not eligible for a new attempt/,
    "Ambiguous transport must never auto-retry.",
  );

  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: initial,
        permit: permit({ accountScopeReference: "account-scope:other" }),
        policy,
        plannedAt: "2026-12-05T10:00:06+05:30",
      }),
    /does not bind the delivery intent\/account scope/,
  );

  assert.throws(
    () =>
      transport.planBackgroundAlertTransportAttempt({
        intent,
        state: initial,
        permit: permit({
          issuedAt: "2026-12-05T10:05:00+05:30",
          validUntil: "2026-12-05T10:06:00+05:30",
        }),
        policy,
        plannedAt: "2026-12-05T10:00:06+05:30",
      }),
    /not valid at plannedAt/,
  );

  assert.throws(
    () =>
      transport.applyBackgroundAlertTransportObservation({
        intent,
        state: first.state,
        plan: first.plan,
        policy,
        observation: observation({
          attemptReference: "attempt:other",
          outcome: "transport_unknown",
          outcomeReference: "transport-outcome:wrong-attempt",
        }),
      }),
    /binds another attempt/,
  );

  assert.throws(
    () =>
      transport.applyBackgroundAlertTransportObservation({
        intent,
        state: first.state,
        plan: first.plan,
        policy,
        observation: observation({
          attemptReference: first.plan.attemptReference,
          observedAt: "2026-12-05T10:00:05+05:30",
          outcome: "transport_unknown",
          outcomeReference: "transport-outcome:too-early",
        }),
      }),
    /cannot precede the planned attempt/,
  );

  assert.throws(
    () =>
      transport.applyBackgroundAlertTransportObservation({
        intent,
        state: first.state,
        plan: first.plan,
        policy,
        observation: observation({
          attemptReference: first.plan.attemptReference,
          outcome: "provider_acknowledged",
          outcomeReference: "transport-outcome:missing-ack",
        }),
      }),
    /provider acknowledgement observation is incomplete/,
  );

  const serialized = JSON.stringify({
    plan: first.plan,
    state: first.state,
    audit: first.audit,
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
      `Transport contract leaked forbidden material: ${forbidden}`,
    );
  }

  for (const audit of [
    first.audit,
    acknowledged.audit,
    retryable.audit,
    exhausted.audit,
    terminal.audit,
    ambiguous.audit,
  ]) {
    assert.equal(audit.transportExecutedByContract, false);
    assert.equal(audit.userDeliveryConfirmed, false);
    assert.equal(audit.orderExecutionAllowed, false);
  }

  const source =
    readFileSync(
      "src/modules/watchlists/background-alert-transport-lifecycle.ts",
      "utf8",
    ) +
    "\n" +
    readFileSync(
      "src/modules/watchlists/background-alert-transport-intent.ts",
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
      `Transport lifecycle contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Background alert transport lifecycle tests passed: permit binding, exact policy snapshot identity, provider-ack separation, capped explicit retry, retry exhaustion, terminal/ambiguous handling, chronology and side-effect-free boundaries verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
