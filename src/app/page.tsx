import Link from "next/link";
import { PaperPlanPreview } from "@/components/paper-plan-preview";
import { publicMarketBoundary } from "@/modules/market-data/public-market-boundary";
import styles from "./home.module.css";

const workflow = [
  { number: "01", title: "Discover", copy: "Choose a supported market or instrument and keep that context as you move through NIVEDGE.", href: "/markets", action: "Open Markets" },
  { number: "02", title: "Inspect", copy: "Use the relevant market view, including option chains where supported, without filling unavailable values.", href: "/options", action: "Open Options" },
  { number: "03", title: "Verify", copy: "Check source, freshness, method and limitations before relying on a market-dependent value.", href: "/research", action: "Review evidence" },
  { number: "04", title: "Plan", copy: "Bring entry, stop, target, size and estimated friction into one paper-first risk plan.", href: "/trader#paper-trade", action: "Open Trader" },
  { number: "05", title: "Review", copy: "Separate drafts, simulated activity and closed outcomes in the paper-trade journal.", href: "/paper-trades", action: "Open journal" }
] as const;

const capabilities = [
  ["01", "Markets", "Search supported instruments, understand coverage and carry market context into the next tool.", "/markets"],
  ["02", "Options", "Inspect supported calls, strikes and puts without fabricating unavailable prices or metrics.", "/options"],
  ["03", "Research", "Compare eligible records against sources, methods, freshness and known limitations.", "/research"],
  ["04", "Trader", "Model entry, stop, target, size, fees and slippage inside a paper-first risk plan.", "/trader#paper-trade"],
  ["05", "Paper Trades", "Review supported plans and outcomes with their original instrument context intact.", "/paper-trades"],
  ["06", "Strategy Lab", "Build manual multi-leg option payoff structures without implying execution.", "/strategies"],
  ["07", "Watchlist & alerts", "Keep reviewed symbols and browser-level alert intent together.", "/watchlist"],
  ["08", "Broker readiness", "Review provider availability, permissions and activation boundaries separately.", "/brokers"],
  ["09", "Learn", "Use plain-language guides to understand markets, risk and the NIVEDGE workflow.", "/learn"]
] as const;

export default function HomePage() {
  return (
    <main id="main-content" className={styles.home}>
      <section className={styles.hero} aria-labelledby="page-title">
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Built for Indian traders · global public data expanding</p>
            <h1 id="page-title">Discover the market.<br /><em>Plan the trade.</em></h1>
            <p className={styles.lede}>NIVEDGE connects market discovery, research, paper planning and review in one deliberate workflow—while keeping unavailable or provider-gated data visibly separate.</p>
            <div className={styles.actions}>
              <Link href="/markets" className={styles.actionPrimary}>Start with Markets</Link>
              <Link href="/sign-in" className={styles.actionSecondary}>Sign in to workspace</Link>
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
          <p className={styles.kicker}>A page-by-page workflow</p>
          <h2 id="workflow-title">Know exactly where to go next.</h2>
          <p>Start in Markets, inspect the relevant market surface, verify the evidence, plan in Trader and review the result in Paper Trades. Signed-in users return to the Dashboard as the central workspace.</p>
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
          <h2 id="capability-title">All major tools, one clear workflow.</h2>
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
        <p className={styles.kicker}>Start the NIVEDGE workflow</p>
        <h2>Discover. Verify.<br />Plan. Review.</h2>
        <div><Link href="/markets" className={styles.actionPrimary}>Start with Markets</Link><Link href="/sign-in" className={styles.actionSecondary}>Open your workspace</Link></div>
      </section>
    </main>
  );
}
