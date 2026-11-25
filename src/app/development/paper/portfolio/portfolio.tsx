"use client";
import {useCallback, useEffect, useState} from "react";
import {PaperTradeListView} from "@/components/paper-trading/paper-trade-list-view";
import {decodeDevelopmentPortfolioSnapshot, projectDevelopmentPortfolio, type DevelopmentPortfolioSnapshot} from "@/modules/paper-trading/development-portfolio";
import type {PaperPortfolioReadModel} from "@/modules/paper-trading/portfolio-read-model";
import {auditClosedPaperResults} from "@/modules/paper-trading/closed-paper-audit";
import {projectClosedPaperOutcomes} from "@/modules/paper-trading/closed-paper-outcomes";
import {ClosedPaperOutcomes} from "./closed-paper-outcomes";
import {usePrivateReadRefresh} from "../use-private-read-refresh";
import styles from "../paper.module.css";

export function DevelopmentPortfolio({userId}: {readonly userId: string}) {
  const [snapshot, setSnapshot] = useState<{data: DevelopmentPortfolioSnapshot; startedAt: number; audit: Awaited<ReturnType<typeof auditClosedPaperResults>> | null; outcomes: ReturnType<typeof projectClosedPaperOutcomes> | null} | null>(null);
  const [portfolio, setPortfolio] = useState<PaperPortfolioReadModel | null>(null);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const read = useCallback(async (signal: AbortSignal) => {
    const startedAt = performance.now();
    const response = await fetch("/api/development/paper/portfolio", {cache: "no-store", signal});
    if ([401, 403, 422].includes(response.status)) {
      if (!signal.aborted) {
        setSnapshot(null); setPortfolio(null); setFailed(true);
        setMessage(response.status === 422 ? "This portfolio exceeds the current overview limit. Review your saved plans for individual results. No partial total is shown." : "Portfolio access has expired. Return to your development account.");
      }
      return "blocked" as const;
    }
    if (!response.ok) throw new Error("Portfolio read unavailable");
    const data = decodeDevelopmentPortfolioSnapshot(await response.json(), userId);
    await projectDevelopmentPortfolio(data, userId);
    const next = await projectDevelopmentPortfolio(data, userId, Math.max(0, performance.now() - startedAt));
    const audit = await auditClosedPaperResults(next).catch(() => null);
    let outcomes: ReturnType<typeof projectClosedPaperOutcomes> | null = null;
    if (audit) { try { outcomes=projectClosedPaperOutcomes(audit); } catch { outcomes=null; } }
    if (!signal.aborted) {
      setSnapshot({data, startedAt, audit, outcomes}); setPortfolio(next); setFailed(false); setMessage("");
    }
    return "ok" as const;
  }, [userId]);
  const readFailed = useCallback(() => {setFailed(true); setMessage("Refresh unavailable. Showing the last verified snapshot; current values are unknown. Updates will retry.");}, []);
  const {refresh, refreshing, paused} = usePrivateReadRefresh(read, readFailed);
  useEffect(() => {
    if (!snapshot?.data.quotes.length || paused) return;
    const timer = setInterval(() => setTick(value => value + 1), 1000);
    return () => clearInterval(timer);
  }, [snapshot, paused]);
  useEffect(() => {
    if (!snapshot) return;
    let cancelled = false;
    const data = failed || paused === "offline" ? {...snapshot.data, quotes: []} : snapshot.data;
    void projectDevelopmentPortfolio(data, userId, Math.max(0, performance.now() - snapshot.startedAt)).then(value => {
      if (!cancelled) setPortfolio(value);
    }).catch(() => {if (!cancelled) {setPortfolio(null); setFailed(true); setMessage("The portfolio could not be verified. Refresh to try again.");}});
    return () => {cancelled = true;};
  }, [snapshot, userId, tick, paused, failed]);
  const status = paused === "offline" ? "Offline. Updates are paused and current values are unknown." :
    message || (!snapshot ? "Loading your complete portfolio…" : "All saved plans included. Updates refresh automatically while this page is visible.");
  function downloadAudit() {
    if (!snapshot?.audit || failed || paused !== null) return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot.audit,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="nivedge-closed-paper-audit.json";
    link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <>
    <div className={styles.sectionHead}>
      <p role="status">{status}</p>
      <button type="button" disabled={refreshing || paused !== null} onClick={() => void refresh()}>Refresh portfolio</button>
    </div>
    {portfolio && snapshot ? <PaperTradeListView portfolio={portfolio} detailBasePath="/development/paper?requestId=" snapshotEvaluatedAt={snapshot.data.evaluatedAt} currentSnapshot={!failed && paused !== "offline"} /> : null}
    {snapshot && portfolio && !failed && paused === null && snapshot.outcomes && <ClosedPaperOutcomes data={snapshot.outcomes} />}
    {snapshot && portfolio && !failed && paused === null && <section className={styles.detail} aria-labelledby="paper-audit-title">
      <h2 id="paper-audit-title">Closed paper result audit</h2>
      <p>Reproduces closed simulated results from entry/exit prices, quantities and recorded simulated charges. Open positions, broker performance and expert rankings are excluded.</p>
      {snapshot.audit ? <>
        <p>Methodology: {snapshot.audit.methodologyVersion} · {snapshot.audit.recordCount} closed records.</p>
        <p>Input SHA-256: <code>{snapshot.audit.inputHash}</code></p>
        <p>Export the exact private calculation inputs, methodology and reproduced totals for review.</p>
        <button type="button" onClick={downloadAudit}>Download calculation audit (JSON)</button>
      </> : <p role="alert">The calculation audit could not be reproduced. No audit is available.</p>}
    </section>}
  </>;
}
