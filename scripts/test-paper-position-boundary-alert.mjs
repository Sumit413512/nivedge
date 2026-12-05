import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "nivedge-paper-boundary-alert-"));

try {
  const tsc = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const compiled = spawnSync(
    tsc,
    [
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
    "Paper position boundary alert compilation failed.\n" +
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
  const transport = require(
    join(temp, "modules/watchlists/background-alert-transport-lifecycle.js"),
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
    id: "paper-follow-alert-001",
    userId: "user-alert-001",
    opportunityVersionId: "opportunity-alert-001",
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
    id: "paper-position-alert-001",
    request: awaiting,
    plan,
    entryEvidence: follow.createPaperFillEvidence({
      paperFollowRequestId: awaiting.id,
      executionMode: "paper",
      methodologyVersion: "paper-fill-v1",
      marketDataSourceReference: "fixture:paper-entry",
      referenceTimestamp: "2026-10-03T09:16:00+05:30",
      simulatedFillTimestamp: "2026-10-03T09:16:01+05:30",
      simulatedFillPrice: 101,
      quantity: 50,
      assumptions: ["Fixture only."],
    }),
  });

  const policy = Object.freeze({
    policyReference: "paper-boundary-alert:test-v1",
    maximumMarkAgeSeconds: 60,
  });

  function mark({
    markedAt = "2026-10-03T09:20:00+05:30",
    markPrice = 104,
    marketDataSourceReference = "fixture:paper-mark",
  } = {}) {
    return {
      positionId: opened.position.id,
      methodologyVersion: "paper-mark-v1",
      marketDataSourceReference,
      markedAt,
      markPrice,
    };
  }

  function evaluate({
    evaluatedAt = "2026-10-03T09:20:05+05:30",
    notificationIntent = true,
    markEvidence = mark(),
    state = evaluator.emptyBackgroundAlertEvaluationState(
      "account-scope:paper-alert",
    ),
  } = {}) {
    return boundary.evaluatePaperPositionBoundaryAlerts({
      accountScopeReference: "account-scope:paper-alert",
      cycleReference: "cycle:paper-alert",
      evaluatedAt,
      notificationIntent,
      position: opened.position,
      markEvidence,
      state,
      policy,
    });
  }

  const unrelatedState = {
    version: 1,
    accountScopeReference: "account-scope:paper-alert",
    episodes: [
      {
        alertId: "price-existing",
        alertDefinitionReference: "price-definition:existing",
        episodeReference: "price-episode:existing",
        firstTriggeredAt: "2026-10-03T09:19:00+05:30",
        lastEvaluatedAt: "2026-10-03T09:19:30+05:30",
        deliveryState: "deferred_intent",
      },
    ],
  };
  const inside = evaluate({ state: unrelatedState });
  assert.equal(inside.deliveryIntents.length, 0);
  assert.equal(inside.positionMark.exitTrigger, "none");
  assert.equal(
    inside.state.episodes.some((item) => item.alertId === "price-existing"),
    true,
    "Paper alert evaluation must preserve unrelated alert episodes.",
  );

  const targetDeferred = evaluate({
    evaluatedAt: "2026-10-03T09:21:05+05:30",
    notificationIntent: false,
    markEvidence: mark({
      markedAt: "2026-10-03T09:21:00+05:30",
      markPrice: 111,
      marketDataSourceReference: "fixture:target-first",
    }),
  });
  assert.equal(targetDeferred.positionMark.exitTrigger, "target");
  assert.equal(targetDeferred.deliveryIntents.length, 0);
  assert.equal(targetDeferred.state.episodes.length, 1);
  assert.equal(targetDeferred.state.episodes[0].deliveryState, "deferred_intent");
  assert.ok(targetDeferred.state.episodes[0].triggerEvidenceReference);
  assert.ok(
    targetDeferred.audit.some(
      (item) =>
        item.eventType === "alert_delivery_deferred_intent" &&
        item.decisionReason === "account_notification_intent_off",
    ),
  );

  const targetEnabled = evaluate({
    evaluatedAt: "2026-10-03T09:21:20+05:30",
    notificationIntent: true,
    markEvidence: mark({
      markedAt: "2026-10-03T09:21:15+05:30",
      markPrice: 112,
      marketDataSourceReference: "fixture:target-sustained",
    }),
    state: targetDeferred.state,
  });
  assert.equal(targetEnabled.deliveryIntents.length, 1);
  assert.equal(targetEnabled.state.episodes[0].deliveryState, "planned");
  assert.equal(
    targetEnabled.state.episodes[0].episodeReference,
    targetDeferred.state.episodes[0].episodeReference,
    "Enabling notifications during a sustained boundary must reuse the original episode.",
  );
  assert.equal(
    targetEnabled.deliveryIntents[0].observedAt,
    "2026-10-03T09:21:00+05:30",
    "Deferred delivery must retain the first authoritative trigger time.",
  );
  assert.equal(
    targetEnabled.deliveryIntents[0].sourceReference,
    targetDeferred.state.episodes[0].triggerEvidenceReference,
    "Deferred delivery must retain the first trigger evidence reference.",
  );

  const transportState =
    transport.createBackgroundAlertTransportLifecycleState(
      targetEnabled.deliveryIntents[0],
    );
  const transportPlan = transport.planBackgroundAlertTransportAttempt({
    intent: targetEnabled.deliveryIntents[0],
    state: transportState,
    permit: {
      permitVersion: "nivedge-background-alert-channel-permit-v1",
      permitReference: "permit:paper-boundary-1",
      accountScopeReference: "account-scope:paper-alert",
      deliveryIntentReference:
        targetEnabled.deliveryIntents[0].deliveryIntentReference,
      channel: "web_push",
      issuedAt: "2026-10-03T09:21:15+05:30",
      validUntil: "2026-10-03T10:00:00+05:30",
    },
    policy: {
      policyReference: "transport:paper-boundary-test-v1",
      maxAttempts: 2,
      baseRetryDelaySeconds: 30,
      maxRetryDelaySeconds: 120,
    },
    plannedAt: "2026-10-03T09:21:21+05:30",
  });
  assert.equal(transportPlan.state.status, "attempt_planned");

  assert.throws(
    () =>
      evaluate({
        evaluatedAt: "2026-10-03T09:21:10+05:30",
        markEvidence: mark({
          markedAt: "2026-10-03T09:21:05+05:30",
          markPrice: 112,
          marketDataSourceReference: "fixture:chronology-regression",
        }),
        state: targetEnabled.state,
      }),
    /cannot precede existing paper boundary episode chronology/,
    "Paper alert evaluation time must remain monotonic for an active episode.",
  );

  const sustained = evaluate({
    evaluatedAt: "2026-10-03T09:21:35+05:30",
    markEvidence: mark({
      markedAt: "2026-10-03T09:21:30+05:30",
      markPrice: 113,
      marketDataSourceReference: "fixture:target-still-met",
    }),
    state: targetEnabled.state,
  });
  assert.equal(sustained.deliveryIntents.length, 0);
  assert.ok(
    sustained.audit.some(
      (item) => item.eventType === "alert_trigger_deduplicated",
    ),
    "Sustained paper boundary must not create a second delivery intent.",
  );

  const rearmed = evaluate({
    evaluatedAt: "2026-10-03T09:22:05+05:30",
    markEvidence: mark({
      markedAt: "2026-10-03T09:22:00+05:30",
      markPrice: 105,
      marketDataSourceReference: "fixture:inside-plan",
    }),
    state: sustained.state,
  });
  assert.equal(rearmed.state.episodes.length, 0);
  assert.ok(
    rearmed.audit.some(
      (item) =>
        item.eventType === "alert_rearmed" &&
        item.decisionReason === "paper_boundary_waiting",
    ),
  );

  const targetAgain = evaluate({
    evaluatedAt: "2026-10-03T09:22:35+05:30",
    markEvidence: mark({
      markedAt: "2026-10-03T09:22:30+05:30",
      markPrice: 114,
      marketDataSourceReference: "fixture:target-second-episode",
    }),
    state: rearmed.state,
  });
  assert.equal(targetAgain.deliveryIntents.length, 1);
  assert.notEqual(
    targetAgain.deliveryIntents[0].deliveryIntentReference,
    targetEnabled.deliveryIntents[0].deliveryIntentReference,
    "A re-armed later target episode must receive a new delivery intent.",
  );

  const stop = evaluate({
    evaluatedAt: "2026-10-03T09:23:05+05:30",
    markEvidence: mark({
      markedAt: "2026-10-03T09:23:00+05:30",
      markPrice: 94,
      marketDataSourceReference: "fixture:stop",
    }),
  });
  assert.equal(stop.positionMark.exitTrigger, "stop_loss");
  assert.equal(stop.deliveryIntents.length, 1);
  assert.match(stop.deliveryIntents[0].alertId, /^paper-stop:/);
  assert.ok(
    stop.audit.some(
      (item) => item.decisionReason === "paper_stop_loss_reached",
    ),
  );

  const stale = evaluate({
    evaluatedAt: "2026-10-03T09:25:01+05:30",
    markEvidence: mark({
      markedAt: "2026-10-03T09:24:00+05:30",
      markPrice: 94,
      marketDataSourceReference: "fixture:stale",
    }),
  });
  assert.equal(stale.deliveryIntents.length, 0);
  assert.equal(stale.state.episodes.length, 0);
  assert.ok(
    stale.audit.some(
      (item) =>
        item.eventType === "alert_unavailable" &&
        item.decisionReason === "paper_mark_stale",
    ),
  );

  const future = evaluate({
    evaluatedAt: "2026-10-03T09:26:00+05:30",
    markEvidence: mark({
      markedAt: "2026-10-03T09:26:01+05:30",
      markPrice: 94,
      marketDataSourceReference: "fixture:future",
    }),
  });
  assert.equal(future.deliveryIntents.length, 0);
  assert.ok(
    future.audit.some(
      (item) => item.decisionReason === "paper_mark_from_future",
    ),
  );

  assert.throws(
    () =>
      boundary.evaluatePaperPositionBoundaryAlerts({
        accountScopeReference: "account-scope:paper-alert",
        cycleReference: "cycle:wrong-state",
        evaluatedAt: "2026-10-03T09:24:05+05:30",
        notificationIntent: true,
        position: opened.position,
        markEvidence: mark({
          markedAt: "2026-10-03T09:24:00+05:30",
          markPrice: 94,
        }),
        state: evaluator.emptyBackgroundAlertEvaluationState(
          "account-scope:other",
        ),
        policy,
      }),
    /another account scope/,
  );

  const closed = paper.closePaperPosition({
    request: opened.request,
    position: opened.position,
    exitEvidence: follow.createPaperFillEvidence({
      paperFollowRequestId: opened.request.id,
      executionMode: "paper",
      methodologyVersion: "paper-exit-fill-v1",
      marketDataSourceReference: "fixture:paper-exit",
      referenceTimestamp: "2026-10-03T09:29:59+05:30",
      simulatedFillTimestamp: "2026-10-03T09:30:00+05:30",
      simulatedFillPrice: 109,
      quantity: 50,
      assumptions: ["Fixture only."],
    }),
    exitReason: "manual",
  });
  assert.throws(
    () =>
      boundary.evaluatePaperPositionBoundaryAlerts({
        accountScopeReference: "account-scope:paper-alert",
        cycleReference: "cycle:closed",
        evaluatedAt: "2026-10-03T09:30:05+05:30",
        notificationIntent: true,
        position: closed.position,
        markEvidence: {
          positionId: closed.position.id,
          methodologyVersion: "paper-mark-v1",
          marketDataSourceReference: "fixture:closed",
          markedAt: "2026-10-03T09:30:01+05:30",
          markPrice: 94,
        },
        state: evaluator.emptyBackgroundAlertEvaluationState(
          "account-scope:paper-alert",
        ),
        policy,
      }),
    /require an open paper position/,
  );

  const serialized = JSON.stringify({
    state: targetEnabled.state,
    deliveryIntents: targetEnabled.deliveryIntents,
    audit: targetEnabled.audit,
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
      `Paper boundary alert leaked forbidden material: ${forbidden}`,
    );
  }
  for (const audit of targetEnabled.audit) {
    assert.equal(audit.transportExecuted, false);
    assert.equal(audit.orderExecutionAllowed, false);
  }

  const source =
    readFileSync(
      "src/modules/watchlists/paper-position-boundary-alert.ts",
      "utf8",
    ) +
    "\n" +
    readFileSync(
      "src/modules/watchlists/background-alert-evaluation.ts",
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
    "closePaperPosition(",
  ]) {
    assert.ok(
      !source.includes(forbidden),
      `Paper boundary alert contract must remain side-effect free: ${forbidden}`,
    );
  }

  console.log(
    "Paper position boundary alert tests passed: authoritative paper-mark triggers, shared episode/audit state, notification-intent deferral, sustained deduplication, re-arm, stale/future rejection, transport-envelope reuse and no automatic close/execution verified.",
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
}
