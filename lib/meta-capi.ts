// Meta Conversions API (CAPI) — sunucudan olay gönderimi (3 Ara 2026).
// Tarayıcı pikseliyle AYNI event_id kullanılır; Meta ikisini tek olay sayar (dedup).
// Reklam engelleyici olan ziyaretçilerin Lead'i de böylece Meta'ya ulaşır.
//
// ⚠️ Token gizlidir: yalnız env'den (META_CAPI_TOKEN). Yoksa no-op döner.
// İsteğe bağlı META_CAPI_TEST_CODE: doluysa olaylar yalnız Events Manager > Test Events'e düşer.

import { createHash } from "crypto";

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";
const TOKEN = process.env.META_CAPI_TOKEN || "";
const TEST_CODE = process.env.META_CAPI_TEST_CODE || "";
const API = "https://graph.facebook.com/v21.0";

export const capiEnabled = Boolean(PIXEL_ID && TOKEN);

function gizle(v: string): string {
  return TOKEN ? v.split(TOKEN).join("[gizli]") : v;
}

const FBP_RE = /^fb\.\d\.\d+\.\d+$/;
const FBC_RE = /^fb\.\d\.\d+\.[\w.-]{1,500}$/;
const IP_RE = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-fA-F:]{2,39})$/;

function sha(v: string): string {
  return createHash("sha256").update(v).digest("hex");
}

function norm(v?: string): string {
  return (v || "").trim().toLocaleLowerCase("tr-TR");
}

/** TR telefon → 90XXXXXXXXXX (yalnız rakam). */
function normPhone(v?: string): string {
  let d = (v || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = "9" + d;
  if (d.length === 10 && d.startsWith("5")) d = "90" + d;
  return d;
}

export type CapiInput = {
  eventName: string;
  eventId: string;
  eventSourceUrl: string;
  email?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  fbp?: string;
  fbc?: string;
  ip?: string;
  userAgent?: string;
  customData?: Record<string, unknown>;
};

export type CapiResult = { ok: boolean; skipped?: boolean; status?: number; error?: string };

export async function sendCapiEvent(input: CapiInput): Promise<CapiResult> {
  if (!capiEnabled) return { ok: false, skipped: true };

  const user_data: Record<string, unknown> = { country: [sha("tr")] };
  const em = norm(input.email);
  if (em) {
    user_data.em = [sha(em)];
    user_data.external_id = [sha(em)];
  }
  const ph = normPhone(input.phone);
  if (ph) user_data.ph = [sha(ph)];
  const fn = norm(input.firstName);
  if (fn) user_data.fn = [sha(fn)];
  const ln = norm(input.lastName);
  if (ln) user_data.ln = [sha(ln)];
  if (input.fbp && FBP_RE.test(input.fbp)) user_data.fbp = input.fbp;
  if (input.fbc && FBC_RE.test(input.fbc)) user_data.fbc = input.fbc;
  if (input.ip && IP_RE.test(input.ip)) user_data.client_ip_address = input.ip;
  if (input.userAgent) user_data.client_user_agent = input.userAgent.slice(0, 500);

  const body: Record<string, unknown> = {
    data: [
      {
        event_name: input.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        action_source: "website",
        event_source_url: input.eventSourceUrl,
        user_data,
        ...(input.customData ? { custom_data: input.customData } : {}),
      },
    ],
    ...(TEST_CODE ? { test_event_code: TEST_CODE } : {}),
  };

  try {
    const res = await fetch(`${API}/${PIXEL_ID}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      const err = gizle((await res.text().catch(() => "")).slice(0, 300));
      console.error("meta capi failed:", res.status, err);
      return { ok: false, status: res.status, error: err };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    const err = gizle(e instanceof Error ? e.message : String(e));
    console.error("meta capi error:", err);
    return { ok: false, error: err };
  }
}
