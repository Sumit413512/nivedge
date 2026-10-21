import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";
import { DevelopmentPaperWorkspace } from "./workspace";
import styles from "./paper.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Saved paper plans", robots: { index: false, follow: false } };
export default async function DevelopmentPaperPage({ searchParams }: { searchParams: Promise<{ requestId?: string | string[] }> }) {
  if (!isDevelopmentAuthEnabled()) notFound();
  const client = await createSupabaseServerClient();
  const { data } = await client.auth.getUser();
  if (!data.user || !isApprovedDevelopmentUser(data.user)) redirect("/development");
  const query = await searchParams;
  return <main id="main-content" className={styles.page}>
    <Link href="/development">← Development account</Link>
    <p className={styles.eyebrow}>Paper · Development environment</p>
    <h1>Saved paper plans</h1>
    <Link href="/development/paper/portfolio">View paper portfolio →</Link>
    <p>Review your plans, manage simulated positions and keep a journal. Approved fresh quotes evaluate stops and targets automatically. Paper fills never place broker orders.</p>
    <DevelopmentPaperWorkspace key={data.user.id} userId={data.user.id} requestId={typeof query.requestId === "string" ? query.requestId : undefined} />
  </main>;
}
