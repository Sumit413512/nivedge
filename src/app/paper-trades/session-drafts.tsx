"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { IndianOptionsUnderlying } from "@/domain/options-market-data";
import { instrumentHref, readUnderlying, type OptionSide } from "@/modules/options/instrument-context";
import { draftKey, estimateManualDraft, readManualDrafts, removeManualDraft, exportManualDrafts, importManualDrafts, manualDraftBackupMaxBytes, type ManualDraft } from "@/modules/paper-trading/manual-drafts";
import {
  calculateManualDraftReferenceComparison,
  readManualDraftReferenceEvidence,
  removeManualDraftReferenceEvidence
} from "@/modules/paper-trading/manual-draft-reference-evidence";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {style: "currency", currency: "INR"});
function signedMoney(value: number): string {
  const formatted = money.format(value);
  return value > 0 ? "+" + formatted : formatted;
}

function signedTicks(value: number): string {
  const formatted = value.toLocaleString("en-IN");
  return value > 0 ? "+" + formatted : formatted;
}

const referenceTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true
});

interface SessionDraftsProps {
  readonly symbol?: IndianOptionsUnderlying;
  readonly expiry?: string;
  readonly strike?: number;
  readonly optionSide?: OptionSide;
}

export function SessionDrafts({ symbol, expiry, strike, optionSide }: SessionDraftsProps) {
  const [drafts, setDrafts] = useState<ManualDraft[] | null>(null);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [restoring, setRestoring] = useState(false);
  const visibleDrafts = useMemo(() => {
    if (!drafts) return null;
    return drafts.filter(draft => {
      if (symbol && readUnderlying(draft.symbol) !== symbol) return false;
      if (expiry !== undefined && draft.expiry !== expiry) return false;
      if (strike !== undefined && draft.strike !== strike) return false;
      if (optionSide !== undefined && draft.optionSide !== optionSide) return false;
      return true;
    });
  }, [drafts, symbol, expiry, strike, optionSide]);
  const summary = useMemo(() => {
    if (!visibleDrafts) return null;
    const instruments = new Set(visibleDrafts.map(draft => readUnderlying(draft.symbol)).filter(Boolean));
    const totalRisk = visibleDrafts.reduce((sum, draft) => sum + estimateManualDraft(draft).risk, 0);
    return { count: visibleDrafts.length, instruments: instruments.size, totalRisk };
  }, [visibleDrafts]);
  useEffect(() => {
    try { setDrafts(readManualDrafts()); } catch { setError(true); }
  }, []);

  function downloadBackup() {
    try {
      const url = URL.createObjectURL(new Blob([exportManualDrafts()], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url; link.download = "nivedge-paper-drafts.json";
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Backup download requested. It contains your hypothetical inputs and journal notes; keep it private. Broker reference evidence is session-only and is not included.");
      setError(false);
    } catch { setError(true); setNotice(""); }
  }

  async function restoreBackup(file: File) {
    setRestoring(true); setNotice("");
    try {
      if (file.size > manualDraftBackupMaxBytes) throw new RangeError("Choose a Nivedge backup smaller than 128 KB.");
      const result = importManualDrafts(await file.text());
      setDrafts(result.drafts); setError(false);
      setNotice(`Restored ${result.added} drafts. Kept ${result.skipped} existing drafts unchanged. Broker reference evidence is not restored from draft backups. Download a backup before closing this tab.`);
    } catch (cause) {
      setNotice(cause instanceof RangeError ? cause.message : "Backup could not be restored. Choose a valid Nivedge paper-drafts JSON file and ensure browser storage is available. Existing drafts were not changed.");
    } finally { setRestoring(false); }
  }

  return (
    <section className={styles.panel} aria-labelledby="session-drafts-title">
      <div className={styles.heading}>
        <div><p className={styles.eyebrow}>Draft desk</p><h2 id="session-drafts-title">Plans saved in this tab</h2></div>
        <span>SESSION ONLY</span>
      </div>
      <p className={styles.intro}>Drafts and journal notes are stored only in this browser tab. They are hypothetical inputs—not fills, positions or account performance.</p>
      {symbol ? (
        <p className={styles.scope}>
          Showing this tab&apos;s drafts for <strong>{symbol}</strong>
          {expiry ? ` · ${expiry}` : ""}
          {strike !== undefined ? ` · strike ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 }).format(strike)}` : ""}
          {optionSide ? ` · ${optionSide.toUpperCase()}` : ""}. Backup and restore still cover every draft in this tab.
        </p>
      ) : null}
      {summary ? (
        <dl className={styles.summary} aria-label="Session draft summary">
          <div><dt>Draft plans</dt><dd>{summary.count}</dd></div>
          <div><dt>Instruments</dt><dd>{summary.instruments}</dd></div>
          <div><dt>Combined planned risk</dt><dd>{money.format(summary.totalRisk)}</dd></div>
          <div><dt>Storage</dt><dd>Browser tab</dd></div>
        </dl>
      ) : <p className={styles.status} role="status">Reading this tab's drafts.</p>}
      <div className={styles.transfer}>
        <p>Download a backup before closing the tab. Restore it here to continue on another device. Backups are not account sync or evidence of executed trades. Broker reference evidence stays session-only and is intentionally excluded from these backups.</p>
        <div className={styles.actions}>
        <button type="button" disabled={!drafts?.length || restoring} onClick={downloadBackup}>Download draft backup</button>
        <label>Restore draft backup<input type="file" accept=".json,application/json" disabled={restoring} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void restoreBackup(file);
        }} /></label>
        </div>
      </div>
      {restoring && <p className={styles.status} role="status">Validating backup.</p>}
      {notice && <p className={styles.status} role="status">{notice}</p>}
      {error && <p className={styles.status} role="status">Draft storage could not be accessed or updated.</p>}
      {visibleDrafts?.length === 0 && (
        <div className={styles.empty}>
          <strong>{symbol ? `No ${symbol} drafts match this selection.` : "No drafts in this tab."}</strong>
          <p>{symbol ? "The selected instrument context is still active. Build a plan for it, or clear the filter to review every session draft." : "Choose an instrument first, then add your own entry, stop, target and size."}</p>
          <div className={styles.emptyActions}>
            {symbol ? <Link href={instrumentHref("/trader", symbol, expiry, "#paper-trade", strike, optionSide)}>Build {symbol} plan</Link> : <Link href="/markets">Find an instrument</Link>}
            {symbol ? <Link className={styles.secondaryEmptyAction} href="/paper-trades">Show all session drafts</Link> : null}
          </div>
        </div>
      )}
      <ul className={styles.drafts}>
        {visibleDrafts?.map(draft => {
          const key = draftKey(draft);
          const symbol = readUnderlying(draft.symbol);
          const estimate = estimateManualDraft(draft);
          const referenceEvidence =
            readManualDraftReferenceEvidence(draft);
          const referenceComparison =
            referenceEvidence
              ? calculateManualDraftReferenceComparison(
                  draft,
                  referenceEvidence
                )
              : null;
          if (!symbol) return null;
          return (
            <li key={key}>
              <div className={styles.draftHead}><div><small>{draft.expiry ?? "Cash / no expiry"}{draft.strike ? ` · ${draft.strike}` : ""}{draft.optionSide ? ` ${draft.optionSide.toUpperCase()}` : ""}</small><strong>{symbol}</strong></div><span>SAVED DRAFT</span></div>
              <dl className={styles.draftMetrics}>
                <div><dt>Direction</dt><dd>{draft.direction}</dd></div>
                <div><dt>Quantity</dt><dd>{draft.quantity}</dd></div>
                <div><dt>Entry</dt><dd>{money.format(draft.entry)}</dd></div>
                <div><dt>Stop</dt><dd>{money.format(draft.stop)}</dd></div>
                <div><dt>Target</dt><dd>{draft.target === null ? "Not set" : money.format(draft.target)}</dd></div>
                <div><dt>Planned risk</dt><dd>{money.format(estimate.risk)}</dd></div>
              </dl>
              {referenceEvidence ? (
                <aside
                  className={styles.referenceEvidence}
                  aria-label="Saved broker reference evidence"
                >
                  <div className={styles.referenceEvidenceHead}>
                    <strong>BROKER REFERENCE</strong>
                    <span>SESSION EVIDENCE</span>
                  </div>
                  <dl className={styles.referenceEvidenceFacts}>
                    <div>
                      <dt>Contract</dt>
                      <dd>{referenceEvidence.reference.instrument}</dd>
                    </div>
                    <div>
                      <dt>Reference LTP</dt>
                      <dd>{money.format(referenceEvidence.reference.price)}</dd>
                    </div>
                    <div>
                      <dt>Lot size</dt>
                      <dd>{referenceEvidence.reference.lotSize.toLocaleString("en-IN")}</dd>
                    </div>
                    <div>
                      <dt>Tick size</dt>
                      <dd>{money.format(referenceEvidence.reference.tickSize)}</dd>
                    </div>
                    <div>
                      <dt>Observed</dt>
                      <dd>{referenceTime.format(new Date(referenceEvidence.reference.observedAt))}</dd>
                    </div>
                    <div>
                      <dt>Source</dt>
                      <dd>{referenceEvidence.reference.sourceLabel}</dd>
                    </div>
                    <div>
                      <dt>Snapshot age at load</dt>
                      <dd>{(referenceEvidence.reference.ageMs / 1000).toFixed(1)}s</dd>
                    </div>
                    <div>
                      <dt>Attached to draft</dt>
                      <dd>{referenceTime.format(new Date(referenceEvidence.attachedAt))}</dd>
                    </div>
                  </dl>
                  {referenceComparison ? (
                    <section
                      className={styles.referenceComparison}
                      aria-label="Plan versus saved broker reference"
                    >
                      <div className={styles.referenceComparisonHead}>
                        <strong>Plan vs saved reference</strong>
                        <span>DESCRIPTIVE ONLY</span>
                      </div>
                      <dl>
                        <div>
                          <dt>Entry relationship</dt>
                          <dd>
                            {referenceComparison.relation === "equal"
                              ? "At saved reference"
                              : referenceComparison.relation === "above"
                                ? "Above saved reference"
                                : "Below saved reference"}
                          </dd>
                        </div>
                        <div>
                          <dt>Entry delta</dt>
                          <dd>{signedMoney(referenceComparison.entryDifference)}</dd>
                        </div>
                        <div>
                          <dt>Tick distance</dt>
                          <dd>{signedTicks(referenceComparison.entryDifferenceTicks)} ticks</dd>
                        </div>
                        <div>
                          <dt>Planned lots</dt>
                          <dd>
                            {referenceComparison.plannedLots.toLocaleString("en-IN")}
                            {referenceComparison.plannedLots === 1 ? " lot" : " lots"}
                          </dd>
                        </div>
                      </dl>
                      <p>
                        This compares your saved hypothetical entry with the
                        saved broker LTP only. It is not slippage, execution
                        quality, edge, profitability, a recommendation or a
                        current quote.
                      </p>
                    </section>
                  ) : null}
                  <div className={styles.referenceEvidenceActions}>
                    <Link
                      href={instrumentHref(
                        "/development/trader",
                        symbol,
                        draft.expiry,
                        "#paper-trade",
                        draft.strike,
                        draft.optionSide
                      )}
                    >
                      Refresh broker reference
                    </Link>
                    <Link
                      href={instrumentHref(
                        "/development/options",
                        symbol,
                        draft.expiry,
                        "",
                        draft.strike,
                        draft.optionSide
                      )}
                    >
                      Review development Option Chain
                    </Link>
                  </div>
                  <p>
                    This records the broker reference used when this paper
                    draft was saved. The refresh action re-requests the exact
                    contract through the protected development Zerodha flow;
                    this saved value is never treated as current. It is not a fill, executable quote,
                    broker order, position, account history or performance
                    evidence. It is not included in draft backup files.
                  </p>
                </aside>
              ) : null}
              {draft.note && <blockquote>{draft.note}</blockquote>}
              <div className={styles.draftActions}>
                <Link className={styles.reopen} href={instrumentHref("/trader", symbol, draft.expiry, "#paper-trade", draft.strike, draft.optionSide)}>Reopen {symbol} draft</Link>
                <button className={styles.remove} type="button" onClick={() => {
                  try {
                    const remaining = removeManualDraft(key);
                    setDrafts(remaining);
                    setError(false);
                    try {
                      removeManualDraftReferenceEvidence(key);
                    } catch {
                      setError(true);
                    }
                  } catch {
                    setError(true);
                  }
                }}>Remove {symbol} draft</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

