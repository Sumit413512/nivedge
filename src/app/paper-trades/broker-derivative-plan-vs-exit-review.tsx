"use client";

import { useMemo } from "react";
import {
  calculateBrokerDerivativePlanVsExitReview,
  type BrokerDerivativePlanExitPattern
} from "@/modules/paper-trading/broker-derivative-plan-vs-exit-review";
import type {
  BrokerDerivativePaperJournalEntry
} from "@/modules/paper-trading/broker-derivative-paper-journal";
import styles from "./session-drafts.module.css";

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});
const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en-IN", {
  style: "percent",
  maximumFractionDigits: 0
});

function rValue(value: number) {
  return (value > 0 ? "+" : "") + number.format(value) + "R";
}

function ticks(value: number) {
  return (value > 0 ? "+" : "") + number.format(value);
}

function patternLabel(pattern: BrokerDerivativePlanExitPattern) {
  if (pattern === "stop_boundary_exit") return "Saved stop boundary exit";
  if (pattern === "target_boundary_exit") return "Saved target boundary exit";
  if (pattern === "manual_inside_plan") return "Manual inside saved bounds";
  if (pattern === "manual_after_stop_boundary") return "Manual after stop boundary";
  return "Manual after target boundary";
}

export function BrokerDerivativePlanVsExitReviewPanel({
  entries
}: {
  readonly entries: readonly BrokerDerivativePaperJournalEntry[];
}) {
  const review = useMemo(
    () => calculateBrokerDerivativePlanVsExitReview(entries),
    [entries]
  );

  if (review.total === 0) return null;

  return (
    <section className={styles.planExitReview} aria-labelledby="broker-derivative-plan-exit-title">
      <div className={styles.analyticsHeading}>
        <div>
          <p className={styles.eyebrow}>Plan-vs-exit review</p>
          <h3 id="broker-derivative-plan-exit-title">Saved plan vs simulated exit</h3>
        </div>
        <span>DESCRIPTIVE ONLY</span>
      </div>

      <p className={styles.analyticsBoundary}>
        This view compares each validated simulated close with its immutable saved entry, stop and target.
        “After boundary” describes only where the simulated exit price was relative to the saved plan—it does not label the decision good, bad, late, compliant or optimal.
      </p>

      <dl className={styles.planExitGrid}>
        <div><dt>Manual exits</dt><dd>{review.manualCount}</dd></div>
        <div><dt>Saved stop exits</dt><dd>{review.stopBoundaryExitCount}</dd></div>
        <div><dt>Saved target exits</dt><dd>{review.targetBoundaryExitCount}</dd></div>
        <div><dt>Manual inside bounds</dt><dd>{review.manualInsidePlanCount}</dd></div>
        <div><dt>Manual after stop</dt><dd>{review.manualAfterStopBoundaryCount}</dd></div>
        <div><dt>Manual after target</dt><dd>{review.manualAfterTargetBoundaryCount}</dd></div>
        <div><dt>Avg entry deviation</dt><dd>{number.format(review.averageAbsoluteEntryDeviationTicks)} ticks</dd></div>
        <div><dt>Avg net R</dt><dd>{rValue(review.averageNetR)}</dd></div>
      </dl>

      <div className={styles.planExitTableWrap}>
        <table className={styles.planExitTable}>
          <thead>
            <tr>
              <th scope="col">Contract</th>
              <th scope="col">Saved → simulated entry</th>
              <th scope="col">Saved stop / target</th>
              <th scope="col">Simulated exit</th>
              <th scope="col">Exit pattern</th>
              <th scope="col">Entry deviation</th>
              <th scope="col">Net R</th>
              <th scope="col">Notes</th>
            </tr>
          </thead>
          <tbody>
            {review.entries.map(row => (
              <tr key={row.entryId}>
                <th scope="row">
                  <strong>{row.symbol}</strong>
                  <span>{row.direction}</span>
                </th>
                <td>{money.format(row.savedEntry)} → {money.format(row.simulatedEntry)}</td>
                <td>
                  {money.format(row.savedStop)} / {row.savedTarget === null ? "no target" : money.format(row.savedTarget)}
                </td>
                <td>{money.format(row.simulatedExit)}</td>
                <td>{patternLabel(row.pattern)}</td>
                <td>
                  {number.format(row.absoluteEntryDeviationTicks)} abs · {ticks(row.adverseEntryDeviationTicks)} adverse
                </td>
                <td>{rValue(row.netR)}</td>
                <td>{row.reviewNoteCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className={styles.planExitFoot}>
        Manual inside saved bounds: <strong>{percent.format(review.manualInsidePlanRate)}</strong> of manual exits ·
        Manual after a saved stop/target boundary: <strong>{percent.format(review.manualCrossedSavedBoundaryRate)}</strong> ·
        Targets defined: <strong>{review.targetDefinedCount}/{review.total}</strong> ·
        Reviewed with notes: <strong>{review.entriesWithNotes}/{review.total}</strong> ({percent.format(review.reviewCoverage)}).
        Saved stop/target exits are validated reason-to-boundary matches, not claims of broker-side automatic execution.
      </p>
    </section>
  );
}
