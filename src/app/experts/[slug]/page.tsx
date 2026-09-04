import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EvidenceTag } from "@/components/evidence";
import { EvidenceCoverage, RegistrationIdentity } from "@/components/trust";
import { evidenceTagKindFor } from "@/modules/marketplace/evidence-presentation";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import styles from "./evidence-passport-page.module.css";

const readModel = createPublicMarketplaceReadModel();

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const record = await readModel.findExpertBySlug(slug);
  return record ? { title: `${record.expert.displayName} · Evidence Passport` } : { title: "Expert not found" };
}

export default async function ExpertEvidencePassportPage({ params }: Props) {
  const { slug } = await params;
  const record = await readModel.findExpertBySlug(slug);
  if (!record) notFound();

  const { expert, evidence } = record;

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">Expert Evidence Passport</p>
        <h1>{expert.displayName}</h1>
        <p>{expert.organizationName}. This page separates regulatory identity, publication permission and observed evidence coverage instead of collapsing them into one verification badge.</p>
      </header>

      <div className={styles.stack}>
        <RegistrationIdentity identity={expert.regulatoryIdentity} publicationPermission={expert.publicationPermission} sourceLabel={expert.sourceLabel} />

        {evidence.length ? evidence.map((passport) => (
          <section className={styles.passport} key={passport.id} aria-label="Evidence passport">
            <div className={styles.passportHead}>
              <div><p className="mini-label">Evidence passport</p><h2>{passport.executionMode.replaceAll("_", " ")} evidence</h2></div>
              <EvidenceTag kind={evidenceTagKindFor(passport, passport.executionMode)} freshness={passport.calculatedAt} />
            </div>
            <EvidenceCoverage coverage={passport.coverage} methodologyHref="/methodology" />
            <dl className={styles.meta}>
              <div><dt>Highest layer</dt><dd>{passport.highestVerificationLayer.replaceAll("_", " ")}</dd></div>
              <div><dt>Methodology version</dt><dd>{passport.methodologyVersion ?? "Not supplied"}</dd></div>
              <div><dt>Calculated at</dt><dd>{passport.calculatedAt ?? "Not supplied"}</dd></div>
              <div><dt>External reference</dt><dd>{passport.externalVerificationReference ?? "Not supplied"}</dd></div>
            </dl>
          </section>
        )) : (
          <section className="empty-ledger" aria-labelledby="passport-empty-title">
            <div className="empty-ledger-head"><span>Evidence state</span><span>Insufficient evidence</span></div>
            <div className="empty-ledger-body"><span className="empty-index">00</span><div><h2 id="passport-empty-title">No displayable evidence passport is available.</h2><p>The expert identity may be eligible for directory publication while performance evidence remains unavailable or insufficient. Nivedge does not convert that absence into a positive score.</p></div></div>
          </section>
        )}
      </div>

      <nav className={styles.footerLinks} aria-label="Evidence passport links"><Link href="/experts">← Expert directory</Link><Link href="/verification">Verification architecture</Link><Link href="/methodology">Methodology</Link></nav>
    </main>
  );
}
