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
import {
  brokerDerivativeReviewMarketTimeZone,
  brokerDerivativeReviewQueryLimit,
  defaultBrokerDerivativeReviewFilter,
  filterBrokerDerivativeReviewEntries,
  type BrokerDerivativeReviewFilter
} from "@/modules/paper-trading/broker-derivative-review-filter";
import {
  createBrokerDerivativeReviewReport,
  serializeBrokerDerivativeReviewReportCsv,
  serializeBrokerDerivativeReviewReportJson
} from "@/modules/paper-trading/broker-derivative-review-report";
import {
  brokerDerivativeReviewPresetLimit,
  brokerDerivativeReviewPresetNameCharacterLimit,
  createBrokerDerivativeReviewPreset,
  readBrokerDerivativeReviewPresets,
  removeBrokerDerivativeReviewPreset,
  type BrokerDerivativeReviewPreset
} from "@/modules/paper-trading/broker-derivative-review-presets";
import {
  brokerDerivativeReviewPresetBackupByteLimit,
  createBrokerDerivativeReviewPresetBackup,
  importBrokerDerivativeReviewPresetBackup
} from "@/modules/paper-trading/broker-derivative-review-preset-backup";
import { BrokerDerivativeReviewAnalyticsPanel } from "./broker-derivative-review-analytics";
import { BrokerDerivativeRiskNormalizedReviewPanel } from "./broker-derivative-risk-normalized-review";
import { BrokerDerivativeReviewCohortsPanel } from "./broker-derivative-review-cohorts";
import { BrokerDerivativePlanVsExitReviewPanel } from "./broker-derivative-plan-vs-exit-review";
import { BrokerDerivativeReviewScopeComparisonPanel } from "./broker-derivative-review-scope-comparison";
import { BrokerDerivativeSavedViewComparisonPanel } from "./broker-derivative-saved-view-comparison";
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

function reviewPresetId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "view_" + Date.now().toString(36);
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
  const [reviewFilter, setReviewFilter] = useState<BrokerDerivativeReviewFilter>(
    defaultBrokerDerivativeReviewFilter
  );
  const [reviewPresets, setReviewPresets] = useState<BrokerDerivativeReviewPreset[]>([]);
  const [reviewPresetName, setReviewPresetName] = useState("");
  const [selectedReviewPresetId, setSelectedReviewPresetId] = useState("");
  const [reviewPresetTransferBusy, setReviewPresetTransferBusy] = useState(false);

  const scopedEntries = useMemo(() => {
    if (!entries) return null;
    if (instrument && !scope) return [];
    if (!scope) return entries;
    return entries.filter(entry => entry.position.draft.instrument === scope);
  }, [entries, instrument, scope]);

  const filteredEntries = useMemo(() => {
    if (!scopedEntries) return null;
    return filterBrokerDerivativeReviewEntries(scopedEntries, reviewFilter);
  }, [scopedEntries, reviewFilter]);

  const summary = useMemo(() => {
    if (!scopedEntries) return null;
    return {
      total: scopedEntries.length,
      notes: scopedEntries.reduce((sum, entry) => sum + entry.notes.length, 0),
      closedNet: scopedEntries.reduce((sum, entry) => sum + entry.position.netResultAfterPlanCosts, 0)
    };
  }, [scopedEntries]);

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

  useEffect(() => {
    setReviewPresets(readBrokerDerivativeReviewPresets());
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

  function downloadReviewReport(format: "json" | "csv") {
    if (!scopedEntries) return;
    try {
      const report = createBrokerDerivativeReviewReport(
        scopedEntries,
        reviewFilter,
        scope
      );
      const payload = format === "json"
        ? serializeBrokerDerivativeReviewReportJson(report)
        : serializeBrokerDerivativeReviewReportCsv(report);
      const blob = new Blob(
        [payload],
        { type: format === "json" ? "application/json" : "text/csv;charset=utf-8" }
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        "nivedge-derivative-filtered-review-" +
        new Date().toISOString().slice(0, 10) +
        "." + format;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice(
        "Filtered simulated review " + format.toUpperCase() +
        " exported. It is not restorable and excludes review-note text."
      );
    } catch {
      setNotice("Filtered derivative review report could not be exported.");
    }
  }

  function saveReviewPreset() {
    try {
      const result = createBrokerDerivativeReviewPreset(
        reviewPresetId(),
        reviewPresetName,
        reviewFilter
      );
      setReviewPresets(result.presets);
      setSelectedReviewPresetId(result.preset.id);
      setReviewPresetName("");
      setNotice(
        "Saved browser-local review view. Free-text search was not persisted and the view is not part of journal backup."
      );
    } catch {
      setNotice(
        "Review view was not saved. Use a valid name and keep no more than " +
        brokerDerivativeReviewPresetLimit + " saved views."
      );
    }
  }

  function applyReviewPreset() {
    const preset = reviewPresets.find(item => item.id === selectedReviewPresetId);
    if (!preset) {
      setNotice("Choose a saved review view before applying it.");
      return;
    }
    setReviewFilter(preset.filter);
    setNotice(
      'Applied saved review view "' + preset.name +
      '". Free-text search is cleared by design.'
    );
  }

  function deleteReviewPreset() {
    if (!selectedReviewPresetId) {
      setNotice("Choose a saved review view before deleting it.");
      return;
    }
    try {
      const result = removeBrokerDerivativeReviewPreset(selectedReviewPresetId);
      setReviewPresets(result.presets);
      setSelectedReviewPresetId("");
      setNotice(
        result.status === "removed"
          ? "Saved review view removed from this browser."
          : "Saved review view was already absent."
      );
    } catch {
      setNotice("Saved review view could not be removed.");
    }
  }

  function exportReviewPresetBackup() {
    try {
      const payload = createBrokerDerivativeReviewPresetBackup();
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        "nivedge-derivative-saved-views-" +
        new Date().toISOString().slice(0, 10) +
        ".json";
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice(
        "Saved review views exported. The file contains structural filters only; free-text search and review-note text are excluded."
      );
    } catch {
      setNotice("Saved review views could not be exported.");
    }
  }

  async function importReviewPresetBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > brokerDerivativeReviewPresetBackupByteLimit) {
      setNotice("Saved-view backup is larger than the supported 128 KB limit.");
      return;
    }

    setReviewPresetTransferBusy(true);
    try {
      const result = importBrokerDerivativeReviewPresetBackup(await file.text());
      setReviewPresets(result.presets);
      if (selectedReviewPresetId &&
          !result.presets.some(item => item.id === selectedReviewPresetId)) {
        setSelectedReviewPresetId("");
      }
      setNotice(
        "Saved review views restored: " +
        result.addedPresets + " new, " +
        result.unchangedPresets + " already present. Journal history was not changed."
      );
    } catch {
      setNotice(
        "Saved-view backup was rejected because it is malformed, conflicting, duplicate, or outside supported limits."
      );
    } finally {
      setReviewPresetTransferBusy(false);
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

      {scopedEntries && scopedEntries.length > 0 ? (
        <section className={styles.reviewFilters} aria-labelledby="derivative-review-filters-title">
          <div className={styles.reviewFilterHead}>
            <div>
              <p className={styles.eyebrow}>Review filters</p>
              <h3 id="derivative-review-filters-title">Find archived simulations</h3>
            </div>
            <p>
              Showing <strong>{filteredEntries?.length ?? 0}</strong> of <strong>{scopedEntries.length}</strong> in this review scope.
              Backup and restore remain full-journal operations.
            </p>
          </div>

          <div className={styles.reviewFilterGrid}>
            <label>
              Search journal
              <input
                type="search"
                maxLength={brokerDerivativeReviewQueryLimit}
                value={reviewFilter.query}
                placeholder="Symbol, strike, expiry or review note"
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  query: event.target.value
                }))}
              />
            </label>

            <label>
              Outcome
              <select
                value={reviewFilter.outcome}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  outcome: event.target.value as BrokerDerivativeReviewFilter["outcome"]
                }))}
              >
                <option value="all">All outcomes</option>
                <option value="win">Wins</option>
                <option value="loss">Losses</option>
                <option value="breakeven">Breakeven</option>
              </select>
            </label>

            <label>
              Direction
              <select
                value={reviewFilter.direction}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  direction: event.target.value as BrokerDerivativeReviewFilter["direction"]
                }))}
              >
                <option value="all">All directions</option>
                <option value="long">Long</option>
                <option value="short">Short</option>
              </select>
            </label>

            <label>
              Exit reason
              <select
                value={reviewFilter.exitReason}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  exitReason: event.target.value as BrokerDerivativeReviewFilter["exitReason"]
                }))}
              >
                <option value="all">All exits</option>
                <option value="manual">Manual</option>
                <option value="stop_loss">Stop reached</option>
                <option value="target">Target reached</option>
              </select>
            </label>

            <label>
              Review state
              <select
                value={reviewFilter.notes}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  notes: event.target.value as BrokerDerivativeReviewFilter["notes"]
                }))}
              >
                <option value="all">All review states</option>
                <option value="reviewed">Reviewed with notes</option>
                <option value="unreviewed">Needs review</option>
              </select>
            </label>

            <label>
              Exchange
              <select
                value={reviewFilter.exchange}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  exchange: event.target.value as BrokerDerivativeReviewFilter["exchange"]
                }))}
              >
                <option value="all">All exchanges</option>
                <option value="NFO">NFO</option>
                <option value="BFO">BFO</option>
              </select>
            </label>

            <label>
              Contract type
              <select
                value={reviewFilter.instrumentType}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  instrumentType: event.target.value as BrokerDerivativeReviewFilter["instrumentType"]
                }))}
              >
                <option value="all">All contract types</option>
                <option value="CE">Calls (CE)</option>
                <option value="PE">Puts (PE)</option>
                <option value="FUT">Futures (FUT)</option>
              </select>
            </label>

            <label>
              Closed from
              <input
                type="date"
                value={reviewFilter.closedFrom}
                max={reviewFilter.closedTo || undefined}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  closedFrom: event.target.value
                }))}
              />
            </label>

            <label>
              Closed to
              <input
                type="date"
                value={reviewFilter.closedTo}
                min={reviewFilter.closedFrom || undefined}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  closedTo: event.target.value
                }))}
              />
            </label>

            <label>
              Sort review
              <select
                value={reviewFilter.sort}
                onChange={event => setReviewFilter(current => ({
                  ...current,
                  sort: event.target.value as BrokerDerivativeReviewFilter["sort"]
                }))}
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="best_net">Best net scenario</option>
                <option value="worst_net">Worst net scenario</option>
              </select>
            </label>
          </div>

          <div className={styles.reviewPresetPanel}>
            <div className={styles.reviewPresetCopy}>
              <strong>Saved review views</strong>
              <span>
                Browser-local only · max {brokerDerivativeReviewPresetLimit} · free-text search is never saved · not included in journal backup.
              </span>
            </div>
            <div className={styles.reviewPresetControls}>
              <label>
                View name
                <input
                  type="text"
                  maxLength={brokerDerivativeReviewPresetNameCharacterLimit}
                  value={reviewPresetName}
                  placeholder="e.g. NFO calls — December"
                  onChange={event => setReviewPresetName(event.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={!reviewPresetName.trim()}
                onClick={saveReviewPreset}
              >
                Save current view
              </button>
              <label>
                Saved views
                <select
                  value={selectedReviewPresetId}
                  onChange={event => setSelectedReviewPresetId(event.target.value)}
                >
                  <option value="">Choose saved view</option>
                  {reviewPresets.map(preset => (
                    <option key={preset.id} value={preset.id}>{preset.name}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={!selectedReviewPresetId}
                onClick={applyReviewPreset}
              >
                Apply view
              </button>
              <button
                type="button"
                disabled={!selectedReviewPresetId}
                onClick={deleteReviewPreset}
              >
                Delete view
              </button>
            </div>

            <div className={styles.reviewPresetTransfer}>
              <span>
                Portable saved-view file · structural filters only · free-text search and review-note text are excluded · separate from journal backup.
              </span>
              <div>
                <button
                  type="button"
                  disabled={reviewPresetTransferBusy}
                  onClick={exportReviewPresetBackup}
                >
                  Export saved views
                </button>
                <label>
                  {reviewPresetTransferBusy ? "Restoring…" : "Restore saved views"}
                  <input
                    type="file"
                    accept="application/json,.json"
                    disabled={reviewPresetTransferBusy}
                    onChange={importReviewPresetBackup}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className={styles.reviewFilterStatus}>
            <span>
              Filters affect only this review list and its simulated analytics.
              Closed-date filters use {brokerDerivativeReviewMarketTimeZone} calendar days and include both selected dates.
            </span>
            <div className={styles.reviewFilterActions}>
              <button
                type="button"
                disabled={!filteredEntries || filteredEntries.length === 0}
                onClick={() => downloadReviewReport("json")}
              >
                Export filtered JSON
              </button>
              <button
                type="button"
                disabled={!filteredEntries || filteredEntries.length === 0}
                onClick={() => downloadReviewReport("csv")}
              >
                Export filtered CSV
              </button>
              <button
                type="button"
                onClick={() => setReviewFilter(defaultBrokerDerivativeReviewFilter)}
              >
                Reset filters
              </button>
            </div>
          </div>
          <p className={styles.reviewReportBoundary}>
            Filtered reports are derived, non-restorable simulated-review exports and carry the active exchange, contract-type and India-market date scope.
            Review-note text, provider tokens and broker/account secrets are excluded. Full portable backup remains unaffected by these filters.
          </p>
        </section>
      ) : null}

      {scopedEntries && scopedEntries.length > 0 && reviewPresets.length >= 2 ? (
        <BrokerDerivativeSavedViewComparisonPanel
          entries={scopedEntries}
          presets={reviewPresets}
        />
      ) : null}

      {scopedEntries && filteredEntries &&
        filteredEntries.length > 0 &&
        filteredEntries.length < scopedEntries.length ? (
        <BrokerDerivativeReviewScopeComparisonPanel
          baselineEntries={scopedEntries}
          selectedEntries={filteredEntries}
        />
      ) : null}

      {filteredEntries && filteredEntries.length > 0 ? (
        <BrokerDerivativeReviewAnalyticsPanel entries={filteredEntries} />
      ) : null}

      {filteredEntries && filteredEntries.length > 0 ? (
        <BrokerDerivativeRiskNormalizedReviewPanel entries={filteredEntries} />
      ) : null}

      {filteredEntries && filteredEntries.length > 0 ? (
        <BrokerDerivativePlanVsExitReviewPanel entries={filteredEntries} />
      ) : null}

      {filteredEntries && filteredEntries.length > 0 ? (
        <BrokerDerivativeReviewCohortsPanel entries={filteredEntries} />
      ) : null}

      {scopedEntries && scopedEntries.length > 0 && filteredEntries?.length === 0 ? (
        <div className={styles.empty}>
          <strong>No archived derivative results match current review filters.</strong>
          <p>The underlying journal is unchanged. Reset the local review filters to see all archived results in this scope.</p>
          <div className={styles.emptyActions}>
            <button
              className={styles.secondaryEmptyAction}
              type="button"
              onClick={() => setReviewFilter(defaultBrokerDerivativeReviewFilter)}
            >
              Reset filters
            </button>
          </div>
        </div>
      ) : null}

      {scopedEntries?.length === 0 ? (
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
        {filteredEntries?.map(entry => {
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
