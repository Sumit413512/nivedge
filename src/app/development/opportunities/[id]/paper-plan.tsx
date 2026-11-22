"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { DevelopmentPaperCommand } from "@/modules/paper-trading/development-api";

export function PublicationPaperPlan({ publicationId, side }: { publicationId: string; side: "buy" | "sell" }) {
  const router = useRouter();
  const pending = useRef<DevelopmentPaperCommand | null>(null);
  const inFlight = useRef(false);
  const [quantity, setQuantity] = useState("1");
  const [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const units = Number(quantity);
    if (!Number.isSafeInteger(units) || units < 1 || units > 1_000_000) {
      setNotice("Enter a whole quantity from 1 to 1,000,000.");
      return;
    }
    const retry = pending.current !== null;
    const command: DevelopmentPaperCommand = pending.current ?? {
      operation: "create",
      requestId: crypto.randomUUID(),
      mutationId: crypto.randomUUID(),
      expectedRevision: null,
      details: { sourceVersionId: publicationId, side, quantity: units, expiresAt: new Date(Date.now() + 3600_000).toISOString() },
    };
    pending.current = command;
    inFlight.current = true;
    setSaving(true);
    setLocked(true);
    setNotice("");
    try {
      const response = await fetch("/api/development/paper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json();
      if (response.ok && ["applied", "already_applied"].includes(result.status)) {
        router.replace("/development/paper?requestId=" + command.requestId);
        return;
      }
      if (response.status >= 500 || response.ok) throw new Error("Outcome unavailable");
      if (retry && (response.status === 401 || response.status === 403)) {
        setNotice("Restore your paper trading access, then retry to check the original save.");
        return;
      }
      pending.current = null;
      setLocked(false);
      setNotice(
        result.status === "source_unavailable" ? "This opportunity is no longer available for new paper plans." :
        response.status === 403 ? "Your account does not have active paper trading access." :
        response.status === 401 ? "Sign in again before saving a paper plan." :
        "The paper plan could not be saved.",
      );
    } catch {
      setNotice("The result is uncertain. Retry to check the same save without creating a duplicate.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="save-paper-plan">
      <h2 id="save-paper-plan">Save a paper plan</h2>
      <p>{side === "buy" ? "Buy" : "Sell"} simulation. The plan expires after one hour.</p>
      <form onSubmit={save}>
        <label>Quantity
          <input type="number" min={1} max={1000000} step={1} required value={quantity}
            disabled={locked} onChange={(event) => setQuantity(event.target.value)} />
        </label>
        <button type="submit" disabled={saving}>{saving ? "Saving…" : locked ? "Retry save" : "Save paper plan"}</button>
      </form>
      {notice && <p role="alert">{notice}</p>}
    </section>
  );
}
