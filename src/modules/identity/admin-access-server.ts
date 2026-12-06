import "server-only";

import { isNivedgeAdminEmail } from "./admin-access";

export function isConfiguredNivedgeAdminEmail(email: string | null | undefined): boolean {
  return isNivedgeAdminEmail(email, process.env.NIVEDGE_ADMIN_EMAILS);
}
