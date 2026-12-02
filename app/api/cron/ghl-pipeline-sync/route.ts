import { NextResponse } from "next/server";
import { syncGhlPipeline } from "@/lib/ghl-pipeline-sync";

// GHL Coach pipeline → panel olayları (ulaşıldı / satış). Günde bir Vercel cron'u
// çağırır; panel de açıldıkça (5 dk'da bir) aynı senkronu çalıştırır.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const cron = process.env.CRON_SECRET;
  const hook = process.env.GHL_BOOKING_WEBHOOK_SECRET;
  const auth = req.headers.get("authorization") || "";
  const ok = (cron && auth === `Bearer ${cron}`) || (hook && req.headers.get("x-fvp-secret") === hook);
  if (!ok) return NextResponse.json({ ok: false }, { status: 401 });
  return NextResponse.json(await syncGhlPipeline());
}
