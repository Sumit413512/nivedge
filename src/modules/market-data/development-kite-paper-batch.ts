import { createCanonicalInstrumentRef } from "../../domain/broker";
import {
  ingestApprovedKitePaperQuote, kitePaperProviderReference,
  type KitePaperInstrument, type PaperQuoteIngestionPayload,
} from "./kite-paper-quote";
import type { MarketQuoteProvider } from "./provider";

export interface DevelopmentQuoteDatabase {
  readonly projectRef: string;
  query(statement: string, parameters: readonly string[]): Promise<readonly Record<string, unknown>[]>;
}

export interface DevelopmentKiteQuoteJob {
  readonly userId: string;
  readonly requestId: string;
  readonly approvalId: string;
  readonly phase: "entry" | "exit";
  readonly mapping: KitePaperInstrument;
}

type QuoteStatus = Awaited<ReturnType<typeof ingestApprovedKitePaperQuote>>;
type JobResult =
  | { readonly requestId: string; readonly status: QuoteStatus | "failed" }
  | { readonly requestId: string; readonly status: "write_unconfirmed" | "write_reconciled"; readonly quoteId: string };
const scopeId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const batchLimit = 16;

const eligiblePlan = `
from private.development_paper_feed_approvals approval
join private.development_paper_records plan on plan.user_id = approval.user_id
join private.development_paper_access access on access.user_id = approval.user_id
join auth.users actor on actor.id = approval.user_id
where approval.id = $1::uuid and plan.user_id = $2::uuid and plan.request_id = $3::uuid
  and approval.provider_reference = 'kite-connect' and approval.evidence_kind = 'licensed'
  and approval.enabled and approval.valid_until > clock_timestamp()
  and access.expires_at > clock_timestamp()
  and actor.is_anonymous is not true and actor.raw_app_meta_data->'nivedge_development' = 'true'::jsonb
  and (actor.banned_until is null or actor.banned_until <= clock_timestamp())
  and approval.instrument = $5::jsonb and plan.request#>'{orderDraft,instrument}' = approval.instrument
  and (($4::text = 'entry' and plan.request->>'status' = 'awaiting_market_data'
        and plan.position is null and (plan.request->>'expiresAt')::timestamptz > clock_timestamp())
    or ($4::text = 'exit' and plan.request->>'status' = 'active' and plan.position->>'status' = 'open'))
`;

const readApproval = `
select to_char(approval.valid_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "validUntil"
${eligiblePlan}
`;

const writeQuote = `
with eligible as materialized (
  select approval.id
  ${eligiblePlan}
  for share of approval
)
select private.ingest_development_paper_quote($6::jsonb) as result from eligible
`;

// Read-only receipt recovery; intentionally independent of current plan state or feed
// expiry. It answers only whether this exact historical observation was recorded.
// A missing row is NOT proof of rollback: the original write may still be running.
const readReceipt = `
select q.id::text as "quoteId",
  coalesce(q.ingestion_fingerprint = encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex'),false) as "matches"
from private.development_paper_quotes q
where q.id = ($1::jsonb->>'id')::uuid
  and q.user_id = ($1::jsonb->>'userId')::uuid
  and q.request_id = ($1::jsonb->>'requestId')::uuid
  and q.ingestion_approval_id = ($1::jsonb->>'approvalId')::uuid
  and q.phase = $1::jsonb->>'phase'
  and q.instrument = $1::jsonb->'instrument'
  and q.source_reference = 'kite-connect' and q.evidence_kind = 'licensed'
`;

async function reconcileExactReceipt(database: DevelopmentQuoteDatabase, payload: string, quoteId: string): Promise<boolean> {
  try {
    const rows = await database.query(readReceipt, [payload]);
    return Array.isArray(rows) && rows.length === 1 && rows[0]?.quoteId === quoteId && rows[0]?.matches === true;
  } catch { return false; }
}

/** For a trusted development worker. The SQL connection and provider resolver stay outside the browser. */
export async function runDevelopmentKiteQuoteBatch(
  jobs: readonly DevelopmentKiteQuoteJob[],
  database: DevelopmentQuoteDatabase,
  resolveProvider: (mapping: KitePaperInstrument) => MarketQuoteProvider,
  now: () => Date = () => new Date(),
  options: { readonly concurrency?: number } = {},
): Promise<readonly JobResult[]> {
  if (database.projectRef !== "pnnnujpxugsuiqmcatcz") throw new Error("The dedicated development database is required.");
  if (!Array.isArray(jobs)) throw new TypeError("A quote batch must be an array.");
  if (jobs.length > batchLimit) throw new RangeError("A quote batch may contain at most 16 jobs.");
  // Default remains serial until the provider entitlement explicitly permits
  // parallel reads. This bounds concurrency, not a vendor requests/sec quota.
  const concurrency = options.concurrency ?? 1;
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 3) throw new RangeError("Quote concurrency must be between one and three.");
  const seen = new Set<string>();
  const scope = Array.from(jobs, (job) => {
    if (!job || typeof job !== "object") throw new TypeError("Invalid quote job scope.");
    const { userId, requestId, approvalId, phase } = job;
    if (![userId, requestId, approvalId].every((id) => typeof id === "string" && scopeId.test(id)) ||
      (phase !== "entry" && phase !== "exit")) throw new TypeError("Invalid quote job scope.");
    const jobKey = `${userId}:${requestId}:${phase}`;
    if (seen.has(jobKey)) throw new TypeError("Repeated plan phase in quote batch.");
    seen.add(jobKey);
    const instrument = createCanonicalInstrumentRef(job.mapping.instrument);
    const instrumentToken = job.mapping.instrumentToken;
    if ((instrument.market !== "NSE" && instrument.market !== "BSE") ||
      !/^[A-Z0-9][A-Z0-9._&-]{0,39}$/.test(instrument.symbol) ||
      !Number.isSafeInteger(instrumentToken) || instrumentToken <= 0 || instrumentToken > 0xffffffff) {
      throw new TypeError("A reviewed Kite equity mapping is required.");
    }
    const mapping = { instrument, instrumentToken };
    return { userId, requestId, approvalId, phase, mapping, parameters: [
      approvalId, userId, requestId, phase, JSON.stringify(mapping.instrument),
    ] };
  });

  async function run(entry: typeof scope[number]): Promise<JobResult> {
    const { requestId, mapping, parameters, userId, approvalId, phase } = entry;
    let attemptedQuoteId: string | undefined;
    let attemptedPayload: string | undefined;
    try {
      const approvals = await database.query(readApproval, [...parameters]);
      if (!Array.isArray(approvals)) throw new Error("Invalid development quote approval response.");
      if (!approvals.length) {
        return { requestId, status: "denied" };
      }
      const validUntil = approvals[0].validUntil;
      if (approvals.length !== 1 || typeof validUntil !== "string" || !Number.isFinite(Date.parse(validUntil))) {
        throw new Error("Invalid development quote approval response.");
      }
      const ingest = async (payload: PaperQuoteIngestionPayload) => {
        attemptedPayload = JSON.stringify(payload);
        const values = [...parameters, attemptedPayload];
        attemptedQuoteId = payload.id;
        const rows = await database.query(writeQuote, values);
        if (!Array.isArray(rows)) throw new Error("Invalid development quote write response.");
        if (!rows.length) throw approvalChanged;
        const result = rows[0].result as { status?: unknown; quoteId?: unknown } | null | undefined;
        if (rows.length !== 1 || result?.quoteId !== payload.id ||
          (result.status !== "ingested" && result.status !== "already_ingested")) {
          throw new Error("Invalid development quote write response.");
        }
        return result.status;
      };
      const status = await ingestApprovedKitePaperQuote({
        userId, requestId, approvalId, phase, instrument: mapping.instrument,
        providerReference: kitePaperProviderReference, evidenceKind: "licensed", enabled: true, validUntil,
      }, { readQuote: (instrument) => resolveProvider({ ...mapping, instrument: { ...mapping.instrument } }).readQuote(instrument) }, ingest, now);
      return { requestId, status };
    } catch (error) {
      if (error === approvalChanged) return { requestId, status: "denied" };
      else if (attemptedQuoteId !== undefined && attemptedPayload !== undefined) {
        // Never write again here. A read-only receipt check may confirm the exact
        // historical insert, not a fill or renewed permission to ingest.
        const confirmed = await reconcileExactReceipt(database, attemptedPayload, attemptedQuoteId);
        return { requestId, status: confirmed ? "write_reconciled" : "write_unconfirmed", quoteId: attemptedQuoteId };
      } else return { requestId, status: "failed" };
    }
  }
  const results: JobResult[] = new Array(scope.length);
  let cursor = 0;
  // Shared cursor advances synchronously before any await; each input is visited
  // once, regardless of completion order or a separately failing job.
  await Promise.all(Array.from({ length: Math.min(concurrency, scope.length) }, async () => {
    while (cursor < scope.length) {
      const index = cursor++;
      results[index] = await run(scope[index]);
    }
  }));
  return results;
}

const approvalChanged = new Error("Development quote eligibility changed.");
