"use client";

import "./globals.css";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="shell" id="main-content">
          <section className="hero" role="alert" aria-labelledby="global-error-title">
            <p className="eyebrow">Application error</p>
            <h1 id="global-error-title">Nivedge could not load correctly.</h1>
            <p className="lede">Retry once. If the problem remains, inspect deployment and runtime logs before changing production configuration.</p>
            <button className="action-button" type="button" onClick={reset}>Try again</button>
          </section>
        </main>
      </body>
    </html>
  );
}
