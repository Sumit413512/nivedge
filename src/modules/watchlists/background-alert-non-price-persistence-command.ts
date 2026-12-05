/// <reference types="node" />
import { createHash } from "node:crypto";
import {
  backgroundAlertEvaluationStateSnapshotReference,
} from "./background-alert-persistence-command";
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
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText,
} from "../../domain/validation";

export const backgroundAlertNonPriceFamilies = [
  "paper_position_boundary",
  "paper_setup_expiry",
  "broker_connection_attention",
] as const;

export type BackgroundAlertNonPriceFamily =
  (typeof backgroundAlertNonPriceFamilies)[number];

export interface BackgroundAlertNonPriceEvaluationResult {
  readonly state: BackgroundAlertEvaluationState;
  readonly deliveryIntents: readonly BackgroundAlertTransportIntent[];
  readonly audit: readonly BackgroundAlertEvaluationAuditEnvelope[];
}

export type BackgroundAlertNonPricePersistencePrecondition =
  | {
      readonly kind: "command_receipt_absent";
      readonly commandReference: string;
    }
  | {
      readonly kind: "evaluation_state_matches";
      readonly accountScopeReference: string;
      readonly expectedSnapshotReference: string;
    }
  | {
      readonly kind: "delivery_intent_reference_absent";
      readonly family: BackgroundAlertNonPriceFamily;
      readonly accountScopeReference: string;
      readonly deliveryIntentReference: string;
    }
  | {
      readonly kind: "audit_reference_absent";
      readonly auditReference: string;
    };

export interface BackgroundAlertNonPricePersistenceCommandReceipt {
  readonly receiptVersion:
    "nivedge-background-alert-non-price-persistence-receipt-v1";
  readonly commandReference: string;
  readonly family: BackgroundAlertNonPriceFamily;
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly occurredAt: string;
}

export type BackgroundAlertNonPricePersistenceWrite =
  | {
      readonly kind: "replace_evaluation_state";
      readonly state: BackgroundAlertEvaluationState;
    }
  | {
      readonly kind: "insert_delivery_intent";
      readonly family: BackgroundAlertNonPriceFamily;
      readonly intent: BackgroundAlertTransportIntent;
    }
  | {
      readonly kind: "append_evaluation_audit";
      readonly family: BackgroundAlertNonPriceFamily;
      readonly audit: BackgroundAlertEvaluationAuditEnvelope;
    }
  | {
      readonly kind: "record_command_receipt";
      readonly receipt: BackgroundAlertNonPricePersistenceCommandReceipt;
    };

export interface BackgroundAlertNonPricePersistenceCommand {
  readonly commandVersion:
    "nivedge-background-alert-non-price-persistence-command-v1";
  readonly commandReference: string;
  readonly family: BackgroundAlertNonPriceFamily;
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly occurredAt: string;
  readonly atomicity: "all_or_nothing";
  readonly retrySemantics: "receipt_idempotent";
  readonly conflictSemantics: "reload_and_recompute";
  readonly preconditions:
    readonly BackgroundAlertNonPricePersistencePrecondition[];
  readonly writes: readonly BackgroundAlertNonPricePersistenceWrite[];
  readonly databaseExecutedByContract: false;
  readonly transportExecutedByContract: false;
  readonly orderExecutionAllowed: false;
}

type CanonicalJson =
  | null
  | boolean
  | number
  | string
  | readonly CanonicalJson[]
  | { readonly [key: string]: CanonicalJson };

const maxReferenceLength = 256;
const maxAuditEnvelopesPerCycle = 100;
const maxDeliveryIntentsPerCycle = 20;

const paperAlertIdPattern = /^paper-(?:stop|target):[0-9a-f]{48}$/;
const paperDefinitionPattern =
  /^nivedge-paper-position-boundary-definition-v1:[0-9a-f]{64}$/;
const paperEpisodePattern =
  /^nivedge-paper-position-boundary-episode-v1:[0-9a-f]{64}$/;
const paperEvidencePattern =
  /^nivedge-paper-position-boundary-evidence-v1:[0-9a-f]{64}$/;
const paperDeliveryIntentPattern =
  /^nivedge-paper-position-boundary-delivery-intent-v1:[0-9a-f]{64}$/;

const setupAlertIdPattern = /^setup-(?:reminder|expired):[0-9a-f]{48}$/;
const setupDefinitionPattern =
  /^nivedge-paper-setup-expiry-definition-v1:[0-9a-f]{64}$/;
const setupEpisodePattern =
  /^nivedge-paper-setup-expiry-episode-v1:[0-9a-f]{64}$/;
const setupEvidencePattern =
  /^nivedge-paper-setup-expiry-evidence-v1:[0-9a-f]{64}$/;
const setupDeliveryIntentPattern =
  /^nivedge-paper-setup-expiry-delivery-intent-v1:[0-9a-f]{64}$/;

const brokerAlertIdPattern =
  /^broker-(?:reauth|degraded|disconnected|revoked|sync-missing|sync-stale):[0-9a-f]{48}$/;
const brokerDefinitionPattern =
  /^nivedge-broker-connection-attention-definition-v1:[0-9a-f]{64}$/;
const brokerEpisodePattern =
  /^nivedge-broker-connection-attention-episode-v1:[0-9a-f]{64}$/;
const brokerEvidencePattern =
  /^nivedge-broker-connection-attention-evidence-v1:[0-9a-f]{64}$/;
const brokerDeliveryIntentPattern =
  /^nivedge-broker-connection-attention-delivery-intent-v1:[0-9a-f]{64}$/;

const paperAuditReasons: Readonly<
  Record<BackgroundAlertEvaluationAuditEnvelope["eventType"], readonly string[]>
> = Object.freeze({
  alert_evaluation_deferred_capacity: Object.freeze([]),
  alert_disabled: Object.freeze([]),
  alert_unavailable: Object.freeze([
    "paper_mark_from_future",
    "paper_mark_stale",
  ]),
  alert_waiting: Object.freeze(["paper_boundary_waiting"]),
  alert_rearmed: Object.freeze([
    "paper_boundary_waiting",
    "paper_target_not_configured",
  ]),
  alert_trigger_started: Object.freeze([
    "paper_stop_loss_reached",
    "paper_target_reached",
  ]),
  alert_trigger_deduplicated: Object.freeze([
    "delivery_already_planned_for_episode",
  ]),
  alert_delivery_deferred_intent: Object.freeze([
    "account_notification_intent_off",
  ]),
  alert_delivery_deferred_rate: Object.freeze([]),
  alert_delivery_planned: Object.freeze([
    "paper_stop_loss_transport_intent_ready",
    "paper_target_transport_intent_ready",
  ]),
});

const setupAuditReasons: Readonly<
  Record<BackgroundAlertEvaluationAuditEnvelope["eventType"], readonly string[]>
> = Object.freeze({
  alert_evaluation_deferred_capacity: Object.freeze([]),
  alert_disabled: Object.freeze([]),
  alert_unavailable: Object.freeze([]),
  alert_waiting: Object.freeze([
    "setup_expiry_reminder_not_due",
    "setup_still_valid",
  ]),
  alert_rearmed: Object.freeze([
    "setup_expired",
  ]),
  alert_trigger_started: Object.freeze([
    "setup_expiry_reminder_window_entered",
    "setup_validity_expired",
  ]),
  alert_trigger_deduplicated: Object.freeze([
    "delivery_already_planned_for_episode",
  ]),
  alert_delivery_deferred_intent: Object.freeze([
    "account_notification_intent_off",
  ]),
  alert_delivery_deferred_rate: Object.freeze([]),
  alert_delivery_planned: Object.freeze([
    "setup_expiry_reminder_transport_intent_ready",
    "setup_expired_transport_intent_ready",
  ]),
});

const brokerAuditReasons: Readonly<
  Record<BackgroundAlertEvaluationAuditEnvelope["eventType"], readonly string[]>
> = Object.freeze({
  alert_evaluation_deferred_capacity: Object.freeze([]),
  alert_disabled: Object.freeze([]),
  alert_unavailable: Object.freeze([
    "broker_connection_snapshot_from_future",
    "broker_connection_snapshot_stale",
  ]),
  alert_waiting: Object.freeze([]),
  alert_rearmed: Object.freeze([
    "broker_connection_attention_cleared",
  ]),
  alert_trigger_started: Object.freeze([
    "broker_reauthorization_required",
    "broker_connection_degraded",
    "broker_connection_disconnected",
    "broker_connection_revoked",
    "broker_sync_missing",
    "broker_sync_stale",
  ]),
  alert_trigger_deduplicated: Object.freeze([
    "delivery_already_planned_for_episode",
  ]),
  alert_delivery_deferred_intent: Object.freeze([
    "account_notification_intent_off",
  ]),
  alert_delivery_deferred_rate: Object.freeze([]),
  alert_delivery_planned: Object.freeze([
    "broker_reauthorization_required_transport_intent_ready",
    "broker_connection_degraded_transport_intent_ready",
    "broker_connection_disconnected_transport_intent_ready",
    "broker_connection_revoked_transport_intent_ready",
    "broker_sync_missing_transport_intent_ready",
    "broker_sync_stale_transport_intent_ready",
  ]),
});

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

function hashCanonical(namespace: string, value: unknown): string {
  const hash = createHash("sha256");
  hash.update(namespace, "utf8");
  hash.update("\u0000", "utf8");
  hash.update(JSON.stringify(canonicalize(value)), "utf8");
  return hash.digest("hex");
}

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

function requireFamily(value: BackgroundAlertNonPriceFamily):
  BackgroundAlertNonPriceFamily {
  if (
    !(backgroundAlertNonPriceFamilies as readonly string[]).includes(value)
  ) {
    throw new TypeError("non-price alert family is unsupported.");
  }
  return value;
}

function isFamilyAlertId(
  family: BackgroundAlertNonPriceFamily,
  alertId: string,
): boolean {
  switch (family) {
    case "paper_position_boundary":
      return paperAlertIdPattern.test(alertId);
    case "paper_setup_expiry":
      return setupAlertIdPattern.test(alertId);
    case "broker_connection_attention":
      return brokerAlertIdPattern.test(alertId);
    default:
      return false;
  }
}

function requirePattern(value: string, pattern: RegExp, name: string): string {
  const normalized = requireOpaqueReference(value, name);
  if (!pattern.test(normalized)) {
    throw new TypeError(`${name} does not match the reviewed family namespace.`);
  }
  return normalized;
}

function validatePaperEpisode(
  episode: BackgroundAlertTriggerEpisode,
): BackgroundAlertTriggerEpisode {
  if (!paperAlertIdPattern.test(episode.alertId)) {
    throw new TypeError("paper boundary episode alertId is invalid.");
  }
  requirePattern(
    episode.alertDefinitionReference,
    paperDefinitionPattern,
    "episode.alertDefinitionReference",
  );
  requirePattern(
    episode.episodeReference,
    paperEpisodePattern,
    "episode.episodeReference",
  );
  if (episode.triggerEvidenceReference === undefined) {
    throw new TypeError(
      "paper boundary episode requires triggerEvidenceReference.",
    );
  }
  requirePattern(
    episode.triggerEvidenceReference,
    paperEvidencePattern,
    "episode.triggerEvidenceReference",
  );
  if (episode.deliveryState === "deferred_rate") {
    throw new TypeError(
      "paper boundary episode does not support deferred_rate state.",
    );
  }
  if (episode.deliveryState === "planned") {
    if (episode.deliveryIntentReference === undefined) {
      throw new TypeError(
        "planned paper boundary episode requires deliveryIntentReference.",
      );
    }
    requirePattern(
      episode.deliveryIntentReference,
      paperDeliveryIntentPattern,
      "episode.deliveryIntentReference",
    );
  }
  return episode;
}

function validateSetupExpiryEpisode(
  episode: BackgroundAlertTriggerEpisode,
): BackgroundAlertTriggerEpisode {
  if (!setupAlertIdPattern.test(episode.alertId)) {
    throw new TypeError("setup expiry episode alertId is invalid.");
  }
  requirePattern(
    episode.alertDefinitionReference,
    setupDefinitionPattern,
    "episode.alertDefinitionReference",
  );
  requirePattern(
    episode.episodeReference,
    setupEpisodePattern,
    "episode.episodeReference",
  );
  if (episode.triggerEvidenceReference === undefined) {
    throw new TypeError(
      "setup expiry episode requires triggerEvidenceReference.",
    );
  }
  requirePattern(
    episode.triggerEvidenceReference,
    setupEvidencePattern,
    "episode.triggerEvidenceReference",
  );
  if (episode.deliveryState === "deferred_rate") {
    throw new TypeError(
      "setup expiry episode does not support deferred_rate state.",
    );
  }
  if (episode.deliveryState === "planned") {
    if (episode.deliveryIntentReference === undefined) {
      throw new TypeError(
        "planned setup expiry episode requires deliveryIntentReference.",
      );
    }
    requirePattern(
      episode.deliveryIntentReference,
      setupDeliveryIntentPattern,
      "episode.deliveryIntentReference",
    );
  }
  return episode;
}

function validateBrokerAttentionEpisode(
  episode: BackgroundAlertTriggerEpisode,
): BackgroundAlertTriggerEpisode {
  if (!brokerAlertIdPattern.test(episode.alertId)) {
    throw new TypeError("broker attention episode alertId is invalid.");
  }
  requirePattern(
    episode.alertDefinitionReference,
    brokerDefinitionPattern,
    "episode.alertDefinitionReference",
  );
  requirePattern(
    episode.episodeReference,
    brokerEpisodePattern,
    "episode.episodeReference",
  );
  if (episode.triggerEvidenceReference === undefined) {
    throw new TypeError(
      "broker attention episode requires triggerEvidenceReference.",
    );
  }
  requirePattern(
    episode.triggerEvidenceReference,
    brokerEvidencePattern,
    "episode.triggerEvidenceReference",
  );
  if (episode.deliveryState === "deferred_rate") {
    throw new TypeError(
      "broker attention episode does not support deferred_rate state.",
    );
  }
  if (episode.deliveryState === "planned") {
    if (episode.deliveryIntentReference === undefined) {
      throw new TypeError(
        "planned broker attention episode requires deliveryIntentReference.",
      );
    }
    requirePattern(
      episode.deliveryIntentReference,
      brokerDeliveryIntentPattern,
      "episode.deliveryIntentReference",
    );
  }
  return episode;
}

function validateFamilyEpisode(
  family: BackgroundAlertNonPriceFamily,
  episode: BackgroundAlertTriggerEpisode,
): BackgroundAlertTriggerEpisode {
  switch (family) {
    case "paper_position_boundary":
      return validatePaperEpisode(episode);
    case "paper_setup_expiry":
      return validateSetupExpiryEpisode(episode);
    case "broker_connection_attention":
      return validateBrokerAttentionEpisode(episode);
    default:
      throw new TypeError("non-price alert family is unsupported.");
  }
}

function assertUnrelatedEpisodesUnchanged(input: {
  readonly family: BackgroundAlertNonPriceFamily;
  readonly previousState: BackgroundAlertEvaluationState;
  readonly nextState: BackgroundAlertEvaluationState;
}): void {
  const previous = input.previousState.episodes
    .filter((episode) => !isFamilyAlertId(input.family, episode.alertId))
    .sort((left, right) => left.alertId.localeCompare(right.alertId));
  const next = input.nextState.episodes
    .filter((episode) => !isFamilyAlertId(input.family, episode.alertId))
    .sort((left, right) => left.alertId.localeCompare(right.alertId));

  if (
    hashCanonical("nivedge-non-price-unrelated-alert-state-v1", previous) !==
    hashCanonical("nivedge-non-price-unrelated-alert-state-v1", next)
  ) {
    throw new TypeError(
      "non-price alert persistence must not modify unrelated alert episodes.",
    );
  }
}

function validatePaperIntent(input: {
  readonly intent: BackgroundAlertTransportIntent;
  readonly accountScopeReference: string;
  readonly nextState: BackgroundAlertEvaluationState;
}): BackgroundAlertTransportIntent {
  const intent = validateBackgroundAlertTransportIntent(input.intent);
  if (intent.accountScopeReference !== input.accountScopeReference) {
    throw new TypeError("paper boundary delivery intent belongs to another account.");
  }
  if (!paperAlertIdPattern.test(intent.alertId)) {
    throw new TypeError("paper boundary delivery intent alertId is invalid.");
  }
  requirePattern(
    intent.deliveryIntentReference,
    paperDeliveryIntentPattern,
    "intent.deliveryIntentReference",
  );
  requirePattern(
    intent.episodeReference,
    paperEpisodePattern,
    "intent.episodeReference",
  );
  requirePattern(
    intent.sourceReference,
    paperEvidencePattern,
    "intent.sourceReference",
  );

  const episode = input.nextState.episodes.find(
    (item) => item.alertId === intent.alertId,
  );
  if (
    episode === undefined ||
    episode.deliveryState !== "planned" ||
    episode.episodeReference !== intent.episodeReference ||
    episode.deliveryIntentReference !== intent.deliveryIntentReference ||
    episode.triggerEvidenceReference !== intent.sourceReference ||
    episode.firstTriggeredAt !== intent.observedAt
  ) {
    throw new TypeError(
      "paper boundary delivery intent does not match its planned episode.",
    );
  }
  return intent;
}

function validateSetupExpiryIntent(input: {
  readonly intent: BackgroundAlertTransportIntent;
  readonly accountScopeReference: string;
  readonly nextState: BackgroundAlertEvaluationState;
}): BackgroundAlertTransportIntent {
  const intent = validateBackgroundAlertTransportIntent(input.intent);
  if (intent.accountScopeReference !== input.accountScopeReference) {
    throw new TypeError("setup expiry delivery intent belongs to another account.");
  }
  if (!setupAlertIdPattern.test(intent.alertId)) {
    throw new TypeError("setup expiry delivery intent alertId is invalid.");
  }
  requirePattern(
    intent.deliveryIntentReference,
    setupDeliveryIntentPattern,
    "intent.deliveryIntentReference",
  );
  requirePattern(
    intent.episodeReference,
    setupEpisodePattern,
    "intent.episodeReference",
  );
  requirePattern(
    intent.sourceReference,
    setupEvidencePattern,
    "intent.sourceReference",
  );

  const episode = input.nextState.episodes.find(
    (item) => item.alertId === intent.alertId,
  );
  if (
    episode === undefined ||
    episode.deliveryState !== "planned" ||
    episode.episodeReference !== intent.episodeReference ||
    episode.deliveryIntentReference !== intent.deliveryIntentReference ||
    episode.triggerEvidenceReference !== intent.sourceReference ||
    episode.firstTriggeredAt !== intent.observedAt
  ) {
    throw new TypeError(
      "setup expiry delivery intent does not match its planned episode.",
    );
  }
  return intent;
}

function validateBrokerAttentionIntent(input: {
  readonly intent: BackgroundAlertTransportIntent;
  readonly accountScopeReference: string;
  readonly nextState: BackgroundAlertEvaluationState;
}): BackgroundAlertTransportIntent {
  const intent = validateBackgroundAlertTransportIntent(input.intent);
  if (intent.accountScopeReference !== input.accountScopeReference) {
    throw new TypeError("broker attention delivery intent belongs to another account.");
  }
  if (!brokerAlertIdPattern.test(intent.alertId)) {
    throw new TypeError("broker attention delivery intent alertId is invalid.");
  }
  requirePattern(
    intent.deliveryIntentReference,
    brokerDeliveryIntentPattern,
    "intent.deliveryIntentReference",
  );
  requirePattern(
    intent.episodeReference,
    brokerEpisodePattern,
    "intent.episodeReference",
  );
  requirePattern(
    intent.sourceReference,
    brokerEvidencePattern,
    "intent.sourceReference",
  );

  const episode = input.nextState.episodes.find(
    (item) => item.alertId === intent.alertId,
  );
  if (
    episode === undefined ||
    episode.deliveryState !== "planned" ||
    episode.episodeReference !== intent.episodeReference ||
    episode.deliveryIntentReference !== intent.deliveryIntentReference ||
    episode.triggerEvidenceReference !== intent.sourceReference ||
    episode.firstTriggeredAt !== intent.observedAt
  ) {
    throw new TypeError(
      "broker attention delivery intent does not match its planned episode.",
    );
  }
  return intent;
}

function validateFamilyIntent(input: {
  readonly family: BackgroundAlertNonPriceFamily;
  readonly intent: BackgroundAlertTransportIntent;
  readonly accountScopeReference: string;
  readonly nextState: BackgroundAlertEvaluationState;
}): BackgroundAlertTransportIntent {
  switch (input.family) {
    case "paper_position_boundary":
      return validatePaperIntent(input);
    case "paper_setup_expiry":
      return validateSetupExpiryIntent(input);
    case "broker_connection_attention":
      return validateBrokerAttentionIntent(input);
    default:
      throw new TypeError("non-price alert family is unsupported.");
  }
}

function familyAuditValidationConfig(
  family: BackgroundAlertNonPriceFamily,
): {
  readonly reasons: Readonly<
    Record<BackgroundAlertEvaluationAuditEnvelope["eventType"], readonly string[]>
  >;
  readonly definitionPattern: RegExp;
  readonly episodePattern: RegExp;
  readonly evidencePattern: RegExp;
  readonly deliveryIntentPattern: RegExp;
} {
  switch (family) {
    case "paper_position_boundary":
      return {
        reasons: paperAuditReasons,
        definitionPattern: paperDefinitionPattern,
        episodePattern: paperEpisodePattern,
        evidencePattern: paperEvidencePattern,
        deliveryIntentPattern: paperDeliveryIntentPattern,
      };
    case "paper_setup_expiry":
      return {
        reasons: setupAuditReasons,
        definitionPattern: setupDefinitionPattern,
        episodePattern: setupEpisodePattern,
        evidencePattern: setupEvidencePattern,
        deliveryIntentPattern: setupDeliveryIntentPattern,
      };
    case "broker_connection_attention":
      return {
        reasons: brokerAuditReasons,
        definitionPattern: brokerDefinitionPattern,
        episodePattern: brokerEpisodePattern,
        evidencePattern: brokerEvidencePattern,
        deliveryIntentPattern: brokerDeliveryIntentPattern,
      };
    default:
      throw new TypeError("non-price alert family is unsupported.");
  }
}

function validateAudit(input: {
  readonly family: BackgroundAlertNonPriceFamily;
  readonly audit: BackgroundAlertEvaluationAuditEnvelope;
  readonly accountScopeReference: string;
  readonly cycleReference: string;
  readonly previousState: BackgroundAlertEvaluationState;
  readonly nextState: BackgroundAlertEvaluationState;
}): BackgroundAlertEvaluationAuditEnvelope {
  const audit = input.audit;
  if (
    audit.auditVersion !== "nivedge-background-alert-audit-v1" ||
    audit.transportExecuted !== false ||
    audit.orderExecutionAllowed !== false
  ) {
    throw new TypeError("non-price alert audit violates safety invariants.");
  }
  if (
    audit.accountScopeReference !== input.accountScopeReference ||
    audit.cycleReference !== input.cycleReference
  ) {
    throw new TypeError(
      "non-price alert audit does not bind the persistence account/cycle.",
    );
  }
  if (!isFamilyAlertId(input.family, audit.alertId)) {
    throw new TypeError("non-price alert audit belongs to another alert family.");
  }
  if (audit.instrumentKey !== undefined) {
    throw new TypeError(
      "non-price alert audit must not carry price-alert instrumentKey.",
    );
  }

  const config = familyAuditValidationConfig(input.family);
  const reasons = config.reasons[audit.eventType];
  if (
    reasons === undefined ||
    audit.decisionReason === undefined ||
    !reasons.includes(audit.decisionReason)
  ) {
    throw new TypeError(
      "non-price alert audit event/reason is not allowed for this family.",
    );
  }

  const recreated = createBackgroundAlertEvaluationAuditEnvelope({
    cycleReference: requireOpaqueReference(
      audit.cycleReference,
      "audit.cycleReference",
    ),
    eventType: audit.eventType,
    occurredAt: requireIso8601Timestamp(
      audit.occurredAt,
      "audit.occurredAt",
    ),
    accountScopeReference: requireOpaqueReference(
      audit.accountScopeReference,
      "audit.accountScopeReference",
    ),
    policyReference: requireOpaqueReference(
      audit.policyReference,
      "audit.policyReference",
    ),
    alertId: audit.alertId,
    ...(audit.alertDefinitionReference === undefined
      ? {}
      : {
          alertDefinitionReference: requirePattern(
            audit.alertDefinitionReference,
            config.definitionPattern,
            "audit.alertDefinitionReference",
          ),
        }),
    ...(audit.episodeReference === undefined
      ? {}
      : {
          episodeReference: requirePattern(
            audit.episodeReference,
            config.episodePattern,
            "audit.episodeReference",
          ),
        }),
    ...(audit.deliveryIntentReference === undefined
      ? {}
      : {
          deliveryIntentReference: requirePattern(
            audit.deliveryIntentReference,
            config.deliveryIntentPattern,
            "audit.deliveryIntentReference",
          ),
        }),
    ...(audit.observationReference === undefined
      ? {}
      : {
          observationReference: requirePattern(
            audit.observationReference,
            config.evidencePattern,
            "audit.observationReference",
          ),
        }),
    decisionReason: audit.decisionReason,
  });

  if (recreated.auditReference !== audit.auditReference) {
    throw new TypeError(
      "non-price alert audit reference does not match its reviewed content.",
    );
  }

  if (audit.episodeReference !== undefined) {
    const candidate =
      input.nextState.episodes.find(
        (item) =>
          item.alertId === audit.alertId &&
          item.episodeReference === audit.episodeReference,
      ) ??
      input.previousState.episodes.find(
        (item) =>
          item.alertId === audit.alertId &&
          item.episodeReference === audit.episodeReference,
      );
    if (candidate === undefined) {
      throw new TypeError(
        "non-price alert audit episode is absent from transition state.",
      );
    }
  }

  return recreated;
}

export function createBackgroundAlertNonPricePersistenceCommand(input: {
  readonly family: BackgroundAlertNonPriceFamily;
  readonly cycleReference: string;
  readonly occurredAt: string;
  readonly previousState: BackgroundAlertEvaluationState;
  readonly result: BackgroundAlertNonPriceEvaluationResult;
}): BackgroundAlertNonPricePersistenceCommand {
  const family = requireFamily(input.family);
  const cycleReference = requireOpaqueReference(
    input.cycleReference,
    "cycleReference",
  );
  const occurredAt = requireIso8601Timestamp(input.occurredAt, "occurredAt");
  const previousState = validateBackgroundAlertEvaluationState(
    input.previousState,
  );
  const nextState = validateBackgroundAlertEvaluationState(input.result.state);
  const accountScopeReference = requireOpaqueReference(
    previousState.accountScopeReference,
    "previousState.accountScopeReference",
  );
  if (nextState.accountScopeReference !== accountScopeReference) {
    throw new TypeError(
      "previous and next non-price alert states bind different accounts.",
    );
  }

  assertUnrelatedEpisodesUnchanged({
    family,
    previousState,
    nextState,
  });
  for (const episode of previousState.episodes) {
    if (isFamilyAlertId(family, episode.alertId)) {
      validateFamilyEpisode(family, episode);
    }
  }
  for (const episode of nextState.episodes) {
    if (isFamilyAlertId(family, episode.alertId)) {
      validateFamilyEpisode(family, episode);
    }
  }

  if (input.result.deliveryIntents.length > maxDeliveryIntentsPerCycle) {
    throw new RangeError(
      "non-price alert persistence exceeds its delivery-intent cycle limit.",
    );
  }
  if (input.result.audit.length > maxAuditEnvelopesPerCycle) {
    throw new RangeError(
      "non-price alert persistence exceeds its audit-envelope cycle limit.",
    );
  }

  const deliveryIntentReferences = new Set<string>();
  const deliveryIntents = input.result.deliveryIntents.map((rawIntent) => {
    const intent = validateFamilyIntent({
      family,
      intent: rawIntent,
      accountScopeReference,
      nextState,
    });
    if (deliveryIntentReferences.has(intent.deliveryIntentReference)) {
      throw new TypeError(
        "non-price alert persistence contains duplicate delivery-intent references.",
      );
    }
    deliveryIntentReferences.add(intent.deliveryIntentReference);
    return intent;
  });

  const auditReferences = new Set<string>();
  const audit = input.result.audit.map((rawAudit) => {
    const normalized = validateAudit({
      family,
      audit: rawAudit,
      accountScopeReference,
      cycleReference,
      previousState,
      nextState,
    });
    if (auditReferences.has(normalized.auditReference)) {
      throw new TypeError(
        "non-price alert persistence contains duplicate audit references.",
      );
    }
    auditReferences.add(normalized.auditReference);
    return normalized;
  });

  const plannedAuditIntentReferences = new Set(
    audit
      .filter((envelope) => envelope.eventType === "alert_delivery_planned")
      .map((envelope) => {
        if (envelope.deliveryIntentReference === undefined) {
          throw new TypeError(
            "planned non-price alert audit requires deliveryIntentReference.",
          );
        }
        return envelope.deliveryIntentReference;
      }),
  );
  for (const intent of deliveryIntents) {
    if (!plannedAuditIntentReferences.has(intent.deliveryIntentReference)) {
      throw new TypeError(
        "non-price delivery intent is missing its planned-delivery audit.",
      );
    }
  }
  for (const deliveryIntentReference of plannedAuditIntentReferences) {
    if (!deliveryIntentReferences.has(deliveryIntentReference)) {
      throw new TypeError(
        "planned non-price alert audit does not match a new delivery intent.",
      );
    }
  }

  const occurredAtMs = iso8601TimestampMs(occurredAt, "occurredAt");
  for (const intent of deliveryIntents) {
    if (
      iso8601TimestampMs(intent.evaluatedAt, "intent.evaluatedAt") >
      occurredAtMs
    ) {
      throw new TypeError(
        "non-price persistence cannot precede delivery-intent evaluation.",
      );
    }
  }
  for (const envelope of audit) {
    if (
      iso8601TimestampMs(envelope.occurredAt, "audit.occurredAt") >
      occurredAtMs
    ) {
      throw new TypeError(
        "non-price persistence cannot precede audit evidence.",
      );
    }
  }

  const previousStateSnapshotReference =
    backgroundAlertEvaluationStateSnapshotReference(previousState);
  const commandReference =
    `nivedge-background-alert-non-price-persistence-command-v1:${hashCanonical(
      "nivedge-background-alert-non-price-persistence-command-v1",
      {
        family,
        accountScopeReference,
        cycleReference,
        occurredAt,
        previousStateSnapshotReference,
        nextState,
        deliveryIntents,
        audit,
      },
    )}`;

  const receipt: BackgroundAlertNonPricePersistenceCommandReceipt =
    Object.freeze({
      receiptVersion:
        "nivedge-background-alert-non-price-persistence-receipt-v1" as const,
      commandReference,
      family,
      accountScopeReference,
      cycleReference,
      occurredAt,
    });

  const preconditions: BackgroundAlertNonPricePersistencePrecondition[] = [
    Object.freeze({
      kind: "command_receipt_absent" as const,
      commandReference,
    }),
    Object.freeze({
      kind: "evaluation_state_matches" as const,
      accountScopeReference,
      expectedSnapshotReference: previousStateSnapshotReference,
    }),
    ...deliveryIntents.map((intent) =>
      Object.freeze({
        kind: "delivery_intent_reference_absent" as const,
        family,
        accountScopeReference,
        deliveryIntentReference: intent.deliveryIntentReference,
      }),
    ),
    ...audit.map((envelope) =>
      Object.freeze({
        kind: "audit_reference_absent" as const,
        auditReference: envelope.auditReference,
      }),
    ),
  ];

  const writes: BackgroundAlertNonPricePersistenceWrite[] = [
    Object.freeze({
      kind: "replace_evaluation_state" as const,
      state: nextState,
    }),
    ...deliveryIntents.map((intent) =>
      Object.freeze({
        kind: "insert_delivery_intent" as const,
        family,
        intent,
      }),
    ),
    ...audit.map((envelope) =>
      Object.freeze({
        kind: "append_evaluation_audit" as const,
        family,
        audit: envelope,
      }),
    ),
    Object.freeze({
      kind: "record_command_receipt" as const,
      receipt,
    }),
  ];

  return Object.freeze({
    commandVersion:
      "nivedge-background-alert-non-price-persistence-command-v1" as const,
    commandReference,
    family,
    accountScopeReference,
    cycleReference,
    occurredAt,
    atomicity: "all_or_nothing" as const,
    retrySemantics: "receipt_idempotent" as const,
    conflictSemantics: "reload_and_recompute" as const,
    preconditions: Object.freeze(preconditions),
    writes: Object.freeze(writes),
    databaseExecutedByContract: false as const,
    transportExecutedByContract: false as const,
    orderExecutionAllowed: false as const,
  });
}
