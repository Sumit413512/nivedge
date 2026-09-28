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
  assert(expectedMessage.test(thrown.message), `Unexpected TypeError message: ${thrown.message}`);
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-execution-controls-"));

try {
  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(
    tscBinary,
    [
      "src/domain/execution-controls.ts",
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
    `Execution control test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const controls = require(join(tempDir, "execution-controls.js"));

  const intent = {
    id: "intent-001",
    userId: "user-001",
    brokerConnectionId: "broker-connection-001",
    opportunityVersionId: "opportunity-version-001",
    status: "submitting",
    orderDraft: {
      instrument: {
        market: "NSE",
        symbol: "INFY",
        instrumentId: "NSE_EQ|INE009A01021"
      },
      side: "buy",
      quantity: 10,
      orderType: "market",
      productType: "delivery"
    },
    orderDraftVersion: 1,
    createdAt: "2026-09-28T10:00:00+05:30",
    expiresAt: "2026-09-28T10:15:00+05:30"
  };

  const enabledControls = {
    global: {
      scope: "global",
      enabled: true,
      controlReference: "global-live-execution-v1",
      checkedAt: "2026-09-28T10:04:00+05:30"
    },
    provider: {
      scope: "provider",
      providerCode: "upstox",
      enabled: true,
      controlReference: "provider-upstox-v1",
      checkedAt: "2026-09-28T10:04:00+05:30"
    },
    accountConnection: {
      scope: "account_connection",
      brokerConnectionId: "broker-connection-001",
      enabled: true,
      controlReference: "account-broker-connection-001-v1",
      checkedAt: "2026-09-28T10:04:00+05:30"
    },
    opportunity: {
      scope: "opportunity",
      opportunityVersionId: "opportunity-version-001",
      enabled: true,
      controlReference: "opportunity-version-001-v1",
      checkedAt: "2026-09-28T10:04:00+05:30"
    }
  };

  const evaluatedAt = "2026-09-28T10:05:00+05:30";

  const allowed = controls.evaluateExecutionControls({
    intent,
    providerCode: "upstox",
    controls: enabledControls,
    evaluatedAt
  });

  assert(allowed.allowed === true, "All enabled controls should allow preflight evaluation.");
  assert(
    allowed.controlReferences.length === 4,
    "Allowed evaluation should retain all four control references."
  );

  const required = controls.requireExecutionControlsForLiveSubmission({
    intent,
    providerCode: "upstox",
    controls: enabledControls,
    evaluatedAt
  });

  assert(required.allowed === true, "Submitting intent with all enabled controls should pass.");
  assert(
    required.executionIntentId === "intent-001" &&
      required.providerCode === "upstox" &&
      required.brokerConnectionId === "broker-connection-001" &&
      required.opportunityVersionId === "opportunity-version-001",
    "Live execution permit must bind the exact intent/provider/account/opportunity resources."
  );

  const scopes = [
    ["global", "global", "Global incident stop"],
    ["provider", "provider", "Provider disabled"],
    ["accountConnection", "account_connection", "Account connection disabled"],
    ["opportunity", "opportunity", "Opportunity withdrawn"]
  ];

  for (const [key, scope, reason] of scopes) {
    const snapshot = {
      ...enabledControls,
      [key]: {
        ...enabledControls[key],
        enabled: false,
        disabledReason: reason
      }
    };

    const evaluation = controls.evaluateExecutionControls({
      intent,
      providerCode: "upstox",
      controls: snapshot,
      evaluatedAt
    });

    assert(evaluation.allowed === false, `${scope} disable must block execution.`);
    assert(
      evaluation.blockingControls.length === 1 &&
        evaluation.blockingControls[0].scope === scope &&
        evaluation.blockingControls[0].disabledReason === reason,
      `${scope} blocker evidence must be retained.`
    );
  }

  const multiBlocked = controls.evaluateExecutionControls({
    intent,
    providerCode: "upstox",
    controls: {
      ...enabledControls,
      global: {
        ...enabledControls.global,
        enabled: false,
        disabledReason: "Global incident stop"
      },
      opportunity: {
        ...enabledControls.opportunity,
        enabled: false,
        disabledReason: "Opportunity withdrawn"
      }
    },
    evaluatedAt
  });

  assert(
    multiBlocked.allowed === false &&
      multiBlocked.blockingControls.length === 2,
    "All simultaneous blockers must be retained rather than stopping at the first."
  );

  let disabledError = null;
  try {
    controls.requireExecutionControlsForLiveSubmission({
      intent,
      providerCode: "upstox",
      controls: {
        ...enabledControls,
        provider: {
          ...enabledControls.provider,
          enabled: false,
          disabledReason: "Provider disabled"
        }
      },
      evaluatedAt
    });
  } catch (error) {
    disabledError = error;
  }

  assert(
    disabledError?.name === "LiveExecutionDisabledError",
    "Final live boundary should throw LiveExecutionDisabledError for a disabled control."
  );
  assert(
    disabledError.blockingControls?.[0]?.scope === "provider",
    "Typed live-disable error must expose blocking control evidence."
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "upstox",
        controls: {
          ...enabledControls,
          provider: {
            ...enabledControls.provider,
            providerCode: "zerodha_kite"
          }
        },
        evaluatedAt
      }),
    /does not match the requested providerCode/
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "upstox",
        controls: {
          ...enabledControls,
          accountConnection: {
            ...enabledControls.accountConnection,
            brokerConnectionId: "broker-connection-other"
          }
        },
        evaluatedAt
      }),
    /does not match the execution intent brokerConnectionId/
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "upstox",
        controls: {
          ...enabledControls,
          opportunity: {
            ...enabledControls.opportunity,
            opportunityVersionId: "opportunity-version-other"
          }
        },
        evaluatedAt
      }),
    /does not match the execution intent opportunityVersionId/
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "upstox",
        controls: {
          ...enabledControls,
          global: {
            ...enabledControls.global,
            scope: "provider"
          }
        },
        evaluatedAt
      }),
    /scope mismatch/
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "upstox",
        controls: {
          ...enabledControls,
          global: {
            ...enabledControls.global,
            enabled: false
          }
        },
        evaluatedAt
      }),
    /disabledReason is required/
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "upstox",
        controls: {
          ...enabledControls,
          global: {
            ...enabledControls.global,
            checkedAt: "2026-09-28T10:06:00+05:30"
          }
        },
        evaluatedAt
      }),
    /checkedAt cannot be later than evaluatedAt/
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "upstox",
        controls: {
          ...enabledControls,
          provider: {
            ...enabledControls.provider,
            controlReference: "   "
          }
        },
        evaluatedAt
      }),
    /controlReference is required/
  );

  assertTypeError(
    () =>
      controls.requireExecutionControlsForLiveSubmission({
        intent: { ...intent, status: "confirmed" },
        providerCode: "upstox",
        controls: enabledControls,
        evaluatedAt
      }),
    /requires intent status=submitting/
  );

  assertTypeError(
    () =>
      controls.evaluateExecutionControls({
        intent,
        providerCode: "   ",
        controls: enabledControls,
        evaluatedAt
      }),
    /providerCode is required/
  );

  console.log(
    "Execution kill-control tests passed: global/provider/account/opportunity binding, multi-blocker evidence, fail-closed disable reasons and submitting-state enforcement verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
