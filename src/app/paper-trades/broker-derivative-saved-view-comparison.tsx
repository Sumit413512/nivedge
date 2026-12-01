"use client";

import { useEffect, useMemo, useState } from "react";
import {
  calculateBrokerDerivativeSavedViewComparison
} from "@/modules/paper-trading/broker-derivative-saved-view-comparison";
import type {
  BrokerDerivativePaperJournalEntry
} from "@/modules/paper-trading/broker-derivative-paper-journal";
import type {
  BrokerDerivativeReviewPreset
} from "@/modules/paper-trading/broker-derivative-review-presets";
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

function signedPercentagePoints(value: number | null) {
  if (value === null) return "—";
  const points = value * 100;
  const prefix = points > 0 ? "+" : "";
  return prefix + number.format(points) + " pp";
}

function duration(value: number) {
  return number.format(value / 60_000) + " min";
}

function signedDuration(value: number | null) {
  return value === null ? "—" : signedNumber(value / 60_000, " min");
}

export function BrokerDerivativeSavedViewComparisonPanel({
  entries,
  presets
}: {
  readonly entries: readonly BrokerDerivativePaperJournalEntry[];
  readonly presets: readonly BrokerDerivativeReviewPreset[];
}) {
  const [leftPresetId, setLeftPresetId] = useState("");
  const [rightPresetId, setRightPresetId] = useState("");

  useEffect(() => {
    if (leftPresetId && !presets.some(preset => preset.id === leftPresetId)) {
      setLeftPresetId("");
    }
    if (rightPresetId && !presets.some(preset => preset.id === rightPresetId)) {
      setRightPresetId("");
    }
  }, [presets, leftPresetId, rightPresetId]);

  const leftPreset = presets.find(preset => preset.id === leftPresetId);
  const rightPreset = presets.find(preset => preset.id === rightPresetId);

  const comparison = useMemo(() => {
    if (!leftPreset || !rightPreset || leftPreset.id === rightPreset.id) {
      return null;
    }
    try {
      return calculateBrokerDerivativeSavedViewComparison(
        entries,
        leftPreset,
        rightPreset
      );
    } catch {
      return null;
    }
  }, [entries, leftPreset, rightPreset]);

  if (presets.length < 2) return null;

  const rows = comparison ? [
    {
      label: "Matched simulations",
      left: number.format(comparison.left.metrics.total),
      right: number.format(comparison.right.metrics.total),
      delta: signedNumber(
        comparison.right.metrics.total - comparison.left.metrics.total
      )
    },
    {
      label: "Win rate",
      left: percent.format(comparison.left.metrics.winRate),
      right: percent.format(comparison.right.metrics.winRate),
      delta: signedPercentagePoints(comparison.delta.winRate)
    },
    {
      label: "Average net R",
      left: number.format(comparison.left.metrics.averageNetR) + "R",
      right: number.format(comparison.right.metrics.averageNetR) + "R",
      delta: comparison.delta.averageNetR === null
        ? "—"
        : signedNumber(comparison.delta.averageNetR, "R")
    },
    {
      label: "Average hold",
      left: duration(comparison.left.metrics.averageHoldMs),
      right: duration(comparison.right.metrics.averageHoldMs),
      delta: signedDuration(comparison.delta.averageHoldMs)
    },
    {
      label: "Review-note coverage",
      left: percent.format(comparison.left.metrics.reviewCoverage),
      right: percent.format(comparison.right.metrics.reviewCoverage),
      delta: signedPercentagePoints(comparison.delta.reviewCoverage)
    },
    {
      label: "Avg adverse entry deviation",
      left: number.format(
        comparison.left.metrics.averageAdverseEntryDeviationTicks
      ) + " ticks",
      right: number.format(
        comparison.right.metrics.averageAdverseEntryDeviationTicks
      ) + " ticks",
      delta: signedNumber(
        comparison.delta.averageAdverseEntryDeviationTicks,
        " ticks"
      )
    },
    {
      label: "Manual exits beyond saved boundary",
      left: percent.format(
        comparison.left.metrics.manualCrossedSavedBoundaryRate
      ),
      right: percent.format(
        comparison.right.metrics.manualCrossedSavedBoundaryRate
      ),
      delta: signedPercentagePoints(
        comparison.delta.manualCrossedSavedBoundaryRate
      )
    }
  ] : [];

  return (
    <section
      className={styles.scopeComparison}
      aria-labelledby="derivative-saved-view-comparison-title"
    >
      <div className={styles.analyticsHeading}>
        <div>
          <p className={styles.eyebrow}>Saved-view comparison</p>
          <h3 id="derivative-saved-view-comparison-title">
            Compare two saved review strategies
          </h3>
        </div>
        <span>DESCRIPTIVE ONLY</span>
      </div>

      <p className={styles.analyticsBoundary}>
        Saved views contain structural filters only. This comparison never
        persists free-text review search, never changes the journal, and never sends an order to a broker.
      </p>

      <div className={styles.savedViewComparisonSelectors}>
        <label>
          View A
          <select
            value={leftPresetId}
            onChange={event => setLeftPresetId(event.target.value)}
          >
            <option value="">Choose saved view A</option>
            {presets.map(preset => (
              <option
                key={preset.id}
                value={preset.id}
                disabled={preset.id === rightPresetId}
              >
                {preset.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          View B
          <select
            value={rightPresetId}
            onChange={event => setRightPresetId(event.target.value)}
          >
            <option value="">Choose saved view B</option>
            {presets.map(preset => (
              <option
                key={preset.id}
                value={preset.id}
                disabled={preset.id === leftPresetId}
              >
                {preset.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!comparison ? (
        <p className={styles.savedViewComparisonStatus}>
          Choose two different saved review views to compare their validated
          simulated populations.
        </p>
      ) : (
        <>
          <dl
            className={styles.analyticsGrid}
            aria-label="Saved review view population overlap"
          >
            <div>
              <dt>Shared results</dt>
              <dd>{comparison.overlap.shared}</dd>
            </div>
            <div>
              <dt>View A only</dt>
              <dd>{comparison.overlap.leftOnly}</dd>
            </div>
            <div>
              <dt>View B only</dt>
              <dd>{comparison.overlap.rightOnly}</dd>
            </div>
            <div>
              <dt>Population overlap</dt>
              <dd>{percent.format(comparison.overlap.overlapRate)}</dd>
            </div>
          </dl>

          <div className={styles.scopeComparisonTableWrap}>
            <table className={styles.scopeComparisonTable}>
              <thead>
                <tr>
                  <th scope="col">Review metric</th>
                  <th scope="col">{comparison.left.preset.name}</th>
                  <th scope="col">{comparison.right.preset.name}</th>
                  <th scope="col">View B − View A</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td>{row.left}</td>
                    <td>{row.right}</td>
                    <td>{row.delta}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className={styles.scopeComparisonFoot}>
            These are arithmetic differences between user-defined simulated
            review populations. A numerical difference does not establish a better strategy,
            repeatable edge, statistical significance, causality, prediction,
            broker performance or suitability for live trading.
          </p>
        </>
      )}
    </section>
  );
}
