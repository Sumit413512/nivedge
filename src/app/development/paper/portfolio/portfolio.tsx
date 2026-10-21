"use client";
import { useEffect, useState } from "react";
import { PaperTradeListView } from "@/components/paper-trading/paper-trade-list-view";
import { decodeDevelopmentPortfolioSnapshot, projectDevelopmentPortfolio } from "@/modules/paper-trading/development-portfolio";
import type { PaperPortfolioReadModel } from "@/modules/paper-trading/portfolio-read-model";
import styles from "../paper.module.css";

type State = {status: "loading"} | {status: "error"; message: string} | {status: "ready"; portfolio: PaperPortfolioReadModel};
export function DevelopmentPortfolio({userId}: {readonly userId: string}) {
  const [state, setState] = useState<State>({status: "loading"});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({status: "loading"});
    async function load() {
      try {
        const response = await fetch("/api/development/paper/portfolio", {cache: "no-store", signal: controller.signal});
        if (!response.ok) {
          const message = response.status === 422 ? "This portfolio exceeds the current overview limit. Review your saved plans for individual results. No partial total is shown." :
            response.status === 401 || response.status === 403 ? "Portfolio access has expired. Return to your development account." : "Your portfolio could not be loaded. Try again.";
          if (!controller.signal.aborted) setState({status: "error", message});
          return;
        }
        const snapshot = decodeDevelopmentPortfolioSnapshot(await response.json(), userId);
        const portfolio = await projectDevelopmentPortfolio(snapshot, userId);
        if (!controller.signal.aborted) setState({status: "ready", portfolio});
      } catch {
        if (!controller.signal.aborted) setState({status: "error", message: "Your portfolio could not be loaded. Try again."});
      }
    }
    void load();
    return () => controller.abort();
  }, [userId, attempt]);
  return <>
    <div className={styles.sectionHead}>
      <p role="status">{state.status === "loading" ? "Loading your complete portfolio…" : state.status === "error" ? state.message : "All saved plans included. Refresh to see new changes."}</p>
      <button type="button" disabled={state.status === "loading"} onClick={() => setAttempt(value => value + 1)}>Refresh portfolio</button>
    </div>
    {state.status === "ready" ? <PaperTradeListView portfolio={state.portfolio} detailBasePath="/development/paper?requestId=" /> : null}
  </>;
}
