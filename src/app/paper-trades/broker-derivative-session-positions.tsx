"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  brokerContractHref,
  type BrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import {
  brokerDerivativeDraftKey
} from "@/modules/paper-trading/broker-derivative-paper-drafts";
import {
  brokerDerivativePaperPositionChangedEventName,
  readBrokerDerivativePaperPositions,
  removeClosedBrokerDerivativePaperPosition,
  type BrokerDerivativePaperPosition
} from "@/modules/paper-trading/broker-derivative-paper-positions";
import {
  archiveBrokerDerivativePaperPosition,
  brokerDerivativePaperJournalChangedEventName
} from "@/modules/paper-trading/broker-derivative-paper-journal";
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

export function BrokerDerivativeSessionPositions({
  instrument
}: {
  readonly instrument?: BrokerWorkflowInstrument;
}) {
  const scope = derivativeScope(instrument);
  const [positions, setPositions] = useState<BrokerDerivativePaperPosition[] | null>(null);
  const [notice, setNotice] = useState("");

  const visible = useMemo(() => {
    if (!positions) return null;
    if (instrument && !scope) return [];
    if (!scope) return positions;
    return positions.filter(item => item.draft.instrument === scope);
  }, [instrument, positions, scope]);

  const summary = useMemo(() => {
    if (!visible) return null;
    const open = visible.filter(item => item.status === "open").length;
    const closed = visible.length - open;
    const closedNet = visible.reduce(
      (sum, item) => sum + (item.status === "closed" ? item.netResultAfterPlanCosts : 0),
      0
    );
    return { total: visible.length, open, closed, closedNet };
  }, [visible]);

  useEffect(() => {
    const reload = () => {
      try {
        setPositions(readBrokerDerivativePaperPositions());
        setNotice("");
      } catch {
        setNotice("Session derivative paper-position storage could not be read.");
      }
    };
    const onChanged = () => reload();
    reload();
    window.addEventListener(brokerDerivativePaperPositionChangedEventName, onChanged);
    return () => window.removeEventListener(brokerDerivativePaperPositionChangedEventName, onChanged);
  }, []);

  if (instrument && !scope) return null;

  return (
    <section className={styles.panel} aria-labelledby="broker-derivative-session-positions-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Simulated derivative positions</p>
          <h2 id="broker-derivative-session-positions-title">Broker-linked paper position session</h2>
        </div>
        <span>SESSION ONLY</span>
      </div>

      <p className={styles.intro}>
        These records exist only because you explicitly confirmed simulated entry or exit using fresh matching broker market evidence.
        They are not Zerodha positions, fills, orders, margin records, or durable NIVEDGE account history. A closed result reaches the separate browser review journal only when you explicitly save it.
      </p>

      {summary ? (
        <dl className={styles.summary} aria-label="Broker derivative paper position summary">
          <div><dt>Session positions</dt><dd>{summary.total}</dd></div>
          <div><dt>Open simulated</dt><dd>{summary.open}</dd></div>
          <div><dt>Closed simulated</dt><dd>{summary.closed}</dd></div>
          <div><dt>Closed net scenario</dt><dd>{signedMoney(summary.closedNet)}</dd></div>
        </dl>
      ) : (
        <p className={styles.status} role="status">Reading simulated derivative positions.</p>
      )}

      {notice ? <p className={styles.status} role="status">{notice}</p> : null}

      {visible?.length === 0 ? (
        <div className={styles.empty}>
          <strong>
            {scope
              ? "No simulated paper position for " + scope + " in this browser tab."
              : "No broker-linked derivative paper positions in this browser tab."}
          </strong>
          <p>
            Re-verify an NFO/BFO contract, save its paper plan, then explicitly confirm a simulated entry from fresh market evidence.
          </p>
          <div className={styles.emptyActions}>
            {scope && instrument ? (
              <Link href={brokerContractHref(instrument.exchange, instrument.symbol) ?? "/development/brokers"}>
                Re-verify {instrument.symbol}
              </Link>
            ) : (
              <Link href="/development/brokers?sync=1">Open broker workspace</Link>
            )}
          </div>
        </div>
      ) : null}

      <ul className={styles.drafts}>
        {visible?.map(position => {
          const key = brokerDerivativeDraftKey(position.draft);
          const contractHref = brokerContractHref(position.draft.exchange, position.draft.symbol);
          return (
            <li key={position.id}>
              <div className={styles.draftHead}>
                <div>
                  <small>
                    {position.draft.exchange} · {position.draft.instrumentType} · expiry {position.draft.expiry}
                  </small>
                  <strong>{position.draft.symbol}</strong>
                </div>
                <span>{position.status === "open" ? "SIMULATED OPEN" : "SIMULATED CLOSED"}</span>
              </div>

              <dl className={styles.draftMetrics}>
                <div><dt>Direction</dt><dd>{position.draft.direction}</dd></div>
                <div><dt>Lots</dt><dd>{position.draft.lots}</dd></div>
                <div><dt>Lot size</dt><dd>{position.draft.lotSize.toLocaleString("en-IN")}</dd></div>
                <div><dt>Entry fill</dt><dd>{money.format(position.entry.price)}</dd></div>
                <div><dt>Entry source</dt><dd>{position.entry.source === "live_stream" ? "Live stream" : "Quote snapshot"}</dd></div>
                <div><dt>Opened</dt><dd>{new Date(position.openedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</dd></div>
                {position.status === "closed" ? (
                  <>
                    <div><dt>Exit fill</dt><dd>{money.format(position.exit.price)}</dd></div>
                    <div><dt>Exit reason</dt><dd>{position.exitReason.replaceAll("_", " ")}</dd></div>
                    <div><dt>Net scenario</dt><dd>{signedMoney(position.netResultAfterPlanCosts)}</dd></div>
                  </>
                ) : (
                  <div><dt>State</dt><dd>Awaiting explicit simulated exit</dd></div>
                )}
              </dl>

              <p className={styles.scope}>
                Provider identity {key}. The immutable plan snapshot keeps the verified lot/tick/expiry/strike metadata used when the simulated entry was recorded.
              </p>

              <div className={styles.draftActions}>
                {contractHref ? (
                  <Link className={styles.reopen} href={contractHref}>
                    Re-open live contract workspace
                  </Link>
                ) : null}
                {position.status === "closed" ? (
                  <>
                    <button
                      className={styles.reopen}
                      type="button"
                      onClick={() => {
                        try {
                          const result = archiveBrokerDerivativePaperPosition(position);
                          setNotice(result.status === "archived"
                            ? "Closed simulated result saved to the durable browser review journal."
                            : "This closed simulated result is already in the durable browser review journal.");
                          window.dispatchEvent(new Event(brokerDerivativePaperJournalChangedEventName));
                        } catch {
                          setNotice("Closed simulated result could not be saved to the durable browser review journal.");
                        }
                      }}
                    >
                      Save closed result to review journal
                    </button>
                    <button
                      className={styles.remove}
                      type="button"
                      onClick={() => {
                        try {
                          setPositions(removeClosedBrokerDerivativePaperPosition(position.id));
                          setNotice("");
                        } catch {
                          setNotice("Only a valid closed simulated derivative position can be removed.");
                        }
                      }}
                    >
                      Remove closed {position.draft.symbol} session record
                    </button>
                  </>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
