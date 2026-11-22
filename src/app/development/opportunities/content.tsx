export type OpportunityContent = {
  title: string;
  symbol: string;
  thesis: string;
  risks: string;
  paper_market: string | null;
  paper_direction: string | null;
};

export function OpportunityFields({ content }: { content?: OpportunityContent }) {
  return (
    <>
      <p><label>Title <input name="title" defaultValue={content?.title} minLength={5} maxLength={120} required /></label></p>
      <p><label>Symbol <input name="symbol" defaultValue={content?.symbol} maxLength={24} required /></label></p>
      <p><label>Thesis <textarea name="thesis" defaultValue={content?.thesis} rows={4} minLength={15} maxLength={3000} required /></label></p>
      <p><label>Risks <textarea name="risks" defaultValue={content?.risks} rows={4} minLength={15} maxLength={2000} required /></label></p>
      <fieldset>
        <legend>Paper trading setup (optional)</legend>
        <p>Choose both fields to let readers save a simulated plan.</p>
        <p><label>Market <select name="paperMarket" defaultValue={content?.paper_market ?? ""}>
          <option value="">No market selected</option><option value="NSE">NSE</option><option value="BSE">BSE</option>
        </select></label></p>
        <p><label>Direction <select name="paperDirection" defaultValue={content?.paper_direction ?? ""}>
          <option value="">No direction selected</option><option value="long">Long</option><option value="short">Short</option>
        </select></label></p>
      </fieldset>
    </>
  );
}

export function OpportunityBody({ content }: { content: OpportunityContent }) {
  return (
    <>
      <p>Symbol: {content.symbol}{content.paper_market && content.paper_direction ? ` · ${content.paper_market} · ${content.paper_direction === "long" ? "Long" : "Short"} (paper)` : ""}</p>
      <h3>Thesis</h3>
      <p>{content.thesis}</p>
      <h3>Risks</h3>
      <p>{content.risks}</p>
    </>
  );
}

export function OpportunityStatus({ message }: { message?: string }) {
  if (message === "saved") return <p role="status">Changes saved.</p>;
  if (message === "invalid") return <p role="alert">Check the required fields and try again.</p>;
  if (message === "conflict" || message === "unavailable") {
    return <p role="alert">The change could not be saved. Reload to see the current record before retrying.</p>;
  }
  return null;
}
