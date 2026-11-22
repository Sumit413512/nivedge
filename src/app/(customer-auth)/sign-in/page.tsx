import { AccountEntry } from "../account-entry";

export const metadata = { title: "Sign in" };

export default function SignInPage() {
  return <AccountEntry intent="sign-in" />;
}
