import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const manifestPath = "supabase/development-broker-edge-source.json";
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));

function fail(message) {
  console.error(message);
  process.exit(1);
}

function gitBlobSha(path) {
  const content = readFileSync(path);
  const header = Buffer.from(`blob ${content.length}\0`, "utf8");
  return createHash("sha1").update(header).update(content).digest("hex");
}

if (manifest.project_ref !== "pnnnujpxugsuiqmcatcz") {
  fail("Broker Edge source manifest must remain bound to the dedicated NIVEDGE Development project.");
}
if (manifest.function !== "broker-zerodha") {
  fail("Broker Edge source manifest function identity changed unexpectedly.");
}
if (manifest.production_approved !== false) {
  fail("Development broker Edge source manifest must not claim production approval.");
}

const files = manifest.reviewed_source?.files;
if (!files || typeof files !== "object") {
  fail("Broker Edge source manifest is missing reviewed source files.");
}

for (const [path, record] of Object.entries(files)) {
  if (!record || typeof record.git_blob_sha !== "string" || !/^[0-9a-f]{40}$/.test(record.git_blob_sha)) {
    fail(`Invalid reviewed Git blob SHA for ${path}.`);
  }
  const actual = gitBlobSha(path);
  if (actual !== record.git_blob_sha) {
    fail(
      `${path} changed without updating the reviewed broker Edge source manifest. Expected ${record.git_blob_sha}, got ${actual}.`
    );
  }
}

const hosted = manifest.hosted_observation;
if (!hosted || typeof hosted.exact_source_match !== "boolean") {
  fail("Broker Edge source manifest must record whether the last hosted observation matched reviewed source.");
}
if (hosted.exact_source_match === false) {
  if (manifest.deployment_gate?.state !== "blocked") {
    fail("Known hosted source drift must keep the deployment gate blocked.");
  }
  if (typeof manifest.deployment_gate?.reason !== "string" || manifest.deployment_gate.reason.length < 20) {
    fail("Known hosted source drift requires an explicit remediation reason.");
  }
}

console.log(
  hosted.exact_source_match
    ? "Broker Edge source manifest passed: reviewed source is recorded as hosted-parity evidence."
    : "Broker Edge source manifest passed: reviewed source is pinned and known hosted drift remains explicitly blocked."
);
