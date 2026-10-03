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
  return record ? { title: `${record.expert.displayName} · Expert Details` } : { title: "Expert not found" };
}

export default async function ExpertEvidencePassportPage({ params }: Props) {
  const { slug } = await params;
  const record = await readModel.findExpertBySlug(slug);
  if (!record) notFound();

  const { expert, evidence } = record;

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">Expert Details</p>
        <h1>{expert.displayName}</h1>
        <p>
          {expert.organizationName}. Check registration details, whether the profile can publish,
          and how much source history is available.
        </p>
      </header>

      <div className={styles.stack}>
        <RegistrationIdentity
          identity={expert.regulatoryIdentity}
          publicationPermission={expert.publicationPermission}
          sourceLabel={expert.sourceLabel}
        />

        {evidence.length ? evidence.map((passport) => (
          <section className={styles.passport} key={passport.id} aria-label="Expert record details">
            <div className={styles.passportHead}>
              <div>
                <p className="mini-label">Available records</p>
                <h2>{passport.executionMode.replaceAll("_", " ")} records</h2>
              </div>
              <EvidenceTag kind={evidenceTagKindFor(passport, passport.executionMode)} freshness={passport.calculatedAt} />
            </div>

            <EvidenceCoverage coverage={passport.coverage} methodologyHref="/methodology" />

            <dl className={styles.meta}>
              <div><dt>Highest check</dt><dd>{passport.highestVerificationLayer.replaceAll("_", " ")}</dd></div>
              <div><dt>Calculation version</dt><dd>{passport.methodologyVersion ?? "Not supplied"}</dd></div>
              <div><dt>Last calculated</dt><dd>{passport.calculatedAt ?? "Not supplied"}</dd></div>
              <div><dt>Outside reference</dt><dd>{passport.externalVerificationReference ?? "Not supplied"}</dd></div>
            </dl>
          </section>
        )) : (
          <section className="empty-ledger" aria-labelledby="passport-empty-title">
            <div className="empty-ledger-head"><span>Record status</span><span>Not enough records</span></div>
            <div className="empty-ledger-body">
              <span className="empty-index">00</span>
              <div>
                <h2 id="passport-empty-title">No performance record details are available yet.</h2>
                <p>
                  Registration details may still be available even when performance history is missing.
                  NIVEDGE does not turn missing history into a positive score.
                </p>
              </div>
            </div>
          </section>
        )}
      </div>

      <nav className={styles.footerLinks} aria-label="Expert detail links">
        <Link href="/experts">← Experts</Link>
        <Link href="/verification">How We Check</Link>
        <Link href="/methodology">How It Works</Link>
      </nav>
    </main>
  );
}
