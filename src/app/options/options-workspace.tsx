"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { instrumentHref, type OptionSide } from "@/modules/options/instrument-context";
import { InstrumentContextBar } from "@/components/instrument-context-bar";

import type {
  OptionsUnderlying,
  OptionsWorkspaceReadModel
} from "@/modules/options/option-chain-read-model";
import { createDisconnectedOptionsSnapshot, selectOptionsWorkspaceUnderlying } from "@/modules/options/workspace-selection";
import {
  defaultOptionChainVisibleRows,
  selectOptionChainPresentationWindow
} from "@/modules/options/option-chain-presentation";
import styles from "./options-workspace.module.css";

interface OptionsWorkspaceProps {
  readonly model: OptionsWorkspaceReadModel;
  readonly underlying: OptionsUnderlying;
  readonly requestedExpiry?: string;
  readonly requestedStrike?: number;
  readonly requestedOptionSide?: OptionSide;
  readonly optionsPath?: "/options" | "/development/options";
  readonly traderPath?: "/trader" | "/development/trader";
  readonly brokerPath?: "/brokers" | "/development/brokers";
}

function formatMetric(value: number | null, suffix = ""): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2
  }).format(value)}${suffix}`;
}

const chainColumns = [
  ["OI", "Calls open interest"],
  ["Chg OI", "Calls change in open interest"],
  ["Volume", "Calls volume"],
  ["IV", "Calls implied volatility"],
  ["Delta", "Calls delta"],
  ["Bid", "Calls bid"],
  ["LTP", "Calls last traded price"],
  ["Strike", "Strike price"],
  ["LTP", "Puts last traded price"],
  ["Ask", "Puts ask"],
  ["Delta", "Puts delta"],
  ["IV", "Puts implied volatility"],
  ["Volume", "Puts volume"],
  ["Chg OI", "Puts change in open interest"],
  ["OI", "Puts open interest"]
] as const;

function ContractPlanLink({ underlying, expiry, strike, side, value, traderPath }: {
  underlying: OptionsUnderlying;
  expiry: string | null;
  strike: number;
  side: "call" | "put";
  value: number | null;
  traderPath: "/trader" | "/development/trader";
}) {
  if (!expiry) return <>{formatMetric(value)}</>;
  return (
    <Link className={styles.contractLink} href={instrumentHref(traderPath, underlying, expiry, "#paper-trade", strike, side)}
      aria-label={`Plan ${underlying} ${strike} ${side} paper trade`}>
      <span>{formatMetric(value)}</span><small>Plan {side}</small>
    </Link>
  );
}

export function OptionsWorkspace({
  model,
  underlying,
  requestedExpiry,
  requestedStrike,
  requestedOptionSide,
  optionsPath = "/options",
  traderPath = "/trader",
  brokerPath = "/brokers"
}: OptionsWorkspaceProps) {

  const [showAllStrikes, setShowAllStrikes] = useState(false);
  const activeModel = selectOptionsWorkspaceUnderlying(model, underlying);
  const snapshot = activeModel.snapshot;
  const expiryMismatch = Boolean(requestedExpiry && snapshot.expiry !== requestedExpiry);
  const activeSnapshot = expiryMismatch ? createDisconnectedOptionsSnapshot(underlying) : snapshot;
  const paperHref = instrumentHref(traderPath, underlying, requestedExpiry ?? snapshot.expiry ?? undefined, "#paper-trade", requestedStrike, requestedOptionSide);
  const strategyHref = instrumentHref("/strategies", underlying, requestedExpiry ?? snapshot.expiry ?? undefined, "", requestedStrike, requestedOptionSide);

  useEffect(() => {
    setShowAllStrikes(false);
  }, [underlying, requestedExpiry, snapshot.expiry]);

  const chainPresentation = useMemo(
    () =>
      selectOptionChainPresentationWindow(activeSnapshot.strikes, {
        expanded: showAllStrikes,
        preferredStrike: requestedStrike,
      }),
    [activeSnapshot.strikes, requestedStrike, showAllStrikes],
  );
  const chainNeedsWindowControl =
    chainPresentation.totalRows > defaultOptionChainVisibleRows;

  return (
    <div className={styles.workspace}>
      <section className={styles.topbar} aria-labelledby="options-title">
        <div>
          <p className={styles.eyebrow}>NIVEDGE · Options</p>
          <h1 id="options-title">Indian Option Chain</h1>
          <p>
            Check expiry, strikes and option data quickly, then plan the trade
            in paper mode before using a broker.
          </p>
        </div>

        <div className={styles.topActions}>
          <Link href={instrumentHref(traderPath, underlying, requestedExpiry ?? undefined, "", requestedStrike, requestedOptionSide)}>Trade</Link>
          <Link href={brokerPath}>Brokers</Link>
          <span>
            {activeModel.marketDataConnected && !expiryMismatch ? "Market data connected" : "Market data unavailable"}
          </span>
        </div>
      </section>

      <InstrumentContextBar
        symbol={underlying}
        expiry={requestedExpiry ?? activeSnapshot.expiry ?? undefined}
        strike={requestedStrike}
        optionSide={requestedOptionSide}
        current="options"
        optionsPath={optionsPath}
        traderPath={traderPath}
      />

      <section className={styles.controls} aria-label="Option Chain controls">
        <div className={styles.underlyingTabs}>
          {model.supportedUnderlyings.map((item) => {
            const underlyingHref = optionsPath === "/options"
              ? instrumentHref("/options", item)
              : instrumentHref(optionsPath, item);
            return (
            <Link key={item} className={underlying === item ? styles.activeUnderlying : undefined}
              href={underlyingHref} aria-current={underlying === item ? "true" : undefined}>
              {item}
            </Link>
            );
          })}
        </div>

        <div className={styles.contractControl}>
          <span>Expiry</span>
          <strong>{activeSnapshot.expiry ?? requestedExpiry ?? "Unavailable"}</strong>
          <small>
            {activeSnapshot.daysToExpiry === null
              ? "Live market data needed"
              : `${activeSnapshot.daysToExpiry} days`}
          </small>
        </div>

        <div className={styles.contractControl}>
          <span>Spot / Underlying</span>
          <strong>{formatMetric(activeSnapshot.underlyingPrice)}</strong>
          <small>{activeSnapshot.asOf ? `As of ${activeSnapshot.asOf}` : "Price time unavailable"}</small>
        </div>

        <div className={styles.contractControl}>
          <span>Broker</span>
          <strong>{model.brokerConnected ? "Connected" : "Not connected"}</strong>
          <Link href={brokerPath}>Manage</Link>
        </div>
      </section>

      <section className={styles.marketMetrics} aria-label="Options market data">
        <article>
          <span>India VIX</span>
          <strong>{formatMetric(activeSnapshot.indiaVix)}</strong>
          <small>Live data needed</small>
        </article>
        <article>
          <span>PCR</span>
          <strong>{formatMetric(activeSnapshot.putCallRatio)}</strong>
          <small>Put-call ratio</small>
        </article>
        <article>
          <span>Max Pain</span>
          <strong>{formatMetric(activeSnapshot.maxPain)}</strong>
          <small>Live data needed</small>
        </article>
        <article>
          <span>ATM IV</span>
          <strong>{formatMetric(activeSnapshot.atmImpliedVolatility, "%")}</strong>
          <small>Live data needed</small>
        </article>
      </section>

      <section className={styles.chainPanel} aria-labelledby="chain-title">
        <div className={styles.chainHeader}>
          <div>
            <p className={styles.eyebrow}>Option Chain</p>
            <h2 id="chain-title">{underlying}</h2>
          </div>
          <div className={styles.chainMeta}>
            <div className={styles.chainStatus}><span>Expiry</span><strong>{activeSnapshot.expiry ?? "Unavailable"}</strong></div>
            <div className={styles.chainStatus}><span>Source</span><strong>{activeSnapshot.sourceLabel ?? "Not connected"}</strong></div>
            <div className={styles.chainStatus}><span>Freshness</span><strong>{activeSnapshot.asOf ? `Fresh · ${activeSnapshot.asOf}` : "Unavailable"}</strong></div>
          </div>
        </div>

        <div className={styles.workflowRail} aria-label="Option planning workflow">
          <span><strong>Contract</strong> choose call or put</span>
          <span><strong>Evidence</strong> inspect source and freshness</span>
          <span><strong>Paper plan</strong> set entry, stop and target</span>
        </div>

        <div className={styles.chainLegend} aria-hidden="true">
          <span>CALLS</span>
          <span>STRIKE</span>
          <span>PUTS</span>
        </div>

        {chainNeedsWindowControl ? (
          <div className={styles.chainWindowControl}>
            <p aria-live="polite">
              {chainPresentation.expanded
                ? `Showing all ${chainPresentation.totalRows} validated strikes.`
                : `Showing ${chainPresentation.rows.length} of ${chainPresentation.totalRows} validated strikes around ${requestedStrike ? "the selected strike" : "ATM"}${chainPresentation.focusStrike === null ? "" : ` (${formatMetric(chainPresentation.focusStrike)})`}.`}
            </p>
            <button
              type="button"
              aria-controls="option-chain-table"
              aria-expanded={chainPresentation.expanded}
              onClick={() => setShowAllStrikes((current) => !current)}
            >
              {chainPresentation.expanded
                ? "Focus near selected strike / ATM"
                : `Show all ${chainPresentation.totalRows} strikes`}
            </button>
          </div>
        ) : null}

        <div
          className={styles.tableViewport}
          role="region"
          aria-label="Option Chain table"
          tabIndex={0}
        >
          <table id="option-chain-table" className={styles.chainTable} aria-label={`${underlying} option chain`}>
            <thead>
              <tr>
                {chainColumns.map(([column, accessibleName]) => (
                  <th
                    key={accessibleName}
                    scope="col"
                    aria-label={accessibleName}
                    className={column === "Strike" ? styles.strikeColumn : undefined}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chainPresentation.rows.map((row) => (
                <tr key={row.strike}>
                  <td>{formatMetric(row.call.openInterest)}</td>
                  <td>{formatMetric(row.call.changeInOpenInterest)}</td>
                  <td>{formatMetric(row.call.volume)}</td>
                  <td>{formatMetric(row.call.impliedVolatility)}</td>
                  <td>{formatMetric(row.call.delta)}</td>
                  <td>{formatMetric(row.call.bid)}</td>
                  <td><ContractPlanLink underlying={underlying} expiry={activeSnapshot.expiry} strike={row.strike} side="call" value={row.call.ltp} traderPath={traderPath} /></td>
                  <th scope="row" className={styles.strikeColumn}>
                    {activeSnapshot.expiry ? (
                      <Link href={instrumentHref(traderPath, underlying, activeSnapshot.expiry, "#paper-trade", row.strike)}
                        aria-label={`Plan strike ${row.strike}`}>{formatMetric(row.strike)}</Link>
                    ) : formatMetric(row.strike)}
                    {row.isAtm ? <small>ATM</small> : null}
                  </th>
                  <td><ContractPlanLink underlying={underlying} expiry={activeSnapshot.expiry} strike={row.strike} side="put" value={row.put.ltp} traderPath={traderPath} /></td>
                  <td>{formatMetric(row.put.ask)}</td>
                  <td>{formatMetric(row.put.delta)}</td>
                  <td>{formatMetric(row.put.impliedVolatility)}</td>
                  <td>{formatMetric(row.put.volume)}</td>
                  <td>{formatMetric(row.put.changeInOpenInterest)}</td>
                  <td>{formatMetric(row.put.openInterest)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {activeSnapshot.strikes.length === 0 ? (
          <div className={styles.emptyChain} role="status">
            <span>ATM</span>
            <div>
              <strong>Option Chain prices are unavailable.</strong>
              <p>
                {expiryMismatch ? "No chain is available for the requested expiry." : "Premiums, OI, volume, IV and Greeks will appear when real market data is connected."}
                {" "}NIVEDGE does not show fake sample prices.
              </p>
            </div>
          </div>
        ) : null}

        <div className={styles.chainFoot}>
          <span>Source: {activeSnapshot.sourceLabel ?? "Not connected"}</span>
          <span>Paper positions will appear here when paper positions are enabled.</span>
        </div>
      </section>

      <section className={styles.actionGrid} aria-label="Options next actions">
        <article>
          <p className={styles.eyebrow}>Multi-leg Strategy</p>
          <h2>Build the payoff before the basket.</h2>
          <p>Carry this index, expiry and selected strike into the paper-only Strategy Lab.</p>
          <Link href={strategyHref}>Open Strategy Lab</Link>
        </article>

        <article>
          <p className={styles.eyebrow}>Paper Trade</p>
          <h2>Build the single-leg plan before the order.</h2>
          <p>Carry this contract into the existing paper planner.</p>
          <Link href={paperHref}>Open Paper Trade</Link>
        </article>

        <article>
          <p className={styles.eyebrow}>Broker</p>
          <h2>Connecting a broker does not place an order.</h2>
          <p>
            Zerodha, Upstox and Dhan are the first broker connections planned.
            A live order will still need your review and confirmation.
          </p>
          <Link href={brokerPath}>Connect Broker</Link>
        </article>
      </section>
    </div>
  );
}
