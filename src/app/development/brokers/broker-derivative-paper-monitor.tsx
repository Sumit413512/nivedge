"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  readZerodhaMarketTickEventDetail,
  zerodhaMarketTickEventName
} from "@/modules/brokers/zerodha-market-tick-event";
import {
  brokerDerivativeDraftChangedEventName,
  brokerDerivativeDraftKey,
  readBrokerDerivativeDrafts,
  type BrokerDerivativeContract,
  type BrokerDerivativeDraft
} from "@/modules/paper-trading/broker-derivative-paper-drafts";
import {
  brokerDerivativeLiveMarkAgeMs,
  brokerDerivativeLiveMarkFresh,
  markBrokerDerivativePaperDraft,
  type BrokerDerivativePaperMark,
  type BrokerDerivativePaperMarkInput
} from "@/modules/paper-trading/broker-derivative-paper-mark";
import styles from "./broker-derivative-paper-monitor.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

function duration(ms: number) {
  if (!Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return Math.round(ms) + " ms";
  if (ms < 60_000) return (Math.round(ms / 100) / 10).toLocaleString("en-IN") + " s";
  return (Math.round(ms / 6000) / 10).toLocaleString("en-IN") + " min";
}

function signedMoney(value: number) {
  const formatted = money.format(Math.abs(value));
  return value > 0 ? "+" + formatted : value < 0 ? "-" + formatted : money.format(0);
}

function boundaryLabel(mark: BrokerDerivativePaperMark) {
  if (mark.boundary === "stop_reached") return "Stop boundary reached";
  if (mark.boundary === "target_reached") return "Target boundary reached";
  return "Inside planned boundaries";
}

function safePaperMark(
  draft: BrokerDerivativeDraft | null,
  mark: BrokerDerivativePaperMarkInput | null
): BrokerDerivativePaperMark | null {
  if (!draft || !mark) return null;
  try {
    return markBrokerDerivativePaperDraft(draft, mark);
  } catch {
    return null;
  }
}

export function BrokerDerivativePaperMonitor({
  contract,
  initialQuote
}: {
  readonly contract: BrokerDerivativeContract;
  readonly initialQuote: {
    readonly instrument: string;
    readonly instrumentToken: number;
    readonly lastPrice: number;
    readonly observedAt: string;
  };
}) {
  const key = brokerDerivativeDraftKey(contract);
  const [draft, setDraft] = useState<BrokerDerivativeDraft | null>(null);
  const [storageIssue, setStorageIssue] = useState("");
  const [clock, setClock] = useState(() => Date.now());
  const [mark, setMark] = useState<BrokerDerivativePaperMarkInput | null>(() => {
    if (initialQuote.instrument !== contract.instrument ||
        initialQuote.instrumentToken !== contract.instrumentToken ||
        !Number.isFinite(initialQuote.lastPrice) ||
        initialQuote.lastPrice <= 0) {
      return null;
    }
    return {
      instrument: initialQuote.instrument,
      instrumentToken: initialQuote.instrumentToken,
      lastPrice: initialQuote.lastPrice,
      source: "quote_snapshot",
      observedAt: initialQuote.observedAt
    };
  });

  useEffect(() => {
    const reloadDraft = () => {
      try {
        const next = readBrokerDerivativeDrafts().find(
          item => brokerDerivativeDraftKey(item) === key
        ) ?? null;
        setDraft(next);
        setStorageIssue("");
      } catch {
        setDraft(null);
        setStorageIssue("Derivative paper-draft storage is unavailable in this browser tab.");
      }
    };

    const onDraftChanged = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { draftKey?: unknown } | null;
      if (!detail || detail.draftKey !== key) return;
      reloadDraft();
    };

    const onMarketTick = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = readZerodhaMarketTickEventDetail(event.detail);
      if (!detail ||
          detail.instrument !== contract.instrument ||
          detail.instrumentToken !== contract.instrumentToken) {
        return;
      }
      setMark({
        instrument: detail.instrument,
        instrumentToken: detail.instrumentToken,
        lastPrice: detail.lastPrice,
        source: "live_stream",
        observedAt: detail.browserReceivedAt
      });
      setClock(Date.now());
    };

    reloadDraft();
    window.addEventListener(brokerDerivativeDraftChangedEventName, onDraftChanged);
    window.addEventListener(zerodhaMarketTickEventName, onMarketTick);
    return () => {
      window.removeEventListener(brokerDerivativeDraftChangedEventName, onDraftChanged);
      window.removeEventListener(zerodhaMarketTickEventName, onMarketTick);
    };
  }, [contract.instrument, contract.instrumentToken, key]);

  useEffect(() => {
    if (mark?.source !== "live_stream") return;
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [mark?.source]);

  const paperMark = useMemo(() => safePaperMark(draft, mark), [draft, mark]);
  const liveAgeMs = mark?.source === "live_stream"
    ? brokerDerivativeLiveMarkAgeMs(mark.observedAt, clock)
    : null;
  const liveFresh = mark?.source === "live_stream"
    ? brokerDerivativeLiveMarkFresh(mark.observedAt, clock)
    : false;

  return (
    <section className={styles.panel} aria-labelledby="broker-derivative-paper-monitor-title">
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>Paper mark monitor</p>
          <h3 id="broker-derivative-paper-monitor-title">Compare the saved derivative plan with current broker market data.</h3>
          <p>
            {contract.instrument} · exact provider token {contract.instrumentToken.toLocaleString("en-IN")}
          </p>
        </div>
        <span
          className={styles.sourceBadge}
          data-state={mark?.source === "live_stream" ? (liveFresh ? "live" : "stale") : "snapshot"}
        >
          {mark?.source === "live_stream"
            ? liveFresh ? "LIVE PAPER MARK" : "STALE LIVE MARK"
            : "QUOTE SNAPSHOT"}
        </span>
      </header>

      <p className={styles.boundary}>
        This monitor compares market prices with your intended paper entry. It does not prove an entry fill,
        does not create an open paper position, and does not read or change Zerodha margin or orders.
      </p>

      {storageIssue ? <p className={styles.notice} role="alert">{storageIssue}</p> : null}

      {!draft ? (
        <div className={styles.empty}>
          <strong>Save a derivative paper draft above to activate mark monitoring.</strong>
          <p>
            The monitor fails closed unless the saved draft matches this exact exchange, trading symbol and provider instrument token.
          </p>
          <Link href="#zerodha-contract-specification">Review verified contract specification</Link>
        </div>
      ) : !paperMark ? (
        <p className={styles.notice} role="alert">
          The available market mark did not match this saved derivative contract, so paper mark calculations were rejected.
        </p>
      ) : (
        <>
          <dl className={styles.metrics} aria-label="Derivative paper mark metrics">
            <div>
              <dt>Broker market mark</dt>
              <dd>{money.format(paperMark.lastPrice)}</dd>
              <small>{paperMark.source === "live_stream" ? "Normalized Zerodha stream tick" : "On-demand Zerodha quote snapshot"}</small>
            </div>
            <div>
              <dt>Scenario from intended entry</dt>
              <dd>{signedMoney(paperMark.netScenarioPnlAfterEnteredCosts)}</dd>
              <small>After your entered fees + slippage assumptions</small>
            </div>
            <div>
              <dt>Gross price-move scenario</dt>
              <dd>{signedMoney(paperMark.grossScenarioPnl)}</dd>
              <small>{paperMark.totalUnits.toLocaleString("en-IN")} verified contract units</small>
            </div>
            <div>
              <dt>Plan boundary</dt>
              <dd>{boundaryLabel(paperMark)}</dd>
              <small>No automatic paper fill or exit is created</small>
            </div>
          </dl>

          <div className={styles.planGrid}>
            <article>
              <span>Intended entry</span>
              <strong>{money.format(draft.entry)}</strong>
              <small>No fill assumed</small>
            </article>
            <article data-state={paperMark.boundary === "stop_reached" ? "alert" : "normal"}>
              <span>Stop</span>
              <strong>{money.format(draft.stop)}</strong>
              <small>
                {paperMark.distanceToStopPrice > 0
                  ? money.format(paperMark.distanceToStopPrice) + " price buffer"
                  : money.format(Math.abs(paperMark.distanceToStopPrice)) + " beyond stop boundary"}
              </small>
            </article>
            <article data-state={paperMark.boundary === "target_reached" ? "target" : "normal"}>
              <span>Target</span>
              <strong>{draft.target === null ? "Not set" : money.format(draft.target)}</strong>
              <small>
                {paperMark.distanceToTargetPrice === null
                  ? "No target in saved draft"
                  : paperMark.distanceToTargetPrice > 0
                    ? money.format(paperMark.distanceToTargetPrice) + " remaining"
                    : money.format(Math.abs(paperMark.distanceToTargetPrice)) + " beyond target boundary"}
              </small>
            </article>
          </div>

          <div className={styles.provenance}>
            <span>
              Mark observed {new Date(paperMark.observedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
            </span>
            {mark?.source === "live_stream" && liveAgeMs !== null ? (
              <span>
                Browser age {duration(liveAgeMs)} · {liveFresh ? "within 25 s freshness window" : "older than 25 s; treat as stale"}
              </span>
            ) : (
              <span>Snapshot remains static until quote refresh or a manually started live stream supplies a matching tick.</span>
            )}
          </div>

          <footer>
            Scenario arithmetic only · intended entry is not a fill · no auto stop/target execution · no broker write · no persistence
          </footer>
        </>
      )}
    </section>
  );
}
