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

function writesOf(command, kind) {
  return command.writes.filter((write) => write.kind === kind);
}

function preconditionsOf(command, kind) {
  return command.preconditions.filter(
    (precondition) => precondition.kind === kind
  );
}

const tempDir = mkdtempSync(
  join(tmpdir(), "nivedge-reconciliation-persistence-command-")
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
      "src/modules/brokers/reconciliation-persistence-command.ts",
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
    `Persistence-command compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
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
  const persistence = require(
    join(
      tempDir,
      "modules",
      "brokers",
      "reconciliation-persistence-command.js"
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
      id: "intent-persist-001",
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
      id: "attempt-persist-001",
      executionIntentId: intent.id,
      confirmationId: "confirmation-persist-001",
      userId: intent.userId,
      brokerConnectionId: intent.brokerConnectionId,
      orderDraftVersion: intent.orderDraftVersion,
      idempotencyReference:
        "nivedge-submission-v1:intent-persist-001:1:confirmation-persist-001",
      orderSnapshot: order,
      status: "unknown_reconciling",
      preparedAt: "2026-10-01T10:03:00+05:30",
      dispatchedAt: "2026-10-01T10:04:00+05:30",
      outcomeObservedAt: "2026-10-01T10:05:00+05:30",
      providerCode: "upstox"
    };

    return { intent, attempt };
  }

  function credentialBinding() {
    return {
      providerCode: "upstox",
      brokerConnectionId: "broker-001",
      credentialBundleReference: "credential-bundle:upstox:broker-001"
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

  const state = unknownState();

  const scheduleDecision =
    scheduler.scheduleProviderReconciliationWork({
      ...state,
      credentialBinding: credentialBinding(),
      request: {
        reason: "ambiguous_submission_recovery",
        requestReference: "persist-request-001",
        requestedAt: "2026-10-01T10:05:10+05:30"
      },
      policy: schedulingPolicy,
      existingWorkItems: []
    });

  assert(
    scheduleDecision.disposition === "scheduled",
    "Persistence fixture must schedule reconciliation work."
  );

  const scheduleCommand =
    persistence.createProviderReconciliationSchedulePersistenceCommand({
      ...state,
      decision: scheduleDecision,
      observedIdentityWorkItems: []
    });

  assert(
    scheduleCommand.operation === "schedule_work" &&
      scheduleCommand.atomicity === "all_or_nothing" &&
      scheduleCommand.retrySemantics === "receipt_idempotent" &&
      scheduleCommand.conflictSemantics === "reload_and_recompute",
    "Schedule command must declare all-or-nothing, receipt-idempotent, reload-on-conflict semantics."
  );
  assert(
    preconditionsOf(
      scheduleCommand,
      "execution_state_matches"
    ).length === 1 &&
      preconditionsOf(
        scheduleCommand,
        "identity_workset_matches"
      ).length === 1 &&
      preconditionsOf(
        scheduleCommand,
        "work_reference_absent"
      ).length === 1 &&
      preconditionsOf(
        scheduleCommand,
        "audit_reference_absent"
      ).length === 1,
    "Schedule command must bind execution state, exact observed identity work set, new work absence and audit uniqueness."
  );
  assert(
    writesOf(scheduleCommand, "insert_work").length === 1 &&
      writesOf(scheduleCommand, "append_work_audit").length === 1 &&
      writesOf(scheduleCommand, "record_command_receipt").length === 1,
    "Schedule command must atomically insert work, append scheduling audit and record its command receipt."
  );
  assert(
    scheduleCommand.authoritativeExecutionEvidence === false &&
      scheduleCommand.automaticResubmissionAllowed === false,
    "Persistence commands must not become execution evidence or retry authority."
  );

  assertTypeError(
    () =>
      persistence.createProviderReconciliationSchedulePersistenceCommand({
        ...state,
        decision: {
          ...scheduleDecision,
          audit: {
            ...scheduleDecision.audit,
            eventType: "reconciliation_work_deduplicated"
          }
        },
        observedIdentityWorkItems: []
      }),
    /event\/execution\/work\/request identity/
  );

  const scheduleCommandRetry =
    persistence.createProviderReconciliationSchedulePersistenceCommand({
      ...state,
      decision: scheduleDecision,
      observedIdentityWorkItems: []
    });

  assert(
    scheduleCommandRetry.commandReference ===
      scheduleCommand.commandReference,
    "The same persistence decision/snapshot must derive the same retry command reference."
  );

  const secondScheduleDecision =
    scheduler.scheduleProviderReconciliationWork({
      ...state,
      credentialBinding: credentialBinding(),
      request: {
        reason: "manual_recheck",
        requestReference: "persist-request-race",
        requestedAt: "2026-10-01T10:05:11+05:30"
      },
      policy: schedulingPolicy,
      existingWorkItems: []
    });

  assert(
    secondScheduleDecision.disposition === "scheduled",
    "A second isolated scheduler may independently calculate another scheduled candidate from the same empty snapshot."
  );

  const secondScheduleCommand =
    persistence.createProviderReconciliationSchedulePersistenceCommand({
      ...state,
      decision: secondScheduleDecision,
      observedIdentityWorkItems: []
    });

  assert(
    preconditionsOf(
      secondScheduleCommand,
      "identity_workset_matches"
    )[0].expectedSnapshotReference ===
      preconditionsOf(
        scheduleCommand,
        "identity_workset_matches"
      )[0].expectedSnapshotReference &&
      secondScheduleCommand.commandReference !==
        scheduleCommand.commandReference,
    "Racing schedule candidates must bind the same observed work-set snapshot but retain distinct command identities; only one CAS can commit."
  );

  assertTypeError(
    () =>
      persistence.createProviderReconciliationSchedulePersistenceCommand({
        ...state,
        decision: scheduleDecision,
        observedIdentityWorkItems: [scheduleDecision.workItem]
      }),
    /already present in the observed identity work set/
  );

  const claimA = leases.claimProviderReconciliationWork({
    workItem: scheduleDecision.workItem,
    claimantReference: "worker-a",
    claimedAt: "2026-10-01T10:05:20+05:30",
    policy: leasePolicy
  });
  const claimB = leases.claimProviderReconciliationWork({
    workItem: scheduleDecision.workItem,
    claimantReference: "worker-b",
    claimedAt: "2026-10-01T10:05:20+05:30",
    policy: leasePolicy
  });

  assert(
    claimA.disposition === "claimed" &&
      claimB.disposition === "claimed",
    "Two isolated workers may each calculate a valid candidate claim from the same old snapshot before persistence CAS."
  );
  assert(
    claimA.workStartedAudit !== undefined &&
      claimB.workStartedAudit !== undefined,
    "Initial claims must expose the scheduler work-start audit for atomic persistence."
  );

  assertTypeError(
    () =>
      persistence.createProviderReconciliationClaimPersistenceCommand({
        ...state,
        observedWorkItem: scheduleDecision.workItem,
        decision: {
          ...claimA,
          audit: {
            ...claimA.audit,
            eventType: "reconciliation_lease_busy"
          }
        }
      }),
    /event\/execution\/work\/request identity/
  );

  assertTypeError(
    () =>
      persistence.createProviderReconciliationClaimPersistenceCommand({
        ...state,
        observedWorkItem: scheduleDecision.workItem,
        decision: {
          ...claimA,
          workStartedAudit: {
            ...claimA.workStartedAudit,
            eventType: "reconciliation_work_completed"
          }
        }
      }),
    /event\/execution\/work\/request identity/
  );

  const claimCommandA =
    persistence.createProviderReconciliationClaimPersistenceCommand({
      ...state,
      observedWorkItem: scheduleDecision.workItem,
      decision: claimA
    });
  const claimCommandB =
    persistence.createProviderReconciliationClaimPersistenceCommand({
      ...state,
      observedWorkItem: scheduleDecision.workItem,
      decision: claimB
    });

  assert(
    claimCommandA.operation === "claim_work" &&
      writesOf(claimCommandA, "replace_work").length === 1 &&
      writesOf(claimCommandA, "put_lease_state").length === 1 &&
      writesOf(claimCommandA, "append_work_audit").length === 1 &&
      writesOf(claimCommandA, "append_lease_audit").length === 1,
    "Initial claim persistence must atomically transition work to running, store lease ownership and append both work-start and lease audits."
  );
  assert(
    preconditionsOf(
      claimCommandA,
      "work_snapshot_matches"
    )[0].expectedSnapshotReference ===
      preconditionsOf(
        claimCommandB,
        "work_snapshot_matches"
      )[0].expectedSnapshotReference &&
      preconditionsOf(
        claimCommandA,
        "lease_state_matches"
      )[0].expectedSnapshotReference ===
      preconditionsOf(
        claimCommandB,
        "lease_state_matches"
      )[0].expectedSnapshotReference &&
      claimCommandA.commandReference !==
        claimCommandB.commandReference,
    "Competing claim commands must fence on the same old work/lease snapshot; a persistence adapter can allow only one to commit."
  );

  assertTypeError(
    () =>
      persistence.createProviderReconciliationClaimPersistenceCommand({
        ...state,
        observedWorkItem: scheduleDecision.workItem,
        decision: {
          ...claimA,
          workStartedAudit: undefined
        }
      }),
    /must retain the work-start audit/
  );

  const renewed = leases.renewProviderReconciliationWorkLease({
    workItem: claimA.workItem,
    leaseState: claimA.leaseState,
    lease: claimA.lease,
    renewedAt: "2026-10-01T10:05:30+05:30",
    policy: leasePolicy
  });

  assert(
    renewed.disposition === "renewed",
    "Renewal fixture must renew current lease ownership."
  );

  const renewalCommand =
    persistence.createProviderReconciliationRenewalPersistenceCommand({
      ...state,
      observedWorkItem: claimA.workItem,
      observedLeaseState: claimA.leaseState,
      decision: renewed
    });

  assert(
    renewalCommand.operation === "renew_lease" &&
      writesOf(renewalCommand, "put_lease_state").length === 1 &&
      writesOf(renewalCommand, "append_lease_audit").length === 1 &&
      writesOf(renewalCommand, "replace_work").length === 0,
    "Renewal persistence must replace only lease ownership evidence and append its audit."
  );

  const released = leases.releaseProviderReconciliationWorkLease({
    workItem: claimA.workItem,
    leaseState: renewed.leaseState,
    lease: renewed.lease,
    releasedAt: "2026-10-01T10:05:35+05:30",
    policy: leasePolicy
  });

  assert(
    released.disposition === "released",
    "Release fixture must cooperatively release current ownership."
  );

  const releaseCommand =
    persistence.createProviderReconciliationReleasePersistenceCommand({
      ...state,
      observedWorkItem: claimA.workItem,
      observedLeaseState: renewed.leaseState,
      decision: released
    });

  assert(
    releaseCommand.operation === "release_lease" &&
      writesOf(releaseCommand, "put_lease_state").length === 1 &&
      writesOf(releaseCommand, "append_lease_audit").length === 1,
    "Release persistence must atomically clear active ownership and append lease audit evidence."
  );

  const reclaimed = leases.claimProviderReconciliationWork({
    workItem: claimA.workItem,
    leaseState: released.leaseState,
    claimantReference: "worker-b",
    claimedAt: "2026-10-01T10:05:35+05:30",
    policy: leasePolicy
  });

  assert(
    reclaimed.disposition === "claimed" &&
      reclaimed.mode === "released_reclaim" &&
      reclaimed.workStartedAudit === undefined,
    "Reclaim of already-running work must advance fencing without emitting a second lifecycle-start audit."
  );

  const reclaimCommand =
    persistence.createProviderReconciliationClaimPersistenceCommand({
      ...state,
      observedWorkItem: claimA.workItem,
      observedLeaseState: released.leaseState,
      decision: reclaimed
    });

  assert(
    writesOf(reclaimCommand, "replace_work").length === 0 &&
      writesOf(reclaimCommand, "append_work_audit").length === 0 &&
      writesOf(reclaimCommand, "put_lease_state").length === 1 &&
      writesOf(reclaimCommand, "append_lease_audit").length === 1,
    "Reclaim persistence must update only lease ownership and lease audit; work startedAt/status remain unchanged."
  );

  const staleCompletion =
    leases.completeClaimedProviderReconciliationWork({
      ...state,
      credentialBinding: credentialBinding(),
      workItem: reclaimed.workItem,
      leaseState: reclaimed.leaseState,
      lease: claimA.lease,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:05:40+05:30",
        transportState: "transport_unknown"
      },
      policy: leasePolicy
    });

  assert(
    staleCompletion.disposition === "rejected" &&
      staleCompletion.reason === "stale_lease",
    "Old fencing generation must be rejected before domain completion."
  );

  const staleCompletionCommand =
    persistence.createProviderReconciliationCompletionPersistenceCommand({
      ...state,
      observedWorkItem: reclaimed.workItem,
      observedLeaseState: reclaimed.leaseState,
      decision: staleCompletion
    });

  assert(
    staleCompletionCommand.operation ===
      "record_completion_decision" &&
      writesOf(staleCompletionCommand, "replace_work").length === 0 &&
      writesOf(
        staleCompletionCommand,
        "replace_execution_state"
      ).length === 0 &&
      writesOf(staleCompletionCommand, "append_lease_audit").length === 1,
    "Rejected stale completion persistence must remain audit-only and must never mutate execution/work state."
  );

  const completed =
    leases.completeClaimedProviderReconciliationWork({
      ...state,
      credentialBinding: credentialBinding(),
      workItem: reclaimed.workItem,
      leaseState: reclaimed.leaseState,
      lease: reclaimed.lease,
      observation: {
        providerCode: "upstox",
        checkedAt: "2026-10-01T10:05:50+05:30",
        transportState: "transport_unknown"
      },
      policy: leasePolicy
    });

  assert(
    completed.disposition === "completed",
    "Current fencing owner must be able to calculate completion."
  );

  const completionCommand =
    persistence.createProviderReconciliationCompletionPersistenceCommand({
      ...state,
      observedWorkItem: reclaimed.workItem,
      observedLeaseState: reclaimed.leaseState,
      decision: completed
    });

  assert(
    completionCommand.operation === "complete_work" &&
      writesOf(completionCommand, "replace_work").length === 1 &&
      writesOf(completionCommand, "put_lease_state").length === 1 &&
      writesOf(
        completionCommand,
        "replace_execution_state"
      ).length === 1 &&
      writesOf(completionCommand, "append_work_audit").length === 1 &&
      writesOf(completionCommand, "append_lease_audit").length === 1 &&
      writesOf(
        completionCommand,
        "record_command_receipt"
      ).length === 1,
    "Completion must atomically persist completed work, cleared lease ownership, resulting execution state, both audits and receipt."
  );
  assert(
    preconditionsOf(
      completionCommand,
      "execution_state_matches"
    ).length === 1 &&
      preconditionsOf(
        completionCommand,
        "work_snapshot_matches"
      ).length === 1 &&
      preconditionsOf(
        completionCommand,
        "lease_state_matches"
      )[0].expectedActiveLeaseReference ===
        reclaimed.lease.leaseReference,
    "Completion CAS must bind the exact old execution state, running work snapshot and current active lease reference."
  );

  const completionCommandRetry =
    persistence.createProviderReconciliationCompletionPersistenceCommand({
      ...state,
      observedWorkItem: reclaimed.workItem,
      observedLeaseState: reclaimed.leaseState,
      decision: completed
    });

  assert(
    completionCommandRetry.commandReference ===
      completionCommand.commandReference,
    "Completion command retry must derive the same deterministic receipt identity."
  );

  const receiptWrite = writesOf(
    completionCommand,
    "record_command_receipt"
  )[0];
  assert(
    receiptWrite.receipt.commandReference ===
      completionCommand.commandReference &&
      receiptWrite.receipt.operation === "complete_work",
    "Command receipt must bind the exact command identity and operation."
  );

  const completionAuditWrites = completionCommand.writes.filter(
    (write) =>
      write.kind === "append_work_audit" ||
      write.kind === "append_lease_audit"
  );
  const serializedAudits = JSON.stringify(completionAuditWrites).toLowerCase();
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
      `Persistence audit writes leaked provider/credential material: ${forbidden}`
    );
  }

  assert(
    !JSON.stringify(completionCommand.preconditions)
      .toLowerCase()
      .includes("credential-bundle:"),
    "CAS preconditions must use hashes/references rather than copying credential-bundle references."
  );

  console.log(
    "Provider reconciliation persistence-command tests passed: deterministic receipts, exact scheduling snapshot CAS, competing claim fencing, lifecycle+lease audit atomicity, renewal/release CAS, stale completion audit-only behavior and atomic completion write-set verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
