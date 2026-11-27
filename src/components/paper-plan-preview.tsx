"use client";

import { useState } from "react";
import Link from "next/link";
import styles from "../app/home.module.css";

const scenarios = {
  Buy: { entry: 150, stop: 120, target: 210 },
  Sell: { entry: 150, stop: 195, target: 120 }
} as const;

type Side = keyof typeof scenarios;

export function PaperPlanPreview() {
  const [side, setSide] = useState<Side>("Buy");
  const { entry, stop, target } = scenarios[side];
  const risk = Math.abs(entry - stop);
  const reward = Math.abs(target - entry);
  const fraction = risk / (risk + reward);

  return (
    <section className={styles.preview} aria-labelledby="paper-example-title">
      <div className={styles.previewHeader}>
        <div>
          <p className={styles.previewLabel}>Paper / Simulated</p>
          <h2 id="paper-example-title">Plan risk preview</h2>
        </div>
        <div className={styles.sidePicker} role="group" aria-label="Example direction">
          {(["Buy", "Sell"] as const).map((direction) => (
            <button type="button" key={direction} aria-pressed={side === direction} onClick={() => setSide(direction)}>
              {direction}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.previewBody} aria-live="polite" aria-atomic="true">
        <dl className={styles.prices}>
          <div><dt>Entry</dt><dd>₹{entry}</dd></div>
          <div><dt>Stop Loss</dt><dd>₹{stop}</dd></div>
          <div><dt>Target</dt><dd>₹{target}</dd></div>
        </dl>
        <div className={styles.riskChart} aria-hidden="true">
          <div className={styles.riskBar} style={{ gridTemplateColumns: `${fraction}fr ${1 - fraction}fr` }}>
            <span>−₹{risk}</span><span>+₹{reward}</span>
          </div>
          <div className={styles.riskKey}><span>Planned risk</span><span>Target reward</span></div>
        </div>
        <p className={styles.srOnly}>Planned risk ₹{risk}. Target reward ₹{reward} per unit.</p>
        <p className={styles.exampleNote}>Hypothetical prices · per unit, before fees and slippage</p>
      </div>
      <Link href="/trader" className={styles.previewLink}>Build your own plan <span aria-hidden="true">↗</span></Link>
    </section>
  );
}
