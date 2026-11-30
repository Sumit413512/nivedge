import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EvidenceTag, RiskBlock } from "@/components/evidence";
import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { EvidenceCoverage } from "@/components/trust";
import { OpportunityHeader } from "@/components/workflows";
import { evidenceTagKindFor } from "@/modules/marketplace/evidence-presentation";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import { researchPaperPlanHref } from "@/modules/marketplace/research-navigation";
import { instrumentHref, readInstrumentContext, readUnderlying } from "@/modules/options/instrument-context";
import styles from "./opportunity-detail.module.css";

const readModel = createPublicMarketplaceReadModel();
type Props = {
  params: Promise<{ versionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { versionId } = await params;
  const record = await readModel.findOpportunityVersion(versionId);
  return record
    ? { title: `${record.opportunity.instrument.symbol} · Trade Idea v${record.opportunity.versionNumber}` }
    : { title: "Trade idea not found" };
}

export default async function OpportunityDetailPage({ params, searchParams }: Props) {
  const [{ versionId }, query] = await Promise.all([params, searchParams]);
  const record = await readModel.findOpportunityVersion(versionId);
  if (!record) notFound();

  const { opportunity, expert, evidence } = record;
  const requested = readInstrumentContext(query);
  const symbol = readUnderlying(opportunity.instrument.symbol);
  const keepContract = Boolean(symbol && requested.symbol === symbol);
  const expiry = keepContract ? requested.expiry : undefined;
  const strike = keepContract ? requested.strike : undefined;
  const optionSide = keepContract ? requested.optionSide : undefined;
  const contextHref = (path: string) => symbol
    ? instrumentHref(path, symbol, expiry, "", strike, optionSide)
    : path;
  const evidenceKind = evidenceTagKindFor(evidence, opportunity.executionMode);
  const paperPlanHref = researchPaperPlanHref(opportunity, { symbol, expiry, strike, optionSide });
  const sourceReference = evidence?.externalVerificationReference ?? expert.sourceLabel ?? "Unavailable";
  const methodVersion = evidence?.methodologyVersion ?? "Unavailable";
  const evidenceAsOf = evidence?.calculatedAt ?? "Unavailable";

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Published research · saved version {opportunity.versionNumber}</p>
          <h1>{opportunity.instrument.symbol}</h1>
          <p>This page keeps the published version, evidence boundary and paper-planning context together. It is not a personalised recommendation or an order ticket.</p>
        </div>
        <dl className={styles.heroFacts}>
          <div><dt>Direction</dt><dd>{opportunity.direction}</dd></div>
          <div><dt>Status</dt><dd>{opportunity.status}</dd></div>
          <div><dt>Mode</dt><dd>{opportunity.executionMode}</dd></div>
        </dl>
      </header>

      {symbol ? (
        <InstrumentContextBar
          symbol={symbol}
          expiry={expiry}
          strike={strike}
          optionSide={optionSide}
          current="research"
        />
      ) : null}

      <div className={styles.stack}>
        <OpportunityHeader
          expertName={expert.displayName}
          instrumentLabel={opportunity.instrument.symbol}
          market={opportunity.instrument.market}
          direction={opportunity.direction}
          versionNumber={opportunity.versionNumber}
          status={opportunity.status}
          publishedAt={opportunity.publishedAt}
          validUntil={opportunity.validUntil}
          evidenceKind={evidenceKind}
          evidenceFreshness={evidence?.calculatedAt}
          disclosures={["Opening this page does not place a broker order."]}
        />

        {evidence ? (
          <section className={styles.evidenceDossier} aria-labelledby="evidence-dossier-title">
            <div className={styles.dossierHead}>
              <div><p className={styles.eyebrow}>Evidence dossier</p><h2 id="evidence-dossier-title">What supports this saved version</h2></div>
              <EvidenceTag kind={evidenceKind} freshness={evidence.calculatedAt} />
            </div>
            <dl className={styles.evidenceMeta}>
              <div><dt>Source reference</dt><dd>{sourceReference}</dd></div>
              <div><dt>Evidence as of</dt><dd>{evidenceAsOf}</dd></div>
              <div><dt>Method version</dt><dd>{methodVersion}</dd></div>
              <div><dt>Highest verification layer</dt><dd>{evidence.highestVerificationLayer.replaceAll("_", " ")}</dd></div>
            </dl>
            <EvidenceCoverage coverage={evidence.coverage} methodologyHref={contextHref("/methodology")} />
            <p className={styles.limitation}><strong>Limitation:</strong> available evidence and coverage do not establish future returns or remove market risk.</p>
          </section>
        ) : (
          <section className={styles.notice}>
            <EvidenceTag kind="insufficient" />
            <div><h2>Evidence record unavailable</h2><p>No eligible source, as-of timestamp, method version or coverage record is available for this saved version. Paper planning remains hypothetical.</p></div>
          </section>
        )}

        <RiskBlock
          risks={[]}
          staleWarning={evidence?.calculatedAt ? undefined : "The latest record time is unavailable, so live-order review stays disabled."}
        />

        <section className={styles.actionBoundary} aria-labelledby="stress-title">
          <div>
            <p className={styles.eyebrow}>Risk and next action</p>
            <h2 id="stress-title">Check how the trade changes when conditions get worse.</h2>
            <p>This is a test tool only. It is not a prediction and it does not place an order.</p>
          </div>
          <div className={styles.actions}><Link href={contextHref(`/opportunities/${encodeURIComponent(opportunity.versionId)}/stress`)}>Open what-if test</Link>{paperPlanHref && <Link className={styles.primaryAction} href={paperPlanHref}>Build paper plan</Link>}</div>
        </section>

        <section className={styles.executionBoundary} aria-label="Live trading status">
          <p className="mini-label">Live trading</p>
          <p>
            Not active yet. Future live orders will require a supported broker,
            current trade details and your confirmation before submission.
          </p>
        </section>
      </div>

      <nav className={styles.footerLinks} aria-label="Trade idea links">
        <Link href={contextHref("/research")}>Research</Link>
        <Link href={contextHref("/opportunities")}>Trade Ideas</Link>
        <Link href={contextHref(`/experts/${encodeURIComponent(expert.publicSlug)}`)}>Expert details</Link>
        <Link href={contextHref("/methodology")}>Methodology</Link>
      </nav>
    </main>
  );
}
