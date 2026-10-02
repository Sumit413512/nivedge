"use client";

import Link from "next/link";
import { useState } from "react";

import type {
  OptionsUnderlying,
  OptionsWorkspaceReadModel
} from "@/modules/options/option-chain-read-model";
import styles from "./options-workspace.module.css";

interface OptionsWorkspaceProps {
  readonly model: OptionsWorkspaceReadModel;
}

function formatMetric(value: number | null, suffix = ""): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2
  }).format(value)}${suffix}`;
}

const chainColumns = [
  "OI",
  "Chg OI",
  "Volume",
  "IV",
  "Delta",
  "Bid",
  "LTP",
  "Strike",
  "LTP",
  "Ask",
  "Delta",
  "IV",
  "Volume",
  "Chg OI",
  "OI"
] as const;

export function OptionsWorkspace({ model }: OptionsWorkspaceProps) {
  const [underlying, setUnderlying] =
    useState<OptionsUnderlying>(model.snapshot.underlying);

  const activeSnapshot =
    underlying === model.snapshot.underlying
      ? model.snapshot
      : {
          ...model.snapshot,
          underlying,
          underlyingPrice: null,
          expiry: null,
          daysToExpiry: null,
          strikes: []
        };

  return (
    <div className={styles.workspace}>
      <section className={styles.topbar} aria-labelledby="options-title">
        <div>
          <p className={styles.eyebrow}>NIVEDGE · Options</p>
          <h1 id="options-title">Indian options workspace</h1>
          <p>
            Fast expiry and strike scanning for index options, with paper-first
            planning and broker actions kept separate.
          </p>
        </div>

        <div className={styles.topActions}>
          <Link href="/trader">Trader workspace</Link>
          <Link href="/brokers">Brokers</Link>
          <span>
            {model.marketDataConnected ? "Market feed connected" : "Market feed unavailable"}
          </span>
        </div>
      </section>

      <section className={styles.controls} aria-label="Option chain controls">
        <div className={styles.underlyingTabs}>
          {model.supportedUnderlyings.map((item) => (
            <button
              key={item}
              className={underlying === item ? styles.activeUnderlying : undefined}
              type="button"
              aria-pressed={underlying === item}
              onClick={() => setUnderlying(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className={styles.contractControl}>
          <span>Expiry</span>
          <strong>{activeSnapshot.expiry ?? "Unavailable"}</strong>
          <small>
            {activeSnapshot.daysToExpiry === null
              ? "Market feed required"
              : `${activeSnapshot.daysToExpiry} days`}
          </small>
        </div>

        <div className={styles.contractControl}>
          <span>Underlying</span>
          <strong>{formatMetric(activeSnapshot.underlyingPrice)}</strong>
          <small>{activeSnapshot.asOf ? `As of ${activeSnapshot.asOf}` : "No quote timestamp"}</small>
        </div>

        <div className={styles.contractControl}>
          <span>Broker</span>
          <strong>{model.brokerConnected ? "Connected" : "Not connected"}</strong>
          <Link href="/brokers">Manage</Link>
        </div>
      </section>

      <section className={styles.marketMetrics} aria-label="Options market metrics">
        <article>
          <span>India VIX</span>
          <strong>{formatMetric(activeSnapshot.indiaVix)}</strong>
          <small>Unavailable until sourced</small>
        </article>
        <article>
          <span>PCR</span>
          <strong>{formatMetric(activeSnapshot.putCallRatio)}</strong>
          <small>Put-call ratio</small>
        </article>
        <article>
          <span>Max Pain</span>
          <strong>{formatMetric(activeSnapshot.maxPain)}</strong>
          <small>Unavailable until sourced</small>
        </article>
        <article>
          <span>ATM IV</span>
          <strong>{formatMetric(activeSnapshot.atmImpliedVolatility, "%")}</strong>
          <small>Unavailable until sourced</small>
        </article>
      </section>

      <section className={styles.chainPanel} aria-labelledby="chain-title">
        <div className={styles.chainHeader}>
          <div>
            <p className={styles.eyebrow}>Option chain</p>
            <h2 id="chain-title">{underlying}</h2>
          </div>
          <div className={styles.chainStatus}>
            <span>Expiry</span>
            <strong>{activeSnapshot.expiry ?? "Unavailable"}</strong>
          </div>
        </div>

        <div className={styles.chainLegend} aria-hidden="true">
          <span>CALLS</span>
          <span>STRIKE</span>
          <span>PUTS</span>
        </div>

        <div className={styles.tableViewport}>
          <table className={styles.chainTable}>
            <thead>
              <tr>
                {chainColumns.map((column, index) => (
                  <th
                    key={`${column}-${index}`}
                    scope="col"
                    className={column === "Strike" ? styles.strikeColumn : undefined}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeSnapshot.strikes.length > 0 ? (
                activeSnapshot.strikes.map((row) => (
                  <tr key={row.strike}>
                    <td>{formatMetric(row.call.openInterest)}</td>
                    <td>{formatMetric(row.call.changeInOpenInterest)}</td>
                    <td>{formatMetric(row.call.volume)}</td>
                    <td>{formatMetric(row.call.impliedVolatility)}</td>
                    <td>{formatMetric(row.call.delta)}</td>
                    <td>{formatMetric(row.call.bid)}</td>
                    <td>{formatMetric(row.call.ltp)}</td>
                    <th scope="row" className={styles.strikeColumn}>
                      {formatMetric(row.strike)}
                      {row.isAtm ? <small>ATM</small> : null}
                    </th>
                    <td>{formatMetric(row.put.ltp)}</td>
                    <td>{formatMetric(row.put.ask)}</td>
                    <td>{formatMetric(row.put.delta)}</td>
                    <td>{formatMetric(row.put.impliedVolatility)}</td>
                    <td>{formatMetric(row.put.volume)}</td>
                    <td>{formatMetric(row.put.changeInOpenInterest)}</td>
                    <td>{formatMetric(row.put.openInterest)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={chainColumns.length}>
                    <div className={styles.emptyChain} role="status">
                      <span>ATM</span>
                      <div>
                        <strong>Option-chain prices are unavailable.</strong>
                        <p>
                          NIVEDGE will populate premiums, OI, volume, IV and Greeks
                          only from an approved market-data source. No sample chain
                          is generated on production routes.
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className={styles.chainFoot}>
          <span>
            Source: {activeSnapshot.sourceLabel ?? "Not connected"}
          </span>
          <span>
            Paper positions will be marked here after the paper engine is durable.
          </span>
        </div>
      </section>

      <section className={styles.actionGrid} aria-label="Options next actions">
        <article>
          <p className={styles.eyebrow}>Paper strategy</p>
          <h2>Build the plan before the order.</h2>
          <p>
            Multi-leg strategy planning will use this same chain, but remain
            simulation-only until the paper engine records a fill.
          </p>
          <Link href="/trader#paper-trade">Open paper planner →</Link>
        </article>

        <article>
          <p className={styles.eyebrow}>Broker connection</p>
          <h2>Connection is not order permission.</h2>
          <p>
            Zerodha, Upstox and Dhan connection flows will expose capabilities
            separately from live-order permission.
          </p>
          <Link href="/brokers">Manage brokers →</Link>
        </article>
      </section>
    </div>
  );
}
