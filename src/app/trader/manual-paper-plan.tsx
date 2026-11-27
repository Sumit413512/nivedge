"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { calculatePaperPlan } from "@/domain/paper-trading";

type Estimates = { risk: number; reward: number | null; costs: number };
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function ManualPaperPlan({ symbol, expiry, strike }: { symbol: string; expiry?: string; strike?: number }) {
  const [issue, setIssue] = useState("");
  const [result, setResult] = useState<Estimates | null>(null);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = (name: string) => Number(values.get(name));
    try {
      const plan = calculatePaperPlan({ direction: values.get("direction") === "short" ? "short" : "long",
        quantity: field("quantity"), intendedEntry: field("entry"), stopLoss: field("stop"),
        target: values.get("target") === "" ? null : field("target") });
      const costs = field("fees") + field("slippage") * plan.quantity;
      const risk = plan.riskAmount + costs;
      const reward = plan.rewardAmount === null ? null : plan.rewardAmount - costs;
      if (![risk, reward ?? 0, costs].every(Number.isFinite)) throw new RangeError();
      setResult({ risk, reward, costs }); setIssue("");
    } catch {
      setResult(null);
      setIssue("Check your prices. A long plan needs stop below entry and target above it. A short plan reverses those levels.");
    }
  }

  return (
    <section className="terminal-panel" aria-labelledby="manual-plan-title">
      <h3 id="manual-plan-title">{symbol} paper risk calculator</h3>
      <p>{expiry ? `Expiry ${expiry}` : "Expiry not selected"}{strike ? ` · Strike ${strike}` : ""}</p>
      <p>Enter hypothetical prices. This calculation is session-only and does not create a fill or account record.</p>
      <form onSubmit={calculate} onChange={() => { setResult(null); setIssue(""); }}>
        <div className="terminal-plan-fields">
          <label>Direction<select name="direction"><option value="long">Long</option><option value="short">Short</option></select></label>
          <label>Quantity<input type="number" name="quantity" min="1" step="1" required /></label>
          <label>Entry (₹)<input type="number" name="entry" min=".01" step="any" required /></label>
          <label>Stop loss (₹)<input type="number" name="stop" min=".01" step="any" required /></label>
          <label>Target (₹)<input type="number" name="target" min=".01" step="any" /></label>
          <label>Total fees (₹)<input type="number" name="fees" min="0" step="any" defaultValue="0" required /></label>
          <label>Total slippage per unit (₹)<input type="number" name="slippage" min="0" step="any" defaultValue="0" required /></label>
        </div>
        <div className="terminal-actions"><button type="submit">Calculate paper risk</button><Link className="text-link" href="/paper-trades">Open Paper Trades</Link></div>
      </form>
      {issue && <p role="alert">{issue}</p>}
      {result && <dl aria-live="polite">
        <div><dt>Estimated costs</dt><dd>{money.format(result.costs)}</dd></div>
        <div><dt>Planned risk including costs</dt><dd>{money.format(result.risk)}</dd></div>
        <div><dt>Target reward after costs</dt><dd>{result.reward === null ? "No target" : money.format(result.reward)}</dd></div>
        <div><dt>Reward to risk</dt><dd>{result.reward === null ? "No target" : `${(result.reward / result.risk).toFixed(2)} : 1`}</dd></div>
      </dl>}
    </section>
  );
}
