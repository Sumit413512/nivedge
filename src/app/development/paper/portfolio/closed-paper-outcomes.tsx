import type { projectClosedPaperOutcomes } from "@/modules/paper-trading/closed-paper-outcomes";
import styles from "../paper.module.css";
import chart from "./outcomes.module.css";

const currency = new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2,maximumFractionDigits:2});
export function ClosedPaperOutcomes({data}:{data:ReturnType<typeof projectClosedPaperOutcomes>}) {
  return <section className={styles.detail} aria-labelledby="paper-outcomes-title">
    <h2 id="paper-outcomes-title">Closed paper outcomes</h2>
    <p>Private simulated trades only, grouped by closing date in IST. These figures are not investment returns, broker results or a probability of future profit.</p>
    {data.recordCount===0 ? <p>No closed simulated positions yet. There is no outcome history to analyze.</p> : <>
      <dl className={chart.metrics}>
        <div><dt>Positive net outcomes</dt><dd>{data.positive}</dd></div>
        <div><dt>Negative net outcomes</dt><dd>{data.negative}</dd></div>
        <div><dt>Zero at displayed precision</dt><dd>{data.flat}</dd></div>
        <div><dt>Average net per closed position</dt><dd>{currency.format(data.averageNet!)}</dd></div>
        <div><dt>Largest decline in cumulative daily net</dt><dd>{currency.format(data.largestDailyDecline!)}</dd></div>
      </dl>
      <p>The decline is measured from a running high of closed daily simulated results, starting at zero. It excludes open positions and intraday changes; it is not account drawdown.</p>
      <div className={chart.scroll} tabIndex={0} role="region" aria-label="Scrollable daily paper results">
        <table className={chart.table}><caption>Daily results from {data.recordCount} closed simulated positions; methodology {data.methodologyVersion}.</caption>
          <thead><tr><th scope="col">Date (IST)</th><th scope="col">Closed</th><th scope="col">Gross</th><th scope="col">Charges</th><th scope="col">Net</th><th scope="col">Cumulative net</th></tr></thead>
          <tbody>{data.daily.map(row=><tr key={row.date}><th scope="row">{row.date}</th><td>{row.count}</td><td>{currency.format(row.gross)}</td><td>{currency.format(row.charges)}</td><td>{currency.format(row.net)}</td><td>{currency.format(row.cumulativeNet)}</td></tr>)}</tbody>
        </table>
      </div>
    </>}
  </section>;
}
