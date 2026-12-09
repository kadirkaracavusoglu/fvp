import { supabaseAdmin } from "@/lib/supabase";

// GHL webhook'ları kişinin hangi funnel'dan geldiğini BİLMEZ. Panel ise
// event'leri `path` ön ekine göre funnel'lara ayırıyor (/fitsistem* vs
// /vaka-hande*). Sabit path yazmak, Vaka-Hande'den gelen bir satışı
// Fitsistem'e yazar ve iki funnel'ın karşılaştırmasını bozar.
//
// Çözüm: kişiyi Supabase `leads` tablosunda e-posta/telefonla bul, ilk
// inişinin yolundan funnel'ı türet. Bulunamazsa güvenli varsayılan: fitsistem
// (panelde yolu boş/eski olan kayıtlar zaten oraya sayılıyor).

const VAKA_HANDE_PREFIX = "/vaka-hande";

type LeadAttrRow = {
  attribution: Record<string, unknown> | null;
  created_at: string;
};

function landingPath(row: LeadAttrRow): string | null {
  const a = row.attribution || {};
  // Elle düzeltme: ölçüm kişiyi organik/bio yazmış ama gerçek kaynağı biliniyorsa
  // (kişi görüşmede söylediyse) `funnel_override` yazılır. Ham utm/landing verisi
  // DEĞİŞTİRİLMEZ; yalnız funnel ataması bu alanla ezilir.
  const ov = a.funnel_override;
  if (typeof ov === "string" && ov) {
    if (ov === "macfit") return "/fitsistem-macfit-vaka";
    if (ov === "vaka-hande") return VAKA_HANDE_PREFIX;
    if (ov === "vaka-analizi") return "/vaka-analizi";
    if (ov === "fitsistem-mentorluk") return "/fitsistem-mentorluk";
    return "/fitsistem";
  }
  if (a.funnel === "fitsistem_macfit_vaka") return "/fitsistem-macfit-vaka";
  const first = a.first_landing_path;
  if (typeof first === "string" && first) return first;
  const last = a.landing_path;
  if (typeof last === "string" && last) return last;
  return null;
}

/**
 * Kişinin funnel yolunu çözer. Dönen değer event `path`'i olarak yazılır.
 * @param suffix örn. "/randevu" veya "/satis" → "/vaka-hande/satis"
 */
export async function resolveFunnelPath(
  email: string,
  phone: string,
  suffix: string,
): Promise<string> {
  const fallback = `/fitsistem${suffix}`;
  if (!supabaseAdmin) return fallback;

  const cleanEmail = (email || "").toLowerCase().trim();
  // Telefon formatları tutarsız (+90, boşluk, tire, parantez) → son 9 haneyi, aralarda
  // joker bırakarak ara (kayıtta "(531) 024 57 74" gibi biçimli olabilir).
  const digits = (phone || "").replace(/\D/g, "");
  const tail = digits.length >= 9 ? digits.slice(-9) : "";
  if (!cleanEmail && !tail) return fallback;

  try {
    const filters: string[] = [];
    if (cleanEmail) filters.push(`email.eq."${cleanEmail.replace(/(["\\])/g, "\\$1")}"`);
    if (tail) filters.push(`phone.like.*${tail.split("").join("*")}*`);

    const { data, error } = await supabaseAdmin
      .from("leads")
      .select("attribution,created_at")
      .or(filters.join(","))
      .order("created_at", { ascending: true })
      .limit(20);
    if (error || !data?.length) return fallback;

    // Elle düzeltilmiş kayıt varsa o belirler (ilk dokunuştan önce gelir).
    const rows = data as LeadAttrRow[];
    const overridden = rows.find(
      (r) => typeof (r.attribution || {}).funnel_override === "string",
    );
    // İLK kaydın yolu esas alınır (ilk dokunuş); yolu olmayan kayıtlar atlanır.
    for (const row of overridden ? [overridden] : rows) {
      const path = landingPath(row);
      if (!path) continue;
      if (path === "/fitsistem-macfit-vaka" || path.startsWith("/fitsistem-macfit-vaka/")) return `/fitsistem-macfit-vaka${suffix}`;
      if (path === "/fitsistem-mentorluk" || path.startsWith("/fitsistem-mentorluk/")) return `/fitsistem-mentorluk${suffix}`;
      // /vaka-analizi = Vaka-Hande A/B testinin B varyantı → kendi funnel'ı.
      if (path === "/vaka-analizi" || path.startsWith("/vaka-analizi/")) return `/vaka-analizi${suffix}`;
      if (path.startsWith(VAKA_HANDE_PREFIX)) return `${VAKA_HANDE_PREFIX}${suffix}`;
      return fallback;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Randevunun hangi funnel'dan alındığını çözer: kişinin EN SON lead kaydı esas alınır
 * (randevu en son dokunuştan sonra alınır; eski bir funnel'daki ilk kayıt randevuyu
 * yanlış funnel'a yazıyordu). Elle `funnel_override` yine her şeyi ezer.
 * Kayıt yoksa path=null → çağıran varsayılana düşer.
 */
export async function resolveBookingTouch(
  email: string,
  phone: string,
): Promise<{ path: string | null; attribution: Record<string, string> | null }> {
  const none = { path: null, attribution: null };
  if (!supabaseAdmin) return none;
  const cleanEmail = (email || "").toLowerCase().trim();
  const digits = (phone || "").replace(/\D/g, "");
  const tail = digits.length >= 9 ? digits.slice(-9) : "";
  if (!cleanEmail && !tail) return none;
  try {
    const filters: string[] = [];
    if (cleanEmail) filters.push(`email.eq."${cleanEmail.replace(/(["\\])/g, "\\$1")}"`);
    if (tail) filters.push(`phone.like.*${tail.split("").join("*")}*`);
    const { data, error } = await supabaseAdmin
      .from("leads")
      .select("attribution,created_at")
      .or(filters.join(","))
      .order("created_at", { ascending: false })
      .limit(20);
    if (error || !data?.length) return none;
    const rows = data as LeadAttrRow[];
    const overridden = rows.find(
      (r) => typeof (r.attribution || {}).funnel_override === "string",
    );
    for (const row of overridden ? [overridden] : rows) {
      const a = (row.attribution || {}) as Record<string, unknown>;
      const ov = typeof a.funnel_override === "string" && a.funnel_override;
      const last = typeof a.landing_path === "string" && a.landing_path ? a.landing_path : null;
      const path = ov ? landingPath(row) : last || landingPath(row);
      if (!path) continue;
      return { path, attribution: row.attribution as Record<string, string> | null };
    }
    return none;
  } catch {
    return none;
  }
}

/** Kişinin İLK lead kaydındaki attribution'ı döndürür (first-touch kaynak).
 *  🔴 16 Eyl 2026: GHL sonuç webhook'u satış event'ini `attribution: null` ile
 *  yazıyordu → panelin kanal kırılımında her satış "organik" görünüyordu.
 *  Aynı lead aramasını tekrar kullanıyoruz; ekstra maliyeti yok. */
export async function resolveLeadAttribution(
  email: string,
  phone: string,
): Promise<Record<string, unknown> | null> {
  if (!supabaseAdmin) return null;
  const cleanEmail = (email || "").toLowerCase().trim();
  const digits = (phone || "").replace(/\D/g, "");
  const tail = digits.length >= 9 ? digits.slice(-9) : "";
  if (!cleanEmail && !tail) return null;
  try {
    const filters: string[] = [];
    if (cleanEmail) filters.push(`email.eq."${cleanEmail.replace(/(["\\])/g, "\\$1")}"`);
    if (tail) filters.push(`phone.like.*${tail.split("").join("*")}*`);
    const { data, error } = await supabaseAdmin
      .from("leads")
      .select("attribution,created_at")
      .or(filters.join(","))
      .order("created_at", { ascending: true })
      .limit(20);
    if (error || !data?.length) return null;
    for (const row of data as LeadAttrRow[]) {
      if (row.attribution && Object.keys(row.attribution).length) return row.attribution;
    }
    return null;
  } catch {
    return null;
  }
}
