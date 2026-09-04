import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    { status: "ok", service: "nivedge-web", productGate: "blocked" },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
