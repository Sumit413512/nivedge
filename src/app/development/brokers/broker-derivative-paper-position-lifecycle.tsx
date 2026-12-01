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
  type BrokerDerivativePaperMarkInput
} from "@/modules/paper-trading/broker-derivative-paper-mark";
import {
  brokerDerivativePaperPositionChangedEventName,
  closeSessionBrokerDerivativePaperPosition,
  markBrokerDerivativePaperPosition,
  openSessionBrokerDerivativePaperPosition,
  readBrokerDerivativePaperPositions,
  type BrokerDerivativePaperOpenPosition,
  type BrokerDerivativePaperPosition
} from "@/modules/paper-trading/broker-derivative-paper-positions";
import styles from "./broker-derivative-paper-position-lifecycle.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

function signedMoney(value: number) {
  const absolute = money.format(Math.abs(value));
  return value > 0 ? "+" + absolute : value < 0 ? "-" + absolute : money.format(0);
}

function markFresh(mark: BrokerDerivativePaperMarkInput | null, nowMs: number) {
  if (!mark) return false;
  try {
    return brokerDerivativeLiveMarkAgeMs(mark.observedAt, nowMs) <= 25_000;
  } catch {
    return false;
  }
}

export function BrokerDerivativePaperPositionLifecycle({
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
  const [positions, setPositions] = useState<BrokerDerivativePaperPosition[]>([]);
  const [mark, setMark] = useState<BrokerDerivativePaperMarkInput | null>(() =>
    initialQuote.instrument === contract.instrument &&
    initialQuote.instrumentToken === contract.instrumentToken &&
    Number.isFinite(initialQuote.lastPrice) &&
    initialQuote.lastPrice > 0
      ? {
          instrument: initialQuote.instrument,
          instrumentToken: initialQuote.instrumentToken,
          lastPrice: initialQuote.lastPrice,
          source: "quote_snapshot",
          observedAt: initialQuote.observedAt
        }
      : null
  );
  const [clock, setClock] = useState(() => Date.now());
  const [notice, setNotice] = useState("");
  const [issue, setIssue] = useState("");

  const matchingPositions = useMemo(
    () => positions.filter(item => brokerDerivativeDraftKey(item.draft) === key),
    [key, positions]
  );
  const openPosition = matchingPositions.find(
    (item): item is BrokerDerivativePaperOpenPosition => item.status === "open"
  ) ?? null;
  const latestClosed = matchingPositions.find(item => item.status === "closed") ?? null;
  const currentMark = useMemo(() => {
    if (!openPosition || !mark) return null;
    try {
      return markBrokerDerivativePaperPosition(openPosition, mark);
    } catch {
      return null;
    }
  }, [openPosition, mark]);
  const isFresh = markFresh(mark, clock);

  useEffect(() => {
    const reload = () => {
      try {
        setDraft(
          readBrokerDerivativeDrafts().find(item => brokerDerivativeDraftKey(item) === key) ?? null
        );
        setPositions(readBrokerDerivativePaperPositions());
        setIssue("");
      } catch {
        setIssue("Session paper-position storage is unavailable in this browser tab.");
      }
    };

    const onDraftChanged = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { draftKey?: unknown } | null;
      if (detail?.draftKey === key) reload();
    };

    const onPositionChanged = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { draftKey?: unknown } | null;
      if (detail?.draftKey === key) reload();
    };

    const onTick = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = readZerodhaMarketTickEventDetail(event.detail);
      if (!detail ||
          detail.instrument !== contract.instrument ||
          detail.instrumentToken !== contract.instrumentToken) return;
      setMark({
        instrument: detail.instrument,
        instrumentToken: detail.instrumentToken,
        lastPrice: detail.lastPrice,
        source: "live_stream",
        observedAt: detail.browserReceivedAt
      });
      setClock(Date.now());
      setIssue("");
    };

    reload();
    window.addEventListener(brokerDerivativeDraftChangedEventName, onDraftChanged);
    window.addEventListener(brokerDerivativePaperPositionChangedEventName, onPositionChanged);
    window.addEventListener(zerodhaMarketTickEventName, onTick);
    return () => {
      window.removeEventListener(brokerDerivativeDraftChangedEventName, onDraftChanged);
      window.removeEventListener(brokerDerivativePaperPositionChangedEventName, onPositionChanged);
      window.removeEventListener(zerodhaMarketTickEventName, onTick);
    };
  }, [contract.instrument, contract.instrumentToken, key]);

  useEffect(() => {
    if (!mark) return;
    const interval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [mark]);

  function emitChange() {
    window.dispatchEvent(new CustomEvent(brokerDerivativePaperPositionChangedEventName, {
      detail: { draftKey: key }
    }));
  }

  function openPositionAtMark() {
    if (!draft || !mark) return;
    setNotice("");
    try {
      const result = openSessionBrokerDerivativePaperPosition(draft, mark, Date.now());
      setPositions(result.positions);
      setIssue("");
      setNotice(
        "Simulated paper position opened from this fresh market mark. No Zerodha order, broker position, margin reservation or durable account record was created."
      );
      emitChange();
    } catch (cause) {
      setIssue(cause instanceof Error ? cause.message : "Simulated paper entry could not be recorded.");
    }
  }

  function closePositionAtMark() {
    if (!openPosition || !mark) return;
    setNotice("");
    try {
      const marked = markBrokerDerivativePaperPosition(openPosition, mark);
      const reason = marked.boundary === "stop_reached"
        ? "stop_loss"
        : marked.boundary === "target_reached"
          ? "target"
          : "manual";
      const result = closeSessionBrokerDerivativePaperPosition(
        openPosition.id,
        mark,
        reason,
        Date.now()
      );
      setPositions(result.positions);
      setIssue("");
      setNotice(
        "Simulated paper position closed at the current fresh market mark. This remains session-only paper evidence and did not send a broker order."
      );
      emitChange();
    } catch (cause) {
      setIssue(cause instanceof Error ? cause.message : "Simulated paper exit could not be recorded.");
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="broker-derivative-position-lifecycle-title">
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>Explicit simulated lifecycle</p>
          <h3 id="broker-derivative-position-lifecycle-title">Open and close a paper position only when you confirm it.</h3>
          <p>{contract.instrument} · session-only · exact provider token {contract.instrumentToken.toLocaleString("en-IN")}</p>
        </div>
        <span>{openPosition ? "SIMULATED OPEN" : latestClosed ? "LATEST CLOSED" : "NO POSITION"}</span>
      </header>

      <p className={styles.boundary}>
        A saved plan is not a position. NIVEDGE records a simulated fill only when you press the entry or exit button
        while the matching broker mark is no more than 25 seconds old. Stop/target crossings never close anything automatically.
      </p>

      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
      {issue ? <p className={styles.issue} role="alert">{issue}</p> : null}

      <dl className={styles.markFacts} aria-label="Current simulated lifecycle market evidence">
        <div><dt>Current mark</dt><dd>{mark ? money.format(mark.lastPrice) : "Unavailable"}</dd></div>
        <div><dt>Source</dt><dd>{mark?.source === "live_stream" ? "Live Zerodha stream" : mark ? "Zerodha quote snapshot" : "None"}</dd></div>
        <div><dt>Evidence age</dt><dd>{mark ? Math.round(brokerDerivativeLiveMarkAgeMs(mark.observedAt, clock) / 1000) + " s" : "—"}</dd></div>
        <div><dt>Fill eligibility</dt><dd>{isFresh ? "Fresh ≤ 25 s" : "Refresh required"}</dd></div>
      </dl>

      {!draft && !openPosition ? (
        <div className={styles.empty}>
          <strong>Save the verified derivative plan first.</strong>
          <p>Position lifecycle stays disabled until this exact contract has a valid session draft.</p>
          <Link href="#zerodha-contract-specification">Review contract specification</Link>
        </div>
      ) : openPosition ? (
        <div className={styles.position}>
          <div className={styles.positionHead}>
            <div>
              <small>Simulated entry · {new Date(openPosition.openedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</small>
              <strong>{money.format(openPosition.entry.price)} × {openPosition.draft.lots} lots</strong>
            </div>
            <span>{openPosition.entry.source === "live_stream" ? "LIVE-MARK ENTRY" : "SNAPSHOT ENTRY"}</span>
          </div>

          {currentMark ? (
            <dl className={styles.positionFacts}>
              <div><dt>Gross paper M2M</dt><dd>{signedMoney(currentMark.grossUnrealizedPnl)}</dd></div>
              <div><dt>After saved plan costs</dt><dd>{signedMoney(currentMark.netScenarioAfterPlanCosts)}</dd></div>
              <div><dt>Current price</dt><dd>{money.format(currentMark.markPrice)}</dd></div>
              <div><dt>Boundary</dt><dd>{currentMark.boundary.replaceAll("_", " ")}</dd></div>
            </dl>
          ) : (
            <p className={styles.muted}>A matching market mark newer than the simulated entry is required for paper M2M.</p>
          )}

          <button
            type="button"
            onClick={closePositionAtMark}
            disabled={!isFresh || !currentMark}
          >
            {currentMark?.boundary === "stop_reached"
              ? "Confirm simulated stop exit at current mark"
              : currentMark?.boundary === "target_reached"
                ? "Confirm simulated target exit at current mark"
                : "Close simulated position at current mark"}
          </button>
        </div>
      ) : (
        <div className={styles.entry}>
          <div>
            <strong>Ready for an explicit simulated entry.</strong>
            <p>
              The fill price will be the current matching market mark, not the intended entry saved in the plan.
              The saved stop and target must still be valid around that simulated fill.
            </p>
          </div>
          <button
            type="button"
            onClick={openPositionAtMark}
            disabled={!draft || !mark || !isFresh}
          >
            Open simulated position at current mark
          </button>
        </div>
      )}

      {!openPosition && latestClosed?.status === "closed" ? (
        <div className={styles.closed}>
          <span>Latest session result</span>
          <strong>{signedMoney(latestClosed.netResultAfterPlanCosts)}</strong>
          <small>
            Entry {money.format(latestClosed.entry.price)} → exit {money.format(latestClosed.exit.price)}
            {" · "}{latestClosed.exitReason.replaceAll("_", " ")}
            {" · "}user-entered plan costs included
          </small>
        </div>
      ) : null}

      <footer>
        Explicit user action only · fresh matching broker evidence · simulated fills only · no automatic exit · no broker write · no durable persistence
      </footer>
    </section>
  );
}
