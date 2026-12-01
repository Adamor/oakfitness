import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { buildExport, exportFileName } from "@/lib/export/build";
import { loadExportData } from "@/lib/export/data";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TEMPLATE = path.join(process.cwd(), "templates", "Oak Fitness - Sample Client Export.xlsx");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * GET /export/<client id> downloads that client's plan as an Excel file.
 * Clients can download their own; coaches their clients'; admins anyone's.
 * ?draft=1 (from the Plan builder) uses the draft being edited, if any.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/sign-in", request.url));
  if (!UUID.test(clientId)) return new NextResponse("Not found", { status: 404 });

  // In-gym clients only use the app for check-ins; their coach can still export.
  if (user.id === clientId) {
    const { data: me } = await supabase.from("clients").select("client_type").eq("id", clientId).maybeSingle();
    if (me?.client_type === "in_gym") return NextResponse.redirect(new URL("/check-in", request.url));
  }

  const data = await loadExportData(supabase, clientId, request.nextUrl.searchParams.get("draft") ? "draft" : "live");
  if (!data) return new NextResponse("Not found", { status: 404 });

  const file = await buildExport(data, await readFile(TEMPLATE));
  const name = exportFileName(data);
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
