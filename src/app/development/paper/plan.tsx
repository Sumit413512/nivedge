"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { PaperTradeDetailView } from "@/components/paper-trading/paper-trade-detail-view";
import { projectPaperTradeDetailSnapshot } from "@/modules/paper-trading/trade-detail-read-model";
import { validateDevelopmentPaperResult, type DevelopmentPaperCommand } from "@/modules/paper-trading/development-api";
import type { PaperTradingAggregate } from "@/modules/paper-trading/repository";
import type { PaperJournalAggregate } from "@/modules/paper-trading/journal-repository";
import type { PaperJournalKind } from "@/domain/paper-trade-context";
import styles from "./paper.module.css";
import {usePrivateReadRefresh} from "./use-private-read-refresh";

interface PlanState { trading: PaperTradingAggregate; journal: PaperJournalAggregate }
export function DevelopmentPaperPlan({ userId, requestId, onChange, onAccessDenied }: { userId: string; requestId: string; onChange: (trading: PaperTradingAggregate, journal: PaperJournalAggregate) => void; onAccessDenied: () => void }) {
  const [record, setRecord] = useState<PlanState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<PaperJournalKind>("plan_note");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [stopLoss, setStopLoss] = useState("");
  const [target, setTarget] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [synchronized, setSynchronized] = useState(false);
  const latest = useRef<PlanState | null>(null);
  const readBlocked = useRef(false);
  const pending = useRef<DevelopmentPaperCommand | null>(null);
  const locked = useRef(false);
  const lifetime = useRef<AbortController | null>(null);
  const focus = useRef<HTMLDivElement>(null);
  const load = useCallback(async (signal: AbortSignal) => {
    readBlocked.current = false;
    const response = await fetch(`/api/development/paper?requestId=${requestId}`, { cache: "no-store", signal });
    if (!response.ok) {
      if ([401, 403, 404].includes(response.status) && !signal.aborted) {
        latest.current = null; setRecord(null); readBlocked.current = true;
        if (response.status !== 404) {setNote(""); pending.current = null; setUncertain(false); onAccessDenied();}
      }
      throw new Error(response.status === 404 ? "This paper plan was not found for your account." : response.status === 401 ? "Your session ended. Sign in again." : response.status === 403 ? "Paper-plan access is unavailable for this account." : "Unable to load this plan. Try again.");
    }
    const value = validateDevelopmentPaperResult(await response.json(), userId, requestId);
    if (!value.trading || !value.journal) throw new Error("The saved plan could not be verified.");
    if (!signal.aborted) {
      const previous = latest.current;
      if (previous && (previous.trading.revision > value.trading.revision || previous.journal.revision > value.journal.revision)) return;
      const next = {trading: value.trading, journal: value.journal};
      latest.current = next; setRecord(next); setSynchronized(true); readBlocked.current = false;
      onChange(value.trading, value.journal);
    }
  }, [userId, requestId, onChange, onAccessDenied]);
  useEffect(() => {
    const controller = new AbortController(); lifetime.current = controller;
    return () => controller.abort();
  }, []);
  const read = useCallback(async (signal: AbortSignal) => {
    if (locked.current) return "ok" as const;
    try {await load(signal); if (!signal.aborted) {setLoading(false); if (!pending.current) setError("");} return "ok" as const;}
    catch (cause) {
      if (!signal.aborted) {setLoading(false); setSynchronized(false); setError(cause instanceof Error ? cause.message : "Unable to update this plan.");}
      if (readBlocked.current) return "blocked" as const;
      throw cause;
    }
  }, [load]);
  const readFailed = useCallback(() => {setLoading(false); setSynchronized(false); setError(pending.current ? "The last change could not be confirmed. Retry that same change before making another." : "Automatic updates are unavailable. Reload the plan before making a new change.");}, []);
  const {refresh, refreshing, paused} = usePrivateReadRefresh(read, readFailed, !busy);
  const model = useMemo(() => record ? projectPaperTradeDetailSnapshot(record.trading, record.journal, userId, requestId) : null, [record, userId, requestId]);
  const focusedRequestId = model?.request.requestId;
  useEffect(() => { if (focusedRequestId) focus.current?.focus(); }, [focusedRequestId]);
  async function submit(command: DevelopmentPaperCommand) {
    const controller = lifetime.current;
    if (!controller || locked.current) return;
    locked.current = true; setBusy(true); setError(""); setMessage(""); pending.current = command;
    try {
      const response = await fetch("/api/development/paper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command), signal: controller.signal });
      if (response.status >= 500) throw new Error("The change could not be confirmed. Retry the same change before making another.");
      if (!response.ok) {
        pending.current = null; setUncertain(false);
        if (response.status === 401 || response.status === 403) {latest.current = null; setRecord(null); setSynchronized(false); onAccessDenied();}
        if (response.status === 409) { await load(controller.signal); setError("The plan changed or this action is no longer available. Review the latest plan before trying again."); }
        else setError(response.status === 401 ? "Your session ended. Sign in again." : response.status === 403 ? "You no longer have access to change this plan." : "This change could not be saved. Check the plan inputs and try again.");
        return;
      }
      const value = validateDevelopmentPaperResult(await response.json(), userId, requestId);
      if (value.status === "fill_unavailable" || value.status === "waiting") {
        pending.current = null; setUncertain(false);
        setMessage(value.status === "waiting" ? "The order limit has not been reached. No fill was created." : "An approved fresh quote is unavailable for this plan. No fill was created.");
        return;
      }
      if (!value.trading || !value.journal) throw new Error("The change could not be confirmed. Retry the same change.");
      pending.current = null; setUncertain(false); setConfirmCancel(false); setConfirmClose(false);
      if (command.operation === "append_note") setNote("");
      setMessage(command.operation === "append_note" ? "Journal note saved." : command.operation === "cancel" ? "Paper plan cancelled." : command.operation === "expire" ? "Paper plan marked expired." : command.operation === "prepare" ? "Paper plan prepared. An approved fresh quote is required to open a position." : command.operation === "open" ? "Simulated position opened." : "Simulated position closed. P&L includes recorded simulated charges.");
      // An idempotency receipt may be historical. Always reload current state.
      try { await load(controller.signal); }
      catch { if (!controller.signal.aborted) setError("Your change was saved, but the latest plan could not be loaded. Reload the plan."); }
    } catch (cause) {
      if (!controller.signal.aborted) { setUncertain(pending.current !== null); setError(cause instanceof Error ? cause.message : "The change could not be confirmed. Retry the same change."); }
    } finally { locked.current = false; if (!controller.signal.aborted) setBusy(false); }
  }
  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record || !synchronized || paused || pending.current || !note.trim() || new TextEncoder().encode(note.trim()).length > 4000) return;
    void submit({ operation: "append_note", requestId, mutationId: crypto.randomUUID(), expectedRevision: record.journal.revision, details: { id: crypto.randomUUID(), kind, note: note.trim() } });
  }
  function transition(operation: "cancel" | "expire" | "prepare" | "close") {
    if (!record || !synchronized || paused || pending.current) return;
    void submit({ operation, requestId, mutationId: crypto.randomUUID(), expectedRevision: record.trading.revision, details: {} });
  }
  const tooLong = new TextEncoder().encode(note.trim()).length > 4000;
  const windowEnded = record ? Date.now() >= Date.parse(record.trading.request.expiresAt) : false;
  const price = (value: string) => value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) > 0 && Number(value) <= 1_000_000_000;
  const validRisk = price(stopLoss) && (!target.trim() || price(target));
  function openPosition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record || !synchronized || paused || pending.current || !validRisk) return;
    void submit({ operation: "open", requestId, mutationId: crypto.randomUUID(), expectedRevision: record.trading.revision, details: { stopLoss: Number(stopLoss), ...(target.trim() ? { target: Number(target) } : {}) } });
  }
  return <section className={styles.detail} aria-label="Selected paper plan" aria-busy={busy || loading}>
    <div className={styles.sectionHead}><h2>Selected plan</h2><button type="button" onClick={() => void refresh()} disabled={busy || refreshing || paused !== null}>Reload plan</button></div>
    <p role="status">{paused === "offline" ? "Offline. Automatic updates and new changes are paused." : "Plan changes and automatic exits update while this page is visible."}</p>
    {loading && <p role="status">Loading paper plan…</p>}
    {error && <p role="alert" className={styles.notice}>{error}</p>}
    <p role="status" aria-live="polite">{message}</p>
    {uncertain && <button type="button" disabled={busy} onClick={() => { if (pending.current) void submit(pending.current); }}>Retry last change</button>}
    {model && record && <>
      <div ref={focus} tabIndex={-1} aria-label="Paper plan details"><PaperTradeDetailView trade={model} /></div>
      {record.trading.request.status === "draft" && !windowEnded && <section className={styles.actions} aria-label="Prepare paper plan"><p>Prepare this plan to wait for approved market data. Preparation does not create a fill.</p><button type="button" disabled={busy || uncertain || !synchronized || paused !== null} onClick={() => transition("prepare")}>Prepare paper plan</button></section>}
      {record.trading.request.status === "awaiting_market_data" && !windowEnded && <section className={styles.actions} aria-labelledby="paper-open-heading"><h3 id="paper-open-heading">Open a simulated position</h3><p>Entry price and simulated charges come from approved fresh quote evidence. Risk levels must bound the resulting fill price.</p><form onSubmit={openPosition}>
        <label htmlFor="paper-stop-loss">Stop loss</label><input id="paper-stop-loss" type="number" inputMode="decimal" min="0" max="1000000000" step="any" required value={stopLoss} onChange={event => setStopLoss(event.target.value)} disabled={busy || uncertain || !synchronized || paused !== null} />
        <label htmlFor="paper-target">Target (optional)</label><input id="paper-target" type="number" inputMode="decimal" min="0" max="1000000000" step="any" value={target} onChange={event => setTarget(event.target.value)} disabled={busy || uncertain || !synchronized || paused !== null} />
        <button type="submit" disabled={busy || uncertain || !synchronized || paused !== null || !validRisk}>Open simulated position</button>
      </form></section>}
      {record.trading.request.status === "active" && <section className={styles.actions} aria-label="Close simulated position">{confirmClose ? <><p>Close this simulated position using an approved fresh exit quote? Its fills and journal will be kept.</p><button type="button" autoFocus disabled={busy || uncertain || !synchronized || paused !== null} onClick={() => transition("close")}>Confirm simulated close</button><button type="button" disabled={busy} onClick={() => setConfirmClose(false)}>Keep position open</button></> : <button type="button" disabled={busy || uncertain || !synchronized || paused !== null} onClick={() => setConfirmClose(true)}>Close simulated position</button>}</section>}
      <section aria-labelledby="paper-note-heading" className={styles.actions}><h3 id="paper-note-heading">Add a journal note</h3>
        <form onSubmit={addNote}>
          <label htmlFor="paper-note-kind">Note type</label><select id="paper-note-kind" value={kind} disabled={busy || uncertain || !synchronized || paused !== null} onChange={event => setKind(event.target.value === "review_note" ? "review_note" : event.target.value === "management_note" ? "management_note" : "plan_note")}><option value="plan_note">Plan note</option><option value="management_note">Management note</option><option value="review_note">Review note</option></select>
          <label htmlFor="paper-journal-note">Your note</label><textarea id="paper-journal-note" value={note} onChange={event => setNote(event.target.value)} maxLength={4000} rows={4} disabled={busy || uncertain || !synchronized || paused !== null} aria-describedby="paper-note-hint" />
          <p id="paper-note-hint">{tooLong ? "Shorten this note before saving." : "Notes are saved to this plan and cannot be edited."}</p>
          <button type="submit" disabled={busy || uncertain || !synchronized || paused !== null || !note.trim() || tooLong}>{busy ? "Saving…" : "Save journal note"}</button>
        </form>
      </section>
      {["draft", "awaiting_market_data"].includes(record.trading.request.status) && <section className={styles.actions} aria-label="Paper plan status">
        {windowEnded ? <><p>The plan window has ended.</p><button type="button" disabled={busy || uncertain || !synchronized || paused !== null} onClick={() => transition("expire")}>Mark plan expired</button></> : confirmCancel ? <><p>Cancel this paper plan? Its history and notes will be kept.</p><button type="button" autoFocus disabled={busy || uncertain || !synchronized || paused !== null} onClick={() => transition("cancel")}>Confirm cancellation</button><button type="button" disabled={busy} onClick={() => setConfirmCancel(false)}>Keep plan</button></> : <button type="button" disabled={busy || uncertain || !synchronized || paused !== null} onClick={() => setConfirmCancel(true)}>Cancel paper plan</button>}
      </section>}
    </>}
  </section>;
}
