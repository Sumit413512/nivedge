"use client";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="shell" id="main-content">
      <section className="hero" aria-labelledby="error-title">
        <p className="eyebrow">Something went wrong</p>
        <h1 id="error-title">This page could not load.</h1>
        <p className="lede">No trade or account data was changed. Try again.</p>
        <button className="action-button" type="button" onClick={reset}>Try again</button>
      </section>
    </main>
  );
}
