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
type JobResult = { readonly requestId: string; readonly status: QuoteStatus | "failed" };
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

/** For a trusted development worker. The SQL connection and provider resolver stay outside the browser. */
export async function runDevelopmentKiteQuoteBatch(
  jobs: readonly DevelopmentKiteQuoteJob[],
  database: DevelopmentQuoteDatabase,
  resolveProvider: (mapping: KitePaperInstrument) => MarketQuoteProvider,
  now: () => Date = () => new Date(),
): Promise<readonly JobResult[]> {
  if (database.projectRef !== "pnnnujpxugsuiqmcatcz") throw new Error("The dedicated development database is required.");
  if (jobs.length > batchLimit) throw new RangeError("A quote batch may contain at most 16 jobs.");
  const seen = new Set<string>();
  const scope = jobs.map((job) => {
    const { userId, requestId, approvalId, phase } = job;
    if (![userId, requestId, approvalId].every((id) => scopeId.test(id)) ||
      (phase !== "entry" && phase !== "exit")) throw new TypeError("Invalid quote job scope.");
    const jobKey = `${userId}:${requestId}:${phase}`;
    if (seen.has(jobKey)) throw new TypeError("Repeated plan phase in quote batch.");
    seen.add(jobKey);
    const mapping = { ...job.mapping, instrument: createCanonicalInstrumentRef(job.mapping.instrument) };
    return { userId, requestId, approvalId, phase, mapping, parameters: [
      approvalId, userId, requestId, phase, JSON.stringify(mapping.instrument),
    ] };
  });

  const results: JobResult[] = [];
  for (const entry of scope) {
    const { requestId, mapping, parameters, userId, approvalId, phase } = entry;
    try {
      const approvals = await database.query(readApproval, parameters);
      if (!approvals.length) {
        results.push({ requestId, status: "denied" });
        continue;
      }
      const validUntil = approvals[0].validUntil;
      if (approvals.length !== 1 || typeof validUntil !== "string" || !Number.isFinite(Date.parse(validUntil))) {
        throw new Error("Invalid development quote approval response.");
      }
      const ingest = async (payload: PaperQuoteIngestionPayload) => {
        const rows = await database.query(writeQuote, [...parameters, JSON.stringify(payload)]);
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
      }, { readQuote: (instrument) => resolveProvider(mapping).readQuote(instrument) }, ingest, now);
      results.push({ requestId, status });
    } catch (error) {
      results.push({ requestId, status: error === approvalChanged ? "denied" : "failed" });
    }
  }
  return results;
}

const approvalChanged = new Error("Development quote eligibility changed.");
