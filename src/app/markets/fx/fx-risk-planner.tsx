"use client";

import { useMemo, useState } from "react";
import {
  calculateFxPaperRisk,
  type FxPairDefinition
} from "@/modules/market-data/fx-pair-reference";
import styles from "./fx-risk-planner.module.css";

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "JPY" ? 2 : 4
    }).format(value);
  } catch {
    return new Intl.NumberFormat("en-IN", {
      maximumFractionDigits: 4
    }).format(value) + " " + currency;
  }
}

function decimal(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 4
  }).format(value);
}

export function FxRiskPlanner({
  pair,
  referenceRate,
  inrPerQuote
}: {
  readonly pair: FxPairDefinition;
  readonly referenceRate: number | null;
  readonly inrPerQuote: number | null;
}) {
  const [units, setUnits] = useState("10000");
  const [stopPips, setStopPips] = useState("20");
  const [targetPips, setTargetPips] = useState("40");
  const [spreadPips, setSpreadPips] = useState("2");
  const [submitted, setSubmitted] = useState(false);

  const result = useMemo(() => {
    if (!submitted) return null;
    try {
      return calculateFxPaperRisk({
        pair,
        units: Number(units),
        stopPips: Number(stopPips),
        targetPips: Number(targetPips),
        estimatedSpreadPips: Number(spreadPips)
      });
    } catch {
      return null;
    }
  }, [pair, spreadPips, stopPips, submitted, targetPips, units]);

  const notionalQuote =
    referenceRate !== null && Number.isFinite(referenceRate)
      ? Number(units) * referenceRate
      : null;

  return (
    <section className={styles.planner} aria-labelledby="fx-risk-title">
      <div className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>Paper risk planner</p>
          <h2 id="fx-risk-title">Plan in pips, not pretend fills.</h2>
        </div>
        <span>PAPER · NO ORDER</span>
      </div>

      <div className={styles.boundary}>
        <strong>User-entered spread</strong>
        <p>
          The spread field below is your planning assumption. NIVEDGE does not
          obtain a live broker spread here and does not simulate an execution price.
        </p>
      </div>

      <div className={styles.formGrid}>
        <label>
          <span>Units of {pair.base}</span>
          <input
            type="number"
            inputMode="decimal"
            min="0.01"
            step="any"
            value={units}
            onChange={(event) => {
              setUnits(event.target.value);
              setSubmitted(false);
            }}
          />
        </label>
        <label>
          <span>Stop distance (pips)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0.1"
            step="0.1"
            value={stopPips}
            onChange={(event) => {
              setStopPips(event.target.value);
              setSubmitted(false);
            }}
          />
        </label>
        <label>
          <span>Target distance (pips)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0.1"
            step="0.1"
            value={targetPips}
            onChange={(event) => {
              setTargetPips(event.target.value);
              setSubmitted(false);
            }}
          />
        </label>
        <label>
          <span>Estimated spread (pips)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.1"
            value={spreadPips}
            onChange={(event) => {
              setSpreadPips(event.target.value);
              setSubmitted(false);
            }}
          />
        </label>
      </div>

      <button type="button" onClick={() => setSubmitted(true)}>
        Calculate paper risk
      </button>

      {submitted && !result ? (
        <p className={styles.error} role="alert">
          Enter positive units, stop and target values. Spread can be zero or positive.
        </p>
      ) : null}

      {result ? (
        <div className={styles.results} aria-live="polite">
          <dl>
            <div>
              <dt>Pip value</dt>
              <dd>{money(result.pipValueQuote, pair.quote)} / pip</dd>
            </div>
            <div>
              <dt>Estimated spread cost</dt>
              <dd>{money(result.spreadCostQuote, pair.quote)}</dd>
            </div>
            <div>
              <dt>Stop risk after spread</dt>
              <dd>{money(result.stopRiskQuote, pair.quote)}</dd>
            </div>
            <div>
              <dt>Target reward after spread</dt>
              <dd>{money(result.targetRewardQuote, pair.quote)}</dd>
            </div>
            <div>
              <dt>Reward / risk</dt>
              <dd>{decimal(result.rewardRiskRatio)}×</dd>
            </div>
            <div>
              <dt>Reference notional</dt>
              <dd>
                {notionalQuote !== null && Number.isFinite(notionalQuote)
                  ? money(notionalQuote, pair.quote)
                  : "Unavailable"}
              </dd>
            </div>
          </dl>

          {pair.quote === "INR" ? (
            <p className={styles.inrNote}>
              Quote currency is already INR; no FX conversion is applied to the
              risk and reward amounts above.
            </p>
          ) : inrPerQuote !== null ? (
            <p className={styles.inrNote}>
              Reference conversion only: stop risk ≈{" "}
              <strong>{money(result.stopRiskQuote * inrPerQuote, "INR")}</strong>{" "}
              and target reward ≈{" "}
              <strong>{money(result.targetRewardQuote * inrPerQuote, "INR")}</strong>.
              This INR conversion uses the same dated ECB reference snapshot, not a live FX quote.
            </p>
          ) : (
            <p className={styles.inrNote}>
              INR conversion is unavailable because the same-date reference set is incomplete.
            </p>
          )}

          {result.targetRewardQuote <= 0 ? (
            <p className={styles.error} role="status">
              Your assumed spread is larger than the planned target reward.
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
