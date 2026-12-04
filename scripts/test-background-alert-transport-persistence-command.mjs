import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(
  join(tmpdir(), "nivedge-background-alert-transport-persistence-"),
);

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
      "src/modules/watchlists/background-alert-transport-persistence-command.ts",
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
    "Background alert transport persistence compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const lifecycle = require(
    join(temp, "modules/watchlists/background-alert-transport-lifecycle.js"),
  );
  const persistence = require(
    join(
      temp,
      "modules/watchlists/background-alert-transport-persistence-command.js",
    ),
  );

  const intent = Object.freeze({
    deliveryIntentReference: "delivery-intent:persistence-1",
    episodeReference: "episode:persistence-1",
    accountScopeReference: "account-scope:persistence-1",
    alertId: "alert-persistence-1",
    instrumentKey: "NIFTY",
    direction: "above",
    target: 100,
    currentPrice: 101,
    observedAt: "2026-12-05T10:00:00+05:30",
    evaluatedAt: "2026-12-05T10:00:05+05:30",
    sourceReference: "market-source:persistence-1",
  });

  const policy = Object.freeze({
    policyReference: "background-alert-transport:persistence-test-v1",
    maxAttempts: 2,
    baseRetryDelaySeconds: 30,
    maxRetryDelaySeconds: 120,
  });

  function permit({
    permitReference = "permit:persistence-1",
    channel = "web_push",
    issuedAt = "2026-12-05T09:59:00+05:30",
    validUntil = "2026-12-05T11:00:00+05:30",
  } = {}) {
    return Object.freeze({
      permitVersion: "nivedge-background-alert-channel-permit-v1",
      permitReference,
      accountScopeReference: intent.accountScopeReference,
      deliveryIntentReference: intent.deliveryIntentReference,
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

  function plan({
    state,
    permitReference,
    channel = "web_push",
    plannedAt,
  }) {
    return lifecycle.planBackgroundAlertTransportAttempt({
      intent,
      state,
      permit: permit({
        permitReference,
        channel,
        issuedAt: "2026-12-05T09:59:00+05:30",
      }),
      policy,
      plannedAt,
    });
  }

  function apply({ state, plan: attemptPlan, transportObservation }) {
    return lifecycle.applyBackgroundAlertTransportObservation({
      intent,
      state,
      plan: attemptPlan,
      observation: transportObservation,
      policy,
    });
  }

  const initial =
    lifecycle.createBackgroundAlertTransportLifecycleState(intent);

  const first = plan({
    state: initial,
    permitReference: "permit:first",
    plannedAt: "2026-12-05T10:00:06+05:30",
  });

  const firstCommandInput = {
    occurredAt: "2026-12-05T10:00:06+05:30",
    previousState: initial,
    result: first,
  };
  const firstCommand =
    persistence.createBackgroundAlertTransportPlanPersistenceCommand(
      firstCommandInput,
    );
  const firstCommandRetry =
    persistence.createBackgroundAlertTransportPlanPersistenceCommand(
      firstCommandInput,
    );

  assert.equal(
    firstCommandRetry.commandReference,
    firstCommand.commandReference,
    "Equivalent plan persistence input must produce one command reference.",
  );
  assert.equal(firstCommand.transitionKind, "attempt_planned");
  assert.equal(firstCommand.atomicity, "all_or_nothing");
  assert.equal(firstCommand.retrySemantics, "receipt_idempotent");
  assert.equal(firstCommand.conflictSemantics, "reload_and_recompute");
  assert.equal(firstCommand.databaseExecutedByContract, false);
  assert.equal(firstCommand.transportExecutedByContract, false);
  assert.equal(firstCommand.userDeliveryConfirmed, false);
  assert.equal(firstCommand.orderExecutionAllowed, false);

  const preconditions = (command, kind) =>
    command.preconditions.filter((item) => item.kind === kind);
  const writes = (command, kind) =>
    command.writes.filter((item) => item.kind === kind);

  assert.equal(preconditions(firstCommand, "command_receipt_absent").length, 1);
  assert.equal(
    preconditions(firstCommand, "delivery_intent_reference_exists").length,
    1,
  );
  assert.equal(
    preconditions(firstCommand, "transport_state_absent").length,
    1,
  );
  assert.equal(
    preconditions(firstCommand, "transport_state_matches").length,
    0,
  );
  assert.equal(
    preconditions(firstCommand, "transport_attempt_reference_absent").length,
    1,
  );
  assert.equal(
    preconditions(firstCommand, "transport_audit_reference_absent").length,
    1,
  );
  assert.equal(writes(firstCommand, "replace_transport_state").length, 1);
  assert.equal(writes(firstCommand, "insert_transport_attempt").length, 1);
  assert.equal(writes(firstCommand, "append_transport_audit").length, 1);
  assert.equal(writes(firstCommand, "record_command_receipt").length, 1);
  assert.equal(writes(firstCommand, "record_transport_outcome").length, 0);

  const initialStatePrecondition =
    preconditions(firstCommand, "transport_state_absent")[0];
  assert.equal(
    initialStatePrecondition.accountScopeReference,
    intent.accountScopeReference,
  );
  assert.equal(
    initialStatePrecondition.deliveryIntentReference,
    intent.deliveryIntentReference,
  );
  const firstAttemptPrecondition =
    preconditions(firstCommand, "transport_attempt_reference_absent")[0];
  assert.equal(
    firstAttemptPrecondition.attemptReference,
    first.plan.attemptReference,
  );
  assert.equal(
    firstAttemptPrecondition.accountScopeReference,
    intent.accountScopeReference,
  );
  assert.equal(
    firstAttemptPrecondition.deliveryIntentReference,
    intent.deliveryIntentReference,
  );

  const ackObservation = observation({
    attemptReference: first.plan.attemptReference,
    outcome: "provider_acknowledged",
    outcomeReference: "outcome:ack-1",
    providerAcknowledgementReference: "provider-ack:1",
  });
  const ack = apply({
    state: first.state,
    plan: first.plan,
    transportObservation: ackObservation,
  });
  const ackCommandInput = {
    occurredAt: ackObservation.observedAt,
    previousState: first.state,
    plan: first.plan,
    observation: ackObservation,
    result: ack,
  };
  const ackCommand =
    persistence.createBackgroundAlertTransportObservationPersistenceCommand(
      ackCommandInput,
    );
  const ackRetry =
    persistence.createBackgroundAlertTransportObservationPersistenceCommand(
      ackCommandInput,
    );

  assert.equal(ackRetry.commandReference, ackCommand.commandReference);
  assert.equal(ackCommand.transitionKind, "observation_applied");
  const ackAttemptPrecondition =
    preconditions(ackCommand, "transport_attempt_reference_exists")[0];
  assert.equal(
    ackAttemptPrecondition.attemptReference,
    first.plan.attemptReference,
  );
  assert.equal(
    ackAttemptPrecondition.accountScopeReference,
    intent.accountScopeReference,
  );
  assert.equal(
    ackAttemptPrecondition.deliveryIntentReference,
    intent.deliveryIntentReference,
  );
  assert.equal(
    preconditions(ackCommand, "transport_outcome_reference_absent")[0]
      .outcomeReference,
    ackObservation.outcomeReference,
  );
  assert.equal(writes(ackCommand, "insert_transport_attempt").length, 0);
  assert.equal(writes(ackCommand, "record_transport_outcome").length, 1);
  const ackReceipt = writes(ackCommand, "record_transport_outcome")[0].receipt;
  assert.equal(ackReceipt.outcome, "provider_acknowledged");
  assert.equal(
    ackReceipt.providerAcknowledgementReference,
    "provider-ack:1",
  );
  assert.equal(ackCommand.userDeliveryConfirmed, false);

  const retryPlan = plan({
    state: initial,
    permitReference: "permit:retry-1",
    plannedAt: "2026-12-05T10:01:00+05:30",
  });
  const retryObservation = observation({
    attemptReference: retryPlan.plan.attemptReference,
    observedAt: "2026-12-05T10:01:05+05:30",
    outcome: "retryable_failure",
    outcomeReference: "outcome:retry-1",
    failureCode: "provider_rate_limited",
  });
  const retryResult = apply({
    state: retryPlan.state,
    plan: retryPlan.plan,
    transportObservation: retryObservation,
  });
  assert.equal(retryResult.state.status, "retry_wait");

  const retryOutcomeCommand =
    persistence.createBackgroundAlertTransportObservationPersistenceCommand({
      occurredAt: retryObservation.observedAt,
      previousState: retryPlan.state,
      plan: retryPlan.plan,
      observation: retryObservation,
      result: retryResult,
    });
  assert.equal(
    writes(retryOutcomeCommand, "record_transport_outcome")[0].receipt
      .failureCode,
    "provider_rate_limited",
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        occurredAt: retryObservation.observedAt,
        previousState: retryPlan.state,
        plan: retryPlan.plan,
        observation: retryObservation,
        result: {
          ...retryResult,
          state: {
            ...retryResult.state,
            nextAttemptNotBefore: retryObservation.observedAt,
          },
        },
      }),
    /must schedule a future retry timestamp/,
  );

  const second = lifecycle.planBackgroundAlertTransportAttempt({
    intent,
    state: retryResult.state,
    permit: permit({
      permitReference: "permit:retry-2",
      issuedAt: "2026-12-05T10:01:00+05:30",
    }),
    policy,
    plannedAt: "2026-12-05T10:01:35+05:30",
  });
  const secondCommand =
    persistence.createBackgroundAlertTransportPlanPersistenceCommand({
      occurredAt: "2026-12-05T10:01:35+05:30",
      previousState: retryResult.state,
      result: second,
    });
  assert.equal(second.plan.attemptNumber, 2);
  assert.equal(
    preconditions(secondCommand, "transport_state_absent").length,
    0,
  );
  assert.equal(
    preconditions(secondCommand, "transport_state_matches")[0]
      .expectedSnapshotReference,
    persistence.backgroundAlertTransportStateSnapshotReference(
      retryResult.state,
    ),
  );

  const exhaustedObservation = observation({
    attemptReference: second.plan.attemptReference,
    observedAt: "2026-12-05T10:01:40+05:30",
    outcome: "retryable_failure",
    outcomeReference: "outcome:retry-2",
    failureCode: "provider_temporarily_unavailable",
  });
  const exhausted = apply({
    state: second.state,
    plan: second.plan,
    transportObservation: exhaustedObservation,
  });
  const exhaustedCommand =
    persistence.createBackgroundAlertTransportObservationPersistenceCommand({
      occurredAt: exhaustedObservation.observedAt,
      previousState: second.state,
      plan: second.plan,
      observation: exhaustedObservation,
      result: exhausted,
    });
  assert.equal(exhausted.state.status, "terminal_failed");
  assert.equal(
    exhausted.audit.eventType,
    "transport_retry_exhausted",
  );
  assert.equal(
    writes(exhaustedCommand, "record_transport_outcome")[0].receipt.outcome,
    "retryable_failure",
  );

  const ambiguousPlan = plan({
    state: initial,
    permitReference: "permit:ambiguous",
    plannedAt: "2026-12-05T10:02:00+05:30",
  });
  const ambiguousObservation = observation({
    attemptReference: ambiguousPlan.plan.attemptReference,
    observedAt: "2026-12-05T10:02:05+05:30",
    outcome: "transport_unknown",
    outcomeReference: "outcome:ambiguous",
  });
  const ambiguous = apply({
    state: ambiguousPlan.state,
    plan: ambiguousPlan.plan,
    transportObservation: ambiguousObservation,
  });
  const ambiguousCommand =
    persistence.createBackgroundAlertTransportObservationPersistenceCommand({
      occurredAt: ambiguousObservation.observedAt,
      previousState: ambiguousPlan.state,
      plan: ambiguousPlan.plan,
      observation: ambiguousObservation,
      result: ambiguous,
    });
  assert.equal(ambiguous.state.status, "ambiguous_manual_review");
  assert.equal(
    writes(ambiguousCommand, "record_transport_outcome")[0].receipt.outcome,
    "transport_unknown",
  );

  const terminalPlan = plan({
    state: initial,
    permitReference: "permit:terminal",
    plannedAt: "2026-12-05T10:03:00+05:30",
  });
  const terminalObservation = observation({
    attemptReference: terminalPlan.plan.attemptReference,
    observedAt: "2026-12-05T10:03:05+05:30",
    outcome: "terminal_failure",
    outcomeReference: "outcome:terminal",
    failureCode: "destination_invalid",
  });
  const terminal = apply({
    state: terminalPlan.state,
    plan: terminalPlan.plan,
    transportObservation: terminalObservation,
  });
  persistence.createBackgroundAlertTransportObservationPersistenceCommand({
    occurredAt: terminalObservation.observedAt,
    previousState: terminalPlan.state,
    plan: terminalPlan.plan,
    observation: terminalObservation,
    result: terminal,
  });

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportPlanPersistenceCommand({
        ...firstCommandInput,
        occurredAt: "2026-12-05T10:00:05+05:30",
      }),
    /cannot precede audit evidence/,
    "A persistence command cannot be recorded before its planning evidence.",
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        ...ackCommandInput,
        occurredAt: "2026-12-05T10:00:09+05:30",
      }),
    /cannot precede audit evidence/,
    "An observation persistence command cannot be recorded before its audit/outcome evidence.",
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        ...ackCommandInput,
        result: {
          ...ack,
          audit: {
            ...ack.audit,
            eventType: "future_transport_event",
          },
        },
      }),
    /transport audit event type is unsupported/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        ...ackCommandInput,
        result: {
          ...ack,
          audit: {
            ...ack.audit,
            channel: "carrier_pigeon",
          },
        },
      }),
    /transport audit channel is unsupported/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        ...ackCommandInput,
        result: {
          ...ack,
          audit: {
            ...ack.audit,
            decisionReason: "user_received_notification",
          },
        },
      }),
    /provider acknowledgement audit reason is invalid/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportPlanPersistenceCommand({
        ...firstCommandInput,
        result: {
          ...first,
          audit: {
            ...first.audit,
            decisionReason: "different_planning_reason",
          },
        },
      }),
    /invalid planning audit/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        ...ackCommandInput,
        result: {
          ...ack,
          state: {
            ...ack.state,
            lastOutcomeReference: "outcome:wrong",
          },
        },
      }),
    /does not bind the observation outcome reference/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        occurredAt: ambiguousObservation.observedAt,
        previousState: ambiguousPlan.state,
        plan: ambiguousPlan.plan,
        observation: ambiguousObservation,
        result: {
          ...ambiguous,
          audit: {
            ...ambiguous.audit,
            decisionReason: "retry_it_anyway",
          },
        },
      }),
    /ambiguous transport evidence does not match manual-review semantics/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        occurredAt: ambiguousObservation.observedAt,
        previousState: ambiguousPlan.state,
        plan: ambiguousPlan.plan,
        observation: ambiguousObservation,
        result: {
          ...ambiguous,
          state: {
            ...ambiguous.state,
            terminalAt: "2026-12-05T10:02:06+05:30",
          },
        },
      }),
    /terminal transport state timestamp does not match observation evidence/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        occurredAt: terminalObservation.observedAt,
        previousState: terminalPlan.state,
        plan: terminalPlan.plan,
        observation: terminalObservation,
        result: {
          ...terminal,
          audit: {
            ...terminal.audit,
            decisionReason: "different_terminal_reason",
          },
        },
      }),
    /terminal failure code does not match transport state\/audit/,
  );

  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportObservationPersistenceCommand({
        occurredAt: exhaustedObservation.observedAt,
        previousState: second.state,
        plan: second.plan,
        observation: exhaustedObservation,
        result: {
          ...exhausted,
          audit: {
            ...exhausted.audit,
            decisionReason: "provider_temporarily_unavailable",
          },
        },
      }),
    /retry exhaustion audit reason is invalid/,
  );

  const tamperedRetry = {
    ...second,
    state: {
      ...second.state,
      channel: "email",
    },
    plan: {
      ...second.plan,
      channel: "email",
    },
    audit: {
      ...second.audit,
      channel: "email",
    },
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportPlanPersistenceCommand({
        occurredAt: "2026-12-05T10:01:35+05:30",
        previousState: retryResult.state,
        result: tamperedRetry,
      }),
    /changes channel or policy snapshot/,
  );

  const tamperedPolicyRetry = {
    ...second,
    state: {
      ...second.state,
      policySnapshotReference: "policy-snapshot:tampered",
    },
    plan: {
      ...second.plan,
      policySnapshotReference: "policy-snapshot:tampered",
    },
  };
  assert.throws(
    () =>
      persistence.createBackgroundAlertTransportPlanPersistenceCommand({
        occurredAt: "2026-12-05T10:01:35+05:30",
        previousState: retryResult.state,
        result: tamperedPolicyRetry,
      }),
    /changes channel or policy snapshot/,
  );

  const serialized = JSON.stringify({
    firstCommand,
    ackCommand,
    retryOutcomeCommand,
    secondCommand,
    exhaustedCommand,
    ambiguousCommand,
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
      `Transport persistence leaked forbidden material: ${forbidden}`,
    );
  }

  for (const command of [
    firstCommand,
    ackCommand,
    retryOutcomeCommand,
    secondCommand,
    exhaustedCommand,
    ambiguousCommand,
  ]) {
    assert.equal(command.databaseExecutedByContract, false);
    assert.equal(command.transportExecutedByContract, false);
    assert.equal(command.userDeliveryConfirmed, false);
    assert.equal(command.orderExecutionAllowed, false);
  }

  const source = readFileSync(
    "src/modules/watchlists/background-alert-transport-persistence-command.ts",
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
      `Transport persistence contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Background alert transport persistence tests passed: deterministic receipt-idempotent plan/outcome commands, state CAS, attempt/outcome/audit uniqueness, exact transition binding, policy/channel continuity, chronology and side-effect-free safety verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
