import { BASVURU_SORULARI, MENTORLUK_SORULARI, type BasvuruCevaplar, type BasvuruSoru } from "@/lib/funnel";

// Başvuru cevaplarını SUNUCUDA doğrular: istemcinin gönderdiği anahtar/değere güvenilmez.
// Tanımsız anahtarlar atılır; seçmeli sorularda yalnız formdaki seçenekler kabul edilir
// (çoklu seçimde `enFazla` uygulanır); serbest metinden satır sonları temizlenir.
// Tanımsız ya da geçersiz cevap TÜM isteği düşürmez, yalnız o cevap atılır.

/** Kabul edilen funnel adları. Bilinmeyen değer ortak forma düşer. */
export function formTipi(funnel: unknown): "mentorluk" | "ortak" {
  return funnel === "fitsistem-mentorluk" ? "mentorluk" : "ortak";
}

export function soruListesi(tip: "mentorluk" | "ortak"): BasvuruSoru[] {
  return tip === "mentorluk" ? MENTORLUK_SORULARI : BASVURU_SORULARI;
}

const tekSatir = (v: string) => v.replace(/[\r\n\u2028\u2029]+/g, " ").trim();

export function dogrulaCevaplar(ham: unknown, sorular: BasvuruSoru[]): BasvuruCevaplar {
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) return {};
  const girdi = ham as Record<string, unknown>;
  const out: BasvuruCevaplar = {};
  for (const soru of sorular) {
    const v = girdi[soru.key];
    const izinli = new Set((soru.secenekler || []).map((o) => o.deger));
    if (soru.tip === "metin") {
      const t = typeof v === "string" ? tekSatir(v).slice(0, 700) : "";
      if (t) out[soru.key] = t;
    } else if (soru.tip === "coklu") {
      if (!Array.isArray(v)) continue;
      const liste = [...new Set(v.filter((x): x is string => typeof x === "string" && izinli.has(x)))];
      const sinirli = liste.slice(0, soru.enFazla || 8);
      if (sinirli.length) out[soru.key] = sinirli;
    } else if (typeof v === "string" && izinli.has(v)) {
      out[soru.key] = v;
    }
  }
  return out;
}
