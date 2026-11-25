import Link from "next/link";
import { getApprovedDevelopmentAccount } from "@/modules/identity/development-account-server";
import { publicationFields } from "@/modules/opportunities/development-opportunity";
import styles from "../development.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Development opportunities", robots: { index: false, follow: false } };

export default async function DevelopmentOpportunityPage({ searchParams }: { searchParams: Promise<{ offset?: string }> }) {
  const account = await getApprovedDevelopmentAccount();
  const { offset: raw } = await searchParams;
  const offset = typeof raw === "string" && /^\d{1,5}$/.test(raw) ? Number(raw) : 0;
  const { data, error } = await account.client.from("development_opportunity_publications")
    .select(publicationFields).order("published_at", { ascending: false }).order("id", { ascending: false }).range(offset, offset + 20);
  return (
    <main id="main-content" className={styles.page}>
      <Link href="/development">Back to development account</Link>
      <h1>Published opportunities</h1>
      <p>Development publications for approved test accounts.</p>
      <p><Link href="/development/experts">Discover and compare publication authors</Link></p>
      <p><Link href="/development/opportunities/manage">Manage your drafts</Link></p>
      {account.user.app_metadata.nivedge_expert_reviewer === true &&
       <p><Link href="/development/opportunities/review">Review opportunities</Link></p>}
      {error && <p role="alert">Published opportunities are temporarily unavailable.</p>}
      {data?.length === 0 && <p>No published opportunities on this page.</p>}
      {!error && (data?.length ?? 0) > 0 && (
        <form action="/development/opportunities/compare" method="get">
          <fieldset>
            <legend>Select two or three opportunities to compare</legend>
            <ul>{data?.slice(0,20).map((row) => (
              <li key={row.id}>
                <label><input type="checkbox" name="id" value={row.id} />Compare {row.title}</label>
                {" · "}<Link href={"/development/opportunities/" + row.id}>View details</Link> · {row.symbol} · {row.author_name}
              </li>
            ))}</ul>
          </fieldset>
          <button type="submit">Compare selected opportunities</button>
        </form>
      )}
      {(offset > 0 || (data?.length ?? 0) > 20) && (
        <nav aria-label="Published opportunity pages">
          {offset > 0 && <Link href={`?offset=${Math.max(0,offset - 20)}`}>Previous</Link>}{" "}
          {(data?.length ?? 0) > 20 && <Link href={`?offset=${offset + 20}`}>Next</Link>}
        </nav>
      )}
    </main>
  );
}
