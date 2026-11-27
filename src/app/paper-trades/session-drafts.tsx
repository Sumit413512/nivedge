"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { instrumentHref, readUnderlying } from "@/modules/options/instrument-context";
import { draftKey, estimateManualDraft, readManualDrafts, removeManualDraft, type ManualDraft } from "@/modules/paper-trading/manual-drafts";

const money = new Intl.NumberFormat("en-IN", {style: "currency", currency: "INR"});

export function SessionDrafts() {
  const [drafts, setDrafts] = useState<ManualDraft[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    try { setDrafts(readManualDrafts()); } catch { setError(true); }
  }, []);

  return (
    <section className="terminal-panel" aria-labelledby="session-drafts-title">
      <h2 id="session-drafts-title">This tab’s paper drafts</h2>
      <p>Drafts and journal notes are stored in this browser tab. They contain hypothetical inputs and are separate from account trade history.</p>
      {error && <p role="status">Draft storage could not be accessed or updated.</p>}
      {drafts?.length === 0 && <p>No drafts in this tab.</p>}
      <ul className="terminal-instruments">
        {drafts?.map(draft => {
          const key = draftKey(draft);
          const symbol = readUnderlying(draft.symbol);
          if (!symbol) return null;
          return (
            <li key={key}>
              <Link href={instrumentHref("/trader", symbol, draft.expiry, "#paper-trade", draft.strike)}><strong>Reopen {symbol} draft</strong></Link>
              <p>{draft.expiry ?? "No expiry"}{draft.strike ? ` · Strike ${draft.strike}` : ""} · {draft.direction} · Planned risk {money.format(estimateManualDraft(draft).risk)}</p>
              {draft.note && <blockquote>{draft.note}</blockquote>}
              <button type="button" onClick={() => {
                try { setDrafts(removeManualDraft(key)); setError(false); } catch { setError(true); }
              }}>Remove {symbol} draft</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
