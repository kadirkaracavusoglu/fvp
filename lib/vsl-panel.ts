import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { BASVURU_SORULARI, MENTORLUK_SORULARI } from "@/lib/funnel";
import { getMetaSpend } from "@/lib/meta-insights";
import { getPanelOpportunities, getFirstContactTimes, type PanelOpp } from "@/lib/ghl-pipeline-sync";
import {
  getGhlBookings,
  getGhlContactIdentity,
  type GhlBooking,
} from "@/lib/ghl-appointments";
import { resolveFunnelPath, resolveBookingTouch } from "@/lib/funnel-attribution";
import { dropReviewTraffic } from "@/lib/traffic-quality";

export type PanelRange = "today" | "yesterday" | "week" | "month" | "launch" | "custom";

// Funnel'lar — panelde ayrı ayrı görüntülenir (event path / lead landing path ile filtre).
export type FunnelKey = "fitsistem" | "vaka-analizi" | "fitsistem-mentorluk";
export const PANEL_FUNNELS: { key: FunnelKey; label: string; prefixes: string[] }[] = [
  { key: "fitsistem", label: "Fitsistem", prefixes: ["/fitsistem", "/vsl"] },
  // A/B testi B varyantı (19 Eyl 2026): aynı video, yeni opt-in metni.
  { key: "vaka-analizi", label: "Hande Vaka Analizi", prefixes: ["/vaka-analizi"] },
  { key: "fitsistem-mentorluk", label: "Fitsistem Mentorluk", prefixes: ["/fitsistem-mentorluk"] },
];
// Panelde gösterilen funnel'lar (3 Ara 2026, Kadir: yalnız mentorluk kalsın).
// Diğerleri burada sınıflandırma için duruyor; verileri silinmedi.
export const GORUNEN_FUNNELS = PANEL_FUNNELS.filter((f) => f.key === "fitsistem-mentorluk");

type EventRow = {
  name: string;
  path: string | null;
  session_id: string | null;
  attribution: Record<string, string> | null;
  meta: Record<string, unknown> | null;
  created_at: string;
};

type LeadRow = {
  source?: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  form_type: string | null;
  cevaplar: Record<string, unknown> | null;
  attribution: Record<string, string> | null;
  created_at: string;
};

export type DailyPoint = { date: string; spend: number; applications: number; booked: number };

export type StageGroup = "won" | "hot" | "waiting" | "lost" | "cold" | "none";
export type QualityRow = {
  key: string;
  label: string;
  spend: number | null;
  applications: number;
  stages: Record<StageGroup, number>;
  /** Kazanıldı + Kapora + Düşünüyor */
  qualified: number;
};
export type QualityQuestion = {
  key: string;
  soru: string;
  options: string[];
  rows: { key: string; label: string; total: number; counts: number[] }[];
};
export type QualityPerson = {
  adKey: string;
  group: StageGroup;
  stage: string;
  /** Başvurudan randevu alana kadar geçen süre (dk); randevu yoksa null */
  toBookingMin: number | null;
  /** Başvurudan ilk temasa kadar geçen süre (dk); GHL "İlk Temas Saati" alanı boşsa null */
  firstContactMin: number | null;
  /** geldi | gelmedi | bekliyor | isaretsiz | iptal | yok */
  appt: string;
  lostReason: string | null;
  lost: boolean;
  createdDate: string;
  /** Başvuru saati (TR, 0-23) */
  createdHour: number;
};
export type FatigueAd = {
  key: string;
  label: string;
  days: { date: string; spend: number; impressions: number; clicks: number; apps: number }[];
};
export type LeadQuality = {
  ghlOk: boolean;
  rows: QualityRow[];
  questions: QualityQuestion[];
  people: QualityPerson[];
  fatigue: FatigueAd[];
  /** Demografi (Meta kırılımı); veri yoksa null */
  demo: DemoData | null;
};
export type DemoCell = { label: string; spend: number; impressions: number; clicks: number; leads: number; views: number };
export type DemoDim = "age" | "gender" | "placement" | "region";
/** Meta kırılımı reklam seti düzeyinde. all = tüm setlerin toplamı. */
export type DemoData = { period: string; all: Record<DemoDim, DemoCell[]>; sets: { name: string; dims: Record<DemoDim, DemoCell[]> }[] };

export type CheckItem = { text: string; detail: string };
export type PanelChecks = {
  /** Panel kendisi bulur: bugün sizi bekleyen işler */
  todos: { title: string; items: CheckItem[] }[];
  /** Supabase ↔ GHL uyumsuzlukları */
  mismatches: { title: string; items: CheckItem[] }[];
  /** GHL'ye ulaşılamadıysa false: kontrol yapılamadı */
  ghlOk: boolean;
};

export type FunnelStep = {
  key: string;
  label: string;
  count: number;
  pct: number | null;
  pctPrev?: number | null;
};

export type ChannelRow = {
  key: string;
  label: string;
  visits: number;
  optins: number;
  applications: number;
  calendarViews: number;
  booked: number;
  /** 16 Eyl 2026 — Mert panelinden taşındı: kanal tablosunda PARA yoktu,
   *  hangi kanalın kazandırdığı görünmüyordu. */
  sales: number;
  revenue: number;
  profileVisits: number;
  /** Harcama kanal bazında ölçülmüyor; tamamı ücretli kanala yazılır (Mert panelindeki kural). */
  spend: number;
  roas: number | null;
};

export type RecentLead = {
  name: string;
  email: string;
  phone: string;
  instagram: string;
  businessName: string;
  formType: string;
  channel: string;
  score: number | null;
  segment: string;
  goal: string;
  bottlenecks: string;
  utmSource: string;
  utmCampaign: string;
  utmContent: string;
  createdAt: string;
};

/** 5 Ara 2026 — reklam kreatifi (utm_content, ilk dokunuş) bazında huni. */
export type CreativeRow = {
  key: string;
  label: string;
  visits: number;
  stay15: number;
  scrollEnd: number;
  cta: number;
  formStart: number;
  applications: number;
  booked: number;
  sales: number;
  revenue: number;
  /** ad_daily'den (Meta raporu). Harcama yoksa null. */
  spend: number | null;
  profileVisits: number;
};

export type AnswerBreakdown = {
  key: string;
  label: string;
  total: number;
  answers: { label: string; count: number }[];
};

export type VslPanelData = {
  ok: boolean;
  error?: string;
  generatedAt: string;
  range: PanelRange;
  startDate: string;
  endDate: string;
  kpi: {
    visits: number;
    popupOpens: number;
    optins: number;
    plays: number;
    watch5m: number;
    applications: number;
    qualifiedApplications: number;
    hotApplications: number;
    calendarViews: number;
    calendarLoaded: number;
    calendarExternalClicks: number;
    thankyouViews: number;
    thankyouVideoClicks: number;
    booked: number;
    utmCaptured: number;
    spend: number | null;
    sales: number;
    revenue: number;
    reached: number;
    optinRate: number | null;
    playRate: number | null;
    watch5Rate: number | null;
    visitToApplicationRate: number | null;
    applicationRate: number | null;
    calendarLoadRate: number | null;
    bookedRate: number | null;
    optinCost: number | null;
    leadCost: number | null;
    appointmentCost: number | null;
    meetingCost: number | null;
    meetingsShowed: number;
    meetingsNoShow: number;
    meetingsUpcoming: number;
    meetingsUnmarked: number;
    attendanceRate: number | null;
    bookingToMeetingMinutes: number | null;
    bookingToMeetingAvgMinutes: number | null;
    bookingToMeetingMeasured: number;
    salesConversionRate: number | null;
    cpa: number | null;
    roas: number | null;
    reachRate: number | null;
    closeRate: number | null;
    leadToAppointmentMinutes: number | null;
    leadToAppointmentAvgMinutes: number | null;
    leadToAppointmentMeasured: number;
    leadToSaleMinutes: number | null;
    leadToSaleAvgMinutes: number | null;
    leadToSaleMeasured: number;
    utmRate: number | null;
    formStarts: number;
    formStartRate: number | null;
    formStartCost: number | null;
    /** Meta raporundan (ad_daily): reklamdan Instagram profiline gelenler. */
    profileVisits: number;
    igFollows: number;
    profileVisitCost: number | null;
    /** kadirkaracavusoglu.com/youtube (IG bio) tıklamaları, bot hariç */
    ytClicks: number;
    /** Aynı tarayıcının aynı gün tekrar tıklamaları tek sayılır (UA + gün) */
    ytClicksUnique: number;
    /** Hedef bağlantıya göre kırılım (ytbe.app kodu), yeniden eskiye */
    ytByTarget: { code: string; clicks: number; unique: number; last: string }[];
  };
  /** Önceki EŞİT UZUNLUKTA dönem (16 Eyl 2026 — Mert panelinden taşındı):
   *  rakamın iyi mi kötü mü olduğu ancak kıyasla anlaşılır. Hesap hafif tutuldu
   *  (yalnız 6 sayı), panelin açılış süresini bozmasın. */
  prev: { visits: number; optins: number; applications: number; booked: number; sales: number; revenue: number } | null;
  funnel: FunnelStep[];
  form: FunnelStep[];
  video: FunnelStep[];
  /** Sayfa ilgisi: kalış süresi + kaydırma derinliği (3 Ara 2026'dan itibaren ölçülüyor). */
  engagement: FunnelStep[];
  creatives: CreativeRow[];
  checks: PanelChecks;
  daily: DailyPoint[];
  leadQuality: LeadQuality | null;
  channels: ChannelRow[];
  questionBreakdown: AnswerBreakdown[];
  recentLeads: RecentLead[];
  trackingHealth: { label: string; value: string; state: "ok" | "warn" }[];
  /** Meta inceleme/önizleme ziyareti olarak sayımdan çıkarılan oturum sayısı. */
  filteredBotVisits: number;
};

const LAUNCH_DATE = "2026-08-14";
const PAGE_SIZE = 1000;

function trToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function startIso(date: string): string {
  return new Date(`${date}T00:00:00+03:00`).toISOString();
}

function resolveRange(range: PanelRange, custom?: { from?: string; to?: string }) {
  const today = trToday();
  const isDate = (v?: string): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (range === "custom" && custom && isDate(custom.from) && isDate(custom.to)) {
    let from = custom.from;
    let to = custom.to;
    if (from > to) [from, to] = [to, from]; // ters girilirse düzelt
    if (to > today) to = today; // geleceğe taşma engeli
    return {
      startDate: from,
      endDate: to,
      since: startIso(from),
      until: startIso(addDays(to, 1)),
    };
  }
  if (range === "today") {
    return {
      startDate: today,
      endDate: today,
      since: startIso(today),
      until: startIso(addDays(today, 1)),
    };
  }
  if (range === "yesterday") {
    const y = addDays(today, -1);
    return {
      startDate: y,
      endDate: y,
      since: startIso(y),
      until: startIso(today),
    };
  }
  if (range === "month") {
    const s = addDays(today, -29);
    return {
      startDate: s,
      endDate: today,
      since: startIso(s),
      until: startIso(addDays(today, 1)),
    };
  }
  if (range === "launch") {
    return {
      startDate: LAUNCH_DATE,
      endDate: today,
      since: startIso(LAUNCH_DATE),
      until: startIso(addDays(today, 1)),
    };
  }
  const s = addDays(today, -6);
  return {
    startDate: s,
    endDate: today,
    since: startIso(s),
    until: startIso(addDays(today, 1)),
  };
}

/** Önceki eşit uzunlukta dönemin özet sayıları. Hata olursa null — panel yine açılır. */
async function oncekiDonem(
  startDate: string,
  endDate: string,
  optinType: string,
  applicationType: string,
): Promise<VslPanelData["prev"]> {
  try {
    const gun = Math.max(
      1,
      Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1,
    );
    const oncekiBitis = addDays(startDate, -1);
    const oncekiBas = addDays(startDate, -gun);
    const [ev, ld] = await Promise.all([
      fetchAll<EventRow>("events", "name, session_id, path, meta, attribution, created_at", startIso(oncekiBas), startIso(addDays(oncekiBitis, 1))),
      fetchAll<LeadRow>("leads", "form_type, email, created_at", startIso(oncekiBas), startIso(addDays(oncekiBitis, 1))),
    ]);
    const satislar = uniqueEvents(ev, ["vsl_sale", "vsl_closed_won"]);
    return {
      visits: uniqueBy(dropReviewTraffic(ev).rows, "vsl_optin_view"),
      optins: uniqueLeadCount(ld, optinType),
      applications: uniqueLeadCount(ld, applicationType),
      booked: uniqueBy(ev, "vsl_calendar_booked"),
      sales: satislar.length,
      revenue: satislar.reduce((t, r) => t + eventRevenue(r), 0),
    };
  } catch {
    return null;
  }
}

async function fetchAll<T extends object>(
  table: "events" | "leads",
  select: string,
  since: string,
  until: string,
): Promise<T[]> {
  const db = supabaseAdmin;
  if (!db) return [];
  const page = (from: number, withCount: boolean) =>
    db
      .from(table)
      .select(select, withCount ? { count: "exact" } : undefined)
      .gte("created_at", since)
      .lt("created_at", until)
      .order("created_at", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
  // İlk sayfa toplam satır sayısını da getirir; kalan sayfalar PARALEL iner.
  const first = await page(0, true);
  if (first.error) throw new Error(`${table}: ${first.error.message}`);
  const all: T[] = [...((first.data ?? []) as unknown as T[])];
  const total = first.count ?? all.length;
  if (all.length < PAGE_SIZE || total <= PAGE_SIZE) return all;
  const offsets: number[] = [];
  for (let from = PAGE_SIZE; from < Math.min(total, 200000); from += PAGE_SIZE) offsets.push(from);
  const rest = await Promise.all(offsets.map((from) => page(from, false)));
  for (const res of rest) {
    if (res.error) throw new Error(`${table}: ${res.error.message}`);
    all.push(...((res.data ?? []) as unknown as T[]));
  }
  return all;
}

// Günlük reklam harcaması — sırayla: ad_daily → ad_spend → (çağıran Meta'ya düşer).
//
// `ad_daily` asıl kaynak: gün / funnel / adset / kreatif kırılımında tutulur,
// scripts/ad-daily-import.mjs ile Meta API'den veya CSV'den doldurulur.
// `ad_spend` eski, kırılımsız tablo — geriye dönük uyumluluk için okunmaya devam eder.
// İkisi de boşsa null döner ve panel Meta'ya fallback eder.
async function readSpendTable(
  table: "ad_daily" | "ad_spend",
  startDate: string,
  endDate: string,
  funnelKey: FunnelKey,
): Promise<number | null> {
  if (!supabaseAdmin) return null;
  try {
    const { data, error } = await supabaseAdmin
      .from(table)
      .select("spend,funnel,date")
      .gte("date", startDate)
      .lte("date", endDate);
    if (error || !data) return null;
    let total = 0;
    let any = false;
    for (const row of data as { spend: number | string; funnel: string | null }[]) {
      // funnel'ı boş/'all' olan satır her iki funnel'a da sayılır (eski ad_spend alışkanlığı).
      const f = row.funnel || "all";
      if (f === funnelKey || f === "all") {
        total += Number(row.spend) || 0;
        any = true;
      }
    }
    return any ? total : null;
  } catch {
    return null;
  }
}

async function getManualSpend(
  startDate: string,
  endDate: string,
  funnelKey: FunnelKey,
): Promise<number | null> {
  const daily = await readSpendTable("ad_daily", startDate, endDate, funnelKey);
  if (daily != null) return daily;
  return readSpendTable("ad_spend", startDate, endDate, funnelKey);
}

function uniqueBy(rows: EventRow[], name: string): number {
  const sessions = new Set<string>();
  let anonymous = 0;
  for (const row of rows) {
    if (row.name !== name) continue;
    if (row.session_id) sessions.add(row.session_id);
    else anonymous++;
  }
  return sessions.size + anonymous;
}

function uniqueAny(rows: EventRow[], names: string[]): number {
  const sessions = new Set<string>();
  let anonymous = 0;
  const wanted = new Set(names);
  for (const row of rows) {
    if (!wanted.has(row.name)) continue;
    if (row.session_id) sessions.add(row.session_id);
    else anonymous++;
  }
  return sessions.size + anonymous;
}

function uniqueLeadCount(rows: LeadRow[], formType: string): number {
  const emails = new Set<string>();
  let anonymous = 0;
  for (const row of rows) {
    if (row.form_type !== formType) continue;
    const email = (row.email || "").toLowerCase().trim();
    if (email) emails.add(email);
    else anonymous++;
  }
  return emails.size + anonymous;
}

function pct(part: number, whole: number): number | null {
  if (!whole) return null;
  return Math.round((part / whole) * 1000) / 10;
}

function cost(total: number | null, count: number): number | null {
  if (total == null || total <= 0 || count <= 0) return null;
  return Math.round(total / count);
}

function ratio(part: number, whole: number): number | null {
  return pct(part, whole);
}

function num(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const cleaned = value.replace(/[^\d.,-]/g, "").replace(",", ".");
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function identity(row: EventRow): string {
  const meta = row.meta || {};
  for (const key of [
    "opportunityId",
    "opportunity_id",
    "appointmentId",
    "appointment_id",
    "contactId",
    "contact_id",
    "email",
    "phone",
  ]) {
    const value = meta[key];
    if (typeof value === "string" && value.trim()) {
      return `${key}:${value.trim().toLowerCase()}`;
    }
  }
  return row.session_id || `${row.name}:${row.created_at}`;
}

function uniqueEvents(rows: EventRow[], names: string[]): EventRow[] {
  const wanted = new Set(names);
  const seen = new Set<string>();
  const out: EventRow[] = [];
  for (const row of rows) {
    if (!wanted.has(row.name)) continue;
    const id = identity(row);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out;
}

function eventRevenue(row: EventRow): number {
  const meta = row.meta || {};
  for (const key of ["revenue", "amount", "value", "saleValue", "price"]) {
    const value = num(meta[key]);
    if (value > 0) return value;
  }
  return 0;
}

function addIdentityKey(keys: Set<string>, prefix: string, value: unknown) {
  if (typeof value !== "string") return;
  const cleaned = value.trim().toLowerCase();
  if (!cleaned) return;
  keys.add(`${prefix}:${cleaned}`);
}

function addPhoneKey(keys: Set<string>, value: unknown) {
  if (typeof value !== "string") return;
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 7) keys.add(`phone:${digits}`);
}

function recordIdentityKeys(record?: Record<string, unknown> | null): string[] {
  const keys = new Set<string>();
  if (!record) return [];
  for (const key of [
    "contactId",
    "contact_id",
    "ghlContactId",
    "_ghl_contact_id",
  ]) {
    addIdentityKey(keys, "contact", record[key]);
  }
  for (const key of ["opportunityId", "opportunity_id"]) {
    addIdentityKey(keys, "opportunity", record[key]);
  }
  for (const key of ["appointmentId", "appointment_id"]) {
    addIdentityKey(keys, "appointment", record[key]);
  }
  for (const key of ["email", "contactEmail"]) {
    addIdentityKey(keys, "email", record[key]);
  }
  for (const key of ["phone", "contactPhone"]) {
    addPhoneKey(keys, record[key]);
  }
  return [...keys];
}

function leadIdentityKeys(row: LeadRow): string[] {
  const keys = new Set<string>();
  addIdentityKey(keys, "email", row.email);
  addPhoneKey(keys, row.phone);
  for (const key of recordIdentityKeys(row.cevaplar)) keys.add(key);
  return [...keys];
}

function eventIdentityKeys(row: EventRow): string[] {
  return recordIdentityKeys(row.meta);
}

function ms(value: string): number | null {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

type TimedSignal = {
  at: number;
  keys: string[];
};

function leadSignal(row: LeadRow): TimedSignal | null {
  const at = ms(row.created_at);
  const keys = leadIdentityKeys(row);
  if (at == null || !keys.length) return null;
  return { at, keys };
}

function eventSignal(row: EventRow): TimedSignal | null {
  const at = ms(row.created_at);
  const keys = eventIdentityKeys(row);
  if (at == null || !keys.length) return null;
  return { at, keys };
}

function uniquePersonLeads(rows: LeadRow[], formTypes: string[]): LeadRow[] {
  const wanted = new Set(formTypes);
  const seen = new Set<string>();
  const out: LeadRow[] = [];
  for (const row of rows) {
    if (!wanted.has(row.form_type || "")) continue;
    const keys = leadIdentityKeys(row);
    const id =
      keys.find((key) => key.startsWith("email:")) ||
      keys.find((key) => key.startsWith("phone:")) ||
      `${row.form_type}:${row.created_at}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(
    values.reduce((sum, value) => sum + value, 0) / values.length,
  );
}

function conversionTiming(leads: LeadRow[], signals: TimedSignal[]) {
  const signalMap = new Map<string, TimedSignal[]>();
  for (const signal of signals) {
    for (const key of signal.keys) {
      const list = signalMap.get(key) || [];
      list.push(signal);
      signalMap.set(key, list);
    }
  }
  for (const list of signalMap.values()) list.sort((a, b) => a.at - b.at);

  const minutes: number[] = [];
  for (const lead of leads) {
    const leadAt = ms(lead.created_at);
    if (leadAt == null) continue;
    let matchedAt: number | null = null;
    for (const key of leadIdentityKeys(lead)) {
      const list = signalMap.get(key) || [];
      const match = list.find((signal) => signal.at >= leadAt);
      if (!match) continue;
      matchedAt = matchedAt == null ? match.at : Math.min(matchedAt, match.at);
    }
    if (matchedAt == null) continue;
    minutes.push(Math.max(0, Math.round((matchedAt - leadAt) / 60000)));
  }

  return {
    measured: minutes.length,
    medianMinutes: median(minutes),
    avgMinutes: average(minutes),
  };
}

/** GHL randevusunu (isim) Supabase lead'ine isimden eşleyerek lead→randevu süresi.
 *  EK API ÇAĞRISI YOK — appts zaten booked sayımı için çekildi, leads zaten yüklü.
 *  Eşleme: randevu adının İLK kelimesi = lead ad'ı (opt-in yalnız ad topluyor);
 *  randevudan önceki EN ERKEN lead alınır. Aynı ad çakışırsa yaklaşık olur. */
function ghlNameTiming(appts: GhlBooking[] | undefined, leads: LeadRow[]) {
  const empty = {
    measured: 0,
    medianMinutes: null as number | null,
    avgMinutes: null as number | null,
  };
  if (!appts?.length) return empty;
  const norm = (s: string) =>
    (s || "").toLocaleLowerCase("tr").trim().replace(/\s+/g, " ");
  const minutes: number[] = [];
  for (const a of appts) {
    const apptFirst = norm(a.name).split(" ")[0];
    if (!apptFirst) continue;
    let leadMs: number | null = null;
    for (const l of leads) {
      const leadFirst = norm(l.first_name || "").split(" ")[0];
      if (!leadFirst || leadFirst !== apptFirst) continue;
      const t = new Date(l.created_at).getTime();
      if (!Number.isFinite(t) || t > a.bookedMs) continue;
      if (leadMs == null || t < leadMs) leadMs = t;
    }
    if (leadMs == null) continue;
    const m = Math.round((a.bookedMs - leadMs) / 60000);
    if (m >= 0 && m < 365 * 1440) minutes.push(m);
  }
  return {
    measured: minutes.length,
    medianMinutes: median(minutes),
    avgMinutes: average(minutes),
  };
}

// Fitsistem ve Vaka-Analizi AYNI GHL takvimini kullanıyor → takvimdeki randevular
// funnel'a ayrılmadan sayılırsa iki panel de ikisinin randevusunu görür.
// Kişinin e-posta/telefonu GHL'den okunur, ilk inişi Supabase lead kaydından
// çözülür (satış webhook'uyla aynı kural).
type FunnelBooking = GhlBooking & { attribution: Record<string, string> | null };

// Randevu, kişinin EN SON lead kaydındaki funnel'a yazılır (son dokunuş); kayıt yoksa Fitsistem.
async function bookingsForFunnel(
  appts: GhlBooking[] | undefined,
  funnelKey: FunnelKey,
): Promise<FunnelBooking[]> {
  if (!appts?.length) return [];
  const wanted = `/${funnelKey}`;
  const resolved = await Promise.all(
    appts.map(async (a) => {
      const { email, phone } = await getGhlContactIdentity(a.contactId);
      const touch = await resolveBookingTouch(email, phone);
      const p = touch.path;
      const path =
        !p ? "/fitsistem"
        : p === "/vaka-analizi" || p.startsWith("/vaka-analizi/") ? "/vaka-analizi"
        : p === "/fitsistem-mentorluk" || p.startsWith("/fitsistem-mentorluk/") ? "/fitsistem-mentorluk"
        : p === "/fitsistem" || p.startsWith("/fitsistem/") || p.startsWith("/vsl") ? "/fitsistem"
        : p; // kaldırılan funnel'lar hiçbir panele düşmez
      return { appt: { ...a, attribution: touch.attribution }, path };
    }),
  );
  return resolved.filter((r) => r.path === wanted).map((r) => r.appt);
}

// Görüşme katılımı GHL randevu durumundan okunur (görüşmeyi yapan işaretler).
const TAKIP_ASAMALARI = new Set(["1. Hatırlatma", "2. Hatırlatma", "3. Hatırlatma", "Düşünüyor", "Kapora", "Ulaşılamadı", "Randevu Almadı"]);

function gunOnce(iso: string | null) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.floor((Date.now() - t) / 86400000) : null;
}

function trTarih(ms: number) {
  return new Date(ms).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
}

/** Supabase ↔ GHL kontrolü: bekleyen işler + uyumsuzluklar. Hata olursa ghlOk=false. */
async function buildChecks(opts: {
  appts: GhlBooking[];
  leads: LeadRow[];
  startMs: number;
  endMs: number;
}): Promise<PanelChecks> {
  const empty: PanelChecks = { todos: [], mismatches: [], ghlOk: false };
  const opps = await getPanelOpportunities();
  if (!opps) return empty;
  const now = Date.now();
  const norm = (v: string) => (v || "").toLocaleLowerCase("tr").trim().replace(/\s+/g, " ");
  const digits = (v: string) => (v || "").replace(/\D/g, "").slice(-10);
  const leadEmails = new Set(opts.leads.map((l) => norm(l.email || "")).filter(Boolean));
  const leadPhones = new Set(opts.leads.map((l) => digits(l.phone || "")).filter((p) => p.length >= 10));
  const leadFirst = new Set(opts.leads.map((l) => norm(l.first_name || "").split(" ")[0]).filter(Boolean));

  const todos: PanelChecks["todos"] = [];
  const mismatches: PanelChecks["mismatches"] = [];

  const unmarked = opts.appts.filter((a) => a.status !== "showed" && a.status !== "noshow" && a.status !== "cancelled" && a.startMs != null && a.startMs < now);
  if (unmarked.length) todos.push({ title: "Görüşmesi işaretlenmemiş (geldi / gelmedi seçilmeli)", items: unmarked.map((a) => ({ text: a.name || "—", detail: a.startMs ? trTarih(a.startMs) : "" })) });

  const upcoming = opts.appts.filter((a) => a.status !== "cancelled" && a.startMs != null && a.startMs >= now).sort((a, b) => (a.startMs || 0) - (b.startMs || 0));
  if (upcoming.length) todos.push({ title: "Yaklaşan görüşmeler", items: upcoming.map((a) => ({ text: a.name || "—", detail: a.startMs ? trTarih(a.startMs) : "" })) });

  const takip = opps.filter((o) => o.status === "open" && TAKIP_ASAMALARI.has(o.stage));
  const grup = new Map<string, PanelOpp[]>();
  for (const o of takip) grup.set(o.stage, [...(grup.get(o.stage) || []), o]);
  const sira = ["Kapora", "Düşünüyor", "1. Hatırlatma", "2. Hatırlatma", "3. Hatırlatma", "Ulaşılamadı", "Randevu Almadı"];
  for (const stage of sira) {
    const list = grup.get(stage);
    if (!list?.length) continue;
    todos.push({
      title: `CRM'de "${stage}" aşamasında bekleyen`,
      items: list.map((o) => {
        const g = gunOnce(o.stageChangedAt);
        return { text: o.name || "—", detail: g == null ? "" : g === 0 ? "bugün" : `${g} gündür bu aşamada` };
      }),
    });
  }

  // Uyumsuzluk 1: GHL randevusu var, Supabase'de başvuru kaydı yok (ad eşleşmesi)
  const randevuKayitsiz = opts.appts.filter((a) => {
    const first = norm(a.name).split(" ")[0];
    return first && !leadFirst.has(first);
  });
  if (randevuKayitsiz.length) mismatches.push({ title: "GHL'de randevusu var ama sitede başvuru kaydı yok", items: randevuKayitsiz.map((a) => ({ text: a.name || "—", detail: a.startMs ? trTarih(a.startMs) : "" })) });

  // Uyumsuzluk 2: bu dönemde CRM'e girmiş ama Supabase'de başvurusu yok
  const kayitsiz = opps.filter((o) => {
    const t = o.createdAt ? new Date(o.createdAt).getTime() : NaN;
    if (!Number.isFinite(t) || t < opts.startMs || t > opts.endMs) return false;
    const e = norm(o.email);
    const p = digits(o.phone);
    return !(e && leadEmails.has(e)) && !(p.length >= 10 && leadPhones.has(p));
  });
  if (kayitsiz.length) mismatches.push({ title: "Dönem içinde CRM'e girmiş ama Supabase'de başvuru kaydı yok", items: kayitsiz.map((o) => ({ text: o.name || "—", detail: o.stage })) });

  // Uyumsuzluk 3: Kazanıldı ama tutar yok / sales tablosuyla farklı
  const kazanilan = opps.filter((o) => o.stage === "Kazanıldı" || o.status === "won");
  if (kazanilan.length && supabaseAdmin) {
    const { data } = await supabaseAdmin.from("sales").select("ghl_opportunity_id, value").in("ghl_opportunity_id", kazanilan.map((o) => o.id));
    const byId = new Map(((data || []) as { ghl_opportunity_id: string; value: number | string }[]).map((r) => [r.ghl_opportunity_id, Number(r.value) || 0]));
    const items: CheckItem[] = [];
    for (const o of kazanilan) {
      if (!o.value) items.push({ text: o.name || "—", detail: "Kazanıldı ama CRM'de tutar girilmemiş" });
      else if (!byId.has(o.id)) items.push({ text: o.name || "—", detail: "CRM'de kazanıldı ama Supabase satış kaydı yok (senkron bekliyor)" });
      else if (byId.get(o.id) !== o.value) items.push({ text: o.name || "—", detail: `tutar farklı: CRM ${Math.round(o.value).toLocaleString("tr-TR")} TL · Supabase ${Math.round(byId.get(o.id) || 0).toLocaleString("tr-TR")} TL` });
    }
    if (items.length) mismatches.push({ title: "Satış kayıtları tutmuyor", items });
  }

  return { todos, mismatches, ghlOk: true };
}

const STAGE_GROUP: Record<string, StageGroup> = {
  Kazanıldı: "won",
  Kapora: "hot",
  Düşünüyor: "hot",
  Kaybedildi: "lost",
  İlgisiz: "cold",
  Ulaşılamadı: "cold",
};

/** Kreatif × Lead Kalite: CRM aşaması (Kadir'in kararları) + form cevapları, reklam bazında. */
async function loadDemo(): Promise<DemoData | null> {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("ad_breakdown").select("date,campaign,dimension,value,spend,impressions,clicks,meta_leads,landing_views").eq("funnel", "fitsistem-mentorluk").limit(5000);
  if (!data?.length) return null;
  const dims: DemoDim[] = ["age", "gender", "placement", "region"];
  const empty = () => ({ age: [], gender: [], placement: [], region: [] }) as Record<DemoDim, DemoCell[]>;
  const add = (list: DemoCell[], label: string, r: { spend: number; impressions: number; clicks: number; meta_leads: number; landing_views?: number }) => {
    const c = list.find((x) => x.label === label) || (list[list.push({ label, spend: 0, impressions: 0, clicks: 0, leads: 0, views: 0 }) - 1]);
    c.views += r.landing_views || 0;
    c.spend += Number(r.spend) || 0; c.impressions += r.impressions || 0; c.clicks += r.clicks || 0; c.leads += r.meta_leads || 0;
  };
  const all = empty();
  const bySet = new Map<string, Record<DemoDim, DemoCell[]>>();
  for (const r of data as any[]) {
    if (!dims.includes(r.dimension)) continue;
    add(all[r.dimension as DemoDim], r.value, r);
    const m = bySet.get(r.campaign) || empty();
    bySet.set(r.campaign, m);
    add(m[r.dimension as DemoDim], r.value, r);
  }
  const dates = [...new Set((data as any[]).map((r) => r.date))].sort();
  return { period: `${dates[0]} sonrası`, all, sets: [...bySet].map(([name, d]) => ({ name, dims: d })).sort((a, b) => a.name.localeCompare(b.name, "tr", { numeric: true })) };
}

async function buildLeadQuality(opts: {
  leads: LeadRow[];
  creatives: CreativeRow[];
  sorular: typeof MENTORLUK_SORULARI;
  appts: GhlBooking[];
  adRows: { date?: string | null; creative: string | null; spend: number | string; impressions?: number | string | null; clicks?: number | string | null }[];
}): Promise<LeadQuality> {
  const opps = await getPanelOpportunities();
  const norm = (v: string) => (v || "").toLocaleLowerCase("tr").trim().replace(/\s+/g, " ");
  const normAd = (v: string) => v.toLowerCase().replace(/\s+v\d+\s*$/, "").replace(/\s+/g, " ").trim();
  const digits = (v: string) => (v || "").replace(/\D/g, "").slice(-10);
  const ads = opts.creatives.filter((c) => !c.key.startsWith("kanal:"));
  const byAd = new Map<string, CreativeRow>();
  for (const c of ads) if (c.key !== "diger") byAd.set(normAd(c.label), c);
  const diger = ads.find((c) => c.key === "diger");

  const oppByEmail = new Map<string, PanelOpp>();
  const oppByPhone = new Map<string, PanelOpp>();
  for (const o of opps || []) {
    const later = (a?: PanelOpp) => !a || (o.stageChangedAt || "") > (a.stageChangedAt || "");
    if (o.email && later(oppByEmail.get(o.email))) oppByEmail.set(o.email, o);
    const p = digits(o.phone);
    if (p.length >= 10 && later(oppByPhone.get(p))) oppByPhone.set(p, o);
  }

  const empty = (): Record<StageGroup, number> => ({ won: 0, hot: 0, waiting: 0, lost: 0, cold: 0, none: 0 });
  const rows = new Map<string, QualityRow>();
  const rowFor = (c: CreativeRow) => {
    let r = rows.get(c.key);
    if (!r) {
      r = { key: c.key, label: c.label, spend: c.spend, applications: 0, stages: empty(), qualified: 0 };
      rows.set(c.key, r);
    }
    return r;
  };
  // Seçilen sorular için cevap sayaçları
  const qKeys = ["asama", "is_modeli", "hedef_12_ay", "darbogazlar", "neden_simdi", "yatirim"];
  const questions = qKeys
    .map((k) => opts.sorular.find((q) => q.key === k))
    .filter((q): q is (typeof opts.sorular)[number] => Boolean(q && q.secenekler?.length));
  const qCounts = new Map<string, Map<string, number[]>>(); // soru -> reklamKey -> sayaçlar
  const adLabel = new Map<string, string>();

  const seen = new Set<string>();
  for (const l of opts.leads) {
    if (l.form_type !== "vsl_basvuru") continue;
    const idKey = (l.email || "").toLowerCase() || digits(l.phone || "");
    if (idKey && seen.has(idKey)) continue;
    if (idKey) seen.add(idKey);
    const ck = creativeKey(l.attribution);
    if (!ck.startsWith("meta:")) continue; // yalnız Meta reklamları (DM ve organik matriste yok)
    const row = byAd.get(normAd(creativeLabel(ck))) || diger;
    if (!row) continue;
    adLabel.set(row.key, row.label);
    const q = rowFor(row);
    q.applications += 1;
    const opp = (l.email && oppByEmail.get(l.email.toLowerCase())) || oppByPhone.get(digits(l.phone || ""));
    let g: StageGroup = "none";
    if (opp) g = opp.status === "won" ? "won" : STAGE_GROUP[opp.stage] || "waiting";
    q.stages[g] += 1;
    if (g === "won" || g === "hot") q.qualified += 1;

    for (const qu of questions) {
      const val = l.cevaplar?.[qu.key];
      const vals = Array.isArray(val) ? val : typeof val === "string" ? [val] : [];
      let perAd = qCounts.get(qu.key);
      if (!perAd) qCounts.set(qu.key, (perAd = new Map()));
      let arr = perAd.get(row.key);
      if (!arr) perAd.set(row.key, (arr = qu.secenekler!.map(() => 0)));
      for (const v of vals) {
        const idx = qu.secenekler!.findIndex((o) => o.deger === v);
        if (idx >= 0) arr[idx] += 1;
      }
    }
  }

  const people: QualityPerson[] = [];
  const apptByContact = new Map<string, GhlBooking>();
  const firstContact = await getFirstContactTimes((opps || []).map((o) => o.contactId));
  for (const a of opts.appts) if (a.contactId && a.status !== "cancelled" && !apptByContact.has(a.contactId)) apptByContact.set(a.contactId, a);
  const cancelledByContact = new Set(opts.appts.filter((a) => a.status === "cancelled").map((a) => a.contactId));
  const nowMs = Date.now();
  const trDate = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
  const leadsPerDay = new Map<string, Map<string, number>>(); // adKey -> date -> sayı
  const seen2 = new Set<string>();
  for (const l of opts.leads) {
    if (l.form_type !== "vsl_basvuru") continue;
    const idKey = (l.email || "").toLowerCase() || digits(l.phone || "");
    if (idKey && seen2.has(idKey)) continue;
    if (idKey) seen2.add(idKey);
    const ck = creativeKey(l.attribution);
    if (!ck.startsWith("meta:")) continue;
    const row = byAd.get(normAd(creativeLabel(ck))) || diger;
    if (!row) continue;
    const createdMs = new Date(l.created_at).getTime();
    const opp = (l.email && oppByEmail.get(l.email.toLowerCase())) || oppByPhone.get(digits(l.phone || ""));
    let g: StageGroup = "none";
    if (opp) g = opp.status === "won" ? "won" : STAGE_GROUP[opp.stage] || "waiting";
    const ap = opp?.contactId ? apptByContact.get(opp.contactId) : undefined;
    let appt = "yok";
    if (ap) appt = ap.status === "showed" ? "geldi" : ap.status === "noshow" ? "gelmedi" : ap.startMs != null && ap.startMs > nowMs ? "bekliyor" : "isaretsiz";
    else if (opp?.contactId && cancelledByContact.has(opp.contactId)) appt = "iptal";
    const toBooking = ap && Number.isFinite(createdMs) && ap.bookedMs >= createdMs ? Math.round((ap.bookedMs - createdMs) / 60000) : null;
    people.push({
      adKey: row.key,
      group: g,
      stage: opp?.stage || "CRM'de yok",
      toBookingMin: toBooking,
      firstContactMin: (() => { const t = opp?.contactId ? firstContact.get(opp.contactId) : undefined; return t != null && Number.isFinite(createdMs) && t >= createdMs ? Math.round((t - createdMs) / 60000) : null; })(),
      appt,
      lostReason: opp?.lostReason || null,
      lost: opp?.status === "lost" || opp?.stage === "Kaybedildi" || opp?.stage === "İlgisiz",
      createdDate: Number.isFinite(createdMs) ? trDate(createdMs) : "",
      createdHour: Number.isFinite(createdMs) ? Number(new Date(createdMs).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Istanbul" })) % 24 : 0,
    });
    if (Number.isFinite(createdMs)) {
      let m = leadsPerDay.get(row.key);
      if (!m) leadsPerDay.set(row.key, (m = new Map()));
      m.set(trDate(createdMs), (m.get(trDate(createdMs)) || 0) + 1);
    }
  }
  // Yorgunluk: reklam başına günlük harcama/gösterim/tık/başvuru
  const fat = new Map<string, FatigueAd>();
  const fatDays = new Map<string, Map<string, { spend: number; impressions: number; clicks: number }>>();
  for (const a of opts.adRows) {
    const label = (a.creative || "").trim();
    if (!label || !a.date) continue;
    const row = byAd.get(normAd(label));
    if (!row) continue;
    if (!fat.has(row.key)) fat.set(row.key, { key: row.key, label: row.label, days: [] });
    let m = fatDays.get(row.key);
    if (!m) fatDays.set(row.key, (m = new Map()));
    const d = String(a.date).slice(0, 10);
    const c = m.get(d) || { spend: 0, impressions: 0, clicks: 0 };
    c.spend += Number(a.spend) || 0;
    c.impressions += Number(a.impressions) || 0;
    c.clicks += Number(a.clicks) || 0;
    m.set(d, c);
  }
  for (const [k, f] of fat) {
    const m = fatDays.get(k)!;
    f.days = [...m.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, v]) => ({ date, ...v, apps: leadsPerDay.get(k)?.get(date) || 0 }));
  }

  const qrows = [...rows.values()].sort((a, b) => Number(a.key === "diger") - Number(b.key === "diger") || (b.spend || 0) - (a.spend || 0));
  return {
    ghlOk: Boolean(opps),
    people,
    fatigue: [...fat.values()].sort((a, b) => b.days.reduce((t, d) => t + d.spend, 0) - a.days.reduce((t, d) => t + d.spend, 0)),
    demo: await loadDemo(),
    rows: qrows,
    questions: questions.map((qu) => ({
      key: qu.key,
      soru: qu.soru,
      options: qu.secenekler!.map((o) => o.deger),
      rows: qrows.map((r) => {
        const counts = qCounts.get(qu.key)?.get(r.key) || qu.secenekler!.map(() => 0);
        return { key: r.key, label: r.label, total: r.applications, counts };
      }),
    })),
  };
}

function meetingStats(appts: GhlBooking[]) {
  const now = Date.now();
  let showed = 0;
  let noShow = 0;
  let upcoming = 0;
  let unmarked = 0;
  const leadTimes: number[] = [];
  for (const a of appts) {
    if (a.status === "showed") showed += 1;
    else if (a.status === "noshow") noShow += 1;
    else if (a.startMs != null && a.startMs > now) upcoming += 1;
    else unmarked += 1;
    if (a.startMs != null && a.startMs >= a.bookedMs) {
      leadTimes.push(Math.round((a.startMs - a.bookedMs) / 60000));
    }
  }
  return {
    showed,
    noShow,
    upcoming,
    unmarked,
    attendanceRate: pct(showed, showed + noShow),
    bookingToMeeting: {
      measured: leadTimes.length,
      medianMinutes: median(leadTimes),
      avgMinutes: average(leadTimes),
    },
  };
}

// Kanal tespitinde İLK dokunuşu kullan.
// Neden: son-dokunuş utm_* alanları eziliyor. Reklamı görüp siteye gelen, sonra
// Instagram profilindeki bio linkiyle dönüp opt-in bırakan kişide reklamın izi
// siliniyor ve dönüşüm organik görünüyordu. captureAttribution artık ilk
// kampanyalı dokunuşu first_* alanlarında donduruyor; burada onu tercih ediyoruz.
const FIRST_TOUCH_LIFT = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "utm_id",
  "fbclid",
  "gclid",
  "ttclid",
  "msclkid",
] as const;

function firstTouchAttr(
  attr?: Record<string, string> | null,
): Record<string, string> {
  if (!attr) return {};
  const lifted: Record<string, string> = {};
  for (const field of FIRST_TOUCH_LIFT) {
    const v = attr[`first_${field}`];
    if (typeof v === "string" && v) lifted[field] = v;
  }
  // İlk dokunuş kaydı yoksa (düzeltmeden önceki eski kayıtlar) son dokunuşa düş.
  return Object.keys(lifted).length ? lifted : attr;
}

function channelKey(attr?: Record<string, string> | null): string {
  const a = firstTouchAttr(attr);
  const source = (a.utm_source || "").toLowerCase();
  const medium = (a.utm_medium || "").toLowerCase();
  // ÖDENEN mi ORGANİK mi: yalnızca utm_medium ayırt eder.
  // fbclid'e bakmak YANLIŞ — Instagram organik bio linklerine de fbclid ekliyor,
  // bu yüzden bedava bio trafiği "Meta reklam" olarak sayılıyordu.
  const paid = /paid|cpc|ppc|ads?$/.test(medium);

  // DM funnel: koçlarla DM'den konuşulup CRM'e elle eklenen kişiler (utm_source=dm).
  if (source === "dm") return "dm";
  if (/email|beehiiv|bulten|newsletter/.test(source) || /email/.test(medium))
    return "email";
  if (/google|youtube|yt/.test(source) || (a.gclid && paid)) return "google";
  if (/tiktok|tt$/.test(source)) return paid ? "tiktok" : "tiktok_organik";
  if (/meta|facebook|fb|instagram|ig/.test(source))
    return paid ? "meta" : "instagram";
  return "organik";
}

function hasCampaign(attr?: Record<string, string> | null): boolean {
  if (!attr) return false;
  const a = firstTouchAttr(attr);
  return Boolean(
    a.utm_source || a.utm_campaign || a.utm_content || a.fbclid || a.gclid,
  );
}

/** Reklam kreatifinin adı (ilk dokunuş utm_content). Ücretli değilse kanal adı. */
function creativeKey(attr?: Record<string, string> | null): string {
  const kanal = channelKey(attr);
  if (kanal !== "meta") return `kanal:${kanal}`;
  let c = firstTouchAttr(attr).utm_content || "";
  try {
    c = decodeURIComponent(c.replace(/\+/g, " "));
  } catch {
    /* bozuk kodlama — ham değer kalır */
  }
  c = c.replace(/\s+/g, " ").trim();
  if (!c || /\{\{.*\}\}/.test(c)) return "meta:?";
  return `meta:${c}`;
}

function creativeLabel(key: string): string {
  if (key === "meta:?") return "Meta reklam (kreatif adı yok)";
  if (key.startsWith("meta:")) return key.slice(5);
  const kanal = key.slice(6);
  return CHANNEL_LABELS[kanal] || kanal;
}

const CHANNEL_LABELS: Record<string, string> = {
  meta: "Meta reklam",
  google: "Google / YouTube",
  tiktok: "TikTok reklam",
  tiktok_organik: "TikTok organik",
  email: "E-posta",
  instagram: "Instagram organik (bio)",
  organik: "Organik / direkt",
  dm: "DM Funnel (Meta trafik reklamından)",
};

function bump(
  map: Map<string, ChannelRow>,
  key: string,
  field: keyof Pick<
    ChannelRow,
    "visits" | "optins" | "applications" | "calendarViews" | "booked"
  >,
) {
  const row = bosSatir(map, key);
  row[field] += 1;
  map.set(key, row);
}

function bosSatir(map: Map<string, ChannelRow>, key: string): ChannelRow {
  return (
    map.get(key) || {
      key,
      label: CHANNEL_LABELS[key] || key,
      visits: 0,
      optins: 0,
      applications: 0,
      calendarViews: 0,
      booked: 0,
      sales: 0,
      revenue: 0,
      profileVisits: 0,
      spend: 0,
      roas: null,
    }
  );
}

/** Satış ve ciroyu kanala ekle (sayaç değil, tutar). */
function bumpPara(map: Map<string, ChannelRow>, key: string, ciro: number) {
  const row = bosSatir(map, key);
  row.sales += 1;
  row.revenue += ciro;
  map.set(key, row);
}

function leadName(row: LeadRow): string {
  return `${row.first_name || ""} ${row.last_name || ""}`.trim() || "—";
}

function instagram(row: LeadRow): string {
  const val = row.cevaplar?.instagram;
  return typeof val === "string" ? val : "";
}

function textAnswer(row: LeadRow, key: string): string {
  const val = row.cevaplar?.[key];
  if (typeof val === "string") return val;
  if (Array.isArray(val))
    return val.filter((v) => typeof v === "string").join(", ");
  return "";
}

function leadScore(row: LeadRow): number | null {
  const val = row.cevaplar?._lead_score;
  return typeof val === "number" ? val : null;
}

function leadSegment(row: LeadRow): string {
  const val = row.cevaplar?._lead_segment;
  return typeof val === "string" ? val : "";
}

function uniqueLeadRows(rows: LeadRow[], formType: string): LeadRow[] {
  const seen = new Set<string>();
  const out: LeadRow[] = [];
  for (const row of rows) {
    if (row.form_type !== formType) continue;
    const email = (row.email || "").toLowerCase().trim();
    const id = email || `${row.created_at}:${row.phone || ""}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(row);
  }
  return out;
}

function answerBreakdown(rows: LeadRow[], sorular = BASVURU_SORULARI): AnswerBreakdown[] {
  const keys = ["asama", "gelir", "darbogazlar", "yatirim", "karar_hizi"];
  return keys
    .map((key) => {
      const question = sorular.find((s) => s.key === key);
      const counts = new Map<string, number>();
      for (const row of rows) {
        const value = row.cevaplar?.[key];
        const values = Array.isArray(value)
          ? value
          : typeof value === "string"
            ? [value]
            : [];
        for (const item of values) {
          if (typeof item !== "string" || !item.trim()) continue;
          counts.set(item, (counts.get(item) || 0) + 1);
        }
      }
      return {
        key,
        label: question?.soru || key,
        total: [...counts.values()].reduce((a, b) => a + b, 0),
        answers: [...counts.entries()]
          .map(([label, count]) => ({ label, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 5),
      };
    })
    .filter((row) => row.total > 0);
}

function formLabel(type?: string | null): string {
  if (type === "vsl_basvuru") return "Başvuru";
  if (type === "vsl_randevu") return "Randevu";
  return "Opt-in";
}

export async function getVslPanelData(
  range: PanelRange,
  funnelKey: FunnelKey = "fitsistem",
  custom?: { from?: string; to?: string },
): Promise<VslPanelData> {
  const r = resolveRange(range, custom);
  const base: VslPanelData = {
    ok: false,
    generatedAt: new Date().toISOString(),
    range,
    startDate: r.startDate,
    endDate: r.endDate,
    kpi: {
      visits: 0,
      popupOpens: 0,
      optins: 0,
      plays: 0,
      watch5m: 0,
      applications: 0,
      qualifiedApplications: 0,
      hotApplications: 0,
      calendarViews: 0,
      calendarLoaded: 0,
      calendarExternalClicks: 0,
      thankyouViews: 0,
      thankyouVideoClicks: 0,
      booked: 0,
      utmCaptured: 0,
      spend: null,
      sales: 0,
      revenue: 0,
      reached: 0,
      optinRate: null,
      playRate: null,
      watch5Rate: null,
      visitToApplicationRate: null,
      applicationRate: null,
      calendarLoadRate: null,
      bookedRate: null,
      optinCost: null,
      leadCost: null,
      appointmentCost: null,
      meetingCost: null,
      meetingsShowed: 0,
      meetingsNoShow: 0,
      meetingsUpcoming: 0,
      meetingsUnmarked: 0,
      attendanceRate: null,
      bookingToMeetingMinutes: null,
      bookingToMeetingAvgMinutes: null,
      bookingToMeetingMeasured: 0,
      salesConversionRate: null,
      cpa: null,
      roas: null,
      reachRate: null,
      closeRate: null,
      leadToAppointmentMinutes: null,
      leadToAppointmentAvgMinutes: null,
      leadToAppointmentMeasured: 0,
      leadToSaleMinutes: null,
      leadToSaleAvgMinutes: null,
      leadToSaleMeasured: 0,
      utmRate: null,
      formStarts: 0,
      formStartRate: null,
      formStartCost: null,
      profileVisits: 0,
      igFollows: 0,
      profileVisitCost: null,
      ytClicks: 0,
      ytClicksUnique: 0,
      ytByTarget: [],
    },
    prev: null,
    funnel: [],
    form: [],
    video: [],
    engagement: [],
    creatives: [],
    checks: { todos: [], mismatches: [], ghlOk: false },
    daily: [],
    leadQuality: null,
    channels: [],
    questionBreakdown: [],
    recentLeads: [],
    trackingHealth: [],
    filteredBotVisits: 0,
  };

  if (!supabaseAdmin) return { ...base, error: "Supabase env tanımlı değil." };

  try {
    // Önceki dönem ana sorgularla AYNI ANDA başlar (eskiden sırayla bekliyordu).
    const prevPromise = oncekiDonem(r.startDate, r.endDate, "vsl_optin", "vsl_basvuru");
    // Harcama ve GHL randevuları da eş zamanlı başlar (eskiden olaylardan SONRA, sırayla).
    // Hata olursa aşağıdaki await aynen fırlatır; .catch yalnızca "işlenmemiş reddetme"yi önler.
    const spendPromise = (async () => {
      const manualSpend = await getManualSpend(r.startDate, r.endDate, funnelKey);
      const metaSpend = manualSpend == null ? await getMetaSpend(r.startDate, r.endDate) : null;
      return { manualSpend, metaSpend };
    })();
    const apptsPromise = (async () => {
      const ghl = await getGhlBookings(r.since, r.until);
      const funnelAppts = await bookingsForFunnel(ghl?.appts, funnelKey);
      return { ghl, funnelAppts };
    })();
    spendPromise.catch(() => {});
    apptsPromise.catch(() => {});
    const [eventsRaw, leadsRaw] = await Promise.all([
      fetchAll<EventRow>(
        "events",
        "name,path,session_id,attribution,meta,created_at",
        r.since,
        r.until,
      ),
      fetchAll<LeadRow>(
        "leads",
        "first_name,last_name,email,phone,form_type,cevaplar,attribution,created_at,source",
        r.since,
        r.until,
      ),
    ]);

    // Funnel filtresi — iki funnel aynı event isimlerini paylaştığı için path ile ayır.
    // Event: fired-path (/fitsistem* vs /vaka-hande*). Lead: attribution landing_path.
    // vaka-hande AÇIK path ister; fitsistem legacy/null'ı da kapsar (geçmiş veri korunur).
    const prefixes = PANEL_FUNNELS.find((f) => f.key === funnelKey)?.prefixes ?? ["/fitsistem", "/vsl"];
    // Yolu olmayan eski kayıtlar yalnız Fitsistem'e sayılır; diğer funnel'lar AÇIK yol ister.
    const acceptsLegacy = funnelKey === "fitsistem";
    const inFunnel = (p?: string | null): boolean => {
      // Tam sınır: "/fitsistem" öneki "/fitsistem-…" ile başlayan başka yolları YAKALAMAMALI.
      if (p && prefixes.some((pre) => p === pre || p.startsWith(`${pre}/`))) return true;
      return acceptsLegacy && !p;
    };
    const OPTIN_TYPE = "vsl_optin";
    const APPLICATION_TYPE = "vsl_basvuru";
    // Meta inceleme/önizleme ziyaretleri sayımdan çıkarılır (kural: lib/traffic-quality.ts).
    const funnelEvents = eventsRaw.filter((e) => inFunnel(e.path));
    const { rows: events, removed: filteredBotVisits } = dropReviewTraffic(funnelEvents);
    const leads = leadsRaw.filter((l) => {
      // Kaldırılan MACFit funnel'ının eski lead'leri DB'de duruyor; panelde sayılmaz.
      if (l.form_type === "macfit_optin" || l.attribution?.funnel === "fitsistem_macfit_vaka") return false;
      const a = (l.attribution || {}) as Record<string, unknown>;
      // funnel_override: elle düzeltilmiş kaynak (bkz. lib/funnel-attribution.ts).
      const override =
        typeof a.funnel_override === "string" && a.funnel_override
          ? a.funnel_override === "vaka-hande"
            ? "/vaka-hande" // kaldırılan funnel: hiçbir panele düşmez, eski kayıt yanlışlıkla Fitsistem'e sayılmasın
            : a.funnel_override === "vaka-analizi"
            ? "/vaka-analizi"
            : a.funnel_override === "fitsistem-mentorluk"
            ? "/fitsistem-mentorluk"
            : "/fitsistem"
          : null;
      const lp =
        override ||
        (typeof a.first_landing_path === "string" && a.first_landing_path) ||
        (typeof a.landing_path === "string" && a.landing_path) ||
        null;
      return inFunnel(lp);
    });

    const visits = uniqueBy(events, "vsl_optin_view");
    const popupOpens = uniqueBy(events, "vsl_optin_cta_click");
    const plays = uniqueBy(events, "vsl_play");
    const unmute = uniqueBy(events, "vsl_unmute");
    const watch1m = uniqueAny(events, ["vsl_min1", "vsl_sn60"]);
    const watch3m = uniqueAny(events, ["vsl_min3"]);
    const watch5m = uniqueAny(events, ["vsl_min5", "vsl_sn300"]);
    const watch10m = uniqueAny(events, ["vsl_min10", "vsl_sn600"]);
    const watch15m = uniqueAny(events, ["vsl_min15", "vsl_sn900"]);
    const watch50 = uniqueBy(events, "vsl_50");
    const cta = uniqueBy(events, "cta_click");
    const formStart = uniqueBy(events, "vsl_basvuru_start");
    const formS1 = uniqueBy(events, "vsl_basvuru_s1");
    const formSorulari = funnelKey === "fitsistem-mentorluk" ? MENTORLUK_SORULARI : BASVURU_SORULARI;
    const formBottleneckStep =
      formSorulari.findIndex((s) => s.key === "darbogazlar") + 1;
    const formInvestmentStep =
      formSorulari.findIndex((s) => s.key === "yatirim") + 1;
    const contactStep = formSorulari.length + 1;
    const formBottleneck =
      formBottleneckStep > 0
        ? uniqueBy(events, `vsl_basvuru_s${formBottleneckStep}`)
        : 0;
    const formInvestment =
      formInvestmentStep > 0
        ? uniqueBy(events, `vsl_basvuru_s${formInvestmentStep}`)
        : 0;
    const formContact = uniqueAny(events, [
      "vsl_basvuru_contact_view",
      `vsl_basvuru_s${contactStep}`,
    ]);
    const formSubmitEvent = uniqueBy(events, "vsl_basvuru_submit");
    const calendarViews = uniqueBy(events, "vsl_calendar_view");
    const calendarLoaded = uniqueBy(events, "vsl_calendar_loaded");
    const calendarExternalClicks = uniqueBy(
      events,
      "vsl_calendar_external_click",
    );
    const thankyouViews = uniqueBy(events, "vsl_thankyou_view");
    const thankyouVideoClicks = uniqueBy(events, "vsl_thankyou_video_click");
    const bookedEvent = uniqueBy(events, "vsl_calendar_booked");
    const reachedRows = uniqueEvents(events, ["vsl_reached"]);
    const saleRows = uniqueEvents(events, ["vsl_sale", "vsl_closed_won"]);
    const reached = reachedRows.length;
    const sales = saleRows.length;
    const revenue = saleRows.reduce((sum, row) => sum + eventRevenue(row), 0);
    // Harcama: önce manuel (Supabase ad_spend, funnel bazlı), yoksa Meta'ya düş.
    const { manualSpend, metaSpend } = await spendPromise;
    const spend = manualSpend != null ? manualSpend : metaSpend?.ok ? metaSpend.spend : null;

    // Reklam satırları (ad_daily): kampanya bazında harcama + profil ziyareti.
    // "TRAFİK" kampanyası profil trafiği içindir → DM Funnel kanalının harcaması sayılır.
    type AdRow = { date?: string | null; impressions?: number | string | null; clicks?: number | string | null; campaign: string | null; creative: string | null; spend: number | string; profile_visits?: number | string | null; ig_follows?: number | string | null };
    let adRowsAll: AdRow[] = [];
    try {
      const { data } = await supabaseAdmin
        .from("ad_daily")
        .select("date,campaign,creative,spend,impressions,clicks,profile_visits,ig_follows")
        .eq("funnel", funnelKey)
        .gte("date", r.startDate)
        .lte("date", r.endDate);
      adRowsAll = (data || []) as AdRow[];
    } catch {
      adRowsAll = [];
    }
    const trafikMi = (a: AdRow) => /traf[iıİI]k|traffic/i.test(a.campaign || "");
    const sayi = (v: unknown) => Number(v) || 0;
    const trafikSpend = adRowsAll.filter(trafikMi).reduce((t, a) => t + sayi(a.spend), 0);
    const trafikProfil = adRowsAll.filter(trafikMi).reduce((t, a) => t + sayi(a.profile_visits), 0);
    const profileVisitsTotal = adRowsAll.reduce((t, a) => t + sayi(a.profile_visits), 0);
    const igFollowsTotal = adRowsAll.reduce((t, a) => t + sayi(a.ig_follows), 0);

    // IG bio → YouTube yönlendirme tıklamaları (app/youtube/route.ts yazar).
    let ytClicks = 0;
    let ytClicksUnique = 0;
    let ytByTarget: { code: string; clicks: number; unique: number; last: string }[] = [];
    try {
      const { data } = await supabaseAdmin
        .from("events")
        .select("ua,meta,created_at")
        .eq("name", "yt_yonlendirme")
        .gte("created_at", r.since)
        .lt("created_at", r.until)
        .limit(10000);
      const gercek = (data || []).filter((e: any) => e?.meta?.bot !== true);
      ytClicks = gercek.length;
      ytClicksUnique = new Set(gercek.map((e: any) => `${e.ua || ""}|${String(e.created_at).slice(0, 10)}`)).size;
      const byT = new Map<string, { clicks: number; u: Set<string>; last: string }>();
      for (const e of gercek as any[]) {
        const code = (String(e?.meta?.hedef || "").match(/ytbe\.app\/([^?/#]+)/) || [])[1] || "bilinmiyor";
        const o = byT.get(code) || { clicks: 0, u: new Set<string>(), last: "" };
        o.clicks++;
        o.u.add(`${e.ua || ""}|${String(e.created_at).slice(0, 10)}`);
        if (String(e.created_at) > o.last) o.last = String(e.created_at);
        byT.set(code, o);
      }
      ytByTarget = [...byT].map(([code, o]) => ({ code, clicks: o.clicks, unique: o.u.size, last: o.last })).sort((a, b) => b.last.localeCompare(a.last));
    } catch {}

    // Önceki eşit dönem (hafif sorgu) — KPI oklarını besler.
    const prev = await prevPromise;

    const optins = uniqueLeadCount(leads, OPTIN_TYPE);
    const applicationRows = uniqueLeadRows(leads, APPLICATION_TYPE);
    const timingLeadRows = uniquePersonLeads(leads, [OPTIN_TYPE, APPLICATION_TYPE]);
    const appointmentSignals = [
      ...leads
        .filter((row) => row.form_type === "vsl_randevu")
        .map(leadSignal)
        .filter((signal): signal is TimedSignal => Boolean(signal)),
      ...events
        .filter((row) => row.name === "vsl_calendar_booked")
        .map(eventSignal)
        .filter((signal): signal is TimedSignal => Boolean(signal)),
    ];
    const saleSignals = saleRows
      .map(eventSignal)
      .filter((signal): signal is TimedSignal => Boolean(signal));
    const leadToAppointmentSignal = conversionTiming(
      timingLeadRows,
      appointmentSignals,
    );
    const leadToSale = conversionTiming(timingLeadRows, saleSignals);
    const applications = applicationRows.length;
    // Randevu: GHL takviminden (webhook'a bağımsız). TEK çağrı hem sayı hem süre için.
    const { ghl, funnelAppts } = await apptsPromise;
    const meetings = meetingStats(funnelAppts);
    // Günlük seri: harcama (ad_daily) + başvuru (leads) + randevu (GHL, booked günü) — TR günü.
    const trGun = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
    const dailyMap = new Map<string, DailyPoint>();
    {
      const d0 = new Date(r.startDate + "T00:00:00Z").getTime();
      const d1 = new Date(r.endDate + "T00:00:00Z").getTime();
      for (let t = d0; t <= d1 && dailyMap.size < 400; t += 86400000) {
        const k = new Date(t).toISOString().slice(0, 10);
        dailyMap.set(k, { date: k, spend: 0, applications: 0, booked: 0 });
      }
    }
    for (const a of adRowsAll) {
      const p = a.date ? dailyMap.get(String(a.date).slice(0, 10)) : undefined;
      if (p) p.spend += sayi(a.spend);
    }
    const seenApp = new Set<string>();
    for (const l of leads) {
      if (l.form_type !== "vsl_basvuru") continue;
      const key = (l.email || l.phone || "").toLowerCase();
      if (key && seenApp.has(key)) continue;
      if (key) seenApp.add(key);
      const t = new Date(l.created_at).getTime();
      const p = Number.isFinite(t) ? dailyMap.get(trGun(t)) : undefined;
      if (p) p.applications += 1;
    }
    for (const a of funnelAppts) {
      const p = dailyMap.get(trGun(a.bookedMs));
      if (p) p.booked += 1;
    }
    for (const l of leads) {
      if (l.form_type === "vsl_randevu" && l.source === "dm-manuel") {
        const t = new Date(l.created_at).getTime();
        const p = Number.isFinite(t) ? dailyMap.get(trGun(t)) : undefined;
        if (p) p.booked += 1;
      }
    }
    const daily = [...dailyMap.values()];
    const checks: PanelChecks = { todos: [], mismatches: [], ghlOk: false }; // arayüzden kaldırıldı (Kadir 8 Ara)
    // DM funnel randevuları (Kadir bildirir) siteden/GHL takviminden gelmez → ayrıca eklenir.
    const dmRandevuLeads = leads.filter((l) => l.form_type === "vsl_randevu" && l.source === "dm-manuel");
    const booked =
      Math.max(
        uniqueLeadCount(leads.filter((l) => l.source !== "dm-manuel"), "vsl_randevu"),
        bookedEvent,
        funnelAppts.length,
      ) + dmRandevuLeads.length;
    // Lead→randevu süresi: funnel'a ait GHL randevusunu isimden lead'e eşle.
    // Eşleşme yoksa eldeki webhook sinyaline düş.
    const ghlTiming = ghlNameTiming(funnelAppts, leads);
    const leadToAppointment =
      ghlTiming.measured > 0 ? ghlTiming : leadToAppointmentSignal;
    const qualifiedApplications = applicationRows.filter((row) => {
      const score = leadScore(row) || 0;
      return score >= 5 || /Yüksek|Orta/.test(leadSegment(row));
    }).length;
    const hotApplications = applicationRows.filter((row) => {
      const score = leadScore(row) || 0;
      return score >= 8 || /Yüksek/.test(leadSegment(row));
    }).length;
    const utmCaptured = uniqueLeadRows(leads, OPTIN_TYPE)
      .concat(applicationRows)
      .filter((row, index, arr) => {
        const email = (row.email || "").toLowerCase().trim();
        return (
          hasCampaign(row.attribution) &&
          arr.findIndex(
            (r) => (r.email || "").toLowerCase().trim() === email,
          ) === index
        );
      }).length;

    const vslFunnel: FunnelStep[] = [
      { key: "visit", label: "VSL sayfasını gördü", count: visits, pct: 100 },
      {
        key: "popup",
        label: "Video kilidini açmak istedi",
        count: popupOpens,
        pct: pct(popupOpens, visits),
        pctPrev: pct(popupOpens, visits),
      },
      {
        key: "optin",
        label: "Opt-in bıraktı",
        count: optins,
        pct: pct(optins, visits),
        pctPrev: pct(optins, popupOpens),
      },
      {
        key: "play",
        label: "Videoyu oynattı",
        count: plays,
        pct: pct(plays, visits),
        pctPrev: pct(plays, optins),
      },
      {
        key: "watch5",
        label: "5 dakika izledi",
        count: watch5m,
        pct: pct(watch5m, visits),
        pctPrev: pct(watch5m, plays),
      },
      {
        key: "cta",
        label: "Başvuru CTA tıkladı",
        count: cta,
        pct: pct(cta, visits),
        pctPrev: pct(cta, watch5m),
      },
      {
        key: "apply",
        label: "Başvuruyu tamamladı",
        count: applications,
        pct: pct(applications, visits),
        pctPrev: pct(applications, cta || formStart),
      },
      {
        key: "calendar",
        label: "Takvimi gördü",
        count: calendarViews,
        pct: pct(calendarViews, visits),
        pctPrev: pct(calendarViews, applications),
      },
      {
        key: "thankyou",
        label: "Teşekkür sayfasını gördü",
        count: thankyouViews,
        pct: pct(thankyouViews, visits),
        pctPrev: pct(thankyouViews, calendarViews),
      },
      {
        key: "booked",
        label: "Randevu aldı",
        count: booked,
        pct: pct(booked, visits),
        pctPrev: pct(booked, calendarViews),
      },
    ];

    // Sayfa ilgisi (kalış + kaydırma) — mentorluk LP'sinde 3 Ara 2026'dan beri ölçülüyor.
    const stay5 = uniqueBy(events, "page_sure_5s");
    const stay15 = uniqueBy(events, "page_sure_15s");
    const stay30 = uniqueBy(events, "page_sure_30s");
    const stay60 = uniqueBy(events, "page_sure_60s");
    const scroll50 = uniqueBy(events, "page_scroll_50");
    const scrollEnd = uniqueBy(events, "page_scroll_100");
    const engagement: FunnelStep[] =
      stay5 + scroll50 === 0
        ? []
        : [
            { key: "visit", label: "Sayfaya geldi (ölçüm 3 Ara 19:22'de başladı)", count: visits, pct: 100 },
            { key: "s5", label: "5 sn+ kaldı", count: stay5, pct: pct(stay5, visits) },
            { key: "s15", label: "15 sn+ kaldı", count: stay15, pct: pct(stay15, visits), pctPrev: pct(stay15, stay5) },
            { key: "s30", label: "30 sn+ kaldı", count: stay30, pct: pct(stay30, visits), pctPrev: pct(stay30, stay15) },
            { key: "s60", label: "1 dk+ kaldı", count: stay60, pct: pct(stay60, visits), pctPrev: pct(stay60, stay30) },
            { key: "scroll50", label: "Sayfanın yarısına indi", count: scroll50, pct: pct(scroll50, visits) },
            { key: "scroll100", label: "Sayfanın sonuna indi", count: scrollEnd, pct: pct(scrollEnd, visits), pctPrev: pct(scrollEnd, scroll50) },
          ];

    // Mentorluk'ta opt-in/kilit adımı yok → ana huni gerçek adımlarla kurulur.
    const mentorlukFunnel: FunnelStep[] = [
      { key: "visit", label: "Sayfaya geldi", count: visits, pct: 100 },
      { key: "stay15", label: "15 sn+ kaldı", count: stay15, pct: pct(stay15, visits), pctPrev: pct(stay15, visits) },
      { key: "cta", label: "Başvuru butonuna bastı", count: cta, pct: pct(cta, visits), pctPrev: pct(cta, stay15) },
      { key: "formStart", label: "Forma girdi", count: formStart, pct: pct(formStart, visits), pctPrev: pct(formStart, cta) },
      { key: "apply", label: "Başvuruyu gönderdi", count: applications, pct: pct(applications, visits), pctPrev: pct(applications, formStart) },
      { key: "calendar", label: "Takvimi gördü", count: calendarViews, pct: pct(calendarViews, visits), pctPrev: pct(calendarViews, applications) },
      { key: "booked", label: "Randevu aldı", count: booked, pct: pct(booked, visits), pctPrev: pct(booked, calendarViews) },
      { key: "sale", label: "Satış", count: sales, pct: pct(sales, visits), pctPrev: pct(sales, booked) },
    ];
    const isMentorluk = funnelKey === "fitsistem-mentorluk";
    const funnel = isMentorluk ? mentorlukFunnel : vslFunnel;

    const vslForm: FunnelStep[] = [
      { key: "start", label: "Forma girdi", count: formStart, pct: 100 },
      {
        key: "s1",
        label: "İlk soruyu gördü",
        count: formS1,
        pct: pct(formS1, formStart),
        pctPrev: pct(formS1, formStart),
      },
      {
        key: "bottleneck",
        label: "Darboğaz sorusuna geldi",
        count: formBottleneck,
        pct: pct(formBottleneck, formStart),
        pctPrev: pct(formBottleneck, formS1),
      },
      {
        key: "investment",
        label: "Yatırım sorusuna geldi",
        count: formInvestment,
        pct: pct(formInvestment, formStart),
        pctPrev: pct(formInvestment, formBottleneck),
      },
      {
        key: "contact",
        label: "İletişim ekranına geldi",
        count: formContact,
        pct: pct(formContact, formStart),
        pctPrev: pct(formContact, formInvestment),
      },
      {
        key: "submit",
        label: "Başvuruyu gönderdi",
        count: applications || formSubmitEvent,
        pct: pct(applications || formSubmitEvent, formStart),
        pctPrev: pct(applications || formSubmitEvent, formContact),
      },
    ];

    // Mentorluk: her soru ayrı satır → kişinin hangi soruda bıraktığı görünür.
    const KISA: Record<string, string> = {
      asama: "Aşama sorusu",
      is_modeli: "Koçluk modeli sorusu",
      hedef_12_ay: "90 gün hedefi sorusu",
      darbogazlar: "Zorlanılan konu sorusu",
      neden_simdi: "Neden şimdi sorusu",
      yatirim: "Fiyat sorusu (30.000 TL)",
    };
    const mentorlukForm: FunnelStep[] = [{ key: "start", label: "Forma girdi", count: formStart, pct: 100 }];
    // Koşullu (bazılarına atlanan) soru bir önceki adım sayılmaz → oranlar %100'ü aşmaz.
    let oncekiSabit = formStart;
    formSorulari.forEach((soru, i) => {
      const count = uniqueBy(events, `vsl_basvuru_s${i + 1}`);
      const kosullu = Boolean(soru.atla);
      mentorlukForm.push({
        key: `s${i + 1}`,
        label: (KISA[soru.key] || soru.key) + (kosullu ? " (yalnız bazılarına)" : ""),
        count,
        pct: pct(count, formStart),
        pctPrev: kosullu ? null : pct(count, oncekiSabit),
      });
      if (!kosullu) oncekiSabit = count;
    });
    mentorlukForm.push(
      {
        key: "contact",
        label: "İletişim ekranı",
        count: formContact,
        pct: pct(formContact, formStart),
        pctPrev: pct(formContact, oncekiSabit),
      },
      {
        key: "submit",
        label: "Başvuruyu gönderdi",
        count: applications || formSubmitEvent,
        pct: pct(applications || formSubmitEvent, formStart),
        pctPrev: pct(applications || formSubmitEvent, formContact),
      },
    );
    // Not: koşullu atlanan sorular (ör. 2. soru) bazı kişilerde hiç görünmez; o satır düşük çıkar.
    const form = isMentorluk ? mentorlukForm : vslForm;

    const video: FunnelStep[] = [
      {
        key: "play",
        label: "Oynattı",
        count: plays,
        pct: pct(plays, optins || visits),
      },
      {
        key: "unmute",
        label: "Sesi açtı",
        count: unmute,
        pct: pct(unmute, plays),
        pctPrev: pct(unmute, plays),
      },
      {
        key: "min1",
        label: "1 dakika",
        count: watch1m,
        pct: pct(watch1m, plays),
        pctPrev: pct(watch1m, unmute || plays),
      },
      {
        key: "min3",
        label: "3 dakika",
        count: watch3m,
        pct: pct(watch3m, plays),
        pctPrev: pct(watch3m, watch1m),
      },
      {
        key: "min5",
        label: "5 dakika",
        count: watch5m,
        pct: pct(watch5m, plays),
        pctPrev: pct(watch5m, watch3m),
      },
      {
        key: "min10",
        label: "10 dakika",
        count: watch10m,
        pct: pct(watch10m, plays),
        pctPrev: pct(watch10m, watch5m),
      },
      {
        key: "min15",
        label: "15 dakika",
        count: watch15m,
        pct: pct(watch15m, plays),
        pctPrev: pct(watch15m, watch10m),
      },
      {
        key: "half",
        label: "%50",
        count: watch50,
        pct: pct(watch50, plays),
        pctPrev: pct(watch50, watch5m),
      },
    ];

    const channelMap = new Map<string, ChannelRow>();
    const seenVisits = new Set<string>();
    for (const event of events) {
      if (event.name !== "vsl_optin_view") continue;
      const id = event.session_id || `${event.created_at}-${event.path}`;
      if (seenVisits.has(id)) continue;
      seenVisits.add(id);
      bump(channelMap, channelKey(event.attribution), "visits");
    }
    const seenCalendar = new Set<string>();
    for (const event of events) {
      if (event.name !== "vsl_calendar_view") continue;
      const id = event.session_id || `${event.created_at}-${event.path}`;
      if (seenCalendar.has(id)) continue;
      seenCalendar.add(id);
      bump(channelMap, channelKey(event.attribution), "calendarViews");
    }
    const seenLead = new Set<string>();
    for (const lead of leads) {
      const type = lead.form_type || "";
      if (![OPTIN_TYPE, APPLICATION_TYPE, "vsl_randevu"].includes(type)) continue;
      const email = (lead.email || "").toLowerCase().trim();
      const id = `${type}:${email || lead.created_at}`;
      if (seenLead.has(id)) continue;
      seenLead.add(id);
      const key = channelKey(lead.attribution);
      if (type === OPTIN_TYPE) bump(channelMap, key, "optins");
      if (type === APPLICATION_TYPE) bump(channelMap, key, "applications");
      if (type === "vsl_randevu") bump(channelMap, key, "booked");
    }

    // Randevu kanal kırılımı GHL takviminden (eski `vsl_randevu` olayı siteden kalktı).
    // GHL randevusu varsa kanal sayısı yalnız ondan; yoksa yukarıdaki eski sinyal kalır.
    if (funnelAppts.length > 0) {
      for (const row of channelMap.values()) row.booked = 0;
      for (const a of funnelAppts) bump(channelMap, channelKey(a.attribution), "booked");
      for (const l of dmRandevuLeads) bump(channelMap, channelKey(l.attribution), "booked");
    }

    // 💰 Satış + ciro kanal bazında (16 Eyl 2026 — Mert panelinden taşındı).
    // Satış olayı (vsl_sale / vsl_closed_won) kendi attribution'ını taşıyor,
    // kanal aynı first-touch kuralıyla çıkarılıyor → kanal tablosuyla tutarlı.
    for (const row of saleRows) bumpPara(channelMap, channelKey(row.attribution), eventRevenue(row));
    // Harcama kanal kırılımlı ölçülmüyor (Meta toplamı / manuel giriş) → tamamı
    // "meta" satırına yazılır; organik kanalın ROAS'ı bu yüzden boş kalır.
    // Harcama kanala BAĞLANMAZ (Kadir 8 Ara): toplam harcama bütün olarak kpi.spend'te; kanal satırlarında harcama/ROAS yok.
    for (const row of channelMap.values()) {
      row.roas = row.spend > 0 && row.revenue > 0 ? Math.round((row.revenue / row.spend) * 100) / 100 : null;
    }

    // 🎨 Kreatif kırılımı — ilk dokunuş utm_content (kanal tablosuyla aynı kural).
    const creativeMap = new Map<string, CreativeRow>();
    const creativeRow = (key: string): CreativeRow => {
      let row = creativeMap.get(key);
      if (!row) {
        row = { key, label: creativeLabel(key), visits: 0, stay15: 0, scrollEnd: 0, cta: 0, formStart: 0, applications: 0, booked: 0, sales: 0, revenue: 0, spend: null, profileVisits: 0 };
        creativeMap.set(key, row);
      }
      return row;
    };
    const CREATIVE_EVENTS: Record<string, keyof CreativeRow> = {
      vsl_optin_view: "visits",
      page_sure_15s: "stay15",
      page_scroll_100: "scrollEnd",
      cta_click: "cta",
      vsl_basvuru_start: "formStart",
    };
    const seenCreative = new Set<string>();
    for (const event of events) {
      const field = CREATIVE_EVENTS[event.name];
      if (!field) continue;
      const id = `${event.name}:${event.session_id || `${event.created_at}-${event.path}`}`;
      if (seenCreative.has(id)) continue;
      seenCreative.add(id);
      (creativeRow(creativeKey(event.attribution))[field] as number) += 1;
    }
    for (const row of applicationRows) creativeRow(creativeKey(row.attribution)).applications += 1;
    for (const a of funnelAppts) creativeRow(creativeKey(a.attribution)).booked += 1;
    for (const row of saleRows) {
      const c = creativeRow(creativeKey(row.attribution));
      c.sales += 1;
      c.revenue += eventRevenue(row);
    }
    // Kreatif harcaması: ad_daily (Meta raporu). Ad adı sonundaki " v2" gibi ekler atılarak
    // utm_content adıyla eşlenir ("Macfit v2" ↔ "Macfit").
    const normAd = (v: string) => v.toLowerCase().replace(/\s+v\d+\s*$/, "").replace(/\s+/g, " ").trim();
    try {
      const adRows = adRowsAll.filter((x) => !trafikMi(x));
      const adSpend = new Map<string, { label: string; spend: number; pv: number }>();
      for (const a of adRows) {
        const label = (a.creative || "").trim();
        if (!label) continue;
        const k = normAd(label);
        const cur = adSpend.get(k) || { label, spend: 0, pv: 0 };
        cur.spend += Number(a.spend) || 0;
        cur.pv += Number(a.profile_visits) || 0;
        adSpend.set(k, cur);
      }
      for (const [k, v] of adSpend) {
        const hit = [...creativeMap.values()].find((c) => c.key.startsWith("meta:") && normAd(c.label) === k);
        const row = hit || creativeRow(`meta:${v.label}`);
        row.spend = (row.spend || 0) + v.spend;
        row.profileVisits += v.pv;
      }
    } catch {
      /* harcama okunamazsa kreatif tablosu harcamasız gösterilir */
    }

    // Tek tük ziyaretli eski/yanlış etiketli kreatifler "Diğer" satırında toplanır.
    const diger: CreativeRow = { key: "diger", label: "Diğer reklamlar (adı okunamayan / 3'ten az ziyaret)", visits: 0, stay15: 0, scrollEnd: 0, cta: 0, formStart: 0, applications: 0, booked: 0, sales: 0, revenue: 0, spend: null, profileVisits: 0 };
    const anaKreatifler: CreativeRow[] = [];
    for (const c of creativeMap.values()) {
      if (c.key.startsWith("kanal:")) continue; // kanal satırları kreatif tablosunda yok (yalnız reklamlar)
      if (c.visits + c.formStart + c.applications + c.booked + c.sales === 0 && !(c.spend && c.spend > 0)) continue;
      if (c.key !== "meta:?" && (c.visits >= 3 || c.applications + c.booked + c.sales > 0 || (c.spend || 0) > 0)) {
        anaKreatifler.push(c);
        continue;
      }
      for (const f of ["visits", "stay15", "scrollEnd", "cta", "formStart", "applications", "booked", "sales", "revenue", "profileVisits"] as const) diger[f] += c[f];
    }
    if (diger.visits + diger.formStart > 0) anaKreatifler.push(diger);
    const creatives = anaKreatifler
      .sort((a, b) => Number(a.key === "diger") - Number(b.key === "diger") || (b.spend || 0) - (a.spend || 0) || b.applications - a.applications || b.visits - a.visits);

    const leadQuality = isMentorluk
      ? await buildLeadQuality({ leads, creatives, sorular: MENTORLUK_SORULARI, appts: funnelAppts, adRows: adRowsAll.filter((x) => !trafikMi(x)) }).catch((e) => { console.error("leadQuality:", e instanceof Error ? e.stack : e); return null; })
      : null;

    const recentLeads = leads
      .filter(
        (l) => l.form_type === APPLICATION_TYPE || l.form_type === "vsl_randevu",
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 20)
      .map((l) => ({
        name: leadName(l),
        email: l.email || "",
        phone: l.phone || "",
        instagram: instagram(l),
        businessName: textAnswer(l, "businessName"),
        formType: formLabel(l.form_type),
        channel:
          CHANNEL_LABELS[channelKey(l.attribution)] ||
          channelKey(l.attribution),
        score: leadScore(l),
        segment: leadSegment(l),
        goal: textAnswer(l, "hedef_12_ay"),
        bottlenecks: textAnswer(l, "darbogazlar"),
        utmSource: l.attribution?.utm_source || "",
        utmCampaign: l.attribution?.utm_campaign || "",
        utmContent: l.attribution?.utm_content || "",
        createdAt: l.created_at,
      }));

    const trackingHealth = [
      {
        label: "Event akışı",
        value: `${events.length} olay`,
        state: events.length ? "ok" : "warn",
      },
      {
        label: "Lead akışı",
        value: `${leads.length} kayıt`,
        state: leads.length ? "ok" : "warn",
      },
      ...(isMentorluk
        ? []
        : [
            {
              label: "Opt-in → Supabase",
              value: `${optins} kişi`,
              state: optins ? ("ok" as const) : ("warn" as const),
            },
          ]),
      {
        label: "Başvuru → Supabase",
        value: `${applications} kişi`,
        state: applications ? "ok" : "warn",
      },
      {
        label: "UTM yakalama",
        value: `${utmCaptured} kayıt`,
        state: utmCaptured ? "ok" : "warn",
      },
      {
        label: "Form iletişim adımı",
        value: `${formContact} kişi`,
        state: formContact ? "ok" : "warn",
      },
      {
        label: "Takvim embed",
        value: `${calendarLoaded} yükleme`,
        state: calendarLoaded ? "ok" : "warn",
      },
      {
        label: "Teşekkür sayfası",
        value: `${thankyouViews} görüntüleme`,
        state: thankyouViews ? "ok" : "warn",
      },
      {
        label: "GHL randevu (takvimden)",
        value: booked ? `${booked} randevu` : "henüz randevu yok",
        state: booked ? "ok" : "warn",
      },
    ] satisfies VslPanelData["trackingHealth"];

    return {
      ...base,
      ok: true,
      kpi: {
        visits,
        popupOpens,
        optins,
        plays,
        watch5m,
        applications,
        qualifiedApplications,
        hotApplications,
        calendarViews,
        calendarLoaded,
        calendarExternalClicks,
        thankyouViews,
        thankyouVideoClicks,
        booked,
        utmCaptured,
        spend,
        sales,
        revenue,
        reached,
        optinRate: pct(optins, visits),
        playRate: pct(plays, optins || visits),
        watch5Rate: pct(watch5m, plays),
        visitToApplicationRate: pct(applications, visits),
        applicationRate: pct(applications, optins),
        calendarLoadRate: pct(calendarLoaded, calendarViews),
        bookedRate: pct(booked, applications),
        optinCost: cost(spend, optins),
        leadCost: cost(spend, applications),
        appointmentCost: cost(spend, booked),
        // Görüşülen = GHL "geldi" + DM funnel'dan görüşülen randevular (Kadir 8 Ara).
        meetingCost: cost(spend, meetings.showed + dmRandevuLeads.length),
        meetingsShowed: meetings.showed + dmRandevuLeads.length,
        meetingsNoShow: meetings.noShow,
        meetingsUpcoming: meetings.upcoming,
        meetingsUnmarked: meetings.unmarked,
        attendanceRate: pct(meetings.showed + dmRandevuLeads.length, meetings.showed + dmRandevuLeads.length + meetings.noShow),
        bookingToMeetingMinutes: meetings.bookingToMeeting.medianMinutes,
        bookingToMeetingAvgMinutes: meetings.bookingToMeeting.avgMinutes,
        bookingToMeetingMeasured: meetings.bookingToMeeting.measured,
        salesConversionRate: ratio(sales, applications),
        cpa: cost(spend, sales),
        roas:
          spend != null && spend > 0 && revenue > 0
            ? Math.round((revenue / spend) * 100) / 100
            : null,
        reachRate: ratio(reached, applications),
        // Close rate: satış ÷ görüşmeye katılan kişi (GHL "geldi" + DM funnel randevuları). Kadir 8 Ara: ulaşılana göre değil.
        closeRate: ratio(sales, meetings.showed + dmRandevuLeads.length),
        leadToAppointmentMinutes: leadToAppointment.medianMinutes,
        leadToAppointmentAvgMinutes: leadToAppointment.avgMinutes,
        leadToAppointmentMeasured: leadToAppointment.measured,
        leadToSaleMinutes: leadToSale.medianMinutes,
        leadToSaleAvgMinutes: leadToSale.avgMinutes,
        leadToSaleMeasured: leadToSale.measured,
        utmRate: pct(utmCaptured, optins + applications),
        formStarts: formStart,
        formStartRate: pct(formStart, visits),
        formStartCost: cost(spend, formStart),
        profileVisits: profileVisitsTotal,
        igFollows: igFollowsTotal,
        ytClicks,
        ytClicksUnique,
        ytByTarget,
        profileVisitCost: cost(trafikSpend > 0 ? trafikSpend : spend, trafikSpend > 0 ? trafikProfil : profileVisitsTotal),
      },
      prev,
      funnel,
      form,
      video,
      engagement,
      creatives,
      checks,
      daily,
      leadQuality,
      channels: [...channelMap.values()].sort(
        (a, b) =>
          b.applications - a.applications ||
          b.optins - a.optins ||
          b.visits - a.visits,
      ),
      questionBreakdown: answerBreakdown(applicationRows, formSorulari),
      recentLeads,
      trackingHealth,
      filteredBotVisits,
    };
  } catch (e) {
    return {
      ...base,
      error: e instanceof Error ? e.message : "Panel verisi okunamadı.",
    };
  }
}

export const PANEL_RANGES: { key: PanelRange; label: string }[] = [
  { key: "today", label: "Bugün" },
  { key: "yesterday", label: "Dün" },
  { key: "week", label: "Son 7 gün" },
  { key: "month", label: "Son 30 gün" },
  { key: "launch", label: "Lansmandan beri" },
];

/** Panel verisi 60 sn önbellekte tutulur (aralık + funnel + özel tarih anahtarın parçası). */
export const getVslPanelDataCached = unstable_cache(getVslPanelData, ["vsl-panel-v34"], {
  revalidate: 60,
});
