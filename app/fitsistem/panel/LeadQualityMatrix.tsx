"use client";

import { useState } from "react";
import type { LeadQuality, QualityRow, StageGroup } from "@/lib/vsl-panel";

const tl = (v: number | null) => (v == null ? "—" : `${Math.round(v).toLocaleString("tr-TR")} TL`);
const MIN_N = 5; // bu sayının altında yorum yapılmaz (az veri)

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

/* 1 · CRM karar matrisi */
function CrmMatrix({ rows }: { rows: QualityRow[] }) {
  const total = rows.reduce(
    (t, r) => ({ apps: t.apps + r.applications, q: t.q + r.qualified, spend: t.spend + (r.spend || 0) }),
    { apps: 0, q: 0, spend: 0 },
  );
  return (
    <div>
      <p className="text-xs text-gray-500">
        Her çubuk, o reklamdan gelen başvuruların CRM&apos;de sizin verdiğiniz kararlara göre dağılımı. Kaliteli lead = Kazanıldı + Kapora + Düşünüyor.
      </p>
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
                    {qrate(r) != null && ` (%${Math.round((qrate(r) as number) * 100)})`}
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

/* 2 · Maliyet – kalite haritası */
function CostQuality({ rows }: { rows: QualityRow[] }) {
  const pts = rows.filter((r) => r.key !== "diger" && cpl(r) != null);
  const totApps = rows.reduce((t, r) => t + r.applications, 0);
  const totQ = rows.reduce((t, r) => t + r.qualified, 0);
  const totSpend = rows.reduce((t, r) => t + (r.spend || 0), 0);
  const refCost = totApps ? totSpend / totApps : 0;
  const refRate = totApps ? totQ / totApps : 0;
  if (pts.length < 2) return <p className="text-sm text-gray-400">Harita için en az 2 reklamda harcama ve başvuru gerekiyor.</p>;

  const W = 640;
  const H = 360;
  const pl = 48;
  const pr = 16;
  const pt = 16;
  const pb = 38;
  const maxX = Math.max(...pts.map((r) => cpl(r) as number), refCost) * 1.15;
  const maxY = Math.max(0.5, ...pts.map((r) => qrate(r) as number), refRate) * 1.15;
  const x = (v: number) => pl + (v / maxX) * (W - pl - pr);
  const y = (v: number) => pt + (1 - v / maxY) * (H - pt - pb);
  const maxSpend = Math.max(...pts.map((r) => r.spend || 0), 1);
  const quad = (r: QualityRow) => {
    const cheap = (cpl(r) as number) <= refCost;
    const good = (qrate(r) as number) >= refRate;
    return cheap && good ? "Ölçekle" : !cheap && good ? "Kaliteyi izle" : cheap && !good ? "Hedefi düzelt" : "Kapatmayı değerlendir";
  };
  const tone: Record<string, string> = {
    Ölçekle: "#16a34a",
    "Kaliteyi izle": "#2f6fed",
    "Hedefi düzelt": "#d97706",
    "Kapatmayı değerlendir": "#dc2626",
  };
  return (
    <div>
      <p className="text-xs text-gray-500">
        Yatay: başvuru maliyeti. Dikey: kaliteli lead oranı. Çizgiler tüm reklamların ortalaması (başvuru başı {tl(refCost)}, kaliteli oran %{Math.round(refRate * 100)}). Balon büyüklüğü harcama.
        Boş balon: {MIN_N}&apos;ten az başvuru, yorumlamayın. Bölge adı yalnız bir işarettir, karar sizin.
      </p>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-xl border border-[#e6e8ea] bg-[#fafbfc]" role="img" aria-label="Maliyet ve kalite haritası">
          <rect x={pl} y={pt} width={x(refCost) - pl} height={y(refRate) - pt} fill="#16a34a" opacity="0.06" />
          <rect x={x(refCost)} y={y(refRate)} width={W - pr - x(refCost)} height={H - pb - y(refRate)} fill="#dc2626" opacity="0.05" />
          <line x1={x(refCost)} x2={x(refCost)} y1={pt} y2={H - pb} stroke="#9aa3b2" strokeDasharray="4 4" />
          <line x1={pl} x2={W - pr} y1={y(refRate)} y2={y(refRate)} stroke="#9aa3b2" strokeDasharray="4 4" />
          <text x={pl + 6} y={pt + 14} fontSize="11" fontWeight="700" fill="#16a34a">Ölçekle</text>
          <text x={W - pr - 6} y={pt + 14} textAnchor="end" fontSize="11" fontWeight="700" fill="#2f6fed">Kaliteyi izle</text>
          <text x={pl + 6} y={H - pb - 8} fontSize="11" fontWeight="700" fill="#d97706">Hedefi düzelt</text>
          <text x={W - pr - 6} y={H - pb - 8} textAnchor="end" fontSize="11" fontWeight="700" fill="#dc2626">Kapatmayı değerlendir</text>
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <text key={g} x={pl - 6} y={y(g * maxY) + 3} textAnchor="end" fontSize="10" fill="#9aa3b2">
              %{Math.round(g * maxY * 100)}
            </text>
          ))}
          {[0, 0.5, 1].map((g) => (
            <text key={g} x={x(g * maxX)} y={H - pb + 16} textAnchor="middle" fontSize="10" fill="#9aa3b2">
              {Math.round(g * maxX).toLocaleString("tr-TR")} TL
            </text>
          ))}
          {pts.map((r, i) => {
            const few = r.applications < MIN_N;
            const c = tone[quad(r)];
            const rad = 9 + Math.sqrt((r.spend || 0) / maxSpend) * 13;
            return (
              <g key={r.key}>
                <circle cx={x(cpl(r) as number)} cy={y(qrate(r) as number)} r={rad} fill={few ? "#fff" : c} fillOpacity={few ? 1 : 0.85} stroke={c} strokeWidth="2" strokeDasharray={few ? "3 3" : undefined}>
                  <title>{`${r.label} · başvuru ${r.applications} · kaliteli ${r.qualified} · başvuru başı ${tl(cpl(r))}`}</title>
                </circle>
                <text x={x(cpl(r) as number)} y={y(qrate(r) as number) + 4} textAnchor="middle" fontSize="11" fontWeight="800" fill={few ? c : "#fff"}>
                  {i + 1}
                </text>
              </g>
            );
          })}
        </svg>
        <ol className="space-y-2">
          {pts.map((r, i) => (
            <li key={r.key} className="rounded-lg border border-[#e6e8ea] bg-white p-2.5 text-xs">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: tone[quad(r)] }}>
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="break-words font-semibold">{r.label}</p>
                  <p className="mt-0.5 text-gray-500">
                    {r.applications} başvuru · kaliteli {r.qualified} · {tl(cpl(r))} / başvuru
                  </p>
                  <p className="mt-0.5 font-semibold" style={{ color: tone[quad(r)] }}>
                    {r.applications < MIN_N ? "az veri — bölge işareti zayıf" : quad(r)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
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
      <p className="mt-3 break-words text-sm font-semibold">{cur.soru}</p>
      <p className="mt-1 text-xs text-gray-500">Her hücre: o reklamdan gelenlerin kaçı bu cevabı verdi. Koyu hücre = o reklamda en yaygın cevap.</p>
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
] as const;

export function LeadQualityMatrix({ data }: { data: LeadQuality }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("crm");
  if (!data.rows.length) return null;
  return (
    <section className="mt-4 rounded-xl border border-[#e6e8ea] bg-white p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide">Kreatif × Lead Kalite Matrisi</h2>
      <p className="mt-1 text-xs text-gray-400">
        Ucuz başvuru iyi başvuru demek değildir. Burada her reklamın getirdiği kişilerin CRM&apos;de ne olduğuna bakılır.{" "}
        {!data.ghlOk && <b className="text-amber-600">GHL&apos;ye ulaşılamadı, CRM aşamaları eksik.</b>}
      </p>
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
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
        {tab === "map" && <CostQuality rows={data.rows} />}
        {tab === "ans" && <Answers q={data} />}
      </div>
    </section>
  );
}
