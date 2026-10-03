"use client";

import "./globals.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="shell" id="main-content">
          <section className="hero" role="alert" aria-labelledby="global-error-title">
            <p className="eyebrow">Something went wrong</p>
            <h1 id="global-error-title">NIVEDGE could not load.</h1>
            <p className="lede">No order was placed. Try again once.</p>
            <button className="action-button" type="button" onClick={reset}>Try again</button>
          </section>
        </main>
      </body>
    </html>
  );
}
