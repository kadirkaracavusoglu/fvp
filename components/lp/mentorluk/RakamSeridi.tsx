import { SAYILAR } from "@/lib/mentorluk-kanit";

// Sonsuz kayan rakam şeridi. İçerik iki kez basılır, yarısı kadar kayar (kesintisiz döngü).
// "Hareketi azalt" açıksa şerit durur ve yana kaydırılabilir.
export function RakamSeridi() {
  if (!SAYILAR.length) return null;
  const grup = [...SAYILAR, ...SAYILAR];
  return (
    <div className="mx-auto mt-14 max-w-5xl overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_14%,black_86%,transparent)] motion-reduce:overflow-x-auto">
      <div className="flex w-max motion-safe:animate-[serit_30s_linear_infinite]">
        {[0, 1].map((kopya) => (
          <ul key={kopya} aria-hidden={kopya === 1} className="flex gap-3 pr-3">
            {grup.map((k, i) => (
              <li key={i} aria-hidden={i >= SAYILAR.length} className="flex items-baseline gap-2.5 whitespace-nowrap rounded-full border !border-[#e6e8ea] bg-[#f4f6f9] px-5 py-3 text-sm text-[#5b6472]">
                <strong className="text-lg font-semibold tracking-tight text-[#0d204d]">{k.deger}</strong>
                {k.aciklama}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}
