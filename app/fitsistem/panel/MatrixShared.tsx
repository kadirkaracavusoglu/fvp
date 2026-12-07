import type { ReactNode } from "react";

export const MIN_N = 5; // bu sayının altında yorum yapılmaz (az veri)
export const tl = (v: number | null) => (v == null ? "—" : `${Math.round(v).toLocaleString("tr-TR")} TL`);
export const pc = (n: number, d: number) => (d ? `%${Math.round((n / d) * 100)}` : "—");
export const kisi = (n: number) => `${n} kişi`;

export function Explain({ title, lines, formula, caveat }: { title: string; lines: string[]; formula: string[]; caveat?: ReactNode }) {
  return (
    <div className="mb-4 space-y-3">
      {lines.length > 0 && (
        <div className="rounded-xl border border-[#cfd8ec] bg-[#f4f7fd] p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-[#0d204d]">Yorum — {title}</p>
          <ul className="mt-2 space-y-2.5 text-sm leading-relaxed text-[#0d204d]">
            {lines.map((l, i) => (
              <li key={i} className={`break-words ${i === 0 ? "rounded-lg bg-white px-3 py-2 font-medium" : ""}`}>
                {l}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-gray-500">
            Yorumlar sayfa her açıldığında güncel sayılardan kendiliğinden yazılır. Küçük örneklemde &quot;fark var&quot; denmez: oranlar için %95 güven aralığı, tık oranı için anlamlılık testi kullanılır. Karar sizindir.
          </p>
        </div>
      )}
      {caveat && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-snug text-amber-800">{caveat}</div>}
      <details className="rounded-xl border border-[#e6e8ea] bg-white px-4 py-3">
        <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-gray-500">Nasıl hesaplandı?</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-snug text-gray-600">
          {formula.map((f, i) => (
            <li key={i} className="break-words">
              {f}
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
