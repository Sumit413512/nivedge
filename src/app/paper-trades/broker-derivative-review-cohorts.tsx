"use client";

import { useMemo } from "react";
import {
  calculateBrokerDerivativeReviewCohorts
} from "@/modules/paper-trading/broker-derivative-review-cohorts";
import type {
  BrokerDerivativePaperJournalEntry
} from "@/modules/paper-trading/broker-derivative-paper-journal";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0
});
const percent = new Intl.NumberFormat("en-IN", {
  style: "percent",
  maximumFractionDigits: 0
});
const number = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2
});

function signedMoney(value: number) {
  const absolute = money.format(Math.abs(value));
  return value > 0 ? "+" + absolute : value < 0 ? "-" + absolute : money.format(0);
}

function rValue(value: number) {
  return (value > 0 ? "+" : "") + number.format(value) + "R";
}

export function BrokerDerivativeReviewCohortsPanel({
  entries
}: {
  readonly entries: readonly BrokerDerivativePaperJournalEntry[];
}) {
  const cohorts = useMemo(
    () => calculateBrokerDerivativeReviewCohorts(entries),
    [entries]
  );

  if (cohorts.length === 0) return null;

  return (
    <section className={styles.cohorts} aria-labelledby="broker-derivative-cohorts-title">
      <div className={styles.analyticsHeading}>
        <div>
          <p className={styles.eyebrow}>Filtered cohort review</p>
          <h3 id="broker-derivative-cohorts-title">Underlying × expiry × contract type</h3>
        </div>
        <span>SIMULATED REVIEW</span>
      </div>

      <p className={styles.analyticsBoundary}>
        Cohorts group validated paper results across strikes. Counts are shown explicitly;
        this is descriptive review—not a performance ranking, broker statement or recommendation.
      </p>

      <div className={styles.cohortTableWrap}>
        <table className={styles.cohortTable}>
          <thead>
            <tr>
              <th scope="col">Cohort</th>
              <th scope="col">Samples</th>
              <th scope="col">W / L / B</th>
              <th scope="col">Win rate</th>
              <th scope="col">Avg net R</th>
              <th scope="col">Net scenario</th>
              <th scope="col">Reviewed</th>
              <th scope="col">Long / Short</th>
            </tr>
          </thead>
          <tbody>
            {cohorts.map(cohort => (
              <tr key={cohort.underlying + "|" + cohort.expiry + "|" + cohort.instrumentType}>
                <th scope="row">
                  <strong>{cohort.underlying}</strong>
                  <span>{cohort.expiry} · {cohort.instrumentType}</span>
                </th>
                <td>{cohort.count}</td>
                <td>{cohort.wins} / {cohort.losses} / {cohort.breakeven}</td>
                <td>{percent.format(cohort.winRate)}</td>
                <td>{rValue(cohort.averageNetR)}</td>
                <td>{signedMoney(cohort.totalNetScenario)}</td>
                <td>{cohort.reviewedCount}/{cohort.count} · {percent.format(cohort.reviewCoverage)}</td>
                <td>{cohort.longCount} / {cohort.shortCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className={styles.cohortFoot}>
        Ordered by sample count first. R metrics use the same validated simulated-entry risk model as the review panel.
      </p>
    </section>
  );
}
