import type { DailyPoint, PanelChecks } from "@/lib/vsl-panel";

const tl = (v: number | null) => (v == null ? "—" : `${Math.round(v).toLocaleString("tr-TR")} TL`);

export function StatusStrip({
  start,
  end,
  spend,
  revenue,
  roas,
  cpl,
  apps,
  booked,
  sales,
}: {
  start: string;
  end: string;
  spend: number | null;
  revenue: number;
  roas: number | null;
  cpl: number | null;
  apps: number;
  booked: number;
  sales: number;
}) {
  return (
    <section className="mb-4 rounded-2xl bg-[#0d204d] p-5 text-white shadow-[0_14px_40px_rgba(13,32,77,0.18)]">
      <p className="text-xs font-semibold uppercase tracking-widest text-white/60">
        {start} → {end}
      </p>
      <p className="mt-2 break-words text-lg font-bold leading-snug sm:text-xl">
        {tl(spend)} harcandı, {apps} başvuru, {booked} randevu, {sales} satış
        {revenue > 0 ? ` — ${tl(revenue)} ciro` : ""}.
      </p>
      <p className="mt-1 break-words text-sm text-white/70">
        {cpl != null ? `Başvuru başı ${tl(cpl)}` : "Başvuru maliyeti yok"}
        {roas != null ? ` · ROAS ${roas.toLocaleString("tr-TR")}x` : ""}
      </p>
    </section>
  );
}

function ItemGroup({ title, items, tone }: { title: string; items: { text: string; detail: string }[]; tone: "todo" | "warn" }) {
  const dot = tone === "warn" ? "bg-amber-500" : "bg-[#2f6fed]";
  return (
    <details className="group rounded-xl border border-[#e6e8ea] bg-white open:shadow-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
          <span className="min-w-0 break-words text-sm font-semibold">{title}</span>
        </span>
        <span className="shrink-0 rounded-full bg-[#f4f6f9] px-2 py-0.5 text-xs font-bold tabular-nums">{items.length}</span>
      </summary>
      <ul className="divide-y divide-[#f0f2f5] border-t border-[#e6e8ea] px-4">
        {items.map((it, i) => (
          <li key={i} className="flex items-baseline justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 break-words font-medium">{it.text}</span>
            <span className="shrink-0 text-right text-xs text-gray-400">{it.detail}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function ChecksPanel({ checks }: { checks: PanelChecks }) {
  if (!checks.ghlOk) {
    return (
      <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
        GHL'ye ulaşılamadığı için veri kontrolü yapılamadı. Rakamlar yalnız Supabase'den.
      </p>
    );
  }
  const total = checks.todos.length + checks.mismatches.length;
  return (
    <div className="mb-4 grid gap-4 md:grid-cols-2">
      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">Bugün sizi bekleyenler</h2>
        <div className="space-y-2">
          {checks.todos.length ? (
            checks.todos.map((g) => <ItemGroup key={g.title} title={g.title} items={g.items} tone="todo" />)
          ) : (
            <p className="rounded-xl border border-[#e6e8ea] bg-white px-4 py-3 text-sm text-gray-400">Bekleyen iş yok.</p>
          )}
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide">Supabase ↔ GHL uyumu</h2>
        <div className="space-y-2">
          {checks.mismatches.length ? (
            checks.mismatches.map((g) => <ItemGroup key={g.title} title={g.title} items={g.items} tone="warn" />)
          ) : (
            <p className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
              {total >= 0 ? "Uyumsuzluk yok: Supabase ve GHL kayıtları tutuyor." : ""}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

export function DailyTrend({ daily }: { daily: DailyPoint[] }) {
  if (daily.length < 2) return null;
  const W = 760;
  const H = 200;
  const padL = 8;
  const padR = 8;
  const padT = 14;
  const padB = 26;
  const iw = W - padL - padR;
  const ih = H - padT - padB;
  const n = daily.length;
  const step = iw / n;
  const maxSpend = Math.max(1, ...daily.map((d) => d.spend));
  const maxCount = Math.max(1, ...daily.map((d) => Math.max(d.applications, d.booked)));
  const x = (i: number) => padL + step * i + step / 2;
  const yS = (v: number) => padT + ih - (v / maxSpend) * ih;
  const yC = (v: number) => padT + ih - (v / maxCount) * ih;
  const line = (f: (d: DailyPoint) => number) => daily.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${yC(f(d)).toFixed(1)}`).join(" ");
  const labelEvery = n > 14 ? Math.ceil(n / 10) : 1;
  const short = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
  return (
    <section className="mb-4 rounded-xl border border-[#e6e8ea] bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold uppercase tracking-wide">Günlük trend</h2>
        <div className="flex flex-wrap gap-3 text-xs text-gray-500">
          <span className="flex items-center gap-1"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-[#cfd8ec]" />Harcama (en yüksek {tl(maxSpend)})</span>
          <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-[#2f6fed]" />Başvuru</span>
          <span className="flex items-center gap-1"><i className="inline-block h-0.5 w-4 bg-[#16a34a]" />Randevu</span>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[420px]" role="img" aria-label="Günlük harcama, başvuru ve randevu">
          {[0.25, 0.5, 0.75, 1].map((g) => (
            <line key={g} x1={padL} x2={W - padR} y1={padT + ih - ih * g} y2={padT + ih - ih * g} stroke="#eef0f4" strokeWidth="1" />
          ))}
          {daily.map((d, i) => (
            <rect key={d.date} x={x(i) - step * 0.32} y={yS(d.spend)} width={step * 0.64} height={Math.max(0, padT + ih - yS(d.spend))} rx="3" fill="#cfd8ec">
              <title>{`${short(d.date)} · harcama ${tl(d.spend)} · ${d.applications} başvuru · ${d.booked} randevu`}</title>
            </rect>
          ))}
          <path d={line((d) => d.applications)} fill="none" stroke="#2f6fed" strokeWidth="2.5" strokeLinejoin="round" />
          <path d={line((d) => d.booked)} fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinejoin="round" />
          {daily.map((d, i) => (
            <g key={d.date}>
              <circle cx={x(i)} cy={yC(d.applications)} r="3.5" fill="#2f6fed" />
              <circle cx={x(i)} cy={yC(d.booked)} r="3.5" fill="#16a34a" />
              {d.applications > 0 && (
                <text x={x(i)} y={yC(d.applications) - 7} textAnchor="middle" fontSize="10" fontWeight="700" fill="#2f6fed">{d.applications}</text>
              )}
              {i % labelEvery === 0 && (
                <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#9aa3b2">{short(d.date)}</text>
              )}
            </g>
          ))}
        </svg>
      </div>
      <p className="mt-1 text-[11px] text-gray-400">Çubuk = o günün harcaması (Meta). Çizgiler adet olarak soldaki en yüksek değere göre ölçeklenir. Üzerine gelince gün detayı görünür.</p>
    </section>
  );
}
