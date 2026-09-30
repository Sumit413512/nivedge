import type { ExecutionSubmissionOutcome } from "../../domain/execution-submission";
import {
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import type { BrokerProviderCode } from "./provider-policy";

export type ProviderSubmissionTransportState =
  | "response_received"
  | "transport_unknown";

export interface ProviderSubmissionObservation {
  readonly providerCode: BrokerProviderCode;
  readonly observedAt: string;
  readonly transportState: ProviderSubmissionTransportState;
  readonly httpStatus?: number;
  readonly body?: unknown;
  readonly providerRequestId?: string;
}

const dhanSubmissionStatuses = [
  "TRANSIT",
  "PENDING",
  "REJECTED",
  "CANCELLED",
  "PART_TRADED",
  "TRADED",
  "EXPIRED"
] as const;

type DhanSubmissionStatus = (typeof dhanSubmissionStatuses)[number];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalProviderRequestId(
  value: string | undefined
): string | undefined {
  return value === undefined
    ? undefined
    : requireNonEmptyText(value, "providerRequestId");
}

function requireHttpStatus(value: number | undefined): number {
  if (
    value === undefined ||
    !Number.isSafeInteger(value) ||
    value < 100 ||
    value > 599
  ) {
    throw new TypeError(
      "httpStatus must be an integer between 100 and 599 when a response was received."
    );
  }
  return value;
}

function isSuccessfulHttpStatus(value: number): boolean {
  return value >= 200 && value <= 299;
}

function nonEmptyExternalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized.length === 0 ? undefined : normalized;
}

function unknownOutcome(input: {
  readonly observedAt: string;
  readonly providerRequestId?: string;
  readonly providerOrderId?: string;
}): ExecutionSubmissionOutcome {
  return {
    status: "unknown_reconciling",
    observedAt: input.observedAt,
    ...(input.providerOrderId === undefined
      ? {}
      : { providerOrderId: input.providerOrderId }),
    ...(input.providerRequestId === undefined
      ? {}
      : { providerRequestId: input.providerRequestId })
  };
}

function acknowledgedOutcome(input: {
  readonly observedAt: string;
  readonly providerOrderId: string;
  readonly providerRequestId?: string;
}): ExecutionSubmissionOutcome {
  return {
    status: "broker_acknowledged",
    providerOrderId: input.providerOrderId,
    acknowledgedAt: input.observedAt,
    ...(input.providerRequestId === undefined
      ? {}
      : { providerRequestId: input.providerRequestId })
  };
}

function rejectedOutcome(input: {
  readonly observedAt: string;
  readonly providerOrderId?: string;
  readonly providerRequestId?: string;
  readonly rejectionReason: string;
}): ExecutionSubmissionOutcome {
  return {
    status: "rejected",
    rejectedAt: input.observedAt,
    rejectionReason: input.rejectionReason,
    ...(input.providerOrderId === undefined
      ? {}
      : { providerOrderId: input.providerOrderId }),
    ...(input.providerRequestId === undefined
      ? {}
      : { providerRequestId: input.providerRequestId })
  };
}

function normalizeUpstoxSubmission(input: {
  readonly body: unknown;
  readonly observedAt: string;
  readonly providerRequestId?: string;
}): ExecutionSubmissionOutcome {
  if (!isRecord(input.body) || input.body.status !== "success") {
    return unknownOutcome(input);
  }

  const data = input.body.data;
  if (!isRecord(data) || !Array.isArray(data.order_ids)) {
    return unknownOutcome(input);
  }

  if (data.order_ids.length !== 1) {
    return unknownOutcome(input);
  }

  const providerOrderId = nonEmptyExternalString(data.order_ids[0]);
  if (providerOrderId === undefined) {
    return unknownOutcome(input);
  }

  return acknowledgedOutcome({
    ...input,
    providerOrderId
  });
}

function normalizeZerodhaSubmission(input: {
  readonly body: unknown;
  readonly observedAt: string;
  readonly providerRequestId?: string;
}): ExecutionSubmissionOutcome {
  if (!isRecord(input.body) || input.body.status !== "success") {
    return unknownOutcome(input);
  }

  const data = input.body.data;
  if (!isRecord(data)) {
    return unknownOutcome(input);
  }

  const providerOrderId = nonEmptyExternalString(data.order_id);
  if (providerOrderId === undefined) {
    return unknownOutcome(input);
  }

  return acknowledgedOutcome({
    ...input,
    providerOrderId
  });
}

function normalizeDhanSubmission(input: {
  readonly body: unknown;
  readonly observedAt: string;
  readonly providerRequestId?: string;
}): ExecutionSubmissionOutcome {
  if (!isRecord(input.body)) {
    return unknownOutcome(input);
  }

  const providerOrderId = nonEmptyExternalString(input.body.orderId);
  const rawStatus = nonEmptyExternalString(input.body.orderStatus);

  if (providerOrderId === undefined || rawStatus === undefined) {
    return unknownOutcome(input);
  }

  if (
    !(dhanSubmissionStatuses as readonly string[]).includes(rawStatus)
  ) {
    return unknownOutcome({
      ...input,
      providerOrderId
    });
  }

  const status = rawStatus as DhanSubmissionStatus;

  if (status === "REJECTED" || status === "EXPIRED") {
    return rejectedOutcome({
      ...input,
      providerOrderId,
      rejectionReason: `Dhan order status ${status}.`
    });
  }

  return acknowledgedOutcome({
    ...input,
    providerOrderId
  });
}

/**
 * Converts a raw provider submission observation into the narrow domain-owned
 * submission outcome contract. This function is intentionally conservative:
 * malformed, partial, multi-order or transport-ambiguous observations never
 * become a successful acknowledgement and never authorize an automatic retry.
 *
 * A submission acknowledgement is not execution/fill evidence.
 */
export function normalizeProviderSubmissionObservation(
  observation: ProviderSubmissionObservation
): ExecutionSubmissionOutcome {
  const observedAt = requireIso8601Timestamp(
    observation.observedAt,
    "observedAt"
  );
  const providerRequestId = optionalProviderRequestId(
    observation.providerRequestId
  );

  if (observation.transportState === "transport_unknown") {
    if (observation.httpStatus !== undefined) {
      throw new TypeError(
        "transport_unknown observation must not include httpStatus."
      );
    }

    return unknownOutcome({
      observedAt,
      ...(providerRequestId === undefined
        ? {}
        : { providerRequestId })
    });
  }

  if (observation.transportState !== "response_received") {
    throw new TypeError("transportState is not supported.");
  }

  const httpStatus = requireHttpStatus(observation.httpStatus);

  if (!isSuccessfulHttpStatus(httpStatus)) {
    return unknownOutcome({
      observedAt,
      ...(providerRequestId === undefined
        ? {}
        : { providerRequestId })
    });
  }

  const input = {
    body: observation.body,
    observedAt,
    ...(providerRequestId === undefined
      ? {}
      : { providerRequestId })
  };

  switch (observation.providerCode) {
    case "upstox":
      return normalizeUpstoxSubmission(input);

    case "zerodha_kite":
      return normalizeZerodhaSubmission(input);

    case "dhanhq_partner":
      return normalizeDhanSubmission(input);

    default:
      throw new TypeError("providerCode is not supported.");
  }
}
