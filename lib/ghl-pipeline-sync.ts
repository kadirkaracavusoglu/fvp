// GHL "Sales Pipeline - Coach" → panel senkronu (3 Ara 2026).
//
// Neden: panelin Ulaşılma / Satış / Ciro / ROAS kartları `vsl_reached` ve `vsl_sale`
// olaylarından besleniyor. Bunlar eskiden GHL workflow + webhook ile gelecekti ama
// workflow API ile kurulamıyor. Bunun yerine fırsatları API'den okuyup eksik olayları
// biz yazıyoruz. Kadir'in tek işi kişiyi GHL'de doğru aşamaya taşımak.
//
// Tekil: her fırsat için her olay en fazla bir kez yazılır (meta.opportunityId).
// ⚠️ Anahtar server-side (GHL_LOCATION_KEY). Bu dosya ASLA client'a import edilmez.

import { supabaseAdmin } from "@/lib/supabase";
import { resolveFunnelPath, resolveLeadAttribution } from "@/lib/funnel-attribution";

const GHL_BASE = "https://services.leadconnectorhq.com";
const LOCATION_ID = process.env.GHL_LOCATION_ID || "ui4C7FNVHfgWeZk9DQpB";
const LOCATION_KEY = process.env.GHL_LOCATION_KEY || "";
const COACH_PIPELINE_ID = "U97w7H09T0DqU58ZyKT7";

// Görüşmeye kadar gelmiş kişiler "ulaşıldı" sayılır (Claude önerisi, 3 Ara).
// Kadir (8 Ara): cevap veren herkes ulaşıldı sayılır. İlgisiz de dahil (cevap veriyor ama hizmeti yanlış anlamış).
// SAYILMAZ: Randevu Aldı, Katılmadı, İptal / Erteledi, 1-3. Hatırlatma, Ulaşılamadı.
const ULASILDI_ASAMALARI = new Set(["Düşünüyor", "Kaybedildi", "Kapora", "Kazanıldı", "İlgisiz"]);
const SATIS_ASAMASI = "Kazanıldı";

// Randevu alan kişi bu aşamalardaysa otomatik "Randevu Aldı"ya taşınır (Kadir kararı, 3 Ara).
const RANDEVU_CALENDAR_ID = "SSw6HZHR3j9veTWH8xTp";
const RANDEVU_ASAMASI = "Randevu Aldı";
const GECERLI_RANDEVU = new Set(["new", "confirmed", "showed", "noshow"]);
const RANDEVU_ONCESI_ASAMALAR = new Set(["Yeni Başvuru", "Randevu Almadı"]);

type Opp = {
  id: string;
  contactId?: string;
  pipelineId?: string;
  pipelineStageId?: string;
  status?: string;
  monetaryValue?: number;
  lastStageChangeAt?: string;
  updatedAt?: string;
  createdAt?: string;
  lostReasonId?: string;
  name?: string;
  contact?: { email?: string; phone?: string; name?: string };
};

export type SyncResult = { ok: boolean; skipped?: boolean; opportunities?: number; written?: number; error?: string };

function headers() {
  return { Authorization: `Bearer ${LOCATION_KEY}`, Version: "2021-07-28", Accept: "application/json" };
}

async function stageNames(): Promise<Map<string, string>> {
  const res = await fetch(`${GHL_BASE}/opportunities/pipelines?locationId=${LOCATION_ID}`, {
    headers: headers(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`pipelines ${res.status}`);
  const data = (await res.json()) as { pipelines?: { id: string; stages: { id: string; name: string }[] }[] };
  const p = data.pipelines?.find((x) => x.id === COACH_PIPELINE_ID);
  return new Map((p?.stages || []).map((s) => [s.id, s.name.trim()]));
}

async function coachOpportunities(): Promise<Opp[]> {
  const out: Opp[] = [];
  let after = "";
  for (let i = 0; i < 20; i++) {
    const url =
      `${GHL_BASE}/opportunities/search?location_id=${LOCATION_ID}` +
      `&pipeline_id=${COACH_PIPELINE_ID}&status=all&limit=100${after}`;
    const res = await fetch(url, { headers: headers(), cache: "no-store" });
    if (!res.ok) throw new Error(`opportunities ${res.status}`);
    const data = (await res.json()) as {
      opportunities?: Opp[];
      meta?: { startAfter?: number; startAfterId?: string; total?: number };
    };
    const page = data.opportunities || [];
    out.push(...page.filter((o) => o.pipelineId === COACH_PIPELINE_ID));
    if (page.length < 100 || !data.meta?.startAfterId) break;
    after = `&startAfter=${data.meta.startAfter}&startAfterId=${data.meta.startAfterId}`;
  }
  return out;
}

/** Strateji Görüşmesi takviminde geçerli (iptal edilmemiş) randevusu olan kişiler. */
async function randevuluKisiler(): Promise<Set<string>> {
  const now = Date.now();
  const url =
    `${GHL_BASE}/calendars/events?locationId=${LOCATION_ID}&calendarId=${RANDEVU_CALENDAR_ID}` +
    `&startTime=${now - 120 * 86400000}&endTime=${now + 120 * 86400000}`;
  const res = await fetch(url, { headers: { ...headers(), Version: "2021-04-15" }, cache: "no-store" });
  if (!res.ok) throw new Error(`calendar ${res.status}`);
  const data = (await res.json()) as { events?: { contactId?: string; appointmentStatus?: string; deleted?: boolean }[] };
  const set = new Set<string>();
  for (const e of data.events || []) {
    if (!e.contactId || e.deleted) continue;
    if (!GECERLI_RANDEVU.has((e.appointmentStatus || "").toLowerCase())) continue;
    set.add(e.contactId);
  }
  return set;
}

async function asamaTasi(oppId: string, stageId: string): Promise<boolean> {
  const res = await fetch(`${GHL_BASE}/opportunities/${oppId}`, {
    method: "PUT",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ pipelineId: COACH_PIPELINE_ID, pipelineStageId: stageId }),
    cache: "no-store",
  });
  if (!res.ok) console.error("pipeline sync stage move:", oppId, res.status);
  return res.ok;
}

type Yazilmis = { rowId: string; revenue: number; meta: Record<string, unknown> };

async function yazilmisOlaylar(): Promise<Map<string, Yazilmis>> {
  const map = new Map<string, Yazilmis>();
  if (!supabaseAdmin) return map;
  const { data } = await supabaseAdmin
    .from("events")
    .select("id, name, meta")
    .in("name", ["vsl_reached", "vsl_sale", "vsl_closed_won"])
    .limit(5000);
  for (const row of (data || []) as { id: string; name: string; meta?: Record<string, unknown> }[]) {
    const id = row.meta?.opportunityId;
    if (typeof id === "string" && id) {
      map.set(`${row.name === "vsl_closed_won" ? "vsl_sale" : row.name}:${id}`, {
        rowId: row.id,
        revenue: Number(row.meta?.revenue) || 0,
        meta: row.meta || {},
      });
    }
  }
  return map;
}

export async function syncGhlPipeline(): Promise<SyncResult> {
  if (!LOCATION_KEY || !supabaseAdmin) return { ok: false, skipped: true };
  try {
    const [names, opps, done, randevulu] = await Promise.all([
      stageNames(),
      coachOpportunities(),
      yazilmisOlaylar(),
      randevuluKisiler().catch((e) => {
        console.error("pipeline sync calendar:", e instanceof Error ? e.message : e);
        return new Set<string>();
      }),
    ]);
    const randevuStageId = [...names].find(([, n]) => n === RANDEVU_ASAMASI)?.[0];
    let written = 0;
    for (const o of opps) {
      let stage = names.get(o.pipelineStageId || "") || "";
      if (
        randevuStageId &&
        o.status === "open" &&
        o.contactId &&
        RANDEVU_ONCESI_ASAMALAR.has(stage) &&
        randevulu.has(o.contactId) &&
        (await asamaTasi(o.id, randevuStageId))
      ) {
        stage = RANDEVU_ASAMASI;
        o.lastStageChangeAt = new Date().toISOString();
        written += 1;
      }
      const won = stage === SATIS_ASAMASI || o.status === "won";
      const events: string[] = [];
      if (won || ULASILDI_ASAMALARI.has(stage)) events.push("vsl_reached");
      if (won) events.push("vsl_sale");
      const yeni = events.filter((e) => !done.has(`${e}:${o.id}`));

      // Satış önceden yazıldı ama tutar sonradan girildi/değişti → ciroyu güncelle.
      const eskiSatis = done.get(`vsl_sale:${o.id}`);
      const guncelTutar = typeof o.monetaryValue === "number" && o.monetaryValue > 0 ? o.monetaryValue : 0;
      if (won && eskiSatis && guncelTutar && eskiSatis.revenue !== guncelTutar) {
        await supabaseAdmin.from("events").update({ meta: { ...eskiSatis.meta, revenue: guncelTutar } }).eq("id", eskiSatis.rowId);
        await supabaseAdmin
          .from("sales")
          .update({ value: guncelTutar, updated_at: new Date().toISOString() })
          .eq("ghl_opportunity_id", o.id);
        written += 1;
      }
      if (!yeni.length) continue;

      const email = (o.contact?.email || "").toLowerCase().trim();
      const phone = (o.contact?.phone || "").trim();
      const revenue = typeof o.monetaryValue === "number" && o.monetaryValue > 0 ? o.monetaryValue : 0;
      const at = o.lastStageChangeAt || o.updatedAt || new Date().toISOString();
      const attribution = await resolveLeadAttribution(email, phone);

      for (const event of yeni) {
        const path = await resolveFunnelPath(email, phone, event === "vsl_reached" ? "/ulasildi" : "/satis");
        const { error } = await supabaseAdmin.from("events").insert({
          name: event,
          path,
          session_id: null,
          video: null,
          attribution,
          created_at: at,
          meta: {
            contactId: o.contactId || null,
            opportunityId: o.id,
            email,
            phone,
            revenue,
            stage,
            source: "GHL pipeline senkronu",
          },
          ua: "ghl-pipeline-sync",
        });
        if (error) {
          console.error("pipeline sync event:", error.message);
          continue;
        }
        written += 1;
        if (event === "vsl_sale") {
          const funnel = path.startsWith("/fitsistem-mentorluk")
            ? "fitsistem-mentorluk"
            : path.startsWith("/vaka-analizi")
            ? "vaka-analizi"
            : path.startsWith("/vaka-hande")
            ? "vaka-hande"
            : "fitsistem";
          const { error: e2 } = await supabaseAdmin.from("sales").upsert(
            {
              event,
              ghl_opportunity_id: o.id,
              ghl_contact_id: o.contactId || null,
              email: email || null,
              phone: phone || null,
              value: revenue,
              currency: "TRY",
              funnel,
              path,
              attribution,
              won_at: at,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "ghl_opportunity_id" },
          );
          if (e2) console.error("pipeline sync sales:", e2.message);
        }
      }
    }
    return { ok: true, opportunities: opps.length, written };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error("pipeline sync:", error);
    return { ok: false, error };
  }
}

// Panel her açıldığında çalışır ama en fazla 5 dakikada bir (aynı sunucu örneğinde).
let sonCalisma = 0;
export async function syncGhlPipelineThrottled(): Promise<void> {
  if (Date.now() - sonCalisma < 5 * 60 * 1000) return;
  sonCalisma = Date.now();
  await Promise.race([syncGhlPipeline(), new Promise((r) => setTimeout(r, 8000))]);
}


/** Panel veri kontrolü için: koç pipeline fırsatları + aşama adları (salt okunur). */
export type PanelOpp = {
  id: string;
  contactId: string;
  lostReason: string | null;
  name: string;
  stage: string;
  status: string;
  email: string;
  phone: string;
  value: number;
  createdAt: string | null;
  stageChangedAt: string | null;
};

export async function getPanelOpportunities(): Promise<PanelOpp[] | null> {
  if (!LOCATION_KEY) return null;
  try {
    const [names, opps, lost] = await Promise.all([stageNames(), coachOpportunities(), lostReasonNames()]);
    return opps.map((o) => ({
      id: o.id,
      contactId: o.contactId || "",
      lostReason: o.lostReasonId ? lost.get(o.lostReasonId) || "Neden girilmiş (adı okunamadı)" : null,
      name: (o.contact?.name || o.name || "").trim(),
      stage: names.get(o.pipelineStageId || "") || "",
      status: o.status || "",
      email: (o.contact?.email || "").toLowerCase().trim(),
      phone: (o.contact?.phone || "").trim(),
      value: typeof o.monetaryValue === "number" ? o.monetaryValue : 0,
      createdAt: o.createdAt || null,
      stageChangedAt: o.lastStageChangeAt || o.updatedAt || null,
    }));
  } catch (e) {
    console.error("panel opportunities:", e instanceof Error ? e.message : e);
    return null;
  }
}

async function lostReasonNames(): Promise<Map<string, string>> {
  try {
    const res = await fetch(`${GHL_BASE}/opportunities/lost-reason?locationId=${LOCATION_ID}`, { headers: headers(), cache: "no-store" });
    if (!res.ok) return new Map();
    const data = (await res.json()) as { lostReasons?: { id?: string; _id?: string; name: string }[] };
    return new Map((data.lostReasons || []).map((r) => [r.id || r._id || "", r.name.trim()]));
  } catch {
    return new Map();
  }
}

const FIRST_CONTACT_FIELD_ID = "Osc9J208LuyDR2TTcrNQ";
/** GHL'de "İlk Temas Saati" özel alanı dolu olan kişilerin zamanı (ms). Alan boşsa listeye girmez. */
export async function getFirstContactTimes(contactIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!LOCATION_KEY) return out;
  const ids = [...new Set(contactIds.filter(Boolean))].slice(0, 200);
  await Promise.all(
    ids.map(async (id) => {
      try {
        const res = await fetch(`${GHL_BASE}/contacts/${id}`, { headers: headers(), cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { contact?: { customFields?: { id: string; value?: unknown }[] } };
        const f = data.contact?.customFields?.find((x) => x.id === FIRST_CONTACT_FIELD_ID);
        const v = typeof f?.value === "string" ? f.value.trim() : "";
        if (!v) return;
        // Workflow "{{right_now.date}} {{right_now.time}}" yazar (örn. "Dec 8th, 2026 14:05"); saat dilimi yoksa Türkiye saati (+03:00) kabul edilir.
        const clean = v.replace(/(\d+)(st|nd|rd|th)\b/gi, "$1");
        const hasTz = /(Z|[+-]\d{2}:?\d{2}|GMT|UTC)\s*$/i.test(clean);
        const ms = /^\d{10,13}$/.test(v) ? (v.length === 10 ? Number(v) * 1000 : Number(v)) : new Date(hasTz ? clean : `${clean} GMT+0300`).getTime();
        if (Number.isFinite(ms)) out.set(id, ms);
      } catch {}
    }),
  );
  return out;
}
