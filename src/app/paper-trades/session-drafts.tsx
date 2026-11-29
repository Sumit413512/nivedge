"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { instrumentHref, readUnderlying } from "@/modules/options/instrument-context";
import { draftKey, estimateManualDraft, readManualDrafts, removeManualDraft, exportManualDrafts, importManualDrafts, manualDraftBackupMaxBytes, type ManualDraft } from "@/modules/paper-trading/manual-drafts";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {style: "currency", currency: "INR"});

export function SessionDrafts() {
  const [drafts, setDrafts] = useState<ManualDraft[] | null>(null);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [restoring, setRestoring] = useState(false);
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
      setNotice("Backup download requested. It contains your hypothetical inputs and journal notes; keep it private.");
      setError(false);
    } catch { setError(true); setNotice(""); }
  }

  async function restoreBackup(file: File) {
    setRestoring(true); setNotice("");
    try {
      if (file.size > manualDraftBackupMaxBytes) throw new RangeError("Choose a Nivedge backup smaller than 128 KB.");
      const result = importManualDrafts(await file.text());
      setDrafts(result.drafts); setError(false);
      setNotice(`Restored ${result.added} drafts. Kept ${result.skipped} existing drafts unchanged. Download a backup before closing this tab.`);
    } catch (cause) {
      setNotice(cause instanceof RangeError ? cause.message : "Backup could not be restored. Choose a valid Nivedge paper-drafts JSON file and ensure browser storage is available. Existing drafts were not changed.");
    } finally { setRestoring(false); }
  }

  return (
    <section className={styles.panel} aria-labelledby="session-drafts-title">
      <div className={styles.heading}>
        <div><p className={styles.eyebrow}>Paper workspace</p><h2 id="session-drafts-title">This tab's paper drafts</h2></div>
        <span>SESSION ONLY</span>
      </div>
      <p className={styles.intro}>Drafts and journal notes are stored in this browser tab. They contain hypothetical inputs and are separate from account trade history.</p>
      <div className={styles.transfer}>
        <p>Download a backup before closing the tab. Restore it here to continue on another device. Backups are not account sync or evidence of executed trades.</p>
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
      {drafts?.length === 0 && <p className={styles.empty}>No drafts in this tab.</p>}
      <ul className={styles.drafts}>
        {drafts?.map(draft => {
          const key = draftKey(draft);
          const symbol = readUnderlying(draft.symbol);
          if (!symbol) return null;
          return (
            <li key={key}>
              <div className={styles.draftHead}><Link href={instrumentHref("/trader", symbol, draft.expiry, "#paper-trade", draft.strike, draft.optionSide)}><strong>Reopen {symbol} draft</strong></Link><span>SAVED DRAFT</span></div>
              <p className={styles.contract}>{draft.expiry ?? "No expiry"}{draft.strike ? ` · Strike ${draft.strike}` : ""}{draft.optionSide ? ` · ${draft.optionSide.toUpperCase()}` : ""} · {draft.direction} · Planned risk {money.format(estimateManualDraft(draft).risk)}</p>
              {draft.note && <blockquote>{draft.note}</blockquote>}
              <button className={styles.remove} type="button" onClick={() => {
                try { setDrafts(removeManualDraft(key)); setError(false); } catch { setError(true); }
              }}>Remove {symbol} draft</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

