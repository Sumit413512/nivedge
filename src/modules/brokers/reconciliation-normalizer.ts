import type {
  ExecutionSubmissionReconciliationContext,
  ExecutionSubmissionReconciliationOutcome,
  ReconciledExecutionStatus
} from "../../domain/execution-submission";
import { requireProviderCorrelationReference } from "../../domain/provider-correlation";
import {
  requireIso8601Timestamp,
  requireNonEmptyText
} from "../../domain/validation";
import type { BrokerProviderCode } from "./provider-policy";

export type ProviderReconciliationTransportState =
  | "response_received"
  | "transport_unknown";

export interface ProviderReconciliationObservation {
  readonly providerCode: BrokerProviderCode;
  readonly checkedAt: string;
  readonly transportState: ProviderReconciliationTransportState;
  readonly httpStatus?: number;
  readonly body?: unknown;
  readonly providerRequestId?: string;
}

type ProviderRecordClassification =
  | {
      readonly kind: "state";
      readonly normalizedStatus: ReconciledExecutionStatus;
      readonly rejectionReason?: string;
    }
  | {
      readonly kind: "unknown";
    }
  | {
      readonly kind: "conflict";
      readonly reason: string;
    };

interface QuantityEvidence {
  readonly quantity: number;
  readonly filledQuantity: number;
}

type QuantityEvidenceResult =
  | {
      readonly kind: "ok";
      readonly evidence: QuantityEvidence;
    }
  | {
      readonly kind: "unknown";
    }
  | {
      readonly kind: "conflict";
      readonly reason: string;
    };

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
    throw new TypeError(
      "reconciliation.providerCode is not a supported broker provider."
    );
  }
  return value;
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

function requireExpectedQuantity(value: number): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      "reconciliation.order.quantity must be a positive safe integer."
    );
  }
  return value;
}

function inspectQuantityEvidence(input: {
  readonly providerLabel: string;
  readonly quantity: unknown;
  readonly filledQuantity: unknown;
  readonly expectedQuantity: number;
}): QuantityEvidenceResult {
  if (
    typeof input.quantity !== "number" ||
    typeof input.filledQuantity !== "number" ||
    !Number.isSafeInteger(input.quantity) ||
    !Number.isSafeInteger(input.filledQuantity)
  ) {
    return { kind: "unknown" };
  }

  const quantity = input.quantity as number;
  const filledQuantity = input.filledQuantity as number;

  if (
    quantity <= 0 ||
    filledQuantity < 0 ||
    filledQuantity > quantity
  ) {
    return {
      kind: "conflict",
      reason: `${input.providerLabel} returned impossible quantity/fill evidence.`
    };
  }

  if (quantity !== input.expectedQuantity) {
    return {
      kind: "conflict",
      reason: `${input.providerLabel} order quantity does not match the original Nivedge order.`
    };
  }

  return {
    kind: "ok",
    evidence: {
      quantity,
      filledQuantity
    }
  };
}

function stillUnknown(
  checkedAt: string
): ExecutionSubmissionReconciliationOutcome {
  return {
    resolution: "still_unknown",
    checkedAt
  };
}

function conflictOutcome(input: {
  readonly checkedAt: string;
  readonly reason: string;
  readonly candidateProviderOrderIds: readonly string[];
}): ExecutionSubmissionReconciliationOutcome {
  const candidateProviderOrderIds = [
    ...new Set(
      input.candidateProviderOrderIds
        .map((value) => nonEmptyExternalString(value))
        .filter((value): value is string => value !== undefined)
    )
  ];

  if (candidateProviderOrderIds.length === 0) {
    return stillUnknown(input.checkedAt);
  }

  return {
    resolution: "conflict",
    checkedAt: input.checkedAt,
    conflictReason: input.reason,
    candidateProviderOrderIds
  };
}

function matchedOutcome(input: {
  readonly checkedAt: string;
  readonly providerOrderId: string;
  readonly providerRequestId?: string;
  readonly normalizedStatus: ReconciledExecutionStatus;
  readonly rejectionReason?: string;
}): ExecutionSubmissionReconciliationOutcome {
  if (input.normalizedStatus === "rejected") {
    return {
      resolution: "matched",
      checkedAt: input.checkedAt,
      providerOrderId: input.providerOrderId,
      ...(input.providerRequestId === undefined
        ? {}
        : { providerRequestId: input.providerRequestId }),
      normalizedStatus: "rejected",
      rejectionReason: requireNonEmptyText(
        input.rejectionReason ?? "Provider reported the order as rejected.",
        "rejectionReason"
      )
    };
  }

  return {
    resolution: "matched",
    checkedAt: input.checkedAt,
    providerOrderId: input.providerOrderId,
    ...(input.providerRequestId === undefined
      ? {}
      : { providerRequestId: input.providerRequestId }),
    normalizedStatus: input.normalizedStatus
  };
}

function classifyOpenLikeState(
  quantity: QuantityEvidence,
  providerLabel: string
): ProviderRecordClassification {
  if (quantity.filledQuantity === 0) {
    return {
      kind: "state",
      normalizedStatus: "broker_acknowledged"
    };
  }

  if (quantity.filledQuantity < quantity.quantity) {
    return {
      kind: "state",
      normalizedStatus: "partially_filled"
    };
  }

  return {
    kind: "conflict",
    reason: `${providerLabel} returned a non-terminal status with fully filled quantity.`
  };
}

const upstoxOpenLikeStatuses = new Set([
  "validation pending",
  "modify pending",
  "trigger pending",
  "put order req received",
  "modify after market order req received",
  "open",
  "modify validation pending",
  "after market order req received",
  "modified",
  "not cancelled",
  "cancel pending",
  "open pending",
  "not modified"
]);

function classifyUpstoxRecord(
  record: Record<string, unknown>,
  expectedQuantity: number
): ProviderRecordClassification {
  const rawStatus = nonEmptyExternalString(record.status)?.toLowerCase();
  if (rawStatus === undefined) return { kind: "unknown" };

  const quantity = inspectQuantityEvidence({
    providerLabel: "Upstox",
    quantity: record.quantity,
    filledQuantity: record.filled_quantity,
    expectedQuantity
  });

  if (quantity.kind === "unknown") return { kind: "unknown" };
  if (quantity.kind === "conflict") return quantity;

  if (rawStatus === "complete") {
    return quantity.evidence.filledQuantity === quantity.evidence.quantity
      ? { kind: "state", normalizedStatus: "filled" }
      : {
          kind: "conflict",
          reason:
            "Upstox reported complete without the full original quantity filled."
        };
  }

  if (rawStatus === "rejected") {
    return quantity.evidence.filledQuantity === 0
      ? {
          kind: "state",
          normalizedStatus: "rejected",
          rejectionReason:
            nonEmptyExternalString(record.status_message) ??
            "Upstox order status rejected."
        }
      : {
          kind: "conflict",
          reason:
            "Upstox reported rejection after non-zero fill evidence that cannot be represented as a simple rejected order."
        };
  }

  if (
    rawStatus === "cancelled" ||
    rawStatus === "cancelled after market order"
  ) {
    return quantity.evidence.filledQuantity === 0
      ? { kind: "state", normalizedStatus: "cancelled" }
      : {
          kind: "conflict",
          reason:
            "Upstox reported cancellation after non-zero fill evidence that requires explicit review."
        };
  }

  if (upstoxOpenLikeStatuses.has(rawStatus)) {
    return classifyOpenLikeState(quantity.evidence, "Upstox");
  }

  return { kind: "unknown" };
}

const zerodhaOpenLikeStatuses = new Set([
  "OPEN",
  "PUT ORDER REQ RECEIVED",
  "VALIDATION PENDING",
  "OPEN PENDING",
  "MODIFY VALIDATION PENDING",
  "MODIFY PENDING",
  "TRIGGER PENDING",
  "CANCEL PENDING",
  "AMO REQ RECEIVED"
]);

function classifyZerodhaRecord(
  record: Record<string, unknown>,
  expectedQuantity: number
): ProviderRecordClassification {
  const rawStatus = nonEmptyExternalString(record.status)?.toUpperCase();
  if (rawStatus === undefined) return { kind: "unknown" };

  const quantity = inspectQuantityEvidence({
    providerLabel: "Zerodha",
    quantity: record.quantity,
    filledQuantity: record.filled_quantity,
    expectedQuantity
  });

  if (quantity.kind === "unknown") return { kind: "unknown" };
  if (quantity.kind === "conflict") return quantity;

  if (rawStatus === "COMPLETE") {
    return quantity.evidence.filledQuantity === quantity.evidence.quantity
      ? { kind: "state", normalizedStatus: "filled" }
      : {
          kind: "conflict",
          reason:
            "Zerodha reported COMPLETE without the full original quantity filled."
        };
  }

  if (rawStatus === "REJECTED") {
    return quantity.evidence.filledQuantity === 0
      ? {
          kind: "state",
          normalizedStatus: "rejected",
          rejectionReason:
            nonEmptyExternalString(record.status_message) ??
            "Zerodha order status REJECTED."
        }
      : {
          kind: "conflict",
          reason:
            "Zerodha reported REJECTED after non-zero fill evidence that cannot be represented as a simple rejected order."
        };
  }

  if (rawStatus === "CANCELLED") {
    return quantity.evidence.filledQuantity === 0
      ? { kind: "state", normalizedStatus: "cancelled" }
      : {
          kind: "conflict",
          reason:
            "Zerodha reported CANCELLED after non-zero fill evidence that requires explicit review."
        };
  }

  if (zerodhaOpenLikeStatuses.has(rawStatus)) {
    return classifyOpenLikeState(quantity.evidence, "Zerodha");
  }

  return { kind: "unknown" };
}

function classifyDhanRecord(
  record: Record<string, unknown>,
  expectedQuantity: number
): ProviderRecordClassification {
  const rawStatus = nonEmptyExternalString(record.orderStatus)?.toUpperCase();
  if (rawStatus === undefined) return { kind: "unknown" };

  const quantity = inspectQuantityEvidence({
    providerLabel: "Dhan",
    quantity: record.quantity,
    filledQuantity: record.filledQty,
    expectedQuantity
  });

  if (quantity.kind === "unknown") return { kind: "unknown" };
  if (quantity.kind === "conflict") return quantity;

  switch (rawStatus) {
    case "TRANSIT":
    case "PENDING":
      return quantity.evidence.filledQuantity === 0
        ? { kind: "state", normalizedStatus: "broker_acknowledged" }
        : {
            kind: "conflict",
            reason:
              "Dhan returned a pending status with non-zero fill evidence instead of PART_TRADED."
          };

    case "PART_TRADED":
      return quantity.evidence.filledQuantity > 0 &&
        quantity.evidence.filledQuantity < quantity.evidence.quantity
        ? { kind: "state", normalizedStatus: "partially_filled" }
        : {
            kind: "conflict",
            reason:
              "Dhan PART_TRADED quantity evidence is not a strict partial fill."
          };

    case "TRADED":
      return quantity.evidence.filledQuantity === quantity.evidence.quantity
        ? { kind: "state", normalizedStatus: "filled" }
        : {
            kind: "conflict",
            reason:
              "Dhan TRADED quantity evidence does not show the full original quantity filled."
          };

    case "CANCELLED":
      return quantity.evidence.filledQuantity === 0
        ? { kind: "state", normalizedStatus: "cancelled" }
        : {
            kind: "conflict",
            reason:
              "Dhan CANCELLED includes non-zero fill evidence that requires explicit review."
          };

    case "REJECTED":
    case "EXPIRED":
      return quantity.evidence.filledQuantity === 0
        ? {
            kind: "state",
            normalizedStatus: "rejected",
            rejectionReason:
              nonEmptyExternalString(record.omsErrorDescription) ??
              `Dhan order status ${rawStatus}.`
          }
        : {
            kind: "conflict",
            reason:
              "Dhan rejection/expiry includes non-zero fill evidence that requires explicit review."
          };

    default:
      return { kind: "unknown" };
  }
}

function reduceHistory(input: {
  readonly providerLabel: string;
  readonly checkedAt: string;
  readonly providerOrderId: string;
  readonly providerRequestId?: string;
  readonly classifications: readonly ProviderRecordClassification[];
}): ExecutionSubmissionReconciliationOutcome {
  if (input.classifications.length === 0) {
    return stillUnknown(input.checkedAt);
  }

  const firstConflict = input.classifications.find(
    (classification) => classification.kind === "conflict"
  );
  if (firstConflict?.kind === "conflict") {
    return conflictOutcome({
      checkedAt: input.checkedAt,
      reason: firstConflict.reason,
      candidateProviderOrderIds: [input.providerOrderId]
    });
  }

  if (
    input.classifications.some(
      (classification) => classification.kind === "unknown"
    )
  ) {
    return stillUnknown(input.checkedAt);
  }

  const states = input.classifications.filter(
    (
      classification
    ): classification is Extract<
      ProviderRecordClassification,
      { readonly kind: "state" }
    > => classification.kind === "state"
  );

  const terminalStates = [
    ...new Set(
      states
        .map((state) => state.normalizedStatus)
        .filter((status) =>
          ["filled", "rejected", "cancelled"].includes(status)
        )
    )
  ];

  if (terminalStates.length > 1) {
    return conflictOutcome({
      checkedAt: input.checkedAt,
      reason: `${input.providerLabel} history contains contradictory terminal states.`,
      candidateProviderOrderIds: [input.providerOrderId]
    });
  }

  const terminal = terminalStates[0];
  const sawPartial = states.some(
    (state) => state.normalizedStatus === "partially_filled"
  );

  if (
    sawPartial &&
    (terminal === "rejected" || terminal === "cancelled")
  ) {
    return conflictOutcome({
      checkedAt: input.checkedAt,
      reason: `${input.providerLabel} history contains fill evidence followed by a terminal state that requires explicit quantity-aware review.`,
      candidateProviderOrderIds: [input.providerOrderId]
    });
  }

  if (terminal !== undefined) {
    const terminalEvidence = states.find(
      (state) => state.normalizedStatus === terminal
    );

    return matchedOutcome({
      checkedAt: input.checkedAt,
      providerOrderId: input.providerOrderId,
      ...(input.providerRequestId === undefined
        ? {}
        : { providerRequestId: input.providerRequestId }),
      normalizedStatus: terminal,
      ...(terminal === "rejected"
        ? {
            rejectionReason:
              terminalEvidence?.rejectionReason ??
              `${input.providerLabel} reported the order as rejected.`
          }
        : {})
    });
  }

  if (sawPartial) {
    return matchedOutcome({
      checkedAt: input.checkedAt,
      providerOrderId: input.providerOrderId,
      ...(input.providerRequestId === undefined
        ? {}
        : { providerRequestId: input.providerRequestId }),
      normalizedStatus: "partially_filled"
    });
  }

  if (
    states.every(
      (state) => state.normalizedStatus === "broker_acknowledged"
    )
  ) {
    return matchedOutcome({
      checkedAt: input.checkedAt,
      providerOrderId: input.providerOrderId,
      ...(input.providerRequestId === undefined
        ? {}
        : { providerRequestId: input.providerRequestId }),
      normalizedStatus: "broker_acknowledged"
    });
  }

  return stillUnknown(input.checkedAt);
}

function normalizeUpstox(input: {
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly body: unknown;
  readonly checkedAt: string;
  readonly providerRequestId?: string;
  readonly expectedQuantity: number;
  readonly correlationReference: string;
}): ExecutionSubmissionReconciliationOutcome {
  if (!isRecord(input.body) || input.body.status !== "success") {
    return stillUnknown(input.checkedAt);
  }

  if (input.reconciliation.providerOrderId !== undefined) {
    const data = input.body.data;
    if (!isRecord(data)) return stillUnknown(input.checkedAt);

    const returnedOrderId = nonEmptyExternalString(data.order_id);
    if (returnedOrderId === undefined) return stillUnknown(input.checkedAt);

    if (returnedOrderId !== input.reconciliation.providerOrderId) {
      return conflictOutcome({
        checkedAt: input.checkedAt,
        reason:
          "Upstox direct reconciliation returned a different provider order ID.",
        candidateProviderOrderIds: [returnedOrderId]
      });
    }

    if (
      nonEmptyExternalString(data.tag) !== input.correlationReference
    ) {
      return conflictOutcome({
        checkedAt: input.checkedAt,
        reason:
          "Upstox direct reconciliation tag does not match the original Nivedge correlation reference.",
        candidateProviderOrderIds: [returnedOrderId]
      });
    }

    return reduceHistory({
      providerLabel: "Upstox",
      checkedAt: input.checkedAt,
      providerOrderId: returnedOrderId,
      ...(input.providerRequestId === undefined
        ? {}
        : { providerRequestId: input.providerRequestId }),
      classifications: [
        classifyUpstoxRecord(data, input.expectedQuantity)
      ]
    });
  }

  const data = input.body.data;
  if (!Array.isArray(data)) return stillUnknown(input.checkedAt);

  const exactMatches = data.filter(
    (item): item is Record<string, unknown> =>
      isRecord(item) &&
      nonEmptyExternalString(item.tag) === input.correlationReference
  );

  if (exactMatches.length === 0) return stillUnknown(input.checkedAt);

  const orderIds = exactMatches.map((record) =>
    nonEmptyExternalString(record.order_id)
  );
  if (orderIds.some((value) => value === undefined)) {
    return stillUnknown(input.checkedAt);
  }

  const uniqueOrderIds = [
    ...new Set(orderIds as string[])
  ];

  if (uniqueOrderIds.length !== 1) {
    return conflictOutcome({
      checkedAt: input.checkedAt,
      reason:
        "Upstox correlation lookup matched more than one provider order ID.",
      candidateProviderOrderIds: uniqueOrderIds
    });
  }

  return reduceHistory({
    providerLabel: "Upstox",
    checkedAt: input.checkedAt,
    providerOrderId: uniqueOrderIds[0],
    ...(input.providerRequestId === undefined
      ? {}
      : { providerRequestId: input.providerRequestId }),
    classifications: exactMatches.map((record) =>
      classifyUpstoxRecord(record, input.expectedQuantity)
    )
  });
}

function normalizeZerodha(input: {
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly body: unknown;
  readonly checkedAt: string;
  readonly providerRequestId?: string;
  readonly expectedQuantity: number;
  readonly correlationReference: string;
}): ExecutionSubmissionReconciliationOutcome {
  if (!isRecord(input.body) || input.body.status !== "success") {
    return stillUnknown(input.checkedAt);
  }

  const data = input.body.data;
  if (!Array.isArray(data)) return stillUnknown(input.checkedAt);

  if (input.reconciliation.providerOrderId !== undefined) {
    if (!data.every((item) => isRecord(item))) {
      return stillUnknown(input.checkedAt);
    }

    const records = data as Record<string, unknown>[];
    const orderIds = records.map((record) =>
      nonEmptyExternalString(record.order_id)
    );
    if (orderIds.some((value) => value === undefined)) {
      return stillUnknown(input.checkedAt);
    }

    const uniqueOrderIds = [...new Set(orderIds as string[])];
    if (
      uniqueOrderIds.length !== 1 ||
      uniqueOrderIds[0] !== input.reconciliation.providerOrderId
    ) {
      return conflictOutcome({
        checkedAt: input.checkedAt,
        reason:
          "Zerodha direct reconciliation returned an unexpected provider order identity.",
        candidateProviderOrderIds: uniqueOrderIds
      });
    }

    if (
      records.some(
        (record) =>
          nonEmptyExternalString(record.tag) !==
          input.correlationReference
      )
    ) {
      return conflictOutcome({
        checkedAt: input.checkedAt,
        reason:
          "Zerodha direct reconciliation tag does not match the original Nivedge correlation reference.",
        candidateProviderOrderIds: uniqueOrderIds
      });
    }

    return reduceHistory({
      providerLabel: "Zerodha",
      checkedAt: input.checkedAt,
      providerOrderId: uniqueOrderIds[0],
      ...(input.providerRequestId === undefined
        ? {}
        : { providerRequestId: input.providerRequestId }),
      classifications: records.map((record) =>
        classifyZerodhaRecord(record, input.expectedQuantity)
      )
    });
  }

  const exactMatches = data.filter(
    (item): item is Record<string, unknown> =>
      isRecord(item) &&
      nonEmptyExternalString(item.tag) === input.correlationReference
  );

  if (exactMatches.length === 0) return stillUnknown(input.checkedAt);

  const orderIds = exactMatches.map((record) =>
    nonEmptyExternalString(record.order_id)
  );
  if (orderIds.some((value) => value === undefined)) {
    return stillUnknown(input.checkedAt);
  }

  const uniqueOrderIds = [...new Set(orderIds as string[])];
  if (uniqueOrderIds.length !== 1) {
    return conflictOutcome({
      checkedAt: input.checkedAt,
      reason:
        "Zerodha exact-tag orderbook scan matched more than one provider order ID.",
      candidateProviderOrderIds: uniqueOrderIds
    });
  }

  return reduceHistory({
    providerLabel: "Zerodha",
    checkedAt: input.checkedAt,
    providerOrderId: uniqueOrderIds[0],
    ...(input.providerRequestId === undefined
      ? {}
      : { providerRequestId: input.providerRequestId }),
    classifications: exactMatches.map((record) =>
      classifyZerodhaRecord(record, input.expectedQuantity)
    )
  });
}

function normalizeDhan(input: {
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly body: unknown;
  readonly checkedAt: string;
  readonly providerRequestId?: string;
  readonly expectedQuantity: number;
  readonly correlationReference: string;
}): ExecutionSubmissionReconciliationOutcome {
  if (!isRecord(input.body)) return stillUnknown(input.checkedAt);

  const providerOrderId = nonEmptyExternalString(input.body.orderId);
  if (providerOrderId === undefined) return stillUnknown(input.checkedAt);

  if (
    input.reconciliation.providerOrderId !== undefined &&
    providerOrderId !== input.reconciliation.providerOrderId
  ) {
    return conflictOutcome({
      checkedAt: input.checkedAt,
      reason:
        "Dhan direct reconciliation returned a different provider order ID.",
      candidateProviderOrderIds: [providerOrderId]
    });
  }

  if (
    nonEmptyExternalString(input.body.correlationId) !==
    input.correlationReference
  ) {
    return conflictOutcome({
      checkedAt: input.checkedAt,
      reason:
        "Dhan reconciliation correlationId does not match the original Nivedge correlation reference.",
      candidateProviderOrderIds: [providerOrderId]
    });
  }

  return reduceHistory({
    providerLabel: "Dhan",
    checkedAt: input.checkedAt,
    providerOrderId,
    ...(input.providerRequestId === undefined
      ? {}
      : { providerRequestId: input.providerRequestId }),
    classifications: [
      classifyDhanRecord(input.body, input.expectedQuantity)
    ]
  });
}

/**
 * Converts one raw provider reconciliation observation into the narrow
 * domain-owned reconciliation outcome contract.
 *
 * The boundary is intentionally fail-closed:
 * - transport failures, non-2xx responses, malformed payloads and unknown
 *   provider statuses remain still_unknown;
 * - correlation/order identity drift and contradictory quantity/state evidence
 *   become explicit conflicts;
 * - multiple provider orders matching one Nivedge correlation are conflicts;
 * - provider acknowledgement is never upgraded to a fill without provider fill
 *   evidence that is internally consistent with the original order quantity.
 *
 * This function is pure. It performs no HTTP, reads no credentials and does not
 * authorize automatic resubmission.
 */
export function normalizeProviderReconciliationObservation(input: {
  readonly reconciliation: ExecutionSubmissionReconciliationContext;
  readonly observation: ProviderReconciliationObservation;
}): ExecutionSubmissionReconciliationOutcome {
  const providerCode = requireBrokerProviderCode(
    requireNonEmptyText(
      input.reconciliation.providerCode,
      "reconciliation.providerCode"
    )
  );

  if (input.observation.providerCode !== providerCode) {
    throw new TypeError(
      "Reconciliation observation provider does not match reconciliation.providerCode."
    );
  }

  const checkedAt = requireIso8601Timestamp(
    input.observation.checkedAt,
    "checkedAt"
  );
  const providerRequestId = optionalProviderRequestId(
    input.observation.providerRequestId
  );
  const correlationReference = requireProviderCorrelationReference(
    input.reconciliation.providerCorrelationReference
  );
  const expectedQuantity = requireExpectedQuantity(
    input.reconciliation.order.quantity
  );

  if (input.observation.transportState === "transport_unknown") {
    if (input.observation.httpStatus !== undefined) {
      throw new TypeError(
        "transport_unknown observation must not include httpStatus."
      );
    }

    return stillUnknown(checkedAt);
  }

  if (input.observation.transportState !== "response_received") {
    throw new TypeError("transportState is not supported.");
  }

  const httpStatus = requireHttpStatus(input.observation.httpStatus);
  if (!isSuccessfulHttpStatus(httpStatus)) {
    return stillUnknown(checkedAt);
  }

  const normalizedInput = {
    reconciliation: input.reconciliation,
    body: input.observation.body,
    checkedAt,
    expectedQuantity,
    correlationReference,
    ...(providerRequestId === undefined ? {} : { providerRequestId })
  };

  switch (providerCode) {
    case "upstox":
      return normalizeUpstox(normalizedInput);

    case "zerodha_kite":
      return normalizeZerodha(normalizedInput);

    case "dhanhq_partner":
      return normalizeDhan(normalizedInput);
  }
}
