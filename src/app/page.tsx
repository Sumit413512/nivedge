import Link from "next/link";
import { PaperPlanPreview } from "@/components/paper-plan-preview";
import { publicMarketBoundary } from "@/modules/market-data/public-market-boundary";
import styles from "./home.module.css";

const workflow = [
  { number: "01", title: "Discover", copy: "Find a supported instrument and keep its context as you move through the terminal.", href: "/markets", action: "Open Markets" },
  { number: "02", title: "Verify", copy: "Inspect source, freshness, method and limitations before relying on a market-dependent value.", href: "/research", action: "Review evidence" },
  { number: "03", title: "Plan", copy: "Bring entry, stop, target, size and estimated friction into one paper-only risk plan.", href: "/trader#paper-trade", action: "Build a plan" },
  { number: "04", title: "Review", copy: "Separate drafts, simulated activity and closed outcomes in the paper-trade journal.", href: "/paper-trades", action: "Open journal" }
] as const;

const capabilities = [
  ["01", "Market discovery", "Search the authorized catalogue, understand coverage and carry an instrument into the next tool.", "/markets"],
  ["02", "Option chains", "Scan supported calls, strikes and puts without fabricating unavailable prices or metrics.", "/options"],
  ["03", "Paper risk", "Model a trade with explicit risk, reward, fees, slippage and paper-only boundaries.", "/trader#paper-trade"],
  ["04", "Research records", "Compare eligible published ideas against versioned evidence and known limitations.", "/research"],
  ["05", "Trade journal", "Review supported paper plans and outcomes with their original instrument context intact.", "/paper-trades"],
  ["06", "Provider controls", "Keep broker access, permissions and execution readiness outside the research workflow.", "/brokers"]
] as const;

export default function HomePage() {
  return (
    <main id="main-content" className={styles.home}>
      <section className={styles.hero} aria-labelledby="page-title">
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Built for Indian traders · global public data expanding</p>
            <h1 id="page-title">Research globally.<br /><em>Plan with proof.</em></h1>
            <p className={styles.lede}>Plan the trade. Nivedge connects market discovery, evidence and paper risk in one deliberate workflow—without presenting unavailable data as fact.</p>
            <div className={styles.actions}>
              <Link href="/markets" className={styles.actionPrimary}>Open Markets</Link>
              <Link href="/research" className={styles.actionSecondary}>Explore research</Link>
            </div>
            <dl className={styles.heroFacts} aria-label="Product status">
              <div><dt>Market coverage</dt><dd>India + global public data</dd></div>
              <div><dt>Execution</dt><dd>Paper-first</dd></div>
              <div><dt>Broker access</dt><dd>Provider-gated</dd></div>
            </dl>
          </div>
          <div className={styles.productVisual}>
            <p className={styles.visualLabel}>Risk workspace · real product UI</p>
            <PaperPlanPreview />
          </div>
        </div>
        <div className={styles.statusRail}>
          <p><span className={styles.statusDot} aria-hidden="true" /> {publicMarketBoundary.summary}</p>
          <Link href="/markets/overview">Open market overview</Link>
        </div>
      </section>

      <section className={styles.workflowSection} aria-labelledby="workflow-title">
        <div className={styles.sectionIntro}>
          <p className={styles.kicker}>One connected terminal</p>
          <h2 id="workflow-title">From an instrument to a reviewable decision.</h2>
          <p>Every major tool supports direct entry. When a destination can use it, the selected instrument, expiry and strike remain part of the route.</p>
        </div>
        <ol className={styles.workflow}>
          {workflow.map((item) => (
            <li key={item.number}>
              <span>{item.number}</span>
              <div><h3>{item.title}</h3><p>{item.copy}</p></div>
              <Link href={item.href}>{item.action}</Link>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.coverageSection} aria-labelledby="coverage-title">
        <div className={styles.coverageLead}>
          <p className={styles.kicker}>Coverage without overclaiming</p>
          <h2 id="coverage-title">Global-ready structure.<br />Explicit availability.</h2>
          <p>Nivedge can expand across regions without mixing unavailable feeds into active workflows. Each market remains visibly bounded by catalogue, licensing and provider readiness.</p>
          <Link href="/markets">Inspect supported instruments</Link>
        </div>
        <div className={styles.coverageTable} role="table" aria-label="Market coverage status">
          <div role="row" className={styles.coverageHead}><span role="columnheader">Region</span><span role="columnheader">Research</span><span role="columnheader">Paper plan</span><span role="columnheader">Status</span></div>
          <div role="row"><strong role="cell">India</strong><span role="cell">Supported records</span><span role="cell">Available where supported</span><em role="cell" data-state="active">Active</em></div>
          <div role="row"><strong role="cell">United States</strong><span role="cell">Provider required</span><span role="cell">Not active</span><em role="cell" data-state="gated">Data-gated</em></div>
          <div role="row"><strong role="cell">Global public data</strong><span role="cell">Crypto spot + FX reference</span><span role="cell">Research context only</span><em role="cell" data-state="partial">Partial</em></div>
          <p>Availability describes the current product boundary, not a promise of future coverage.</p>
        </div>
      </section>

      <section className={styles.capabilitySection} aria-labelledby="capability-title">
        <div className={styles.capabilityHeading}>
          <p className={styles.kicker}>Terminal capabilities</p>
          <h2 id="capability-title">Focused tools, shared context.</h2>
        </div>
        <div className={styles.capabilityGrid}>
          {capabilities.map(([number, title, copy, href]) => (
            <Link href={href} key={number}>
              <span>{number}</span><h3>{title}</h3><p>{copy}</p><strong>Open tool</strong>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.evidenceSection} aria-labelledby="evidence-title">
        <div>
          <p className={styles.kicker}>Evidence is part of the interface</p>
          <h2 id="evidence-title">Know what a value means before acting on it.</h2>
        </div>
        <dl className={styles.evidenceList}>
          <div><dt>Source</dt><dd>Where the record came from and whether the provider is authorized.</dd></div>
          <div><dt>As of</dt><dd>When market-dependent information was observed or calculated.</dd></div>
          <div><dt>Method</dt><dd>Which versioned rule or calculation produced the presented result.</dd></div>
          <div><dt>Limit</dt><dd>What is missing, delayed, stale or unsuitable for the intended decision.</dd></div>
        </dl>
      </section>

      <section className={styles.finalCta}>
        <p className={styles.kicker}>Start with what is supported</p>
        <h2>Find the instrument.<br />Keep the evidence.</h2>
        <div><Link href="/markets" className={styles.actionPrimary}>Open Markets</Link><Link href="/learn" className={styles.actionSecondary}>Read the guides</Link></div>
      </section>
    </main>
  );
}
