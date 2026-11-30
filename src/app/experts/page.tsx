import type { Metadata } from "next";
import Link from "next/link";

import { EvidenceTag } from "@/components/evidence/evidence-tag";
import { InstrumentContextBar } from "@/components/instrument-context-bar";
import { createPublicMarketplaceReadModel } from "@/modules/marketplace/public-read-model";
import { instrumentHref, readInstrumentContext } from "@/modules/options/instrument-context";
import styles from "./experts-page.module.css";

export const metadata: Metadata = {
  title: "Experts",
  description: "NIVEDGE expert directory with clear registration, source and record details."
};

const admissionCriteria = [
  { index: "01", title: "Registration details", detail: "Legal name, registration type, number, current status and source should be available." },
  { index: "02", title: "Can publish", detail: "Indian-securities trade ideas are shown only when the person or research entity is allowed for that workflow." },
  { index: "03", title: "Available history", detail: "We show how many records are available, the time period covered and where data is missing." },
  { index: "04", title: "Public claims", detail: "Performance numbers are shown publicly only when the required records and checks are available." }
] as const;

const profileContract = [
  "Registration details and current status",
  "Available history and source",
  "Performance numbers only when they can be shown",
  "Important notes, conflicts and data limits"
] as const;

const readModel = createPublicMarketplaceReadModel();

export default async function ExpertsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, publishedExperts] = await Promise.all([searchParams, readModel.listExperts()]);
  const { symbol, expiry, strike, optionSide } = readInstrumentContext(params);
  const contextHref = (path: string) => symbol
    ? instrumentHref(path, symbol, expiry, "", strike, optionSide)
    : path;

  return (
    <main id="main-content" className="page-frame content-page">
      <header className={`content-hero compact-hero ${styles.hero}`}>
        <p className="kicker">Experts</p>
        <h1>Know who the idea comes from before you follow it.</h1>
        <p>
          NIVEDGE shows registration details, source information and available history
          before an expert profile appears publicly. If the required details are missing,
          the profile stays hidden.
        </p>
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

      <section className={styles.criteriaSection} aria-labelledby="criteria-title">
        <div className={styles.sectionIntro}>
          <p className="mini-label">Before a profile is shown</p>
          <h2 id="criteria-title">What we check first.</h2>
          <p>These checks do not rank experts and do not promise profit.</p>
        </div>
        <ol className={styles.criteriaList}>
          {admissionCriteria.map((criterion) => (
            <li key={criterion.index}>
              <span className={styles.index}>{criterion.index}</span>
              <div><h3>{criterion.title}</h3><p>{criterion.detail}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.evidenceSection} aria-labelledby="record-title">
        <div className={styles.sectionIntro}>
          <p className="mini-label">Record labels</p>
          <h2 id="record-title">Simple labels for different kinds of records.</h2>
          <p>One badge does not mean everything is checked. Each label tells you what kind of record is available.</p>
        </div>
        <div className={styles.evidenceGrid}>
          <div><EvidenceTag kind="regulatory" /><p>Registration or outside check where available.</p></div>
          <div><EvidenceTag kind="broker" /><p>Trade or order record matched to data from the broker.</p></div>
          <div><EvidenceTag kind="paper" /><p>Paper trading record, kept separate from live trades.</p></div>
          <div><EvidenceTag kind="simulation" /><p>Test or backtest result, not a live broker trade.</p></div>
          <div><EvidenceTag kind="insufficient" /><p>Not enough records are available yet.</p></div>
        </div>
      </section>

      <section className={styles.profileContract} aria-labelledby="profile-contract-title">
        <div>
          <p className="mini-label">What every profile should show</p>
          <h2 id="profile-contract-title">Details you can check yourself.</h2>
        </div>
        <ul>{profileContract.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>

      {publishedExperts.length ? (
        <section aria-labelledby="published-experts-title">
          <div className="empty-ledger-head">
            <span>Experts</span>
            <span>{publishedExperts.length} available</span>
          </div>
          <ol className={styles.criteriaList}>
            {publishedExperts.map(({ expert, evidence }, index) => (
              <li key={expert.id}>
                <span className={styles.index}>{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3><Link href={contextHref(`/experts/${encodeURIComponent(expert.publicSlug)}`)}>{expert.displayName}</Link></h3>
                  <p>
                    {expert.organizationName} · {expert.regulatoryIdentity.registrationType.replaceAll("_", " ")} · {evidence.length} record set{evidence.length === 1 ? "" : "s"}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <section className="empty-ledger" aria-labelledby="empty-title">
          <div className="empty-ledger-head"><span>Experts</span><span>Nothing available now</span></div>
          <div className="empty-ledger-body">
            <span className="empty-index">00</span>
            <div>
              <h2 id="empty-title">No expert profiles are available right now.</h2>
              <p>
                NIVEDGE will not create fake experts, fake track records or made-up performance numbers.
                Profiles appear only when the required registration and source details are available.
              </p>
            </div>
          </div>
          <div className={styles.emptyFooter}>
            <Link href={contextHref("/verification")}>How We Check →</Link>
            <Link href={contextHref("/methodology")}>How It Works →</Link>
          </div>
        </section>
      )}
    </main>
  );
}
