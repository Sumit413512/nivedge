import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell" id="main-content">
      <section className="hero">
        <p className="eyebrow">404</p>
        <h1>Page not found.</h1>
        <p className="lede">The page may have moved or the link may be incorrect.</p>
        <Link className="primary-link" href="/">Go to NIVEDGE home →</Link>
      </section>
    </main>
  );
}
