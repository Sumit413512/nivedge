import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
} from "../../domain/validation";
import { requireOpaqueReference } from "./background-alert-invariants";

export interface BackgroundAlertTransportIntent {
  readonly deliveryIntentReference: string;
  readonly episodeReference: string;
  readonly accountScopeReference: string;
  readonly alertId: string;
  readonly observedAt: string;
  readonly evaluatedAt: string;
  readonly sourceReference: string;
}

export function validateBackgroundAlertTransportIntent(
  intent: BackgroundAlertTransportIntent,
): BackgroundAlertTransportIntent {
  const deliveryIntentReference = requireOpaqueReference(
    intent.deliveryIntentReference,
    "intent.deliveryIntentReference",
  );
  const episodeReference = requireOpaqueReference(
    intent.episodeReference,
    "intent.episodeReference",
  );
  const accountScopeReference = requireOpaqueReference(
    intent.accountScopeReference,
    "intent.accountScopeReference",
  );
  const alertId = requireOpaqueReference(intent.alertId, "intent.alertId");
  const sourceReference = requireOpaqueReference(
    intent.sourceReference,
    "intent.sourceReference",
  );
  const observedAt = requireIso8601Timestamp(
    intent.observedAt,
    "intent.observedAt",
  );
  const evaluatedAt = requireIso8601Timestamp(
    intent.evaluatedAt,
    "intent.evaluatedAt",
  );

  if (
    iso8601TimestampMs(evaluatedAt, "intent.evaluatedAt") <
    iso8601TimestampMs(observedAt, "intent.observedAt")
  ) {
    throw new TypeError(
      "intent.evaluatedAt cannot precede intent.observedAt.",
    );
  }

  return Object.freeze({
    deliveryIntentReference,
    episodeReference,
    accountScopeReference,
    alertId,
    observedAt,
    evaluatedAt,
    sourceReference,
  });
}
