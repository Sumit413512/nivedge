import {
  brokerDerivativeReviewPresetLimit,
  parseBrokerDerivativeReviewPreset,
  readBrokerDerivativeReviewPresets,
  replaceBrokerDerivativeReviewPresets,
  type BrokerDerivativeReviewPreset
} from "./broker-derivative-review-presets";

export const brokerDerivativeReviewPresetBackupFormat =
  "nivedge-broker-derivative-review-presets-backup";
export const brokerDerivativeReviewPresetBackupVersion = 1;
export const brokerDerivativeReviewPresetBackupByteLimit = 128_000;

export interface BrokerDerivativeReviewPresetBackup {
  readonly format: typeof brokerDerivativeReviewPresetBackupFormat;
  readonly version: typeof brokerDerivativeReviewPresetBackupVersion;
  readonly exportedAt: string;
  readonly presets: readonly BrokerDerivativeReviewPreset[];
}

export interface BrokerDerivativeReviewPresetImportResult {
  readonly addedPresets: number;
  readonly unchangedPresets: number;
  readonly presets: BrokerDerivativeReviewPreset[];
}

function byteLength(value: string) {
  return new TextEncoder().encode(value).byteLength;
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function parseBackup(serialized: string): BrokerDerivativeReviewPresetBackup {
  if (typeof serialized !== "string" ||
      byteLength(serialized) > brokerDerivativeReviewPresetBackupByteLimit) {
    throw new RangeError("Derivative saved-view backup is outside the supported size limit.");
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(serialized);
  } catch {
    throw new TypeError("Derivative saved-view backup is not valid JSON.");
  }

  if (!decoded || typeof decoded !== "object" || Array.isArray(decoded)) {
    throw new TypeError("Derivative saved-view backup must be a JSON object.");
  }
  const raw = decoded as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "exportedAt,format,presets,version" ||
      raw.format !== brokerDerivativeReviewPresetBackupFormat ||
      raw.version !== brokerDerivativeReviewPresetBackupVersion ||
      !validTimestamp(raw.exportedAt) ||
      !Array.isArray(raw.presets) ||
      raw.presets.length > brokerDerivativeReviewPresetLimit) {
    throw new TypeError("Derivative saved-view backup format is not supported.");
  }

  const parsed = raw.presets.map(parseBrokerDerivativeReviewPreset);
  if (parsed.some(item => item === null)) {
    throw new TypeError("Derivative saved-view backup contains an invalid record.");
  }
  const presets = parsed as BrokerDerivativeReviewPreset[];
  if (new Set(presets.map(item => item.id)).size !== presets.length) {
    throw new TypeError("Derivative saved-view backup contains duplicate identities.");
  }

  return Object.freeze({
    format: brokerDerivativeReviewPresetBackupFormat,
    version: brokerDerivativeReviewPresetBackupVersion,
    exportedAt: new Date(raw.exportedAt).toISOString(),
    presets: Object.freeze(presets)
  });
}

function samePreset(
  left: BrokerDerivativeReviewPreset,
  right: BrokerDerivativeReviewPreset
) {
  return left.name === right.name &&
    left.createdAt === right.createdAt &&
    JSON.stringify(left.filter) === JSON.stringify(right.filter);
}

export function createBrokerDerivativeReviewPresetBackup(
  nowMs = Date.now()
): string {
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new RangeError("Derivative saved-view backup time is invalid.");
  }
  const backup: BrokerDerivativeReviewPresetBackup = Object.freeze({
    format: brokerDerivativeReviewPresetBackupFormat,
    version: brokerDerivativeReviewPresetBackupVersion,
    exportedAt: new Date(nowMs).toISOString(),
    presets: Object.freeze(readBrokerDerivativeReviewPresets())
  });
  const serialized = JSON.stringify(backup, null, 2);
  if (byteLength(serialized) > brokerDerivativeReviewPresetBackupByteLimit) {
    throw new RangeError("Derivative saved-view backup is outside the supported size limit.");
  }
  return serialized;
}

export function importBrokerDerivativeReviewPresetBackup(
  serialized: string
): BrokerDerivativeReviewPresetImportResult {
  const backup = parseBackup(serialized);
  const current = readBrokerDerivativeReviewPresets();
  const byId = new Map(current.map(item => [item.id, item] as const));
  let addedPresets = 0;
  let unchangedPresets = 0;

  for (const incoming of backup.presets) {
    const prior = byId.get(incoming.id);
    if (!prior) {
      byId.set(incoming.id, incoming);
      addedPresets += 1;
      continue;
    }
    if (!samePreset(prior, incoming)) {
      throw new TypeError(
        "Derivative saved-view backup conflicts with an existing saved-view identity."
      );
    }
    unchangedPresets += 1;
  }

  const merged = [...byId.values()];
  if (merged.length > brokerDerivativeReviewPresetLimit) {
    throw new RangeError("Restored derivative saved views exceed the supported capacity.");
  }
  const presets = replaceBrokerDerivativeReviewPresets(merged);
  return { addedPresets, unchangedPresets, presets };
}
