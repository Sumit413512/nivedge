"use client";

import { useEffect, useState, type FormEvent } from "react";

export function DevelopmentProfile() {
  const [name, setName] = useState("");
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/development/profile", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error("profile unavailable");
        const data = await response.json();
        if (!controller.signal.aborted) { setName(data.profile?.display_name ?? ""); setReady(true); }
      } catch {
        if (!controller.signal.aborted) setMessage("Unable to load your profile. Reload to try again.");
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/development/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ display_name: name.trim() || null }) });
      setMessage(response.ok ? "Profile saved." : "Unable to save your profile. Please try again.");
    } catch {
      setMessage("Unable to save your profile. Please try again.");
    } finally { setSaving(false); }
  }
  return (
    <section id="development-profile" aria-label="Your development profile">
      <h2>Your profile</h2>
      <form onSubmit={save}>
        <label htmlFor="development-name">Display name</label><br />
        <input id="development-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} disabled={!ready || saving} />
        <button type="submit" disabled={!ready || saving}>{saving ? "Saving…" : "Save profile"}</button>
      </form>
      <p role="status" aria-live="polite">{message}</p>
    </section>
  );
}
