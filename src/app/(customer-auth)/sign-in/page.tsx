import { AccountEntry } from "../account-entry";

export const metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  return <AccountEntry intent="sign-in" returnTo={params.next} />;
}
