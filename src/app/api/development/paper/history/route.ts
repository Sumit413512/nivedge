import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser } from "@/modules/identity/development-auth";
import { decodePaperHistoryCursor, developmentHistoryPageSize, validateDevelopmentPaperHistory } from "@/modules/paper-trading/development-history";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
export async function GET(request: Request) {
  if (!isDevelopmentAuthEnabled()) return json({ error: "not_found" }, 404);
  try {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user || data.user.is_anonymous) return json({ error: "authentication_required" }, 401);
    if (!isApprovedDevelopmentUser(data.user)) return json({ error: "development_access_required" }, 403);
    const query = new URL(request.url).searchParams;
    if (query.size > 1 || [...query.keys()].some(key => key !== "cursor")) return json({ error: "invalid_cursor" }, 400);
    let before = null;
    try { if (query.has("cursor")) before = decodePaperHistoryCursor(query.get("cursor") ?? ""); }
    catch { return json({ error: "invalid_cursor" }, 400); }
    const result = await client.rpc("list_development_paper", {
      p_before_created_at: before?.createdAt ?? "", p_before_request_id: before?.requestId ?? "00000000-0000-0000-0000-000000000000", p_limit: developmentHistoryPageSize
    });
    if (result.error) return json({ error: result.error.code === "42501" ? "paper_access_required" : "history_unavailable" }, result.error.code === "42501" ? 403 : 503);
    return json(validateDevelopmentPaperHistory(result.data, data.user.id, before));
  } catch { return json({ error: "history_unavailable" }, 503); }
}
