"use client";

import { useMemo, useState } from "react";
import type { QualityRow } from "@/lib/vsl-panel";
import { pctTxt } from "@/lib/panel-stats";
import { Explain, MIN_N, tl, pc, adVerdict } from "./MatrixShared";

const ZONE: Record<string, { color: string; soft: string; tr: string }> = {
  Ölçekle: { color: "#16a34a", soft: "#e8f6ee", tr: "Ucuz ve kaliteli" },
  "Kaliteyi izle": { color: "#2f6fed", soft: "#e8effd", tr: "Kaliteli ama pahalı" },
  "Hedefi düzelt": { color: "#d97706", soft: "#fdf1de", tr: "Ucuz ama kalitesiz" },
  "Kapatmayı değerlendir": { color: "#dc2626", soft: "#fcebeb", tr: "Pahalı ve kalitesiz" },
};

const cpl = (r: QualityRow) => (r.spend && r.applications ? r.spend / r.applications : null);
const qrate = (r: QualityRow) => (r.applications ? r.qualified / r.applications : null);
const cpql = (r: QualityRow) => (r.spend && r.qualified ? r.spend / r.qualified : null);
const short = (s: string) => s.replace(/^Reklam Kreatifi\s*/i, "").replace(/\s+/g, " ");

/** 0–1 aralığında güven aralığı çubuğu; dikey çizgi = tüm reklamların ortalaması. */
function RangeBar({ lo, hi, p, ref: refv, color }: { lo: number; hi: number; p: number; ref: number; color: string }) {
  return (
    <div className="relative mt-1.5 h-2.5 w-full rounded-full bg-[#eef0f4]">
      <div className="absolute top-0 h-full rounded-full opacity-35" style={{ left: `${lo * 100}%`, width: `${Math.max(1.5, (hi - lo) * 100)}%`, background: color }} />
      <div className="absolute top-[-2px] h-[14px] w-[3px] rounded-sm" style={{ left: `calc(${p * 100}% - 1.5px)`, background: color }} />
      <div className="absolute top-[-3px] h-4 w-px bg-slate-600" style={{ left: `${refv * 100}%` }} title="ortalama" />
    </div>
  );
}

export function CostQualityMap({ rows, insights }: { rows: QualityRow[]; insights: string[] }) {
  const pts = rows.filter((r) => r.key !== "diger" && cpl(r) != null);
  const totApps = rows.reduce((t, r) => t + r.applications, 0);
  const totQ = rows.reduce((t, r) => t + r.qualified, 0);
  const totSpend = rows.reduce((t, r) => t + (r.spend || 0), 0);
  const refCost = totApps ? totSpend / totApps : 0;
  const refRate = totApps ? totQ / totApps : 0;

  const [sel, setSel] = useState<string | null>(pts[0]?.key ?? null);
  const [hover, setHover] = useState<string | null>(null);
  const [sizeBy, setSizeBy] = useState<"spend" | "apps">("spend");
  const [bars, setBars] = useState(true);
  const [showTable, setShowTable] = useState(false);

  const W = 760;
  const H = 500;
  const pl = 58;
  const pr = 22;
  const pt = 26;
  const pb = 54;
  const geo = useMemo(() => {
    const maxX = Math.max(...pts.map((r) => cpl(r) as number), refCost) * 1.3;
    const maxY = Math.max(0.4, ...pts.map((r) => qrate(r) as number), refRate) * 1.3;
    return { maxX, maxY };
  }, [pts, refCost, refRate]);
  const x = (v: number) => pl + (Math.min(v, geo.maxX) / geo.maxX) * (W - pl - pr);
  const y = (v: number) => pt + (1 - Math.min(v, geo.maxY) / geo.maxY) * (H - pt - pb);
  const rx = x(refCost);
  const ry = y(refRate);

  if (pts.length < 2) return <p className="text-sm text-gray-400">Harita için en az 2 reklamda harcama ve başvuru gerekiyor.</p>;

  const maxSize = Math.max(...pts.map((r) => (sizeBy === "spend" ? r.spend || 0 : r.applications)), 1);
  const radius = (r: QualityRow) => 12 + Math.sqrt((sizeBy === "spend" ? r.spend || 0 : r.applications) / maxSize) * 18;
  const info = pts.map((r, i) => ({ r, i, v: adVerdict(r, refCost, refRate), cx: x(cpl(r) as number), cy: y(qrate(r) as number), rad: radius(r) }));
  // etiket çakışmasını azalt: yakın noktalarda etiketi aşağı it
  const labelY = new Map<string, number>();
  [...info].sort((a, b) => a.cy - b.cy).forEach((p) => {
    let ly = p.cy + 4;
    for (const o of info) {
      const prev = labelY.get(o.r.key);
      if (prev != null && Math.abs(o.cx - p.cx) < 190 && Math.abs(prev - ly) < 15) ly = prev + 15;
    }
    labelY.set(p.r.key, ly);
  });
  const active = info.find((p) => p.r.key === (hover ?? sel)) || info[0];
  const picked = info.find((p) => p.r.key === sel) || info[0];
  const gx = [0, 0.25, 0.5, 0.75, 1];
  const gy = [0, 0.25, 0.5, 0.75, 1];

  const chip = "rounded-lg border border-[#e6e8ea] bg-white px-3 py-2";
  return (
    <div>
      {/* Referans şeridi */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <div className={chip}>
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Ortalama başvuru</p>
          <p className="text-lg font-semibold tabular-nums">{tl(refCost)}</p>
        </div>
        <div className={chip}>
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Ortalama kaliteli oran</p>
          <p className="text-lg font-semibold tabular-nums">{pctTxt(refRate)}</p>
        </div>
        <div className={chip}>
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Kaliteli lead maliyeti</p>
          <p className="text-lg font-semibold tabular-nums">{tl(totQ ? totSpend / totQ : null)}</p>
        </div>
        <div className={chip}>
          <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Reklam / başvuru</p>
          <p className="text-lg font-semibold tabular-nums">{pts.length} / {totApps}</p>
        </div>
      </div>

      {/* Nasıl okunur */}
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg bg-[#f4f7fd] px-3 py-2 text-xs text-[#0d204d]">
        <span className="font-bold">Nasıl okunur:</span>
        <span>① Sola = ucuz başvuru</span>
        <span>② Yukarı = kaliteli kişi oranı yüksek</span>
        <span>③ Kesikli balon = {MIN_N}&apos;ten az başvuru, güvenmeyin</span>
        <span>④ Çizgiler = olası aralık (geniş çizgi = az veri)</span>
      </div>

      {/* Denetimler */}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="text-gray-400">Balon büyüklüğü</span>
          {(["spend", "apps"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSizeBy(k)}
              className={`rounded-full border px-3 py-1 font-semibold ${sizeBy === k ? "border-[#0d204d] bg-[#0d204d] text-white" : "border-[#e6e8ea] bg-white text-gray-500"}`}
            >
              {k === "spend" ? "Harcama" : "Başvuru"}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-gray-600">
          <input type="checkbox" checked={bars} onChange={(e) => setBars(e.target.checked)} className="accent-[#0d204d]" />
          Belirsizlik çizgilerini göster
        </label>
      </div>

      <div className="mt-3 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        {/* Grafik */}
        <div className="min-w-0">
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-xl border border-[#e6e8ea] bg-white" role="img" aria-label="Maliyet ve kalite haritası">
            <defs>
              <filter id="cq-shadow" x="-30%" y="-30%" width="160%" height="160%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0d204d" floodOpacity="0.28" />
              </filter>
            </defs>
            {/* bölgeler */}
            <rect x={pl} y={pt} width={rx - pl} height={ry - pt} fill={ZONE["Ölçekle"].soft} />
            <rect x={rx} y={pt} width={W - pr - rx} height={ry - pt} fill={ZONE["Kaliteyi izle"].soft} />
            <rect x={pl} y={ry} width={rx - pl} height={H - pb - ry} fill={ZONE["Hedefi düzelt"].soft} />
            <rect x={rx} y={ry} width={W - pr - rx} height={H - pb - ry} fill={ZONE["Kapatmayı değerlendir"].soft} />
            {/* ızgara */}
            {gy.map((g) => (
              <g key={`y${g}`}>
                <line x1={pl} x2={W - pr} y1={y(g * geo.maxY)} y2={y(g * geo.maxY)} stroke="#ffffff" strokeWidth="1.5" opacity="0.9" />
                <text x={pl - 8} y={y(g * geo.maxY) + 4} textAnchor="end" fontSize="11" fill="#6b7280">%{Math.round(g * geo.maxY * 100)}</text>
              </g>
            ))}
            {gx.map((g) => (
              <g key={`x${g}`}>
                <line x1={x(g * geo.maxX)} x2={x(g * geo.maxX)} y1={pt} y2={H - pb} stroke="#ffffff" strokeWidth="1.5" opacity="0.9" />
                <text x={x(g * geo.maxX)} y={H - pb + 16} textAnchor="middle" fontSize="11" fill="#6b7280">{Math.round(g * geo.maxX).toLocaleString("tr-TR")} TL</text>
              </g>
            ))}
            {/* bölge adları */}
            <text x={pl + 12} y={pt + 22} fontSize="13" fontWeight="800" fill={ZONE["Ölçekle"].color} opacity="0.85">ÖLÇEKLE</text>
            <text x={pl + 12} y={pt + 36} fontSize="10" fill={ZONE["Ölçekle"].color} opacity="0.7">ucuz ve kaliteli</text>
            <text x={W - pr - 12} y={pt + 22} textAnchor="end" fontSize="13" fontWeight="800" fill={ZONE["Kaliteyi izle"].color} opacity="0.85">KALİTEYİ İZLE</text>
            <text x={W - pr - 12} y={pt + 36} textAnchor="end" fontSize="10" fill={ZONE["Kaliteyi izle"].color} opacity="0.7">kaliteli ama pahalı</text>
            <text x={pl + 12} y={H - pb - 22} fontSize="13" fontWeight="800" fill={ZONE["Hedefi düzelt"].color} opacity="0.85">HEDEFİ DÜZELT</text>
            <text x={pl + 12} y={H - pb - 8} fontSize="10" fill={ZONE["Hedefi düzelt"].color} opacity="0.7">ucuz ama kalitesiz</text>
            <text x={W - pr - 12} y={H - pb - 22} textAnchor="end" fontSize="13" fontWeight="800" fill={ZONE["Kapatmayı değerlendir"].color} opacity="0.85">KAPATMAYI DEĞERLENDİR</text>
            <text x={W - pr - 12} y={H - pb - 8} textAnchor="end" fontSize="10" fill={ZONE["Kapatmayı değerlendir"].color} opacity="0.7">pahalı ve kalitesiz</text>
            {/* ortalama çizgileri */}
            <line x1={rx} x2={rx} y1={pt} y2={H - pb} stroke="#334155" strokeDasharray="5 4" strokeWidth="1.4" />
            <line x1={pl} x2={W - pr} y1={ry} y2={ry} stroke="#334155" strokeDasharray="5 4" strokeWidth="1.4" />
            <g>
              <rect x={rx - 46} y={H - pb - 1} width="92" height="16" rx="8" fill="#334155" />
              <text x={rx} y={H - pb + 10.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">ort. {Math.round(refCost).toLocaleString("tr-TR")} TL</text>
              <rect x={pl - 52} y={ry - 8} width="48" height="16" rx="8" fill="#334155" />
              <text x={pl - 28} y={ry + 3.5} textAnchor="middle" fontSize="10" fontWeight="700" fill="#fff">ort. %{Math.round(refRate * 100)}</text>
            </g>
            {/* eksen başlıkları */}
            <text x={(pl + W - pr) / 2} y={H - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0d204d">← ucuz · BAŞVURU MALİYETİ · pahalı →</text>
            <text transform={`translate(13 ${(pt + H - pb) / 2}) rotate(-90)`} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0d204d">← kalitesiz · KALİTELİ ORAN · kaliteli →</text>
            {/* belirsizlik çizgileri */}
            {bars &&
              info.map((p) => {
                const on = p.r.key === active.r.key;
                const c = ZONE[p.v.zone].color;
                return (
                  <g key={`b${p.r.key}`} opacity={on ? 0.9 : 0.28}>
                    {p.v.costRange && (
                      <>
                        <line x1={x(p.v.costRange.lo)} x2={x(p.v.costRange.hi)} y1={p.cy} y2={p.cy} stroke={c} strokeWidth={on ? 2.5 : 1.5} />
                        <line x1={x(p.v.costRange.lo)} x2={x(p.v.costRange.lo)} y1={p.cy - 5} y2={p.cy + 5} stroke={c} strokeWidth="2" />
                        {p.v.costRange.hi <= geo.maxX ? (
                          <line x1={x(p.v.costRange.hi)} x2={x(p.v.costRange.hi)} y1={p.cy - 5} y2={p.cy + 5} stroke={c} strokeWidth="2" />
                        ) : (
                          <text x={W - pr - 2} y={p.cy + 4} textAnchor="end" fontSize="12" fontWeight="800" fill={c}>›</text>
                        )}
                      </>
                    )}
                    {p.v.qualCI && (
                      <>
                        <line x1={p.cx} x2={p.cx} y1={y(p.v.qualCI.lo)} y2={y(p.v.qualCI.hi)} stroke={c} strokeWidth={on ? 2.5 : 1.5} />
                        <line x1={p.cx - 5} x2={p.cx + 5} y1={y(p.v.qualCI.lo)} y2={y(p.v.qualCI.lo)} stroke={c} strokeWidth="2" />
                        {p.v.qualCI.hi <= geo.maxY ? (
                          <line x1={p.cx - 5} x2={p.cx + 5} y1={y(p.v.qualCI.hi)} y2={y(p.v.qualCI.hi)} stroke={c} strokeWidth="2" />
                        ) : (
                          <text x={p.cx} y={pt + 8} textAnchor="middle" fontSize="12" fontWeight="800" fill={c}>⌃</text>
                        )}
                      </>
                    )}
                  </g>
                );
              })}
            {/* balonlar */}
            {info.map((p) => {
              const c = ZONE[p.v.zone].color;
              const on = p.r.key === active.r.key;
              const isSel = p.r.key === sel;
              const left = p.cx > W * 0.68;
              return (
                <g
                  key={p.r.key}
                  className="cursor-pointer"
                  onMouseEnter={() => setHover(p.r.key)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setSel(p.r.key)}
                >
                  <circle cx={p.cx} cy={p.cy} r={p.rad} fill={p.v.few ? "#ffffff" : c} fillOpacity={p.v.few ? 1 : 0.88} stroke={c} strokeWidth={isSel ? 4 : 2.5} strokeDasharray={p.v.few ? "4 3" : undefined} filter={on ? "url(#cq-shadow)" : undefined} />
                  <text x={p.cx} y={p.cy + 4.5} textAnchor="middle" fontSize="13" fontWeight="800" fill={p.v.few ? c : "#fff"} pointerEvents="none">{p.i + 1}</text>
                  <text
                    x={left ? p.cx - p.rad - 7 : p.cx + p.rad + 7}
                    y={labelY.get(p.r.key) ?? p.cy + 4}
                    textAnchor={left ? "end" : "start"}
                    fontSize="11"
                    fontWeight={on ? 800 : 600}
                    fill={on ? "#0d204d" : "#475569"}
                    pointerEvents="none"
                    style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: 3, strokeLinejoin: "round" }}
                  >
                    {short(p.r.label).slice(0, 26)}
                  </text>
                </g>
              );
            })}
          </svg>
          {/* Reklam seçici (mobilde de rahat) */}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {info.map((p) => (
              <button
                key={p.r.key}
                type="button"
                onClick={() => setSel(p.r.key)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${p.r.key === sel ? "border-[#0d204d] bg-[#0d204d] text-white" : "border-[#e6e8ea] bg-white text-gray-600 hover:border-[#0d204d]"}`}
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: ZONE[p.v.zone].color }}>{p.i + 1}</span>
                {short(p.r.label).slice(0, 24)}
              </button>
            ))}
          </div>
        </div>

        {/* Seçili reklam kartı */}
        <aside className="min-w-0 rounded-xl border border-[#e6e8ea] bg-white p-4 lg:sticky lg:top-20 lg:self-start">
          <div className="flex items-start gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white" style={{ background: ZONE[picked.v.zone].color }}>{picked.i + 1}</span>
            <div className="min-w-0">
              <h4 className="break-words text-sm font-bold leading-snug">{picked.r.label}</h4>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: ZONE[picked.v.zone].soft, color: ZONE[picked.v.zone].color }}>{picked.v.zone}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${picked.v.reliable ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>
                  {picked.v.reliable ? "güvenilir işaret" : picked.v.few ? "az veri" : "fark belirsiz"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 text-center">
            <div className="rounded-lg bg-[#f6f7fa] p-2">
              <p className="text-[10px] font-bold uppercase text-gray-400">Harcama</p>
              <p className="text-sm font-semibold tabular-nums">{tl(picked.r.spend)}</p>
            </div>
            <div className="rounded-lg bg-[#f6f7fa] p-2">
              <p className="text-[10px] font-bold uppercase text-gray-400">Başvuru</p>
              <p className="text-sm font-semibold tabular-nums">{picked.r.applications}</p>
            </div>
          </div>

          <div className="mt-4">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-gray-500">Başvuru maliyeti</span>
              <span className="font-semibold tabular-nums">{tl(cpl(picked.r))}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-gray-400">
              {picked.v.costRange ? `olası aralık ${tl(picked.v.costRange.lo)}–${tl(picked.v.costRange.hi)}` : ""}
              {" · ortalamaya göre "}
              <b style={{ color: picked.v.cost === "ucuz" ? "#16a34a" : picked.v.cost === "pahalı" ? "#dc2626" : "#6b7280" }}>
                {picked.v.cost === "belirsiz" ? "belirgin fark yok" : picked.v.cost === "ucuz" ? "belirgin ucuz" : "belirgin pahalı"}
              </b>
            </p>
          </div>

          <div className="mt-4">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-gray-500">Kaliteli lead oranı</span>
              <span className="font-semibold tabular-nums">
                {picked.r.qualified}/{picked.r.applications} · {pc(picked.r.qualified, picked.r.applications)}
              </span>
            </div>
            {picked.v.qualCI && <RangeBar lo={picked.v.qualCI.lo} hi={picked.v.qualCI.hi} p={picked.v.qualCI.p} ref={refRate} color={ZONE[picked.v.zone].color} />}
            <p className="mt-1 text-[11px] text-gray-400">
              {picked.v.qualCI ? `olası aralık ${pctTxt(picked.v.qualCI.lo)}–${pctTxt(picked.v.qualCI.hi)} (siyah çizgi: ortalama) · ` : ""}
              <b style={{ color: picked.v.qual === "iyi" ? "#16a34a" : picked.v.qual === "zayıf" ? "#dc2626" : "#6b7280" }}>
                {picked.v.qual === "belirsiz" ? "belirgin fark yok" : picked.v.qual === "iyi" ? "güvenilir şekilde iyi" : "güvenilir şekilde zayıf"}
              </b>
            </p>
          </div>

          <div className="mt-4 rounded-lg bg-[#f4f7fd] p-3 text-xs leading-relaxed text-[#0d204d]">
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-gray-500">Ne yapmalı</p>
            {picked.v.action}
          </div>
          <p className="mt-2 text-[11px] text-gray-400">Kaliteli lead maliyeti: <b className="text-gray-600">{tl(cpql(picked.r))}</b></p>
        </aside>
      </div>

      {/* Yorum + hesap */}
      <div className="mt-5">
        <Explain
          title="Maliyet–Kalite Haritası"
          lines={insights}
          formula={[
            "Yatay eksen: başvuru maliyeti = reklamın harcaması ÷ başvuru sayısı. Sola doğru ucuz.",
            "Dikey eksen: kaliteli oran = (Kazanıldı + Kapora + Düşünüyor) ÷ başvuru. Yukarı doğru kaliteli.",
            `Kesikli çizgiler tüm reklamların ortalaması: başvuru başı ${tl(refCost)}, kaliteli oran %${Math.round(refRate * 100)}. Eşik uydurulmadı, ortalama referans alındı.`,
            "Belirsizlik çizgileri: yatayda başvuru sayısının Poisson belirsizliği (±1,96·√n) ile harcama ÷ başvuru aralığı; dikeyde kaliteli oranın Wilson %95 güven aralığı. Çizgi kısaysa sonuç sağlam, uzunsa oynak.",
            "\"Belirgin\" demek için aralığın ortalamayı dışarıda bırakması gerekir; aksi halde \"fark belirsiz\" yazılır. Bölge adı yalnız işarettir.",
            `Balon: ${sizeBy === "spend" ? "harcama" : "başvuru sayısı"} ile büyür. Kesikli balon = ${MIN_N}'ten az başvuru.`,
          ]}
        />
      </div>

      <button type="button" onClick={() => setShowTable((v) => !v)} className="text-xs font-bold uppercase tracking-wide text-gray-500 hover:text-[#0d204d]">
        {showTable ? "▾ Tabloyu gizle" : "▸ Tablo görünümü"}
      </button>
      {showTable && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-xs">
            <thead>
              <tr className="text-gray-400">
                <th className="border-b border-[#e6e8ea] pb-2 pr-2 font-semibold">#</th>
                <th className="border-b border-[#e6e8ea] pb-2 pr-3 font-semibold">Reklam</th>
                <th className="border-b border-[#e6e8ea] px-2 pb-2 text-right font-semibold">Harcama</th>
                <th className="border-b border-[#e6e8ea] px-2 pb-2 text-right font-semibold">Başvuru</th>
                <th className="border-b border-[#e6e8ea] px-2 pb-2 text-right font-semibold">Başvuru başı</th>
                <th className="border-b border-[#e6e8ea] px-2 pb-2 text-right font-semibold">Kaliteli</th>
                <th className="border-b border-[#e6e8ea] px-2 pb-2 text-right font-semibold">Kaliteli lead maliyeti</th>
                <th className="border-b border-[#e6e8ea] pb-2 pl-3 font-semibold">Bölge</th>
              </tr>
            </thead>
            <tbody>
              {info.map((p) => (
                <tr key={p.r.key}>
                  <td className="border-b border-[#f0f2f5] py-2 pr-2 font-bold">{p.i + 1}</td>
                  <td className="max-w-[240px] break-words border-b border-[#f0f2f5] py-2 pr-3 font-semibold">{p.r.label}</td>
                  <td className="whitespace-nowrap border-b border-[#f0f2f5] px-2 py-2 text-right tabular-nums">{tl(p.r.spend)}</td>
                  <td className="border-b border-[#f0f2f5] px-2 py-2 text-right tabular-nums">{p.r.applications}</td>
                  <td className="whitespace-nowrap border-b border-[#f0f2f5] px-2 py-2 text-right tabular-nums">{tl(cpl(p.r))}</td>
                  <td className="whitespace-nowrap border-b border-[#f0f2f5] px-2 py-2 text-right tabular-nums">{p.r.qualified} ({pc(p.r.qualified, p.r.applications)})</td>
                  <td className="whitespace-nowrap border-b border-[#f0f2f5] px-2 py-2 text-right tabular-nums">{tl(cpql(p.r))}</td>
                  <td className="border-b border-[#f0f2f5] py-2 pl-3 font-semibold" style={{ color: ZONE[p.v.zone].color }}>
                    {p.v.few ? <span className="text-gray-400">az veri</span> : p.v.zone}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
