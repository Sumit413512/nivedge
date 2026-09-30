/// <reference types="node" />\nimport { createHash } from "node:crypto";
import { requireNonEmptyText } from "./validation";

export interface ProviderCorrelationIdentityInput {
  readonly executionIntentId: string;
  readonly submissionAttemptId: string;
  readonly brokerConnectionId: string;
  readonly providerCode: string;
  readonly idempotencyReference: string;
}

/**
 * Compact deterministic provider-side correlation identity.
 *
 * 20 alphanumeric characters fits the strictest reviewed provider tag limit
 * (Zerodha: 20) while also fitting Upstox (40) and Dhan (30).
 */
export function createProviderCorrelationReference(
  input: ProviderCorrelationIdentityInput
): string {
  const parts = [
    requireNonEmptyText(input.executionIntentId, "executionIntentId"),
    requireNonEmptyText(input.submissionAttemptId, "submissionAttemptId"),
    requireNonEmptyText(input.brokerConnectionId, "brokerConnectionId"),
    requireNonEmptyText(input.providerCode, "providerCode"),
    requireNonEmptyText(input.idempotencyReference, "idempotencyReference")
  ];

  const digest = createHash("sha256")
    .update(["nivedge-provider-correlation-v1", ...parts].join("\u0000"), "utf8")
    .digest("hex")
    .slice(0, 18)
    .toUpperCase();

  return `NV${digest}`;
}

export function requireProviderCorrelationReference(
  value: string
): string {
  const normalized = requireNonEmptyText(
    value,
    "providerCorrelationReference"
  );

  if (!/^NV[A-F0-9]{18}$/.test(normalized)) {
    throw new TypeError(
      "providerCorrelationReference must use the canonical NV + 18 uppercase hex format."
    );
  }

  return normalized;
}
