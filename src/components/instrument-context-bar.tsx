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
  ["markets", "01", "Markets", "Discover", "/markets"],
  ["options", "02", "Options", "Inspect", "/options"],
  ["research", "03", "Research", "Verify", "/research"],
  ["trader", "04", "Trader", "Plan", "/trader"],
  ["paper-trades", "05", "Paper Trades", "Review", "/paper-trades"]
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
        {tools.map(([tool, number, label, action, path]) => {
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
            aria-current={current === tool ? "step" : undefined}
          >
            <small>{number} · {action}</small>
            <span>{label}</span>
          </Link>
          );
        })}
      </nav>
      <div className={styles.boundary}>
        <span>Workflow</span>
        <strong>Step {tools.findIndex(([tool]) => tool === current) + 1} of {tools.length}</strong>
        <small>Paper first · context only · no order sent</small>
      </div>
    </section>
  );
}
