import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";
import { decodeDevelopmentPortfolioSnapshot } from "@/modules/paper-trading/development-portfolio";

export const dynamic = "force-dynamic";
const headers = {"Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff"};
const json = (body: unknown, status = 200) => NextResponse.json(body, {status, headers});
export async function GET(request: Request) {
  if (!isDevelopmentAuthEnabled()) return json({error: "not_found"}, 404);
  try {
    const client = await createSupabaseServerClient();
    const {data, error} = await client.auth.getUser();
    if (error || !data.user || data.user.is_anonymous) return json({error: "authentication_required"}, 401);
    if (!isApprovedDevelopmentUser(data.user)) return json({error: "development_access_required"}, 403);
    if (new URL(request.url).search) return json({error: "invalid_request"}, 400);
    const result = await client.rpc("read_development_paper_portfolio");
    if (result.error) return json({error: result.error.code === "42501" ? "paper_access_required" : "portfolio_unavailable"}, result.error.code === "42501" ? 403 : 503);
    if (result.data && typeof result.data === "object" && !Array.isArray(result.data) && result.data.status === "capacity_exceeded") return json({error: "portfolio_capacity_exceeded"}, 422);
    return json({status: "ok", ...decodeDevelopmentPortfolioSnapshot(result.data, data.user.id)});
  } catch { return json({error: "portfolio_unavailable"}, 503); }
}
