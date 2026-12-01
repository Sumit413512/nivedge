"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  brokerContractHref,
  type BrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import {
  brokerDerivativeContractExpired,
  brokerDerivativeDraftBackupMaxBytes,
  brokerDerivativeDraftKey,
  estimateBrokerDerivativeDraft,
  exportBrokerDerivativeDrafts,
  importBrokerDerivativeDrafts,
  readBrokerDerivativeDrafts,
  removeBrokerDerivativeDraft,
  type BrokerDerivativeDraft
} from "@/modules/paper-trading/broker-derivative-paper-drafts";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR"
});

function derivativeScope(instrument?: BrokerWorkflowInstrument) {
  return instrument?.exchange === "NFO" || instrument?.exchange === "BFO"
    ? instrument.instrument
    : null;
}

export function BrokerDerivativeSessionDrafts({
  instrument
}: {
  readonly instrument?: BrokerWorkflowInstrument;
}) {
  const scope = derivativeScope(instrument);
  const [drafts, setDrafts] = useState<BrokerDerivativeDraft[] | null>(null);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState("");
  const [restoring, setRestoring] = useState(false);

  const visibleDrafts = useMemo(() => {
    if (!drafts) return null;
    if (instrument && !scope) return [];
    if (!scope) return drafts;
    return drafts.filter(draft => draft.instrument === scope);
  }, [drafts, instrument, scope]);

  const summary = useMemo(() => {
    if (!visibleDrafts) return null;
    const contracts = new Set(visibleDrafts.map(brokerDerivativeDraftKey));
    const plannedRisk = visibleDrafts.reduce(
      (sum, draft) => sum + estimateBrokerDerivativeDraft(draft).risk,
      0
    );
    return {
      count: visibleDrafts.length,
      contracts: contracts.size,
      plannedRisk
    };
  }, [visibleDrafts]);

  useEffect(() => {
    try {
      setDrafts(readBrokerDerivativeDrafts());
    } catch {
      setError(true);
    }
  }, []);

  if (instrument && !scope) return null;

  function downloadBackup() {
    try {
      const url = URL.createObjectURL(
        new Blob([exportBrokerDerivativeDrafts()], { type: "application/json" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "nivedge-broker-derivative-paper-drafts.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        "Derivative draft backup download requested. It contains hypothetical inputs and provider metadata snapshots; keep it private."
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
      if (file.size > brokerDerivativeDraftBackupMaxBytes) {
        throw new RangeError("Choose a Nivedge derivative-draft backup smaller than 196 KB.");
      }
      const result = importBrokerDerivativeDrafts(await file.text());
      setDrafts(result.drafts);
      setError(false);
      setNotice(
        "Restored " + result.added + " derivative drafts. Kept " + result.skipped +
        " existing drafts unchanged. Provider metadata in a backup is a historical snapshot; reopen a contract to re-verify it before planning again."
      );
    } catch (cause) {
      setNotice(
        cause instanceof RangeError
          ? cause.message
          : "Derivative draft backup could not be restored. Existing drafts were not changed."
      );
    } finally {
      setRestoring(false);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="broker-derivative-drafts-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Verified derivative draft desk</p>
          <h2 id="broker-derivative-drafts-title">Broker-linked NFO/BFO paper drafts</h2>
        </div>
        <span>SESSION ONLY</span>
      </div>

      <p className={styles.intro}>
        These drafts use the lot size, tick size, expiry, strike and instrument identity captured from the
        Zerodha Kite instrument master when the plan was prepared. They are not broker orders, fills,
        margin statements or durable account performance.
      </p>

      {scope ? (
        <p className={styles.scope}>
          Showing this tab&apos;s derivative drafts for <strong>{scope}</strong>.
          Each card keeps its provider instrument token. Backup and restore still cover every derivative draft in this tab.
        </p>
      ) : null}

      {summary ? (
        <dl className={styles.summary} aria-label="Broker derivative session draft summary">
          <div><dt>Derivative drafts</dt><dd>{summary.count}</dd></div>
          <div><dt>Verified contracts</dt><dd>{summary.contracts}</dd></div>
          <div><dt>Planned stop risk</dt><dd>{money.format(summary.plannedRisk)}</dd></div>
          <div><dt>Storage</dt><dd>Browser tab</dd></div>
        </dl>
      ) : (
        <p className={styles.status} role="status">Reading this tab&apos;s derivative drafts.</p>
      )}

      <div className={styles.transfer}>
        <p>
          Exported provider metadata is a snapshot, not a permanent contract guarantee. Reopen the contract
          through the broker workspace to verify the current Kite master before editing or making a new plan.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            disabled={!drafts?.length || restoring}
            onClick={downloadBackup}
          >
            Download derivative backup
          </button>
          <label>
            Restore derivative backup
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

      {restoring ? <p className={styles.status} role="status">Validating derivative draft backup.</p> : null}
      {notice ? <p className={styles.status} role="status">{notice}</p> : null}
      {error ? <p className={styles.status} role="status">Derivative draft storage could not be accessed or updated.</p> : null}

      {visibleDrafts?.length === 0 ? (
        <div className={styles.empty}>
          <strong>
            {scope
              ? "No derivative paper draft for " + scope + " in this tab."
              : "No broker-linked derivative drafts in this tab."}
          </strong>
          <p>
            {scope
              ? "Open the exact broker contract and verify its current Kite specification before building a lot-based plan."
              : "Open an NFO/BFO position or contract in the broker workspace, inspect Contract specs, then save a paper-only derivative plan."}
          </p>
          <div className={styles.emptyActions}>
            {scope && instrument ? (
              <Link href={brokerContractHref(instrument.exchange, instrument.symbol) ?? "/development/brokers"}>
                Re-verify {instrument.symbol}
              </Link>
            ) : (
              <Link href="/development/brokers?sync=1">Open broker workspace</Link>
            )}
            {scope ? (
              <Link className={styles.secondaryEmptyAction} href="/paper-trades">
                Show all session drafts
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}

      <ul className={styles.drafts}>
        {visibleDrafts?.map(draft => {
          const key = brokerDerivativeDraftKey(draft);
          const estimate = estimateBrokerDerivativeDraft(draft);
          const contractHref = brokerContractHref(draft.exchange, draft.symbol);
          const expired = brokerDerivativeContractExpired(draft.expiry);
          return (
            <li key={key}>
              <div className={styles.draftHead}>
                <div>
                  <small>
                    {draft.exchange} · {draft.instrumentType} · expiry {draft.expiry}
                  </small>
                  <strong>{draft.symbol}</strong>
                </div>
                <span>{expired ? "EXPIRED SNAPSHOT" : "DERIVATIVE DRAFT"}</span>
              </div>

              <dl className={styles.draftMetrics}>
                <div><dt>Direction</dt><dd>{draft.direction}</dd></div>
                <div><dt>Lots</dt><dd>{draft.lots}</dd></div>
                <div><dt>Lot size</dt><dd>{draft.lotSize.toLocaleString("en-IN")}</dd></div>
                <div><dt>Total units</dt><dd>{estimate.totalUnits.toLocaleString("en-IN")}</dd></div>
                <div><dt>Entry / stop</dt><dd>{money.format(draft.entry)} / {money.format(draft.stop)}</dd></div>
                <div><dt>Planned risk</dt><dd>{money.format(estimate.risk)}</dd></div>
                <div><dt>Tick size</dt><dd>{draft.tickSize.toLocaleString("en-IN", { maximumFractionDigits: 8 })}</dd></div>
                <div><dt>Instrument token</dt><dd>{draft.instrumentToken.toLocaleString("en-IN")}</dd></div>
                <div><dt>Strike</dt><dd>{draft.strike === null ? "N/A" : draft.strike.toLocaleString("en-IN")}</dd></div>
              </dl>

              {draft.note ? <blockquote>{draft.note}</blockquote> : null}

              <div className={styles.draftActions}>
                {contractHref ? (
                  <Link className={styles.reopen} href={contractHref}>
                    Re-verify contract &amp; reopen plan
                  </Link>
                ) : null}
                <button
                  className={styles.remove}
                  type="button"
                  onClick={() => {
                    try {
                      setDrafts(removeBrokerDerivativeDraft(key));
                      setError(false);
                    } catch {
                      setError(true);
                    }
                  }}
                >
                  Remove {draft.symbol} derivative draft
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
