"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import {
  brokerContractHref,
  type BrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import {
  appendBrokerDerivativePaperJournalNote,
  brokerDerivativePaperJournalChangedEventName,
  readBrokerDerivativePaperJournal,
  type BrokerDerivativePaperJournalEntry
} from "@/modules/paper-trading/broker-derivative-paper-journal";
import {
  brokerDerivativePaperJournalBackupByteLimit,
  createBrokerDerivativePaperJournalBackup,
  importBrokerDerivativePaperJournalBackup
} from "@/modules/paper-trading/broker-derivative-paper-journal-backup";
import { BrokerDerivativeReviewAnalyticsPanel } from "./broker-derivative-review-analytics";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

function derivativeScope(instrument?: BrokerWorkflowInstrument) {
  return instrument?.exchange === "NFO" || instrument?.exchange === "BFO"
    ? instrument.instrument
    : null;
}

function signedMoney(value: number) {
  const absolute = money.format(Math.abs(value));
  return value > 0 ? "+" + absolute : value < 0 ? "-" + absolute : money.format(0);
}

function noteId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "review_" + Date.now().toString(36);
}

export function BrokerDerivativeDurableJournal({
  instrument
}: {
  readonly instrument?: BrokerWorkflowInstrument;
}) {
  const scope = derivativeScope(instrument);
  const [entries, setEntries] = useState<BrokerDerivativePaperJournalEntry[] | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [transferBusy, setTransferBusy] = useState(false);

  const visible = useMemo(() => {
    if (!entries) return null;
    if (instrument && !scope) return [];
    if (!scope) return entries;
    return entries.filter(entry => entry.position.draft.instrument === scope);
  }, [entries, instrument, scope]);

  const summary = useMemo(() => {
    if (!visible) return null;
    return {
      total: visible.length,
      notes: visible.reduce((sum, entry) => sum + entry.notes.length, 0),
      closedNet: visible.reduce((sum, entry) => sum + entry.position.netResultAfterPlanCosts, 0)
    };
  }, [visible]);

  useEffect(() => {
    const reload = () => {
      try {
        setEntries(readBrokerDerivativePaperJournal());
        setNotice("");
      } catch {
        setNotice("Durable browser derivative review journal could not be read.");
      }
    };
    reload();
    window.addEventListener(brokerDerivativePaperJournalChangedEventName, reload);
    return () => window.removeEventListener(brokerDerivativePaperJournalChangedEventName, reload);
  }, []);

  if (instrument && !scope) return null;

  function addNote(event: FormEvent<HTMLFormElement>, entry: BrokerDerivativePaperJournalEntry) {
    event.preventDefault();
    const note = draftNotes[entry.id] ?? "";
    try {
      const result = appendBrokerDerivativePaperJournalNote(entry.id, noteId(), note);
      setEntries(result.entries);
      setDraftNotes(current => ({ ...current, [entry.id]: "" }));
      setNotice("Review note saved to this browser journal.");
      window.dispatchEvent(new Event(brokerDerivativePaperJournalChangedEventName));
    } catch {
      setNotice("Review note was not saved. Keep it non-empty and within the journal limits.");
    }
  }


  function exportBackup() {
    try {
      const payload = createBrokerDerivativePaperJournalBackup();
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "nivedge-derivative-review-backup-" +
        new Date().toISOString().slice(0, 10) + ".json";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Full derivative review backup exported. It contains simulated results and review notes only.");
    } catch {
      setNotice("Derivative review backup could not be exported.");
    }
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > brokerDerivativePaperJournalBackupByteLimit) {
      setNotice("Review backup is larger than the supported 1 MB limit.");
      return;
    }
    setTransferBusy(true);
    try {
      const result = importBrokerDerivativePaperJournalBackup(await file.text());
      setEntries(result.entries);
      setNotice(
        "Review backup restored: " +
        result.addedEntries + " new result(s), " +
        result.mergedNotes + " merged note(s), " +
        result.unchangedEntries + " already present."
      );
      window.dispatchEvent(new Event(brokerDerivativePaperJournalChangedEventName));
    } catch {
      setNotice("Review backup was rejected because it is malformed, tampered, conflicting, or outside journal limits.");
    } finally {
      setTransferBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="broker-derivative-durable-journal-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Durable derivative review</p>
          <h2 id="broker-derivative-durable-journal-title">Broker-linked paper review journal</h2>
        </div>
        <span>LOCAL BROWSER HISTORY</span>
      </div>

      <p className={styles.intro}>
        Closed simulated NFO/BFO positions appear here only after you explicitly save them from the session desk.
        This journal survives browser restarts on this device and now supports explicit portable backup/restore. It is not broker history,
        not synced account history, and never turns a broker symbol into a published Research opportunity.
      </p>

      {summary ? (
        <dl className={styles.summary} aria-label="Durable derivative review summary">
          <div><dt>Archived results</dt><dd>{summary.total}</dd></div>
          <div><dt>Review notes</dt><dd>{summary.notes}</dd></div>
          <div><dt>Closed net scenario</dt><dd>{signedMoney(summary.closedNet)}</dd></div>
          <div><dt>Execution</dt><dd>Disabled</dd></div>
        </dl>
      ) : (
        <p className={styles.status} role="status">Reading durable derivative review journal.</p>
      )}

      <div className={styles.transfer}>
        <p>
          Backup and restore always use the full validated derivative review journal, even when this page is filtered to one contract.
          Restore merges matching closed-position identities and review notes without silently overwriting conflicts.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            disabled={entries === null || transferBusy}
            onClick={exportBackup}
          >
            Export full review backup
          </button>
          <label>
            {transferBusy ? "Restoring…" : "Restore review backup"}
            <input
              type="file"
              accept="application/json,.json"
              disabled={transferBusy}
              onChange={importBackup}
            />
          </label>
        </div>
      </div>

      {notice ? <p className={styles.status} role="status">{notice}</p> : null}

      {visible && visible.length > 0 ? (
        <BrokerDerivativeReviewAnalyticsPanel entries={visible} />
      ) : null}

      {visible?.length === 0 ? (
        <div className={styles.empty}>
          <strong>
            {scope
              ? "No archived derivative review for " + scope + " in this browser."
              : "No broker-linked derivative results have been archived in this browser."}
          </strong>
          <p>Close a simulated derivative position, then explicitly save that closed result to this review journal.</p>
        </div>
      ) : null}

      <ul className={styles.drafts}>
        {visible?.map(entry => {
          const position = entry.position;
          const contractHref = brokerContractHref(position.draft.exchange, position.draft.symbol);
          return (
            <li key={entry.id}>
              <div className={styles.draftHead}>
                <div>
                  <small>
                    {position.draft.exchange} · {position.draft.instrumentType} · expiry {position.draft.expiry}
                  </small>
                  <strong>{position.draft.symbol}</strong>
                </div>
                <span>ARCHIVED REVIEW</span>
              </div>

              <dl className={styles.draftMetrics}>
                <div><dt>Direction</dt><dd>{position.draft.direction}</dd></div>
                <div><dt>Lots</dt><dd>{position.draft.lots}</dd></div>
                <div><dt>Entry</dt><dd>{money.format(position.entry.price)}</dd></div>
                <div><dt>Exit</dt><dd>{money.format(position.exit.price)}</dd></div>
                <div><dt>Exit reason</dt><dd>{position.exitReason.replaceAll("_", " ")}</dd></div>
                <div><dt>Net scenario</dt><dd>{signedMoney(position.netResultAfterPlanCosts)}</dd></div>
                <div><dt>Closed</dt><dd>{new Date(position.closedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</dd></div>
                <div><dt>Archived</dt><dd>{new Date(entry.archivedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</dd></div>
                <div><dt>Notes</dt><dd>{entry.notes.length}</dd></div>
              </dl>

              {entry.notes.length ? (
                <div className={styles.journalNotes} aria-label={"Review notes for " + position.draft.symbol}>
                  {entry.notes.map(note => (
                    <blockquote key={note.id}>
                      <p>{note.note}</p>
                      <small>{new Date(note.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</small>
                    </blockquote>
                  ))}
                </div>
              ) : null}

              <form className={styles.journalNoteForm} onSubmit={event => addNote(event, entry)}>
                <label htmlFor={"review-note-" + entry.id}>Add review note</label>
                <textarea
                  id={"review-note-" + entry.id}
                  value={draftNotes[entry.id] ?? ""}
                  maxLength={2000}
                  onChange={event => setDraftNotes(current => ({ ...current, [entry.id]: event.target.value }))}
                  placeholder="What worked, what failed, and what should change next time?"
                />
                <button type="submit">Save review note</button>
              </form>

              {contractHref ? (
                <div className={styles.draftActions}>
                  <Link className={styles.reopen} href={contractHref}>Re-open verified contract workspace</Link>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
