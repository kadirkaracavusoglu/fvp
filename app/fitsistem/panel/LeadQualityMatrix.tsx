"use client";

import { useState } from "react";
import type { LeadQuality, QualityRow, StageGroup } from "@/lib/vsl-panel";
import { differsFrom, wilson, costRange, pctTxt } from "@/lib/panel-stats";
import { Explain, MIN_N, tl, pc, kisi, adVerdict } from "./MatrixShared";
import { FatigueTab, AttendanceTab, SpeedTab, LossTab, DemoTab } from "./MatrixExtra";
import { CostQualityMap } from "./CostQualityMap";


const GROUPS: { key: StageGroup; label: string; hint: string; bar: string; chip: string }[] = [
  { key: "won", label: "Kazanıldı", hint: "satış oldu", bar: "bg-green-600", chip: "bg-green-100 text-green-700" },
  { key: "hot", label: "Sıcak", hint: "Kapora · Düşünüyor", bar: "bg-amber-400", chip: "bg-amber-100 text-amber-700" },
  { key: "waiting", label: "Bekleyen", hint: "randevu, hatırlatma, katılmadı…", bar: "bg-[#9fb3d9]", chip: "bg-[#e8eef9] text-[#3a568f]" },
  { key: "lost", label: "Kaybedildi", hint: "görüşüldü, olmadı", bar: "bg-slate-400", chip: "bg-slate-100 text-slate-600" },
  { key: "cold", label: "İlgisiz / Ulaşılamadı", hint: "uygun değil ya da ulaşılamadı", bar: "bg-red-300", chip: "bg-red-50 text-red-600" },
  { key: "none", label: "CRM'de yok", hint: "eşleşen fırsat bulunamadı", bar: "bg-gray-200", chip: "bg-gray-100 text-gray-500" },
];

const cpl = (r: QualityRow) => (r.spend && r.applications ? r.spend / r.applications : null);
const qrate = (r: QualityRow) => (r.applications ? r.qualified / r.applications : null);
const cpql = (r: QualityRow) => (r.spend && r.qualified ? r.spend / r.qualified : null);

function Legend() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-gray-500">
      {GROUPS.map((g) => (
        <span key={g.key} className="flex items-center gap-1.5" title={g.hint}>
          <i className={`inline-block h-2.5 w-2.5 rounded-sm ${g.bar}`} />
          {g.label}
        </span>
      ))}
    </div>
  );
}



/** Veriden çıkan cümleler: sade, konuşma dilinde. Eşik uydurmaz; sayıyı ve ortalamayla kıyası anlatır, az veriyi söyler. */

function adStory(r: QualityRow, refCost: number, refRate: number): string {
  const n = r.applications;
  const c = cpl(r);
  const parts: string[] = [];
  parts.push(
    `${kisi(n)} başvurdu${r.spend ? `, ${tl(r.spend)} harcandı` : ""}${c ? ` (başvuru başı ${tl(c)}${refCost ? (c < refCost * 0.85 ? ", ortalamadan ucuz" : c > refCost * 1.15 ? ", ortalamadan pahalı" : ", ortalama civarı") : ""})` : ""}.`,
  );
  const st = r.stages;
  const bits: string[] = [];
  if (st.won) bits.push(`${kisi(st.won)} satın aldı`);
  if (st.hot) bits.push(`${kisi(st.hot)} sıcak (düşünüyor ya da kapora)`);
  if (st.waiting) bits.push(`${kisi(st.waiting)} hâlâ sırada, sonuç belli değil`);
  if (st.lost) bits.push(`${kisi(st.lost)} görüşüldü ama olmadı`);
  if (st.cold) bits.push(`${kisi(st.cold)} ilgisiz çıktı ya da ulaşılamadı`);
  if (st.none) bits.push(`${kisi(st.none)} CRM'de bulunamadı`);
  if (bits.length) parts.push(bits.join(", ") + ".");
  const few = n < MIN_N;
  if (st.won) {
    parts.push(`Yani bu reklamdan satış gelmiş. Harcamayı karşılayıp karşılamadığına ROAS satırından bakın.${few ? " Ama sayı az, tek satışla hüküm vermeyin." : ""}`);
  } else if (st.hot) {
    parts.push(`Henüz satış yok ama sıcak kişi getirmiş, görüşmelerin sonucunu bekleyin.`);
  } else if (st.cold / Math.max(1, n) >= 0.5) {
    parts.push(`Gelenlerin çoğu işe yaramadı. Reklam yanlış kitleyi çekiyor olabilir${few ? ", ama sadece birkaç kişi var, bir süre izleyin" : ", metni ve kitleyi gözden geçirmek mantıklı"}.`);
  } else if (st.waiting / Math.max(1, n) >= 0.5) {
    parts.push(`Çoğu daha karar aşamasına gelmedi. Bir iki gün sonra tekrar bakın, şimdi kötü ya da iyi demek erken.`);
  } else if (refRate > 0 && r.qualified === 0) {
    parts.push(`Şu ana kadar kaliteli kişi çıkmadı.${few ? " Ama sayı az." : ""}`);
  }
  return parts.join(" ");
}

function crmInsights(rows: QualityRow[]): string[] {
  const out: string[] = [];
  const apps = rows.reduce((t, r) => t + r.applications, 0);
  if (!apps) return out;
  const sum = (g: StageGroup) => rows.reduce((t, r) => t + r.stages[g], 0);
  const q = rows.reduce((t, r) => t + r.qualified, 0);
  const spend = rows.reduce((t, r) => t + (r.spend || 0), 0);
  const refCost = apps ? spend / apps : 0;
  const refRate = apps ? q / apps : 0;
  const w = sum("waiting");
  out.push(
    `Kısaca: ${apps} kişi başvurdu, bunların ${q}'i kaliteli çıktı (yüz kişiden ${Math.round((q / apps) * 100)}'i). ${w} kişi (${pc(w, apps)}) hâlâ bekliyor, yani tablo bir iki gün içinde değişecek. Şimdi kesin hüküm vermek yerine eğilime bakın.`,
  );
  if (!rows.some((r) => r.applications >= MIN_N)) out.push(`Hiçbir reklamda ${MIN_N} başvuru bile yok. Reklamlar arasındaki farklar tesadüf olabilir, bu yüzden kapatma ya da bütçe artırma kararı için erken.`);
  for (const r of rows) out.push(`${r.label} — ${adStory(r, refCost, refRate)}`);
  if (q > 0 && spend > 0) {
    const pay = rows
      .filter((r) => r.qualified > 0 && (r.spend || 0) > 0)
      .map((r) => ({ r, sp: (r.spend || 0) / spend, ql: r.qualified / q }))
      .sort((a, b) => b.ql - b.sp - (a.ql - a.sp))[0];
    if (pay) out.push(`Harcama payı ile kalite payı: ${pay.r.label} harcamanın ${pc(pay.r.spend || 0, spend)}'ini almış, kaliteli kişilerin ise ${pc(pay.r.qualified, q)}'ini getirmiş. ${pay.ql > pay.sp ? "Aldığı paydan fazlasını geri veriyor." : "Aldığı pay kadar ya da daha az getiriyor."}`);
  }
  const none = sum("none");
  if (none) out.push(`Not: ${kisi(none)} CRM'de bulunamadı (e-posta ya da telefon farklı yazılmış olabilir). Bunlar kalite sayımına girmedi.`);
  return out;
}

function ciTxt(k: number, n: number) {
  const w = wilson(k, n);
  return w ? `gerçek oran büyük ihtimalle ${pctTxt(w.lo)} ile ${pctTxt(w.hi)} arasında` : "";
}

function mapInsights(rows: QualityRow[]): string[] {
  const out: string[] = [];
  const pts = rows.filter((r) => r.key !== "diger" && cpl(r) != null);
  const totApps = rows.reduce((t, r) => t + r.applications, 0);
  const totQ = rows.reduce((t, r) => t + r.qualified, 0);
  const totSpend = rows.reduce((t, r) => t + (r.spend || 0), 0);
  if (!totApps) return out;
  const refCost = totSpend / totApps;
  const refRate = totQ / totApps;
  out.push(
    `Nasıl okunur: ortalama bir başvuru ${tl(refCost)}'ye geliyor ve başvuranların ${pc(totQ, totApps)}'i kaliteli. Haritada sola gittikçe reklam ucuzluyor, yukarı çıktıkça kaliteli kişi oranı artıyor. En iyi yer sol üst köşe. Bir reklamı "iyi" ya da "kötü" saymadan önce farkın tesadüf olup olmadığına bakıyorum: küçük sayılarda bir iki kişi oranı çok oynatır.`,
  );
  const sifir = pts.filter((r) => r.qualified === 0 && (r.spend || 0) > 0);
  if (sifir.length && totSpend) {
    const sp = sifir.reduce((t, r) => t + (r.spend || 0), 0);
    out.push(
      `Para nereye gitti: toplam harcamanın ${pc(sp, totSpend)}'i (${tl(sp)}) şu ana kadar hiç kaliteli kişi getirmeyen reklamlara gitti: ${sifir.map((r) => r.label).join(", ")}. ${sifir.some((r) => r.applications < MIN_N) ? "Bazılarında başvuru az; birkaç kişi daha sıcak çıkarsa tablo değişir, bu yüzden bunu hüküm değil uyarı sayın." : "Bu reklamlar masaya yatırılmalı."}`,
    );
  }
  if (!pts.some((r) => r.applications >= MIN_N)) out.push(`Henüz hiçbir reklam ${MIN_N} başvuruya ulaşmadığı için bölgelere güvenmeyin. Balonlar yalnız yön gösteriyor.`);
  for (const r of pts) {
    const c = cpl(r) as number;
    const v = adVerdict(r, refCost, refRate);
    const maliyetCumle = `Başvuru başı ${tl(c)}${v.costRange ? ` (olası aralık ${tl(v.costRange.lo)}–${tl(v.costRange.hi)})` : ""}: ortalamaya göre ${v.cost === "belirsiz" ? "belirgin bir fark yok" : v.cost === "ucuz" ? "belirgin şekilde ucuz" : "belirgin şekilde pahalı"}.`;
    const kaliteCumle = `${r.applications} başvurudan ${r.qualified}'i kaliteli (${pc(r.qualified, r.applications)}; ${ciTxt(r.qualified, r.applications)}): ortalamaya göre ${v.qual === "belirsiz" ? "belirgin bir fark yok" : v.qual === "iyi" ? "güvenilir şekilde daha iyi" : "güvenilir şekilde daha zayıf"}.`;
    out.push(`${r.label} — ${maliyetCumle} ${kaliteCumle} ${v.action}`);
  }
  const cheapestQ = [...pts].filter((r) => cpql(r) != null).sort((a, b) => (cpql(a) as number) - (cpql(b) as number))[0];
  if (cheapestQ) out.push(`Kaliteli bir kişiyi en ucuza getiren: ${cheapestQ.label}, kişi başı ${tl(cpql(cheapestQ))}${cheapestQ.applications < MIN_N ? " (az veri, kesin değil)" : ""}. Ortalama kaliteli kişi maliyeti ${tl(totQ ? totSpend / totQ : null)}.`);
  return out;
}

function answerInsights(cur: { key: string; options: string[]; rows: { label: string; total: number; counts: number[] }[] }): string[] {
  const out: string[] = [];
  const tot = cur.rows.reduce((t, r) => t + r.total, 0);
  if (!tot) return out;
  const sums = cur.options.map((_, i) => cur.rows.reduce((t, r) => t + r.counts[i], 0));
  const top = sums.indexOf(Math.max(...sums));
  out.push(`Bu soruda en çok verilen cevap "${cur.options[top]}": ${kisi(sums[top])}, yani başvuranların ${pc(sums[top], tot)}'i.`);
  if (cur.key === "yatirim") {
    out.push(`30.000 TL'yi doğrudan kabul edenler (Evet, hazırım) ${kisi(sums[0])}, yani ${pc(sums[0], tot)}. Geri kalanlar ya bütçe ayarlamak istiyor ya da önce görüşmede netleştirmek istiyor, fiyat itirazı görüşmeye kalıyor demek.`);
    const rdy = cur.rows.filter((r) => r.total >= 2).map((r) => ({ r, v: r.counts[0] / r.total })).sort((a, b) => b.v - a.v);
    if (rdy.length > 1) {
      const hi = rdy[0];
      const lo = rdy[rdy.length - 1];
      out.push(
        `"Hazırım" diyen en çok ${hi.r.label} reklamında (${hi.r.total} başvurunun ${hi.r.counts[0]}'i). En az ${lo.r.label} reklamında (${lo.r.total} başvurunun ${lo.r.counts[0]}'i). ${hi.r.total < MIN_N || lo.r.total < MIN_N ? "Sayılar az olduğu için bu fark tesadüf olabilir." : "Fiyata hazır kitle getiren reklam budur, ona yaslanın."}`,
      );
    }
  }
  return out;
}

/* 1 · CRM karar matrisi */
function CrmMatrix({ rows }: { rows: QualityRow[] }) {
  const total = rows.reduce(
    (t, r) => ({ apps: t.apps + r.applications, q: t.q + r.qualified, spend: t.spend + (r.spend || 0) }),
    { apps: 0, q: 0, spend: 0 },
  );
  return (
    <div>
      <Explain
        title="CRM Karar Matrisi"
        lines={crmInsights(rows)}
        formula={[
          "Başvuru: formu dolduran tekil kişi (aynı e-posta/telefon bir kez). Reklam, kişinin ilk dokunuştaki reklam adından (utm_content) gelir.",
          "CRM aşaması: kişi, GHL'deki fırsatıyla e-posta veya telefon üzerinden eşleşir. Aşamayı siz verirsiniz, panel yalnız okur.",
          "Gruplar: Kazanıldı · Sıcak = Kapora + Düşünüyor · Kaybedildi · İlgisiz/Ulaşılamadı · Bekleyen = diğer tüm aşamalar (randevu, hatırlatma, katılmadı, iptal…) · CRM'de yok = eşleşen fırsat bulunamadı.",
          "Kaliteli lead = Kazanıldı + Kapora + Düşünüyor. Kaliteli oran = kaliteli ÷ başvuru.",
          "Kaliteli lead maliyeti = reklamın harcaması ÷ kaliteli lead sayısı. Harcama Meta raporundan (ad_daily), reklam adı sürümsüz (v2 gibi ekler atılarak) eşleştirilir.",
          `${MIN_N}'ten az başvurusu olan reklam "az veri" sayılır; yorumlarda kesin hüküm kurulmaz.`,
          "Parantezdeki aralık Wilson %95 güven aralığıdır: gerçek oran büyük ihtimalle bu aralıktadır. Aralık geniş = örnek küçük = sonuç oynak.",
        ]}
      />
      <Legend />
      <div className="mt-4 space-y-3">
        {rows.map((r) => {
          const few = r.applications < MIN_N;
          return (
            <div key={r.key} className={`rounded-xl border border-[#e6e8ea] bg-[#fafbfc] p-3 ${few ? "opacity-80" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h4 className="min-w-0 break-words text-sm font-bold">{r.label}</h4>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-xs text-gray-500">
                  <span>{r.applications} başvuru</span>
                  <span>
                    kaliteli <b className="text-[#0d204d]">{r.qualified}</b>
                    {qrate(r) != null && ` (%${Math.round((qrate(r) as number) * 100)}${wilson(r.qualified, r.applications) ? `, aralık ${pctTxt((wilson(r.qualified, r.applications) as { lo: number }).lo)}–${pctTxt((wilson(r.qualified, r.applications) as { hi: number }).hi)}` : ""})`}
                  </span>
                  <span>
                    kaliteli lead maliyeti <b className="text-[#0d204d]">{tl(cpql(r))}</b>
                  </span>
                  {few && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">az veri</span>}
                </div>
              </div>
              <div className="mt-2 flex h-6 overflow-hidden rounded-md bg-[#eef0f4]">
                {GROUPS.map((g) => {
                  const n = r.stages[g.key];
                  if (!n) return null;
                  return (
                    <div
                      key={g.key}
                      className={`flex items-center justify-center text-[11px] font-bold text-white ${g.bar} ${g.key === "none" ? "!text-gray-500" : ""}`}
                      style={{ width: `${(n / Math.max(1, r.applications)) * 100}%` }}
                      title={`${g.label}: ${n}`}
                    >
                      {n}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-t-2 border-[#0d204d] pt-2 text-xs font-semibold">
          <span>Toplam</span>
          <span className="text-gray-500">
            {total.apps} başvuru · kaliteli <b className="text-[#0d204d]">{total.q}</b>
            {total.apps ? ` (%${Math.round((total.q / total.apps) * 100)})` : ""} · kaliteli lead maliyeti{" "}
            <b className="text-[#0d204d]">{tl(total.q ? total.spend / total.q : null)}</b>
          </span>
        </div>
      </div>
    </div>
  );
}

/* 3 · Cevap matrisi */
function Answers({ q }: { q: LeadQuality }) {
  const [qi, setQi] = useState(Math.max(0, q.questions.findIndex((x) => x.key === "yatirim")));
  const cur = q.questions[qi];
  if (!cur) return null;
  const short = (s: string) => (s.length > 44 ? `${s.slice(0, 42)}…` : s);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {q.questions.map((x, i) => (
          <button
            key={x.key}
            type="button"
            onClick={() => setQi(i)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${i === qi ? "border-[#0d204d] bg-[#0d204d] text-white" : "border-[#e6e8ea] bg-white text-gray-500 hover:text-[#0d204d]"}`}
          >
            {x.key === "yatirim" ? "Fiyat (30.000 TL)" : x.key === "hedef_12_ay" ? "90 günde hedef" : x.key === "darbogazlar" ? "Darboğaz" : x.key === "neden_simdi" ? "Neden şimdi" : x.key === "is_modeli" ? "Çalışma biçimi" : "Online aşama"}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <Explain
          title="Cevap Matrisi"
          lines={answerInsights(cur)}
          formula={[
            "Her hücre: o reklamdan gelen başvuranların kaçı bu cevabı verdi (sayı) ve o reklamın başvurularının yüzde kaçı (alt satır).",
            "Koyu mavi = o reklamda en yaygın cevap. Boş hücre = kimse bu cevabı vermedi.",
            "Çoklu seçimli sorularda (darboğaz) bir kişi birden fazla cevap verebilir, yüzdeler %100'ü aşabilir.",
            "Fiyat sorusu başvuru formundaki 30.000 TL sorusudur; cevaplar kişinin kendi beyanıdır, satışla garanti ilişkili değildir.",
          ]}
        />
      </div>
      <p className="break-words text-sm font-semibold">{cur.soru}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[620px] border-separate border-spacing-1 text-left text-xs">
          <thead>
            <tr>
              <th className="min-w-[170px] pb-1 pr-2 font-semibold text-gray-400">Reklam</th>
              {cur.options.map((o) => (
                <th key={o} className="px-2 pb-1 align-bottom font-semibold leading-snug text-gray-500" title={o}>
                  {short(o)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cur.rows.map((r) => {
              const rowTotal = Math.max(1, r.total);
              return (
                <tr key={r.key}>
                  <td className="break-words pr-2 font-semibold">
                    {r.label}
                    <span className="block text-[10px] font-normal text-gray-400">{r.total} başvuru{r.total < MIN_N ? " · az veri" : ""}</span>
                  </td>
                  {r.counts.map((n, i) => {
                    const share = n / rowTotal;
                    return (
                      <td
                        key={i}
                        className="rounded-md px-2 py-2 text-center tabular-nums"
                        style={{ background: n ? `rgba(47,111,237,${0.1 + share * 0.6})` : "#f4f6f9", color: share > 0.5 ? "#fff" : "#0d204d" }}
                      >
                        {n ? (
                          <>
                            <b>{n}</b>
                            <span className="block text-[10px] opacity-80">%{Math.round(share * 100)}</span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                    );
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

const TABS = [
  { key: "crm", label: "CRM Karar Matrisi", sub: "reklam × sizin kararınız" },
  { key: "map", label: "Maliyet–Kalite Haritası", sub: "ucuz mu, kaliteli mi" },
  { key: "ans", label: "Cevap Matrisi", sub: "reklam × form cevabı" },
  { key: "fat", label: "Kreatif Yorgunluğu", sub: "reklam yoruluyor mu" },
  { key: "att", label: "Randevuya Katılım", sub: "reklam × geldi/gelmedi" },
  { key: "spd", label: "Hızlı Geri Dönüş", sub: "hız × sonuç" },
  { key: "loss", label: "Kayıp Matrisi", sub: "neden kaybediyoruz" },
  { key: "demo", label: "Demografi", sub: "yaş · alan · bölge" },
] as const;

export function LeadQualityMatrix({ data }: { data: LeadQuality }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("crm");
  if (!data.rows.length) return null;
  return (
    <section className="mt-4 rounded-xl border border-[#e6e8ea] bg-white p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide">Reklam → Müşteri Haritası ve Matrisi</h2>
      <p className="mt-1 text-xs text-gray-400">
        Ucuz başvuru iyi başvuru demek değildir. Burada her reklamın getirdiği kişilerin CRM&apos;de ne olduğuna bakılır.{" "}
        {!data.ghlOk && <b className="text-amber-600">GHL&apos;ye ulaşılamadı, CRM aşamaları eksik.</b>}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-xl border px-3 py-2.5 text-left ${tab === t.key ? "border-[#0d204d] bg-[#0d204d] text-white" : "border-[#e6e8ea] bg-white hover:border-[#0d204d]"}`}
          >
            <span className="block text-sm font-bold">{t.label}</span>
            <span className={`block text-[11px] ${tab === t.key ? "text-white/70" : "text-gray-400"}`}>{t.sub}</span>
          </button>
        ))}
      </div>
      <div className="mt-5">
        {tab === "crm" && <CrmMatrix rows={data.rows} />}
        {tab === "map" && <CostQualityMap rows={data.rows} insights={mapInsights(data.rows)} />}
        {tab === "ans" && <Answers q={data} />}
        {tab === "fat" && <FatigueTab q={data} />}
        {tab === "att" && <AttendanceTab q={data} />}
        {tab === "spd" && <SpeedTab q={data} />}
        {tab === "loss" && <LossTab q={data} />}
        {tab === "demo" && <DemoTab q={data} />}
      </div>
    </section>
  );
}
