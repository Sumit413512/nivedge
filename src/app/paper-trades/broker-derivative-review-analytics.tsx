"use client";

import { useMemo } from "react";
import {
  calculateBrokerDerivativeReviewAnalytics
} from "@/modules/paper-trading/broker-derivative-review-analytics";
import type { BrokerDerivativePaperJournalEntry } from "@/modules/paper-trading/broker-derivative-paper-journal";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});
const percent = new Intl.NumberFormat("en-IN", {
  style: "percent",
  maximumFractionDigits: 1
});

function signedMoney(value: number) {
  const absolute = money.format(Math.abs(value));
  return value > 0 ? "+" + absolute : value < 0 ? "-" + absolute : money.format(0);
}

function duration(ms: number) {
  if (ms <= 0) return "0 min";
  const minutes = ms / 60_000;
  if (minutes < 60) return Math.round(minutes) + " min";
  const hours = minutes / 60;
  if (hours < 24) return hours.toFixed(hours < 10 ? 1 : 0) + " hr";
  return (hours / 24).toFixed(1) + " days";
}

function sparklineGeometry(values: readonly number[]) {
  if (values.length === 0) return { points: "", zeroY: 50 };
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = Math.max(1, max - min);
  const yFor = (value: number) => 92 - ((value - min) / span) * 84;
  const zeroY = yFor(0);
  if (values.length === 1) {
    const y = yFor(values[0]).toFixed(2);
    return { points: "0," + y + " 100," + y, zeroY };
  }
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 100;
    return x.toFixed(2) + "," + yFor(value).toFixed(2);
  }).join(" ");
  return { points, zeroY };
}

export function BrokerDerivativeReviewAnalyticsPanel({
  entries
}: {
  readonly entries: readonly BrokerDerivativePaperJournalEntry[];
}) {
  const analytics = useMemo(
    () => calculateBrokerDerivativeReviewAnalytics(entries),
    [entries]
  );
  if (analytics.total === 0) return null;

  const chart = sparklineGeometry(
    analytics.sequence.map(point => point.cumulativeNetScenario)
  );
  const manualShare = analytics.exitReasons.manual / analytics.total;
  const stopShare = analytics.exitReasons.stop_loss / analytics.total;
  const targetShare = analytics.exitReasons.target / analytics.total;

  return (
    <section className={styles.analytics} aria-labelledby="derivative-review-analytics-title">
      <div className={styles.analyticsHeading}>
        <div>
          <p className={styles.eyebrow}>Paper review analytics</p>
          <h3 id="derivative-review-analytics-title">Simulated result pattern</h3>
        </div>
        <span>NOT BROKER P&amp;L</span>
      </div>

      <p className={styles.analyticsBoundary}>
        These metrics summarize only the archived simulated results visible in this review scope.
        The cumulative sequence can contain overlapping positions and is not an account equity curve, realized broker P&amp;L,
        margin statement, tax record, or performance claim.
      </p>

      <dl className={styles.analyticsGrid}>
        <div><dt>Wins / losses</dt><dd>{analytics.wins} / {analytics.losses}</dd></div>
        <div><dt>Breakeven</dt><dd>{analytics.breakeven}</dd></div>
        <div><dt>Win rate</dt><dd>{percent.format(analytics.winRate)}</dd></div>
        <div><dt>Average net scenario</dt><dd>{signedMoney(analytics.averageNetScenario)}</dd></div>
        <div><dt>Best / worst</dt><dd>{signedMoney(analytics.bestNetScenario)} / {signedMoney(analytics.worstNetScenario)}</dd></div>
        <div><dt>Avg simulated hold</dt><dd>{duration(analytics.averageHoldMs)}</dd></div>
        <div><dt>Sequence drawdown</dt><dd>{money.format(analytics.maxSequenceDrawdown)}</dd></div>
        <div><dt>Total net scenario</dt><dd>{signedMoney(analytics.totalNetScenario)}</dd></div>
      </dl>

      <div className={styles.analyticsVisuals}>
        <div className={styles.sparkPanel}>
          <div className={styles.analyticsSubhead}>
            <strong>Cumulative review sequence</strong>
            <span>{analytics.sequence.length} closed simulation{analytics.sequence.length === 1 ? "" : "s"}</span>
          </div>
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            role="img"
            aria-label={"Cumulative simulated review sequence ending at " + signedMoney(analytics.totalNetScenario)}
          >
            <line x1="0" y1={chart.zeroY} x2="100" y2={chart.zeroY} vectorEffect="non-scaling-stroke" />
            <polyline points={chart.points} fill="none" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>

        <div className={styles.exitMix}>
          <div className={styles.analyticsSubhead}>
            <strong>Exit reason mix</strong>
            <span>Explicit simulated exits</span>
          </div>
          <dl>
            <div><dt>Manual</dt><dd><span style={{ width: percent.format(manualShare) }} />{analytics.exitReasons.manual}</dd></div>
            <div><dt>Stop reached</dt><dd><span style={{ width: percent.format(stopShare) }} />{analytics.exitReasons.stop_loss}</dd></div>
            <div><dt>Target reached</dt><dd><span style={{ width: percent.format(targetShare) }} />{analytics.exitReasons.target}</dd></div>
          </dl>
        </div>
      </div>

      <div className={styles.analyticsBreakdowns}>
        <div className={styles.directionMix}>
          <div className={styles.analyticsSubhead}>
            <strong>Direction review</strong>
            <span>Validated simulated positions</span>
          </div>
          <dl>
            <div>
              <dt>Long</dt>
              <dd>
                <strong>{analytics.directions.long.count}</strong>
                <span>{signedMoney(analytics.directions.long.netScenario)}</span>
              </dd>
            </div>
            <div>
              <dt>Short</dt>
              <dd>
                <strong>{analytics.directions.short.count}</strong>
                <span>{signedMoney(analytics.directions.short.netScenario)}</span>
              </dd>
            </div>
          </dl>
        </div>

        <div className={styles.reviewCoverage}>
          <div className={styles.analyticsSubhead}>
            <strong>Review-note coverage</strong>
            <span>{analytics.totalReviewNotes} note{analytics.totalReviewNotes === 1 ? "" : "s"}</span>
          </div>
          <div className={styles.coverageValue}>
            <strong>{percent.format(analytics.reviewNoteCoverage)}</strong>
            <span>{analytics.entriesWithNotes} of {analytics.total} archived results reviewed with notes</span>
          </div>
          <div
            className={styles.coverageTrack}
            role="img"
            aria-label={percent.format(analytics.reviewNoteCoverage) + " of archived simulated results have review notes"}
          >
            <span style={{ width: percent.format(analytics.reviewNoteCoverage) }} />
          </div>
        </div>
      </div>
    </section>
  );
}
