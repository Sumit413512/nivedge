"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { draftKey, estimateManualDraft, readManualDrafts, saveManualDraft, type ManualDraft } from "@/modules/paper-trading/manual-drafts";

type Estimates = { risk: number; reward: number | null; costs: number; breakEven: number };
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function ManualPaperPlan({ symbol, expiry, strike }: { symbol: string; expiry?: string; strike?: number }) {
  const [issue, setIssue] = useState("");
  const [result, setResult] = useState<Estimates | null>(null);
  const [initial, setInitial] = useState<ManualDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const contractKey = draftKey({ symbol, expiry, strike });

  useEffect(() => {
    try { setInitial(readManualDrafts().find(draft => draftKey(draft) === contractKey) ?? null); }
    catch { setNotice("Draft storage is unavailable in this browser tab."); }
    setReady(true);
  }, [contractKey]);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = (name: string) => Number(values.get(name));
    try {
      const draft: ManualDraft = { symbol, expiry, strike,
        direction: values.get("direction") === "short" ? "short" : "long",
        quantity: field("quantity"), entry: field("entry"), stop: field("stop"),
        target: values.get("target") === "" ? null : field("target"),
        fees: field("fees"), slippage: field("slippage"), note: String(values.get("note") ?? "").trim()
      };
      const estimate = estimateManualDraft(draft);
      const breakEven = draft.entry + (draft.direction === "long" ? 1 : -1) * estimate.costs / draft.quantity;
      if (!Number.isFinite(breakEven)) throw new RangeError("Invalid break-even");
      setResult({ ...estimate, breakEven }); setIssue("");
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      if (submitter?.getAttribute("value") === "save") {
        try { saveManualDraft(draft); setNotice("Draft saved to this tab."); }
        catch (error) {
          setNotice(error instanceof RangeError ? "Remove a draft in Paper Trades before saving another." : "The draft could not be saved in this tab.");
        }
      }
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
      {notice && <p role="status">{notice}</p>}
      {ready && <form onSubmit={calculate} onChange={() => { setResult(null); setIssue(""); setNotice(""); }}>
        <div className="terminal-plan-fields">
          <label>Direction<select name="direction" defaultValue={initial?.direction}><option value="long">Long</option><option value="short">Short</option></select></label>
          <label>Quantity<input type="number" name="quantity" defaultValue={initial?.quantity ?? ""} min="1" step="1" required /></label>
          <label>Entry (₹)<input type="number" name="entry" defaultValue={initial?.entry ?? ""} min=".01" step="any" required /></label>
          <label>Stop loss (₹)<input type="number" name="stop" defaultValue={initial?.stop ?? ""} min=".01" step="any" required /></label>
          <label>Target (₹)<input type="number" name="target" defaultValue={initial?.target ?? ""} min=".01" step="any" /></label>
          <label>Total fees (₹)<input type="number" name="fees" min="0" step="any" defaultValue={initial?.fees ?? 0} required /></label>
          <label>Total slippage per unit (₹)<input type="number" name="slippage" min="0" step="any" defaultValue={initial?.slippage ?? 0} required /></label>
          <label>Journal note<textarea name="note" maxLength={500} defaultValue={initial?.note} /></label>
        </div>
        <div className="terminal-actions"><button type="submit">Calculate paper risk</button><button type="submit" value="save">Save draft to this tab</button><Link className="text-link" href="/paper-trades">Open Paper Trades</Link></div>
      </form>}
      {issue && <p role="alert">{issue}</p>}
      {result && <div aria-live="polite"><dl>
        <div><dt>Estimated costs</dt><dd>{money.format(result.costs)}</dd></div>
        <div><dt>Planned risk including costs</dt><dd>{money.format(result.risk)}</dd></div>
        <div><dt>Target reward after costs</dt><dd>{result.reward === null ? "No target" : money.format(result.reward)}</dd></div>
        <div><dt>Reward to risk</dt><dd>{result.reward === null ? "No target" : `${(result.reward / result.risk).toFixed(2)} : 1`}</dd></div>
      </dl>
        <div className="terminal-table paper-scenarios" role="region" aria-label="Paper outcome scenarios" tabIndex={0}>
          <table>
            <caption>Hypothetical exit outcomes after costs</caption>
            <thead><tr><th scope="col">Exit scenario</th><th scope="col">Estimated result</th></tr></thead>
            <tbody>
              <tr><th scope="row">Stop loss</th><td>{money.format(-result.risk)}</td></tr>
              <tr><th scope="row">Exit at entry</th><td>{money.format(-result.costs || 0)}</td></tr>
              <tr><th scope="row">Target</th><td>{result.reward === null ? "No target" : money.format(result.reward)}</td></tr>
            </tbody>
          </table>
        </div>
        <p>Break-even exit per unit {result.breakEven <= 0 ? "Unavailable at a positive price" : money.format(result.breakEven)}.</p>
      </div>}
    </section>
  );
}
