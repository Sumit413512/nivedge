"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  brokerWorkflowHref,
  readBrokerWorkflowInstrument,
  type BrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import {
  brokerManualDraftBackupMaxBytes,
  brokerManualDraftKey,
  estimateBrokerManualDraft,
  exportBrokerManualDrafts,
  importBrokerManualDrafts,
  readBrokerManualDrafts,
  removeBrokerManualDraft,
  type BrokerManualDraft
} from "@/modules/paper-trading/broker-manual-drafts";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR"
});

export function BrokerSessionDrafts({
  instrument
}: {
  readonly instrument?: BrokerWorkflowInstrument;
}) {
  const [drafts, setDrafts] = useState<BrokerManualDraft[] | null>(null);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [restoring, setRestoring] = useState(false);

  const visibleDrafts = useMemo(() => {
    if (!drafts) return null;
    if (!instrument) return drafts;
    return drafts.filter(draft => brokerManualDraftKey(draft) === instrument.instrument);
  }, [drafts, instrument]);

  const summary = useMemo(() => {
    if (!visibleDrafts) return null;
    const instruments = new Set(visibleDrafts.map(brokerManualDraftKey));
    const totals = visibleDrafts.reduce(
      (current, draft) => {
        const estimate = estimateBrokerManualDraft(draft);
        return {
          totalRisk: current.totalRisk + estimate.risk,
          totalNotional: current.totalNotional + estimate.notional
        };
      },
      { totalRisk: 0, totalNotional: 0 }
    );
    return {
      count: visibleDrafts.length,
      instruments: instruments.size,
      totalRisk: totals.totalRisk,
      totalNotional: totals.totalNotional
    };
  }, [visibleDrafts]);

  useEffect(() => {
    try {
      setDrafts(readBrokerManualDrafts());
    } catch {
      setError(true);
    }
  }, []);

  function downloadBackup() {
    try {
      const url = URL.createObjectURL(
        new Blob([exportBrokerManualDrafts()], { type: "application/json" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "nivedge-broker-paper-drafts.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        "Broker draft backup download requested. It contains hypothetical inputs and notes; keep it private."
      );
      setError(false);
    } catch {
      setError(true);
      setNotice("");
    }
  }

  async function restoreBackup(file: File) {
    setRestoring(true);
    setNotice("");
    try {
      if (file.size > brokerManualDraftBackupMaxBytes) {
        throw new RangeError("Choose a Nivedge broker-draft backup smaller than 128 KB.");
      }
      const result = importBrokerManualDrafts(await file.text());
      setDrafts(result.drafts);
      setError(false);
      setNotice(
        "Restored " + result.added + " broker drafts. Kept " + result.skipped +
        " existing drafts unchanged. These remain browser-tab plans, not account records."
      );
    } catch (cause) {
      setNotice(
        cause instanceof RangeError
          ? cause.message
          : "Broker draft backup could not be restored. Choose a valid Nivedge broker-paper-drafts JSON file. Existing drafts were not changed."
      );
    } finally {
      setRestoring(false);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="broker-session-drafts-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Broker-linked draft desk</p>
          <h2 id="broker-session-drafts-title">Broker-linked manual cash drafts</h2>
        </div>
        <span>SESSION ONLY</span>
      </div>

      <p className={styles.intro}>
        These NSE/BSE cash drafts use only your manually entered assumptions. They are not Zerodha orders,
        fills, positions, published research or account performance.
      </p>

      {instrument ? (
        <p className={styles.scope}>
          Showing this tab&apos;s manual broker draft for <strong>{instrument.instrument}</strong>.
          Backup and restore still cover every broker-linked cash draft in this tab.
        </p>
      ) : null}

      {summary ? (
        <dl className={styles.summary} aria-label="Broker session draft summary">
          <div><dt>Broker drafts</dt><dd>{summary.count}</dd></div>
          <div><dt>Cash instruments</dt><dd>{summary.instruments}</dd></div>
          <div><dt>Broker planned risk</dt><dd>{money.format(summary.totalRisk)}</dd></div>
          <div><dt>Manual notional</dt><dd>{money.format(summary.totalNotional)}</dd></div>
        </dl>
      ) : (
        <p className={styles.status} role="status">Reading this tab&apos;s broker drafts.</p>
      )}

      <div className={styles.transfer}>
        <p>
          Broker-draft backups are separate from option-draft backups and from durable account history.
          Download before closing the tab if you want a portable copy of these hypothetical cash plans.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            disabled={!drafts?.length || restoring}
            onClick={downloadBackup}
          >
            Download broker draft backup
          </button>
          <label>
            Restore broker draft backup
            <input
              type="file"
              accept=".json,application/json"
              disabled={restoring}
              onChange={event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void restoreBackup(file);
              }}
            />
          </label>
        </div>
      </div>

      {restoring ? <p className={styles.status} role="status">Validating broker draft backup.</p> : null}
      {notice ? <p className={styles.status} role="status">{notice}</p> : null}
      {error ? <p className={styles.status} role="status">Broker draft storage could not be accessed or updated.</p> : null}

      {visibleDrafts?.length === 0 ? (
        <div className={styles.empty}>
          <strong>
            {instrument
              ? "No manual draft for " + instrument.instrument + " in this tab."
              : "No broker-linked cash drafts in this tab."}
          </strong>
          <p>
            {instrument
              ? "Build a manual cash hypothesis from the selected broker context, or clear the broker filter to review other paper work."
              : "Open an NSE/BSE broker-linked instrument in Trader and save your own manual paper plan."}
          </p>
          <div className={styles.emptyActions}>
            {instrument ? (
              <Link href={brokerWorkflowHref("/trader", instrument, "#paper-trade")}>
                Build {instrument.symbol} manual plan
              </Link>
            ) : (
              <Link href="/development/brokers?sync=1">Open broker workspace</Link>
            )}
            {instrument ? (
              <Link className={styles.secondaryEmptyAction} href="/paper-trades">
                Show all session drafts
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <ul className={styles.drafts}>
        {visibleDrafts?.map(draft => {
          const workflowInstrument = readBrokerWorkflowInstrument(
            draft.exchange + ":" + draft.symbol
          );
          if (!workflowInstrument) return null;
          const key = brokerManualDraftKey(draft);
          const estimate = estimateBrokerManualDraft(draft);
          return (
            <li key={key}>
              <div className={styles.draftHead}>
                <div>
                  <small>{draft.exchange} · manual cash hypothesis</small>
                  <strong>{draft.symbol}</strong>
                </div>
                <span>BROKER-LINKED DRAFT</span>
              </div>

              <dl className={styles.draftMetrics}>
                <div><dt>Direction</dt><dd>{draft.direction}</dd></div>
                <div><dt>Shares</dt><dd>{draft.quantity}</dd></div>
                <div><dt>Entry</dt><dd>{money.format(draft.entry)}</dd></div>
                <div><dt>Stop</dt><dd>{money.format(draft.stop)}</dd></div>
                <div><dt>Target</dt><dd>{draft.target === null ? "Not set" : money.format(draft.target)}</dd></div>
                <div><dt>Planned risk</dt><dd>{money.format(estimate.risk)}</dd></div>
              </dl>

              {draft.note ? <blockquote>{draft.note}</blockquote> : null}

              <div className={styles.draftActions}>
                <Link
                  className={styles.reopen}
                  href={brokerWorkflowHref("/trader", workflowInstrument, "#paper-trade")}
                >
                  Reopen {draft.symbol} manual draft
                </Link>
                <button
                  className={styles.remove}
                  type="button"
                  onClick={() => {
                    try {
                      setDrafts(removeBrokerManualDraft(key));
                      setError(false);
                    } catch {
                      setError(true);
                    }
                  }}
                >
                  Remove {draft.symbol} broker draft
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
