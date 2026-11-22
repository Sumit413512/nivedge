import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLearningMetadata } from "@/lib/config/publisher";
import { guides } from "../guides";
import styles from "../learn.module.css";

type GuidePageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = guides.find((item) => item.slug === slug);
  if (!guide) notFound();

  return {
    title: guide.title,
    description: guide.summary,
    ...await getLearningMetadata(`/learn/${guide.slug}`),
  };
}

export default async function GuidePage({ params }: GuidePageProps) {
  const { slug } = await params;
  const guide = guides.find((item) => item.slug === slug);
  if (!guide) notFound();

  return (
    <main id="main-content" className="page-frame content-page">
      <header className="content-hero">
        <Link href="/learn">All trading guides</Link>
        <h1>{guide.title}</h1>
        <p>{guide.summary}</p>
      </header>
      <article className={styles.article}>
        {guide.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            <p>{section.text}</p>
          </section>
        ))}
        <p className={styles.note}>Example prices, fees, and outcomes are hypothetical.</p>
      </article>
    </main>
  );
}
