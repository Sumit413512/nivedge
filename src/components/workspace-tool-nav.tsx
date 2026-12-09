import Link from "next/link";
import styles from "./workspace-tool-nav.module.css";

export type WorkspaceTool = "watchlist" | "strategies" | "brokers" | "learn";

const tools = [
  ["watchlist", "Watchlist", "Monitor", "/watchlist"],
  ["strategies", "Strategy Lab", "Model", "/strategies"],
  ["brokers", "Brokers", "Connect", "/brokers"],
  ["learn", "Learn", "Understand", "/learn"]
] as const;

export function WorkspaceToolNav({ current }: { readonly current: WorkspaceTool }) {
  return (
    <section className={styles.shell} aria-label="NIVEDGE supporting workspace tools">
      <div className={styles.summary}>
        <span>Workspace tools</span>
        <strong>Support the core workflow</strong>
        <small>Monitor, model, connect and learn without leaving the NIVEDGE workspace.</small>
        <div className={styles.summaryLinks}>
          <Link href="/sign-in?next=%2Fdashboard">Dashboard</Link>
          <Link href="/markets">Core workflow</Link>
        </div>
      </div>
      <nav className={styles.nav} aria-label="NIVEDGE supporting tools">
        <ol>
          {tools.map(([tool, label, action, href]) => (
            <li key={tool}>
              <Link href={href} aria-current={current === tool ? "page" : undefined}>
                <span>{action}</span>
                <strong>{label}</strong>
              </Link>
            </li>
          ))}
        </ol>
      </nav>
    </section>
  );
}
