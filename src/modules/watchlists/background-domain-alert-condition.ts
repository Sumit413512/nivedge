import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText,
} from "../../domain/validation";
import {
  createBackgroundAlertEvaluationAuditEnvelope,
  validateBackgroundAlertEvaluationState,
  type BackgroundAlertEvaluationAuditEnvelope,
  type BackgroundAlertEvaluationState,
  type BackgroundAlertTriggerEpisode,
} from "./background-alert-evaluation";
import {
  validateBackgroundAlertTransportIntent,
  type BackgroundAlertTransportIntent,
} from "./background-alert-transport-intent";

export type BackgroundDomainAlertCondition =
  | {
      readonly status: "triggered";
      readonly triggeredAt: string;
      readonly triggerEvidenceReference: string;
      readonly triggerReason: string;
      readonly deliveryReason: string;
    }
  | {
      readonly status: "waiting";
      readonly reason: string;
    }
  | {
      readonly status: "unavailable";
      readonly reason: string;
    }
  | {
      readonly status: "inactive";
      readonly reason: string;
    };

export interface BackgroundDomainAlertReferenceFactory {
  readonly createEpisodeReference: (input: {
    readonly accountScopeReference: string;
    readonly alertDefinitionReference: string;
    readonly firstTriggeredAt: string;
  }) => string;
  readonly createDeliveryIntentReference: (
    episodeReference: string,
  ) => string;
}

export interface BackgroundDomainAlertTransitionResult {
  readonly state: BackgroundAlertEvaluationState;
  readonly deliveryIntent?: BackgroundAlertTransportIntent;
  readonly audit: readonly BackgroundAlertEvaluationAuditEnvelope[];
}

const maxReferenceLength = 256;

function requireOpaqueReference(value: string, name: string): string {
  const normalized = requireNonEmptyText(value, name);
  if (
    normalized.length > maxReferenceLength ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) {
    throw new TypeError(`${name} is invalid.`);
  }
  return normalized;
}

function normalizedReason(value: string, name: string): string {
  return requireOpaqueReference(value, name);
}

function replaceEpisode(
  state: BackgroundAlertEvaluationState,
  alertId: string,
  episode: BackgroundAlertTriggerEpisode | undefined,
): BackgroundAlertEvaluationState {
  const episodes = state.episodes.filter((item) => item.alertId !== alertId);
  if (episode !== undefined) episodes.push(episode);
  return validateBackgroundAlertEvaluationState({
    version: 1,
    accountScopeReference: state.accountScopeReference,
    episodes: episodes.sort((left, right) =>
      left.alertId.localeCompare(right.alertId),
    ),
  });
}

function createTransportIntent(input: {
  readonly accountScopeReference: string;
  readonly alertId: string;
  readonly episode: BackgroundAlertTriggerEpisode;
  readonly evaluatedAt: string;
  readonly references: BackgroundDomainAlertReferenceFactory;
}): BackgroundAlertTransportIntent {
  if (input.episode.triggerEvidenceReference === undefined) {
    throw new TypeError(
      "Triggered domain alert episode requires retained trigger evidence.",
    );
  }
  return validateBackgroundAlertTransportIntent({
    deliveryIntentReference:
      input.episode.deliveryIntentReference ??
      input.references.createDeliveryIntentReference(
        input.episode.episodeReference,
      ),
    episodeReference: input.episode.episodeReference,
    accountScopeReference: input.accountScopeReference,
    alertId: input.alertId,
    observedAt: input.episode.firstTriggeredAt,
    evaluatedAt: input.evaluatedAt,
    sourceReference: input.episode.triggerEvidenceReference,
  });
}

export function evaluateBackgroundDomainAlertCondition(input: {
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly evaluatedAt: string;
  readonly notificationIntent: boolean;
  readonly policyReference: string;
  readonly alertId: string;
  readonly alertDefinitionReference: string;
  readonly state: BackgroundAlertEvaluationState;
  readonly condition: BackgroundDomainAlertCondition;
  readonly references: BackgroundDomainAlertReferenceFactory;
}): BackgroundDomainAlertTransitionResult {
  const accountScopeReference = requireOpaqueReference(
    input.accountScopeReference,
    "accountScopeReference",
  );
  const cycleReference = requireOpaqueReference(
    input.cycleReference,
    "cycleReference",
  );
  const evaluatedAt = requireIso8601Timestamp(
    input.evaluatedAt,
    "evaluatedAt",
  );
  if (typeof input.notificationIntent !== "boolean") {
    throw new TypeError("notificationIntent must be boolean.");
  }
  const policyReference = requireOpaqueReference(
    input.policyReference,
    "policyReference",
  );
  const alertId = requireOpaqueReference(input.alertId, "alertId");
  const alertDefinitionReference = requireOpaqueReference(
    input.alertDefinitionReference,
    "alertDefinitionReference",
  );
  const state = validateBackgroundAlertEvaluationState(input.state);
  if (state.accountScopeReference !== accountScopeReference) {
    throw new TypeError(
      "Background alert state is bound to another account scope.",
    );
  }

  const existing = state.episodes.find((item) => item.alertId === alertId);
  if (
    existing !== undefined &&
    existing.alertDefinitionReference !== alertDefinitionReference
  ) {
    throw new TypeError(
      "Existing domain alert episode does not match the current definition.",
    );
  }
  if (
    existing !== undefined &&
    iso8601TimestampMs(existing.lastEvaluatedAt, "episode.lastEvaluatedAt") >
      iso8601TimestampMs(evaluatedAt, "evaluatedAt")
  ) {
    throw new TypeError(
      "evaluatedAt cannot precede existing domain alert episode chronology.",
    );
  }

  const audit: BackgroundAlertEvaluationAuditEnvelope[] = [];

  if (input.condition.status === "inactive") {
    const reason = normalizedReason(input.condition.reason, "condition.reason");
    if (existing === undefined) {
      return Object.freeze({
        state,
        audit: Object.freeze([]),
      });
    }
    audit.push(
      createBackgroundAlertEvaluationAuditEnvelope({
        cycleReference,
        eventType: "alert_rearmed",
        occurredAt: evaluatedAt,
        accountScopeReference,
        policyReference,
        alertId,
        alertDefinitionReference,
        episodeReference: existing.episodeReference,
        decisionReason: reason,
      }),
    );
    return Object.freeze({
      state: replaceEpisode(state, alertId, undefined),
      audit: Object.freeze(audit),
    });
  }

  if (input.condition.status === "unavailable") {
    const reason = normalizedReason(input.condition.reason, "condition.reason");
    audit.push(
      createBackgroundAlertEvaluationAuditEnvelope({
        cycleReference,
        eventType: "alert_unavailable",
        occurredAt: evaluatedAt,
        accountScopeReference,
        policyReference,
        alertId,
        alertDefinitionReference,
        ...(existing === undefined
          ? {}
          : { episodeReference: existing.episodeReference }),
        decisionReason: reason,
      }),
    );
    return Object.freeze({
      state,
      audit: Object.freeze(audit),
    });
  }

  if (input.condition.status === "waiting") {
    const reason = normalizedReason(input.condition.reason, "condition.reason");
    if (existing === undefined) {
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_waiting",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference,
          alertId,
          alertDefinitionReference,
          decisionReason: reason,
        }),
      );
      return Object.freeze({
        state,
        audit: Object.freeze(audit),
      });
    }
    audit.push(
      createBackgroundAlertEvaluationAuditEnvelope({
        cycleReference,
        eventType: "alert_rearmed",
        occurredAt: evaluatedAt,
        accountScopeReference,
        policyReference,
        alertId,
        alertDefinitionReference,
        episodeReference: existing.episodeReference,
        decisionReason: reason,
      }),
    );
    return Object.freeze({
      state: replaceEpisode(state, alertId, undefined),
      audit: Object.freeze(audit),
    });
  }

  const triggeredAt = requireIso8601Timestamp(
    input.condition.triggeredAt,
    "condition.triggeredAt",
  );
  if (
    iso8601TimestampMs(triggeredAt, "condition.triggeredAt") >
    iso8601TimestampMs(evaluatedAt, "evaluatedAt")
  ) {
    throw new TypeError("condition.triggeredAt cannot be later than evaluatedAt.");
  }
  const triggerEvidenceReference = requireOpaqueReference(
    input.condition.triggerEvidenceReference,
    "condition.triggerEvidenceReference",
  );
  const triggerReason = normalizedReason(
    input.condition.triggerReason,
    "condition.triggerReason",
  );
  const deliveryReason = normalizedReason(
    input.condition.deliveryReason,
    "condition.deliveryReason",
  );

  let episode = existing;
  let nextState = state;
  if (episode === undefined) {
    const episodeReference = requireOpaqueReference(
      input.references.createEpisodeReference({
        accountScopeReference,
        alertDefinitionReference,
        firstTriggeredAt: triggeredAt,
      }),
      "episodeReference",
    );
    const deliveryIntentReference = requireOpaqueReference(
      input.references.createDeliveryIntentReference(episodeReference),
      "deliveryIntentReference",
    );
    episode = Object.freeze({
      alertId,
      alertDefinitionReference,
      episodeReference,
      firstTriggeredAt: triggeredAt,
      lastEvaluatedAt: evaluatedAt,
      deliveryState: input.notificationIntent
        ? ("planned" as const)
        : ("deferred_intent" as const),
      triggerEvidenceReference,
      ...(input.notificationIntent
        ? {
            deliveryIntentReference,
            plannedAt: evaluatedAt,
          }
        : {}),
    });
    nextState = replaceEpisode(state, alertId, episode);
    audit.push(
      createBackgroundAlertEvaluationAuditEnvelope({
        cycleReference,
        eventType: "alert_trigger_started",
        occurredAt: evaluatedAt,
        accountScopeReference,
        policyReference,
        alertId,
        alertDefinitionReference,
        episodeReference,
        observationReference: triggerEvidenceReference,
        decisionReason: triggerReason,
      }),
    );
  } else {
    episode = Object.freeze({
      ...episode,
      lastEvaluatedAt: evaluatedAt,
    });
    nextState = replaceEpisode(state, alertId, episode);
  }

  if (episode.deliveryState === "planned") {
    if (existing !== undefined) {
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_trigger_deduplicated",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference,
          alertId,
          alertDefinitionReference,
          episodeReference: episode.episodeReference,
          deliveryIntentReference: episode.deliveryIntentReference,
          observationReference: episode.triggerEvidenceReference,
          decisionReason: "delivery_already_planned_for_episode",
        }),
      );
      return Object.freeze({
        state: nextState,
        audit: Object.freeze(audit),
      });
    }
  } else if (!input.notificationIntent) {
    audit.push(
      createBackgroundAlertEvaluationAuditEnvelope({
        cycleReference,
        eventType: "alert_delivery_deferred_intent",
        occurredAt: evaluatedAt,
        accountScopeReference,
        policyReference,
        alertId,
        alertDefinitionReference,
        episodeReference: episode.episodeReference,
        observationReference: episode.triggerEvidenceReference,
        decisionReason: "account_notification_intent_off",
      }),
    );
    return Object.freeze({
      state: nextState,
      audit: Object.freeze(audit),
    });
  } else {
    const deliveryIntentReference = requireOpaqueReference(
      input.references.createDeliveryIntentReference(
        episode.episodeReference,
      ),
      "deliveryIntentReference",
    );
    episode = Object.freeze({
      ...episode,
      lastEvaluatedAt: evaluatedAt,
      deliveryState: "planned" as const,
      deliveryIntentReference,
      plannedAt: evaluatedAt,
    });
    nextState = replaceEpisode(state, alertId, episode);
  }

  const deliveryIntent = createTransportIntent({
    accountScopeReference,
    alertId,
    episode,
    evaluatedAt,
    references: input.references,
  });
  audit.push(
    createBackgroundAlertEvaluationAuditEnvelope({
      cycleReference,
      eventType: "alert_delivery_planned",
      occurredAt: evaluatedAt,
      accountScopeReference,
      policyReference,
      alertId,
      alertDefinitionReference,
      episodeReference: episode.episodeReference,
      deliveryIntentReference: deliveryIntent.deliveryIntentReference,
      observationReference: episode.triggerEvidenceReference,
      decisionReason: deliveryReason,
    }),
  );

  return Object.freeze({
    state: nextState,
    deliveryIntent,
    audit: Object.freeze(audit),
  });
}
