import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";
import { DevelopmentPortfolio } from "./portfolio";
import styles from "../paper.module.css";

export const dynamic = "force-dynamic";
export const metadata = {title: "Paper portfolio", robots: {index: false, follow: false}};
export default async function DevelopmentPortfolioPage() {
  if (!isDevelopmentAuthEnabled()) notFound();
  const client = await createSupabaseServerClient();
  const {data} = await client.auth.getUser();
  if (!data.user || !isApprovedDevelopmentUser(data.user)) redirect("/development");
  return <main id="main-content" className={styles.page}>
    <Link href="/development/paper">← Saved paper plans</Link>
    <p className={styles.eyebrow}>Paper portfolio · Development</p>
    <p>Current prices require an approved fresh feed. Closed results include recorded simulated charges; this is not a cash balance.</p>
    <DevelopmentPortfolio key={data.user.id} userId={data.user.id} />
  </main>;
}
