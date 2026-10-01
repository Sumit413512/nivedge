import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertTypeError(action, expectedMessage) {
  let thrown = null;

  try {
    action();
  } catch (error) {
    thrown = error;
  }

  assert(
    thrown instanceof TypeError,
    `Expected TypeError, received ${thrown?.constructor?.name ?? "nothing"}.`
  );
  assert(
    expectedMessage.test(thrown.message),
    `Unexpected TypeError message: ${thrown.message}`
  );
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-reconciliation-work-lease-")
);

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/validation.ts",
      "src/domain/provider-correlation.ts",
      "src/domain/broker.ts",
      "src/domain/execution.ts",
      "src/domain/execution-controls.ts",
      "src/domain/execution-pretrade.ts",
      "src/domain/provider-execution-readiness.ts",
      "src/domain/provider-order-compatibility.ts",
      "src/domain/execution-submission.ts",
      "src/modules/brokers/provider-policy.ts",
      "src/modules/brokers/order-encoder.ts",
      "src/modules/brokers/submission-transport-plan.ts",
      "src/modules/brokers/reconciliation-transport-plan.ts",
      "src/modules/brokers/reconciliation-normalizer.ts",
      "src/modules/brokers/reconciliation-trigger-normalizer.ts",
      "src/modules/brokers/callback-reconciliation-plan.ts",
      "src/modules/brokers/reconciliation-cycle.ts",
      "src/modules/brokers/reconciliation-work-scheduler.ts",
      "src/modules/brokers/reconciliation-work-lease.ts",
      "--target",
      "ES2022",
      "--module",
      "commonjs",
      "--outDir",
      tempDir,
      "--skipLibCheck",
      "--ignoreConfig"
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      shell: process.platform === "win32"
    }
  );

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Reconciliation-work lease compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const scheduler = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-work-scheduler.js"
    )
  );
  const leases = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-work-lease.js"
    )
  );

  const order = {
    instrument: {
      market: "NSE",
      symbol: "INFY",
      instrumentId: "NSE_EQ|INE009A01021",
      brokerInstrumentId: "NSE_EQ|INE009A01021"
    },
    side: "buy",
    quantity: 10,
    orderType: "limit",
    productType: "delivery",
    validity: "day",
    limitPrice: 1500
  };

  function unknownState() {
    const intent = {
      id: "intent-lease-001",
      userId: "user-001",
      brokerConnectionId: "broker-001",
      opportunityVersionId: "opp-v1",
      status: "unknown_reconciling",
      orderDraft: order,
      orderDraftVersion: 1,
      createdAt: "2026-10-01T10:00:00+05:30",
      expiresAt: "2026-10-01T10:15:00+05:30"
    };

    const attempt = {
      id: "attempt-lease-001",
      executionIntentId: intent.id,
      confirmationId: "confirmation-lease-001",
      userId: intent.userId,
      brokerConnectionId: intent.brokerConnectionId,
      orderDraftVersion: intent.orderDraftVersion,
      idempotencyReference:
        "nivedge-submission-v1:intent-lease-001:1:confirmation-lease-001",
      orderSnapshot: order,
      status: "unknown_reconciling",
      preparedAt: "2026-10-01T10:03:00+05:30",
      dispatchedAt: "2026-10-01T10:04:00+05:30",
      outcomeObservedAt: "2026-10-01T10:05:00+05:30",
      providerCode: "upstox"
    };

    return { intent, attempt };
  }

  function credentialBinding(overrides = {}) {
    return {
      providerCode: "upstox",
      brokerConnectionId: "broker-001",
      credentialBundleReference: "credential-bundle:upstox:broker-001",
      ...overrides
    };
  }

  const schedulingPolicy = {
    policyReference: "reconciliation-scheduling-policy:v1",
    minimumServerRepeatIntervalSeconds: 30
  };

  const leasePolicy = {
    policyReference: "reconciliation-lease-policy:v1",
    leaseDurationSeconds: 30
  };

  function scheduledWork(requestReference = "lease-request-001") {
    const state = unknownState();
    const decision = scheduler.scheduleProviderReconciliationWork({
      ...state,
      credentialBinding: credentialBinding(),
      request: {
        reason: "ambiguous_submission_recovery",
        requestReference,
        requestedAt: "2026-10-01T10:05:10+05:30"
      },
      policy: schedulingPolicy,
      existingWorkItems: []
    });

    assert(
      decision.disposition === "scheduled",
      "Lease test fixture must create scheduled reconciliation work."
    );

    return {
      state,
      workItem: decision.workItem
    };
  }

  const firstFixture = scheduledWork();
  const firstClaim = leases.claimProviderReconciliationWork({
    workItem: firstFixture.workItem,
    claimantReference: "worker-a",
    claimedAt: "2026-10-01T10:05:20+05:30",
    policy: leasePolicy
  });

  assert(
    firstClaim.disposition === "claimed" &&
      firstClaim.mode === "initial_claim",
    "The first worker must receive the initial lease claim."
  );
  assert(
    firstClaim.workItem.status === "running" &&
      firstClaim.workItem.startedAt === "2026-10-01T10:05:20+05:30",
    "Initial claim must transition scheduled work to running exactly once."
  );
  assert(
    firstClaim.lease.generation === 1 &&
      firstClaim.leaseState.latestGeneration === 1 &&
      firstClaim.leaseState.activeLease.leaseReference ===
        firstClaim.lease.leaseReference,
    "Initial claim must establish fencing generation 1 as the active lease."
  );
  assert(
    Date.parse(firstClaim.lease.expiresAt) -
      Date.parse(firstClaim.lease.claimedAt) ===
      30_000,
    "Lease expiration must derive exactly from the explicit lease policy."
  );
  assert(
    firstClaim.audit.eventType === "reconciliation_lease_claimed" &&
      firstClaim.audit.authoritativeExecutionEvidence === false &&
      firstClaim.audit.automaticResubmissionAllowed === false,
    "Lease claim audit must preserve reconciliation-only safety invariants."
  );

  const competingBeforeExpiry =
    leases.claimProviderReconciliationWork({
      workItem: firstClaim.workItem,
      leaseState: firstClaim.leaseState,
      claimantReference: "worker-b",
      claimedAt: "2026-10-01T10:05:49+05:30",
      policy: leasePolicy
    });

  assert(
    competingBeforeExpiry.disposition === "busy" &&
      competingBeforeExpiry.reason === "active_lease" &&
      competingBeforeExpiry.activeLease.leaseReference ===
        firstClaim.lease.leaseReference,
    "A competing worker must remain blocked throughout the half-open active lease interval."
  );

  const reclaimAtExactExpiry =
    leases.claimProviderReconciliationWork({
      workItem: firstClaim.workItem,
      leaseState: firstClaim.leaseState,
      claimantReference: "worker-b",
      claimedAt: firstClaim.lease.expiresAt,
      policy: leasePolicy
    });

  assert(
    reclaimAtExactExpiry.disposition === "claimed" &&
      reclaimAtExactExpiry.mode === "expired_reclaim" &&
      reclaimAtExactExpiry.lease.generation === 2 &&
      reclaimAtExactExpiry.leaseState.latestGeneration === 2,
    "At the exact expiresAt instant the old lease must be expired and reclaimable with fencing generation 2."
  );
  assert(
    reclaimAtExactExpiry.workItem.startedAt ===
      firstClaim.workItem.startedAt,
    "Expired reclaim must preserve the original work start timestamp."
  );
  assert(
    reclaimAtExactExpiry.audit.previousGeneration === 1 &&
      reclaimAtExactExpiry.audit.eventType ===
        "reconciliation_lease_reclaimed",
    "Expired reclaim audit must retain the displaced fencing generation."
  );

  const staleCompletion =
    leases.completeClaimedProviderReconciliationWork({
      ...firstFixture.state,
      credentialBinding: credentialBinding(),
      workItem: reclaimAtExactExpiry.workItem,
      leaseState: reclaimAtExactExpiry.leaseState,
      lease: firstClaim.lease,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:05:51+05:30",
        transportState: "transport_unknown"
      },
      policy: leasePolicy
    });

  assert(
    staleCompletion.disposition === "rejected" &&
      staleCompletion.reason === "stale_lease",
    "A worker holding an older fencing generation must never complete work after another worker reclaims it."
  );

  const currentCompletion =
    leases.completeClaimedProviderReconciliationWork({
      ...firstFixture.state,
      credentialBinding: credentialBinding(),
      workItem: reclaimAtExactExpiry.workItem,
      leaseState: reclaimAtExactExpiry.leaseState,
      lease: reclaimAtExactExpiry.lease,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:06:10+05:30",
        transportState: "transport_unknown"
      },
      policy: leasePolicy
    });

  assert(
    currentCompletion.disposition === "completed" &&
      currentCompletion.completion.workItem.status === "completed" &&
      currentCompletion.completion.workItem.outcomeSummary.resolution ===
        "still_unknown",
    "The current unexpired lease owner may complete authoritative reconciliation work."
  );
  assert(
    currentCompletion.leaseState.latestGeneration === 2 &&
      currentCompletion.leaseState.activeLease === undefined &&
      currentCompletion.leaseState.lastReleasedAt ===
        "2026-10-01T10:06:10+05:30",
    "Completion must clear active ownership while retaining the latest fencing generation and release time."
  );

  const claimCompleted = leases.claimProviderReconciliationWork({
    workItem: currentCompletion.completion.workItem,
    leaseState: currentCompletion.leaseState,
    claimantReference: "worker-c",
    claimedAt: "2026-10-01T10:06:11+05:30",
    policy: leasePolicy
  });

  assert(
    claimCompleted.disposition === "not_claimable" &&
      claimCompleted.reason === "work_completed",
    "Completed reconciliation work must never be claimable again."
  );

  const renewalFixture = scheduledWork("lease-request-renewal");
  const renewalInitial = leases.claimProviderReconciliationWork({
    workItem: renewalFixture.workItem,
    claimantReference: "worker-renew",
    claimedAt: "2026-10-01T10:05:20+05:30",
    policy: leasePolicy
  });

  assert(
    renewalInitial.disposition === "claimed",
    "Renewal fixture must establish an active lease."
  );

  const noOpRenewal = leases.renewProviderReconciliationWorkLease({
    workItem: renewalInitial.workItem,
    leaseState: renewalInitial.leaseState,
    lease: renewalInitial.lease,
    renewedAt: renewalInitial.lease.claimedAt,
    policy: leasePolicy
  });

  assert(
    noOpRenewal.disposition === "rejected" &&
      noOpRenewal.reason === "renewal_would_not_extend",
    "A renewal that would not extend lease lifetime must be rejected instead of rewriting identical ownership."
  );

  const renewed = leases.renewProviderReconciliationWorkLease({
    workItem: renewalInitial.workItem,
    leaseState: renewalInitial.leaseState,
    lease: renewalInitial.lease,
    renewedAt: "2026-10-01T10:05:30+05:30",
    policy: leasePolicy
  });

  assert(
    renewed.disposition === "renewed" &&
      renewed.lease.generation === renewalInitial.lease.generation &&
      Date.parse(renewed.lease.expiresAt) >
        Date.parse(renewalInitial.lease.expiresAt) &&
      renewed.lease.leaseReference !==
        renewalInitial.lease.leaseReference,
    "Lease renewal must extend expiry under the same fencing generation while issuing fresh lease evidence."
  );

  const stalePreRenewalCompletion =
    leases.completeClaimedProviderReconciliationWork({
      ...renewalFixture.state,
      credentialBinding: credentialBinding(),
      workItem: renewalInitial.workItem,
      leaseState: renewed.leaseState,
      lease: renewalInitial.lease,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:05:40+05:30",
        transportState: "transport_unknown"
      },
      policy: leasePolicy
    });

  assert(
    stalePreRenewalCompletion.disposition === "rejected" &&
      stalePreRenewalCompletion.reason === "stale_lease",
    "Once a lease is renewed, callers must present the current lease reference rather than stale pre-renewal evidence."
  );

  const busyPastOriginalExpiry =
    leases.claimProviderReconciliationWork({
      workItem: renewalInitial.workItem,
      leaseState: renewed.leaseState,
      claimantReference: "worker-other",
      claimedAt: renewalInitial.lease.expiresAt,
      policy: leasePolicy
    });

  assert(
    busyPastOriginalExpiry.disposition === "busy",
    "A valid renewal must keep competitors blocked past the original expiry."
  );

  const renewalExpired = leases.renewProviderReconciliationWorkLease({
    workItem: renewalInitial.workItem,
    leaseState: renewed.leaseState,
    lease: renewed.lease,
    renewedAt: renewed.lease.expiresAt,
    policy: leasePolicy
  });

  assert(
    renewalExpired.disposition === "rejected" &&
      renewalExpired.reason === "lease_expired",
    "Lease renewal at the exact expiresAt boundary must fail because the lease is already expired."
  );

  const releaseFixture = scheduledWork("lease-request-release");
  const releaseInitial = leases.claimProviderReconciliationWork({
    workItem: releaseFixture.workItem,
    claimantReference: "worker-release-a",
    claimedAt: "2026-10-01T10:05:20+05:30",
    policy: leasePolicy
  });

  assert(
    releaseInitial.disposition === "claimed",
    "Release fixture must establish an active lease."
  );

  const released = leases.releaseProviderReconciliationWorkLease({
    workItem: releaseInitial.workItem,
    leaseState: releaseInitial.leaseState,
    lease: releaseInitial.lease,
    releasedAt: "2026-10-01T10:05:30+05:30",
    policy: leasePolicy
  });

  assert(
    released.disposition === "released" &&
      released.leaseState.activeLease === undefined &&
      released.leaseState.latestGeneration === 1,
    "Cooperative release must clear active ownership without resetting the fencing generation."
  );

  assertTypeError(
    () =>
      leases.claimProviderReconciliationWork({
        workItem: releaseInitial.workItem,
        leaseState: released.leaseState,
        claimantReference: "worker-release-b",
        claimedAt: "2026-10-01T10:05:29+05:30",
        policy: leasePolicy
      }),
    /cannot be earlier than leaseState\.lastReleasedAt/
  );

  const claimAfterRelease = leases.claimProviderReconciliationWork({
    workItem: releaseInitial.workItem,
    leaseState: released.leaseState,
    claimantReference: "worker-release-b",
    claimedAt: "2026-10-01T10:05:30+05:30",
    policy: leasePolicy
  });

  assert(
    claimAfterRelease.disposition === "claimed" &&
      claimAfterRelease.mode === "released_reclaim" &&
      claimAfterRelease.lease.generation === 2,
    "A cooperative release must allow immediate re-claim at the release timestamp using the next fencing generation."
  );

  const staleRelease = leases.releaseProviderReconciliationWorkLease({
    workItem: claimAfterRelease.workItem,
    leaseState: claimAfterRelease.leaseState,
    lease: releaseInitial.lease,
    releasedAt: "2026-10-01T10:05:31+05:30",
    policy: leasePolicy
  });

  assert(
    staleRelease.disposition === "rejected" &&
      staleRelease.reason === "stale_lease",
    "An older worker must not release ownership after a newer fencing generation has claimed the work."
  );

  const releaseAtExpiry = leases.releaseProviderReconciliationWorkLease({
    workItem: claimAfterRelease.workItem,
    leaseState: claimAfterRelease.leaseState,
    lease: claimAfterRelease.lease,
    releasedAt: claimAfterRelease.lease.expiresAt,
    policy: leasePolicy
  });

  assert(
    releaseAtExpiry.disposition === "rejected" &&
      releaseAtExpiry.reason === "lease_expired",
    "Release at exact expiry must fail closed because ownership has already expired."
  );

  assertTypeError(
    () =>
      leases.renewProviderReconciliationWorkLease({
        workItem: renewalInitial.workItem,
        leaseState: renewalInitial.leaseState,
        lease: renewalInitial.lease,
        renewedAt: "2026-10-01T10:05:30+05:30",
        policy: {
          policyReference: "different-lease-policy",
          leaseDurationSeconds: 30
        }
      }),
    /Lease policy does not match/
  );

  assertTypeError(
    () =>
      leases.claimProviderReconciliationWork({
        workItem: firstClaim.workItem,
        leaseState: {
          ...firstClaim.leaseState,
          latestGeneration: 2
        },
        claimantReference: "worker-b",
        claimedAt: "2026-10-01T10:05:30+05:30",
        policy: leasePolicy
      }),
    /activeLease generation must equal/
  );

  assertTypeError(
    () =>
      leases.claimProviderReconciliationWork({
        workItem: firstClaim.workItem,
        leaseState: {
          ...firstClaim.leaseState,
          workReference: "forged-work-reference"
        },
        claimantReference: "worker-b",
        claimedAt: "2026-10-01T10:05:30+05:30",
        policy: leasePolicy
      }),
    /does not match workItem\.workReference/
  );

  const serializedAudits = JSON.stringify([
    firstClaim.audit,
    competingBeforeExpiry.audit,
    reclaimAtExactExpiry.audit,
    staleCompletion.audit,
    currentCompletion.audit,
    renewed.audit,
    stalePreRenewalCompletion.audit,
    released.audit,
    claimAfterRelease.audit,
    staleRelease.audit
  ]).toLowerCase();

  for (const forbidden of [
    "\"body\"",
    "\"authorization\"",
    "\"access-token\"",
    "\"api-key\"",
    "credential-bundle:",
    "bearer actual-",
    "token actual-"
  ]) {
    assert(
      !serializedAudits.includes(forbidden),
      `Lease audit envelope leaked provider/credential material: ${forbidden}`
    );
  }

  console.log(
    "Provider reconciliation-work lease tests passed: atomic-claim contract, half-open expiry, fencing generations, renewal, cooperative release, stale-worker rejection, completion ownership and secret-free audit evidence verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
