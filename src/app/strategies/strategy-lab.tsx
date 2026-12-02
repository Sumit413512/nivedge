"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { indianOptionsUnderlyings, type IndianOptionsUnderlying } from "@/domain/options-market-data";
import { instrumentHref } from "@/modules/options/instrument-context";
import {
  analyzeOptionStrategy,
  calculateOptionStrategyPayoff,
  type OptionStrategyAction,
  type OptionStrategyLeg,
  type OptionStrategySide
} from "@/modules/options/option-strategy";
import styles from "./strategy-lab.module.css";

type DraftLeg = {
  id: string;
  action: OptionStrategyAction;
  side: OptionStrategySide;
  strike: string;
  premium: string;
  quantity: string;
};

type Template = "long-call" | "bull-call-spread" | "long-straddle" | "iron-condor";

function draftLeg(
  id: string,
  action: OptionStrategyAction,
  side: OptionStrategySide,
  strike?: number
): DraftLeg {
  return {
    id,
    action,
    side,
    strike: strike ? String(strike) : "",
    premium: "",
    quantity: "1"
  };
}

function templateLegs(template: Template, centerStrike?: number): DraftLeg[] {
  if (template === "long-call") {
    return [draftLeg("leg-1", "buy", "call", centerStrike)];
  }
  if (template === "bull-call-spread") {
    return [
      draftLeg("leg-1", "buy", "call", centerStrike),
      draftLeg("leg-2", "sell", "call")
    ];
  }
  if (template === "long-straddle") {
    return [
      draftLeg("leg-1", "buy", "call", centerStrike),
      draftLeg("leg-2", "buy", "put", centerStrike)
    ];
  }
  return [
    draftLeg("leg-1", "buy", "put"),
    draftLeg("leg-2", "sell", "put"),
    draftLeg("leg-3", "sell", "call"),
    draftLeg("leg-4", "buy", "call")
  ];
}

function parseLegs(drafts: readonly DraftLeg[]): OptionStrategyLeg[] | null {
  const parsed: OptionStrategyLeg[] = [];
  for (const draft of drafts) {
    if (!draft.strike || !draft.premium || !draft.quantity) return null;
    const strike = Number(draft.strike);
    const premium = Number(draft.premium);
    const quantity = Number(draft.quantity);
    if (
      !Number.isFinite(strike) ||
      strike <= 0 ||
      !Number.isFinite(premium) ||
      premium < 0 ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      return null;
    }
    parsed.push({
      action: draft.action,
      side: draft.side,
      strike,
      premium,
      quantity
    });
  }
  return parsed;
}

function money(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(value);
}

export function StrategyLab({
  underlying,
  expiry,
  centerStrike
}: {
  readonly underlying: IndianOptionsUnderlying;
  readonly expiry?: string;
  readonly centerStrike?: number;
}) {
  const nextId = useRef(2);
  const [legs, setLegs] = useState<DraftLeg[]>(() =>
    templateLegs("long-call", centerStrike)
  );

  const parsedLegs = useMemo(() => parseLegs(legs), [legs]);
  const analysis = useMemo(() => {
    if (!parsedLegs) return null;
    try {
      return analyzeOptionStrategy(parsedLegs);
    } catch {
      return null;
    }
  }, [parsedLegs]);

  const payoffChart = useMemo(() => {
    if (!parsedLegs || !analysis) return null;
    const strikes = parsedLegs.map((leg) => leg.strike);
    const lowStrike = Math.min(...strikes);
    const highStrike = Math.max(...strikes);
    const range = Math.max(highStrike - lowStrike, highStrike * 0.12, 50);
    const xMin = Math.max(0, lowStrike - range);
    const xMax = highStrike + range;
    const samples = Array.from({ length: 49 }, (_, index) => {
      const underlyingPrice = xMin + ((xMax - xMin) * index) / 48;
      return {
        underlyingPrice,
        pnl: calculateOptionStrategyPayoff(parsedLegs, underlyingPrice)
      };
    });
    const yMin = Math.min(0, ...samples.map((point) => point.pnl));
    const yMax = Math.max(0, ...samples.map((point) => point.pnl));
    const ySpan = Math.max(yMax - yMin, 1);
    const points = samples
      .map((point) => {
        const x = ((point.underlyingPrice - xMin) / (xMax - xMin)) * 600;
        const y = 210 - ((point.pnl - yMin) / ySpan) * 190;
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      })
      .join(" ");
    const zeroY = 210 - ((0 - yMin) / ySpan) * 190;
    return {
      points,
      zeroY,
      xMin,
      xMax,
      yMin,
      yMax
    };
  }, [analysis, parsedLegs]);

  const optionsHref = instrumentHref(
    "/options",
    underlying,
    expiry,
    "",
    centerStrike
  );

  function setTemplate(template: Template) {
    setLegs(templateLegs(template, centerStrike));
    nextId.current = 5;
  }

  function updateLeg(
    id: string,
    patch: Partial<Omit<DraftLeg, "id">>
  ) {
    setLegs((current) =>
      current.map((leg) => (leg.id === id ? { ...leg, ...patch } : leg))
    );
  }

  function addLeg() {
    if (legs.length >= 8) return;
    const id = `leg-${nextId.current++}`;
    setLegs((current) => [...current, draftLeg(id, "buy", "call")]);
  }

  function removeLeg(id: string) {
    if (legs.length <= 1) return;
    setLegs((current) => current.filter((leg) => leg.id !== id));
  }

  const entryLabel = analysis
    ? analysis.netPremium >= 0
      ? `Credit ${money(analysis.netPremium)}`
      : `Debit ${money(Math.abs(analysis.netPremium))}`
    : "Incomplete";

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>NIVEDGE · Options · paper strategy</p>
          <h1>Build the structure before you risk the capital.</h1>
          <p>
            Combine manual call and put legs, then inspect expiry payoff,
            break-even points and whether the structure has bounded or
            unbounded risk. No broker order, position or fill is created here.
          </p>
        </div>
        <div className={styles.contextCard}>
          <span>Underlying</span>
          <strong>{underlying}</strong>
          <small>{expiry ? `Expiry ${expiry}` : "Expiry not selected"}</small>
          <nav className={styles.underlyingSwitch} aria-label="Strategy underlying">
            {indianOptionsUnderlyings.map((item) => (
              <Link
                key={item}
                href={instrumentHref("/strategies", item, expiry)}
                aria-current={item === underlying ? "page" : undefined}
              >
                {item}
              </Link>
            ))}
          </nav>
          <Link href={optionsHref}>Return to Option Chain →</Link>
        </div>
      </header>

      <section className={styles.boundary} aria-label="Strategy calculation boundary">
        <strong>MANUAL INPUTS · PAPER ANALYSIS ONLY</strong>
        <p>
          Premiums, strikes and quantities below are values you enter. NIVEDGE
          does not treat them as live quotes, does not assume fees or margin,
          and does not submit a basket to any broker.
        </p>
      </section>

      <section className={styles.workspace} aria-labelledby="legs-title">
        <div className={styles.builder}>
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.eyebrow}>Leg builder</p>
              <h2 id="legs-title">Strategy legs</h2>
            </div>
            <button type="button" onClick={addLeg} disabled={legs.length >= 8}>
              + Add leg
            </button>
          </div>

          <div className={styles.templates} aria-label="Strategy templates">
            <span>Structure templates</span>
            <button type="button" onClick={() => setTemplate("long-call")}>Long Call</button>
            <button type="button" onClick={() => setTemplate("bull-call-spread")}>Bull Call Spread</button>
            <button type="button" onClick={() => setTemplate("long-straddle")}>Long Straddle</button>
            <button type="button" onClick={() => setTemplate("iron-condor")}>Iron Condor</button>
          </div>

          <ol className={styles.legs}>
            {legs.map((leg, index) => (
              <li key={leg.id}>
                <div className={styles.legIndex}>L{index + 1}</div>
                <label>
                  <span>Action</span>
                  <select
                    value={leg.action}
                    onChange={(event) =>
                      updateLeg(leg.id, {
                        action: event.target.value as OptionStrategyAction
                      })
                    }
                  >
                    <option value="buy">Buy</option>
                    <option value="sell">Sell</option>
                  </select>
                </label>
                <label>
                  <span>Type</span>
                  <select
                    value={leg.side}
                    onChange={(event) =>
                      updateLeg(leg.id, {
                        side: event.target.value as OptionStrategySide
                      })
                    }
                  >
                    <option value="call">Call</option>
                    <option value="put">Put</option>
                  </select>
                </label>
                <label>
                  <span>Strike</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0.01"
                    step="0.05"
                    value={leg.strike}
                    onChange={(event) =>
                      updateLeg(leg.id, { strike: event.target.value })
                    }
                    placeholder="e.g. 25000"
                  />
                </label>
                <label>
                  <span>Premium / unit</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.05"
                    value={leg.premium}
                    onChange={(event) =>
                      updateLeg(leg.id, { premium: event.target.value })
                    }
                    placeholder="Manual input"
                  />
                </label>
                <label>
                  <span>Units</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    step="1"
                    value={leg.quantity}
                    onChange={(event) =>
                      updateLeg(leg.id, { quantity: event.target.value })
                    }
                  />
                </label>
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => removeLeg(leg.id)}
                  disabled={legs.length <= 1}
                  aria-label={`Remove leg ${index + 1}`}
                >
                  Remove
                </button>
              </li>
            ))}
          </ol>

          {!analysis ? (
            <div className={styles.incomplete} role="status">
              <strong>Complete every leg to calculate the payoff.</strong>
              <p>
                Enter a positive strike, a non-negative manual premium and a
                whole-number unit quantity for each leg.
              </p>
            </div>
          ) : null}
        </div>

        <aside className={styles.analysis} aria-live="polite">
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.eyebrow}>Expiry profile</p>
              <h2>Paper payoff</h2>
            </div>
          </div>

          <dl className={styles.metrics}>
            <div>
              <dt>Entry premium</dt>
              <dd>{entryLabel}</dd>
            </div>
            <div>
              <dt>Max profit</dt>
              <dd>
                {!analysis
                  ? "—"
                  : analysis.maxProfitUnbounded
                    ? "Unlimited"
                    : money(analysis.maxProfit ?? 0)}
              </dd>
            </div>
            <div>
              <dt>Max loss</dt>
              <dd>
                {!analysis
                  ? "—"
                  : analysis.maxLossUnbounded
                    ? "Unlimited"
                    : money(analysis.maxLoss ?? 0)}
              </dd>
            </div>
            <div>
              <dt>Break-even</dt>
              <dd>
                {analysis
                  ? analysis.breakEvens.length
                    ? analysis.breakEvens.join(" · ")
                    : "None"
                  : "—"}
              </dd>
            </div>
          </dl>

          <div className={styles.riskNote}>
            <strong>
              {analysis
                ? analysis.maxLossUnbounded
                  ? "Unbounded-loss structure"
                  : "Loss is bounded by the entered structure"
                : "Awaiting complete inputs"}
            </strong>
            <p>
              Max profit/loss is expiry payoff only. Brokerage, taxes, margin,
              exercise/assignment effects, slippage and intraday path risk are
              not included.
            </p>
          </div>

          {payoffChart ? (
            <figure className={styles.chart}>
              <figcaption>
                <strong>Expiry payoff curve</strong>
                <span>Manual legs only · not a price forecast</span>
              </figcaption>
              <svg
                viewBox="0 0 600 220"
                role="img"
                aria-label="Expiry profit and loss curve calculated from the manually entered option legs"
                preserveAspectRatio="none"
              >
                <line
                  className={styles.zeroLine}
                  x1="0"
                  x2="600"
                  y1={payoffChart.zeroY}
                  y2={payoffChart.zeroY}
                />
                <polyline
                  className={styles.payoffLine}
                  points={payoffChart.points}
                  fill="none"
                />
              </svg>
              <div className={styles.chartAxis}>
                <span>{Math.round(payoffChart.xMin)}</span>
                <span>P&amp;L {money(payoffChart.yMin)} to {money(payoffChart.yMax)}</span>
                <span>{Math.round(payoffChart.xMax)}</span>
              </div>
            </figure>
          ) : null}

          {analysis ? (
            <div className={styles.payoffTable}>
              <div className={styles.tableTitle}>
                <strong>Payoff checkpoints</strong>
                <span>Based only on entered legs</span>
              </div>
              <div role="table" aria-label="Strategy expiry payoff checkpoints">
                <div role="row" className={styles.tableHead}>
                  <span role="columnheader">Underlying</span>
                  <span role="columnheader">P&amp;L</span>
                </div>
                {analysis.payoffPoints.map((point) => (
                  <div role="row" key={point.underlyingPrice}>
                    <span role="cell">{point.underlyingPrice}</span>
                    <strong role="cell">{money(point.pnl)}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </aside>
      </section>

      <section className={styles.nextStep}>
        <div>
          <p className={styles.eyebrow}>Execution boundary</p>
          <h2>Strategy analysis is not basket execution.</h2>
          <p>
            The current lab validates structure and expiry payoff only.
            Multi-leg simulated fills and broker basket submission remain
            disabled until they have dedicated execution, provenance and
            reconciliation contracts.
          </p>
        </div>
        <div>
          <Link href={optionsHref}>Review Option Chain</Link>
          <Link href="/paper-trades">Open Paper Journal</Link>
        </div>
      </section>
    </div>
  );
}
