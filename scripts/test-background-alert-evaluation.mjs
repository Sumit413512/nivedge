import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const temp = mkdtempSync(join(tmpdir(), "nivedge-background-alert-evaluation-"));
try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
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
    "Background alert evaluation module compilation failed.\n" +
      compiled.stdout +
      compiled.stderr,
  );

  const require = createRequire(import.meta.url);
  const evaluator = require(
    join(temp, "modules/watchlists/background-alert-evaluation.js"),
  );

  const policy = Object.freeze({
    policyReference: "background-alert-policy:test-v1",
    maxAlertsPerCycle: 100,
    maxObservationsPerCycle: 20,
    maxDeliveryIntentsPerCycle: 10,
    maximumObservationAgeSeconds: 120,
    maximumFutureSkewSeconds: 5,
  });

  function alert({
    id,
    instrumentKey = "NIFTY",
    direction = "above",
    target = 100,
    enabled = true,
    createdAt = "2026-12-05T10:00:00+05:30",
  }) {
    return Object.freeze({
      id,
      instrumentKey,
      direction,
      target,
      enabled,
      createdAt,
    });
  }

  function observation({
    instrumentKey = "NIFTY",
    currentPrice = 101,
    observedAt = "2026-12-05T10:01:00+05:30",
    sourceReference = "fixture:market:NIFTY:1",
  } = {}) {
    return Object.freeze({
      instrumentKey,
      currentPrice,
      observedAt,
      sourceReference,
    });
  }

  function evaluate({
    accountScopeReference = "account-scope:test-owner",
    cycleReference = "cycle:test",
    evaluatedAt = "2026-12-05T10:01:05+05:30",
    notificationIntent = true,
    alerts,
    observations,
    state = evaluator.emptyBackgroundAlertEvaluationState(
      accountScopeReference,
    ),
    evaluationPolicy = policy,
  }) {
    return evaluator.evaluateBackgroundPriceAlerts({
      accountScopeReference,
      cycleReference,
      evaluatedAt,
      notificationIntent,
      alerts,
      observations,
      state,
      policy: evaluationPolicy,
    });
  }

  const waiting = evaluate({
    cycleReference: "cycle:waiting",
    alerts: [alert({ id: "alert-1" })],
    observations: [observation({ currentPrice: 99 })],
  });
  assert.equal(waiting.deliveryIntents.length, 0);
  assert.equal(waiting.state.episodes.length, 0);
  assert.ok(waiting.audit.some((item) => item.eventType === "alert_waiting"));

  const firstTrigger = evaluate({
    cycleReference: "cycle:first-trigger",
    alerts: [alert({ id: "alert-1" })],
    observations: [observation()],
  });
  assert.equal(firstTrigger.deliveryIntents.length, 1);
  assert.equal(firstTrigger.state.episodes.length, 1);
  assert.equal(firstTrigger.state.episodes[0].deliveryState, "planned");
  assert.match(
    firstTrigger.deliveryIntents[0].deliveryIntentReference,
    /^nivedge-alert-delivery-intent-v1:/,
  );
  assert.ok(
    firstTrigger.audit.some(
      (item) => item.eventType === "alert_trigger_started",
    ) &&
      firstTrigger.audit.some(
        (item) => item.eventType === "alert_delivery_planned",
      ),
  );

  const duplicate = evaluate({
    cycleReference: "cycle:duplicate",
    evaluatedAt: "2026-12-05T10:01:35+05:30",
    alerts: [alert({ id: "alert-1" })],
    observations: [
      observation({
        currentPrice: 102,
        observedAt: "2026-12-05T10:01:30+05:30",
        sourceReference: "fixture:market:NIFTY:2",
      }),
    ],
    state: firstTrigger.state,
  });
  assert.equal(
    duplicate.deliveryIntents.length,
    0,
    "A sustained trigger episode must not produce another delivery intent.",
  );
  assert.equal(
    duplicate.state.episodes[0].episodeReference,
    firstTrigger.state.episodes[0].episodeReference,
  );
  assert.ok(
    duplicate.audit.some(
      (item) => item.eventType === "alert_trigger_deduplicated",
    ),
  );

  const stale = evaluate({
    cycleReference: "cycle:stale",
    evaluatedAt: "2026-12-05T10:05:00+05:30",
    alerts: [alert({ id: "alert-1" })],
    observations: [
      observation({
        currentPrice: 103,
        observedAt: "2026-12-05T10:01:30+05:30",
        sourceReference: "fixture:market:NIFTY:stale",
      }),
    ],
    state: duplicate.state,
  });
  assert.equal(stale.deliveryIntents.length, 0);
  assert.equal(stale.state.episodes.length, 1);
  assert.ok(
    stale.audit.some(
      (item) =>
        item.eventType === "alert_unavailable" &&
        item.decisionReason === "market_observation_stale",
    ),
    "Stale data must preserve the active episode without inventing a new delivery.",
  );

  const rearmed = evaluate({
    cycleReference: "cycle:rearm",
    evaluatedAt: "2026-12-05T10:05:15+05:30",
    alerts: [alert({ id: "alert-1" })],
    observations: [
      observation({
        currentPrice: 90,
        observedAt: "2026-12-05T10:05:10+05:30",
        sourceReference: "fixture:market:NIFTY:waiting",
      }),
    ],
    state: stale.state,
  });
  assert.equal(rearmed.state.episodes.length, 0);
  assert.ok(
    rearmed.audit.some(
      (item) =>
        item.eventType === "alert_rearmed" &&
        item.decisionReason === "condition_waiting",
    ),
  );

  const secondTrigger = evaluate({
    cycleReference: "cycle:second-trigger",
    evaluatedAt: "2026-12-05T10:05:25+05:30",
    alerts: [alert({ id: "alert-1" })],
    observations: [
      observation({
        currentPrice: 105,
        observedAt: "2026-12-05T10:05:20+05:30",
        sourceReference: "fixture:market:NIFTY:retrigger",
      }),
    ],
    state: rearmed.state,
  });
  assert.equal(secondTrigger.deliveryIntents.length, 1);
  assert.notEqual(
    secondTrigger.state.episodes[0].episodeReference,
    firstTrigger.state.episodes[0].episodeReference,
    "A re-armed trigger must receive a new deterministic episode identity.",
  );

  const disabledTrigger = evaluate({
    accountScopeReference: "account-scope:disable-remove",
    cycleReference: "cycle:disable-trigger",
    alerts: [alert({ id: "alert-disable-remove" })],
    observations: [observation()],
  });
  assert.equal(disabledTrigger.state.episodes.length, 1);

  const disabled = evaluate({
    accountScopeReference: "account-scope:disable-remove",
    cycleReference: "cycle:disable",
    evaluatedAt: "2026-12-05T10:01:20+05:30",
    alerts: [alert({ id: "alert-disable-remove", enabled: false })],
    observations: [
      observation({
        currentPrice: 102,
        observedAt: "2026-12-05T10:01:15+05:30",
        sourceReference: "fixture:market:NIFTY:disable",
      }),
    ],
    state: disabledTrigger.state,
  });
  assert.equal(disabled.state.episodes.length, 0);
  assert.ok(
    disabled.audit.some(
      (item) =>
        item.eventType === "alert_rearmed" &&
        item.decisionReason === "alert_disabled",
    ),
    "Disabling an active alert must clear its trigger episode.",
  );

  const removalTrigger = evaluate({
    accountScopeReference: "account-scope:disable-remove",
    cycleReference: "cycle:remove-trigger",
    evaluatedAt: "2026-12-05T10:01:30+05:30",
    alerts: [alert({ id: "alert-disable-remove" })],
    observations: [
      observation({
        currentPrice: 103,
        observedAt: "2026-12-05T10:01:25+05:30",
        sourceReference: "fixture:market:NIFTY:remove-trigger",
      }),
    ],
    state: disabled.state,
  });
  assert.equal(removalTrigger.state.episodes.length, 1);

  const removed = evaluate({
    accountScopeReference: "account-scope:disable-remove",
    cycleReference: "cycle:remove",
    evaluatedAt: "2026-12-05T10:01:40+05:30",
    alerts: [],
    observations: [],
    state: removalTrigger.state,
  });
  assert.equal(removed.state.episodes.length, 0);
  assert.ok(
    removed.audit.some(
      (item) =>
        item.eventType === "alert_rearmed" &&
        item.decisionReason === "alert_removed",
    ),
    "Removing an active alert must clear its trigger episode.",
  );

  const intentOff = evaluate({
    accountScopeReference: "account-scope:intent",
    cycleReference: "cycle:intent-off",
    notificationIntent: false,
    alerts: [alert({ id: "alert-intent" })],
    observations: [observation()],
  });
  assert.equal(intentOff.deliveryIntents.length, 0);
  assert.equal(intentOff.state.episodes[0].deliveryState, "deferred_intent");
  assert.ok(
    intentOff.audit.some(
      (item) =>
        item.eventType === "alert_delivery_deferred_intent" &&
        item.decisionReason === "account_notification_intent_off",
    ),
  );

  const intentOn = evaluate({
    accountScopeReference: "account-scope:intent",
    cycleReference: "cycle:intent-on",
    evaluatedAt: "2026-12-05T10:01:25+05:30",
    notificationIntent: true,
    alerts: [alert({ id: "alert-intent" })],
    observations: [
      observation({
        currentPrice: 102,
        observedAt: "2026-12-05T10:01:20+05:30",
        sourceReference: "fixture:market:NIFTY:intent-on",
      }),
    ],
    state: intentOff.state,
  });
  assert.equal(intentOn.deliveryIntents.length, 1);
  assert.equal(intentOn.state.episodes[0].deliveryState, "planned");
  assert.equal(
    intentOn.state.episodes[0].episodeReference,
    intentOff.state.episodes[0].episodeReference,
    "Enabling intent inside the same trigger episode must not manufacture a second episode.",
  );

  const ratePolicy = Object.freeze({
    ...policy,
    policyReference: "background-alert-policy:rate-v1",
    maxDeliveryIntentsPerCycle: 1,
  });
  const rateFirst = evaluate({
    accountScopeReference: "account-scope:rate",
    cycleReference: "cycle:rate-1",
    alerts: [
      alert({ id: "alert-a", createdAt: "2026-12-05T09:59:00+05:30" }),
      alert({
        id: "alert-b",
        instrumentKey: "BANKNIFTY",
        target: 200,
        createdAt: "2026-12-05T09:59:01+05:30",
      }),
    ],
    observations: [
      observation({ currentPrice: 101 }),
      observation({
        instrumentKey: "BANKNIFTY",
        currentPrice: 201,
        sourceReference: "fixture:market:BANKNIFTY:1",
      }),
    ],
    evaluationPolicy: ratePolicy,
  });
  assert.equal(rateFirst.deliveryIntents.length, 1);
  assert.equal(
    rateFirst.state.episodes.find((item) => item.alertId === "alert-b")
      .deliveryState,
    "deferred_rate",
  );
  assert.ok(
    rateFirst.audit.some(
      (item) =>
        item.alertId === "alert-b" &&
        item.eventType === "alert_delivery_deferred_rate",
    ),
  );

  const rateSecond = evaluate({
    accountScopeReference: "account-scope:rate",
    cycleReference: "cycle:rate-2",
    evaluatedAt: "2026-12-05T10:01:35+05:30",
    alerts: [
      alert({ id: "alert-a", createdAt: "2026-12-05T09:59:00+05:30" }),
      alert({
        id: "alert-b",
        instrumentKey: "BANKNIFTY",
        target: 200,
        createdAt: "2026-12-05T09:59:01+05:30",
      }),
    ],
    observations: [
      observation({
        currentPrice: 102,
        observedAt: "2026-12-05T10:01:30+05:30",
        sourceReference: "fixture:market:NIFTY:rate-2",
      }),
      observation({
        instrumentKey: "BANKNIFTY",
        currentPrice: 202,
        observedAt: "2026-12-05T10:01:30+05:30",
        sourceReference: "fixture:market:BANKNIFTY:rate-2",
      }),
    ],
    state: rateFirst.state,
    evaluationPolicy: ratePolicy,
  });
  assert.equal(rateSecond.deliveryIntents.length, 1);
  assert.equal(rateSecond.deliveryIntents[0].alertId, "alert-b");

  const capacity = evaluate({
    accountScopeReference: "account-scope:capacity",
    cycleReference: "cycle:capacity",
    alerts: [
      alert({ id: "alert-cap-a", createdAt: "2026-12-05T09:59:00+05:30" }),
      alert({
        id: "alert-cap-b",
        instrumentKey: "BANKNIFTY",
        target: 200,
        createdAt: "2026-12-05T09:59:01+05:30",
      }),
    ],
    observations: [
      observation(),
      observation({
        instrumentKey: "BANKNIFTY",
        currentPrice: 201,
        sourceReference: "fixture:market:BANKNIFTY:capacity",
      }),
    ],
    evaluationPolicy: {
      ...policy,
      policyReference: "background-alert-policy:capacity-v1",
      maxAlertsPerCycle: 1,
    },
  });
  assert.deepEqual(capacity.evaluatedAlertIds, ["alert-cap-a"]);
  assert.deepEqual(capacity.deferredAlertIds, ["alert-cap-b"]);
  assert.ok(
    capacity.audit.some(
      (item) =>
        item.alertId === "alert-cap-b" &&
        item.eventType === "alert_evaluation_deferred_capacity",
    ),
  );

  const future = evaluate({
    accountScopeReference: "account-scope:future",
    cycleReference: "cycle:future",
    alerts: [alert({ id: "alert-future" })],
    observations: [
      observation({
        observedAt: "2026-12-05T10:01:11+05:30",
        sourceReference: "fixture:market:NIFTY:future",
      }),
    ],
  });
  assert.equal(future.deliveryIntents.length, 0);
  assert.ok(
    future.audit.some(
      (item) => item.decisionReason === "market_observation_from_future",
    ),
  );

  assert.throws(
    () =>
      evaluate({
        accountScopeReference: "account-scope:duplicate-observation",
        cycleReference: "cycle:duplicate-observation",
        alerts: [alert({ id: "alert-duplicate-observation" })],
        observations: [observation(), observation({ currentPrice: 102 })],
      }),
    /ambiguous duplicate instrument/,
  );

  assert.throws(
    () =>
      evaluate({
        accountScopeReference: "account-scope:wrong",
        cycleReference: "cycle:wrong-account",
        alerts: [alert({ id: "alert-wrong-account" })],
        observations: [observation()],
        state: evaluator.emptyBackgroundAlertEvaluationState(
          "account-scope:other",
        ),
      }),
    /another account scope/,
  );

  assert.throws(
    () =>
      evaluate({
        cycleReference: "cycle:definition-drift",
        evaluatedAt: "2026-12-05T10:01:25+05:30",
        alerts: [alert({ id: "alert-1", target: 110 })],
        observations: [
          observation({
            currentPrice: 120,
            observedAt: "2026-12-05T10:01:20+05:30",
            sourceReference: "fixture:market:NIFTY:drift",
          }),
        ],
        state: firstTrigger.state,
      }),
    /does not match the current alert definition/,
  );

  const serializedAudit = JSON.stringify([
    ...firstTrigger.audit,
    ...duplicate.audit,
    ...intentOff.audit,
    ...rateFirst.audit,
  ]).toLowerCase();
  for (const forbidden of [
    "\"body\"",
    "\"authorization\"",
    "\"cookie\"",
    "\"access-token\"",
    "\"api-key\"",
    "bearer actual-",
    "token actual-",
  ]) {
    assert.ok(
      !serializedAudit.includes(forbidden),
      `Background alert audit leaked forbidden material: ${forbidden}`,
    );
  }
  for (const audit of firstTrigger.audit) {
    assert.equal(audit.transportExecuted, false);
    assert.equal(audit.orderExecutionAllowed, false);
  }

  const source = readFileSync(
    "src/modules/watchlists/background-alert-evaluation.ts",
    "utf8",
  );
  for (const forbidden of [
    "setInterval(",
    "serviceWorker",
    "Notification(",
    "fetch(",
    "submitOrder(",
    "placeOrder(",
    "createSupabase",
  ]) {
    assert.ok(
      !source.includes(forbidden),
      `Background evaluator must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Background alert evaluation tests passed: freshness/future-data rejection, trigger episodes, re-arm, intent/rate/capacity deferral, sustained-trigger deduplication, account/definition binding and secret-free audit planning verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
