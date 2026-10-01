/// <reference types="node" />
import { createHash } from "node:crypto";
import { requireProviderCorrelationReference } from "../../domain/provider-correlation";
import {
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import type { BrokerProviderCode } from "./provider-policy";

export type ProviderCallbackAuthenticityDisposition =
  | "unverified_reconciliation_hint"
  | "checksum_claim_present_verification_required"
  | "checksum_claim_missing_or_malformed";

export type ProviderCallbackIgnoreReason =
  | "malformed_payload"
  | "unsupported_event_type";

export interface ProviderCallbackObservation {
  readonly providerCode: BrokerProviderCode;
  /**
   * Nivedge server receive time, not a provider-supplied timestamp.
   * Provider timestamps remain opaque callback evidence and are not used to
   * infer chronology at this boundary.
   */
  readonly receivedAt: string;
  readonly body: unknown;
}

export interface ProviderCallbackReconciliationTrigger {
  readonly triggerReference: string;
  readonly payloadFingerprint: string;
  readonly providerCode: BrokerProviderCode;
  readonly receivedAt: string;
  readonly source: "provider_callback";
  readonly providerOrderId: string;
  readonly providerCorrelationReference?: string;
  readonly providerStatus?: string;
  readonly authenticityDisposition: ProviderCallbackAuthenticityDisposition;
  /**
   * A callback can identify a candidate order, but it cannot supply Nivedge's
   * durable broker-connection/submission binding by itself.
   */
  readonly requiresLocalSubmissionBinding: true;
  /**
   * Raw callback claims never become execution/fill truth directly.
   * A connection-bound provider reconciliation lookup remains mandatory.
   */
  readonly requiresAuthoritativeReconciliation: true;
  readonly authoritativeExecutionEvidence: false;
  readonly automaticResubmissionAllowed: false;
}

export type ProviderCallbackNormalizationResult =
  | {
      readonly disposition: "reconcile";
      readonly trigger: ProviderCallbackReconciliationTrigger;
    }
  | {
      readonly disposition: "ignore";
      readonly providerCode: BrokerProviderCode;
      readonly receivedAt: string;
      readonly reason: ProviderCallbackIgnoreReason;
    };

interface ExtractedCallbackIdentity {
  readonly providerOrderId: string;
  readonly providerCorrelationReference?: string;
  readonly providerStatus?: string;
  readonly authenticityDisposition: ProviderCallbackAuthenticityDisposition;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyExternalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized.length === 0 ? undefined : normalized;
}

function requireBrokerProviderCode(value: string): BrokerProviderCode {
  if (
    value !== "upstox" &&
    value !== "zerodha_kite" &&
    value !== "dhanhq_partner"
  ) {
    throw new TypeError("providerCode is not a supported broker provider.");
  }

  return value;
}

function optionalCanonicalCorrelation(value: unknown): string | undefined {
  const candidate = nonEmptyExternalString(value);
  if (candidate === undefined) return undefined;

  try {
    return requireProviderCorrelationReference(candidate);
  } catch {
    return undefined;
  }
}

function isChecksumClaim(value: unknown): boolean {
  return (
    typeof value === "string" &&
    /^[A-Fa-f0-9]{64}$/.test(value.trim())
  );
}

function canonicalizeJson(
  value: unknown,
  ancestors: ReadonlySet<object> = new Set()
): string | undefined {
  if (value === null) return "null";

  switch (typeof value) {
    case "string":
    case "boolean":
      return JSON.stringify(value);

    case "number":
      return Number.isFinite(value) ? JSON.stringify(value) : undefined;

    case "object": {
      const objectValue = value as object;
      if (ancestors.has(objectValue)) return undefined;

      const nextAncestors = new Set(ancestors);
      nextAncestors.add(objectValue);

      if (Array.isArray(value)) {
        const entries = value.map((entry) =>
          canonicalizeJson(entry, nextAncestors)
        );

        return entries.some((entry) => entry === undefined)
          ? undefined
          : `[${(entries as string[]).join(",")}]`;
      }

      const record = value as Record<string, unknown>;
      const entries: string[] = [];

      for (const key of Object.keys(record).sort()) {
        const serialized = canonicalizeJson(record[key], nextAncestors);
        if (serialized === undefined) return undefined;
        entries.push(`${JSON.stringify(key)}:${serialized}`);
      }

      return `{${entries.join(",")}}`;
    }

    default:
      return undefined;
  }
}

function createPayloadFingerprint(
  providerCode: BrokerProviderCode,
  body: unknown
): string | undefined {
  const canonicalBody = canonicalizeJson(body);
  if (canonicalBody === undefined) return undefined;

  return createHash("sha256")
    .update("nivedge-provider-callback-payload-v1\u0000", "utf8")
    .update(providerCode, "utf8")
    .update("\u0000", "utf8")
    .update(canonicalBody, "utf8")
    .digest("hex");
}

function createTriggerReference(input: {
  readonly providerCode: BrokerProviderCode;
  readonly payloadFingerprint: string;
}): string {
  return [
    "nivedge-provider-callback-v1",
    input.providerCode,
    input.payloadFingerprint
  ].join(":");
}

function extractUpstox(
  body: Record<string, unknown>
): ExtractedCallbackIdentity | ProviderCallbackIgnoreReason {
  if (body.update_type !== "order") {
    return "unsupported_event_type";
  }

  const providerOrderId = nonEmptyExternalString(body.order_id);
  if (providerOrderId === undefined) return "malformed_payload";

  const providerCorrelationReference = optionalCanonicalCorrelation(body.tag);
  const providerStatus = nonEmptyExternalString(body.status);

  return {
    providerOrderId,
    ...(providerCorrelationReference === undefined
      ? {}
      : { providerCorrelationReference }),
    ...(providerStatus === undefined ? {} : { providerStatus }),
    authenticityDisposition: "unverified_reconciliation_hint"
  };
}

function extractZerodha(
  body: Record<string, unknown>
): ExtractedCallbackIdentity | ProviderCallbackIgnoreReason {
  const providerOrderId = nonEmptyExternalString(body.order_id);
  if (providerOrderId === undefined) return "malformed_payload";

  const providerCorrelationReference = optionalCanonicalCorrelation(body.tag);
  const providerStatus = nonEmptyExternalString(body.status);

  return {
    providerOrderId,
    ...(providerCorrelationReference === undefined
      ? {}
      : { providerCorrelationReference }),
    ...(providerStatus === undefined ? {} : { providerStatus }),
    authenticityDisposition: isChecksumClaim(body.checksum)
      ? "checksum_claim_present_verification_required"
      : "checksum_claim_missing_or_malformed"
  };
}

function extractDhan(
  body: Record<string, unknown>
): ExtractedCallbackIdentity | ProviderCallbackIgnoreReason {
  const providerOrderId = nonEmptyExternalString(body.orderId);
  if (providerOrderId === undefined) return "malformed_payload";

  const providerCorrelationReference = optionalCanonicalCorrelation(
    body.correlationId
  );
  const providerStatus = nonEmptyExternalString(body.orderStatus);

  return {
    providerOrderId,
    ...(providerCorrelationReference === undefined
      ? {}
      : { providerCorrelationReference }),
    ...(providerStatus === undefined ? {} : { providerStatus }),
    authenticityDisposition: "unverified_reconciliation_hint"
  };
}

/**
 * Converts a raw provider callback into a narrow reconciliation trigger.
 *
 * Security boundary:
 * - callbacks never become acknowledgement/fill/cancel/reject truth directly;
 * - callbacks never authorize resubmission;
 * - the exact durable Nivedge submission/broker connection must be found
 *   locally before any provider reconciliation request can be built;
 * - provider-supplied timestamps are not used to invent chronology;
 * - the payload fingerprint is only a best-effort duplicate-delivery key.
 *
 * Zerodha documents a callback checksum, but this module deliberately does not
 * read broker secrets or claim to verify that checksum. A syntactically present
 * checksum is therefore still marked verification-required.
 */
export function normalizeProviderCallbackToReconciliationTrigger(
  observation: ProviderCallbackObservation
): ProviderCallbackNormalizationResult {
  const providerCode = requireBrokerProviderCode(
    requireNonEmptyText(observation.providerCode, "providerCode")
  );
  const receivedAt = requireIso8601Timestamp(
    observation.receivedAt,
    "receivedAt"
  );

  if (!isRecord(observation.body)) {
    return {
      disposition: "ignore",
      providerCode,
      receivedAt,
      reason: "malformed_payload"
    };
  }

  const payloadFingerprint = createPayloadFingerprint(
    providerCode,
    observation.body
  );
  if (payloadFingerprint === undefined) {
    return {
      disposition: "ignore",
      providerCode,
      receivedAt,
      reason: "malformed_payload"
    };
  }

  let extracted: ExtractedCallbackIdentity | ProviderCallbackIgnoreReason;

  switch (providerCode) {
    case "upstox":
      extracted = extractUpstox(observation.body);
      break;

    case "zerodha_kite":
      extracted = extractZerodha(observation.body);
      break;

    case "dhanhq_partner":
      extracted = extractDhan(observation.body);
      break;
  }

  if (typeof extracted === "string") {
    return {
      disposition: "ignore",
      providerCode,
      receivedAt,
      reason: extracted
    };
  }

  return {
    disposition: "reconcile",
    trigger: {
      triggerReference: createTriggerReference({
        providerCode,
        payloadFingerprint
      }),
      payloadFingerprint,
      providerCode,
      receivedAt,
      source: "provider_callback",
      providerOrderId: requireNonEmptyText(
        extracted.providerOrderId,
        "providerOrderId"
      ),
      ...(extracted.providerCorrelationReference === undefined
        ? {}
        : {
            providerCorrelationReference:
              extracted.providerCorrelationReference
          }),
      ...(extracted.providerStatus === undefined
        ? {}
        : { providerStatus: extracted.providerStatus }),
      authenticityDisposition: extracted.authenticityDisposition,
      requiresLocalSubmissionBinding: true,
      requiresAuthoritativeReconciliation: true,
      authoritativeExecutionEvidence: false,
      automaticResubmissionAllowed: false
    }
  };
}
