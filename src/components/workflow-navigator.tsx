import Link from "next/link";
import styles from "./workflow-navigator.module.css";

export type CoreWorkflowStep = "markets" | "options" | "research" | "trader" | "paper-trades";

const workflow = [
  ["markets", "01", "Markets", "Discover", "/markets"],
  ["options", "02", "Options", "Inspect", "/options"],
  ["research", "03", "Research", "Verify", "/research"],
  ["trader", "04", "Trader", "Plan", "/trader#paper-trade"],
  ["paper-trades", "05", "Paper Trades", "Review", "/paper-trades"]
] as const;

export function WorkflowNavigator({ current }: { readonly current: CoreWorkflowStep }) {
  const currentIndex = workflow.findIndex(([step]) => step === current);

  return (
    <section className={styles.shell} aria-label="NIVEDGE workflow progress">
      <div className={styles.summary}>
        <span>Core workflow</span>
        <strong>Step {currentIndex + 1} of {workflow.length}</strong>
        <small>Discover → inspect → verify → plan → review</small>
      </div>
      <nav className={styles.nav} aria-label="NIVEDGE core workflow">
        <ol>
          {workflow.map(([step, number, label, action], index) => (
            <li key={step}>
              <Link
                href={step === "trader" ? "/trader#paper-trade" : workflow[index][4]}
                aria-current={current === step ? "step" : undefined}
              >
                <span className={styles.number}>{number}</span>
                <span className={styles.label}><strong>{label}</strong><small>{action}</small></span>
              </Link>
            </li>
          ))}
        </ol>
      </nav>
      <div className={styles.boundary}>
        <span>Mode</span>
        <strong>Paper first</strong>
        <small>No broker order is sent by navigation.</small>
      </div>
    </section>
  );
}
