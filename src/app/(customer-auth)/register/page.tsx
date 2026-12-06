import { AccountEntry } from "../account-entry";

export const metadata = { title: "Register" };

export default async function RegisterPage({
  searchParams
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return <AccountEntry intent="register" returnTo={params.next} />;
}
