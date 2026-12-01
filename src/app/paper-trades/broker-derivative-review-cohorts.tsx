"use client";

import { useMemo } from "react";
import {
  calculateBrokerDerivativeReviewBreakdowns,
  calculateBrokerDerivativeReviewCohorts,
  type BrokerDerivativeReviewBreakdownCohort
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

function breakdownRows(
  title: string,
  rows: readonly BrokerDerivativeReviewBreakdownCohort[]
) {
  return (
    <section className={styles.cohortBreakdownGroup} aria-label={title}>
      <div className={styles.analyticsSubhead}>
        <strong>{title}</strong>
        <span>Current filtered simulations</span>
      </div>
      <div className={styles.cohortBreakdownGrid}>
        {rows.map(row => (
          <article key={row.dimension + "|" + row.key}>
            <div className={styles.cohortBreakdownHead}>
              <strong>{row.label}</strong>
              <span>n={row.count}</span>
            </div>
            {row.count === 0 ? (
              <p className={styles.cohortBreakdownEmpty}>No matching simulated results.</p>
            ) : (
              <dl>
                <div><dt>Win rate</dt><dd>{percent.format(row.winRate)}</dd></div>
                <div><dt>Avg net</dt><dd>{signedMoney(row.averageNetScenario)}</dd></div>
                <div><dt>Avg net R</dt><dd>{rValue(row.averageNetR)}</dd></div>
                <div><dt>Profit factor</dt><dd>{row.profitFactor === null ? "n/a" : number.format(row.profitFactor)}</dd></div>
                <div><dt>Avg risk</dt><dd>{money.format(row.averageRiskAtSimulatedEntry)}</dd></div>
                <div><dt>Reviewed</dt><dd>{percent.format(row.reviewCoverage)}</dd></div>
              </dl>
            )}
          </article>
        ))}
      </div>
    </section>
  );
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
  const breakdowns = useMemo(
    () => calculateBrokerDerivativeReviewBreakdowns(entries),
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
        Cohorts group validated paper results across strikes and compare contract type, direction and exit method.
        Counts are shown explicitly; this is descriptive review—not a performance ranking, broker statement, prediction or recommendation.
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
              <tr key={cohort.exchange + "|" + cohort.underlying + "|" + cohort.expiry + "|" + cohort.instrumentType}>
                <th scope="row">
                  <strong>{cohort.underlying}</strong>
                  <span>{cohort.exchange} · {cohort.expiry} · {cohort.instrumentType}</span>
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

      <div className={styles.cohortBreakdowns}>
        {breakdownRows("Contract type comparison", breakdowns.instrumentTypes)}
        {breakdownRows("Direction comparison", breakdowns.directions)}
        {breakdownRows("Exit-method comparison", breakdowns.exitReasons)}
      </div>

      <p className={styles.cohortFoot}>
        Ordered by sample count first. All cohort and comparison metrics use the same validated simulated-entry risk model.
        Empty cohorts stay visible so absence of evidence is not confused with zero-risk or zero-performance evidence.
      </p>
    </section>
  );
}
