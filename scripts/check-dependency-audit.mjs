import { spawnSync } from "node:child_process";

const npmBinary = process.platform === "win32" ? "npm.cmd" : "npm";

function runAudit(label, args) {
  console.log(`\n[dependency-audit] ${label}`);

  const result = spawnSync(npmBinary, args, {
    cwd: process.cwd(),
    encoding: "utf8",
    env: process.env,
    timeout: 120_000
  });

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);

  if (result.error) {
    throw new Error(
      `${label} could not execute npm audit: ${result.error.message}`
    );
  }

  if (result.signal) {
    throw new Error(`${label} npm audit terminated by signal ${result.signal}.`);
  }

  if (result.status !== 0) {
    throw new Error(
      `${label} failed. NIVEDGE does not allow high or critical dependency vulnerabilities in the committed dependency graph.`
    );
  }
}

runAudit("Full dependency graph", ["audit", "--audit-level=high"]);
runAudit("Production dependency graph", [
  "audit",
  "--omit=dev",
  "--audit-level=high"
]);

console.log(
  "\nDependency audit gate passed: no high or critical findings in full or production dependency graphs."
);
