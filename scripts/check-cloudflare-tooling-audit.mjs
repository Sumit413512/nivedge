import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const npmBinary = process.platform === "win32" ? "npm.cmd" : "npm";
const commandPattern = /^npm install --no-save --package-lock=false @opennextjs\/cloudflare@(\d+\.\d+\.\d+) wrangler@(\d+\.\d+\.\d+)$/;

function runNpm(label, args, cwd) {
  console.log(`\n[cloudflare-tooling-audit] ${label}`);

  const result = spawnSync(npmBinary, args, {
    cwd,
    encoding: "utf8",
    env: process.env,
    timeout: 180_000
  });

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);

  if (result.error) {
    throw new Error(`${label} failed to execute npm: ${result.error.message}`);
  }
  if (result.signal) {
    throw new Error(`${label} terminated by signal ${result.signal}.`);
  }
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status}.`);
  }
}

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const prepareCommand = pkg.scripts?.["cloudflare:prepare"];

if (typeof prepareCommand !== "string") {
  throw new TypeError("package.json must define cloudflare:prepare before the tooling graph can be audited.");
}

const match = commandPattern.exec(prepareCommand);
if (!match) {
  throw new TypeError(
    "cloudflare:prepare must remain an exact, no-save, lockfile-neutral install of @opennextjs/cloudflare and wrangler before its transient graph can be audited."
  );
}

const [, openNextVersion, wranglerVersion] = match;
const auditDir = mkdtempSync(join(tmpdir(), "nivedge-cloudflare-tooling-audit-"));

try {
  writeFileSync(
    join(auditDir, "package.json"),
    `${JSON.stringify(
      {
        name: "nivedge-cloudflare-tooling-audit",
        private: true,
        version: "0.0.0",
        dependencies: {
          "@opennextjs/cloudflare": openNextVersion,
          wrangler: wranglerVersion
        }
      },
      null,
      2
    )}\n`,
    "utf8"
  );

  console.log(
    `[cloudflare-tooling-audit] reviewing @opennextjs/cloudflare@${openNextVersion} + wrangler@${wranglerVersion}`
  );

  runNpm(
    "Resolve the exact transient tooling graph without install scripts",
    ["install", "--package-lock-only", "--ignore-scripts", "--audit=false", "--fund=false"],
    auditDir
  );

  runNpm(
    "Reject high or critical vulnerabilities in the transient tooling graph",
    ["audit", "--omit=dev", "--audit-level=high"],
    auditDir
  );

  console.log(
    "\nCloudflare tooling audit gate passed: the exact transient OpenNext/Wrangler graph has no high or critical findings."
  );
} finally {
  rmSync(auditDir, { recursive: true, force: true });
}
