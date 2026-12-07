import type { ReactNode } from "react";
import type { QualityRow } from "@/lib/vsl-panel";
import { costRange, differsFrom, wilson } from "@/lib/panel-stats";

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

export type Verdict = {
  costRange: { lo: number; hi: number } | null;
  qualCI: { p: number; lo: number; hi: number } | null;
  cost: "ucuz" | "pahalı" | "belirsiz";
  qual: "iyi" | "zayıf" | "belirsiz";
  zone: "Ölçekle" | "Kaliteyi izle" | "Hedefi düzelt" | "Kapatmayı değerlendir";
  /** Bölgeye güvenilir mi? En az bir eksende ortalamadan ayrışma + yeterli örnek */
  reliable: boolean;
  few: boolean;
  action: string;
};

/** Tek bir reklamın maliyet–kalite hükmü. Tüm sekmelerde aynı mantık kullanılsın diye tek yerde. */
export function adVerdict(r: QualityRow, refCost: number, refRate: number): Verdict {
  const c = r.spend && r.applications ? r.spend / r.applications : 0;
  const q = r.applications ? r.qualified / r.applications : 0;
  const cr = costRange(r.spend || 0, r.applications);
  const ci = wilson(r.qualified, r.applications);
  const kal = differsFrom(r.qualified, r.applications, refRate);
  const cost = cr ? (refCost < cr.lo ? "pahalı" : refCost > cr.hi ? "ucuz" : "belirsiz") : "belirsiz";
  const qual = kal === "higher" ? "iyi" : kal === "lower" ? "zayıf" : "belirsiz";
  const cheap = c <= refCost;
  const good = q >= refRate;
  const zone = cheap && good ? "Ölçekle" : !cheap && good ? "Kaliteyi izle" : cheap && !good ? "Hedefi düzelt" : "Kapatmayı değerlendir";
  const few = r.applications < MIN_N;
  const reliable = !few && (cost !== "belirsiz" || qual !== "belirsiz");
  let action: string;
  if (cost === "belirsiz" && qual === "belirsiz") action = "Ne iyi ne kötü diyebilecek kadar veri yok. Daha fazla başvuru birikmesini bekleyin; şimdi karar vermeyin.";
  else if (qual === "iyi" && cost === "ucuz") action = "Hem ucuz hem kaliteli, ikisi de güvenilir. Bütçeyi kademeli artırıp kalitenin korunup korunmadığına bakın.";
  else if (qual === "iyi" && cost === "pahalı") action = "Kaliteli ama pahalı. Hemen kapatmayın; metin ya da kitleyi sıkılaştırıp maliyeti düşürmeyi deneyin.";
  else if (qual === "zayıf" && cost === "pahalı") action = "Hem pahalı hem zayıf, ikisi de güvenilir. Kapatmayı ya da baştan kurmayı değerlendirin.";
  else if (qual === "zayıf") action = "Kalite ortalamadan güvenilir şekilde düşük. Fiyat sorusu ve CRM aşamalarına bakıp neden kalitesiz geldiğini anlayın.";
  else if (qual === "iyi") action = "Kalite güvenilir şekilde iyi; maliyet için ayrı bir hüküm yok. İzlemeye devam edin.";
  else if (cost === "ucuz") action = "Ucuz ama kalitesi için kesin bir şey diyemiyoruz. Ucuz başvuruya aldanmayın, kalite oturana kadar bekleyin.";
  else action = "Pahalı ama kalite için kesin bir şey diyemiyoruz. Veri biriksin, sonra karar verin.";
  return { costRange: cr, qualCI: ci, cost, qual, zone, reliable, few, action };
}
