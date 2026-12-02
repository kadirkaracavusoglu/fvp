// GHL (FitSistem location) contact upsert — VSL funnel lead'lerini doğrudan
// GHL API'ye yazar. Custom field'lar API ile önceden oluşturuldu; burada id ile
// doldurulur → GHL'de workflow field-mapping'ine GEREK YOK.
//
// ⚠️ Location API key gizlidir: yalnızca env'den (GHL_LOCATION_KEY). Repoya gömülmez.
// Env yoksa no-op döner (Supabase lead yine kaydedilir, veri kaybı olmaz).

import type { BasvuruCevaplar } from "@/lib/funnel";

const GHL_BASE = "https://services.leadconnectorhq.com";
const LOCATION_ID = process.env.GHL_LOCATION_ID || "ui4C7FNVHfgWeZk9DQpB";
const LOCATION_KEY = process.env.GHL_LOCATION_KEY || "";

// Sales Pipeline — başvuru opportunity'si burada "Yeni Başvuru" aşamasında açılır.
// (GHL uygulama dokümanı: WF-01 "Opportunity Created" ile tetikleniyor.)
const SALES_PIPELINE_ID = "U97w7H09T0DqU58ZyKT7";
const STAGE_YENI_BASVURU = "2146119b-0b73-439f-9c2a-ff47b4fc09cd";

export const ghlContactEnabled = Boolean(LOCATION_KEY);

// API ile oluşturulan custom field id'leri (2026-08-15). Anahtar = başvuru cevabı key'i.
const CF = {
  asama: "cPwEEzGet292lBqZigF3",
  is_modeli: "SPRmlYy9CyTbDkg4MxWE",
  gelir: "F3k78CwLQEqfKfRhhTYd",
  hedef_12_ay: "7pQZfbbAcBThz3XA0mDi",
  darbogazlar: "bnKKai4IcnqnabeX1T3m",
  engel_detay: "OYnZP1PZifyghIvO04T8",
  degismezse: "GV3OcJV1VY4U3FFioJC6",
  yatirim: "8mvT4oGV222YpPravkJJ",
  karar_hizi: "2EVdWsO70hSn64REpRYn",
  basari_kriteri: "2gcWUNsXsCRlQ3F5lvNt",
  businessName: "InZkDontk0sLgdfNjUTZ",
  websiteUrl: "FoAh461J3O2WdYbux17B",
  lead_score: "tuf3jN8JmEKkC3dHiLr4",
  lead_segment: "cWJdlMQpDxuQTnwF1Yz2",
  lead_reasons: "tMKItFOEws9KC0uMH1Ez",
  application_summary: "o4gDeIjvGg9522jGOdSO",
  utm_source: "QyCBbH571JSQe2SqJAUY",
  utm_campaign: "4EhovX1qRWW59XtoCY5C",
  utm_content: "Z3S3Lcz0eogkqd8ldztz",
  funnel_stage: "WtECgb4zZB3QV5h89nNF",
  instagram: "XcU7bUnQZIEVYpvafllT",
  neden_simdi: "JvY4PT39cqTpC9VyXb6M", // VSL Neden Şimdi (19 Eyl 2026)
  // Meta eşleşme kimlikleri (13 Eki 2026) — GHL "Meta Conversion API" workflow'u (Schedule) için.
  fbclid: "Gfe910Gcfwv5TRx0ctW6",
  fbc: "fkHWghZeXsNFdmDIkhUY",
  fbp: "4hlnHoPbtYHWRt87O8Ze",
  // İLK dokunuş (ilk kampanyalı ziyaret; sonrakiler ezemez) — GHL kişi geçmişinde kaynak için.
  first_utm_source: "DPO7S5lq7kVqxRtI2tNA",
  first_utm_medium: "UqSvPpC0OWY77baxAyd6",
  first_utm_campaign: "gq3ndbtPWCt7sDW1QLjQ",
  first_utm_content: "svXbmvPTetFYRet5oT0r",
  first_utm_term: "iIYtQavSIiFSzxFFDQTE",
  first_fbclid: "vWTR2lXxPOFNbn1zoRXR",
} as const;

// Fitsistem Mentorluk formu cevapları — GHL klasörü "Fitsistem Mentorluk Başvuru" (3 Ara 2026).
// Bu funnel'ın cevapları yalnız buraya yazılır; skor/segment/özet/UTM ortak VSL alanlarında kalır.
const CF_MENTORLUK = {
  asama: "L1BandrHwEvpdxJzpkf1",
  is_modeli: "uYXoPYyubHcSXdZMHKjl",
  hedef_12_ay: "opnk6GtiYLzKdqlzbwHx",
  darbogazlar: "DkpLvM58EY90GGmJnmXR",
  neden_simdi: "XmqRtO2EyJo8PcUm5z8j",
  yatirim: "kukuWhxUJoWvf35d3wbV",
} as const;

type CustomField = { id: string; value: string | number };

function val(v: unknown): string {
  if (Array.isArray(v)) return v.filter(Boolean).join(", ");
  return typeof v === "string" ? v : v == null ? "" : String(v);
}

export type GhlUpsertInput = {
  firstName?: string;
  lastName?: string;
  email: string;
  phone?: string;
  tags?: string[];
  source?: string;
  funnelStage?: string;
  instagram?: string;
  businessName?: string;
  websiteUrl?: string;
  answers?: BasvuruCevaplar;
  /** "mentorluk" ise cevaplar Fitsistem Mentorluk klasörüne yazılır. */
  form?: "vsl" | "mentorluk";
  lead?: { score?: number; segment?: string; reasons?: string[] };
  applicationSummary?: string;
  attribution?: Record<string, string> | null;
};

/** Contact'ı GHL'e upsert et (email/phone ile dedup). Field'ları id ile doldurur. */
export type GhlStepResult = {
  ok: boolean;
  id?: string;
  skipped?: boolean;
  status?: number;
  error?: string;
};

function errorText(value: unknown) {
  return value instanceof Error ? value.message : String(value || "unknown error");
}

async function readShortResponse(res: Response) {
  try {
    return (await res.text()).slice(0, 200);
  } catch {
    return "";
  }
}

export async function postGhlWebhook(url: string, body: unknown): Promise<GhlStepResult> {
  if (!url) return { ok: false, skipped: true, error: "webhook url empty" };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      return { ok: false, status: res.status, error: await readShortResponse(res) };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    return { ok: false, error: errorText(e) };
  }
}

export function summarizeGhlDelivery(
  steps: Array<{ label: string; result: GhlStepResult }>,
): { ok: boolean; status: number | null; error: string | null } {
  const failures = steps
    .filter((step) => !step.result.ok && !step.result.skipped)
    .map((step) => `${step.label}: ${step.result.status || "error"} ${step.result.error || ""}`.trim());
  const status =
    steps.find((step) => !step.result.ok && !step.result.skipped && step.result.status)?.result.status ||
    [...steps].reverse().find((step) => step.result.status)?.result.status ||
    null;
  return {
    ok: failures.length === 0,
    status,
    error: failures.length ? failures.join(" | ").slice(0, 1000) : null,
  };
}

export async function upsertGhlContact(input: GhlUpsertInput): Promise<GhlStepResult> {
  // Anahtar yoksa sessizce "başarılı" görünmesin: lead kaydında hata olarak işaretlenir.
  if (!LOCATION_KEY) return { ok: false, error: "GHL_LOCATION_KEY tanımlı değil" };

  const cf: CustomField[] = [];
  const push = (id: string, v: unknown) => {
    const s = val(v);
    if (s !== "") cf.push({ id, value: s });
  };

  const a = input.answers || {};
  if (input.form === "mentorluk") {
    for (const [key, id] of Object.entries(CF_MENTORLUK)) push(id, a[key]);
  } else {
    push(CF.asama, a.asama);
    push(CF.is_modeli, a.is_modeli);
    push(CF.gelir, a.gelir);
    push(CF.hedef_12_ay, a.hedef_12_ay);
    push(CF.darbogazlar, a.darbogazlar);
    push(CF.engel_detay, a.engel_detay);
    push(CF.degismezse, a.degismezse);
    push(CF.yatirim, a.yatirim);
    push(CF.karar_hizi, a.karar_hizi);
    push(CF.basari_kriteri, a.basari_kriteri);
    push(CF.neden_simdi, a.neden_simdi);
  }
  push(CF.businessName, input.businessName);
  push(CF.websiteUrl, input.websiteUrl);
  push(CF.instagram, input.instagram);
  if (typeof input.lead?.score === "number") cf.push({ id: CF.lead_score, value: input.lead.score });
  push(CF.lead_segment, input.lead?.segment);
  push(CF.lead_reasons, input.lead?.reasons);
  push(CF.application_summary, input.applicationSummary);
  push(CF.funnel_stage, input.funnelStage);
  const attr = input.attribution || {};
  push(CF.utm_source, attr.utm_source);
  push(CF.utm_campaign, attr.utm_campaign);
  push(CF.utm_content, attr.utm_content);
  push(CF.fbclid, attr.fbclid);
  push(CF.fbc, attr.fbc);
  push(CF.fbp, attr.fbp);
  push(CF.first_utm_source, attr.first_utm_source);
  push(CF.first_utm_medium, attr.first_utm_medium);
  push(CF.first_utm_campaign, attr.first_utm_campaign);
  push(CF.first_utm_content, attr.first_utm_content);
  push(CF.first_utm_term, attr.first_utm_term);
  push(CF.first_fbclid, attr.first_fbclid);

  const body = {
    locationId: LOCATION_ID,
    firstName: input.firstName || "",
    lastName: input.lastName || "",
    email: input.email,
    phone: input.phone || "",
    source: input.source || "VSL funnel",
    tags: input.tags || [],
    customFields: cf,
  };

  try {
    const res = await fetch(`${GHL_BASE}/contacts/upsert`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOCATION_KEY}`,
        Version: "2021-07-28",
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await readShortResponse(res);
      console.error("ghl upsert failed:", res.status, err);
      return { ok: false, status: res.status, error: err };
    }
    const data = (await res.json()) as { contact?: { id?: string } };
    return { ok: true, id: data.contact?.id };
  } catch (e) {
    const err = errorText(e);
    console.error("ghl upsert error:", err);
    return { ok: false, error: err };
  }
}

/**
 * Başvuru sonrası: contact için Sales Pipeline'da AÇIK opportunity yoksa
 * "Yeni Başvuru" aşamasında oluşturur. Mükerrer opportunity açmaz (doküman kuralı:
 * "aynı kişi için yeni ve mükerrer opportunity oluşturulmayacak").
 */
export async function ensureOpportunity(input: {
  contactId: string;
  name: string;
}): Promise<GhlStepResult & { existed?: boolean }> {
  if (!LOCATION_KEY) return { ok: false, skipped: true };
  const headers = {
    Authorization: `Bearer ${LOCATION_KEY}`,
    Version: "2021-07-28",
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  try {
    // 1) Mevcut açık opportunity var mı? (mükerreri engelle)
    const searchUrl =
      `${GHL_BASE}/opportunities/search?location_id=${LOCATION_ID}` +
      `&contact_id=${encodeURIComponent(input.contactId)}` +
      `&pipeline_id=${SALES_PIPELINE_ID}&status=open`;
    const sres = await fetch(searchUrl, { headers });
    if (sres.ok) {
      const sdata = (await sres.json()) as { opportunities?: Array<{ id?: string }> };
      const existing = sdata.opportunities?.[0]?.id;
      if (existing) return { ok: true, id: existing, existed: true };
    }
    // 2) Yoksa oluştur — Yeni Başvuru aşaması
    const res = await fetch(`${GHL_BASE}/opportunities/`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        pipelineId: SALES_PIPELINE_ID,
        pipelineStageId: STAGE_YENI_BASVURU,
        locationId: LOCATION_ID,
        name: input.name,
        status: "open",
        contactId: input.contactId,
      }),
    });
    if (!res.ok) {
      const err = await readShortResponse(res);
      console.error("ghl opportunity create failed:", res.status, err);
      return { ok: false, status: res.status, error: err };
    }
    const data = (await res.json()) as { opportunity?: { id?: string } };
    return { ok: true, id: data.opportunity?.id };
  } catch (e) {
    const err = errorText(e);
    console.error("ghl opportunity error:", err);
    return { ok: false, error: err };
  }
}

// ── Video izleme süresi (19 Eyl 2026) ───────────────────────────────────────
// Kişinin videoyu en ileri nerede bıraktığı GHL'ye yazılır; satış görüşmesi
// öncesi önceliklendirme ve izleme süresine göre e-posta segmentasyonu için.
// Değer yalnızca ARTAR: videoyu baştan açan biri 20 dk'dan 1 dk'ya düşmez.
const CF_WATCH_MIN = "6mfHsFMeUboVFAadejsj"; // VSL Video İzleme (dk) — sayı
const CF_WATCH_LEVEL = "3hCzzVItx0BTmLmoxIgK"; // VSL Video İzleme Seviyesi — seçim

const ghlHeaders = () => ({
  Authorization: `Bearer ${LOCATION_KEY}`,
  Version: "2021-07-28",
  "Content-Type": "application/json",
  Accept: "application/json",
});

async function findContactId(param: "email" | "number", value: string): Promise<string | null> {
  const res = await fetch(
    `${GHL_BASE}/contacts/search/duplicate?locationId=${LOCATION_ID}&${param}=${encodeURIComponent(value)}`,
    { headers: ghlHeaders(), cache: "no-store" },
  );
  if (!res.ok) return null;
  const found = (await res.json()) as { contact?: { id?: string } };
  return found.contact?.id || null;
}

export async function updateVideoWatch(
  email: string,
  phone: string,
  minutes: number,
  level: string,
): Promise<{ ok: boolean; updated?: boolean; reason?: string }> {
  if (!LOCATION_KEY) return { ok: false, reason: "no_key" };
  try {
    // Önce e-posta; GHL'de e-postası değişmiş kişi için telefonla dene.
    const id =
      (await findContactId("email", email)) ||
      (phone ? await findContactId("number", phone) : null);
    if (!id) return { ok: false, reason: "no_contact" };

    const cur = await fetch(`${GHL_BASE}/contacts/${id}`, { headers: ghlHeaders(), cache: "no-store" });
    if (cur.ok) {
      const data = (await cur.json()) as {
        contact?: { customFields?: { id: string; value?: unknown }[] };
      };
      const prev = data.contact?.customFields?.find((f) => f.id === CF_WATCH_MIN)?.value;
      const prevNum = typeof prev === "number" ? prev : Number(prev);
      if (Number.isFinite(prevNum) && prevNum >= minutes) return { ok: true, updated: false };
    }

    const res = await fetch(`${GHL_BASE}/contacts/${id}`, {
      method: "PUT",
      headers: ghlHeaders(),
      body: JSON.stringify({
        customFields: [
          { id: CF_WATCH_MIN, value: minutes },
          { id: CF_WATCH_LEVEL, value: level },
        ],
      }),
    });
    if (!res.ok) return { ok: false, reason: `put_${res.status}` };
    return { ok: true, updated: true };
  } catch (e) {
    return { ok: false, reason: errorText(e) };
  }
}

