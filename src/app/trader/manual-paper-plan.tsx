"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { IndianOptionsUnderlying } from "@/domain/options-market-data";
import { instrumentHref, type OptionSide } from "@/modules/options/instrument-context";
import {
  optionPaperPlanPriceAligned,
  optionPaperPlanQuantityAligned,
  optionPaperPlanReferenceMatches,
  type OptionPaperPlanReference
} from "@/modules/options/option-paper-plan-reference";
import { draftKey, estimateManualDraft, readManualDrafts, saveManualDraft, type ManualDraft } from "@/modules/paper-trading/manual-drafts";
import {
  removeManualDraftReferenceEvidence,
  saveManualDraftReferenceEvidence
} from "@/modules/paper-trading/manual-draft-reference-evidence";
import styles from "./manual-paper-plan.module.css";

type Estimates = { risk: number; reward: number | null; costs: number; breakEven: number; notional: number };
type FieldName = "quantity" | "entry" | "stop" | "target" | "fees" | "slippage";
type FieldErrors = Partial<Record<FieldName, string>>;
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function numberValue(values: FormData, name: FieldName) { return Number(values.get(name)); }

function validateFields(
  values: FormData,
  direction: ManualDraft["direction"],
  reference?: OptionPaperPlanReference
): FieldErrors {
  const quantity = numberValue(values, "quantity");
  const entry = numberValue(values, "entry");
  const stop = numberValue(values, "stop");
  const targetRaw = values.get("target");
  const target = targetRaw === "" ? null : numberValue(values, "target");
  const fees = numberValue(values, "fees");
  const slippage = numberValue(values, "slippage");
  const errors: FieldErrors = {};
  if (!Number.isInteger(quantity) || quantity < 1) errors.quantity = "Enter a whole-number quantity of at least 1.";
  if (!Number.isFinite(entry) || entry <= 0) errors.entry = "Enter a positive hypothetical entry price.";
  if (!Number.isFinite(stop) || stop <= 0) errors.stop = "Enter a positive stop-loss price.";
  if (target !== null && (!Number.isFinite(target) || target <= 0)) errors.target = "Enter a positive target or leave it blank.";
  if (!Number.isFinite(fees) || fees < 0) errors.fees = "Fees cannot be negative.";
  if (!Number.isFinite(slippage) || slippage < 0) errors.slippage = "Slippage cannot be negative.";
  if (!errors.entry && !errors.stop) {
    if (direction === "long" && stop >= entry) errors.stop = "For a long plan, stop loss must be below entry.";
    if (direction === "short" && stop <= entry) errors.stop = "For a short plan, stop loss must be above entry.";
  }
  if (!errors.entry && !errors.target && target !== null) {
    if (direction === "long" && target <= entry) errors.target = "For a long plan, target must be above entry.";
    if (direction === "short" && target >= entry) errors.target = "For a short plan, target must be below entry.";
  }
  if (reference) {
    if (
      !errors.quantity &&
      !optionPaperPlanQuantityAligned(quantity, reference.lotSize)
    ) {
      errors.quantity =
        "Use a whole number of contracts in multiples of the verified lot size (" +
        reference.lotSize +
        ").";
    }
    if (
      !errors.entry &&
      !optionPaperPlanPriceAligned(entry, reference.tickSize)
    ) {
      errors.entry =
        "Entry must align to the verified tick size of ₹" +
        reference.tickSize +
        ".";
    }
    if (
      !errors.stop &&
      !optionPaperPlanPriceAligned(stop, reference.tickSize)
    ) {
      errors.stop =
        "Stop loss must align to the verified tick size of ₹" +
        reference.tickSize +
        ".";
    }
    if (
      target !== null &&
      !errors.target &&
      !optionPaperPlanPriceAligned(target, reference.tickSize)
    ) {
      errors.target =
        "Target must align to the verified tick size of ₹" +
        reference.tickSize +
        ".";
    }
  }
  return errors;
}

function ErrorText({ name, errors }: { name: FieldName; errors: FieldErrors }) {
  return errors[name] ? <span id={`${name}-error`} className={styles.fieldError}>{errors[name]}</span> : null;
}

export function ManualPaperPlan({
  symbol,
  expiry,
  strike,
  optionSide,
  reference,
  verifiedDerivativeLifecycleHref,
  planningDefaultQuantity
}: {
  symbol: IndianOptionsUnderlying;
  expiry?: string;
  strike?: number;
  optionSide?: OptionSide;
  reference?: OptionPaperPlanReference;
  verifiedDerivativeLifecycleHref?: string;
  planningDefaultQuantity?: number;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [issue, setIssue] = useState("");
  const [result, setResult] = useState<Estimates | null>(null);
  const [initial, setInitial] = useState<ManualDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const contractKey = draftKey({ symbol, expiry, strike, optionSide });
  const matchingReference =
    reference &&
    optionPaperPlanReferenceMatches(reference, {
      underlying: symbol,
      expiry,
      strike,
      optionSide
    })
      ? reference
      : undefined;
  const verifiedLifecycleHref =
    matchingReference &&
    typeof verifiedDerivativeLifecycleHref === "string" &&
    verifiedDerivativeLifecycleHref.startsWith(
      "/development/brokers?quote=1&contract=1&instrument="
    ) &&
    verifiedDerivativeLifecycleHref.endsWith(
      "#zerodha-contract-specification"
    )
      ? verifiedDerivativeLifecycleHref
      : undefined;

  useEffect(() => {
    setReady(false); setInitial(null); setResult(null); setErrors({}); setIssue(""); setNotice("");
    try { setInitial(readManualDrafts().find(draft => draftKey(draft) === contractKey) ?? null); }
    catch { setNotice("Draft storage is unavailable in this browser tab."); }
    setReady(true);
  }, [contractKey]);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const direction = values.get("direction") === "short" ? "short" : "long";
    const nextErrors = validateFields(values, direction, matchingReference);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors); setResult(null); setIssue("Review the highlighted inputs before calculating this paper plan.");
      return;
    }
    try {
      const draft: ManualDraft = {
        symbol, expiry, strike, optionSide, direction,
        quantity: numberValue(values, "quantity"), entry: numberValue(values, "entry"), stop: numberValue(values, "stop"),
        target: values.get("target") === "" ? null : numberValue(values, "target"),
        fees: numberValue(values, "fees"), slippage: numberValue(values, "slippage"), note: String(values.get("note") ?? "").trim()
      };
      const estimate = estimateManualDraft(draft);
      const breakEven = draft.entry + (draft.direction === "long" ? 1 : -1) * estimate.costs / draft.quantity;
      const notional = draft.entry * draft.quantity;
      if (![breakEven, notional].every(Number.isFinite)) throw new RangeError("Invalid estimate");
      setResult({ ...estimate, breakEven, notional }); setErrors({}); setIssue("");
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      if (submitter?.getAttribute("value") === "save") {
        try {
          saveManualDraft(draft);
          setInitial(draft);

          let evidenceNotice = "";
          try {
            if (matchingReference) {
              saveManualDraftReferenceEvidence(
                draft,
                matchingReference
              );
            } else {
              removeManualDraftReferenceEvidence(contractKey);
            }
          } catch {
            evidenceNotice =
              " Broker reference evidence could not be retained in this tab; the paper draft itself is still saved.";
          }

          setNotice(
            "Draft saved to this tab. It remains a paper plan, not a fill." +
              evidenceNotice
          );
        } catch (error) {
          setNotice(
            error instanceof RangeError
              ? "Remove a draft in Paper Trades before saving another."
              : "The draft could not be saved in this tab."
          );
        }
      }
    } catch {
      setResult(null); setIssue("This paper estimate could not be calculated. Review the inputs and try again.");
    }
  }

  const contractName = [symbol, expiry, strike ? `${strike}` : undefined, optionSide?.toUpperCase()].filter(Boolean).join(" · ");
  return (
    <section className={styles.panel} aria-label={`${symbol} paper risk calculator`}>
      <div className={styles.headingRow}>
        <div><p className={styles.eyebrow}>Instrument paper planner</p><h3 id="manual-plan-title">Build the risk before the trade.</h3><p className={styles.contract}>{contractName}</p></div>
        <span className={styles.paperBadge}>PAPER ONLY</span>
      </div>
      <div className={styles.workflow} aria-label="Paper plan workflow">
        <span><strong>Contract</strong> {optionSide ? `${optionSide} selected` : "underlying selected"}</span>
        <span><strong>Risk</strong> enter your own assumptions</span>
        <span><strong>Draft</strong> save to this tab</span>
      </div>
      <p className={styles.disclosure}>
        Inputs remain your hypothetical paper plan. Nivedge does not submit an order or create a fill.
        Draft storage is session-only.
      </p>
      {matchingReference ? (
        <aside className={styles.reference} aria-label="Broker price reference">
          <div>
            <span>Editable starting reference</span>
            <strong>{money.format(matchingReference.price)}</strong>
          </div>
          <p>
            {matchingReference.sourceLabel} · observed{" "}
            {new Intl.DateTimeFormat("en-IN", {
              timeZone: "Asia/Kolkata",
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: true
            }).format(new Date(matchingReference.observedAt))}
            {" "}· snapshot age when loaded{" "}
            {(matchingReference.ageMs / 1000).toFixed(1)}s.
            {" "}Contract {matchingReference.instrument} · lot size{" "}
            {matchingReference.lotSize.toLocaleString("en-IN")} · tick{" "}
            {money.format(matchingReference.tickSize)}.
            This only prefills the entry field. You may edit it; it is not a fill,
            executable quote, broker order, or verified execution record.
          </p>
          {verifiedLifecycleHref ? (
            <div className={styles.referenceAction}>
              <Link href={verifiedLifecycleHref}>
                Open verified derivative paper lifecycle
              </Link>
              <small>
                Re-checks the exact Kite contract and fresh quote before any
                simulated paper position can be opened. Live orders stay disabled.
              </small>
            </div>
          ) : null}
        </aside>
      ) : (
        <p className={styles.disclosureSecondary}>
          No fresh broker reference is attached. Enter your own hypothetical entry price.
        </p>
      )}
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {ready && <form className={styles.form} onSubmit={calculate} noValidate onChange={() => { setResult(null); setErrors({}); setIssue(""); setNotice(""); }}>
        <div className={styles.fields}>
          <label>Direction<select name="direction" defaultValue={initial?.direction ?? "long"}><option value="long">Long</option><option value="short">Short</option></select></label>
          <label>Quantity<input aria-invalid={Boolean(errors.quantity)} aria-describedby={errors.quantity ? "quantity-error" : undefined} type="number" name="quantity" defaultValue={initial?.quantity ?? matchingReference?.lotSize ?? planningDefaultQuantity ?? ""} min={matchingReference?.lotSize ?? 1} step={matchingReference?.lotSize ?? 1} inputMode="numeric" /><ErrorText name="quantity" errors={errors} /></label>
          <label>Entry (₹)<input aria-invalid={Boolean(errors.entry)} aria-describedby={errors.entry ? "entry-error" : undefined} type="number" name="entry" defaultValue={initial?.entry ?? matchingReference?.price ?? ""} min=".01" step={matchingReference?.tickSize ?? "any"} inputMode="decimal" /><ErrorText name="entry" errors={errors} /></label>
          <label>Stop loss (₹)<input aria-invalid={Boolean(errors.stop)} aria-describedby={errors.stop ? "stop-error" : undefined} type="number" name="stop" defaultValue={initial?.stop ?? ""} min=".01" step={matchingReference?.tickSize ?? "any"} inputMode="decimal" /><ErrorText name="stop" errors={errors} /></label>
          <label>Target (₹)<input aria-invalid={Boolean(errors.target)} aria-describedby={errors.target ? "target-error" : undefined} type="number" name="target" defaultValue={initial?.target ?? ""} min=".01" step={matchingReference?.tickSize ?? "any"} inputMode="decimal" /><ErrorText name="target" errors={errors} /></label>
          <label>Total fees (₹)<input aria-invalid={Boolean(errors.fees)} aria-describedby={errors.fees ? "fees-error" : undefined} type="number" name="fees" min="0" step="any" inputMode="decimal" defaultValue={initial?.fees ?? 0} /><ErrorText name="fees" errors={errors} /></label>
          <label>Total slippage per unit (₹)<input aria-invalid={Boolean(errors.slippage)} aria-describedby={errors.slippage ? "slippage-error" : undefined} type="number" name="slippage" min="0" step="any" inputMode="decimal" defaultValue={initial?.slippage ?? 0} /><ErrorText name="slippage" errors={errors} /></label>
          <label className={styles.note}>Journal note<textarea name="note" maxLength={500} defaultValue={initial?.note} placeholder="Why this setup, what invalidates it, and what you will review" /></label>
        </div>
        {issue && <p className={styles.issue} role="alert">{issue}</p>}
        <div className={styles.actions}><button type="submit">Calculate paper risk</button><button className={styles.secondaryButton} type="submit" value="save">Save draft to this tab</button><Link href={instrumentHref("/paper-trades", symbol, expiry, "", strike, optionSide)}>Open Paper Trades</Link></div>
      </form>}
      {result && <div className={styles.result} aria-live="polite">
        <div className={styles.metrics}>
          <div><span>Hypothetical notional</span><strong>{money.format(result.notional)}</strong></div><div><span>Estimated costs</span><strong>{money.format(result.costs)}</strong></div>
          <div><span>Planned risk</span><strong>{money.format(result.risk)}</strong></div><div><span>Target reward</span><strong>{result.reward === null ? "No target" : money.format(result.reward)}</strong></div>
          <div><span>Reward to risk</span><strong>{result.reward === null ? "No target" : `${(result.reward / result.risk).toFixed(2)} : 1`}</strong></div>
        </div>
        <div className={styles.scenarios} role="region" aria-label="Paper outcome scenarios" tabIndex={0}>
          <table><caption>Hypothetical exit outcomes after costs</caption><thead><tr><th scope="col">Exit scenario</th><th scope="col">Estimated result</th></tr></thead><tbody>
            <tr><th scope="row">Stop loss</th><td>{money.format(-result.risk)}</td></tr><tr><th scope="row">Exit at entry</th><td>{money.format(-result.costs || 0)}</td></tr><tr><th scope="row">Target</th><td>{result.reward === null ? "No target" : money.format(result.reward)}</td></tr>
          </tbody></table>
        </div>
        <p className={styles.breakEven}>Break-even exit per unit {result.breakEven <= 0 ? "Unavailable at a positive price" : money.format(result.breakEven)}.</p>
      </div>}
    </section>
  );
}
