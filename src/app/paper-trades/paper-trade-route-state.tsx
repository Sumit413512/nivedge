import Link from "next/link";
import styles from "./paper-trade-route-state.module.css";

export type PaperTradeRouteStateKind =
  | "persistence_unavailable"
  | "authentication_required";

export interface PaperTradeRouteStateProps {
  readonly kind: PaperTradeRouteStateKind;
}

const copy: Record<
  PaperTradeRouteStateKind,
  { readonly eyebrow: string; readonly title: string; readonly body: string }
> = {
  persistence_unavailable: {
    eyebrow: "Paper Trading",
    title: "Paper Trades are not available yet.",
    body:
      "NIVEDGE is keeping paper-trade history off until its dedicated storage environment is verified. Your current page-session paper plans remain separate in Trade. No sample positions or made-up P&L are shown here."
  },
  authentication_required: {
    eyebrow: "Paper Trading",
    title: "Sign in to view your Paper Trades.",
    body:
      "A verified NIVEDGE sign-in is required before any saved paper-trade history can be loaded. NIVEDGE does not use a user ID from the URL or browser input to choose whose trades to show."
  }
};

export function PaperTradeRouteState({ kind }: PaperTradeRouteStateProps) {
  const state = copy[kind];

  return (
    <main id="main-content" className={styles.shell}>
      <section className={styles.card} aria-labelledby="paper-trade-route-title">
        <p className={styles.eyebrow}>{state.eyebrow}</p>
        <h1 id="paper-trade-route-title">{state.title}</h1>
        <p>{state.body}</p>

        <div className={styles.boundary} role="status">
          <strong>PAPER / SIMULATED — NO BROKER EXECUTION</strong>
          <span>
            Paper trading stays separate from live broker execution. Nothing on this page can place a broker order.
          </span>
        </div>

        <div className={styles.actions}>
          <Link href="/trader">Back to Trade</Link>
          <Link href="/options">Open Option Chain</Link>
        </div>
      </section>
    </main>
  );
}
