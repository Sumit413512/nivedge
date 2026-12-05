/// <reference types="node" />
import { createHash } from "node:crypto";
import {
  evaluatePriceAlert,
  readPriceAlertTarget,
  readWatchInstrumentKey,
  type BrowserPriceAlert,
  type PriceAlertDirection,
  type WatchInstrumentKey,
} from "./browser-market-monitoring";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText,
} from "../../domain/validation";

export type BackgroundAlertEpisodeDeliveryState =
  | "deferred_intent"
  | "deferred_rate"
  | "planned";

export interface BackgroundAlertTriggerEpisode {
  readonly alertId: string;
  readonly alertDefinitionReference: string;
  readonly episodeReference: string;
  readonly firstTriggeredAt: string;
  readonly lastEvaluatedAt: string;
  readonly deliveryState: BackgroundAlertEpisodeDeliveryState;
  readonly triggerEvidenceReference?: string;
  readonly deliveryIntentReference?: string;
  readonly plannedAt?: string;
}

export interface BackgroundAlertEvaluationState {
  readonly version: 1;
  readonly accountScopeReference: string;
  readonly episodes: readonly BackgroundAlertTriggerEpisode[];
}

export interface BackgroundAlertObservation {
  readonly instrumentKey: WatchInstrumentKey;
  readonly currentPrice: number | null;
  readonly observedAt: string;
  readonly sourceReference: string;
}

export interface BackgroundAlertEvaluationPolicy {
  readonly policyReference: string;
  readonly maxAlertsPerCycle: number;
  readonly maxObservationsPerCycle: number;
  readonly maxDeliveryIntentsPerCycle: number;
  readonly maximumObservationAgeSeconds: number;
  readonly maximumFutureSkewSeconds: number;
}

export interface BackgroundAlertDeliveryIntent {
  readonly deliveryIntentReference: string;
  readonly episodeReference: string;
  readonly accountScopeReference: string;
  readonly alertId: string;
  readonly instrumentKey: WatchInstrumentKey;
  readonly direction: PriceAlertDirection;
  readonly target: number;
  readonly currentPrice: number;
  readonly observedAt: string;
  readonly evaluatedAt: string;
  readonly sourceReference: string;
}

export type BackgroundAlertEvaluationAuditEventType =
  | "alert_evaluation_deferred_capacity"
  | "alert_disabled"
  | "alert_unavailable"
  | "alert_waiting"
  | "alert_rearmed"
  | "alert_trigger_started"
  | "alert_trigger_deduplicated"
  | "alert_delivery_deferred_intent"
  | "alert_delivery_deferred_rate"
  | "alert_delivery_planned";

export interface BackgroundAlertEvaluationAuditEnvelope {
  readonly auditVersion: "nivedge-background-alert-audit-v1";
  readonly auditReference: string;
  readonly cycleReference: string;
  readonly eventType: BackgroundAlertEvaluationAuditEventType;
  readonly occurredAt: string;
  readonly accountScopeReference: string;
  readonly policyReference: string;
  readonly alertId: string;
  readonly instrumentKey?: WatchInstrumentKey;
  readonly alertDefinitionReference?: string;
  readonly episodeReference?: string;
  readonly deliveryIntentReference?: string;
  readonly observationReference?: string;
  readonly decisionReason?: string;
  readonly transportExecuted: false;
  readonly orderExecutionAllowed: false;
}

export interface BackgroundAlertEvaluationCycleResult {
  readonly state: BackgroundAlertEvaluationState;
  readonly deliveryIntents: readonly BackgroundAlertDeliveryIntent[];
  readonly audit: readonly BackgroundAlertEvaluationAuditEnvelope[];
  readonly evaluatedAlertIds: readonly string[];
  readonly deferredAlertIds: readonly string[];
}

const maxDurableAlerts = 100;
const maxAlertIdLength = 80;

function hashParts(namespace: string, parts: readonly string[]): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");
  for (const part of parts) {
    hash.update("\u0000", "utf8");
    hash.update(part, "utf8");
  }
  return hash.digest("hex");
}

function requirePositiveSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(`${name} must be a positive safe integer.`);
  }
  return value;
}

function requireNonNegativeSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${name} must be a non-negative safe integer.`);
  }
  return value;
}

function requireAlertId(value: unknown, name = "alert.id"): string {
  if (
    typeof value !== "string" ||
    value.length < 1 ||
    value.length > maxAlertIdLength ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    throw new TypeError(`${name} is invalid.`);
  }
  return value;
}

function requireDirection(value: unknown): PriceAlertDirection {
  if (value !== "above" && value !== "below") {
    throw new TypeError("alert.direction is invalid.");
  }
  return value;
}

function normalizeAlert(alert: BrowserPriceAlert): BrowserPriceAlert {
  const id = requireAlertId(alert.id);
  const instrumentKey = readWatchInstrumentKey(alert.instrumentKey);
  const direction = requireDirection(alert.direction);
  const target = readPriceAlertTarget(alert.target);
  const createdAt = requireIso8601Timestamp(alert.createdAt, "alert.createdAt");
  if (
    instrumentKey === null ||
    target === null ||
    typeof alert.enabled !== "boolean"
  ) {
    throw new TypeError("Alert definition is invalid.");
  }
  return Object.freeze({
    id,
    instrumentKey,
    direction,
    target,
    enabled: alert.enabled,
    createdAt,
  });
}

function normalizePolicy(
  policy: BackgroundAlertEvaluationPolicy,
): BackgroundAlertEvaluationPolicy {
  const maxAlertsPerCycle = requirePositiveSafeInteger(
    policy.maxAlertsPerCycle,
    "policy.maxAlertsPerCycle",
  );
  const maxObservationsPerCycle = requirePositiveSafeInteger(
    policy.maxObservationsPerCycle,
    "policy.maxObservationsPerCycle",
  );
  const maxDeliveryIntentsPerCycle = requirePositiveSafeInteger(
    policy.maxDeliveryIntentsPerCycle,
    "policy.maxDeliveryIntentsPerCycle",
  );
  if (
    maxAlertsPerCycle > maxDurableAlerts ||
    maxDeliveryIntentsPerCycle > maxDurableAlerts
  ) {
    throw new TypeError("Alert evaluation policy exceeds the durable alert ceiling.");
  }
  return Object.freeze({
    policyReference: requireNonEmptyText(
      policy.policyReference,
      "policy.policyReference",
    ),
    maxAlertsPerCycle,
    maxObservationsPerCycle,
    maxDeliveryIntentsPerCycle,
    maximumObservationAgeSeconds: requireNonNegativeSafeInteger(
      policy.maximumObservationAgeSeconds,
      "policy.maximumObservationAgeSeconds",
    ),
    maximumFutureSkewSeconds: requireNonNegativeSafeInteger(
      policy.maximumFutureSkewSeconds,
      "policy.maximumFutureSkewSeconds",
    ),
  });
}

function createAlertDefinitionReference(input: {
  readonly accountScopeReference: string;
  readonly alert: BrowserPriceAlert;
}): string {
  return `nivedge-alert-definition-v1:${hashParts(
    "nivedge-alert-definition-v1",
    [
      input.accountScopeReference,
      input.alert.id,
      input.alert.instrumentKey,
      input.alert.direction,
      String(input.alert.target),
      input.alert.createdAt,
    ],
  )}`;
}

function createEpisodeReference(input: {
  readonly accountScopeReference: string;
  readonly alertDefinitionReference: string;
  readonly firstTriggeredAt: string;
}): string {
  return `nivedge-alert-episode-v1:${hashParts("nivedge-alert-episode-v1", [
    input.accountScopeReference,
    input.alertDefinitionReference,
    input.firstTriggeredAt,
  ])}`;
}

function createDeliveryIntentReference(episodeReference: string): string {
  return `nivedge-alert-delivery-intent-v1:${hashParts(
    "nivedge-alert-delivery-intent-v1",
    [episodeReference],
  )}`;
}

function createObservationReference(
  observation: BackgroundAlertObservation,
): string {
  return `nivedge-alert-observation-v1:${hashParts(
    "nivedge-alert-observation-v1",
    [
      observation.instrumentKey,
      observation.observedAt,
      observation.sourceReference,
      observation.currentPrice === null
        ? "unavailable"
        : String(observation.currentPrice),
    ],
  )}`;
}

export function createBackgroundAlertEvaluationAuditEnvelope(input: {
  readonly cycleReference: string;
  readonly eventType: BackgroundAlertEvaluationAuditEventType;
  readonly occurredAt: string;
  readonly accountScopeReference: string;
  readonly policyReference: string;
  readonly alertId: string;
  readonly instrumentKey?: WatchInstrumentKey;
  readonly alertDefinitionReference?: string;
  readonly episodeReference?: string;
  readonly deliveryIntentReference?: string;
  readonly observationReference?: string;
  readonly decisionReason?: string;
}): BackgroundAlertEvaluationAuditEnvelope {
  const occurredAt = requireIso8601Timestamp(input.occurredAt, "occurredAt");
  const alertId = requireAlertId(input.alertId, "audit.alertId");
  const decisionReason =
    input.decisionReason === undefined
      ? undefined
      : requireNonEmptyText(input.decisionReason, "audit.decisionReason");
  const auditReference = `nivedge-background-alert-audit-v1:${hashParts(
    "nivedge-background-alert-audit-v1",
    [
      input.cycleReference,
      input.eventType,
      occurredAt,
      input.accountScopeReference,
      alertId,
      input.episodeReference ?? "",
      input.deliveryIntentReference ?? "",
      decisionReason ?? "",
    ],
  )}`;
  return Object.freeze({
    auditVersion: "nivedge-background-alert-audit-v1" as const,
    auditReference,
    cycleReference: requireNonEmptyText(
      input.cycleReference,
      "audit.cycleReference",
    ),
    eventType: input.eventType,
    occurredAt,
    accountScopeReference: requireNonEmptyText(
      input.accountScopeReference,
      "audit.accountScopeReference",
    ),
    policyReference: requireNonEmptyText(
      input.policyReference,
      "audit.policyReference",
    ),
    alertId,
    ...(input.instrumentKey === undefined
      ? {}
      : { instrumentKey: input.instrumentKey }),
    ...(input.alertDefinitionReference === undefined
      ? {}
      : {
          alertDefinitionReference: requireNonEmptyText(
            input.alertDefinitionReference,
            "audit.alertDefinitionReference",
          ),
        }),
    ...(input.episodeReference === undefined
      ? {}
      : {
          episodeReference: requireNonEmptyText(
            input.episodeReference,
            "audit.episodeReference",
          ),
        }),
    ...(input.deliveryIntentReference === undefined
      ? {}
      : {
          deliveryIntentReference: requireNonEmptyText(
            input.deliveryIntentReference,
            "audit.deliveryIntentReference",
          ),
        }),
    ...(input.observationReference === undefined
      ? {}
      : {
          observationReference: requireNonEmptyText(
            input.observationReference,
            "audit.observationReference",
          ),
        }),
    ...(decisionReason === undefined ? {} : { decisionReason }),
    transportExecuted: false as const,
    orderExecutionAllowed: false as const,
  });
}

function validateEpisode(
  episode: BackgroundAlertTriggerEpisode,
): BackgroundAlertTriggerEpisode {
  const alertId = requireAlertId(episode.alertId, "episode.alertId");
  const firstTriggeredAt = requireIso8601Timestamp(
    episode.firstTriggeredAt,
    "episode.firstTriggeredAt",
  );
  const lastEvaluatedAt = requireIso8601Timestamp(
    episode.lastEvaluatedAt,
    "episode.lastEvaluatedAt",
  );
  if (
    iso8601TimestampMs(lastEvaluatedAt, "episode.lastEvaluatedAt") <
    iso8601TimestampMs(firstTriggeredAt, "episode.firstTriggeredAt")
  ) {
    throw new TypeError("episode.lastEvaluatedAt cannot precede firstTriggeredAt.");
  }
  if (
    episode.deliveryState !== "deferred_intent" &&
    episode.deliveryState !== "deferred_rate" &&
    episode.deliveryState !== "planned"
  ) {
    throw new TypeError("episode.deliveryState is invalid.");
  }
  const alertDefinitionReference = requireNonEmptyText(
    episode.alertDefinitionReference,
    "episode.alertDefinitionReference",
  );
  const episodeReference = requireNonEmptyText(
    episode.episodeReference,
    "episode.episodeReference",
  );
  const triggerEvidenceReference =
    episode.triggerEvidenceReference === undefined
      ? undefined
      : requireNonEmptyText(
          episode.triggerEvidenceReference,
          "episode.triggerEvidenceReference",
        );
  if (episode.deliveryState === "planned") {
    if (
      episode.deliveryIntentReference === undefined ||
      episode.plannedAt === undefined
    ) {
      throw new TypeError(
        "Planned alert episode requires delivery intent and plannedAt.",
      );
    }
    const plannedAt = requireIso8601Timestamp(
      episode.plannedAt,
      "episode.plannedAt",
    );
    if (
      iso8601TimestampMs(plannedAt, "episode.plannedAt") <
        iso8601TimestampMs(firstTriggeredAt, "episode.firstTriggeredAt") ||
      iso8601TimestampMs(plannedAt, "episode.plannedAt") >
        iso8601TimestampMs(lastEvaluatedAt, "episode.lastEvaluatedAt")
    ) {
      throw new TypeError("episode.plannedAt must fall inside episode chronology.");
    }
    requireNonEmptyText(
      episode.deliveryIntentReference,
      "episode.deliveryIntentReference",
    );
  } else if (
    episode.deliveryIntentReference !== undefined ||
    episode.plannedAt !== undefined
  ) {
    throw new TypeError(
      "Deferred alert episode must not contain planned-delivery evidence.",
    );
  }
  return Object.freeze({
    alertId,
    alertDefinitionReference,
    episodeReference,
    firstTriggeredAt,
    lastEvaluatedAt,
    deliveryState: episode.deliveryState,
    ...(triggerEvidenceReference === undefined
      ? {}
      : { triggerEvidenceReference }),
    ...(episode.deliveryIntentReference === undefined
      ? {}
      : { deliveryIntentReference: episode.deliveryIntentReference }),
    ...(episode.plannedAt === undefined ? {} : { plannedAt: episode.plannedAt }),
  });
}

export function emptyBackgroundAlertEvaluationState(
  accountScopeReference: string,
): BackgroundAlertEvaluationState {
  return Object.freeze({
    version: 1 as const,
    accountScopeReference: requireNonEmptyText(
      accountScopeReference,
      "accountScopeReference",
    ),
    episodes: Object.freeze([]),
  });
}

export function validateBackgroundAlertEvaluationState(
  state: BackgroundAlertEvaluationState,
): BackgroundAlertEvaluationState {
  if (state.version !== 1) {
    throw new TypeError("Background alert evaluation state version is unsupported.");
  }
  const accountScopeReference = requireNonEmptyText(
    state.accountScopeReference,
    "state.accountScopeReference",
  );
  if (!Array.isArray(state.episodes) || state.episodes.length > maxDurableAlerts) {
    throw new TypeError("Background alert evaluation state exceeds its episode limit.");
  }
  const seen = new Set<string>();
  const episodes = state.episodes.map((episode) => {
    const normalized = validateEpisode(episode);
    if (seen.has(normalized.alertId)) {
      throw new TypeError("Background alert state contains a duplicate alert episode.");
    }
    seen.add(normalized.alertId);
    return normalized;
  });
  return Object.freeze({
    version: 1 as const,
    accountScopeReference,
    episodes: Object.freeze(episodes),
  });
}

function normalizeObservations(input: {
  readonly observations: readonly BackgroundAlertObservation[];
  readonly policy: BackgroundAlertEvaluationPolicy;
}): Map<WatchInstrumentKey, BackgroundAlertObservation> {
  if (input.observations.length > input.policy.maxObservationsPerCycle) {
    throw new RangeError("Observation batch exceeds policy.maxObservationsPerCycle.");
  }
  const map = new Map<WatchInstrumentKey, BackgroundAlertObservation>();
  for (const raw of input.observations) {
    const instrumentKey = readWatchInstrumentKey(raw.instrumentKey);
    if (instrumentKey === null) {
      throw new TypeError("Observation instrument is unsupported.");
    }
    if (map.has(instrumentKey)) {
      throw new TypeError("Observation batch contains an ambiguous duplicate instrument.");
    }
    const currentPrice =
      raw.currentPrice === null
        ? null
        : readPriceAlertTarget(raw.currentPrice);
    if (raw.currentPrice !== null && currentPrice === null) {
      throw new TypeError("Observation currentPrice is invalid.");
    }
    map.set(
      instrumentKey,
      Object.freeze({
        instrumentKey,
        currentPrice,
        observedAt: requireIso8601Timestamp(
          raw.observedAt,
          "observation.observedAt",
        ),
        sourceReference: requireNonEmptyText(
          raw.sourceReference,
          "observation.sourceReference",
        ),
      }),
    );
  }
  return map;
}

function observationAvailability(input: {
  readonly observation: BackgroundAlertObservation | undefined;
  readonly evaluatedAt: string;
  readonly policy: BackgroundAlertEvaluationPolicy;
}):
  | { readonly available: false; readonly reason: string }
  | { readonly available: true; readonly observation: BackgroundAlertObservation } {
  if (input.observation === undefined) {
    return { available: false, reason: "market_observation_missing" };
  }
  if (input.observation.currentPrice === null) {
    return { available: false, reason: "market_price_unavailable" };
  }
  const evaluatedMs = iso8601TimestampMs(input.evaluatedAt, "evaluatedAt");
  const observedMs = iso8601TimestampMs(
    input.observation.observedAt,
    "observation.observedAt",
  );
  if (
    observedMs >
    evaluatedMs + input.policy.maximumFutureSkewSeconds * 1_000
  ) {
    return { available: false, reason: "market_observation_from_future" };
  }
  if (
    evaluatedMs - observedMs >
    input.policy.maximumObservationAgeSeconds * 1_000
  ) {
    return { available: false, reason: "market_observation_stale" };
  }
  return { available: true, observation: input.observation };
}

export function evaluateBackgroundPriceAlerts(input: {
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly evaluatedAt: string;
  readonly notificationIntent: boolean;
  readonly alerts: readonly BrowserPriceAlert[];
  readonly observations: readonly BackgroundAlertObservation[];
  readonly state: BackgroundAlertEvaluationState;
  readonly policy: BackgroundAlertEvaluationPolicy;
}): BackgroundAlertEvaluationCycleResult {
  const accountScopeReference = requireNonEmptyText(
    input.accountScopeReference,
    "accountScopeReference",
  );
  const cycleReference = requireNonEmptyText(
    input.cycleReference,
    "cycleReference",
  );
  const evaluatedAt = requireIso8601Timestamp(input.evaluatedAt, "evaluatedAt");
  if (typeof input.notificationIntent !== "boolean") {
    throw new TypeError("notificationIntent must be boolean.");
  }
  if (input.alerts.length > maxDurableAlerts) {
    throw new RangeError("Alert batch exceeds the durable alert ceiling.");
  }
  const policy = normalizePolicy(input.policy);
  const state = validateBackgroundAlertEvaluationState(input.state);
  if (state.accountScopeReference !== accountScopeReference) {
    throw new TypeError("Background alert state is bound to another account scope.");
  }
  const normalizedAlerts = input.alerts.map(normalizeAlert);
  const alertIds = new Set<string>();
  for (const alert of normalizedAlerts) {
    if (alertIds.has(alert.id)) {
      throw new TypeError("Alert batch contains a duplicate alert id.");
    }
    alertIds.add(alert.id);
  }
  normalizedAlerts.sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) ||
      left.id.localeCompare(right.id),
  );
  const observations = normalizeObservations({
    observations: input.observations,
    policy,
  });
  const episodes = new Map(
    state.episodes.map((episode) => [episode.alertId, episode] as const),
  );
  const audit: BackgroundAlertEvaluationAuditEnvelope[] = [];
  const deliveryIntents: BackgroundAlertDeliveryIntent[] = [];
  const evaluatedAlertIds: string[] = [];
  const deferredAlertIds: string[] = [];

  for (const episode of state.episodes) {
    if (!alertIds.has(episode.alertId)) {
      episodes.delete(episode.alertId);
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_rearmed",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: episode.alertId,
          alertDefinitionReference: episode.alertDefinitionReference,
          episodeReference: episode.episodeReference,
          decisionReason: "alert_removed",
        }),
      );
    }
  }

  const toEvaluate = normalizedAlerts.slice(0, policy.maxAlertsPerCycle);
  for (const alert of normalizedAlerts.slice(policy.maxAlertsPerCycle)) {
    deferredAlertIds.push(alert.id);
    audit.push(
      createBackgroundAlertEvaluationAuditEnvelope({
        cycleReference,
        eventType: "alert_evaluation_deferred_capacity",
        occurredAt: evaluatedAt,
        accountScopeReference,
        policyReference: policy.policyReference,
        alertId: alert.id,
        instrumentKey: alert.instrumentKey,
        alertDefinitionReference: createAlertDefinitionReference({
          accountScopeReference,
          alert,
        }),
        decisionReason: "max_alerts_per_cycle",
      }),
    );
  }

  for (const alert of toEvaluate) {
    evaluatedAlertIds.push(alert.id);
    const alertDefinitionReference = createAlertDefinitionReference({
      accountScopeReference,
      alert,
    });
    const existing = episodes.get(alert.id);
    if (
      existing !== undefined &&
      existing.alertDefinitionReference !== alertDefinitionReference
    ) {
      throw new TypeError(
        "Existing trigger episode does not match the current alert definition.",
      );
    }
    if (
      existing !== undefined &&
      iso8601TimestampMs(existing.lastEvaluatedAt, "episode.lastEvaluatedAt") >
        iso8601TimestampMs(evaluatedAt, "evaluatedAt")
    ) {
      throw new TypeError(
        "evaluatedAt cannot precede existing alert episode chronology.",
      );
    }

    if (!alert.enabled) {
      if (existing !== undefined) {
        episodes.delete(alert.id);
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_rearmed",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: alert.id,
            instrumentKey: alert.instrumentKey,
            alertDefinitionReference,
            episodeReference: existing.episodeReference,
            decisionReason: "alert_disabled",
          }),
        );
      } else {
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_disabled",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: alert.id,
            instrumentKey: alert.instrumentKey,
            alertDefinitionReference,
            decisionReason: "alert_disabled",
          }),
        );
      }
      continue;
    }

    const observation = observations.get(alert.instrumentKey);
    const availability = observationAvailability({
      observation,
      evaluatedAt,
      policy,
    });
    if (!availability.available) {
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_unavailable",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: alert.id,
          instrumentKey: alert.instrumentKey,
          alertDefinitionReference,
          ...(existing === undefined
            ? {}
            : { episodeReference: existing.episodeReference }),
          ...(observation === undefined
            ? {}
            : {
                observationReference: createObservationReference(observation),
              }),
          decisionReason: availability.reason,
        }),
      );
      continue;
    }

    const currentObservation = availability.observation;
    const observationReference = createObservationReference(currentObservation);
    const evaluation = evaluatePriceAlert(alert, currentObservation.currentPrice);

    if (evaluation.status !== "triggered") {
      if (existing !== undefined) {
        episodes.delete(alert.id);
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_rearmed",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: alert.id,
            instrumentKey: alert.instrumentKey,
            alertDefinitionReference,
            episodeReference: existing.episodeReference,
            observationReference,
            decisionReason: "condition_waiting",
          }),
        );
      } else {
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_waiting",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: alert.id,
            instrumentKey: alert.instrumentKey,
            alertDefinitionReference,
            observationReference,
            decisionReason: "condition_waiting",
          }),
        );
      }
      continue;
    }

    let episode = existing;
    if (episode === undefined) {
      const episodeReference = createEpisodeReference({
        accountScopeReference,
        alertDefinitionReference,
        firstTriggeredAt: currentObservation.observedAt,
      });
      episode = Object.freeze({
        alertId: alert.id,
        alertDefinitionReference,
        episodeReference,
        firstTriggeredAt: currentObservation.observedAt,
        lastEvaluatedAt: evaluatedAt,
        deliveryState: input.notificationIntent
          ? deliveryIntents.length < policy.maxDeliveryIntentsPerCycle
            ? "planned"
            : "deferred_rate"
          : "deferred_intent",
        ...(input.notificationIntent &&
        deliveryIntents.length < policy.maxDeliveryIntentsPerCycle
          ? {
              deliveryIntentReference:
                createDeliveryIntentReference(episodeReference),
              plannedAt: evaluatedAt,
            }
          : {}),
      });
      episodes.set(alert.id, episode);
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_trigger_started",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: alert.id,
          instrumentKey: alert.instrumentKey,
          alertDefinitionReference,
          episodeReference,
          observationReference,
          decisionReason: "condition_triggered",
        }),
      );
    } else {
      episode = Object.freeze({
        ...episode,
        lastEvaluatedAt: evaluatedAt,
      });
      episodes.set(alert.id, episode);
    }

    if (episode.deliveryState === "planned") {
      const wasExisting = existing !== undefined;
      if (wasExisting) {
        audit.push(
          createBackgroundAlertEvaluationAuditEnvelope({
            cycleReference,
            eventType: "alert_trigger_deduplicated",
            occurredAt: evaluatedAt,
            accountScopeReference,
            policyReference: policy.policyReference,
            alertId: alert.id,
            instrumentKey: alert.instrumentKey,
            alertDefinitionReference,
            episodeReference: episode.episodeReference,
            deliveryIntentReference: episode.deliveryIntentReference,
            observationReference,
            decisionReason: "delivery_already_planned_for_episode",
          }),
        );
        continue;
      }
    } else if (!input.notificationIntent) {
      const nextEpisode = Object.freeze({
        ...episode,
        lastEvaluatedAt: evaluatedAt,
        deliveryState: "deferred_intent" as const,
      });
      episodes.set(alert.id, nextEpisode);
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_delivery_deferred_intent",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: alert.id,
          instrumentKey: alert.instrumentKey,
          alertDefinitionReference,
          episodeReference: nextEpisode.episodeReference,
          observationReference,
          decisionReason: "account_notification_intent_off",
        }),
      );
      continue;
    } else if (deliveryIntents.length >= policy.maxDeliveryIntentsPerCycle) {
      const nextEpisode = Object.freeze({
        ...episode,
        lastEvaluatedAt: evaluatedAt,
        deliveryState: "deferred_rate" as const,
      });
      episodes.set(alert.id, nextEpisode);
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_delivery_deferred_rate",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: alert.id,
          instrumentKey: alert.instrumentKey,
          alertDefinitionReference,
          episodeReference: nextEpisode.episodeReference,
          observationReference,
          decisionReason: "max_delivery_intents_per_cycle",
        }),
      );
      continue;
    } else {
      const deliveryIntentReference = createDeliveryIntentReference(
        episode.episodeReference,
      );
      episode = Object.freeze({
        ...episode,
        lastEvaluatedAt: evaluatedAt,
        deliveryState: "planned" as const,
        deliveryIntentReference,
        plannedAt: evaluatedAt,
      });
      episodes.set(alert.id, episode);
    }

    if (
      episode.deliveryState === "planned" &&
      episode.deliveryIntentReference !== undefined
    ) {
      deliveryIntents.push(
        Object.freeze({
          deliveryIntentReference: episode.deliveryIntentReference,
          episodeReference: episode.episodeReference,
          accountScopeReference,
          alertId: alert.id,
          instrumentKey: alert.instrumentKey,
          direction: alert.direction,
          target: alert.target,
          currentPrice: evaluation.currentPrice,
          observedAt: currentObservation.observedAt,
          evaluatedAt,
          sourceReference: currentObservation.sourceReference,
        }),
      );
      audit.push(
        createBackgroundAlertEvaluationAuditEnvelope({
          cycleReference,
          eventType: "alert_delivery_planned",
          occurredAt: evaluatedAt,
          accountScopeReference,
          policyReference: policy.policyReference,
          alertId: alert.id,
          instrumentKey: alert.instrumentKey,
          alertDefinitionReference,
          episodeReference: episode.episodeReference,
          deliveryIntentReference: episode.deliveryIntentReference,
          observationReference,
          decisionReason: "foreground_independent_delivery_intent",
        }),
      );
    }
  }

  const nextState = validateBackgroundAlertEvaluationState({
    version: 1,
    accountScopeReference,
    episodes: [...episodes.values()].sort((left, right) =>
      left.alertId.localeCompare(right.alertId),
    ),
  });

  return Object.freeze({
    state: nextState,
    deliveryIntents: Object.freeze(deliveryIntents),
    audit: Object.freeze(audit),
    evaluatedAlertIds: Object.freeze(evaluatedAlertIds),
    deferredAlertIds: Object.freeze(deferredAlertIds),
  });
}
