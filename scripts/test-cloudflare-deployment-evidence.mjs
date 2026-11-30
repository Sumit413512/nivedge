import assert from "node:assert/strict";
import {
  deploymentIdFingerprint,
  readActiveWorkerDeployment,
  verifyWorkerDeploymentTransition
} from "./cloudflare-deployment-evidence.mjs";

const deploymentA =
  "182bd5e5-6e1a-4fe4-a799-aa6d9a6ab26e";
const versionA =
  "023e105f-2a42-4f8b-a1c1-73f6a2a30c0f";
const deploymentB =
  "282bd5e5-6e1a-4fe4-a799-aa6d9a6ab26f";
const versionB =
  "123e105f-2a42-4f8b-a1c1-73f6a2a30c1";

function deployment(id, versionId, createdOn) {
  return {
    id,
    created_on: createdOn,
    source: "api",
    strategy: "percentage",
    versions: [
      {
        percentage: 100,
        version_id: versionId
      }
    ]
  };
}

function payload(deployments) {
  return {
    success: true,
    errors: [],
    messages: [],
    result: { deployments }
  };
}

function throws(fn, pattern, message) {
  assert.throws(fn, pattern, message);
}

const before = payload([
  deployment(
    deploymentA,
    versionA,
    "2026-12-01T00:00:00.000Z"
  )
]);
const after = payload([
  deployment(
    deploymentB,
    versionB,
    "2026-12-01T00:05:00.000Z"
  ),
  deployment(
    deploymentA,
    versionA,
    "2026-12-01T00:00:00.000Z"
  )
]);

const active = readActiveWorkerDeployment(before, "fixture-before");
assert.deepEqual(active, {
  deploymentId: deploymentA,
  createdOn: "2026-12-01T00:00:00.000Z",
  source: "api",
  versionId: versionA
});

const evidence = verifyWorkerDeploymentTransition(before, after);
assert.equal(evidence.previous.versionId, versionA);
assert.equal(evidence.current.versionId, versionB);
assert.notEqual(
  deploymentIdFingerprint(versionA),
  deploymentIdFingerprint(versionB)
);
assert.match(
  deploymentIdFingerprint(versionA),
  /^[0-9a-f]{16}$/
);

throws(
  () =>
    readActiveWorkerDeployment(
      { success: false, result: { deployments: [] } },
      "failed"
    ),
  /success=true/,
  "Cloudflare API failure must fail closed"
);

throws(
  () => readActiveWorkerDeployment(payload([]), "empty"),
  /at least one Worker deployment/,
  "Empty history must fail closed"
);

throws(
  () =>
    readActiveWorkerDeployment(
      payload([
        {
          ...deployment(
            deploymentA,
            versionA,
            "2026-12-01T00:00:00.000Z"
          ),
          versions: [
            { percentage: 50, version_id: versionA },
            { percentage: 50, version_id: versionB }
          ]
        }
      ]),
      "split"
    ),
  /exactly one active Worker version/,
  "Split deployment is ambiguous for the simple rollback baseline"
);

throws(
  () =>
    readActiveWorkerDeployment(
      payload([
        {
          ...deployment(
            deploymentA,
            versionA,
            "2026-12-01T00:00:00.000Z"
          ),
          versions: [
            { percentage: 99, version_id: versionA }
          ]
        }
      ]),
      "partial"
    ),
  /exactly 100%/,
  "Non-100% active version must fail closed"
);

throws(
  () =>
    verifyWorkerDeploymentTransition(
      before,
      payload([
        deployment(
          deploymentA,
          versionB,
          "2026-12-01T00:05:00.000Z"
        )
      ])
    ),
  /deployment ID did not change/,
  "A deploy must create a new deployment identity"
);

throws(
  () =>
    verifyWorkerDeploymentTransition(
      before,
      payload([
        deployment(
          deploymentB,
          versionA,
          "2026-12-01T00:05:00.000Z"
        ),
        deployment(
          deploymentA,
          versionA,
          "2026-12-01T00:00:00.000Z"
        )
      ])
    ),
  /version ID did not change/,
  "A deploy must create a new Worker version identity"
);

throws(
  () =>
    verifyWorkerDeploymentTransition(
      before,
      payload([
        deployment(
          deploymentB,
          versionB,
          "2026-12-01T00:05:00.000Z"
        )
      ])
    ),
  /Previous Cloudflare deployment is missing/,
  "Prior deployment history must remain visible"
);

throws(
  () =>
    readActiveWorkerDeployment(
      payload([
        deployment(
          "not-a-deployment-id",
          versionA,
          "2026-12-01T00:00:00.000Z"
        )
      ])
    ),
  /must be a UUID/,
  "Malformed deployment identities must fail closed"
);

console.log(
  "Cloudflare rollback-evidence tests passed: single-version active deployment, changed deploy/version identities, retained rollback target, fingerprints and malformed/ambiguous fail-closed behavior verified."
);
