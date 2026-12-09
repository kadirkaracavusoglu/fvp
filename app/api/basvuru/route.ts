import { sanitizeAttribution } from "@/lib/security-input";
import { createWatchToken, WATCH_COOKIE, watchCookieOptions } from "@/lib/watch-access";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { rateLimit, clientIp, isBot } from "@/lib/spam";
import { BASVURU_LABELS, FUNNEL, MENTORLUK_LABELS, scoreApplication, scoreMentorluk, type BasvuruCevaplar } from "@/lib/funnel";
import { ghlAttributionPayload } from "@/lib/ghl";
import { ensureOpportunity, postGhlWebhook, summarizeGhlDelivery, upsertGhlContact, type GhlStepResult } from "@/lib/ghl-contact";
import { markLeadGhlDelivery } from "@/lib/lead-ghl-status";
import { sendCapiEvent } from "@/lib/meta-capi";
import { SITE } from "@/lib/site";
import { dogrulaCevaplar, formTipi, soruListesi } from "@/lib/basvuru-dogrula";

function isValidEmail(email: string) {
  // Virgül, parantez, tırnak ve ters bölü reddedilir (PostgREST filtre enjeksiyonuna karşı ek savunma).
  return email.length <= 254 && /^[^\s@,;()<>"\\]+@[^\s@,;()<>"\\]+\.[^\s@,;()<>"\\]+$/.test(email);
}

function cleanText(value: unknown, limit = 600) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function answerSummary(answers: BasvuruCevaplar, labels: Record<string, string>) {
  // Yalnız tanımlı sorular; değerler tek satıra indirilir (GHL kartına satır enjekte edilemez).
  return Object.entries(answers)
    .filter(([key]) => key in labels)
    .map(([key, value]) => {
      const text = Array.isArray(value) ? value.join(", ") : value;
      return `${labels[key]}: ${String(text).replace(/[\r\n\u2028\u2029]+/g, " ")}`;
    })
    .join("\n");
}

// VSL detaylı başvuru — opt-in sonrası zenginleştirme. Cevaplar + iletişim.
// GHL "Kaynak" alanı: kişinin hangi funnel sayfasından geldiğini gösterir.
// (Önceden sabit "/fitsistem" yazıyordu; Vaka-Hande ve Vaka Analizi lead'leri
// de Fitsistem'den gelmiş gibi görünüyordu.)
function kaynakEtiketi(attr: Record<string, string> | undefined, tip: "opt-in" | "başvuru", varsayilan = "/fitsistem") {
  const yol = String(attr?.first_landing_path || attr?.landing_path || varsayilan);
  const funnel = yol.startsWith("/fitsistem-mentorluk")
    ? "/fitsistem-mentorluk"
    : yol.startsWith("/vaka-analizi")
    ? "/vaka-analizi"
    : yol.startsWith("/vaka-hande")
      ? "/vaka-hande"
      : "/fitsistem";
  return tip === "opt-in" ? `VSL opt-in (${funnel})` : `VSL başvuru (${funnel}/basvuru)`;
}

export async function POST(req: Request) {
  try {
    const { firstName, lastName, email, phone, instagram, businessName, websiteUrl, cevaplar, website, attribution, funnel, eventId } = await req.json();

    if (isBot(website)) return NextResponse.json({ ok: true });
    if (!rateLimit(`basvuru:${clientIp(req)}`)) {
      return NextResponse.json({ ok: false, error: "Çok fazla deneme. Biraz sonra tekrar." }, { status: 429 });
    }
    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ ok: false, error: "Geçerli bir e-posta girin." }, { status: 400 });
    }

    const fn = typeof firstName === "string" ? firstName.trim().slice(0, 80) : "";
    const ln = typeof lastName === "string" ? lastName.trim().slice(0, 80) : "";
    const tel = typeof phone === "string" ? phone.trim().slice(0, 40) : "";
    const ig = typeof instagram === "string" ? instagram.trim().slice(0, 120) : "";
    const business = cleanText(businessName, 120);
    const web = cleanText(websiteUrl, 180);
    const mail = email.toLowerCase().trim();
    const tip = formTipi(funnel);
    const answers = dogrulaCevaplar(cevaplar, soruListesi(tip));
    const mentorluk = tip === "mentorluk";
    const score = mentorluk ? scoreMentorluk(answers) : scoreApplication(answers);
    const enrichedAnswers = {
      ...answers,
      instagram: ig,
      businessName: business,
      websiteUrl: web,
      _lead_score: score.score,
      _lead_segment: score.segment,
      _lead_reasons: score.reasons,
    };
    const attr = sanitizeAttribution(attribution) ?? undefined;

    let leadId: string | null = null;
    if (supabaseAdmin) {
      const row = {
        first_name: fn, last_name: ln, email: mail, phone: tel,
        form_type: "vsl_basvuru", cevaplar: enrichedAnswers, attribution: attr, source: SITE.domain, ghl_ok: false,
      };
      const { data, error } = await supabaseAdmin.from("leads").insert(row).select("id").single();
      if (error && !/relation .*leads.* does not exist|schema cache/i.test(error.message)) {
        console.error("basvuru leads insert:", error.message);
      }
      leadId = data?.id || null;
    }

    // GHL'e doğrudan upsert — tüm custom field'lar id ile dolar (workflow gerekmez).
    const ozet = answerSummary(answers, mentorluk ? MENTORLUK_LABELS : BASVURU_LABELS);
    // AWAIT — serverless yanıt dönünce GHL isteğini kesmesin
    const ghlRes = await upsertGhlContact({
      firstName: fn, lastName: ln, email: mail, phone: tel,
      tags: mentorluk ? ["vsl-basvuru", "fitsistem-mentorluk"] : ["vsl-basvuru"],
      source: kaynakEtiketi(attr, "başvuru", mentorluk ? "/fitsistem-mentorluk" : "/fitsistem"),
      funnelStage: "application_submitted",
      form: mentorluk ? "mentorluk" : "vsl",
      instagram: ig,
      businessName: business,
      websiteUrl: web,
      answers,
      lead: { score: score.score, segment: score.segment, reasons: score.reasons },
      applicationSummary: ozet,
      attribution: attr,
    });

    // Sales Pipeline'da opportunity aç (Yeni Başvuru). WF-01 buradan tetiklenir.
    // Mükerrer açmaz; contactId yoksa (upsert no-op/hatası) atlar.
    let opportunity: GhlStepResult = { ok: false, skipped: true };
    if (ghlRes.ok && ghlRes.id) {
      opportunity = await ensureOpportunity({ contactId: ghlRes.id, name: `${fn} ${ln}`.trim() || mail });
    }

    // Ek VSL webhook — AWAIT. Cevaplar tek metinde de gider.
    let webhook: GhlStepResult = { ok: false, skipped: true };
    if (FUNNEL.ghlWebhook) {
      const ghlAttr = ghlAttributionPayload(attr);
      webhook = await postGhlWebhook(
        FUNNEL.ghlWebhook,
        {
          ...(attr || {}),
          ...enrichedAnswers,
          firstName: fn, lastName: ln, first_name: fn, last_name: ln, name: `${fn} ${ln}`.trim(),
          email: mail,
          phone: tel,
          instagram: ig,
          businessName: business,
          websiteUrl: web,
          source: kaynakEtiketi(attr, "başvuru", mentorluk ? "/fitsistem-mentorluk" : "/fitsistem"),
          formType: "vsl_basvuru",
          leadStage: "application_submitted",
          funnel: "fvp_vsl",
          pageUrl: `${SITE.url}${String(attr?.page_url || "").includes("/fitsistem-mentorluk/") ? "/fitsistem-mentorluk/basvuru-formu" : "/fitsistem/basvuru"}`,
          applicationSummary: ozet,
          problem: ozet,
          leadScore: score.score,
          leadSegment: score.segment,
          leadReasons: score.reasons.join(", "),
          ...ghlAttr,
        },
      );
    }
    const delivery = summarizeGhlDelivery([
      { label: "contact_upsert", result: ghlRes },
      { label: "opportunity", result: opportunity },
      { label: "vsl_webhook", result: webhook },
    ]);
    await markLeadGhlDelivery(supabaseAdmin, leadId, delivery);

    // Meta CAPI — yalnız tarayıcı pikseliyle aynı eventId gelirse (dedup); yoksa çift sayılır.
    let capi = "yok";
    if (typeof eventId === "string" && /^[\w-]{8,80}$/.test(eventId)) {
      const cookie = req.headers.get("cookie") || "";
      const cerez = (ad: string) => cookie.match(new RegExp(`(?:^|; )${ad}=([^;]*)`))?.[1] || "";
      const c = await sendCapiEvent({
        eventName: "Lead",
        eventId,
        eventSourceUrl: `${SITE.url}${mentorluk ? "/fitsistem-mentorluk/basvuru-formu" : "/fitsistem/basvuru"}`,
        email: mail,
        phone: tel,
        firstName: fn,
        lastName: ln,
        // Sunucunun okuduğu çerez önce; değerler meta-capi.ts'te biçim kontrolünden geçer.
        fbp: cerez("_fbp") || String(attr?.fbp || ""),
        fbc: cerez("_fbc") || String(attr?.fbc || ""),
        // Vercel'in kendi yazdığı başlık (istemci taklit edemez).
        ip: req.headers.get("x-real-ip") || req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || undefined,
        userAgent: req.headers.get("user-agent") || undefined,
        customData: { content_name: mentorluk ? "Fitsistem Mentorluk başvuru" : "VSL başvuru", lead_segment: score.segment },
      });
      capi = c.ok ? "ok" : c.skipped ? "kapali" : "hata";
    }

    // capi: yalnız durum etiketi (ok / kapali / hata / yok) — kontrol için, gizli bilgi içermez.
    const res = NextResponse.json({ ok: true, capi });
    const watchToken = createWatchToken(email);
    if (watchToken) res.cookies.set(WATCH_COOKIE, watchToken, watchCookieOptions);
    return res;
  } catch {
    return NextResponse.json({ ok: false, error: "Beklenmeyen bir hata." }, { status: 500 });
  }
}
