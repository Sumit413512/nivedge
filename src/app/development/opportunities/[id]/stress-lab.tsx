"use client";

import { useState, type FormEvent } from "react";
import { calculateEquityStress, stressMethodology, type StressDirection, type StressInputs, type StressRow } from "@/domain/equity-stress";
import { StressScenarioTable } from "@/components/trust";
import styles from "./stress.module.css";

const empty: StressInputs = {entry:"", exit:"", quantity:"", costs:"", adverseBps:""};
const format = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR", minimumFractionDigits:2, maximumFractionDigits:2});

export function DevelopmentStressLab({ symbol, direction }: {symbol:string;direction:StressDirection}) {
  const [inputs,setInputs] = useState<StressInputs>(empty);
  const [rows,setRows] = useState<readonly StressRow[]>([]);
  const [notice,setNotice] = useState("");
  function change(key:keyof StressInputs,value:string) {
    setInputs(previous=>({...previous,[key]:value}));
    setRows([]);
    setNotice("");
  }
  function calculate(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result=calculateEquityStress(direction,inputs);
    if(result.status==="invalid"){
      setRows([]);
      setNotice("Enter valid prices, quantity, total costs and an adverse change from 1 to 5,000 basis points.");
      return;
    }
    setRows(result.rows);
    setNotice("Five hypothetical scenarios calculated.");
  }
  return <section className={styles.lab} aria-labelledby="development-stress-title">
    <h2 id="development-stress-title">Stress Lab — what-if tests</h2>
    <p>{symbol} · {direction==="long"?"Long":"Short"} equity simulation. Enter your own assumptions. No live price, order or probability is provided.</p>
    <form onSubmit={calculate}>
      <div className={styles.fields}>
        <label>Assumed entry price (₹)<input type="number" min="0.01" max="1000000" step="0.01" required value={inputs.entry} onChange={e=>change("entry",e.target.value)}/></label>
        <label>Assumed exit price (₹)<input type="number" min="0.01" max="1000000" step="0.01" required value={inputs.exit} onChange={e=>change("exit",e.target.value)}/></label>
        <label>Quantity (whole shares)<input type="number" min="1" max="1000000" step="1" required value={inputs.quantity} onChange={e=>change("quantity",e.target.value)}/></label>
        <label>Assumed total costs (₹)<input type="number" min="0" max="1000000" step="0.01" required value={inputs.costs} onChange={e=>change("costs",e.target.value)}/></label>
        <label>Adverse price change (bps)<input type="number" min="1" max="5000" step="1" required value={inputs.adverseBps} onChange={e=>change("adverseBps",e.target.value)}/><small>100 basis points = 1%.</small></label>
      </div>
      <button type="submit">Calculate scenarios</button>
    </form>
    {notice && <p role={rows.length?"status":"alert"}>{notice}</p>}
    <StressScenarioTable methodologyVersion={stressMethodology} rows={rows.map(row=>({
      id:row.id,scenario:row.scenario,assumption:row.assumption,
      baseResult:format.format(row.basePaise/100),stressedResult:format.format(row.stressedPaise/100),
      interpretation:row.stressedPaise<row.basePaise?"Lower modeled net outcome":row.stressedPaise>row.basePaise?"Higher modeled net outcome":"No modeled difference"
    }))}/>
    <p>Net result = signed price difference × quantity − assumed costs. Shocks are rounded to the nearest paise (minimum price ₹0.01). Smaller-position costs are held constant. These are not actual fills, recommendations or forecasts. No data is saved. Sequence, correlation and actual delay analysis require evidence and remain unavailable.</p>
  </section>;
}
