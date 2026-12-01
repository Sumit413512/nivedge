import Link from "next/link";
import type { IndianOptionsUnderlying } from "@/domain/options-market-data";
import { instrumentHref, type OptionSide } from "@/modules/options/instrument-context";
import styles from "./instrument-context-bar.module.css";

export type InstrumentContextTool = "markets" | "options" | "trader" | "research" | "paper-trades";

export interface InstrumentContextBarProps {
  readonly symbol: IndianOptionsUnderlying;
  readonly expiry?: string;
  readonly strike?: number;
  readonly optionSide?: OptionSide;
  readonly current: InstrumentContextTool;
  readonly optionsPath?: "/options" | "/development/options";
  readonly traderPath?: "/trader" | "/development/trader";
}

const tools = [
  ["markets", "Markets", "/markets"],
  ["options", "Option Chain", "/options"],
  ["trader", "Chart & Plan", "/trader"],
  ["research", "Research", "/research"],
  ["paper-trades", "Paper Trades", "/paper-trades"]
] as const;

export function InstrumentContextBar({
  symbol,
  expiry,
  strike,
  optionSide,
  current,
  optionsPath = "/options",
  traderPath = "/trader"
}: InstrumentContextBarProps) {
  const contract = [
    expiry,
    strike === undefined ? undefined : `Strike ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 4 }).format(strike)}`,
    optionSide?.toUpperCase()
  ].filter(Boolean).join(" · ");

  return (
    <section className={styles.bar} aria-label="Selected instrument context">
      <div className={styles.identity}>
        <span>Selected instrument</span>
        <strong>{symbol}</strong>
        <small>{contract || "No option contract selected"}</small>
      </div>
      <nav className={styles.tools} aria-label={`${symbol} workflow`}>
        {tools.map(([tool, label, path]) => {
          const targetPath =
            tool === "options" ? optionsPath :
            tool === "trader" ? traderPath :
            path;
          const href = instrumentHref(
            targetPath,
            symbol,
            expiry,
            tool === "trader" ? "#paper-trade" : "",
            strike,
            optionSide
          );
          return (
          <Link
            key={tool}
            href={href}
            aria-current={current === tool ? "page" : undefined}
          >
            <span>{label}</span>
            <small>{current === tool ? "Current" : "Open"}</small>
          </Link>
          );
        })}
      </nav>
      <div className={styles.boundary}>
        <span>Mode</span>
        <strong>Paper first</strong>
        <small>Context only · no order sent</small>
      </div>
    </section>
  );
}
