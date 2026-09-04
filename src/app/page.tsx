export default function HomePage() {
  return (
    <main className="shell" id="main-content">
      <header className="masthead" aria-label="Nivedge project shell">
        <span className="wordmark">Nivedge</span>
        <span className="status">Controlled foundation · v0.6.2</span>
      </header>
      <section className="hero" aria-labelledby="page-title">
        <p className="eyebrow">Controlled build state</p>
        <h1 id="page-title">The engineering foundation is ready for the product definition.</h1>
        <p className="lede">This shell intentionally contains no invented product claims, features, testimonials, metrics, or final branding. Product-specific implementation begins only after Nivedge&apos;s purpose and primary user are defined.</p>
      </section>
      <section className="grid" aria-label="Foundation status">
        <article><h2>Architecture</h2><p>Next.js App Router with strict TypeScript, server-first boundaries, validated environment configuration, security headers, deterministic installs, and CI verification.</p></article>
        <article><h2>Data</h2><p>The designated Supabase project is healthy and intentionally has no product schema yet. Product tables, RLS policies, auth flows, and storage remain gated by the product definition.</p></article>
        <article><h2>Delivery</h2><p>GitHub CI and Vercel deployment are succeeding. Direct live inspection remains blocked because the connected Vercel integration is not authorized to the deployment&apos;s team scope.</p></article>
      </section>
      <footer><p>Official logo not supplied. Temporary wordmark only.</p></footer>
    </main>
  );
}
