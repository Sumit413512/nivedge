"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  brokerWorkflowHref,
  type BrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import {
  brokerManualDraftKey,
  brokerManualDraftSupported,
  estimateBrokerManualDraft,
  readBrokerManualDrafts,
  saveBrokerManualDraft,
  type BrokerManualDraft
} from "@/modules/paper-trading/broker-manual-drafts";
import styles from "./manual-paper-plan.module.css";

type Estimates = {
  risk: number;
  reward: number | null;
  costs: number;
  breakEven: number;
  notional: number;
};
type FieldName = "quantity" | "entry" | "stop" | "target" | "fees" | "slippage";
type FieldErrors = Partial<Record<FieldName, string>>;
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function numberValue(values: FormData, name: FieldName) {
  return Number(values.get(name));
}

function validateFields(values: FormData, direction: BrokerManualDraft["direction"]): FieldErrors {
  const quantity = numberValue(values, "quantity");
  const entry = numberValue(values, "entry");
  const stop = numberValue(values, "stop");
  const targetRaw = values.get("target");
  const target = targetRaw === "" ? null : numberValue(values, "target");
  const fees = numberValue(values, "fees");
  const slippage = numberValue(values, "slippage");
  const errors: FieldErrors = {};

  if (!Number.isInteger(quantity) || quantity < 1) {
    errors.quantity = "Enter a whole-number share quantity of at least 1.";
  }
  if (!Number.isFinite(entry) || entry <= 0) {
    errors.entry = "Enter a positive hypothetical entry price.";
  }
  if (!Number.isFinite(stop) || stop <= 0) {
    errors.stop = "Enter a positive stop-loss price.";
  }
  if (target !== null && (!Number.isFinite(target) || target <= 0)) {
    errors.target = "Enter a positive target or leave it blank.";
  }
  if (!Number.isFinite(fees) || fees < 0) errors.fees = "Fees cannot be negative.";
  if (!Number.isFinite(slippage) || slippage < 0) errors.slippage = "Slippage cannot be negative.";

  if (!errors.entry && !errors.stop) {
    if (direction === "long" && stop >= entry) {
      errors.stop = "For a long cash plan, stop loss must be below entry.";
    }
    if (direction === "short" && stop <= entry) {
      errors.stop = "For a short cash plan, stop loss must be above entry.";
    }
  }

  if (!errors.entry && !errors.target && target !== null) {
    if (direction === "long" && target <= entry) {
      errors.target = "For a long cash plan, target must be above entry.";
    }
    if (direction === "short" && target >= entry) {
      errors.target = "For a short cash plan, target must be below entry.";
    }
  }
  return errors;
}

function ErrorText({ name, errors }: { name: FieldName; errors: FieldErrors }) {
  return errors[name]
    ? <span id={"broker-" + name + "-error"} className={styles.fieldError}>{errors[name]}</span>
    : null;
}

export function BrokerManualPaperPlan({
  instrument,
  planningDefaultQuantity
}: {
  readonly instrument: BrokerWorkflowInstrument;
  readonly planningDefaultQuantity?: number;
}) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [issue, setIssue] = useState("");
  const [result, setResult] = useState<Estimates | null>(null);
  const [initial, setInitial] = useState<BrokerManualDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const supported = brokerManualDraftSupported(instrument);
  const contractKey = brokerManualDraftKey(instrument);

  useEffect(() => {
    setReady(false);
    setInitial(null);
    setResult(null);
    setErrors({});
    setIssue("");
    setNotice("");
    try {
      setInitial(
        readBrokerManualDrafts().find(draft => brokerManualDraftKey(draft) === contractKey) ?? null
      );
    } catch {
      setNotice("Broker paper-draft storage is unavailable in this browser tab.");
    }
    setReady(true);
  }, [contractKey]);

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const direction = values.get("direction") === "short" ? "short" : "long";
    const nextErrors = validateFields(values, direction);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setResult(null);
      setIssue("Review the highlighted inputs before calculating this broker-linked paper plan.");
      return;
    }

    try {
      const draft: BrokerManualDraft = {
        exchange: instrument.exchange,
        symbol: instrument.symbol,
        direction,
        quantity: numberValue(values, "quantity"),
        entry: numberValue(values, "entry"),
        stop: numberValue(values, "stop"),
        target: values.get("target") === "" ? null : numberValue(values, "target"),
        fees: numberValue(values, "fees"),
        slippage: numberValue(values, "slippage"),
        note: String(values.get("note") ?? "").trim()
      };
      const estimate = estimateBrokerManualDraft(draft);
      const breakEven = draft.entry +
        (draft.direction === "long" ? 1 : -1) * estimate.costs / draft.quantity;
      if (!Number.isFinite(breakEven)) throw new RangeError("Invalid estimate");

      setResult({ ...estimate, breakEven });
      setErrors({});
      setIssue("");

      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      if (submitter?.getAttribute("value") === "save") {
        try {
          saveBrokerManualDraft(draft);
          setInitial(draft);
          setNotice(
            "Manual broker-linked draft saved to this browser tab. No market price, fill, broker order or account position was created."
          );
        } catch (error) {
          setNotice(
            error instanceof RangeError
              ? "Remove a broker draft in Paper Trades before saving another."
              : "The broker-linked draft could not be saved in this tab."
          );
        }
      }
    } catch {
      setResult(null);
      setIssue("This broker-linked paper estimate could not be calculated. Review the inputs and try again.");
    }
  }

  if (!supported) return null;

  return (
    <section className={styles.panel} aria-label={instrument.instrument + " manual cash paper risk calculator"}>
      <div className={styles.headingRow}>
        <div>
          <p className={styles.eyebrow}>Manual broker-linked cash planner</p>
          <h3>Build your own hypothesis without inventing research.</h3>
          <p className={styles.contract}>{instrument.instrument} · NSE/BSE cash units</p>
        </div>
        <span className={styles.paperBadge}>PAPER ONLY</span>
      </div>

      <div className={styles.workflow} aria-label="Broker-linked paper plan workflow">
        <span><strong>Instrument</strong> broker context only</span>
        <span><strong>Risk</strong> your manual assumptions</span>
        <span><strong>Draft</strong> session-only storage</span>
      </div>

      <p className={styles.disclosure}>
        This manual planner does not claim a published setup exists. Enter your own hypothetical cash-share quantity,
        entry, stop and target. NIVEDGE does not fetch a price for these inputs, submit an order, assume a fill or create
        an account position. Derivative lot size, margin and contract multipliers are intentionally outside this cash-only planner.
      </p>

      {notice && <p className={styles.notice} role="status">{notice}</p>}

      {ready ? (
        <form
          className={styles.form}
          onSubmit={calculate}
          noValidate
          onChange={() => {
            setResult(null);
            setErrors({});
            setIssue("");
            setNotice("");
          }}
        >
          <div className={styles.fields}>
            <label>
              Direction
              <select name="direction" defaultValue={initial?.direction ?? "long"}>
                <option value="long">Long</option>
                <option value="short">Short</option>
              </select>
            </label>
            <label>
              Share quantity
              <input
                aria-invalid={Boolean(errors.quantity)}
                aria-describedby={errors.quantity ? "broker-quantity-error" : undefined}
                type="number"
                name="quantity"
                defaultValue={initial?.quantity ?? planningDefaultQuantity ?? ""}
                min="1"
                step="1"
                inputMode="numeric"
              />
              <ErrorText name="quantity" errors={errors} />
            </label>
            <label>
              Entry (₹)
              <input
                aria-invalid={Boolean(errors.entry)}
                aria-describedby={errors.entry ? "broker-entry-error" : undefined}
                type="number"
                name="entry"
                defaultValue={initial?.entry ?? ""}
                min=".01"
                step="any"
                inputMode="decimal"
              />
              <ErrorText name="entry" errors={errors} />
            </label>
            <label>
              Stop loss (₹)
              <input
                aria-invalid={Boolean(errors.stop)}
                aria-describedby={errors.stop ? "broker-stop-error" : undefined}
                type="number"
                name="stop"
                defaultValue={initial?.stop ?? ""}
                min=".01"
                step="any"
                inputMode="decimal"
              />
              <ErrorText name="stop" errors={errors} />
            </label>
            <label>
              Target (₹)
              <input
                aria-invalid={Boolean(errors.target)}
                aria-describedby={errors.target ? "broker-target-error" : undefined}
                type="number"
                name="target"
                defaultValue={initial?.target ?? ""}
                min=".01"
                step="any"
                inputMode="decimal"
              />
              <ErrorText name="target" errors={errors} />
            </label>
            <label>
              Total fees (₹)
              <input
                aria-invalid={Boolean(errors.fees)}
                aria-describedby={errors.fees ? "broker-fees-error" : undefined}
                type="number"
                name="fees"
                min="0"
                step="any"
                inputMode="decimal"
                defaultValue={initial?.fees ?? 0}
              />
              <ErrorText name="fees" errors={errors} />
            </label>
            <label>
              Slippage per share (₹)
              <input
                aria-invalid={Boolean(errors.slippage)}
                aria-describedby={errors.slippage ? "broker-slippage-error" : undefined}
                type="number"
                name="slippage"
                min="0"
                step="any"
                inputMode="decimal"
                defaultValue={initial?.slippage ?? 0}
              />
              <ErrorText name="slippage" errors={errors} />
            </label>
            <label className={styles.note}>
              Journal note
              <textarea
                name="note"
                maxLength={500}
                defaultValue={initial?.note}
                placeholder="Your thesis, invalidation and what you want to review later"
              />
            </label>
          </div>

          {issue && <p className={styles.issue} role="alert">{issue}</p>}

          <div className={styles.actions}>
            <button type="submit">Calculate paper risk</button>
            <button className={styles.secondaryButton} type="submit" value="save">Save manual broker draft</button>
            <Link href={brokerWorkflowHref("/paper-trades", instrument)}>Open Paper Trades</Link>
          </div>
        </form>
      ) : null}

      {result ? (
        <div className={styles.result} aria-live="polite">
          <div className={styles.metrics}>
            <div><span>Hypothetical notional</span><strong>{money.format(result.notional)}</strong></div>
            <div><span>Estimated costs</span><strong>{money.format(result.costs)}</strong></div>
            <div><span>Planned risk</span><strong>{money.format(result.risk)}</strong></div>
            <div><span>Target reward</span><strong>{result.reward === null ? "No target" : money.format(result.reward)}</strong></div>
            <div><span>Reward to risk</span><strong>{result.reward === null ? "No target" : (result.reward / result.risk).toFixed(2) + " : 1"}</strong></div>
          </div>
          <div className={styles.scenarios} role="region" aria-label="Broker-linked hypothetical outcomes" tabIndex={0}>
            <table>
              <caption>Hypothetical cash-share exit outcomes after entered costs</caption>
              <thead><tr><th scope="col">Exit scenario</th><th scope="col">Estimated result</th></tr></thead>
              <tbody>
                <tr><th scope="row">Stop loss</th><td>{money.format(-result.risk)}</td></tr>
                <tr><th scope="row">Exit at entry</th><td>{money.format(-result.costs || 0)}</td></tr>
                <tr><th scope="row">Target</th><td>{result.reward === null ? "No target" : money.format(result.reward)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className={styles.breakEven}>
            Break-even exit per share {result.breakEven <= 0 ? "Unavailable at a positive price" : money.format(result.breakEven)}.
          </p>
        </div>
      ) : null}
    </section>
  );
}
