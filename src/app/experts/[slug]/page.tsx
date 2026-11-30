import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { EvidenceTag } from "@/components/evidence";
import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { EvidenceCoverage, RegistrationIdentity } from "@/components/trust";
import { evidenceTagKindFor } from "@/modules/marketplace/evidence-presentation";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import { instrumentHref, readInstrumentContext } from "@/modules/options/instrument-context";
import styles from "./evidence-passport-page.module.css";

const readModel = createPublicMarketplaceReadModel();

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const record = await readModel.findExpertBySlug(slug);
  return record ? { title: `${record.expert.displayName} · Expert Details` } : { title: "Expert not found" };
}

export default async function ExpertEvidencePassportPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const record = await readModel.findExpertBySlug(slug);
  if (!record) notFound();

  const { expert, evidence } = record;
  const { symbol, expiry, strike, optionSide } = readInstrumentContext(query);
  const contextHref = (path: string) => symbol
    ? instrumentHref(path, symbol, expiry, "", strike, optionSide)
    : path;

  return (
    <main id="main-content" className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>Eligible expert profile</p>
          <h1>{expert.displayName}</h1>
          <p>{expert.organizationName}. Check registration identity, publication eligibility, evidence coverage and missing history before reviewing an idea.</p>
        </div>
        <dl className={styles.heroFacts}>
          <div><dt>Can publish</dt><dd>{expert.publicationPermission.replaceAll("_", " ")}</dd></div>
          <div><dt>Source</dt><dd>{expert.sourceLabel ?? "Unavailable"}</dd></div>
          <div><dt>Record sets</dt><dd>{evidence.length}</dd></div>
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
        <RegistrationIdentity
          identity={expert.regulatoryIdentity}
          publicationPermission={expert.publicationPermission}
          sourceLabel={expert.sourceLabel}
        />

        {evidence.length ? evidence.map((passport) => (
          <section className={styles.passport} key={passport.id} aria-label="Expert record details">
            <div className={styles.passportHead}>
              <div>
                <p className={styles.eyebrow}>Available records</p>
                <h2>{passport.executionMode.replaceAll("_", " ")} records</h2>
              </div>
              <EvidenceTag kind={evidenceTagKindFor(passport, passport.executionMode)} freshness={passport.calculatedAt} />
            </div>

            <EvidenceCoverage coverage={passport.coverage} methodologyHref={contextHref("/methodology")} />

            <dl className={styles.meta}>
              <div><dt>Highest check</dt><dd>{passport.highestVerificationLayer.replaceAll("_", " ")}</dd></div>
              <div><dt>Calculation version</dt><dd>{passport.methodologyVersion ?? "Not supplied"}</dd></div>
              <div><dt>Last calculated</dt><dd>{passport.calculatedAt ?? "Not supplied"}</dd></div>
              <div><dt>Outside reference</dt><dd>{passport.externalVerificationReference ?? "Not supplied"}</dd></div>
            </dl>
            <p className={styles.limitation}><strong>Limitation:</strong> this record set describes available evidence coverage. It is not a ranking, a recommendation or proof of future returns.</p>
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
        <Link href={contextHref("/research")}>Research</Link>
        <Link href={contextHref("/experts")}>Experts</Link>
        <Link href={contextHref("/verification")}>Evidence standard</Link>
        <Link href={contextHref("/methodology")}>Methodology</Link>
      </nav>
    </main>
  );
}
