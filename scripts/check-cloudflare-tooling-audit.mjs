import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function cloudflareToolingDependencies(prepareCommand) {
  const match = /^npm install --no-save --package-lock=false @opennextjs\/cloudflare@(\d+\.\d+\.\d+) wrangler@(\d+\.\d+\.\d+)$/.exec(prepareCommand ?? "");
  if (!match) {
    throw new Error("Cloudflare tooling audit requires the exact pinned, lockfile-neutral preparation command.");
  }
  return { "@opennextjs/cloudflare": match[1], wrangler: match[2] };
}

/** Resolves tooling against the app lock in isolation, without installing code. */
export function auditCloudflareTooling({
  root = process.cwd(),
  tempRoot = tmpdir(),
  run = spawnSync,
  log = console.log
} = {}) {
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const dependencies = cloudflareToolingDependencies(manifest.scripts?.["cloudflare:prepare"]);
  const preview = readFileSync(join(root, ".github/workflows/cloudflare-preview.yml"), "utf8");
  const cleanupPins = [...preview.matchAll(/--package=wrangler@([^\s]+) wrangler preview delete/g)];
  if (cleanupPins.length !== 1 || cleanupPins[0][1] !== dependencies.wrangler) {
    throw new Error("Cloudflare preview cleanup must use the same audited Wrangler pin as preparation.");
  }

  const directory = mkdtempSync(join(tempRoot, "nivedge-cloudflare-tooling-audit-"));
  try {
    writeFileSync(join(directory, "package.json"), JSON.stringify({
      ...manifest,
      name: "nivedge-cloudflare-tooling-audit",
      private: true,
      scripts: undefined,
      dependencies: { ...manifest.dependencies, ...dependencies }
    }, null, 2) + "\n");
    copyFileSync(join(root, "package-lock.json"), join(directory, "package-lock.json"));

    function execute(label, args, timeout) {
      // npm run supplies its CLI path, avoiding a command shell on Windows too.
      const npmCli = process.env.npm_execpath;
      const result = run(
        npmCli ? process.execPath : (process.platform === "win32" ? "npm.cmd" : "npm"),
        npmCli ? [npmCli, ...args] : args,
        {
          cwd: directory,
          encoding: "utf8",
          timeout,
          maxBuffer: 10 * 1024 * 1024,
          shell: !npmCli && process.platform === "win32",
          windowsHide: true
        }
      );
      if (result.error || result.signal || result.status !== 0) {
        throw new Error(`${label} failed: ${result.error?.message ?? result.signal ?? `exit ${result.status}`}\n${result.stdout ?? ""}\n${result.stderr ?? ""}`);
      }
      return result.stdout;
    }

    log(`Auditing Cloudflare tooling: OpenNext ${dependencies["@opennextjs/cloudflare"]}, Wrangler ${dependencies.wrangler}`);
    execute("Cloudflare tooling dependency resolution", [
      "install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund",
      "--include=dev", "--include=optional", "--include=peer"
    ], 180_000);
    const lock = JSON.parse(readFileSync(join(directory, "package-lock.json"), "utf8"));
    for (const [name, version] of Object.entries(dependencies)) {
      if (lock.packages?.[""]?.dependencies?.[name] !== version ||
          lock.packages?.[`node_modules/${name}`]?.version !== version) {
        throw new Error(`Cloudflare tooling resolution did not lock the reviewed ${name} pin.`);
      }
    }
    const output = execute("Cloudflare tooling audit", [
      "audit", "--json", "--audit-level=high",
      "--include=dev", "--include=optional", "--include=peer"
    ], 120_000);
    const report = JSON.parse(output);
    const counts = report.metadata?.vulnerabilities;
    if (report.error || !counts ||
        !Number.isSafeInteger(counts.high) || counts.high !== 0 ||
        !Number.isSafeInteger(counts.critical) || counts.critical !== 0) {
      throw new Error("Cloudflare tooling audit did not establish zero high/critical findings.");
    }
    log("Cloudflare tooling audit passed: zero high/critical findings in the isolated tooling graph.");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  auditCloudflareTooling();
}
