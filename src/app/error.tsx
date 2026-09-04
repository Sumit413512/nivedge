"use client";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="shell" id="main-content">
      <section className="hero" aria-labelledby="error-title">
        <p className="eyebrow">Application error</p>
        <h1 id="error-title">This page could not be rendered.</h1>
        <p className="lede">No data was changed. Retry the request, or return later if the problem persists.</p>
        <button className="action-button" type="button" onClick={reset}>Try again</button>
      </section>
    </main>
  );
}
