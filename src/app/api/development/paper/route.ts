import { NextResponse } from "next/server";
import { readPrivateJson } from "@/lib/security/private-json";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser, isDevelopmentMutationOrigin } from "@/modules/identity/development-auth";
import { developmentPaperBodyLimit, isPaperUuid, parseDevelopmentPaperCommand, validateDevelopmentPaperResult } from "@/modules/paper-trading/development-api";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
async function handle(request: Request, write: boolean) {
  if (!isDevelopmentAuthEnabled()) return json({ error: "not_found" }, 404);
  if (write && !isDevelopmentMutationOrigin(request.headers.get("origin"), request.headers.get("host"), process.env.NODE_ENV, request.headers.get("sec-fetch-site"))) return json({ error: "origin_denied" }, 403);
  try {
    const client = await createSupabaseServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user || auth.user.is_anonymous) return json({ error: "authentication_required" }, 401);
    if (!isApprovedDevelopmentUser(auth.user)) return json({ error: "development_access_required" }, 403);
    let requestId: string;
    let result;
    if (!write) {
      const query = new URL(request.url).searchParams;
      const id = query.get("requestId");
      if (query.size !== 1 || !isPaperUuid(id)) return json({ error: "invalid_request" }, 400);
      requestId = id.toLowerCase();
      result = await client.rpc("read_development_paper", { p_request_id: requestId });
    } else {
      const parsed = await readPrivateJson(request, developmentPaperBodyLimit);
      if (!parsed.ok) return json({error: parsed.error === "invalid_request" ? "invalid_request" : parsed.error}, parsed.status);
      const input = parsed.value;
      const command = parseDevelopmentPaperCommand(input);
      if (!command) return json({ error: "invalid_request" }, 400);
      requestId = command.requestId;
      // The public RPC maps create's explicit zero sentinel to SQL NULL.
      result = await client.rpc("mutate_development_paper", {
        p_operation: command.operation, p_request_id: requestId, p_mutation_id: command.mutationId,
        p_expected_revision: command.expectedRevision ?? 0, p_details: command.details
      });
    }
    if (result.error) {
      if (result.error.code === "42501") return json({ error: "paper_access_required" }, 403);
      if (result.error.code.startsWith("22")) return json({ error: "invalid_request" }, 400);
      if (result.error.code === "23514") return json({ error: "record_limit" }, 422);
      return json({ error: "paper_unavailable" }, 503);
    }
    const body = validateDevelopmentPaperResult(result.data, auth.user.id, requestId);
    const status = body.status === "not_found" ? 404 : ["conflict", "mutation_mismatch", "invalid_transition", "source_unavailable"].includes(body.status) ? 409 : 200;
    return json(body, status);
  } catch { return json({ error: "paper_unavailable" }, 503); }
}
export const GET = (request: Request) => handle(request, false);
export const POST = (request: Request) => handle(request, true);
