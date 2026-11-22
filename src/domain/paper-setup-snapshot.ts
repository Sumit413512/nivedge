import {
  createCanonicalInstrumentRef,
  type CanonicalInstrumentRef
} from "./broker";
import {
  executionModes,
  type ExecutionMode
} from "./evidence";
import {
  iso8601TimestampMs,
  requireIso8601Timestamp,
  requireNonEmptyText
} from "./validation";

export const paperSetupSnapshotVersions = [
  "paper-setup-snapshot-v1",
  "paper-setup-snapshot-v2"
] as const;

export type PaperSetupSnapshotVersion =
  (typeof paperSetupSnapshotVersions)[number];

export type PaperSetupDirection = "long" | "short";

export interface PaperSetupSourceSnapshot {
  readonly expertProfileId: string;
  readonly displayName: string;
  readonly organizationName: string;
  readonly legalName: string;
  readonly registrationType: string;
  readonly registrationNumber: string;
  readonly registrationStatus: string;
  readonly publicationPermission: string;
  readonly sourceLabel?: string;
}

export interface DevelopmentPublicationPaperSource {
  readonly developmentExpertApplicationId: string;
  readonly displayName: string;
  readonly publicationPermission: "development-paper-only";
  readonly sourceLabel: string;
}

export interface PaperSetupEvidenceSnapshot {
  readonly evidenceId: string;
  readonly evidencedRecords: number;
  readonly eligibleRecords: number;
  readonly coverageRatio: number;
  readonly methodologyVersion?: string;
  readonly calculatedAt?: string;
}

export interface PaperSetupSnapshot {
  readonly snapshotVersion: PaperSetupSnapshotVersion;
  readonly opportunityId: string;
  readonly opportunityVersionId: string;
  readonly opportunityVersionNumber: number;
  readonly instrument: CanonicalInstrumentRef;
  readonly direction: PaperSetupDirection;
  readonly executionMode: ExecutionMode;
  readonly publishedAt?: string;
  readonly validUntil?: string;
  readonly source: PaperSetupSourceSnapshot | DevelopmentPublicationPaperSource;
  readonly evidence?: PaperSetupEvidenceSnapshot;
  readonly capturedAt: string;
}

function requirePositiveSafeInteger(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new TypeError(
      `${name} must be a positive safe integer.`
    );
  }
  return value;
}

function requireNonNegativeSafeInteger(
  value: number,
  name: string
): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(
      `${name} must be a non-negative safe integer.`
    );
  }
  return value;
}

function requireCoverageRatio(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new TypeError(
      "evidence.coverageRatio must be between 0 and 1."
    );
  }
  return value;
}

function normalizeOptionalTimestamp(
  value: string | undefined,
  name: string
): string | undefined {
  return value === undefined
    ? undefined
    : requireIso8601Timestamp(value, name);
}

function normalizeSource(
  input: PaperSetupSnapshot["source"],
  version: PaperSetupSnapshotVersion,
): PaperSetupSnapshot["source"] {
  if (version === "paper-setup-snapshot-v2") {
    if (!("developmentExpertApplicationId" in input) || "expertProfileId" in input ||
        typeof input.developmentExpertApplicationId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.developmentExpertApplicationId) ||
        input.publicationPermission !== "development-paper-only") {
      throw new TypeError("A development publication requires its own paper source identity.");
    }
    return Object.freeze({
      developmentExpertApplicationId: requireNonEmptyText(input.developmentExpertApplicationId, "source.developmentExpertApplicationId"),
      displayName: requireNonEmptyText(input.displayName, "source.displayName"),
      publicationPermission: input.publicationPermission,
      sourceLabel: requireNonEmptyText(input.sourceLabel, "source.sourceLabel"),
    });
  }
  if (!("expertProfileId" in input) || "developmentExpertApplicationId" in input) {
    throw new TypeError("A paper profile source requires its own expert profile identity.");
  }
  const sourceLabel =
    input.sourceLabel === undefined
      ? undefined
      : requireNonEmptyText(
          input.sourceLabel,
          "source.sourceLabel"
        );

  return Object.freeze({
    expertProfileId: requireNonEmptyText(
      input.expertProfileId,
      "source.expertProfileId"
    ),
    displayName: requireNonEmptyText(
      input.displayName,
      "source.displayName"
    ),
    organizationName: requireNonEmptyText(
      input.organizationName,
      "source.organizationName"
    ),
    legalName: requireNonEmptyText(
      input.legalName,
      "source.legalName"
    ),
    registrationType: requireNonEmptyText(
      input.registrationType,
      "source.registrationType"
    ),
    registrationNumber: requireNonEmptyText(
      input.registrationNumber,
      "source.registrationNumber"
    ),
    registrationStatus: requireNonEmptyText(
      input.registrationStatus,
      "source.registrationStatus"
    ),
    publicationPermission: requireNonEmptyText(
      input.publicationPermission,
      "source.publicationPermission"
    ),
    ...(sourceLabel === undefined ? {} : { sourceLabel })
  });
}

function normalizeEvidence(
  input: PaperSetupEvidenceSnapshot
): PaperSetupEvidenceSnapshot {
  const evidencedRecords = requireNonNegativeSafeInteger(
    input.evidencedRecords,
    "evidence.evidencedRecords"
  );
  const eligibleRecords = requireNonNegativeSafeInteger(
    input.eligibleRecords,
    "evidence.eligibleRecords"
  );

  if (evidencedRecords > eligibleRecords) {
    throw new TypeError(
      "evidence.evidencedRecords cannot exceed evidence.eligibleRecords."
    );
  }

  const expectedCoverageRatio =
    eligibleRecords === 0
      ? 0
      : evidencedRecords / eligibleRecords;
  const coverageRatio = requireCoverageRatio(
    input.coverageRatio
  );

  const tolerance =
    Number.EPSILON *
    Math.max(1, Math.abs(expectedCoverageRatio)) *
    32;
  if (
    Math.abs(coverageRatio - expectedCoverageRatio) >
    tolerance
  ) {
    throw new TypeError(
      "evidence.coverageRatio must match evidencedRecords / eligibleRecords."
    );
  }

  const methodologyVersion =
    input.methodologyVersion === undefined
      ? undefined
      : requireNonEmptyText(
          input.methodologyVersion,
          "evidence.methodologyVersion"
        );
  const calculatedAt = normalizeOptionalTimestamp(
    input.calculatedAt,
    "evidence.calculatedAt"
  );

  return Object.freeze({
    evidenceId: requireNonEmptyText(
      input.evidenceId,
      "evidence.evidenceId"
    ),
    evidencedRecords,
    eligibleRecords,
    coverageRatio: expectedCoverageRatio,
    ...(methodologyVersion === undefined
      ? {}
      : { methodologyVersion }),
    ...(calculatedAt === undefined ? {} : { calculatedAt })
  });
}

function sameInstrument(
  left: CanonicalInstrumentRef,
  right: CanonicalInstrumentRef
): boolean {
  return (
    left.market === right.market &&
    left.symbol === right.symbol &&
    left.instrumentId === right.instrumentId &&
    left.brokerInstrumentId ===
      right.brokerInstrumentId
  );
}

export function createPaperSetupSnapshot(
  input: PaperSetupSnapshot
): PaperSetupSnapshot {
  if (
    !(paperSetupSnapshotVersions as readonly string[]).includes(
      input.snapshotVersion
    )
  ) {
    throw new TypeError(
      "snapshotVersion is not supported."
    );
  }
  if (
    input.direction !== "long" &&
    input.direction !== "short"
  ) {
    throw new TypeError(
      "Paper setup snapshot direction must be long or short."
    );
  }
  if (
    !(executionModes as readonly string[]).includes(
      input.executionMode
    )
  ) {
    throw new TypeError(
      "Paper setup snapshot executionMode is not supported."
    );
  }

  if (input.snapshotVersion === "paper-setup-snapshot-v2" && (
    input.executionMode !== "paper" || input.publishedAt === undefined ||
    (input.instrument.market !== "NSE" && input.instrument.market !== "BSE") ||
    input.instrument.instrumentId !== `${input.instrument.market}:${input.instrument.symbol}`
  )) {
    throw new TypeError("Development paper snapshot requires a published equity setup.");
  }

  const capturedAt = requireIso8601Timestamp(
    input.capturedAt,
    "capturedAt"
  );
  const publishedAt = normalizeOptionalTimestamp(
    input.publishedAt,
    "publishedAt"
  );
  const validUntil = normalizeOptionalTimestamp(
    input.validUntil,
    "validUntil"
  );

  if (
    publishedAt !== undefined &&
    iso8601TimestampMs(capturedAt, "capturedAt") <
      iso8601TimestampMs(publishedAt, "publishedAt")
  ) {
    throw new TypeError(
      "capturedAt cannot be earlier than publishedAt."
    );
  }
  if (
    validUntil !== undefined &&
    iso8601TimestampMs(capturedAt, "capturedAt") >=
      iso8601TimestampMs(validUntil, "validUntil")
  ) {
    throw new TypeError(
      "capturedAt must be earlier than validUntil."
    );
  }
  if (
    publishedAt !== undefined &&
    validUntil !== undefined &&
    iso8601TimestampMs(validUntil, "validUntil") <=
      iso8601TimestampMs(publishedAt, "publishedAt")
  ) {
    throw new TypeError(
      "validUntil must be later than publishedAt."
    );
  }

  const evidence =
    input.evidence === undefined
      ? undefined
      : normalizeEvidence(input.evidence);

  if (
    evidence?.calculatedAt !== undefined &&
    iso8601TimestampMs(
      evidence.calculatedAt,
      "evidence.calculatedAt"
    ) >
      iso8601TimestampMs(capturedAt, "capturedAt")
  ) {
    throw new TypeError(
      "evidence.calculatedAt cannot be later than capturedAt."
    );
  }

  return Object.freeze({
    snapshotVersion: input.snapshotVersion,
    opportunityId: requireNonEmptyText(
      input.opportunityId,
      "opportunityId"
    ),
    opportunityVersionId: requireNonEmptyText(
      input.opportunityVersionId,
      "opportunityVersionId"
    ),
    opportunityVersionNumber: requirePositiveSafeInteger(
      input.opportunityVersionNumber,
      "opportunityVersionNumber"
    ),
    instrument: Object.freeze(
      createCanonicalInstrumentRef(input.instrument)
    ),
    direction: input.direction,
    executionMode: input.executionMode,
    ...(publishedAt === undefined ? {} : { publishedAt }),
    ...(validUntil === undefined ? {} : { validUntil }),
    source: normalizeSource(input.source, input.snapshotVersion),
    ...(evidence === undefined ? {} : { evidence }),
    capturedAt
  });
}

export function samePaperSetupSnapshot(
  leftInput: PaperSetupSnapshot | undefined,
  rightInput: PaperSetupSnapshot | undefined
): boolean {
  if (leftInput === undefined || rightInput === undefined) {
    return leftInput === rightInput;
  }

  const left = createPaperSetupSnapshot(leftInput);
  const right = createPaperSetupSnapshot(rightInput);

  return (
    left.snapshotVersion === right.snapshotVersion &&
    left.opportunityId === right.opportunityId &&
    left.opportunityVersionId === right.opportunityVersionId &&
    left.opportunityVersionNumber ===
      right.opportunityVersionNumber &&
    sameInstrument(left.instrument, right.instrument) &&
    left.direction === right.direction &&
    left.executionMode === right.executionMode &&
    left.publishedAt === right.publishedAt &&
    left.validUntil === right.validUntil &&
    left.capturedAt === right.capturedAt &&
    // Normalization fixes the key order and omits absent optional fields.
    JSON.stringify(left.source) === JSON.stringify(right.source) &&
    left.evidence?.evidenceId === right.evidence?.evidenceId &&
    left.evidence?.evidencedRecords ===
      right.evidence?.evidencedRecords &&
    left.evidence?.eligibleRecords ===
      right.evidence?.eligibleRecords &&
    left.evidence?.coverageRatio ===
      right.evidence?.coverageRatio &&
    left.evidence?.methodologyVersion ===
      right.evidence?.methodologyVersion &&
    left.evidence?.calculatedAt ===
      right.evidence?.calculatedAt
  );
}
