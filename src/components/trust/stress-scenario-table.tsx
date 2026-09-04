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
    <section className={styles.panel} aria-label="Stress scenarios">
      <div className={styles.head}>
        <div><p className={styles.eyebrow}>Stress lab</p><h3 className={styles.title}>Sensitivity, not predicted performance</h3></div>
        <span className={styles.status}>Simulation</span>
      </div>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <caption>Every row is a simulated scenario. Results are not broker executions or live performance.{methodologyVersion ? ` Calculation ${methodologyVersion}.` : ""}</caption>
          <thead><tr><th>Scenario</th><th>Assumption</th><th>Base</th><th>Stressed</th><th>Interpretation</th></tr></thead>
          <tbody>
            {rows.length ? rows.map((row) => (
              <tr key={row.id}>
                <td><strong>{row.scenario}</strong><span className={styles.scenarioBadge}>Simulated scenario</span></td>
                <td>{row.assumption}</td><td data-numeric="true">{row.baseResult}</td><td data-numeric="true">{row.stressedResult}</td><td>{row.interpretation ?? "No interpretation supplied"}</td>
              </tr>
            )) : <tr><td colSpan={5}>No stress scenarios are available for this evidence set.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
