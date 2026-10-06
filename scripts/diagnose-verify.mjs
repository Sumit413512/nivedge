import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const npmBinary = process.platform === "win32" ? "npm.cmd" : "npm";
const result = spawnSync(npmBinary, ["run", "verify"], {
  cwd: process.cwd(),
  encoding: "utf8",
  shell: process.platform === "win32",
  env: process.env
});

if (result.error) throw result.error;

const combined = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
const scriptLines = combined
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => /^>\s+nivedge@[^\s]+\s+[^\s]+$/.test(line));

const lastScriptLine = scriptLines.at(-1) ?? null;
const lastScript = lastScriptLine
  ? lastScriptLine.replace(/^>\s+nivedge@[^\s]+\s+/, "")
  : null;

mkdirSync("public", { recursive: true });
writeFileSync(
  "public/verify-diagnostic.json",
  JSON.stringify(
    {
      verifyExitCode: result.status,
      lastScript
    },
    null,
    2
  ) + "\n",
  "utf8"
);

console.log(
  `verify diagnostic captured: exit=${result.status}, lastScript=${lastScript ?? "unknown"}`
);
