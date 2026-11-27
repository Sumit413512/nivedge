import Link from "next/link";
import { PaperPlanPreview } from "@/components/paper-plan-preview";
import styles from "./home.module.css";

const shortcuts = [
  { title: "Options", note: "NIFTY · BANK NIFTY", link: "/options", icon: "chain" },
  { title: "Trade Workspace", note: "Charts, Watchlist and Positions", link: "/trader", icon: "chart" },
  { title: "Paper Trades", note: "Saved plans and simulated activity", link: "/paper-trades", icon: "paper" },
  { title: "Trade Ideas", note: "Published setups and supporting records", link: "/opportunities", icon: "research" }
] as const;

export default function HomePage() {
  return (
    <main id="main-content" className={styles.home}>
      <section className={styles.hero} aria-labelledby="page-title">
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Built for Indian traders</p>
            <h1 id="page-title">Plan the trade.<br /> <em>Know the risk.</em></h1>
            <p>Explore the Indian option chain, check your entry and stop loss, and practise your plan before placing an order.</p>
            <div className={styles.actions}>
              <Link href="/trader" className={styles.actionPrimary}>Open Trade Workspace <span aria-hidden="true">↗</span></Link>
              <Link href="/options" className={styles.actionSecondary}>Open Option Chain</Link>
            </div>
          </div>
          <PaperPlanPreview />
        </div>
        <div className={styles.feedStrip}>
          <div><span className={styles.feedDot} aria-hidden="true" /> Live market feed unavailable</div>
          <Link href="/brokers">Broker availability <span aria-hidden="true">↗</span></Link>
        </div>
      </section>

      <section className={styles.tools} aria-labelledby="tools-title">
        <div className={styles.sectionHeading}>
          <h2 id="tools-title">Trading tools</h2>
          <Link href="/methodology">How It Works <span aria-hidden="true">↗</span></Link>
        </div>
        <div className={styles.shortcuts}>
          {shortcuts.map(({ title, note, link, icon }) => (
            <Link key={link} href={link} className={styles.shortcut}>
              <span className={styles.shortcutIcon} data-icon={icon} aria-hidden="true" />
              <span className={styles.shortcutArrow} aria-hidden="true">↗</span>
              <h3>{title}</h3>
              <p>{note}</p>
            </Link>
          ))}
        </div>
        <div className={styles.future}>
          <strong>Planned markets</strong>
          <ul aria-label="Planned markets">
            <li>Equity swing</li><li>Crypto</li><li>Forex</li>
          </ul>
        </div>
      </section>
    </main>
  );
}
