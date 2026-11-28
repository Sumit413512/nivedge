import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EvidenceTag, RiskBlock } from "@/components/evidence";
import { EvidenceCoverage } from "@/components/trust";
import { OpportunityHeader } from "@/components/workflows";
import { evidenceTagKindFor } from "@/modules/marketplace/evidence-presentation";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import { researchPaperPlanHref } from "@/modules/marketplace/research-navigation";
import styles from "./opportunity-detail.module.css";

const readModel = createPublicMarketplaceReadModel();
type Props = { params: Promise<{ versionId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { versionId } = await params;
  const record = await readModel.findOpportunityVersion(versionId);
  return record
    ? { title: `${record.opportunity.instrument.symbol} · Trade Idea v${record.opportunity.versionNumber}` }
    : { title: "Trade idea not found" };
}

export default async function OpportunityDetailPage({ params }: Props) {
  const { versionId } = await params;
  const record = await readModel.findOpportunityVersion(versionId);
  if (!record) notFound();

  const { opportunity, expert, evidence } = record;
  const evidenceKind = evidenceTagKindFor(evidence, opportunity.executionMode);
  const paperPlanHref = researchPaperPlanHref(opportunity);

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">Trade Idea</p>
        <h1>{opportunity.instrument.symbol}</h1>
        <p>
          This page keeps one saved version of the idea. It is for checking the trade,
          not a personalised recommendation and not an order ticket.
        </p>
      </header>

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
          <EvidenceCoverage coverage={evidence.coverage} methodologyHref="/methodology" />
        ) : (
          <section className={styles.notice}>
            <EvidenceTag kind="insufficient" />
            <p>No source record details are available for this saved version yet.</p>
          </section>
        )}

        <RiskBlock
          risks={[]}
          staleWarning={evidence?.calculatedAt ? undefined : "The latest record time is unavailable, so live-order review stays disabled."}
        />

        <section className={styles.actionBoundary} aria-labelledby="stress-title">
          <div>
            <p className="mini-label">What-if Test</p>
            <h2 id="stress-title">Check how the trade changes when conditions get worse.</h2>
            <p>This is a test tool only. It is not a prediction and it does not place an order.</p>
          </div>
          <Link href={`/opportunities/${opportunity.versionId}/stress`}>Open What-if Test →</Link>
          {paperPlanHref && <Link href={paperPlanHref}>Plan a Paper Trade</Link>}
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
        <Link href="/opportunities">← Trade Ideas</Link>
        <Link href={`/experts/${expert.publicSlug}`}>Expert Details</Link>
        <Link href="/methodology">How It Works</Link>
      </nav>
    </main>
  );
}
