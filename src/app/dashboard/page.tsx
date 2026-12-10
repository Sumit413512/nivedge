import { redirect } from "next/navigation";
import AccountPage, { metadata } from "../(customer-auth)/account/page";
import { getCustomerAuthConfig } from "@/modules/identity/customer-auth-server";

export { metadata };

export default async function DashboardPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ error?: string }>;
}) {
  const config = await getCustomerAuthConfig();
  if (!config) {
    redirect("/sign-in");
  }

  return AccountPage({ searchParams });
}
