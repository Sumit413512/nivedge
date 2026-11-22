import { AccountEntry } from "../account-entry";

export const metadata = { title: "Register" };

export default function RegisterPage() {
  return <AccountEntry intent="register" />;
}
