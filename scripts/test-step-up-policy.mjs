import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function identity(overrides = {}) {
  return {
    userId: "test-user",
    assuranceLevel: "aal2",
    authenticationMethods: [],
    appMetadata: {},
    ...overrides
  };
}

const tempDir = mkdtempSync(join(tmpdir(), "nivedge-step-up-"));
const outDir = join(tempDir, "out");
const repoRoot = process.cwd();
const tsconfigPath = join(tempDir, "tsconfig.json");

try {
  writeFileSync(
    tsconfigPath,
    JSON.stringify(
      {
        extends: resolve(repoRoot, "tsconfig.json"),
        compilerOptions: {
          noEmit: false,
          incremental: false,
          module: "Node16",
          moduleResolution: "Node16",
          rootDir: repoRoot,
          outDir
        },
        files: [
          resolve(repoRoot, "src/modules/identity/step-up-policy.ts"),
          resolve(repoRoot, "src/modules/identity/authentication-evidence.ts")
        ],
        include: [],
        exclude: []
      },
      null,
      2
    )
  );

  const tscBinary = resolve(
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc"
  );

  const compile = spawnSync(tscBinary, ["-p", tsconfigPath], {
    cwd: repoRoot,
    encoding: "utf8",
    shell: process.platform === "win32"
  });

  if (compile.error) throw compile.error;
  assert(
    compile.status === 0,
    `Step-up policy test compilation failed.\n${compile.stdout ?? ""}\n${compile.stderr ?? ""}`
  );

  const require = createRequire(import.meta.url);
  const { parseSignedAuthenticationEvidence } = require(
    join(outDir, "src", "modules", "identity", "authentication-evidence.js")
  );
  const {
    evaluateStepUp,
    getStepUpRequirement,
    requireStepUp,
    StepUpAuthenticationRequiredError
  } = require(join(outDir, "src", "modules", "identity", "step-up-policy.js"));

  const now = 1_800_000_000;

  const signedEvidence = parseSignedAuthenticationEvidence({
    aal: "aal2",
    amr: [
      { method: "password", timestamp: now - 100 },
      { method: "totp", timestamp: now - 10 }
    ]
  });
  assert(signedEvidence?.assuranceLevel === "aal2" && signedEvidence.authenticationMethods.length === 2,
    "Signed authentication evidence must preserve valid AAL and AMR entries.");
  assert(parseSignedAuthenticationEvidence({aal:"aal2",amr:[{method:"totp",timestamp:NaN}]}) === null,
    "Malformed signed AMR timestamps must fail closed.");
  assert(parseSignedAuthenticationEvidence({aal:"aal2",amr:Array.from({length:33},()=>({method:"totp",timestamp:now}))}) === null,
    "Oversized signed AMR arrays must fail closed.");
  assert(parseSignedAuthenticationEvidence({aal:"aal1"})?.authenticationMethods.length === 0,
    "Missing AMR may map to empty evidence but cannot manufacture a factor proof.");

  const unrestricted = evaluateStepUp(
    identity({ assuranceLevel: "aal1" }),
    "execution.create_intent",
    now
  );
  assert(unrestricted.satisfied === true, "Draft execution intent must not require final step-up.");
  assert(
    getStepUpRequirement("execution.create_intent") === undefined,
    "Draft execution intent must remain outside the high-risk step-up table."
  );

  const aal1 = evaluateStepUp(identity({ assuranceLevel: "aal1" }), "execution.confirm_live", now);
  assert(
    aal1.satisfied === false && aal1.reason === "aal2_required",
    "Live execution must reject AAL1."
  );

  const missingTotp = evaluateStepUp(identity(), "execution.confirm_live", now);
  assert(
    missingTotp.satisfied === false && missingTotp.reason === "totp_required",
    "Live execution must reject AAL2 without a latest TOTP AMR entry."
  );

  const nonLatestTotp = evaluateStepUp(
    identity({
      authenticationMethods: [
        { method: "password", timestamp: now },
        { method: "totp", timestamp: now - 10 }
      ]
    }),
    "execution.confirm_live",
    now
  );
  assert(
    nonLatestTotp.satisfied === false && nonLatestTotp.reason === "totp_required",
    "A stale/non-latest TOTP method must not satisfy the latest-method requirement."
  );

  for(const methods of [
    [{method:"password",timestamp:now-10},{method:"totp",timestamp:now}],
    [{method:"totp",timestamp:now},{method:"password",timestamp:now-10}],
    [{method:"password",timestamp:now},{method:"totp",timestamp:now}],
    [{method:"totp",timestamp:now},{method:"password",timestamp:now}]
  ])assert(evaluateStepUp(identity({authenticationMethods:methods}),"broker.connect",now).satisfied===true,"Fresh signed TOTP must not depend on AMR order or same-second ties.");
  assert(evaluateStepUp(identity({authenticationMethods:[{method:"totp",timestamp:now-10},{method:"password",timestamp:now}]}),"broker.connect",now).satisfied===false,"Newer password must deny regardless of array order.");
  assert(evaluateStepUp(identity({authenticationMethods:[{method:"totp",timestamp:now},{method:"password",timestamp:NaN}]}),"broker.connect",now).satisfied===false,"Invalid signed method timestamps must fail closed.");

  const freshnessByCapability = new Map([
    ["execution.confirm_live", 300],
    ["broker.connect", 600],
    ["broker.disconnect", 600],
    ["compliance.approve_expert", 600],
    ["compliance.suspend_expert", 600],
    ["performance.publish_claim", 600],
    ["expert.publish_research", 900]
  ]);

  for (const [capability, maxAgeSeconds] of freshnessByCapability) {
    const requirement = getStepUpRequirement(capability);
    assert(
      requirement?.assuranceLevel === "aal2" &&
        requirement?.authenticationMethod === "totp" &&
        requirement?.maxAgeSeconds === maxAgeSeconds,
      `${capability} step-up contract drifted from the approved AAL2/TOTP freshness window.`
    );

    const atBoundary = evaluateStepUp(
      identity({ authenticationMethods: [{ method: "totp", timestamp: now - maxAgeSeconds }] }),
      capability,
      now
    );
    assert(atBoundary.satisfied === true, `${capability} must accept TOTP exactly at its freshness boundary.`);

    const expired = evaluateStepUp(
      identity({ authenticationMethods: [{ method: "totp", timestamp: now - maxAgeSeconds - 1 }] }),
      capability,
      now
    );
    assert(
      expired.satisfied === false && expired.reason === "totp_too_old",
      `${capability} must reject TOTP one second beyond its freshness boundary.`
    );
  }

  const skewBoundary = evaluateStepUp(
    identity({ authenticationMethods: [{ method: "totp", timestamp: now + 30 }] }),
    "execution.confirm_live",
    now
  );
  assert(skewBoundary.satisfied === true, "Exactly 30 seconds of future clock skew must remain tolerated.");

  const excessiveSkew = evaluateStepUp(
    identity({ authenticationMethods: [{ method: "totp", timestamp: now + 31 }] }),
    "execution.confirm_live",
    now
  );
  assert(
    excessiveSkew.satisfied === false && excessiveSkew.reason === "totp_timestamp_invalid",
    "Future TOTP evidence beyond the 30-second skew tolerance must fail closed."
  );

  let typedErrorObserved = false;
  try {
    requireStepUp(identity({ assuranceLevel: "aal1" }), "execution.confirm_live", now);
  } catch (error) {
    typedErrorObserved =
      error instanceof StepUpAuthenticationRequiredError &&
      error.capability === "execution.confirm_live" &&
      error.reason === "aal2_required" &&
      error.requirement.maxAgeSeconds === 300;
  }
  assert(typedErrorObserved, "requireStepUp must throw the typed security error with capability/reason context.");

  requireStepUp(identity({ assuranceLevel: "aal1" }), "execution.create_intent", now);

  console.log(
    "Step-up policy behavior tests passed: AAL2/TOTP requirements, freshness cutoffs, clock skew, latest-method semantics and typed failure behavior verified."
  );
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
