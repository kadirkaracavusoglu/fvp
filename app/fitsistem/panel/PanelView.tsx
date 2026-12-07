import {
  PANEL_RANGES,
  PANEL_FUNNELS,
  type FunnelStep,
  type FunnelKey,
  type VslPanelData,
} from "@/lib/vsl-panel";

function fmtDate(value: string) {
  return new Date(value).toLocaleString("tr-TR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Europe/Istanbul",
  });
}

function pct(value: number | null) {
  return value == null ? "—" : `%${value.toLocaleString("tr-TR")}`;
}

function money(value: number | null) {
  if (value == null) return "—";
  return `${Math.round(value).toLocaleString("tr-TR")} TL`;
}

function multiple(value: number | null) {
  return value == null ? "—" : `${value.toLocaleString("tr-TR")}x`;
}

function durationMinutes(value: number | null) {
  if (value == null) return "—";
  if (value < 60) return `${value} dk`;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  if (hours < 24) return minutes ? `${hours} sa ${minutes} dk` : `${hours} sa`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours ? `${days} gün ${remHours} sa` : `${days} gün`;
}

/** Önceki döneme göre değişim oku (16 Eyl — Mert panelinden taşındı).
 *  Payda 0 ise oran yok: "yeni" der, %∞ göstermez. */
function Delta({ cur, prev }: { cur: number; prev: number | null | undefined }) {
  if (prev == null) return null;
  if (prev === 0) return cur > 0 ? <span className="text-xs font-bold text-emerald-600">yeni</span> : null;
  const d = Math.round(((cur - prev) / prev) * 100);
  if (d === 0) return <span className="text-xs font-semibold text-gray-400">=</span>;
  return (
    <span className={`text-xs font-bold ${d > 0 ? "text-emerald-600" : "text-red-500"}`}>
      {d > 0 ? "▲" : "▼"} %{Math.abs(d)}
    </span>
  );
}

function Kpi({
  label,
  value,
  sub,
  cur,
  prev,
}: {
  label: string;
  value: string;
  sub?: string;
  cur?: number;
  prev?: number | null;
}) {
  return (
    <div className="min-w-0 break-words rounded-xl border border-[#e6e8ea] bg-white p-4 shadow-[0_10px_30px_rgba(13,32,77,0.04)]">
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="text-2xl font-black tabular-nums text-[#0d204d] sm:text-3xl">{value}</span>
        {cur != null && <Delta cur={cur} prev={prev} />}
      </div>
      {sub && <div className="mt-1 break-words text-xs leading-snug text-gray-400">{sub}</div>}
    </div>
  );
}

function FunnelCard({ title, steps }: { title: string; steps: FunnelStep[] }) {
  const top = steps[0]?.count || 0;
  const empty = steps.every((s) => s.count === 0);
  return (
    <section className="rounded-xl border border-[#e6e8ea] bg-white p-5">
      <h2 className="text-sm font-bold uppercase tracking-wide text-[#0d204d]">
        {title}
      </h2>
      {empty ? (
        <p className="mt-5 rounded-lg bg-[#f4f6f9] px-4 py-6 text-center text-sm text-gray-400">
          Bu aralıkta veri yok.
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          {steps.map((step, i) => {
            const width = top
              ? Math.max(2, Math.round((step.count / top) * 100))
              : 0;
            return (
              <div key={step.key}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-medium text-[#0d204d]">
                    {step.label}
                  </span>
                  <span className="shrink-0 tabular-nums text-gray-400">
                    <strong className="text-[#0d204d]">{step.count}</strong>
                    {i > 0 && (
                      <span className="ml-2 font-semibold text-[#0d204d]">
                        {pct(step.pct)}
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#f4f6f9]">
                  <div
                    className="h-full rounded-full bg-[#0d204d]"
                    style={{ width: `${step.count ? width : 0}%` }}
                  />
                </div>
                {i > 0 && step.pctPrev != null && step.pctPrev !== step.pct && (
                  <p className="mt-0.5 text-xs text-gray-400">
                    önceki adımın {pct(step.pctPrev)}&apos;i
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function PanelView({
  data,
  logout,
  funnel,
  customFrom,
  customTo,
}: {
  data: VslPanelData;
  logout: () => void;
  funnel: FunnelKey;
  customFrom: string;
  customTo: string;
}) {
  const active = data.range;
  const mentorluk = funnel === "fitsistem-mentorluk";
  const funnelLabel = PANEL_FUNNELS.find((f) => f.key === funnel)?.label ?? "Fitsistem";
  return (
    <div className="min-h-screen bg-[#f4f6f9] px-5 py-8 text-[#0d204d]">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-[#0d204d]">
              Komuta Merkezi
            </h1>
            <p className="mt-1 text-sm text-gray-400">
              {funnelLabel} · {data.startDate} → {data.endDate} · son
              güncelleme {fmtDate(data.generatedAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {PANEL_RANGES.map((r) => (
              <a
                key={r.key}
                href={`/fitsistem/panel?range=${r.key}&funnel=${funnel}`}
                className={`rounded-full border px-3 py-2 text-xs font-semibold ${
                  active === r.key
                    ? "border-[#0d204d] bg-[#0d204d] text-white"
                    : "border-[#e6e8ea] bg-white text-gray-400 hover:text-[#0d204d]"
                }`}
              >
                {r.label}
              </a>
            ))}
            {/* Özel tarih aralığı */}
            <form
              method="get"
              action="/fitsistem/panel"
              className="flex items-center gap-1"
            >
              <input type="hidden" name="range" value="custom" />
              <input type="hidden" name="funnel" value={funnel} />
              <input
                type="date"
                name="from"
                defaultValue={customFrom}
                aria-label="Başlangıç tarihi"
                className="rounded-full border border-[#e6e8ea] bg-white px-2 py-1.5 text-xs text-[#0d204d] outline-none focus:border-[#0d204d]"
              />
              <span className="text-xs text-gray-400">–</span>
              <input
                type="date"
                name="to"
                defaultValue={customTo}
                aria-label="Bitiş tarihi"
                className="rounded-full border border-[#e6e8ea] bg-white px-2 py-1.5 text-xs text-[#0d204d] outline-none focus:border-[#0d204d]"
              />
              <button
                className={`rounded-full border px-3 py-2 text-xs font-semibold ${
                  active === "custom"
                    ? "border-[#0d204d] bg-[#0d204d] text-white"
                    : "border-[#e6e8ea] bg-white text-gray-400 hover:text-[#0d204d]"
                }`}
              >
                Uygula
              </button>
            </form>
            <form action={logout}>
              <button className="rounded-full border border-[#e6e8ea] bg-white px-3 py-2 text-xs font-semibold text-gray-400 hover:text-[#0d204d]">
                Çıkış
              </button>
            </form>
          </div>
        </header>

        {!data.ok ? (
          <div className="rounded-xl border border-[#e6e8ea] bg-white p-8 text-center">
            <p className="font-semibold">Veri okunamadı</p>
            <p className="mt-1 text-sm text-gray-400">{data.error}</p>
          </div>
        ) : (
          <>
            <p className="mb-3 text-xs text-gray-400">
              Önce para (harcama · ciro · verim), sonra huni ve dönüşüm
              sırasıyla okunur.
            </p>
            {data.filteredBotVisits > 0 && (
              <p className="mb-3 text-xs text-amber-600">
                {data.filteredBotVisits} Meta inceleme/önizleme ziyareti
                sayımdan çıkarıldı (çift kodlu reklam adresi, yalnız sayfa
                görüntüleme).
              </p>
            )}
            {/* Para & verim — en üstte */}
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi label="Harcama" value={money(data.kpi.spend)} sub="günlük (Supabase)" />
              <Kpi label="Ciro" value={money(data.kpi.revenue)} sub="GHL won" cur={data.kpi.revenue} prev={data.prev?.revenue} />
              <Kpi
                label="ROAS"
                value={multiple(data.kpi.roas)}
                sub="ciro ÷ harcama"
              />
              <Kpi
                label="CPA"
                value={money(data.kpi.cpa)}
                sub="harcama ÷ satış"
              />
              {mentorluk ? (
                <Kpi
                  label="Form başlatma maliyeti"
                  value={money(data.kpi.formStartCost)}
                  sub="harcama ÷ forma giren"
                />
              ) : (
                <Kpi
                  label="Opt-in maliyeti"
                  value={money(data.kpi.optinCost)}
                  sub="harcama ÷ opt-in"
                />
              )}
              <Kpi
                label="CPL"
                value={money(data.kpi.leadCost)}
                sub="harcama ÷ lead"
              />
              <Kpi
                label="Randevu maliyeti"
                value={money(data.kpi.appointmentCost)}
                sub="harcama ÷ randevu"
              />
              <Kpi
                label="Görüşme maliyeti"
                value={money(data.kpi.meetingCost)}
                sub="harcama ÷ gerçekleşen görüşme"
              />
            </div>
            {/* Huni — adetler */}
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi
                label="Ziyaret"
                value={String(data.kpi.visits)}
                cur={data.kpi.visits}
                prev={data.prev?.visits}
                sub="VSL sayfasını gördü"
              />
              {mentorluk ? (
                <Kpi
                  label="Forma giren"
                  value={String(data.kpi.formStarts)}
                  sub={`ziyaret → form ${pct(data.kpi.formStartRate)}`}
                />
              ) : (
                <Kpi
                  label="Opt-in"
                  value={String(data.kpi.optins)}
                  cur={data.kpi.optins}
                  prev={data.prev?.optins}
                  sub={`ziyaret → opt-in ${pct(data.kpi.optinRate)}`}
                />
              )}
              <Kpi
                label="Conv. page %"
                value={pct(data.kpi.visitToApplicationRate)}
                sub="ziyaret → başvuru"
              />
              <Kpi
                label="Lead"
                value={String(data.kpi.applications)}
                cur={data.kpi.applications}
                prev={data.prev?.applications}
                sub="başvuru formu"
              />
              <Kpi
                label="Randevu"
                value={String(data.kpi.booked)}
                cur={data.kpi.booked}
                prev={data.prev?.booked}
                sub={`başvuru → randevu ${pct(data.kpi.bookedRate)}`}
              />
              <Kpi
                label="Ulaşılma oranı"
                value={pct(data.kpi.reachRate)}
                sub={`${data.kpi.reached}/${data.kpi.applications} lead`}
              />
              <Kpi
                label="Satış"
                value={String(data.kpi.sales)}
                cur={data.kpi.sales}
                prev={data.prev?.sales}
                sub="GHL won sinyali"
              />
              <Kpi
                label="Görüşme katılımı"
                value={pct(data.kpi.attendanceRate)}
                sub={`${data.kpi.meetingsShowed} görüşüldü · ${data.kpi.meetingsNoShow} gelmedi · ${data.kpi.meetingsUpcoming} bekliyor${data.kpi.meetingsUnmarked ? ` · ${data.kpi.meetingsUnmarked} işaretlenmedi` : ""}`}
              />
            </div>
            {/* Dönüşüm oranları & süreler */}
            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
              {data.kpi.profileVisits > 0 && (
                <Kpi
                  label="IG profil ziyareti"
                  value={String(data.kpi.profileVisits)}
                  sub={`${money(data.kpi.profileVisitCost)} / ziyaret`}
                />
              )}
              {data.kpi.igFollows > 0 && data.kpi.spend != null && (
                <Kpi
                  label="IG takip"
                  value={String(data.kpi.igFollows)}
                  sub="reklamdan gelen yeni takipçi"
                />
              )}
              {data.kpi.igFollows > 0 && data.kpi.spend != null && (
                <Kpi
                  label="Takipçi maliyeti"
                  value={money(data.kpi.spend / data.kpi.igFollows)}
                  sub="toplam harcama ÷ takip"
                />
              )}
              <Kpi
                label="Satış dönüşüm"
                value={pct(data.kpi.salesConversionRate)}
                sub="lead → satış"
              />
              <Kpi
                label="Close rate"
                value={pct(data.kpi.closeRate)}
                sub="görüşmeye katılan → satış"
              />
              <Kpi
                label="Lead satış medyanı"
                value={durationMinutes(data.kpi.leadToSaleMinutes)}
                sub={`CRM'e eklenen kişi ortalama bu sürede satın alıyor · ${data.kpi.leadToSaleMeasured} satış`}
              />
              <Kpi
                label="Randevu → görüşme süresi"
                value={durationMinutes(data.kpi.bookingToMeetingMinutes)}
                sub={`${data.kpi.bookingToMeetingMeasured} ölçüm · ort. ${durationMinutes(data.kpi.bookingToMeetingAvgMinutes)}`}
              />
            </div>

            <div className="mb-4 grid gap-4 lg:grid-cols-[1.25fr_1fr]">
              <FunnelCard title="Ana Huni" steps={data.funnel} />
              <FunnelCard title="Başvuru Formu (soru soru)" steps={data.form} />
              {data.engagement.length > 0 && (
                <FunnelCard title="Sayfa İlgisi (kalış + kaydırma)" steps={data.engagement} />
              )}
              <FunnelCard title="Video Derinliği" steps={data.video} />
            </div>

            {data.creatives.length > 0 && (() => {
              const rows = data.creatives;
              const sum = (f: (c: (typeof rows)[number]) => number) => rows.reduce((t, c) => t + f(c), 0);
              const tot = {
                spend: sum((c) => c.spend || 0),
                profile: sum((c) => c.profileVisits),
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
              const cpl = rows
                .filter((c) => c.spend && c.applications)
                .map((c) => (c.spend as number) / c.applications);
              const bestCpl = cpl.length ? Math.min(...cpl) : null;
              const dash = (n: number) => (n ? String(n) : "—");
              const oran = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "—");
              const maliyet = (sp: number | null, n: number) => (sp && n ? money(sp / n) : "—");
              const th = "pb-2 text-right font-semibold";
              const td = "py-3 text-right tabular-nums";
              return (
                <section className="mt-4 rounded-xl border border-[#e6e8ea] bg-white p-5">
                  <h2 className="text-sm font-bold uppercase tracking-wide">Kreatif Kırılımı — Tablo</h2>
                  <p className="mt-1 text-xs text-gray-400">
                    Yalnız reklamlar (ilk dokunuştaki reklam adı). Kalış ve kaydırma yüzdeleri o reklamın ziyaretine göre;
                    maliyetler Meta harcamasından. Yeşil: en ucuz başvuru.
                  </p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[1320px] text-left text-sm">
                      <thead className="text-xs uppercase tracking-wide text-gray-400">
                        <tr>
                          <th className="sticky left-0 z-10 min-w-[200px] bg-white pb-2 pr-3 font-semibold">Reklam</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Harcama</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Profil ziyareti</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Ziyaret</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Ziyaret maliyeti</th>
                          <th className={`${th} whitespace-nowrap px-2`}>15 sn+</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Sona indi</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Buton</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Forma girdi</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Başvuru</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Ziyaret → başvuru</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Başvuru maliyeti</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Randevu</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Randevu maliyeti</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Satış</th>
                          <th className={`${th} whitespace-nowrap px-2`}>Ciro</th>
                          <th className={`${th} whitespace-nowrap px-2`}>ROAS</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((c) => {
                          const best = bestCpl != null && c.spend && c.applications && (c.spend as number) / c.applications === bestCpl;
                          return (
                            <tr key={c.key} className="border-t border-[#e6e8ea]">
                              <td className="sticky left-0 z-10 min-w-[200px] max-w-[260px] break-words bg-white py-3 pr-3 font-semibold">{c.label}</td>
                              <td className={td}>{c.spend ? money(c.spend) : "—"}</td>
                              <td className={td}>{dash(c.profileVisits)}</td>
                              <td className={td}>{dash(c.visits)}</td>
                              <td className={td}>{maliyet(c.spend, c.visits)}</td>
                              <td className={td}>{dash(c.stay15)}<span className="text-gray-400">{c.stay15 ? ` ${oran(c.stay15, c.visits)}` : ""}</span></td>
                              <td className={td}>{dash(c.scrollEnd)}<span className="text-gray-400">{c.scrollEnd ? ` ${oran(c.scrollEnd, c.visits)}` : ""}</span></td>
                              <td className={td}>{dash(c.cta)}</td>
                              <td className={td}>{dash(c.formStart)}</td>
                              <td className={`${td} font-semibold`}>{dash(c.applications)}</td>
                              <td className={td}>{c.visits ? `${((c.applications / c.visits) * 100).toFixed(1)}%` : "—"}</td>
                              <td className={`${td} ${best ? "font-bold text-green-600" : ""}`}>{maliyet(c.spend, c.applications)}</td>
                              <td className={td}>{dash(c.booked)}</td>
                              <td className={td}>{maliyet(c.spend, c.booked)}</td>
                              <td className={td}>{dash(c.sales)}</td>
                              <td className={td}>{c.revenue > 0 ? money(c.revenue) : "—"}</td>
                              <td className={td}>{c.spend && c.revenue > 0 ? multiple(c.revenue / c.spend) : "—"}</td>
                            </tr>
                          );
                        })}
                        <tr className="border-t-2 border-[#0d204d] font-bold">
                          <td className="sticky left-0 z-10 bg-white py-3 pr-3">Toplam</td>
                          <td className={td}>{tot.spend ? money(tot.spend) : "—"}</td>
                          <td className={td}>{dash(tot.profile)}</td>
                          <td className={td}>{dash(tot.visits)}</td>
                          <td className={td}>{maliyet(tot.spend, tot.visits)}</td>
                          <td className={td}>{dash(tot.stay15)}<span className="font-normal text-gray-400">{tot.stay15 ? ` ${oran(tot.stay15, tot.visits)}` : ""}</span></td>
                          <td className={td}>{dash(tot.scrollEnd)}<span className="font-normal text-gray-400">{tot.scrollEnd ? ` ${oran(tot.scrollEnd, tot.visits)}` : ""}</span></td>
                          <td className={td}>{dash(tot.cta)}</td>
                          <td className={td}>{dash(tot.formStart)}</td>
                          <td className={td}>{dash(tot.applications)}</td>
                          <td className={td}>{tot.visits ? `${((tot.applications / tot.visits) * 100).toFixed(1)}%` : "—"}</td>
                          <td className={td}>{maliyet(tot.spend, tot.applications)}</td>
                          <td className={td}>{dash(tot.booked)}</td>
                          <td className={td}>{maliyet(tot.spend, tot.booked)}</td>
                          <td className={td}>{dash(tot.sales)}</td>
                          <td className={td}>{tot.revenue > 0 ? money(tot.revenue) : "—"}</td>
                          <td className={td}>{tot.spend && tot.revenue > 0 ? multiple(tot.revenue / tot.spend) : "—"}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })()}

            {data.creatives.length > 0 && (() => {
              const rows = data.creatives;
              const cplOf = (c: (typeof rows)[number]) => (c.spend && c.applications ? c.spend / c.applications : null);
              const cpls = rows.map(cplOf).filter((v): v is number => v != null);
              const bestCpl = cpls.length ? Math.min(...cpls) : null;
              const maxSpend = Math.max(1, ...rows.map((c) => c.spend || 0));
              const ratio = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
              return (
                <details className="mt-4 rounded-xl border border-[#e6e8ea] bg-white p-5">
                  <summary className="cursor-pointer text-sm font-bold uppercase tracking-wide">Kreatif Kırılımı — Kart görünümü</summary>
                  <p className="mt-1 text-xs text-gray-400">
                    Her kart bir reklam (ilk dokunuştaki reklam adı). Çubuklar o reklamın ziyaretçilerinin hangi adımda kaldığını gösterir. Yeşil rozet: en ucuz başvuru.
                  </p>
                  <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {rows.map((c) => {
                      const cpl = cplOf(c);
                      const best = cpl != null && cpl === bestCpl;
                      const steps = [
                        { k: "15 sn+ kaldı", v: c.stay15 },
                        { k: "Sona indi", v: c.scrollEnd },
                        { k: "Butona bastı", v: c.cta },
                        { k: "Forma girdi", v: c.formStart },
                        { k: "Başvurdu", v: c.applications },
                      ];
                      return (
                        <div key={c.key} className="min-w-0 rounded-xl border border-[#e6e8ea] bg-[#fafbfc] p-4">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="min-w-0 break-words text-sm font-bold leading-snug" title={c.label}>
                              {c.label}
                            </h3>
                            {best && (
                              <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                                en ucuz başvuru
                              </span>
                            )}
                          </div>

                          <div className="mt-3">
                            <div className="flex items-baseline justify-between gap-2 text-xs text-gray-500">
                              <span>Harcama</span>
                              <span className="font-semibold text-[#0d204d]">{c.spend ? money(c.spend) : "—"}</span>
                            </div>
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#e6e8ea]">
                              <div className="h-full rounded-full bg-[#0d204d]" style={{ width: `${Math.round(((c.spend || 0) / maxSpend) * 100)}%` }} />
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                            <div className="min-w-0 rounded-lg bg-white p-2">
                              <p className="text-lg font-bold tabular-nums">{c.applications || "—"}</p>
                              <p className="text-[11px] leading-tight text-gray-400">başvuru</p>
                              <p className="mt-1 break-words text-[11px] font-semibold text-gray-600">{cpl != null ? money(cpl) : "—"}</p>
                            </div>
                            <div className="min-w-0 rounded-lg bg-white p-2">
                              <p className="text-lg font-bold tabular-nums">{c.booked || "—"}</p>
                              <p className="text-[11px] leading-tight text-gray-400">randevu</p>
                              <p className="mt-1 break-words text-[11px] font-semibold text-gray-600">{c.spend && c.booked ? money(c.spend / c.booked) : "—"}</p>
                            </div>
                            <div className="min-w-0 rounded-lg bg-white p-2">
                              <p className="text-lg font-bold tabular-nums">{c.sales || "—"}</p>
                              <p className="text-[11px] leading-tight text-gray-400">satış</p>
                              <p className="mt-1 break-words text-[11px] font-semibold text-gray-600">{c.revenue > 0 ? money(c.revenue) : "—"}</p>
                            </div>
                          </div>

                          <div className="mt-4 space-y-1.5">
                            <div className="flex items-baseline justify-between text-xs">
                              <span className="text-gray-500">Sayfaya gelen</span>
                              <span className="font-semibold tabular-nums">{c.visits}</span>
                            </div>
                            {steps.map((st) => (
                              <div key={st.k}>
                                <div className="flex items-baseline justify-between gap-2 text-[11px] text-gray-500">
                                  <span>{st.k}</span>
                                  <span className="tabular-nums">
                                    {st.v} · %{ratio(st.v, c.visits)}
                                  </span>
                                </div>
                                <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[#e6e8ea]">
                                  <div className="h-full rounded-full bg-[#2f6fed]" style={{ width: `${ratio(st.v, c.visits)}%` }} />
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-[#e6e8ea] pt-2 text-[11px] text-gray-500">
                            <span>Ziyaret maliyeti: <b className="text-gray-700">{c.spend && c.visits ? money(c.spend / c.visits) : "—"}</b></span>
                            {c.profileVisits > 0 && <span>Profil ziyareti: <b className="text-gray-700">{c.profileVisits}</b></span>}
                            {c.spend && c.revenue > 0 && <span>ROAS: <b className="text-gray-700">{multiple(Math.round((c.revenue / c.spend) * 100) / 100)}</b></span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </details>
              );
            })()}

            {(() => {
              const rows = data.channels.filter((ch) => ch.visits + ch.applications + ch.booked + ch.sales > 0);
              const sum = (f: (c: (typeof rows)[number]) => number) => rows.reduce((t, c) => t + f(c), 0);
              const tot = {
                visits: sum((c) => c.visits),
                optins: sum((c) => c.optins),
                applications: sum((c) => c.applications),
                calendarViews: sum((c) => c.calendarViews),
                booked: sum((c) => c.booked),
                sales: sum((c) => c.sales),
                revenue: sum((c) => c.revenue),
              };
              const spend = data.kpi.spend;
              const dash = (n: number) => (n ? String(n) : "—");
              const maliyet = (n: number) => (spend && n ? money(spend / n) : "—");
              const th = "pb-2 text-right font-semibold";
              const td = "py-3 text-right tabular-nums";
              return (
                <section className="mt-4 rounded-xl border border-[#e6e8ea] bg-white p-5">
                  <h2 className="text-sm font-bold uppercase tracking-wide">Kanal Kırılımı</h2>
                  <p className="mt-1 text-xs text-gray-400">
                    Harcama kanallara bölünmez; toplam harcama aşağıda bütün olarak gösterilir. DM Funnel kişileri Meta trafik reklamından DM'e geldiği için Meta toplamı ikisini birlikte gösterir (toplam satırına iki kez eklenmez).
                  </p>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[820px] text-left text-sm">
                      <thead className="text-xs uppercase tracking-wide text-gray-400">
                        <tr>
                          <th className="pb-2 font-semibold">Kanal</th>
                          <th className={th}>Ziyaret</th>
                          {!mentorluk && <th className={th}>Opt-in</th>}
                          <th className={th}>Başvuru</th>
                          <th className={th}>Ziyaret → başvuru</th>
                          <th className={th}>Takvim</th>
                          <th className={th}>Randevu</th>
                          <th className={th}>Satış</th>
                          <th className={th}>Ciro</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((ch) => (
                          <tr key={ch.key} className="border-t border-[#e6e8ea]">
                            <td className="py-3 font-semibold">{ch.label}</td>
                            <td className={td}>{dash(ch.visits)}</td>
                            {!mentorluk && <td className={td}>{dash(ch.optins)}</td>}
                            <td className={`${td} font-semibold`}>{dash(ch.applications)}</td>
                            <td className={td}>{ch.visits ? `${((ch.applications / ch.visits) * 100).toFixed(1)}%` : "—"}</td>
                            <td className={td}>{dash(ch.calendarViews)}</td>
                            <td className={td}>{dash(ch.booked)}</td>
                            <td className={td}>{dash(ch.sales)}</td>
                            <td className={td}>{ch.revenue > 0 ? money(ch.revenue) : "—"}</td>
                          </tr>
                        ))}
                        {(() => {
                          const m = rows.filter((c) => c.key === "meta" || c.key === "dm");
                          if (m.length < 2) return null;
                          const a = (f: (c: (typeof rows)[number]) => number) => m.reduce((t, c) => t + f(c), 0);
                          const v = a((c) => c.visits);
                          const ap = a((c) => c.applications);
                          const rv = a((c) => c.revenue);
                          return (
                            <tr className="border-t border-[#e6e8ea] italic text-gray-600">
                              <td className="py-3">↳ Meta toplamı (reklam + DM)</td>
                              <td className={td}>{dash(v)}</td>
                              {!mentorluk && <td className={td}>{dash(a((c) => c.optins))}</td>}
                              <td className={td}>{dash(ap)}</td>
                              <td className={td}>{v ? `${((ap / v) * 100).toFixed(1)}%` : "—"}</td>
                              <td className={td}>{dash(a((c) => c.calendarViews))}</td>
                              <td className={td}>{dash(a((c) => c.booked))}</td>
                              <td className={td}>{dash(a((c) => c.sales))}</td>
                              <td className={td}>{rv > 0 ? money(rv) : "—"}</td>
                            </tr>
                          );
                        })()}
                        <tr className="border-t-2 border-[#0d204d] font-bold">
                          <td className="py-3">Toplam</td>
                          <td className={td}>{dash(tot.visits)}</td>
                          {!mentorluk && <td className={td}>{dash(tot.optins)}</td>}
                          <td className={td}>{dash(tot.applications)}</td>
                          <td className={td}>{tot.visits ? `${((tot.applications / tot.visits) * 100).toFixed(1)}%` : "—"}</td>
                          <td className={td}>{dash(tot.calendarViews)}</td>
                          <td className={td}>{dash(tot.booked)}</td>
                          <td className={td}>{dash(tot.sales)}</td>
                          <td className={td}>{tot.revenue > 0 ? money(tot.revenue) : "—"}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  {spend != null && spend > 0 && (
                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#e6e8ea] pt-4 text-sm md:grid-cols-5">
                      <div>
                        <p className="text-xs text-gray-400">Toplam harcama</p>
                        <p className="font-bold">{money(spend)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">Başvuru maliyeti</p>
                        <p className="font-bold">{maliyet(tot.applications)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">Randevu maliyeti</p>
                        <p className="font-bold">{maliyet(tot.booked)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">Satış maliyeti</p>
                        <p className="font-bold">{maliyet(tot.sales)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-400">ROAS</p>
                        <p className="font-bold">{tot.revenue > 0 ? multiple(tot.revenue / spend) : "—"}</p>
                      </div>
                    </div>
                  )}
                </section>
              );
            })()}
          </>
        )}
      </div>
    </div>
  );
}
