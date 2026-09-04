import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const root = process.cwd();
const skip = new Set([".git", "node_modules", ".next"]);
const patterns = [
  /sb_secret_[A-Za-z0-9_-]{12,}/,
  /service_role["'\s:=]+eyJ[A-Za-z0-9._-]+/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/
];
let bad = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name); const s = statSync(p);
    if (s.isDirectory()) walk(p); else if (s.size < 1_000_000) {
      const text = readFileSync(p, "utf8");
      if (patterns.some((rx) => rx.test(text))) bad.push(relative(root, p));
    }
  }
}
walk(root);
if (bad.length) { console.error("Potential committed secret(s):", bad); process.exit(1); }
console.log("Secret pattern check passed.");
