const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ComparisonPublication {
  id: string;
  title: string;
  symbol: string;
  author_name: string;
  published_at: string;
  thesis: string;
  risks: string;
  paper_market: string | null;
  paper_direction: string | null;
}

/** Bound user selection before querying; order is user-selected, never a ranking. */
export function parseComparisonIds(value: unknown): readonly string[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > 3) return null;
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== "string" || !uuid.test(id)) return null;
    const canonical = id.toLowerCase();
    if (ids.includes(canonical)) return null;
    ids.push(canonical);
  }
  return ids;
}

/** No partial comparisons when a selection is withdrawn, suspended or otherwise unavailable. */
export function bindComparisonPublications<T extends ComparisonPublication>(ids: readonly string[], rows: readonly T[]): readonly T[] | null {
  const requested = parseComparisonIds(ids);
  if (!requested || rows.length !== requested.length) return null;
  const byId = new Map<string,T>();
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || !uuid.test(row.id)) return null;
    const id = row.id.toLowerCase();
    if (!requested.includes(id) || byId.has(id)) return null;
    if (![row.title,row.symbol,row.author_name,row.thesis,row.risks,row.published_at].every(v=>typeof v==="string"&&v.trim().length>0)) return null;
    if (!Number.isFinite(Date.parse(row.published_at))) return null;
    if (!(row.paper_market===null&&row.paper_direction===null) &&
      !((row.paper_market==="NSE"||row.paper_market==="BSE")&&(row.paper_direction==="long"||row.paper_direction==="short"))) return null;
    byId.set(id,row);
  }
  return requested.map(id=>byId.get(id)!);
}
