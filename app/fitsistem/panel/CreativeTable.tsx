"use client";

import { useMemo, useState } from "react";
import type { VslPanelData } from "@/lib/vsl-panel";

type Row = VslPanelData["creatives"][number];

const money = (v: number | null) => (v == null ? "—" : `${Math.round(v).toLocaleString("tr-TR")} TL`);
const x = (v: number) => `${(Math.round(v * 100) / 100).toLocaleString("tr-TR")}x`;
const dash = (n: number) => (n ? String(n) : "—");

type Col = {
  key: string;
  label: string;
  /** Sıralama / renk için sayısal değer; yoksa null. */
  val: (c: Row) => number | null;
  /** "low" = düşük iyi (maliyet), "high" = yüksek iyi (oran). Yoksa renklenmez. */
  good?: "low" | "high";
  render: (c: Row) => React.ReactNode;
};

const cpl = (c: Row) => (c.spend && c.applications ? c.spend / c.applications : null);
const cpr = (c: Row) => (c.spend && c.booked ? c.spend / c.booked : null);
const cpv = (c: Row) => (c.spend && c.visits ? c.spend / c.visits : null);
const conv = (c: Row) => (c.visits ? (c.applications / c.visits) * 100 : null);
const roas = (c: Row) => (c.spend && c.revenue > 0 ? c.revenue / c.spend : null);
const withPct = (n: number, d: number) => (
  <>
    {dash(n)}
    {n > 0 && d > 0 && <span className="block text-[10px] font-normal text-gray-400">%{Math.round((n / d) * 100)}</span>}
  </>
);

const GROUPS: { title: string; cols: Col[] }[] = [
  {
    title: "Sonuç",
    cols: [
      { key: "spend", label: "Harcama", val: (c) => c.spend, render: (c) => (c.spend ? money(c.spend) : "—") },
      { key: "apps", label: "Başvuru", val: (c) => c.applications, render: (c) => <b>{dash(c.applications)}</b> },
      { key: "booked", label: "Randevu", val: (c) => c.booked, render: (c) => dash(c.booked) },
      { key: "sales", label: "Satış", val: (c) => c.sales, render: (c) => dash(c.sales) },
      { key: "rev", label: "Ciro", val: (c) => c.revenue, render: (c) => (c.revenue > 0 ? money(c.revenue) : "—") },
      { key: "roas", label: "ROAS", val: roas, good: "high", render: (c) => (roas(c) != null ? x(roas(c) as number) : "—") },
    ],
  },
  {
    title: "Sayfa ilgisi",
    cols: [
      { key: "visits", label: "Ziyaret", val: (c) => c.visits, render: (c) => dash(c.visits) },
      { key: "stay15", label: "15 sn+", val: (c) => (c.visits ? c.stay15 / c.visits : null), good: "high", render: (c) => withPct(c.stay15, c.visits) },
      { key: "end", label: "Sona indi", val: (c) => (c.visits ? c.scrollEnd / c.visits : null), good: "high", render: (c) => withPct(c.scrollEnd, c.visits) },
      { key: "cta", label: "Buton", val: (c) => (c.visits ? c.cta / c.visits : null), good: "high", render: (c) => withPct(c.cta, c.visits) },
      { key: "form", label: "Forma girdi", val: (c) => (c.visits ? c.formStart / c.visits : null), good: "high", render: (c) => withPct(c.formStart, c.visits) },
      { key: "conv", label: "Ziyaret → başvuru", val: conv, good: "high", render: (c) => (conv(c) != null ? `%${(conv(c) as number).toFixed(1)}` : "—") },
    ],
  },
  {
    title: "Maliyetler",
    cols: [
      { key: "cpv", label: "Ziyaret", val: cpv, good: "low", render: (c) => money(cpv(c)) },
      { key: "cpl", label: "Başvuru", val: cpl, good: "low", render: (c) => money(cpl(c)) },
      { key: "cpr", label: "Randevu", val: cpr, good: "low", render: (c) => money(cpr(c)) },
    ],
  },
];

const ALL = GROUPS.flatMap((g) => g.cols);

/** En iyi değer yeşil, en kötü kırmızı (en az 2 değer varsa). */
function tone(col: Col, row: Row, rows: Row[]) {
  if (!col.good) return "";
  const v = col.val(row);
  if (v == null) return "";
  const all = rows.map((r) => col.val(r)).filter((n): n is number => n != null);
  if (all.length < 2) return "";
  const best = col.good === "low" ? Math.min(...all) : Math.max(...all);
  const worst = col.good === "low" ? Math.max(...all) : Math.min(...all);
  if (best === worst) return "";
  if (v === best) return "bg-green-50 font-semibold text-green-700";
  if (v === worst) return "bg-red-50 text-red-600";
  return "";
}

export function CreativeTable({ rows }: { rows: Row[] }) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "spend", dir: -1 });

  const sorted = useMemo(() => {
    const col = ALL.find((c) => c.key === sort.key) || ALL[0];
    const real = rows.filter((r) => r.key !== "diger");
    const diger = rows.filter((r) => r.key === "diger");
    real.sort((a, b) => {
      const av = col.val(a);
      const bv = col.val(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av - bv) * sort.dir;
    });
    return [...real, ...diger];
  }, [rows, sort]);

  // Renk karşılaştırması "Diğer" satırı hariç gerçek reklamlar arasında.
  const real = rows.filter((r) => r.key !== "diger");
  const sum = (f: (c: Row) => number) => rows.reduce((t, c) => t + f(c), 0);
  const tot: Row = {
    ...rows[0],
    key: "toplam",
    label: "Toplam",
    spend: sum((c) => c.spend || 0) || null,
    profileVisits: sum((c) => c.profileVisits),
    visits: sum((c) => c.visits),
    stay15: sum((c) => c.stay15),
    scrollEnd: sum((c) => c.scrollEnd),
    cta: sum((c) => c.cta),
    formStart: sum((c) => c.formStart),
    applications: sum((c) => c.applications),
    booked: sum((c) => c.booked),
    sales: sum((c) => c.sales),
    revenue: sum((c) => c.revenue),
  };

  const td = "whitespace-nowrap px-3 py-3 text-right tabular-nums";
  const groupEdge = "border-l border-[#e6e8ea]";

  return (
    <section className="mt-4 rounded-xl border border-[#e6e8ea] bg-white p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide">Kreatif Kırılımı</h2>
      <p className="mt-1 text-xs text-gray-400">
        Başlığa basınca o sütuna göre sıralanır. Renkler reklamlar arasında kıyaslar: yeşil en iyi, kırmızı en zayıf. Yüzdeler o reklamın ziyaretine göredir.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[1180px] border-separate border-spacing-0 text-left text-sm">
          <thead>
            <tr className="text-[11px] font-bold uppercase tracking-widest text-[#0d204d]">
              <th rowSpan={2} className="sticky left-0 z-20 min-w-[210px] border-b border-[#e6e8ea] bg-white pb-2 pr-3 align-bottom text-xs font-semibold text-gray-400">
                Reklam
              </th>
              {GROUPS.map((g) => (
                <th key={g.title} colSpan={g.cols.length} className={`${groupEdge} border-b border-[#e6e8ea] bg-[#f4f6fb] px-3 py-1.5 text-center`}>
                  {g.title}
                </th>
              ))}
            </tr>
            <tr className="text-xs uppercase tracking-wide text-gray-400">
              {GROUPS.map((g) =>
                g.cols.map((c, i) => {
                  const active = sort.key === c.key;
                  return (
                    <th key={c.key} className={`${i === 0 ? groupEdge : ""} border-b border-[#e6e8ea] px-3 pb-2 pt-1 text-right font-semibold`}>
                      <button
                        type="button"
                        onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? ((s.dir * -1) as 1 | -1) : -1 }))}
                        className={`whitespace-nowrap ${active ? "text-[#0d204d]" : "hover:text-[#0d204d]"}`}
                      >
                        {c.label}
                        {active ? (sort.dir === -1 ? " ↓" : " ↑") : ""}
                      </button>
                    </th>
                  );
                }),
              )}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.key}>
                <td className="sticky left-0 z-10 min-w-[210px] max-w-[260px] break-words border-b border-[#e6e8ea] bg-white py-3 pr-3 font-semibold">{r.label}</td>
                {GROUPS.map((g) =>
                  g.cols.map((c, i) => (
                    <td key={c.key} className={`${td} ${i === 0 ? groupEdge : ""} border-b border-[#e6e8ea] ${r.key === "diger" ? "" : tone(c, r, real)}`}>
                      {c.render(r)}
                    </td>
                  )),
                )}
              </tr>
            ))}
            <tr className="font-bold">
              <td className="sticky left-0 z-10 border-t-2 border-[#0d204d] bg-white py-3 pr-3">Toplam</td>
              {GROUPS.map((g) =>
                g.cols.map((c, i) => (
                  <td key={c.key} className={`${td} ${i === 0 ? groupEdge : ""} border-t-2 border-[#0d204d]`}>
                    {c.render(tot)}
                  </td>
                )),
              )}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
