/** Hypothetical equity scenario analysis. No provider, storage or order side effects. */
export const stressMethodology = "equity-what-if-v1";
export type StressDirection = "long" | "short";
export interface StressInputs {
  entry: string; exit: string; quantity: string; costs: string; adverseBps: string;
}
export interface StressRow {
  id: string; scenario: string; assumption: string; basePaise: number; stressedPaise: number;
}

function amount(value: string, min: number): number | null {
  if (typeof value !== "string" || !/^\d{1,7}(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return paise >= min && paise <= 100_000_000 ? paise : null;
}
function integer(value: string, min: number, max: number): number | null {
  if (typeof value !== "string" || !/^\d{1,7}$/.test(value)) return null;
  const n = Number(value);
  return n >= min && n <= max ? n : null;
}

export function calculateEquityStress(direction: StressDirection, inputs: StressInputs):
  { status: "invalid" } | { status: "ok"; rows: readonly StressRow[] } {
  if (direction !== "long" && direction !== "short") return {status:"invalid"};
  const entry = amount(inputs.entry, 1), exit = amount(inputs.exit, 1);
  const quantity = integer(inputs.quantity, 1, 1_000_000);
  const costs = amount(inputs.costs, 0), bps = integer(inputs.adverseBps, 1, 5000);
  if (entry === null || exit === null || quantity === null || costs === null || bps === null) return {status:"invalid"};
  const sign = direction === "long" ? 1 : -1;
  const net = (e: number, x: number, q: number, c: number) => sign * (x-e) * q - c;
  // Rounded to the nearest paise, with an explicit floor of one paise.
  const move = (price: number, side: number) => Math.max(1, price + side * Math.round(price*bps/10000));
  const worseEntry = move(entry, sign), worseExit = move(exit, -sign);
  const basePaise = net(entry,exit,quantity,costs);
  const pct = (bps/100).toFixed(2) + "%";
  const row = (id: string, scenario: string, assumption: string, stressedPaise: number): StressRow =>
    ({id, scenario, assumption, basePaise, stressedPaise});
  return {status:"ok",rows:[
    row("entry","Adverse entry",pct+" worse entry; other inputs unchanged",net(worseEntry,exit,quantity,costs)),
    row("exit","Adverse exit / gap",pct+" worse exit; other inputs unchanged",net(entry,worseExit,quantity,costs)),
    row("combined","Both price shocks","Both price shocks at "+pct+" plus double assumed costs",net(worseEntry,worseExit,quantity,costs*2)),
    row("costs","Higher costs","Double assumed total costs",net(entry,exit,quantity,costs*2)),
    row("size","Smaller position","Half quantity (rounded down, minimum 1); same total costs",net(entry,exit,Math.max(1,Math.floor(quantity/2)),costs))
  ]};
}
