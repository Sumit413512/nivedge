import Link from "next/link";
import type { Metadata } from "next";
import { WorkspaceToolNav } from "@/components/workspace-tool-nav";
import { getLearningMetadata } from "@/lib/config/publisher";
import { guides } from "./guides";
import styles from "./learn.module.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Trading Risk and Paper Trading Guides",
    description: "Worked examples for position sizing, slippage, and paper trade review.",
    ...await getLearningMetadata("/learn"),
  };
}

export default function LearningPage() {
  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <p className="kicker">NIVEDGE Learn</p>
        <h1>Practice planning and reviewing trades</h1>
        <p>Work through examples on position size, execution costs, and keeping a paper trade journal.</p>
      </header>
      <WorkspaceToolNav current="learn" />
      <div className="method-grid">
        {guides.map((guide) => (
          <article key={guide.slug}>
            <h2><Link href={`/learn/${guide.slug}`}>{guide.title}</Link></h2>
            <p>{guide.summary}</p>
          </article>
        ))}
      </div>
      <p className={styles.note}>The guides use hypothetical prices and quantities for education.</p>
    </main>
  );
}
