"use client";

import { useMemo } from "react";
import {
  calculateBrokerDerivativeRiskNormalizedReview
} from "@/modules/paper-trading/broker-derivative-risk-normalized-review";
import type {
  BrokerDerivativePaperJournalEntry
} from "@/modules/paper-trading/broker-derivative-paper-journal";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

const number = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2
});

function rValue(value: number) {
  const sign = value > 0 ? "+" : "";
  return sign + number.format(value) + "R";
}

function ticks(value: number) {
  const sign = value > 0 ? "+" : "";
  return sign + number.format(value) + " ticks";
}

export function BrokerDerivativeRiskNormalizedReviewPanel({
  entries
}: {
  readonly entries: readonly BrokerDerivativePaperJournalEntry[];
}) {
  const review = useMemo(
    () => calculateBrokerDerivativeRiskNormalizedReview(entries),
    [entries]
  );

  if (review.total === 0) return null;

  return (
    <section className={styles.riskReview} aria-labelledby="broker-derivative-risk-review-title">
      <div className={styles.analyticsHeading}>
        <div>
          <p className={styles.eyebrow}>Risk-normalized paper review</p>
          <h3 id="broker-derivative-risk-review-title">Compare simulated outcomes in R</h3>
        </div>
        <span>NOT BROKER RISK</span>
      </div>

      <p className={styles.analyticsBoundary}>
        R uses the saved stop distance from each actual simulated entry, verified contract quantity and saved paper-cost assumptions.
        It is a review normalization only—not broker margin, audited performance, realized slippage or an account risk record.
      </p>

      <dl className={styles.riskReviewGrid}>
        <div><dt>Average net R</dt><dd>{rValue(review.averageNetR)}</dd></div>
        <div><dt>Best net R</dt><dd>{rValue(review.bestNetR)}</dd></div>
        <div><dt>Worst net R</dt><dd>{rValue(review.worstNetR)}</dd></div>
        <div><dt>Simulated profit factor</dt><dd>{review.profitFactor === null ? "n/a" : number.format(review.profitFactor)}</dd></div>
        <div><dt>Avg risk at entry</dt><dd>{money.format(review.averageRiskAtSimulatedEntry)}</dd></div>
        <div><dt>Avg target R</dt><dd>{review.averageTargetR === null ? "n/a" : rValue(review.averageTargetR)}</dd></div>
        <div><dt>Avg entry deviation</dt><dd>{number.format(review.averageAbsoluteEntryDeviationTicks)} ticks</dd></div>
        <div><dt>Avg adverse deviation</dt><dd>{ticks(review.averageAdverseEntryDeviationTicks)}</dd></div>
      </dl>

      <div className={styles.riskReviewFoot}>
        <span>
          Target plans: <strong>{review.targetDefinedCount}</strong> of <strong>{review.total}</strong>
        </span>
        <span>
          Total normalized entry risk: <strong>{money.format(review.totalRiskAtSimulatedEntry)}</strong>
        </span>
      </div>
    </section>
  );
}
