import type { CanonicalInstrumentMarket } from "./broker";
import {
  createCanonicalOrderDraft,
  type CanonicalOrderType,
  type ExecutionIntent,
  type OrderValidity,
  type ProductType
} from "./execution";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export type ProviderOrderCodeMap<T extends string> = Readonly<
  Partial<Record<T, string>>
>;

export type ProviderProductMarketCodeMap = Readonly<
  Partial<
    Record<
      ProductType,
      Readonly<Partial<Record<CanonicalInstrumentMarket, string>>>
    >
  >
>;

export interface ProviderOrderCompatibilityPolicy {
  readonly providerCode: string;
  readonly policyReference: string;
  readonly providerInstrumentReferenceRequired: boolean;
  readonly providerMarketCodeRequired: boolean;
  readonly marketCodes: ProviderOrderCodeMap<CanonicalInstrumentMarket>;
  readonly orderTypeCodes: ProviderOrderCodeMap<CanonicalOrderType>;
  readonly validityCodes: ProviderOrderCodeMap<OrderValidity>;
  readonly productCodesByMarket: ProviderProductMarketCodeMap;
  /**
   * Nivedge intentionally enables only order types whose provider-specific
   * execution semantics are already represented in the reviewed order.
   * Provider support alone is not sufficient for live enablement.
   */
  readonly liveEnabledOrderTypes: readonly CanonicalOrderType[];
}

/**
 * Provider/exchange instrument metadata supplied by an authoritative resolver.
 * The compatibility layer never invents lot size, price tick, product
 * eligibility or provider instrument identity from the canonical symbol.
 */
export interface ProviderInstrumentOrderEvidence {
  readonly providerCode: string;
  readonly canonicalInstrumentId: string;
  readonly providerInstrumentReference: string;
  readonly providerMarketCode?: string;
  readonly observedAt: string;
  readonly validUntil: string;
  readonly sourceReference: string;
  readonly quantityStep: number;
  readonly tickSize?: number;
  readonly allowedProviderOrderTypeCodes: readonly string[];
  readonly allowedProviderProductCodes: readonly string[];
}

export interface ProviderOrderCompatibilityInput {
  readonly intent: ExecutionIntent;
  readonly providerCode: string;
  readonly policy: ProviderOrderCompatibilityPolicy;
  readonly instrumentEvidence?: ProviderInstrumentOrderEvidence;
  readonly evaluatedAt: string;
}

export const providerOrderCompatibilityBlockCodes = [
  "provider_instrument_reference_missing",
  "provider_instrument_evidence_missing",
  "provider_instrument_evidence_expired",
  "provider_market_mapping_missing",
  "provider_order_type_mapping_missing",
  "provider_order_type_not_live_enabled",
  "provider_order_type_not_allowed_for_instrument",
  "provider_product_mapping_missing",
  "provider_product_not_allowed_for_instrument",
  "provider_validity_mapping_missing",
  "provider_quantity_step_mismatch",
  "provider_tick_size_missing",
  "provider_limit_price_tick_mismatch",
  "provider_trigger_price_tick_mismatch"
] as const;

export type ProviderOrderCompatibilityBlockCode =
  (typeof providerOrderCompatibilityBlockCodes)[number];

export interface ProviderOrderCompatibilityBlocker {
  readonly code: ProviderOrderCompatibilityBlockCode;
  readonly message: string;
}

export type ProviderOrderCompatibilityEvaluation =
  | {
      readonly allowed: true;
      readonly executionIntentId: string;
      readonly userId: string;
      readonly brokerConnectionId: string;
      readonly opportunityVersionId: string;
      readonly orderDraftVersion: number;
      readonly providerCode: string;
      readonly evaluatedAt: string;
      readonly policyReference: string;
      readonly compatibilityReference: string;
      readonly providerInstrumentReference: string;
      readonly providerMarketCode?: string;
      readonly providerOrderTypeCode: string;
      readonly providerProductCode: string;
      readonly providerValidityCode: string;
      readonly instrumentEvidenceReference: string;
      readonly instrumentEvidenceObservedAt: string;
      readonly instrumentEvidenceValidUntil: string;
      readonly quantityStep: number;
      readonly tickSize?: number;
    }
  | {
      readonly allowed: false;
      readonly evaluatedAt: string;
      readonly providerCode: string;
      readonly blockers: readonly ProviderOrderCompatibilityBlocker[];
    };

export type ProviderOrderCompatibilityPermit = Extract<
  ProviderOrderCompatibilityEvaluation,
  { readonly allowed: true }
>;

export class ProviderOrderIncompatibleError extends Error {
  readonly blockers: readonly ProviderOrderCompatibilityBlocker[];

  constructor(blockers: readonly ProviderOrderCompatibilityBlocker[]) {
    super(
      `Provider order compatibility blocked live submission: ${blockers
        .map((blocker) => blocker.code)
        .join(", ")}.`
    );
    this.name = "ProviderOrderIncompatibleError";
    this.blockers = blockers;
  }
}

function appendBlocker(
  blockers: ProviderOrderCompatibilityBlocker[],
  code: ProviderOrderCompatibilityBlockCode,
  message: string
): void {
  blockers.push({ code, message });
}

function requirePositiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

function requireFinitePositive(value: number, name: string): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${name} must be a finite number greater than zero.`);
  }
  return value;
}

function normalizeMappedCode(
  value: string | undefined,
  name: string
): string | undefined {
  return value === undefined ? undefined : requireNonEmptyText(value, name);
}

function normalizeCodeSet(
  values: readonly string[],
  name: string
): readonly string[] {
  if (!Array.isArray(values)) {
    throw new TypeError(`${name} must be an array.`);
  }
  return [
    ...new Set(
      values.map((value, index) =>
        requireNonEmptyText(value, `${name}[${index}]`)
      )
    )
  ];
}

function requireEvaluatedInsideIntent(
  intent: ExecutionIntent,
  evaluatedAt: string
): string {
  const normalized = requireIso8601Timestamp(evaluatedAt, "evaluatedAt");
  const evaluatedAtMs = iso8601TimestampMs(normalized, "evaluatedAt");
  const createdAtMs = iso8601TimestampMs(intent.createdAt, "intent.createdAt");
  const expiresAtMs = iso8601TimestampMs(intent.expiresAt, "intent.expiresAt");

  if (expiresAtMs <= createdAtMs) {
    throw new TypeError("intent.expiresAt must be later than intent.createdAt.");
  }

  if (evaluatedAtMs < createdAtMs) {
    throw new TypeError("evaluatedAt cannot be earlier than intent.createdAt.");
  }

  if (evaluatedAtMs >= expiresAtMs) {
    throw new TypeError("evaluatedAt must be earlier than intent.expiresAt.");
  }

  return normalized;
}

function isPriceAlignedToTick(price: number, tickSize: number): boolean {
  const ratio = price / tickSize;
  const nearest = Math.round(ratio);
  return Math.abs(ratio - nearest) <= 1e-9 * Math.max(1, Math.abs(ratio));
}

function deriveCompatibilityReference(input: {
  readonly executionIntentId: string;
  readonly orderDraftVersion: number;
  readonly providerCode: string;
  readonly policyReference: string;
  readonly providerInstrumentReference: string;
  readonly providerMarketCode?: string;
  readonly providerOrderTypeCode: string;
  readonly providerProductCode: string;
  readonly providerValidityCode: string;
  readonly instrumentEvidenceReference: string;
  readonly instrumentEvidenceObservedAt: string;
  readonly instrumentEvidenceValidUntil: string;
  readonly quantityStep: number;
  readonly tickSize?: number;
}): string {
  return [
    "nivedge-provider-order-v2",
    input.executionIntentId,
    String(input.orderDraftVersion),
    input.providerCode,
    input.policyReference,
    input.providerInstrumentReference,
    input.providerMarketCode ?? "-",
    input.providerOrderTypeCode,
    input.providerProductCode,
    input.providerValidityCode,
    input.instrumentEvidenceReference,
    input.instrumentEvidenceObservedAt,
    input.instrumentEvidenceValidUntil,
    String(input.quantityStep),
    input.tickSize === undefined ? "-" : String(input.tickSize)
  ]
    .map((value) => encodeURIComponent(value))
    .join(":");
}

export function createProviderOrderCompatibilityReference(input: {
  readonly executionIntentId: string;
  readonly orderDraftVersion: number;
  readonly providerCode: string;
  readonly policyReference: string;
  readonly providerInstrumentReference: string;
  readonly providerMarketCode?: string;
  readonly providerOrderTypeCode: string;
  readonly providerProductCode: string;
  readonly providerValidityCode: string;
  readonly instrumentEvidenceReference: string;
  readonly instrumentEvidenceObservedAt: string;
  readonly instrumentEvidenceValidUntil: string;
  readonly quantityStep: number;
  readonly tickSize?: number;
}): string {
  return deriveCompatibilityReference({
    executionIntentId: requireNonEmptyText(
      input.executionIntentId,
      "executionIntentId"
    ),
    orderDraftVersion: requirePositiveSafeInteger(
      input.orderDraftVersion,
      "orderDraftVersion"
    ),
    providerCode: requireNonEmptyText(input.providerCode, "providerCode"),
    policyReference: requireNonEmptyText(
      input.policyReference,
      "policyReference"
    ),
    providerInstrumentReference: requireNonEmptyText(
      input.providerInstrumentReference,
      "providerInstrumentReference"
    ),
    ...(input.providerMarketCode === undefined
      ? {}
      : {
          providerMarketCode: requireNonEmptyText(
            input.providerMarketCode,
            "providerMarketCode"
          )
        }),
    providerOrderTypeCode: requireNonEmptyText(
      input.providerOrderTypeCode,
      "providerOrderTypeCode"
    ),
    providerProductCode: requireNonEmptyText(
      input.providerProductCode,
      "providerProductCode"
    ),
    providerValidityCode: requireNonEmptyText(
      input.providerValidityCode,
      "providerValidityCode"
    ),
    instrumentEvidenceReference: requireNonEmptyText(
      input.instrumentEvidenceReference,
      "instrumentEvidenceReference"
    ),
    instrumentEvidenceObservedAt: requireIso8601Timestamp(
      input.instrumentEvidenceObservedAt,
      "instrumentEvidenceObservedAt"
    ),
    instrumentEvidenceValidUntil: requireIso8601Timestamp(
      input.instrumentEvidenceValidUntil,
      "instrumentEvidenceValidUntil"
    ),
    quantityStep: requirePositiveSafeInteger(
      input.quantityStep,
      "quantityStep"
    ),
    ...(input.tickSize === undefined
      ? {}
      : { tickSize: requireFinitePositive(input.tickSize, "tickSize") })
  });
}

/**
 * Determines whether the exact reviewed canonical order has a complete,
 * unambiguous provider encoding backed by current provider-instrument metadata.
 * This is pure policy evaluation only: it performs no broker/network lookup.
 */
export function evaluateProviderOrderCompatibility(
  input: ProviderOrderCompatibilityInput
): ProviderOrderCompatibilityEvaluation {
  const evaluatedAt = requireEvaluatedInsideIntent(
    input.intent,
    input.evaluatedAt
  );
  const evaluatedAtMs = iso8601TimestampMs(evaluatedAt, "evaluatedAt");
  const providerCode = requireNonEmptyText(
    input.providerCode,
    "providerCode"
  );
  const policyProviderCode = requireNonEmptyText(
    input.policy.providerCode,
    "policy.providerCode"
  );

  if (providerCode !== policyProviderCode) {
    throw new TypeError(
      "Provider order compatibility policy does not match providerCode."
    );
  }

  const policyReference = requireNonEmptyText(
    input.policy.policyReference,
    "policy.policyReference"
  );
  const order = createCanonicalOrderDraft(input.intent.orderDraft);
  const blockers: ProviderOrderCompatibilityBlocker[] = [];

  let providerInstrumentReference: string | undefined;
  if (order.instrument.brokerInstrumentId === undefined) {
    if (input.policy.providerInstrumentReferenceRequired) {
      appendBlocker(
        blockers,
        "provider_instrument_reference_missing",
        "Provider-specific orderable instrument reference is required."
      );
    }
  } else {
    providerInstrumentReference = requireNonEmptyText(
      order.instrument.brokerInstrumentId,
      "order.instrument.brokerInstrumentId"
    );
  }

  const providerOrderTypeCode = normalizeMappedCode(
    input.policy.orderTypeCodes[order.orderType],
    `policy.orderTypeCodes.${order.orderType}`
  );
  if (providerOrderTypeCode === undefined) {
    appendBlocker(
      blockers,
      "provider_order_type_mapping_missing",
      "Canonical order type has no reviewed provider mapping."
    );
  }

  if (
    !(input.policy.liveEnabledOrderTypes as readonly string[]).includes(
      order.orderType
    )
  ) {
    appendBlocker(
      blockers,
      "provider_order_type_not_live_enabled",
      "Provider order type is documented but not yet enabled for Nivedge live execution."
    );
  }

  const providerValidityCode = normalizeMappedCode(
    input.policy.validityCodes[order.validity],
    `policy.validityCodes.${order.validity}`
  );
  if (providerValidityCode === undefined) {
    appendBlocker(
      blockers,
      "provider_validity_mapping_missing",
      "Canonical order validity has no reviewed provider mapping."
    );
  }

  const providerProductCode = normalizeMappedCode(
    input.policy.productCodesByMarket[order.productType]?.[
      order.instrument.market
    ],
    `policy.productCodesByMarket.${order.productType}.${order.instrument.market}`
  );
  if (providerProductCode === undefined) {
    appendBlocker(
      blockers,
      "provider_product_mapping_missing",
      "Canonical product/market combination has no unambiguous reviewed provider mapping."
    );
  }

  let providerMarketCode: string | undefined;
  if (input.policy.providerMarketCodeRequired) {
    providerMarketCode = normalizeMappedCode(
      input.policy.marketCodes[order.instrument.market],
      `policy.marketCodes.${order.instrument.market}`
    );
    if (providerMarketCode === undefined) {
      appendBlocker(
        blockers,
        "provider_market_mapping_missing",
        "Canonical market has no unambiguous reviewed provider market mapping."
      );
    }
  }

  let instrumentEvidenceReference: string | undefined;
  let instrumentEvidenceObservedAt: string | undefined;
  let instrumentEvidenceValidUntil: string | undefined;
  let quantityStep: number | undefined;
  let tickSize: number | undefined;

  if (input.instrumentEvidence === undefined) {
    appendBlocker(
      blockers,
      "provider_instrument_evidence_missing",
      "Current provider instrument/contract execution metadata is required."
    );
  } else {
    const evidence = input.instrumentEvidence;
    const evidenceProviderCode = requireNonEmptyText(
      evidence.providerCode,
      "instrumentEvidence.providerCode"
    );
    if (evidenceProviderCode !== providerCode) {
      throw new TypeError(
        "Provider instrument evidence does not match providerCode."
      );
    }

    const canonicalInstrumentId = requireNonEmptyText(
      evidence.canonicalInstrumentId,
      "instrumentEvidence.canonicalInstrumentId"
    );
    if (canonicalInstrumentId !== order.instrument.instrumentId) {
      throw new TypeError(
        "Provider instrument evidence does not match the canonical instrumentId."
      );
    }

    const evidenceProviderInstrumentReference = requireNonEmptyText(
      evidence.providerInstrumentReference,
      "instrumentEvidence.providerInstrumentReference"
    );
    if (
      providerInstrumentReference !== undefined &&
      evidenceProviderInstrumentReference !== providerInstrumentReference
    ) {
      throw new TypeError(
        "Provider instrument evidence does not match order.instrument.brokerInstrumentId."
      );
    }

    if (providerInstrumentReference === undefined) {
      providerInstrumentReference = evidenceProviderInstrumentReference;
    }

    const evidenceProviderMarketCode =
      evidence.providerMarketCode === undefined
        ? undefined
        : requireNonEmptyText(
            evidence.providerMarketCode,
            "instrumentEvidence.providerMarketCode"
          );

    if (
      providerMarketCode !== undefined &&
      evidenceProviderMarketCode !== providerMarketCode
    ) {
      throw new TypeError(
        "Provider instrument evidence market code does not match reviewed provider mapping."
      );
    }

    instrumentEvidenceObservedAt = requireIso8601Timestamp(
      evidence.observedAt,
      "instrumentEvidence.observedAt"
    );
    instrumentEvidenceValidUntil = requireIso8601Timestamp(
      evidence.validUntil,
      "instrumentEvidence.validUntil"
    );
    const observedAtMs = iso8601TimestampMs(
      instrumentEvidenceObservedAt,
      "instrumentEvidence.observedAt"
    );
    const validUntilMs = iso8601TimestampMs(
      instrumentEvidenceValidUntil,
      "instrumentEvidence.validUntil"
    );

    if (validUntilMs <= observedAtMs) {
      throw new TypeError(
        "instrumentEvidence.validUntil must be later than instrumentEvidence.observedAt."
      );
    }
    if (observedAtMs > evaluatedAtMs) {
      throw new TypeError(
        "instrumentEvidence.observedAt cannot be later than evaluatedAt."
      );
    }
    if (evaluatedAtMs >= validUntilMs) {
      appendBlocker(
        blockers,
        "provider_instrument_evidence_expired",
        "Provider instrument/contract execution metadata has expired."
      );
    }

    instrumentEvidenceReference = requireNonEmptyText(
      evidence.sourceReference,
      "instrumentEvidence.sourceReference"
    );
    quantityStep = requirePositiveSafeInteger(
      evidence.quantityStep,
      "instrumentEvidence.quantityStep"
    );

    if (order.quantity % quantityStep !== 0) {
      appendBlocker(
        blockers,
        "provider_quantity_step_mismatch",
        "Order quantity is not aligned to the provider instrument quantity step/lot evidence."
      );
    }

    const allowedProviderOrderTypeCodes = normalizeCodeSet(
      evidence.allowedProviderOrderTypeCodes,
      "instrumentEvidence.allowedProviderOrderTypeCodes"
    );
    const allowedProviderProductCodes = normalizeCodeSet(
      evidence.allowedProviderProductCodes,
      "instrumentEvidence.allowedProviderProductCodes"
    );

    if (
      providerOrderTypeCode !== undefined &&
      !allowedProviderOrderTypeCodes.includes(providerOrderTypeCode)
    ) {
      appendBlocker(
        blockers,
        "provider_order_type_not_allowed_for_instrument",
        "Provider instrument evidence does not allow this order type."
      );
    }

    if (
      providerProductCode !== undefined &&
      !allowedProviderProductCodes.includes(providerProductCode)
    ) {
      appendBlocker(
        blockers,
        "provider_product_not_allowed_for_instrument",
        "Provider instrument evidence does not allow this product."
      );
    }

    const hasExplicitPrice =
      order.limitPrice !== undefined || order.triggerPrice !== undefined;

    if (evidence.tickSize === undefined) {
      if (hasExplicitPrice) {
        appendBlocker(
          blockers,
          "provider_tick_size_missing",
          "Price-bearing orders require provider tick-size evidence."
        );
      }
    } else {
      tickSize = requireFinitePositive(
        evidence.tickSize,
        "instrumentEvidence.tickSize"
      );

      if (
        order.limitPrice !== undefined &&
        !isPriceAlignedToTick(order.limitPrice, tickSize)
      ) {
        appendBlocker(
          blockers,
          "provider_limit_price_tick_mismatch",
          "Limit price is not aligned to the provider instrument tick size."
        );
      }

      if (
        order.triggerPrice !== undefined &&
        !isPriceAlignedToTick(order.triggerPrice, tickSize)
      ) {
        appendBlocker(
          blockers,
          "provider_trigger_price_tick_mismatch",
          "Trigger price is not aligned to the provider instrument tick size."
        );
      }
    }
  }

  if (blockers.length > 0) {
    return {
      allowed: false,
      evaluatedAt,
      providerCode,
      blockers
    };
  }

  if (
    providerInstrumentReference === undefined ||
    providerOrderTypeCode === undefined ||
    providerProductCode === undefined ||
    providerValidityCode === undefined ||
    instrumentEvidenceReference === undefined ||
    instrumentEvidenceObservedAt === undefined ||
    instrumentEvidenceValidUntil === undefined ||
    quantityStep === undefined
  ) {
    throw new TypeError(
      "Allowed provider order compatibility evaluation is missing required encoding/evidence."
    );
  }

  const executionIntentId = requireNonEmptyText(
    input.intent.id,
    "intent.id"
  );
  const orderDraftVersion = requirePositiveSafeInteger(
    input.intent.orderDraftVersion,
    "intent.orderDraftVersion"
  );

  const compatibilityReference = deriveCompatibilityReference({
    executionIntentId,
    orderDraftVersion,
    providerCode,
    policyReference,
    providerInstrumentReference,
    ...(providerMarketCode === undefined ? {} : { providerMarketCode }),
    providerOrderTypeCode,
    providerProductCode,
    providerValidityCode,
    instrumentEvidenceReference,
    instrumentEvidenceObservedAt,
    instrumentEvidenceValidUntil,
    quantityStep,
    ...(tickSize === undefined ? {} : { tickSize })
  });

  return {
    allowed: true,
    executionIntentId,
    userId: requireNonEmptyText(input.intent.userId, "intent.userId"),
    brokerConnectionId: requireNonEmptyText(
      input.intent.brokerConnectionId,
      "intent.brokerConnectionId"
    ),
    opportunityVersionId: requireNonEmptyText(
      input.intent.opportunityVersionId,
      "intent.opportunityVersionId"
    ),
    orderDraftVersion,
    providerCode,
    evaluatedAt,
    policyReference,
    compatibilityReference,
    providerInstrumentReference,
    ...(providerMarketCode === undefined ? {} : { providerMarketCode }),
    providerOrderTypeCode,
    providerProductCode,
    providerValidityCode,
    instrumentEvidenceReference,
    instrumentEvidenceObservedAt,
    instrumentEvidenceValidUntil,
    quantityStep,
    ...(tickSize === undefined ? {} : { tickSize })
  };
}

export function requireProviderOrderCompatibilityForLiveSubmission(
  input: ProviderOrderCompatibilityInput
): ProviderOrderCompatibilityPermit {
  if (input.intent.status !== "submitting") {
    throw new TypeError(
      `Provider order compatibility requires intent status=submitting, received ${input.intent.status}.`
    );
  }

  const evaluation = evaluateProviderOrderCompatibility(input);
  if (!evaluation.allowed) {
    throw new ProviderOrderIncompatibleError(evaluation.blockers);
  }
  return evaluation;
}
