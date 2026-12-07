"use client";

import { useState } from "react";
import type { DemoCell, DemoDim, FatigueAd, LeadQuality, QualityPerson, QualityRow } from "@/lib/vsl-panel";
import { median, twoProportionP, wilson, pctTxt, differsFrom, costRange } from "@/lib/panel-stats";
import { Explain, MIN_N, tl, pc, kisi } from "./MatrixShared";

const nameOf = (rows: QualityRow[], key: string) => rows.find((r) => r.key === key)?.label || key;
const fmtMin = (m: number | null) => {
  if (m == null) return "—";
  if (m < 60) return `${Math.round(m)} dk`;
  if (m < 1440) return `${(m / 60).toFixed(1).replace(".", ",")} sa`;
  return `${(m / 1440).toFixed(1).replace(".", ",")} gün`;
};
const th = "border-b border-[#e6e8ea] px-2 pb-2 text-right font-semibold text-gray-400";
const td = "border-b border-[#f0f2f5] px-2 py-2.5 text-right tabular-nums";

/* ───────── 1 · Reklam Kreatif Yorgunluğu ───────── */
type Fat = {
  ad: FatigueAd;
  days: number;
  ctrA: number | null;
  ctrB: number | null;
  cpmA: number | null;
  cpmB: number | null;
  p: number | null;
  cplA: number | null;
  cplB: number | null;
};
function fatigueOf(ad: FatigueAd): Fat {
  const d = ad.days.filter((x) => x.impressions > 0);
  const half = Math.floor(d.length / 2);
  const A = d.slice(0, half);
  const B = d.slice(d.length - half);
  const sum = (arr: typeof d, f: (x: (typeof d)[number]) => number) => arr.reduce((t, x) => t + f(x), 0);
  const ratio = (n: number, m: number) => (m ? n / m : null);
  const iA = sum(A, (x) => x.impressions);
  const iB = sum(B, (x) => x.impressions);
  const cA = sum(A, (x) => x.clicks);
  const cB = sum(B, (x) => x.clicks);
  const sA = sum(A, (x) => x.spend);
  const sB = sum(B, (x) => x.spend);
  const aA = sum(A, (x) => x.apps);
  const aB = sum(B, (x) => x.apps);
  return {
    ad,
    days: d.length,
    ctrA: ratio(cA, iA),
    ctrB: ratio(cB, iB),
    cpmA: iA ? (sA / iA) * 1000 : null,
    cpmB: iB ? (sB / iB) * 1000 : null,
    p: half >= 1 ? twoProportionP(cA, iA, cB, iB) : null,
    cplA: aA ? sA / aA : null,
    cplB: aB ? sB / aB : null,
  };
}
const chg = (a: number | null, b: number | null) => (a && b != null ? ((b - a) / a) * 100 : null);

function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const W = 120;
  const H = 32;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * W},${H - 3 - ((v - min) / span) * (H - 6)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-8 w-28">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function FatigueTab({ q }: { q: LeadQuality }) {
  const fs = q.fatigue.map(fatigueOf).filter((f) => f.days >= 1);
  const lines: string[] = [];
  const ready = fs.filter((f) => f.days >= 4);
  lines.push(
    ready.length
      ? `Kreatif yorgunluğu, aynı reklamı aynı kitleye gösterdikçe ilginin düşmesidir. Bunu reklamın dönemin ilk yarısı ile ikinci yarısını kıyaslayarak ölçüyorum: tık oranı düşüyor ve 1000 gösterim maliyeti (CPM) artıyorsa yorulma işaretidir. Tık oranındaki düşüş yalnız istatistiksel olarak anlamlıysa (p<0,05) "yorulma" diyorum, aksi halde günlük dalgalanma sayılır.`
      : `Yorgunluk için her reklamda en az 4 günlük veri gerekir. Şu an yeterli gün yok, o yüzden aşağıdaki sayılar yalnız eğilimdir.`,
  );
  for (const f of fs) {
    const ctrCh = chg(f.ctrA, f.ctrB);
    const cpmCh = chg(f.cpmA, f.cpmB);
    const sig = f.p != null && f.p < 0.05;
    const ctrFall = ctrCh != null && ctrCh < 0;
    const cpmUp = cpmCh != null && cpmCh > 0;
    let verdict: string;
    if (f.days < 4) verdict = `Sadece ${f.days} günlük veri var, yorgunluk için yetersiz.`;
    else if (sig && ctrFall && cpmUp) verdict = `Yorulma işareti var: tık oranı anlamlı şekilde düştü ve CPM arttı. Yeni bir kreatif hazırlamayı ya da bu reklamı dinlendirmeyi düşünün.`;
    else if (sig && ctrFall) verdict = `Tık oranı anlamlı şekilde düşmüş ama CPM artmamış. Kitle ilgisi azalıyor olabilir, birkaç gün daha izleyin.`;
    else if (sig && !ctrFall) verdict = `Tık oranı anlamlı şekilde artmış, reklam ısınıyor. Yorulma yok.`;
    else verdict = `Tık oranındaki değişim istatistiksel olarak anlamlı değil, günlük dalgalanma sayılır. Yorulma kanıtı yok.`;
    lines.push(
      `${f.ad.label} — ${f.days} gün. Tık oranı ${f.ctrA != null ? `%${(f.ctrA * 100).toFixed(2).replace(".", ",")}` : "—"} → ${f.ctrB != null ? `%${(f.ctrB * 100).toFixed(2).replace(".", ",")}` : "—"}${ctrCh != null ? ` (${ctrCh >= 0 ? "+" : ""}${ctrCh.toFixed(0)}%)` : ""}, CPM ${tl(f.cpmA)} → ${tl(f.cpmB)}${cpmCh != null ? ` (${cpmCh >= 0 ? "+" : ""}${cpmCh.toFixed(0)}%)` : ""}. ${verdict}`,
    );
  }
  return (
    <div>
      <Explain
        title="Reklam Kreatif Yorgunluğu"
        lines={lines}
        caveat="Elimizdeki günlük Meta verisi kısa bir dönemi kapsıyor. Yorgunluk genelde 1–3 haftada belli olur; bu ekran veri biriktikçe güvenilir hale gelir. Sıklık (frequency) Meta raporunda ayrı bir sütun olarak yok, o yüzden CPM ve tık oranından dolaylı okuyoruz."
        formula={[
          "Dönemin günleri ikiye bölünür: ilk yarı (A) ve son yarı (B). Gün sayısı tekse ortadaki gün dışarıda kalır.",
          "Tık oranı = bağlantı tıklaması ÷ gösterim, her yarıda toplamlardan hesaplanır (günlük oranların ortalaması değil, büyük günler doğru ağırlık alır).",
          "CPM = harcama ÷ gösterim × 1000, yine toplamlardan.",
          "Anlamlılık: A ve B tık oranları iki oran z-testi ile karşılaştırılır (p<0,05 anlamlı). Küçük bir düşüş çok gösterimde bile anlamlı çıkabilir; yön ve büyüklüğe birlikte bakın.",
          "Başvuru başı maliyetteki değişim burada hüküm için kullanılmaz: günlük başvuru sayıları çok küçük ve gürültülüdür, yalnızca bilgi olarak gösterilir.",
        ]}
      />
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[820px] border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr>
              <th className="border-b border-[#e6e8ea] pb-2 pr-3 font-semibold text-gray-400">Reklam</th>
              <th className={th}>Gün</th>
              <th className={th}>Tık oranı (ilk → son)</th>
              <th className={th}>Anlamlılık</th>
              <th className={th}>CPM (ilk → son)</th>
              <th className={th}>Başvuru başı (ilk → son)</th>
              <th className={th}>Günlük tık oranı</th>
            </tr>
          </thead>
          <tbody>
            {fs.map((f) => (
              <tr key={f.ad.key}>
                <td className="max-w-[220px] break-words border-b border-[#f0f2f5] py-2.5 pr-3 font-semibold">{f.ad.label}</td>
                <td className={td}>{f.days}</td>
                <td className={td}>
                  {f.ctrA != null ? `%${(f.ctrA * 100).toFixed(2).replace(".", ",")}` : "—"} → {f.ctrB != null ? `%${(f.ctrB * 100).toFixed(2).replace(".", ",")}` : "—"}
                </td>
                <td className={td}>{f.p == null ? "—" : f.p < 0.05 ? <b className="text-[#0d204d]">anlamlı (p={f.p.toFixed(3).replace(".", ",")})</b> : <span className="text-gray-400">anlamsız (p={f.p.toFixed(2).replace(".", ",")})</span>}</td>
                <td className={td}>{tl(f.cpmA)} → {tl(f.cpmB)}</td>
                <td className={td}>{tl(f.cplA)} → {tl(f.cplB)}</td>
                <td className={`${td} text-left`}>
                  <Spark values={f.ad.days.filter((d) => d.impressions > 0).map((d) => d.clicks / d.impressions)} color="#2f6fed" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────── 2 · Randevuya Katılım Matrisi ───────── */
const APPT: { key: string; label: string; bar: string }[] = [
  { key: "geldi", label: "Geldi", bar: "bg-green-600" },
  { key: "gelmedi", label: "Gelmedi", bar: "bg-red-400" },
  { key: "bekliyor", label: "Randevusu yaklaşıyor", bar: "bg-[#9fb3d9]" },
  { key: "isaretsiz", label: "Geçti, işaretlenmemiş", bar: "bg-amber-300" },
  { key: "iptal", label: "İptal etti", bar: "bg-slate-400" },
  { key: "yok", label: "Randevu almadı", bar: "bg-gray-200" },
];

export function AttendanceTab({ q }: { q: LeadQuality }) {
  const by = new Map<string, QualityPerson[]>();
  for (const p of q.people) by.set(p.adKey, [...(by.get(p.adKey) || []), p]);
  const rows = q.rows.map((r) => ({ r, ppl: by.get(r.key) || [] }));
  const cnt = (ppl: QualityPerson[], k: string) => ppl.filter((p) => p.appt === k).length;
  const all = q.people;
  const geldiAll = cnt(all, "geldi");
  const gelmediAll = cnt(all, "gelmedi");
  const bookedAll = all.filter((p) => p.appt !== "yok").length;
  const refShow = geldiAll + gelmediAll ? geldiAll / (geldiAll + gelmediAll) : null;
  const lines: string[] = [];
  lines.push(
    `Kısaca: ${all.length} başvurunun ${bookedAll}'i (${pc(bookedAll, all.length)}) randevu aldı. Sonucu belli olan randevulardan ${geldiAll} kişi geldi, ${gelmediAll} kişi gelmedi${refShow != null ? ` (gelme oranı ${pctTxt(refShow)})` : ""}. ${cnt(all, "bekliyor")} randevu yaklaşıyor, ${cnt(all, "isaretsiz")} randevu geçti ama GHL'de işaretlenmemiş; bu ikisi oranı etkilemez ama işaretlenmeyenler hesabı eksik bırakır.`,
  );
  for (const { r, ppl } of rows) {
    const g = cnt(ppl, "geldi");
    const n = cnt(ppl, "gelmedi");
    const booked = ppl.filter((p) => p.appt !== "yok").length;
    const w = wilson(g, g + n);
    let v = "";
    if (g + n === 0) v = "Henüz sonucu belli olan randevu yok.";
    else if (g + n < MIN_N) v = `Sonucu belli sadece ${g + n} randevu var, gelme oranı için yorum yapılamaz.`;
    else if (w && refShow != null && w.lo > refShow) v = "Gelme oranı ortalamadan güvenilir şekilde yüksek.";
    else if (w && refShow != null && w.hi < refShow) v = "Gelme oranı ortalamadan güvenilir şekilde düşük. Bu reklam randevu alıp gelmeyen kişi getiriyor olabilir.";
    else v = "Gelme oranı ortalamadan belirgin farklı değil.";
    lines.push(`${r.label} — ${r.applications} başvurunun ${booked}'i randevu aldı (${pc(booked, r.applications)}); sonucu belli ${g + n} randevuda ${g} geldi, ${n} gelmedi${w ? ` (aralık ${pctTxt(w.lo)}–${pctTxt(w.hi)})` : ""}. ${v}`);
  }
  return (
    <div>
      <Explain
        title="Randevuya Katılım Matrisi"
        lines={lines}
        formula={[
          "Her başvuran kişi, GHL fırsatındaki kişi numarası üzerinden GHL takvimindeki randevusuyla eşleşir.",
          "Durumlar: Geldi / Gelmedi (GHL'de sizin işaretlediğiniz), Yaklaşıyor (saati gelecekte), Geçti ama işaretlenmemiş, İptal, Randevu almadı.",
          "Randevu alma oranı = randevu alan ÷ başvuran. Gelme oranı = Geldi ÷ (Geldi + Gelmedi); yaklaşan, işaretlenmemiş ve iptaller paydaya girmez.",
          "Parantezdeki aralık Wilson %95 güven aralığıdır. Aralık, tüm reklamların ortalama gelme oranını dışarıda bırakıyorsa \"güvenilir fark\" denir.",
          `${MIN_N}'ten az sonuçlanmış randevuda gelme oranı için yorum yapılmaz.`,
        ]}
        caveat={cnt(all, "isaretsiz") ? `${cnt(all, "isaretsiz")} randevu geçmiş ama GHL'de "geldi/gelmedi" işaretlenmemiş. İşaretlerseniz bu tablo kendiliğinden güncellenir.` : undefined}
      />
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-gray-500">
        {APPT.map((a) => (
          <span key={a.key} className="flex items-center gap-1.5">
            <i className={`inline-block h-2.5 w-2.5 rounded-sm ${a.bar}`} />
            {a.label}
          </span>
        ))}
      </div>
      <div className="mt-4 space-y-3">
        {rows.map(({ r, ppl }) => (
          <div key={r.key} className="rounded-xl border border-[#e6e8ea] bg-[#fafbfc] p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="min-w-0 break-words text-sm font-bold">{r.label}</h4>
              <span className="text-xs text-gray-500">{kisi(r.applications)}</span>
            </div>
            <div className="mt-2 flex h-6 overflow-hidden rounded-md bg-[#eef0f4]">
              {APPT.map((a) => {
                const n = cnt(ppl, a.key);
                if (!n) return null;
                return (
                  <div key={a.key} className={`flex items-center justify-center text-[11px] font-bold ${a.bar} ${a.key === "yok" ? "text-gray-500" : "text-white"}`} style={{ width: `${(n / Math.max(1, ppl.length)) * 100}%` }} title={`${a.label}: ${n}`}>
                    {n}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────── 3 · Hızlı Geri Dönüş Matrisi ───────── */
const BUCKETS = [
  { key: "b1", label: "İlk 1 saat", max: 60 },
  { key: "b2", label: "1–6 saat", max: 360 },
  { key: "b3", label: "6–24 saat", max: 1440 },
  { key: "b4", label: "1–3 gün", max: 4320 },
  { key: "b5", label: "3 günden fazla", max: Infinity },
];
const SAATLER = [
  { key: "gece", label: "Gece (00–06)", test: (h: number) => h < 6 },
  { key: "sabah", label: "Sabah (06–12)", test: (h: number) => h >= 6 && h < 12 },
  { key: "ogle", label: "Öğleden sonra (12–18)", test: (h: number) => h >= 12 && h < 18 },
  { key: "aksam", label: "Akşam (18–24)", test: (h: number) => h >= 18 },
];

export function SpeedTab({ q }: { q: LeadQuality }) {
  const ppl = q.people;
  const booked = ppl.filter((p) => p.toBookingMin != null);
  const med = median(booked.map((p) => p.toBookingMin as number));
  const kaliteli = (p: QualityPerson) => p.group === "won" || p.group === "hot";
  const bucketOf = (m: number) => BUCKETS.find((b) => m <= b.max)!;
  const fc = ppl.filter((p) => p.firstContactMin != null);
  const fcMed = median(fc.map((p) => p.firstContactMin as number));
  const FC_B = [
    { key: "f1", label: "15 dk içinde", max: 15 },
    { key: "f2", label: "15 dk – 1 saat", max: 60 },
    { key: "f3", label: "1–6 saat", max: 360 },
    { key: "f4", label: "6–24 saat", max: 1440 },
    { key: "f5", label: "24 saatten fazla", max: Infinity },
  ];
  const fcRows = FC_B.map((b, i) => {
    const lo = i ? FC_B[i - 1].max : -1;
    const list = fc.filter((p) => (p.firstContactMin as number) > lo && (p.firstContactMin as number) <= b.max);
    const booked = list.filter((p) => p.appt !== "yok").length;
    const geldi = list.filter((p) => p.appt === "geldi").length;
    const sonuc = list.filter((p) => p.appt === "geldi" || p.appt === "gelmedi").length;
    return { b, n: list.length, booked, geldi, sonuc, w: wilson(booked, list.length) };
  }).filter((x) => x.n);
  const lines: string[] = [];
  if (!fc.length) lines.push(`Gerçek ilk temas süresi için GHL'deki "İlk Temas Saati" alanı henüz hiçbir kişide dolu değil. Alan hazır: bir kişiye ilk ulaştığınızda \`ilk-temas\` etiketini atın, workflow saati yazsın; bu bölüm kendiliğinden dolacak.`);
  else {
    lines.push(`Gerçek ilk temas: ${fc.length} kişiye ilk ulaşma saati kayıtlı. Başvurudan ilk temasa medyan süre ${fmtMin(fcMed)}.`);
    if (fc.length < MIN_N) lines.push(`Kayıtlı kişi sayısı ${MIN_N}'ten az; hız ile randevu alma arasındaki ilişki için yorum yapmıyorum.`);
    else {
      const hizli = fc.filter((p) => (p.firstContactMin as number) <= 60);
      const yavas = fc.filter((p) => (p.firstContactMin as number) > 60);
      if (hizli.length >= 2 && yavas.length >= 2) {
        const bh = hizli.filter((p) => p.appt !== "yok").length;
        const by2 = yavas.filter((p) => p.appt !== "yok").length;
        const wh = wilson(bh, hizli.length)!;
        const wy = wilson(by2, yavas.length)!;
        const ayrik = wh.lo > wy.hi || wy.lo > wh.hi;
        lines.push(`İlk saatte aranan ${hizli.length} kişiden ${bh}'i (${pctTxt(wh.p)}) randevu aldı; daha geç aranan ${yavas.length} kişiden ${by2}'i (${pctTxt(wy.p)}). ${ayrik ? "Aralıklar ayrışıyor, fark güvenilir." : "Aralıklar birbirine karışıyor, fark güvenilir değil (tesadüf olabilir)."}`);
      }
    }
  }
  lines.push(
    `Randevu alma hızı (kişinin başvurduktan sonra ne kadar çabuk randevu aldığı): ${booked.length} kişi randevu almış; medyan süre ${fmtMin(med)}. Bu sizin aramanızın hızı değildir, kişinin kendi hızıdır.`,
  );
  if (booked.length >= 3 && booked.every((p) => (p.toBookingMin as number) <= 60)) {
    lines.push(`Önemli: randevu alan herkes başvurudan sonraki ilk saat içinde randevu almış. Başvuru formu kişiyi doğrudan takvime yönlendirdiği için bu hız ölçüsü reklamları ya da kişileri ayırt etmiyor; hız dilimi tablosu şimdilik tek satırdan ibaret. Asıl anlamlı hız, sizin ilk temasınızdır (yukarıdaki "Gerçek ilk temas" satırları).`);
  }
  // hız dilimi × sonuç
  const bRows = BUCKETS.map((b) => {
    const list = booked.filter((p) => bucketOf(p.toBookingMin as number).key === b.key);
    const g = list.filter((p) => p.appt === "geldi").length;
    const n = list.filter((p) => p.appt === "gelmedi").length;
    return { b, list, g, n, k: list.filter(kaliteli).length };
  }).filter((x) => x.list.length);
  const sonuclu = booked.filter((p) => p.appt === "geldi" || p.appt === "gelmedi");
  if (sonuclu.length < MIN_N) lines.push(`Randevusu sonuçlanmış kişi sayısı ${sonuclu.length}. Hızlı randevu alanların daha çok gelip gelmediğini söylemek için henüz çok az.`);
  else {
    const hizli = sonuclu.filter((p) => (p.toBookingMin as number) <= 360);
    const yavas = sonuclu.filter((p) => (p.toBookingMin as number) > 360);
    const gh = hizli.filter((p) => p.appt === "geldi").length;
    const gy = yavas.filter((p) => p.appt === "geldi").length;
    if (hizli.length >= 2 && yavas.length >= 2) {
      const wh = wilson(gh, hizli.length)!;
      const wy = wilson(gy, yavas.length)!;
      const ayrik = wh.lo > wy.hi || wy.lo > wh.hi;
      lines.push(`İlk 6 saatte randevu alanların ${gh}/${hizli.length}'i (${pctTxt(wh.p)}) geldi; daha geç alanların ${gy}/${yavas.length}'i (${pctTxt(wy.p)}). ${ayrik ? "Aralıklar ayrışıyor, fark güvenilir." : "Aralıklar birbirine karışıyor, fark güvenilir değil (tesadüf olabilir)."}`);
    }
  }
  // reklam bazında medyan hız
  const by = new Map<string, number[]>();
  for (const p of booked) by.set(p.adKey, [...(by.get(p.adKey) || []), p.toBookingMin as number]);
  const adSpeed = q.rows
    .map((r) => ({ r, m: median(by.get(r.key) || []), n: (by.get(r.key) || []).length }))
    .filter((x) => x.n > 0);
  for (const x of adSpeed) lines.push(`${x.r.label} — randevu alan ${x.n} kişinin medyan hızı ${fmtMin(x.m)}${x.n < MIN_N ? " (az veri)" : ""}.`);
  // saat dilimi
  const sRows = SAATLER.map((s) => {
    const list = ppl.filter((p) => s.test(p.createdHour));
    const b = list.filter((p) => p.appt !== "yok").length;
    return { s, n: list.length, b };
  }).filter((x) => x.n);
  const topSaat = [...sRows].filter((x) => x.n >= 3).sort((a, b) => b.b / b.n - a.b / a.n)[0];
  if (topSaat) lines.push(`Başvuru saatine bakınca: ${topSaat.s.label} başvuranlar en çok randevu alıyor (${topSaat.b}/${topSaat.n}, ${pc(topSaat.b, topSaat.n)}). Kişi sayıları küçük, bunu kesin kural saymayın.`);
  return (
    <div>
      <Explain
        title="Hızlı Geri Dönüş Matrisi"
        lines={lines}
        caveat={
          fc.length ? undefined : <>
            <b>Ölçemediğimiz kısım:</b> GHL&apos;de yalnız otomatik e-postalar ve sistem kayıtları var; sizin yaptığınız aramalar ve WhatsApp mesajları kayıtlı değil. Bu yüzden &quot;başvurudan ilk aramaya kadar geçen süre&quot; hesaplanamıyor ve tahmin etmiyorum. Bunu ölçmek için GHL&apos;de bir kişiye ilk ulaştığınızda fırsatı &quot;İlk temas yapıldı&quot; gibi bir aşamaya (ya da etikete) almanız yeterli; panel o zaman saatini okuyup gerçek geri dönüş süresini hesaplar.
          </>
        }
        formula={[
          "Başvuru anı: formun gönderildiği saat (Türkiye saati). Randevu alma anı: GHL takvimindeki randevunun oluşturulma saati.",
          "Hız = randevu alma anı − başvuru anı (dakika). Medyan kullanılır; birkaç çok uzun bekleyen ortalamayı bozmaz.",
          "Hız dilimleri: ilk 1 saat · 1–6 saat · 6–24 saat · 1–3 gün · 3 günden fazla. Her dilimde kişi sayısı, gelme sonucu ve kaliteli oranı gösterilir.",
          "Gelme oranı yalnız sonucu belli randevulardan hesaplanır (Geldi ÷ (Geldi + Gelmedi)). Dilimler arası kıyasta Wilson %95 aralıkları ayrışıyorsa fark güvenilir sayılır.",
          "Başvuru saati dilimi: gece, sabah, öğleden sonra, akşam. Randevu oranı = o saatte başvuranlardan randevu alan ÷ o saatte başvuran.",
        ]}
      />
      {fcRows.length > 0 && (
        <div className="mt-2 overflow-x-auto">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Gerçek ilk temas hızı × randevu</h4>
          <table className="w-full min-w-[460px] border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr>
                <th className="border-b border-[#e6e8ea] pb-2 pr-2 font-semibold text-gray-400">İlk temas</th>
                <th className={th}>Kişi</th>
                <th className={th}>Randevu aldı</th>
                <th className={th}>Oran (aralık)</th>
                <th className={th}>Geldi</th>
              </tr>
            </thead>
            <tbody>
              {fcRows.map((x) => (
                <tr key={x.b.key}>
                  <td className="border-b border-[#f0f2f5] py-2.5 pr-2 font-semibold">{x.b.label}</td>
                  <td className={td}>{x.n}</td>
                  <td className={td}>{x.booked || "—"}</td>
                  <td className={td}>{pc(x.booked, x.n)}{x.w && x.n >= MIN_N ? <span className="ml-1 text-[10px] text-gray-400">({pctTxt(x.w.lo)}–{pctTxt(x.w.hi)})</span> : <span className="ml-1 text-[10px] text-amber-600">az veri</span>}</td>
                  <td className={td}>{x.sonuc ? `${x.geldi}/${x.sonuc}` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-2 grid gap-5 lg:grid-cols-2">
        <div className="overflow-x-auto">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Randevu alma hızı × sonuç</h4>
          <table className="w-full min-w-[420px] border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr>
                <th className="border-b border-[#e6e8ea] pb-2 pr-2 font-semibold text-gray-400">Hız</th>
                <th className={th}>Kişi</th>
                <th className={th}>Geldi</th>
                <th className={th}>Gelmedi</th>
                <th className={th}>Kaliteli</th>
              </tr>
            </thead>
            <tbody>
              {bRows.length ? (
                bRows.map(({ b, list, g, n, k }) => (
                  <tr key={b.key}>
                    <td className="border-b border-[#f0f2f5] py-2.5 pr-2 font-semibold">{b.label}</td>
                    <td className={td}>{list.length}</td>
                    <td className={td}>{g || "—"}</td>
                    <td className={td}>{n || "—"}</td>
                    <td className={td}>{k || "—"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-3 text-gray-400">Randevu alan kişi yok.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto">
          <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Başvuru saati × randevu alma</h4>
          <table className="w-full min-w-[360px] border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr>
                <th className="border-b border-[#e6e8ea] pb-2 pr-2 font-semibold text-gray-400">Saat</th>
                <th className={th}>Başvuru</th>
                <th className={th}>Randevu aldı</th>
                <th className={th}>Oran</th>
              </tr>
            </thead>
            <tbody>
              {sRows.map(({ s, n, b }) => (
                <tr key={s.key}>
                  <td className="border-b border-[#f0f2f5] py-2.5 pr-2 font-semibold">{s.label}</td>
                  <td className={td}>{n}</td>
                  <td className={td}>{b || "—"}</td>
                  <td className={td}>{pc(b, n)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="mt-5 overflow-x-auto">
        <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Reklam × randevu alma hızı (medyan)</h4>
        <table className="w-full min-w-[420px] border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr>
              <th className="border-b border-[#e6e8ea] pb-2 pr-2 font-semibold text-gray-400">Reklam</th>
              <th className={th}>Randevu alan</th>
              <th className={th}>Medyan hız</th>
            </tr>
          </thead>
          <tbody>
            {adSpeed.map((x) => (
              <tr key={x.r.key}>
                <td className="border-b border-[#f0f2f5] py-2.5 pr-2 font-semibold">{x.r.label}</td>
                <td className={td}>{x.n}</td>
                <td className={td}>{fmtMin(x.m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────── 4 · Kayıp Matrisi ───────── */
export function LossTab({ q }: { q: LeadQuality }) {
  const lost = q.people.filter((p) => p.lost || p.group === "cold");
  const reasons = [...new Set(lost.map((p) => p.lostReason).filter((x): x is string => Boolean(x)))];
  const cols = [...reasons, "Neden girilmemiş"];
  const reasonOf = (p: QualityPerson) => p.lostReason || "Neden girilmemiş";
  const withReason = lost.filter((p) => p.lostReason).length;
  const lines: string[] = [];
  lines.push(
    `Kısaca: ${q.people.length} başvurudan ${lost.length} kişi kayıp sayılıyor (Kaybedildi, İlgisiz ya da Ulaşılamadı). Bunların yalnız ${withReason}'inde GHL'de "kayıp nedeni" seçilmiş. ${withReason < lost.length ? "Neden girilmeyenler olduğu için nedenlere göre bir yorum yapılamıyor; bu matris siz neden girdikçe dolacak." : ""}`,
  );
  const stageCount = (st: string) => lost.filter((p) => p.stage === st).length;
  lines.push(`Aşamaya göre: ${stageCount("Kaybedildi")} kişi Kaybedildi (görüşüldü, olmadı), ${stageCount("İlgisiz")} kişi İlgisiz (hizmeti yanlış anlamış ya da uygun değil), ${stageCount("Ulaşılamadı")} kişi Ulaşılamadı.`);
  for (const r of reasons) {
    const n = lost.filter((p) => p.lostReason === r).length;
    lines.push(`"${r}" nedeni ${n} kişide girilmiş.`);
  }
  // reklam bazında kayıp tipi
  const by = new Map<string, QualityPerson[]>();
  for (const p of q.people) by.set(p.adKey, [...(by.get(p.adKey) || []), p]);
  for (const r of q.rows) {
    const ppl = by.get(r.key) || [];
    const l = ppl.filter((p) => p.lost || p.group === "cold").length;
    if (!ppl.length) continue;
    lines.push(`${r.label} — ${ppl.length} başvurunun ${l}'i kayıp (${pc(l, ppl.length)})${ppl.length < MIN_N ? "; az veri, kesin yorum yok" : ""}.`);
  }
  return (
    <div>
      <Explain
        title="Kayıp Matrisi"
        lines={lines}
        caveat={withReason < lost.length ? "Kayıp nedenini görmek için GHL'de fırsatı Kaybedildi/Kayıp yaparken \"kayıp nedeni\" alanını seçmeniz gerekiyor (örneğin Fiyat yüksek geldi, Zamanlama, Yanlış kitle). Ne kadar çok doldurulursa bu matris o kadar anlamlı olur." : undefined}
        formula={[
          "Kayıp = CRM aşaması Kaybedildi, İlgisiz ya da Ulaşılamadı olan veya GHL'de durumu \"lost\" olan kişi.",
          "Kayıp nedeni: GHL'de fırsat kapatılırken seçilen \"kayıp nedeni\" alanı. Seçilmemişse \"Neden girilmemiş\" yazılır; neden tahmin edilmez.",
          "Reklam bazında kayıp oranı = kayıp kişi ÷ o reklamdan gelen başvuru.",
          `${MIN_N}'ten az başvurusu olan reklamda oran için yorum yapılmaz.`,
        ]}
      />
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr>
              <th className="border-b border-[#e6e8ea] pb-2 pr-2 font-semibold text-gray-400">Reklam</th>
              <th className={th}>Başvuru</th>
              <th className={th}>Kayıp</th>
              {cols.map((c) => (
                <th key={c} className={th}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {q.rows.map((r) => {
              const ppl = by.get(r.key) || [];
              const l = ppl.filter((p) => p.lost || p.group === "cold");
              return (
                <tr key={r.key}>
                  <td className="border-b border-[#f0f2f5] py-2.5 pr-2 font-semibold">{r.label}</td>
                  <td className={td}>{ppl.length}</td>
                  <td className={td}>{l.length || "—"}</td>
                  {cols.map((c) => {
                    const n = l.filter((p) => reasonOf(p) === c).length;
                    return <td key={c} className={td}>{n || "—"}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────── 5 · Demografi Matrisi ───────── */
const DIMS: { key: DemoDim; label: string; hint: string }[] = [
  { key: "age", label: "Yaş", hint: "yaş aralığı" },
  { key: "gender", label: "Cinsiyet", hint: "cinsiyet" },
  { key: "placement", label: "Reklam alanı", hint: "reklam alanı" },
  { key: "region", label: "Bölge", hint: "il" },
];
const GENDER: Record<string, string> = { male: "Erkek", female: "Kadın", unknown: "Bilinmiyor" };
const labelOf = (dim: DemoDim, v: string) => (dim === "gender" ? GENDER[v] || v : dim === "region" ? v.replace(/ Province$/, "") : v);

export function DemoTab({ q }: { q: LeadQuality }) {
  const demo = q.demo;
  const [dim, setDim] = useState<DemoDim>("age");
  const [setName, setSetName] = useState<string>("all");
  if (!demo) return <p className="text-sm text-gray-400">Demografi verisi henüz yüklenmedi.</p>;
  const cells: DemoCell[] = setName === "all" ? demo.all[dim] : demo.sets.find((x) => x.name === setName)?.dims[dim] || [];
  const tot = cells.reduce((t, c) => ({ spend: t.spend + c.spend, impressions: t.impressions + c.impressions, clicks: t.clicks + c.clicks, leads: t.leads + c.leads, views: t.views + c.views }), { spend: 0, impressions: 0, clicks: 0, leads: 0, views: 0 });
  const refCtr = tot.impressions ? tot.clicks / tot.impressions : 0;
  const refCpl = tot.leads ? tot.spend / tot.leads : null;
  const hasLeads = tot.leads > 0;
  const hasViews = tot.views > 0;
  const sorted = [...cells].sort((a, b) => b.spend - a.spend);
  const shown = dim === "region" ? sorted.slice(0, 10) : sorted;
  const hidden = sorted.length - shown.length;
  const info = shown.map((c) => {
    const ctrCi = wilson(c.clicks, c.impressions);
    const ctrDiff = differsFrom(c.clicks, c.impressions, refCtr);
    const cr = hasLeads ? costRange(c.spend, c.leads) : null;
    const cheap = cr && refCpl != null ? (refCpl < cr.lo ? "pahalı" : refCpl > cr.hi ? "ucuz" : "belirsiz") : "belirsiz";
    return { c, ctrCi, ctrDiff, cr, cheap };
  });
  const dl = DIMS.find((d) => d.key === dim)!;
  const lines: string[] = [];
  lines.push(
    `Bu ekran, Meta'nın sunduğu ${dl.hint} kırılımını gösterir (${setName === "all" ? "tüm reklamlar" : setName}, ${demo.period.replace(" sonrası", "")} ve sonrası). Önemli: Meta kırılımı yalnız reklam tarafını bilir (harcama, tık, Meta'nın saydığı başvuru). Hangi yaşın ya da şehrin satışa dönüştüğünü bilemeyiz, çünkü başvuran kişinin yaşı ya da şehri CRM'e bağlı değil. Bu yüzden buradaki hüküm "kime ucuza ulaşıyoruz ve kim tıklıyor" ile sınırlıdır; "kim satın alıyor" sorusuna cevap vermez.`,
  );
  if (!hasLeads) lines.push(`Bu kırılımda Meta başvuru sayısı vermiyor (bölge verisinde böyle). Bunun yerine sayfa görüntüleme ve görüntüleme başı maliyete bakıyorum; bu bir başvuru değil, sayfaya gelen kişi sayısıdır, o yüzden "başvuru ucuz" diye okumayın.`);
  for (const { c, ctrDiff, cr, cheap } of info.slice(0, 8)) {
    const l = labelOf(dim, c.label);
    const parts: string[] = [`${tl(c.spend)} harcandı, ${c.impressions.toLocaleString("tr-TR")} gösterim`];
    parts.push(`tık oranı ${pctTxt(c.impressions ? c.clicks / c.impressions : 0)} (${ctrDiff === "higher" ? "ortalamadan güvenilir şekilde yüksek" : ctrDiff === "lower" ? "ortalamadan güvenilir şekilde düşük" : "ortalamadan belirgin farklı değil"})`);
    if (hasLeads) parts.push(c.leads < MIN_N ? `${c.leads} başvuru, maliyet için az veri` : `${c.leads} başvuru, başvuru başı ${tl(c.spend / c.leads)}${cr ? ` (aralık ${tl(cr.lo)}–${tl(cr.hi)})` : ""}${cheap === "belirsiz" ? ", ortalamadan belirgin farklı değil" : cheap === "ucuz" ? ", belirgin ucuz" : ", belirgin pahalı"}`);
    lines.push(`${l} — ${parts.join("; ")}.`);
  }
  const pop = sorted.length ? sorted[0] : null;
  if (pop && tot.spend) lines.push(`Harcamanın en büyük payı ${labelOf(dim, pop.label)}'a gidiyor (%${Math.round((pop.spend / tot.spend) * 100)}). Meta bütçeyi kendi dağıtır; burada bir seçim yapmıyoruz, yalnız dağılımı görüyoruz.`);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {DIMS.map((d) => (
            <button key={d.key} type="button" onClick={() => setDim(d.key)} className={`rounded-full border px-3 py-1 font-semibold ${dim === d.key ? "border-[#0d204d] bg-[#0d204d] text-white" : "border-[#e6e8ea] bg-white text-gray-500"}`}>
              {d.label}
            </button>
          ))}
        </div>
        <select value={setName} onChange={(e) => setSetName(e.target.value)} className="rounded-lg border border-[#e6e8ea] bg-white px-2 py-1 text-xs font-semibold text-gray-600">
          <option value="all">Tüm reklamlar</option>
          {demo.sets.map((x) => (
            <option key={x.name} value={x.name}>{x.name}</option>
          ))}
        </select>
      </div>
      <div className="mt-3">
        <Explain
          title="Demografi Matrisi"
          lines={lines}
          caveat="Kırılım reklam (kreatif) düzeyinde Meta verisidir. Toplam başvuru sayısı 20 civarı olduğu için yaş ve şehir bazında başvuru maliyeti çoğunlukla 'az veri'dir. Tık oranı çok daha çok gösterimle hesaplandığı için daha güvenilirdir."
          formula={[
            "Kaynak: Ads Manager kırılım dışa aktarımı (yaş, cinsiyet, platform ve reklam alanı, bölge), reklam düzeyinde. Harcama, gösterim, bağlantı tıklaması ve Meta başvuru (Sonuçlar) toplanır.",
            "Tık oranı = bağlantı tıklaması ÷ gösterim; Wilson %95 aralığı ortalamayı dışarıda bırakıyorsa \"güvenilir fark\" denir.",
            `Başvuru başı maliyet = harcama ÷ Meta başvuru; Poisson belirsizliği (±1,96·√n) ortalamayı dışarıda bırakıyorsa \"belirgin\" denir. ${MIN_N}'ten az başvuruda maliyet yorumu yapılmaz.`,
            "Ortalama = seçili kırılımdaki tüm hücrelerin toplamı (havuzlanmış oran). Eşik uydurulmadı.",
            "Bölge listesi harcamaya göre ilk 10 ile sınırlıdır.",
          ]}
        />
      </div>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr>
              <th className="border-b border-[#e6e8ea] pb-2 pr-3 font-semibold text-gray-400">{dl.label}</th>
              <th className={th}>Harcama</th>
              <th className={th}>Pay</th>
              <th className={th}>Gösterim</th>
              <th className={th}>Tık oranı</th>
              <th className={th}>Başvuru</th>
              <th className={th}>Başvuru başı</th>
              {hasViews && <th className={th}>Sayfa görüntüleme</th>}
              {hasViews && <th className={th}>Görüntüleme başı</th>}
            </tr>
          </thead>
          <tbody>
            {info.map(({ c, ctrCi, ctrDiff, cr }) => (
              <tr key={c.label}>
                <td className="border-b border-[#f0f2f5] py-2.5 pr-3 font-semibold">{labelOf(dim, c.label)}</td>
                <td className={td}>{tl(c.spend)}</td>
                <td className={td}>{pc(c.spend, tot.spend)}</td>
                <td className={td}>{c.impressions.toLocaleString("tr-TR")}</td>
                <td className={td}>
                  <span className={ctrDiff === "higher" ? "font-bold text-green-700" : ctrDiff === "lower" ? "font-bold text-red-600" : ""}>{pctTxt(c.impressions ? c.clicks / c.impressions : 0)}</span>
                  {ctrCi && <span className="ml-1 text-[10px] text-gray-400">({pctTxt(ctrCi.lo)}–{pctTxt(ctrCi.hi)})</span>}
                </td>
                <td className={td}>{hasLeads ? c.leads || "—" : "—"}</td>
                <td className={td}>
                  {hasLeads && c.leads ? tl(c.spend / c.leads) : "—"}
                  {cr && c.leads >= MIN_N && <span className="ml-1 text-[10px] text-gray-400">({tl(cr.lo)}–{tl(cr.hi)})</span>}
                  {hasLeads && c.leads > 0 && c.leads < MIN_N && <span className="ml-1 text-[10px] text-amber-600">az veri</span>}
                </td>
                {hasViews && <td className={td}>{c.views || "—"}</td>}
                {hasViews && <td className={td}>{c.views ? tl(c.spend / c.views) : "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {hidden > 0 && <p className="mt-2 text-[11px] text-gray-400">+{hidden} küçük hücre gösterilmiyor.</p>}
      </div>
    </div>
  );
}
