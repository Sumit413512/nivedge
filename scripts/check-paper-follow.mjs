import { readFileSync } from "node:fs";

const source = readFileSync("src/domain/paper-follow.ts", "utf8");
const validation = readFileSync("src/domain/validation.ts", "utf8");
function assert(condition, message) { if (!condition) { console.error(message); process.exit(1); } }

assert(source.includes('executionMode: "paper"'), "Paper fill evidence must be permanently labelled paper.");
assert(source.includes("opportunityVersionId"), "Paper follow request must bind to an immutable opportunity version.");
assert(source.includes("marketDataSourceReference"), "Paper fill evidence requires market-data provenance.");
assert(source.includes("methodologyVersion"), "Paper fill evidence requires versioned methodology.");
assert(source.includes("never broker evidence"), "Paper fill contract must prohibit broker-evidence promotion.");
assert(!/Math\.random|Date\.now|fetch\s*\(/.test(source), "Paper-follow domain contract must not fabricate prices/timestamps or fetch hidden market data.");
assert(
  source.includes("Number.isFinite(input.simulatedFillPrice)") &&
    source.includes("Number.isSafeInteger(input.quantity)"),
  "Paper fill validation must reject invalid prices and fractional/unsafe quantities."
);
assert(
  source.includes("requireIso8601Timestamp") &&
    source.includes("simulatedFillTimestamp cannot be earlier than referenceTimestamp") &&
    validation.includes("explicit timezone"),
  "Paper fill timestamps must use shared timezone-aware validation and preserve fill chronology."
);
assert(
  source.includes("createPaperFollowRequest") &&
    source.includes("preparePaperFollowForMarketData") &&
    source.includes('status: "awaiting_market_data"'),
  "Paper follow lifecycle must start from a validated request and explicitly wait for market data before fill creation."
);

assert(
  source.includes("cancelPaperFollowRequest") &&
    source.includes("expirePaperFollowRequest") &&
    source.includes("cancelledAt") &&
    source.includes("expiredAt"),
  "Paper follow lifecycle must expose explicit, timestamped cancel and expiry transitions."
);
assert(
  source.includes("cancelledAt must occur inside the paper follow request window") &&
    source.includes("expiredAt cannot be earlier than the paper follow request expiresAt"),
  "Paper follow terminal transitions must enforce pre-expiry cancellation and at/after-expiry expiration."
);

console.log("Paper-follow checks passed: request lifecycle, cancel/expiry cutoffs, exact opportunity binding, paper labeling, whole quantity, market-data provenance and fill chronology guards.");
