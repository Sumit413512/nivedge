export default function HomePage() {
  return (
    <main className="shell" id="main-content">
      <header className="masthead" aria-label="Nivedge project shell">
        <span className="wordmark">Nivedge</span>
        <span className="status">Pre-product foundation · v0.5</span>
      </header>
      <section className="hero" aria-labelledby="page-title">
        <p className="eyebrow">Controlled build state</p>
        <h1 id="page-title">The engineering foundation is ready for the product definition.</h1>
        <p className="lede">This shell intentionally contains no invented product claims, features, testimonials, metrics, or final branding. Product-specific implementation begins only after Nivedge&apos;s purpose and primary user are defined.</p>
      </section>
      <section className="grid" aria-label="Foundation status">
        <article><h2>Architecture</h2><p>Next.js App Router baseline with strict TypeScript, server-first boundaries, security headers, and environment contracts.</p></article>
        <article><h2>Data</h2><p>Supabase integration boundary prepared without mutating the existing unassigned project or exposing privileged keys.</p></article>
        <article><h2>Delivery</h2><p>GitHub remote is established. CI and Vercel deployment controls are prepared while Vercel workspace access remains pending.</p></article>
      </section>
      <footer><p>Official logo not supplied. Temporary wordmark only.</p></footer>
    </main>
  );
}
