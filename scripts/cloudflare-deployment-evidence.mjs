import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireText(value, name) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new TypeError(`${name} must be a non-empty string.`);
  }
  return value.trim();
}

function requireUuid(value, name) {
  const normalized = requireText(value, name);
  if (!uuidPattern.test(normalized)) {
    throw new TypeError(`${name} must be a UUID.`);
  }
  return normalized;
}

function requireIsoTimestamp(value, name) {
  const normalized = requireText(value, name);
  const parsed = Date.parse(normalized);
  if (!Number.isFinite(parsed)) {
    throw new TypeError(`${name} must be an ISO timestamp.`);
  }
  return normalized;
}

function payloadObject(input, label) {
  const value =
    typeof input === "string"
      ? JSON.parse(input)
      : input;

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${label} payload must be an object.`);
  }
  if (value.success !== true) {
    throw new TypeError(`${label} Cloudflare response must report success=true.`);
  }
  if (
    !value.result ||
    typeof value.result !== "object" ||
    !Array.isArray(value.result.deployments)
  ) {
    throw new TypeError(
      `${label} Cloudflare response must contain result.deployments.`
    );
  }
  if (value.result.deployments.length === 0) {
    throw new TypeError(
      `${label} must contain at least one Worker deployment.`
    );
  }
  return value;
}

function normalizeDeployment(input, label) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError(`${label} must be an object.`);
  }
  if (input.strategy !== "percentage") {
    throw new TypeError(`${label}.strategy must be percentage.`);
  }
  if (!Array.isArray(input.versions) || input.versions.length !== 1) {
    throw new TypeError(
      `${label} must contain exactly one active Worker version.`
    );
  }

  const version = input.versions[0];
  if (!version || typeof version !== "object") {
    throw new TypeError(`${label}.versions[0] must be an object.`);
  }
  if (version.percentage !== 100) {
    throw new TypeError(
      `${label} must route exactly 100% of traffic to one version.`
    );
  }

  return Object.freeze({
    deploymentId: requireUuid(input.id, `${label}.id`),
    createdOn: requireIsoTimestamp(
      input.created_on,
      `${label}.created_on`
    ),
    source: requireText(input.source, `${label}.source`),
    versionId: requireUuid(
      version.version_id,
      `${label}.versions[0].version_id`
    )
  });
}

export function readActiveWorkerDeployment(payload, label = "deployment-list") {
  const parsed = payloadObject(payload, label);
  return normalizeDeployment(
    parsed.result.deployments[0],
    `${label}.result.deployments[0]`
  );
}

function deploymentContainsVersion(deployment, versionId) {
  return (
    deployment &&
    typeof deployment === "object" &&
    Array.isArray(deployment.versions) &&
    deployment.versions.some(
      (version) =>
        version &&
        typeof version === "object" &&
        version.version_id === versionId
    )
  );
}

export function verifyWorkerDeploymentTransition(
  beforePayload,
  afterPayload
) {
  const beforeObject = payloadObject(beforePayload, "before");
  const afterObject = payloadObject(afterPayload, "after");
  const previous = normalizeDeployment(
    beforeObject.result.deployments[0],
    "before.result.deployments[0]"
  );
  const current = normalizeDeployment(
    afterObject.result.deployments[0],
    "after.result.deployments[0]"
  );

  if (current.deploymentId === previous.deploymentId) {
    throw new TypeError(
      "Cloudflare active deployment ID did not change after deploy."
    );
  }
  if (current.versionId === previous.versionId) {
    throw new TypeError(
      "Cloudflare active Worker version ID did not change after deploy."
    );
  }

  const priorDeploymentStillListed =
    afterObject.result.deployments.some(
      (deployment) => deployment?.id === previous.deploymentId
    );
  if (!priorDeploymentStillListed) {
    throw new TypeError(
      "Previous Cloudflare deployment is missing from post-deploy history."
    );
  }

  const priorVersionStillListed =
    afterObject.result.deployments.some((deployment) =>
      deploymentContainsVersion(deployment, previous.versionId)
    );
  if (!priorVersionStillListed) {
    throw new TypeError(
      "Previous Cloudflare Worker version is missing from post-deploy history."
    );
  }

  return Object.freeze({
    previous,
    current
  });
}

export function deploymentIdFingerprint(value) {
  const id = requireUuid(value, "deployment/version id");
  return createHash("sha256").update(id).digest("hex").slice(0, 16);
}

function appendOutput(file, name, value) {
  appendFileSync(file, `${name}=${value}\n`, "utf8");
}

function loadJsonFile(path) {
  return JSON.parse(readFileSync(resolve(path), "utf8"));
}

function publicSummary(evidence) {
  return [
    "### Cloudflare development rollback readiness",
    "",
    `Previous deployment fingerprint: \`${deploymentIdFingerprint(evidence.previous.deploymentId)}\``,
    `Previous version fingerprint: \`${deploymentIdFingerprint(evidence.previous.versionId)}\``,
    `Current deployment fingerprint: \`${deploymentIdFingerprint(evidence.current.deploymentId)}\``,
    `Current version fingerprint: \`${deploymentIdFingerprint(evidence.current.versionId)}\``,
    "",
    "Previous deployment/version remained present in Cloudflare history after the new 100% deployment. No rollback was executed.",
    ""
  ].join("\n");
}

async function runCli(argv) {
  const [mode, ...args] = argv;

  if (mode === "capture-before") {
    const [beforePath, outputPath] = args;
    assert.ok(beforePath && outputPath, "capture-before requires JSON and output paths.");
    const active = readActiveWorkerDeployment(
      loadJsonFile(beforePath),
      "before"
    );
    appendOutput(outputPath, "previous_deployment_id", active.deploymentId);
    appendOutput(outputPath, "previous_version_id", active.versionId);
    appendOutput(
      outputPath,
      "previous_deployment_fingerprint",
      deploymentIdFingerprint(active.deploymentId)
    );
    appendOutput(
      outputPath,
      "previous_version_fingerprint",
      deploymentIdFingerprint(active.versionId)
    );
    return;
  }

  if (mode === "verify-after") {
    const [beforePath, afterPath, outputPath, summaryPath] = args;
    assert.ok(
      beforePath && afterPath && outputPath && summaryPath,
      "verify-after requires before/after JSON, output and summary paths."
    );
    const evidence = verifyWorkerDeploymentTransition(
      loadJsonFile(beforePath),
      loadJsonFile(afterPath)
    );
    appendOutput(outputPath, "current_deployment_id", evidence.current.deploymentId);
    appendOutput(outputPath, "current_version_id", evidence.current.versionId);
    appendOutput(outputPath, "rollback_target_version_id", evidence.previous.versionId);
    appendOutput(
      outputPath,
      "current_deployment_fingerprint",
      deploymentIdFingerprint(evidence.current.deploymentId)
    );
    appendOutput(
      outputPath,
      "current_version_fingerprint",
      deploymentIdFingerprint(evidence.current.versionId)
    );
    appendOutput(
      outputPath,
      "rollback_target_fingerprint",
      deploymentIdFingerprint(evidence.previous.versionId)
    );
    appendFileSync(summaryPath, publicSummary(evidence), "utf8");
    return;
  }

  throw new TypeError(
    "Usage: cloudflare-deployment-evidence.mjs capture-before <before.json> <GITHUB_OUTPUT> | verify-after <before.json> <after.json> <GITHUB_OUTPUT> <GITHUB_STEP_SUMMARY>"
  );
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === resolve(new URL(import.meta.url).pathname)) {
  runCli(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
