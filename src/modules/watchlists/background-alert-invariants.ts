/// <reference types="node" />
import { createHash } from "node:crypto";
import { requireNonEmptyText } from "../../domain/validation";

type CanonicalJson =
  | null
  | boolean
  | number
  | string
  | readonly CanonicalJson[]
  | { readonly [key: string]: CanonicalJson };

const maxReferenceLength = 256;

export function hashParts(
  namespace: string,
  parts: readonly string[],
): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");
  for (const part of parts) {
    hash.update("\u0000", "utf8");
    hash.update(part, "utf8");
  }
  return hash.digest("hex");
}

function canonicalize(value: unknown, name = "value"): CanonicalJson {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new TypeError(`${name} contains a non-finite number.`);
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((entry, index) =>
      canonicalize(entry, `${name}[${index}]`),
    );
  }
  if (typeof value === "object" && value !== null) {
    const source = value as Readonly<Record<string, unknown>>;
    const result: Record<string, CanonicalJson> = {};
    for (const key of Object.keys(source).sort()) {
      const entry = source[key];
      if (entry === undefined) continue;
      result[key] = canonicalize(entry, `${name}.${key}`);
    }
    return result;
  }
  throw new TypeError(`${name} contains unsupported non-JSON data.`);
}

export function hashCanonical(namespace: string, value: unknown): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");
  hash.update("\u0000", "utf8");
  hash.update(JSON.stringify(canonicalize(value)), "utf8");
  return hash.digest("hex");
}

export function requireOpaqueReference(
  value: string,
  name: string,
): string {
  const normalized = requireNonEmptyText(value, name);
  if (
    normalized.length > maxReferenceLength ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) {
    throw new TypeError(`${name} is invalid.`);
  }
  return normalized;
}
