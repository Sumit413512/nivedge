"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { decodePaperHistoryCursor, parseDevelopmentPaperHistoryResponse, type DevelopmentPaperHistory } from "@/modules/paper-trading/development-history";
import { isPaperUuid } from "@/modules/paper-trading/development-api";
import type { PaperTradingAggregate } from "@/modules/paper-trading/repository";
import type { PaperJournalAggregate } from "@/modules/paper-trading/journal-repository";
import { DevelopmentPaperPlan } from "./plan";
import styles from "./paper.module.css";

const date = (value: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value));
export function DevelopmentPaperWorkspace({ userId, requestId }: { userId: string; requestId?: string }) {
  const [history, setHistory] = useState<DevelopmentPaperHistory>({ items: [], nextCursor: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const active = useRef<AbortController | null>(null);
  const requestedCursor = useRef<string | null>(null);
  const load = useCallback(async (cursor: string | null) => {
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    requestedCursor.current = cursor;
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/development/paper/history${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store", signal: controller.signal });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) { setHistory({ items: [], nextCursor: null }); setLoaded(false); }
        if (response.status === 401) throw new Error("Your session ended. Sign in from your development account.");
        if (response.status === 403) throw new Error("Paper-plan access is unavailable for this account.");
        throw new Error("Unable to load saved plans. Try again.");
      }
      const page = parseDevelopmentPaperHistoryResponse(await response.json(), userId, cursor ? decodePaperHistoryCursor(cursor) : null);
      if (!controller.signal.aborted) {
        setHistory(previous => ({ items: cursor ? [...previous.items, ...page.items.filter(item => !previous.items.some(old => old.requestId === item.requestId))] : page.items, nextCursor: page.nextCursor }));
        setLoaded(true);
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load saved plans.");
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }, [userId]);
  useEffect(() => { void load(null); return () => active.current?.abort(); }, [load]);
  const updateSummary = useCallback((trading: PaperTradingAggregate, journal: PaperJournalAggregate) => {
    const status = trading.request.status;
    setHistory(previous => ({ ...previous, items: previous.items.map(item => item.requestId === trading.request.id ? {
      ...item, status,
      revision: trading.revision, journalRevision: journal.revision, noteCount: journal.context.journal.length
    } : item) }));
  }, []);
  const accessDenied = useCallback(() => {
    active.current?.abort(); requestedCursor.current = null; setHistory({items: [], nextCursor: null}); setLoaded(false); setLoading(false);
    setError("Paper-plan access ended. Return to your development account.");
  }, []);
  return <div className={styles.workspace}>
    <section aria-labelledby="saved-paper-history" className={styles.history}>
      <div className={styles.sectionHead}><h2 id="saved-paper-history">Your saved plans</h2><button type="button" onClick={() => void load(null)} disabled={loading}>Refresh plans</button></div>
      {loading && <p role="status">Loading saved plans…</p>}
      {error && <p role="alert" className={styles.notice}>{error} <button type="button" onClick={() => void load(requestedCursor.current)} disabled={loading}>Retry loading</button></p>}
      {loaded && !loading && history.items.length === 0 && <p>No saved paper plans yet. Plans will appear here after they are saved through an approved setup.</p>}
      <ol className={styles.plans}>{history.items.map(item => <li key={item.requestId}>
        <Link href={`/development/paper?requestId=${item.requestId}`} aria-current={requestId?.toLowerCase() === item.requestId ? "page" : undefined}>
          <strong>{item.symbol}</strong><span>{item.side === "buy" ? "Buy" : "Sell"} · Qty {item.quantity} · {item.status}</span>
          <span>Plan reference {item.requestId.slice(0, 8)} · {item.market}</span>
          <span>{date(item.createdAt)} IST · {item.noteCount} {item.noteCount === 1 ? "note" : "notes"}</span>
        </Link>
      </li>)}</ol>
      {history.nextCursor && <button type="button" disabled={loading} onClick={() => void load(history.nextCursor)}>Load older plans</button>}
    </section>
    {requestId ? isPaperUuid(requestId) ? <DevelopmentPaperPlan key={requestId.toLowerCase()} requestId={requestId.toLowerCase()} userId={userId} onChange={updateSummary} onAccessDenied={accessDenied} /> : <p role="alert">This paper-plan link is invalid. Choose a saved plan.</p> : <section className={styles.prompt}><h2>Choose a paper plan</h2><p>Open a saved plan to review its setup, manage its paper position or add a journal note.</p></section>}
  </div>;
}
