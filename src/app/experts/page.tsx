import type { Metadata } from "next";
import Link from "next/link";

import { EvidenceTag } from "@/components/evidence/evidence-tag";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import styles from "./experts-page.module.css";

export const metadata: Metadata = {
  title: "Experts",
  description: "Controlled Nivedge expert directory with explicit regulatory, evidence and methodology requirements."
};

const admissionCriteria = [
  { index: "01", title: "Regulatory identity", detail: "Legal identity, registration category, identifier, status and last verification source must be available for the public projection." },
  { index: "02", title: "Publication permission", detail: "Actionable Indian-securities research is not published until the expert or research entity is permitted for the relevant product workflow." },
  { index: "03", title: "Evidence coverage", detail: "Observed records, evidenced records, time window and exclusions must be disclosed without converting missing data into a positive score." },
  { index: "04", title: "Displayable claims", detail: "Any public performance statistic must pass the applicable methodology, evidence-layer and compliance-display controls before it can appear." }
] as const;

const profileContract = [
  "Registration identity and current publication status",
  "Evidence coverage, source provenance and methodology",
  "Qualified performance metrics only when displayable",
  "Disclosures, conflicts, recency and material limitations"
] as const;

const readModel = createPublicMarketplaceReadModel();

export default async function ExpertsPage() {
  const publishedExperts = await readModel.listExperts();

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">Expert marketplace</p>
        <h1>Evidence before influence.</h1>
        <p>The Nivedge directory surfaces experts only after identity, publication permission, evidence coverage and claim-display controls are satisfied. Empty is preferable to invented credibility.</p>
      </header>

      <section className={styles.criteriaSection} aria-labelledby="criteria-title">
        <div className={styles.sectionIntro}><p className="mini-label">Directory admission</p><h2 id="criteria-title">What must be true before an expert appears here.</h2><p>These are admission controls, not ranking signals and not investment recommendations.</p></div>
        <ol className={styles.criteriaList}>{admissionCriteria.map((criterion) => <li key={criterion.index}><span className={styles.index}>{criterion.index}</span><div><h3>{criterion.title}</h3><p>{criterion.detail}</p></div></li>)}</ol>
      </section>

      <section className={styles.evidenceSection} aria-labelledby="evidence-title">
        <div className={styles.sectionIntro}><p className="mini-label">Evidence language</p><h2 id="evidence-title">Qualification is explicit.</h2><p>No profile receives a generic verification badge. Evidence labels describe what was actually observed.</p></div>
        <div className={styles.evidenceGrid}>
          <div><EvidenceTag kind="regulatory" /><p>Applicable regulatory or permitted verification context where available.</p></div>
          <div><EvidenceTag kind="broker" /><p>Execution evidence reconciled to broker-originated records.</p></div>
          <div><EvidenceTag kind="paper" /><p>Paper-mode evidence kept visually and analytically separate from live executions.</p></div>
          <div><EvidenceTag kind="simulation" /><p>Scenario or backtest output; never represented as broker or live performance.</p></div>
          <div><EvidenceTag kind="insufficient" /><p>Missing or inadequate evidence remains visible instead of being scored away.</p></div>
        </div>
      </section>

      <section className={styles.profileContract} aria-labelledby="profile-contract-title"><div><p className="mini-label">Profile contract</p><h2 id="profile-contract-title">Every published profile must explain its evidence.</h2></div><ul>{profileContract.map((item) => <li key={item}>{item}</li>)}</ul></section>

      {publishedExperts.length ? (
        <section aria-labelledby="published-experts-title">
          <div className="empty-ledger-head"><span>Directory state</span><span>{publishedExperts.length} eligible</span></div>
          <ol className={styles.criteriaList}>
            {publishedExperts.map(({ expert, evidence }, index) => (
              <li key={expert.id}>
                <span className={styles.index}>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3><Link href={`/experts/${expert.publicSlug}`}>{expert.displayName}</Link></h3>
                  <p>{expert.organizationName} · {expert.regulatoryIdentity.registrationType.replaceAll("_", " ")} · {evidence.length} evidence passport{evidence.length === 1 ? "" : "s"}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="empty-ledger" aria-labelledby="empty-title">
          <div className="empty-ledger-head"><span>Directory state</span><span>Controlled empty state</span></div>
          <div className="empty-ledger-body"><span className="empty-index">00</span><div><h2 id="empty-title">No expert profiles are published in this controlled directory state.</h2><p>Nivedge will not seed the marketplace with fictional experts, simulated track records or unsupported performance claims. The public directory remains empty until eligible records can be produced through the controlled onboarding and evidence pipeline.</p></div></div>
          <div className={styles.emptyFooter}><Link href="/verification">Verification architecture →</Link><Link href="/methodology">Methodology →</Link></div>
        </section>
      )}
    </main>
  );
}
