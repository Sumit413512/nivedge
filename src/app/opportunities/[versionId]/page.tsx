import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EvidenceTag, RiskBlock } from "@/components/evidence";
import { EvidenceCoverage } from "@/components/trust";
import { OpportunityHeader } from "@/components/workflows";
import { evidenceTagKindFor } from "@/modules/marketplace/evidence-presentation";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import styles from "./opportunity-detail.module.css";

const readModel = createPublicMarketplaceReadModel();
type Props = { params: Promise<{ versionId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { versionId } = await params;
  const record = await readModel.findOpportunityVersion(versionId);
  return record ? { title: `${record.opportunity.instrument.symbol} · Opportunity v${record.opportunity.versionNumber}` } : { title: "Opportunity not found" };
}

export default async function OpportunityDetailPage({ params }: Props) {
  const { versionId } = await params;
  const record = await readModel.findOpportunityVersion(versionId);
  if (!record) notFound();

  const { opportunity, expert, evidence } = record;
  const evidenceKind = evidenceTagKindFor(evidence, opportunity.executionMode);

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}><p className="kicker">Published opportunity</p><h1>{opportunity.instrument.symbol}</h1><p>This route represents one immutable published version. It is research context, not an order ticket and not a personalized recommendation.</p></header>
      <div className={styles.stack}>
        <OpportunityHeader expertName={expert.displayName} instrumentLabel={opportunity.instrument.symbol} market={opportunity.instrument.market} direction={opportunity.direction} versionNumber={opportunity.versionNumber} status={opportunity.status} publishedAt={opportunity.publishedAt} validUntil={opportunity.validUntil} evidenceKind={evidenceKind} evidenceFreshness={evidence?.calculatedAt} disclosures={["Opening this page does not create or submit a broker order."]} />

        {evidence ? <EvidenceCoverage coverage={evidence.coverage} methodologyHref="/methodology" /> : <section className={styles.notice}><EvidenceTag kind="insufficient" /><p>No evidence passport is available for this published-version projection. Missing evidence is not treated as positive evidence.</p></section>}

        <RiskBlock risks={[]} staleWarning={evidence?.calculatedAt ? undefined : "Evidence calculation timestamp is unavailable; live execution review remains unavailable in this preview."} />

        <section className={styles.actionBoundary} aria-labelledby="stress-title"><div><p className="mini-label">Stress before follow</p><h2 id="stress-title">Scenario work remains separate from live performance.</h2><p>The Stress Lab route is a simulation surface. No simulated scenario can be relabelled as broker execution or regulatory performance verification.</p></div><Link href={`/opportunities/${opportunity.versionId}/stress`}>Open Stress Lab →</Link></section>
        <section className={styles.executionBoundary} aria-label="Live execution unavailable"><p className="mini-label">Live execution</p><p>Disabled at this gate. A future order review requires authenticated resource capability, exact opportunity-version validation, fresh TOTP/AAL2 step-up and explicit user confirmation before a broker adapter may submit anything.</p></section>
      </div>
      <nav className={styles.footerLinks} aria-label="Opportunity links"><Link href="/opportunities">← Opportunities</Link><Link href={`/experts/${expert.publicSlug}`}>Expert Evidence Passport</Link><Link href="/methodology">Methodology</Link></nav>
    </main>
  );
}
