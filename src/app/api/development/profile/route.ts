import { NextResponse } from "next/server";
import { readPrivateJson } from "@/lib/security/private-json";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser, isDevelopmentMutationOrigin, parseDevelopmentProfile } from "@/modules/identity/development-auth";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });

async function handle(request: Request, write: boolean) {
  if (!isDevelopmentAuthEnabled()) return json({ error: "not_found" }, 404);
  if (write && !isDevelopmentMutationOrigin(request.headers.get("origin"), request.headers.get("host"), process.env.NODE_ENV, request.headers.get("sec-fetch-site"))) return json({ error: "origin_denied" }, 403);
  try {
    const client = await createSupabaseServerClient();
    // Verify with Auth before database access; never trust a caller-provided owner ID.
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user || auth.user.is_anonymous) return json({ error: "authentication_required" }, 401);
    if (!isApprovedDevelopmentUser(auth.user)) return json({ error: "development_access_required" }, 403);
    const userId = auth.user.id;
    const selection = "id,display_name,updated_at";
    if (!write) {
      const { data, error } = await client.from("profiles").select(selection).eq("id", userId).maybeSingle();
      return error ? json({ error: "profile_unavailable" }, 503) : json({ profile: data });
    }
    const parsed = await readPrivateJson(request, 2048);
      if (!parsed.ok) return json({error: parsed.error === "invalid_request" ? "invalid_profile" : parsed.error}, parsed.status);
      const input = parsed.value;
      const payload = parseDevelopmentProfile(input);
    if (!payload) return json({ error: "invalid_profile" }, 400);
    const current = await client.from("profiles").select("id").eq("id", userId).maybeSingle();
    if (current.error) return json({ error: "profile_unavailable" }, 503);
    // Upsert would also update the ownership column, which is intentionally ungranted.
    const result = current.data
      ? await client.from("profiles").update(payload).eq("id", userId).select(selection).single()
      : await client.from("profiles").insert({ id: userId, ...payload }).select(selection).single();
    if (result.error) return json({ error: "profile_unavailable" }, result.error.code === "23505" ? 409 : 503);
    return json({ profile: result.data });
  } catch { return json({ error: "service_unavailable" }, 503); }
}

export const GET = (request: Request) => handle(request, false);
export const POST = (request: Request) => handle(request, true);
