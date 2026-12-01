"use client";

import { useMemo } from "react";
import {
  calculateBrokerDerivativeReviewScopeComparison
} from "@/modules/paper-trading/broker-derivative-review-scope-comparison";
import type {
  BrokerDerivativePaperJournalEntry
} from "@/modules/paper-trading/broker-derivative-paper-journal";
import styles from "./session-drafts.module.css";

const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en-IN", {
  style: "percent",
  maximumFractionDigits: 1
});

function signedNumber(value: number | null, suffix = "") {
  if (value === null) return "—";
  const prefix = value > 0 ? "+" : "";
  return prefix + number.format(value) + suffix;
}

function signedR(value: number | null) {
  return value === null ? "—" : signedNumber(value, "R");
}

function signedPercentagePoints(value: number | null) {
  if (value === null) return "—";
  const points = value * 100;
  const prefix = points > 0 ? "+" : "";
  return prefix + number.format(points) + " pp";
}

function duration(value: number) {
  const minutes = value / 60_000;
  return number.format(minutes) + " min";
}

function signedDuration(value: number | null) {
  if (value === null) return "—";
  return signedNumber(value / 60_000, " min");
}

export function BrokerDerivativeReviewScopeComparisonPanel({
  baselineEntries,
  selectedEntries
}: {
  readonly baselineEntries: readonly BrokerDerivativePaperJournalEntry[];
  readonly selectedEntries: readonly BrokerDerivativePaperJournalEntry[];
}) {
  const comparison = useMemo(
    () => calculateBrokerDerivativeReviewScopeComparison(
      baselineEntries,
      selectedEntries
    ),
    [baselineEntries, selectedEntries]
  );

  if (comparison.selected.total === 0 || comparison.identicalPopulation) {
    return null;
  }

  const rows = [
    {
      label: "Win rate",
      baseline: percent.format(comparison.baseline.winRate),
      selected: percent.format(comparison.selected.winRate),
      delta: signedPercentagePoints(comparison.delta.winRate)
    },
    {
      label: "Average net R",
      baseline: number.format(comparison.baseline.averageNetR) + "R",
      selected: number.format(comparison.selected.averageNetR) + "R",
      delta: signedR(comparison.delta.averageNetR)
    },
    {
      label: "Average hold",
      baseline: duration(comparison.baseline.averageHoldMs),
      selected: duration(comparison.selected.averageHoldMs),
      delta: signedDuration(comparison.delta.averageHoldMs)
    },
    {
      label: "Review-note coverage",
      baseline: percent.format(comparison.baseline.reviewCoverage),
      selected: percent.format(comparison.selected.reviewCoverage),
      delta: signedPercentagePoints(comparison.delta.reviewCoverage)
    },
    {
      label: "Avg absolute entry deviation",
      baseline: number.format(
        comparison.baseline.averageAbsoluteEntryDeviationTicks
      ) + " ticks",
      selected: number.format(
        comparison.selected.averageAbsoluteEntryDeviationTicks
      ) + " ticks",
      delta: signedNumber(
        comparison.delta.averageAbsoluteEntryDeviationTicks,
        " ticks"
      )
    },
    {
      label: "Avg adverse entry deviation",
      baseline: number.format(
        comparison.baseline.averageAdverseEntryDeviationTicks
      ) + " ticks",
      selected: number.format(
        comparison.selected.averageAdverseEntryDeviationTicks
      ) + " ticks",
      delta: signedNumber(
        comparison.delta.averageAdverseEntryDeviationTicks,
        " ticks"
      )
    },
    {
      label: "Manual exits beyond saved boundary",
      baseline: percent.format(
        comparison.baseline.manualCrossedSavedBoundaryRate
      ),
      selected: percent.format(
        comparison.selected.manualCrossedSavedBoundaryRate
      ),
      delta: signedPercentagePoints(
        comparison.delta.manualCrossedSavedBoundaryRate
      )
    }
  ];

  return (
    <section className={styles.scopeComparison} aria-labelledby="derivative-review-scope-comparison-title">
      <div className={styles.analyticsHeading}>
        <div>
          <p className={styles.eyebrow}>Filtered scope comparison</p>
          <h3 id="derivative-review-scope-comparison-title">
            Current subset vs full review scope
          </h3>
        </div>
        <span>DESCRIPTIVE DELTA</span>
      </div>

      <p className={styles.analyticsBoundary}>
        The current filters select {comparison.selected.total} of {comparison.baseline.total} validated archived simulations
        ({percent.format(comparison.selectedShare)} of this review scope). Deltas are simple selected-minus-full-scope arithmetic;
        they are not improvement scores, rankings, statistical significance, causality or predictions.
      </p>

      <div className={styles.scopeComparisonTableWrap}>
        <table className={styles.scopeComparisonTable}>
          <thead>
            <tr>
              <th scope="col">Review metric</th>
              <th scope="col">Full scope</th>
              <th scope="col">Filtered subset</th>
              <th scope="col">Arithmetic delta</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.label}>
                <th scope="row">{row.label}</th>
                <td>{row.baseline}</td>
                <td>{row.selected}</td>
                <td>{row.delta}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className={styles.scopeComparisonFoot}>
        The filtered subset may be smaller and user-selected, so a numerical difference does not establish a better setup,
        repeatable edge, causal relationship, representative sample or broker performance. Both columns remain simulated paper-review evidence only.
      </p>
    </section>
  );
}
