import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Trust & Account Safety",
  description:
    "Understand NIVEDGE's current data, broker, execution and account-safety boundaries."
};

const boundaries = [
  {
    label: "Market data",
    status: "Live feed not enabled",
    detail:
      "Licensed production market data is not active. When current prices are unavailable, NIVEDGE keeps them unavailable instead of inventing values."
  },
  {
    label: "Broker access",
    status: "Not connected",
    detail:
      "No production broker session or broker credential is active in the current release. Future approved connections must use the broker's own authorization flow."
  },
  {
    label: "Execution",
    status: "Paper-only",
    detail:
      "Live broker order submission is disabled. Paper plans, simulated fills and paper outcomes are hypothetical and remain separate from real orders."
  },
  {
    label: "Evidence",
    status: "Source-limited",
    detail:
      "Reviewed evidence fingerprints can prove consistency of captured inputs. They do not make broker records, returns or performance independently verified."
  }
] as const;

export default function SecurityPage() {
  return (
    <main
      id="main-content"
      className="page-frame content-page"
    >
      <header className="content-hero">
        <p className="kicker">Trust &amp; Account Safety</p>
        <h1>Know what NIVEDGE can verify today.</h1>
        <p>
          Research, evidence, paper scenarios and future broker
          execution have different trust boundaries. NIVEDGE keeps
          unavailable capabilities explicit instead of presenting
          them as active.
        </p>
      </header>

      <section
        className="definition-callout"
        aria-label="Current operating boundary"
      >
        <span>Development · paper-first</span>
        <p>
          Live production market feeds, broker connections and real
          orders are disabled. This is a product boundary, not a
          real-time provider-health claim.
        </p>
      </section>

      <section
        className="security-sequence"
        aria-label="Current trust boundaries"
      >
        {boundaries.map((item, index) => (
          <div key={item.label}>
            <span>
              {String(index + 1).padStart(2, "0")}
            </span>
            <h2>
              {item.label}
              <br />
              <small>{item.status}</small>
            </h2>
            <p>{item.detail}</p>
          </div>
        ))}
      </section>

      <section className="content-section two-column-copy">
        <div>
          <p className="kicker">Account protection</p>
          <h2>Private account data stays behind account checks.</h2>
        </div>
        <div className="body-copy">
          <p>
            Private development reads are owner-scoped to the
            signed-in account, and sensitive responses are marked
            private and no-store so shared caches cannot become an
            account-data boundary.
          </p>
          <p>
            Encryption, recovery and restricted runtime paths have
            been rehearsed with synthetic development data. That
            does not mean production broker credentials or production
            secret custody are active.
          </p>
          <p>
            NIVEDGE does not ask you to type your broker password into
            a normal NIVEDGE screen.
          </p>
        </div>
      </section>

      <section className="content-section two-column-copy">
        <div>
          <p className="kicker">Execution discipline</p>
          <h2>Unknown is reconciled, not guessed.</h2>
        </div>
        <div className="body-copy">
          <p>
            The execution design treats an uncertain provider outcome
            as something to reconcile before any retry. It does not
            treat a lost response as proof that an order failed.
          </p>
          <p>
            The current release still sends no live broker orders.
            Paper outcomes are not live broker records, verified
            investment performance or promises of returns.
          </p>
          <p>
            <Link href="/markets">Review Markets</Link>
            {" · "}
            <Link href="/research">Review Research</Link>
            {" · "}
            <Link href="/paper-trades">Open Paper Trades</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
