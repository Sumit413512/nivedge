import styles from "./trust-primitives.module.css";

export interface StressScenarioRow {
  id: string;
  scenario: string;
  assumption: string;
  baseResult: string;
  stressedResult: string;
  interpretation?: string;
}

export interface StressScenarioTableProps {
  rows: readonly StressScenarioRow[];
  methodologyVersion?: string;
}

export function StressScenarioTable({ rows, methodologyVersion }: StressScenarioTableProps) {
  return (
    <section className={styles.panel} aria-label="What-if tests">
      <div className={styles.head}>
        <div><p className={styles.eyebrow}>What-if Test</p><h3 className={styles.title}>See how the result changes when conditions change</h3></div>
        <span className={styles.status}>Paper only</span>
      </div>
      <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Scrollable what-if results">
        <table className={styles.table}>
          <caption>These are test results, not broker trades or live P&amp;L.{methodologyVersion ? ` Calculation ${methodologyVersion}.` : ""}</caption>
          <thead><tr><th>Test</th><th>Input</th><th>Base result</th><th>Changed result</th><th>What it means</th></tr></thead>
          <tbody>
            {rows.length ? rows.map((row) => (
              <tr key={row.id}>
                <td><strong>{row.scenario}</strong><span className={styles.scenarioBadge}>What-if test</span></td>
                <td>{row.assumption}</td><td data-numeric="true">{row.baseResult}</td><td data-numeric="true">{row.stressedResult}</td><td>{row.interpretation ?? "No note supplied"}</td>
              </tr>
            )) : <tr><td colSpan={5}>No what-if tests are available for this trade idea.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
