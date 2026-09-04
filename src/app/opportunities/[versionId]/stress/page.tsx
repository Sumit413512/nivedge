import Link from "next/link";
import { notFound } from "next/navigation";

import { StressScenarioTable } from "@/components/trust";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import styles from "../opportunity-detail.module.css";

const readModel = createPublicMarketplaceReadModel();
type Props = { params: Promise<{ versionId: string }> };

export default async function StressLabPage({ params }: Props) {
  const { versionId } = await params;
  const record = await readModel.findOpportunityVersion(versionId);
  if (!record) notFound();

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}><p className="kicker">Stress Lab · simulation</p><h1>{record.opportunity.instrument.symbol}</h1><p>Stress scenarios are a sensitivity tool around one immutable research version. They are not predictions, broker executions or live performance.</p></header>
      <div className={styles.stack}>
        <StressScenarioTable rows={[]} methodologyVersion={record.evidence?.methodologyVersion} />
        <section className={styles.executionBoundary} aria-label="Stress Lab state"><p className="mini-label">Current state</p><p>No scenario engine inputs have been approved for this preview, so the table remains empty rather than manufacturing example results. Interactive scenario calculation will be added only with explicit formulas, input provenance, units and versioned methodology.</p></section>
      </div>
      <nav className={styles.footerLinks} aria-label="Stress Lab links"><Link href={`/opportunities/${record.opportunity.versionId}`}>← Opportunity version</Link><Link href="/methodology">Methodology</Link></nav>
    </main>
  );
}
