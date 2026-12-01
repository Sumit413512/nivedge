"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  brokerWorkflowHref,
  readBrokerWorkflowInstrument
} from "@/modules/brokers/workflow-context";
import {
  brokerDerivativeContractExpired,
  brokerDerivativeDraftChangedEventName,
  brokerDerivativeDraftKey,
  brokerDerivativePriceAligned,
  estimateBrokerDerivativeDraft,
  readBrokerDerivativeDrafts,
  saveBrokerDerivativeDraft,
  type BrokerDerivativeContract,
  type BrokerDerivativeDraft
} from "@/modules/paper-trading/broker-derivative-paper-drafts";
import type { OptionPaperPlanReference } from "@/modules/options/option-paper-plan-reference";
import styles from "./manual-paper-plan.module.css";

type FieldName = "lots" | "entry" | "stop" | "target" | "fees" | "slippage";
type FieldErrors = Partial<Record<FieldName, string>>;
type Estimate = ReturnType<typeof estimateBrokerDerivativeDraft>;

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2
});

function numberValue(values: FormData, name: FieldName): number {
  return Number(values.get(name));
}

function tickMessage(tickSize: number) {
  return "Use a price aligned to the verified Kite tick size of " + tickSize.toLocaleString("en-IN", { maximumFractionDigits: 8 }) + ".";
}

function validate(
  values: FormData,
  direction: BrokerDerivativeDraft["direction"],
  contract: BrokerDerivativeContract
): FieldErrors {
  const lots = numberValue(values, "lots");
  const entry = numberValue(values, "entry");
  const stop = numberValue(values, "stop");
  const targetRaw = values.get("target");
  const target = targetRaw === "" ? null : numberValue(values, "target");
  const fees = numberValue(values, "fees");
  const slippage = numberValue(values, "slippage");
  const errors: FieldErrors = {};

  if (!Number.isSafeInteger(lots) || lots < 1 || lots > 100000) {
    errors.lots = "Enter a whole-number lot count between 1 and 100,000.";
  }
  if (!brokerDerivativePriceAligned(entry, contract.tickSize)) {
    errors.entry = tickMessage(contract.tickSize);
  }
  if (!brokerDerivativePriceAligned(stop, contract.tickSize)) {
    errors.stop = tickMessage(contract.tickSize);
  }
  if (target !== null && !brokerDerivativePriceAligned(target, contract.tickSize)) {
    errors.target = tickMessage(contract.tickSize);
  }
  if (!Number.isFinite(fees) || fees < 0) errors.fees = "Fees cannot be negative.";
  if (!Number.isFinite(slippage) || slippage < 0) errors.slippage = "Slippage cannot be negative.";

  if (!errors.entry && !errors.stop) {
    if (direction === "long" && stop >= entry) {
      errors.stop = "For a long derivative paper plan, stop loss must be below entry.";
    }
    if (direction === "short" && stop <= entry) {
      errors.stop = "For a short derivative paper plan, stop loss must be above entry.";
    }
  }
  if (!errors.entry && !errors.target && target !== null) {
    if (direction === "long" && target <= entry) {
      errors.target = "For a long derivative paper plan, target must be above entry.";
    }
    if (direction === "short" && target >= entry) {
      errors.target = "For a short derivative paper plan, target must be below entry.";
    }
  }
  return errors;
}

function ErrorText({ name, errors }: { name: FieldName; errors: FieldErrors }) {
  return errors[name]
    ? <span id={"broker-derivative-" + name + "-error"} className={styles.fieldError}>{errors[name]}</span>
    : null;
}

export function BrokerDerivativePaperPlan({
  contract,
  metadataRetrievedAt,
  referencePrice,
  reference
}: {
  readonly contract: BrokerDerivativeContract;
  readonly metadataRetrievedAt: string;
  readonly referencePrice: number;
  readonly reference?: OptionPaperPlanReference;
}) {
  const instrument = useMemo(
    () => readBrokerWorkflowInstrument(contract.instrument),
    [contract.instrument]
  );
  const key = brokerDerivativeDraftKey(contract);
  const [initial, setInitial] = useState<BrokerDerivativeDraft | null>(null);
  const [ready, setReady] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [issue, setIssue] = useState("");
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<Estimate | null>(null);
  const expired = brokerDerivativeContractExpired(contract.expiry);
  const referenceAligned = brokerDerivativePriceAligned(referencePrice, contract.tickSize);
  const referenceMatches =
    reference !== undefined &&
    reference.price === referencePrice &&
    reference.expiry === contract.expiry &&
    reference.strike === contract.strike &&
    reference.optionSide === (contract.instrumentType === "CE" ? "call" : contract.instrumentType === "PE" ? "put" : undefined);
  const priceValueLabel = contract.instrumentType === "FUT"
    ? "Gross price-value reference"
    : "Gross premium reference";

  useEffect(() => {
    setReady(false);
    setErrors({});
    setIssue("");
    setNotice("");
    setResult(null);
    try {
      setInitial(
        readBrokerDerivativeDrafts().find(draft => brokerDerivativeDraftKey(draft) === key) ?? null
      );
    } catch {
      setNotice("Derivative paper-draft storage is unavailable in this browser tab.");
    }
    setReady(true);
  }, [key]);

  if (!instrument) return null;

  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const direction = values.get("direction") === "short" ? "short" : "long";
    const nextErrors = validate(values, direction, contract);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setResult(null);
      setIssue("Review the highlighted contract-price inputs before calculating this paper risk.");
      return;
    }

    try {
      const draft: BrokerDerivativeDraft = {
        ...contract,
        metadataRetrievedAt,
        direction,
        lots: numberValue(values, "lots"),
        entry: numberValue(values, "entry"),
        stop: numberValue(values, "stop"),
        target: values.get("target") === "" ? null : numberValue(values, "target"),
        fees: numberValue(values, "fees"),
        slippagePerUnit: numberValue(values, "slippage"),
        note: String(values.get("note") ?? "").trim()
      };
      const estimate = estimateBrokerDerivativeDraft(draft);
      setResult(estimate);
      setErrors({});
      setIssue("");

      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      if (submitter?.getAttribute("value") === "save") {
        const drafts = saveBrokerDerivativeDraft(draft);
        setInitial(drafts.find(item => brokerDerivativeDraftKey(item) === key) ?? draft);
        window.dispatchEvent(new CustomEvent(brokerDerivativeDraftChangedEventName, {
          detail: { draftKey: key }
        }));
        setNotice(
          "Derivative paper draft saved in this browser tab. No Zerodha order, fill, margin reservation or account position was created."
        );
      }
    } catch (cause) {
      setResult(null);
      setIssue(
        cause instanceof Error && cause.message
          ? cause.message
          : "This derivative paper estimate could not be calculated."
      );
    }
  }

  return (
    <section className={styles.panel} aria-label={contract.instrument + " verified derivative paper risk planner"}>
      <div className={styles.headingRow}>
        <div>
          <p className={styles.eyebrow}>Verified broker-linked derivative planner</p>
          <h3>Plan by actual Kite lot size and tick size.</h3>
          <p className={styles.contract}>
            {contract.instrument} · {contract.instrumentType} · expiry {contract.expiry}
          </p>
        </div>
        <span className={styles.paperBadge}>PAPER ONLY</span>
      </div>

      <div className={styles.workflow} aria-label="Verified derivative paper workflow">
        <span><strong>Contract</strong> Kite instrument master</span>
        <span><strong>Risk</strong> lot × unit price movement</span>
        <span><strong>Draft</strong> session-only storage</span>
      </div>

      <p className={styles.disclosure}>
        Verified contract metadata: {contract.lotSize.toLocaleString("en-IN")} units per lot,
        tick size {contract.tickSize.toLocaleString("en-IN", { maximumFractionDigits: 8 })}
        {contract.strike === null ? "" : ", strike " + contract.strike.toLocaleString("en-IN")}.
        The current Zerodha last price is only a reference starting input. It is not a fill.
        NIVEDGE does not calculate or claim broker margin, span exposure, option maximum loss,
        delta exposure or executable buying power here.
      </p>

      {referenceMatches ? (
        <aside className={styles.reference} aria-label="Broker price reference">
          <div>
            <span>Editable Zerodha starting reference</span>
            <strong>{money.format(reference.price)}</strong>
          </div>
          <p>
            {reference.sourceLabel} · observed{" "}
            {new Intl.DateTimeFormat("en-IN", {
              timeZone: "Asia/Kolkata",
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hour12: true
            }).format(new Date(reference.observedAt))}
            {" "}· snapshot age when loaded {(reference.ageMs / 1000).toFixed(1)}s.
            The value is editable and is not a fill, executable quote, broker
            order or verified execution record.
          </p>
        </aside>
      ) : null}

      {expired ? (
        <p className={styles.issue} role="alert">
          This contract expired on {contract.expiry}. It can be reviewed, but a new derivative paper draft cannot be saved.
        </p>
      ) : null}
      {notice ? <p className={styles.notice} role="status">{notice}</p> : null}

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
              Lots
              <input
                aria-invalid={Boolean(errors.lots)}
                aria-describedby={errors.lots ? "broker-derivative-lots-error" : undefined}
                type="number"
                name="lots"
                defaultValue={initial?.lots ?? 1}
                min="1"
                step="1"
                inputMode="numeric"
              />
              <ErrorText name="lots" errors={errors} />
            </label>

            <label>
              Entry price (₹)
              <input
                aria-invalid={Boolean(errors.entry)}
                aria-describedby={errors.entry ? "broker-derivative-entry-error" : undefined}
                type="number"
                name="entry"
                defaultValue={initial?.entry ?? (referenceAligned ? referencePrice : "")}
                min={contract.tickSize}
                step={contract.tickSize}
                inputMode="decimal"
              />
              <ErrorText name="entry" errors={errors} />
            </label>

            <label>
              Stop loss (₹)
              <input
                aria-invalid={Boolean(errors.stop)}
                aria-describedby={errors.stop ? "broker-derivative-stop-error" : undefined}
                type="number"
                name="stop"
                defaultValue={initial?.stop ?? ""}
                min={contract.tickSize}
                step={contract.tickSize}
                inputMode="decimal"
              />
              <ErrorText name="stop" errors={errors} />
            </label>

            <label>
              Target (₹)
              <input
                aria-invalid={Boolean(errors.target)}
                aria-describedby={errors.target ? "broker-derivative-target-error" : undefined}
                type="number"
                name="target"
                defaultValue={initial?.target ?? ""}
                min={contract.tickSize}
                step={contract.tickSize}
                inputMode="decimal"
              />
              <ErrorText name="target" errors={errors} />
            </label>

            <label>
              Total estimated fees (₹)
              <input
                aria-invalid={Boolean(errors.fees)}
                aria-describedby={errors.fees ? "broker-derivative-fees-error" : undefined}
                type="number"
                name="fees"
                defaultValue={initial?.fees ?? 0}
                min="0"
                step="any"
                inputMode="decimal"
              />
              <ErrorText name="fees" errors={errors} />
            </label>

            <label>
              Slippage per unit (₹)
              <input
                aria-invalid={Boolean(errors.slippage)}
                aria-describedby={errors.slippage ? "broker-derivative-slippage-error" : undefined}
                type="number"
                name="slippage"
                defaultValue={initial?.slippagePerUnit ?? 0}
                min="0"
                step="any"
                inputMode="decimal"
              />
              <ErrorText name="slippage" errors={errors} />
            </label>

            <label className={styles.note}>
              Journal note
              <textarea
                name="note"
                maxLength={500}
                defaultValue={initial?.note}
                placeholder="Your derivative thesis, invalidation, event risk and what you want to review later"
              />
            </label>
          </div>

          {issue ? <p className={styles.issue} role="alert">{issue}</p> : null}

          <div className={styles.actions}>
            <button type="submit">Calculate lot-based risk</button>
            <button className={styles.secondaryButton} type="submit" value="save" disabled={expired}>
              Save derivative draft
            </button>
            <Link href={brokerWorkflowHref("/paper-trades", instrument)}>Open Paper Trades</Link>
          </div>
        </form>
      ) : null}

      {result ? (
        <div className={styles.result} aria-live="polite">
          <div className={styles.metrics}>
            <div><span>Total contract units</span><strong>{result.totalUnits.toLocaleString("en-IN")}</strong></div>
            <div><span>{priceValueLabel}</span><strong>{money.format(result.grossPriceValueReference)}</strong></div>
            <div><span>Estimated costs</span><strong>{money.format(result.costs)}</strong></div>
            <div><span>Planned stop risk</span><strong>{money.format(result.risk)}</strong></div>
            <div><span>Target reward</span><strong>{result.reward === null ? "No target" : money.format(result.reward)}</strong></div>
          </div>

          <div className={styles.scenarios} role="region" aria-label="Derivative paper outcome scenarios" tabIndex={0}>
            <table>
              <caption>Hypothetical derivative outcomes using verified lot size and your entered prices/costs</caption>
              <thead><tr><th scope="col">Scenario</th><th scope="col">Estimated result</th></tr></thead>
              <tbody>
                <tr><th scope="row">Stop loss</th><td>{money.format(-result.risk)}</td></tr>
                <tr><th scope="row">Exit at entry</th><td>{money.format(-result.costs || 0)}</td></tr>
                <tr><th scope="row">Target</th><td>{result.reward === null ? "No target" : money.format(result.reward)}</td></tr>
              </tbody>
            </table>
          </div>

          <p className={styles.breakEven}>
            Cost-adjusted break-even exit price {result.breakEven <= 0 ? "unavailable" : money.format(result.breakEven)}
            {result.riskReward === null ? "." : " · target reward:risk " + result.riskReward.toFixed(2) + " : 1."}
            {" "}This is paper arithmetic, not broker margin or an executable quote.
          </p>
        </div>
      ) : null}
    </section>
  );
}
