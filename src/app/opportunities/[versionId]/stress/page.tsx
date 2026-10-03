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
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">What-if Test · Paper only</p>
        <h1>{record.opportunity.instrument.symbol}</h1>
        <p>Try different conditions around this trade idea. These results are tests, not predictions, broker trades or live P&amp;L.</p>
      </header>

      <div className={styles.stack}>
        <StressScenarioTable rows={[]} methodologyVersion={record.evidence?.methodologyVersion} />
        <section className={styles.executionBoundary} aria-label="What-if test status">
          <p className="mini-label">Current status</p>
          <p>
            No approved test inputs are available yet, so this page stays empty instead of showing made-up results.
            Calculations will be added only when the inputs and rules are clear.
          </p>
        </section>
      </div>

      <nav className={styles.footerLinks} aria-label="What-if test links">
        <Link href={`/opportunities/${record.opportunity.versionId}`}>← Trade Idea</Link>
        <Link href="/methodology">How It Works</Link>
      </nav>
    </main>
  );
}
