import {
  parseBrokerDerivativeReviewFilter,
  type BrokerDerivativeReviewFilter
} from "./broker-derivative-review-filter";

export interface BrokerDerivativeReviewPreset {
  readonly id: string;
  readonly name: string;
  readonly filter: BrokerDerivativeReviewFilter;
  readonly createdAt: string;
}

const storageKey = "nivedge.broker-derivative-review-presets.v1";
const storageByteLimit = 64_000;
const nameByteLimit = 160;
export const brokerDerivativeReviewPresetLimit = 12;
export const brokerDerivativeReviewPresetNameCharacterLimit = 48;

function validId(value: unknown): value is string {
  return typeof value === "string" &&
    /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function validTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 64 &&
    /(Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function normalizeName(value: unknown) {
  if (typeof value !== "string") {
    throw new TypeError("Derivative review saved-view name must be text.");
  }
  const name = value.trim();
  if (!name ||
      Array.from(name).length > brokerDerivativeReviewPresetNameCharacterLimit ||
      new TextEncoder().encode(name).byteLength > nameByteLimit ||
      /[\u0000-\u001F\u007F]/.test(name)) {
    throw new RangeError("Derivative review saved-view name is outside supported limits.");
  }
  return name;
}

function structuralFilter(value: unknown): BrokerDerivativeReviewFilter {
  const parsed = parseBrokerDerivativeReviewFilter(value);
  return parseBrokerDerivativeReviewFilter({
    ...parsed,
    query: ""
  });
}

export function parseBrokerDerivativeReviewPreset(
  value: unknown
): BrokerDerivativeReviewPreset | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).sort().join(",") !== "createdAt,filter,id,name" ||
      !validId(raw.id) ||
      !validTimestamp(raw.createdAt)) {
    return null;
  }

  let name: string;
  let filter: BrokerDerivativeReviewFilter;
  try {
    name = normalizeName(raw.name);
    filter = parseBrokerDerivativeReviewFilter(raw.filter);
  } catch {
    return null;
  }
  if (filter.query !== "") return null;

  return Object.freeze({
    id: raw.id,
    name,
    filter,
    createdAt: new Date(raw.createdAt).toISOString()
  });
}

export function readBrokerDerivativeReviewPresets(): BrokerDerivativeReviewPreset[] {
  const raw = localStorage.getItem(storageKey);
  if (!raw || new TextEncoder().encode(raw).byteLength > storageByteLimit) return [];

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(decoded) || decoded.length > brokerDerivativeReviewPresetLimit) {
    return [];
  }

  const parsed = decoded.map(parseBrokerDerivativeReviewPreset);
  if (parsed.some(item => item === null)) return [];
  const presets = parsed as BrokerDerivativeReviewPreset[];
  if (new Set(presets.map(item => item.id)).size !== presets.length) return [];

  return [...presets].sort(
    (left, right) =>
      Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
      left.id.localeCompare(right.id)
  );
}

function writePresets(presets: readonly BrokerDerivativeReviewPreset[]) {
  if (presets.length > brokerDerivativeReviewPresetLimit) {
    throw new RangeError("Derivative review saved-view capacity reached.");
  }
  const encoded = JSON.stringify(presets);
  if (new TextEncoder().encode(encoded).byteLength > storageByteLimit) {
    throw new RangeError("Derivative review saved-view storage limit reached.");
  }
  localStorage.setItem(storageKey, encoded);
}

export function replaceBrokerDerivativeReviewPresets(
  presetsInput: readonly unknown[]
): BrokerDerivativeReviewPreset[] {
  if (!Array.isArray(presetsInput) ||
      presetsInput.length > brokerDerivativeReviewPresetLimit) {
    throw new RangeError("Derivative review saved-view capacity reached.");
  }

  const parsed = presetsInput.map(parseBrokerDerivativeReviewPreset);
  if (parsed.some(item => item === null)) {
    throw new TypeError("Derivative review saved-view set contains an invalid record.");
  }

  const presets = parsed as BrokerDerivativeReviewPreset[];
  if (new Set(presets.map(item => item.id)).size !== presets.length) {
    throw new TypeError("Derivative review saved-view set contains duplicate identities.");
  }

  const sorted = [...presets].sort(
    (left, right) =>
      Date.parse(right.createdAt) - Date.parse(left.createdAt) ||
      left.id.localeCompare(right.id)
  );
  writePresets(sorted);
  return sorted;
}

export function createBrokerDerivativeReviewPreset(
  idInput: string,
  nameInput: string,
  filterInput: BrokerDerivativeReviewFilter,
  nowMs = Date.now()
): {
  readonly status: "created" | "already_saved";
  readonly preset: BrokerDerivativeReviewPreset;
  readonly presets: BrokerDerivativeReviewPreset[];
} {
  if (!validId(idInput)) {
    throw new TypeError("Derivative review saved-view identity is invalid.");
  }
  const name = normalizeName(nameInput);
  const filter = structuralFilter(filterInput);
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new RangeError("Derivative review saved-view time is invalid.");
  }

  const existing = readBrokerDerivativeReviewPresets();
  const prior = existing.find(item => item.id === idInput);
  if (prior) {
    if (prior.name !== name ||
        JSON.stringify(prior.filter) !== JSON.stringify(filter)) {
      throw new TypeError(
        "Derivative review saved-view identity already exists with different content."
      );
    }
    return { status: "already_saved", preset: prior, presets: existing };
  }
  if (existing.length >= brokerDerivativeReviewPresetLimit) {
    throw new RangeError("Derivative review saved-view capacity reached.");
  }

  const preset: BrokerDerivativeReviewPreset = Object.freeze({
    id: idInput,
    name,
    filter,
    createdAt: new Date(nowMs).toISOString()
  });
  const presets = [preset, ...existing];
  writePresets(presets);
  return { status: "created", preset, presets };
}

export function removeBrokerDerivativeReviewPreset(
  idInput: string
): {
  readonly status: "removed" | "not_found";
  readonly presets: BrokerDerivativeReviewPreset[];
} {
  if (!validId(idInput)) {
    throw new TypeError("Derivative review saved-view identity is invalid.");
  }
  const existing = readBrokerDerivativeReviewPresets();
  if (!existing.some(item => item.id === idInput)) {
    return { status: "not_found", presets: existing };
  }
  const presets = existing.filter(item => item.id !== idInput);
  writePresets(presets);
  return { status: "removed", presets };
}
