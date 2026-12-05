import { readFileSync } from "node:fs";

const modules = [
  "src/modules/watchlists/background-alert-evaluation.ts",
  "src/modules/watchlists/background-alert-persistence-command.ts",
  "src/modules/watchlists/background-alert-transport-intent.ts",
  "src/modules/watchlists/background-alert-transport-lifecycle.ts",
  "src/modules/watchlists/background-alert-transport-persistence-command.ts",
  "src/modules/watchlists/background-alert-non-price-persistence-command.ts",
  "src/modules/watchlists/background-domain-alert-condition.ts",
  "src/modules/watchlists/broker-connection-attention-alert.ts",
  "src/modules/watchlists/paper-position-boundary-alert.ts",
  "src/modules/watchlists/paper-setup-expiry-alert.ts",
];

function assert(condition, message) {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
}

for (const path of modules) {
  const source = readFileSync(path, "utf8");

  assert(
    !/function\s+(?:hashParts|hashCanonical|canonicalize|requireOpaqueReference)\b/.test(source),
    `${path} must reuse background-alert-invariants instead of defining shared invariant helpers locally.`,
  );

  assert(
    !source.includes('from "node:crypto"'),
    `${path} must not own background-alert hashing directly.`,
  );

  assert(
    source.includes('from "./background-alert-invariants"'),
    `${path} must import its shared background-alert invariant helpers.`,
  );
}

const shared = readFileSync(
  "src/modules/watchlists/background-alert-invariants.ts",
  "utf8",
);

for (const required of [
  "export function hashParts",
  "export function hashCanonical",
  "export function requireOpaqueReference",
  "const maxReferenceLength = 256",
  'createHash("sha256")',
]) {
  assert(
    shared.includes(required),
    `Shared background-alert invariants are missing: ${required}`,
  );
}

console.log(
  "Background-alert invariant check passed: shared hashing, canonicalization and reference validation remain centralized.",
);
