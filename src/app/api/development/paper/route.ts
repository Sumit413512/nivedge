import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isDevelopmentAuthEnabled } from "@/modules/identity/development-auth-server";
import { isApprovedDevelopmentUser, isDevelopmentMutationOrigin } from "@/modules/identity/development-auth";
import { developmentPaperBodyLimit, isPaperUuid, parseDevelopmentPaperCommand, validateDevelopmentPaperResult } from "@/modules/paper-trading/development-api";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie", "X-Content-Type-Options": "nosniff" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
async function handle(request: Request, write: boolean) {
  if (!isDevelopmentAuthEnabled()) return json({ error: "not_found" }, 404);
  if (write && !isDevelopmentMutationOrigin(request.headers.get("origin"), request.headers.get("host"), process.env.NODE_ENV)) return json({ error: "origin_denied" }, 403);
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
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return json({ error: "json_required" }, 415);
      const reader = request.body?.getReader();
      if (!reader) return json({ error: "invalid_request" }, 400);
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > developmentPaperBodyLimit) { await reader.cancel(); return json({ error: "body_too_large" }, 413); }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      let input: unknown;
      try { input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
      catch { return json({ error: "invalid_request" }, 400); }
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
