// FvP dönüşüm/olay takibi — GA4 (dataLayer) + Meta Pixel + attribution (gclid/utm/fbclid)
// Amaç: funnel'ı "trafik" değil "dönüşüm" düzeyinde ölçmek; reklam ID'lerini lead ile sakla.

type Params = Record<string, unknown>;

// Dönüşüm event'i → Meta Pixel standart event eşlemesi
const FB_MAP: Record<string, string> = {
  newsletter_signup: "Subscribe", // 12 Eki 2026: "Lead" yalnız başvuru formu; bülten kaydı Lead sayılmaz
  quiz_start: "InitiateCheckout",
  quiz_complete: "CompleteRegistration",
  contact_submit: "Contact",
  sponsorship_submit: "Contact",
  // 12 Eki 2026 (Kadir): opt-in "Lead" DEĞİL; yalnız başvuru formu "Lead" sayılır.
  // Panel de aynı tanımı kullanıyor (Opt-in kartı ≠ Lead kartı).
  vsl_optin_submit: "OptIn",
  vsl_basvuru_submit: "Lead",
  // Fit Starter Kit (31 Eki 2026): buton = ödemeye geçiş, teşekkür sayfası = satın alma.
  cta_starterkit_click: "InitiateCheckout",
  page_starterkit_thanks: "Purchase",
  // Randevu olayı (Schedule) siteden GÖNDERİLMEZ: GHL workflow kurulacak (13 Eki 2026, Kadir kararı).
};

// Standart olmayan Meta olayları fbq("trackCustom") ile gider.
const FB_CUSTOM = new Set(["OptIn"]);

/** GA4/GTM (dataLayer) + varsa Meta Pixel'e olay gönder */
export function track(event: string, params: Params = {}) {
  if (typeof window === "undefined") return;
  const w = window as unknown as {
    dataLayer?: Params[];
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
  };
  // GTM dataLayer (ileride GTM'de tag kurulursa diye)
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ event, ...params });
  // GA4'e DOĞRUDAN gönder (GTM yapılandırması gerekmeden görünür)
  if (typeof w.gtag === "function") {
    w.gtag("event", event, params);
  }
  // Meta Pixel (yalnızca dönüşüm event'lerinde)
  // params.eventID verilirse Meta'ya 4. argüman olarak gider (CAPI ile dedup için).
  const fbEvent = FB_MAP[event];
  if (fbEvent && typeof w.fbq === "function") {
    const { eventID, ...rest } = params as Params & { eventID?: string };
    w.fbq(FB_CUSTOM.has(fbEvent) ? "trackCustom" : "track", fbEvent, rest, ...(eventID ? [{ eventID }] : []));
  }
}

// ---- Attribution (reklam tıklama kimlikleri) ----
const ATTR_KEY = "fvp_attribution";
// URL parametresinden yakalanan alanlar (tüm click-id'ler + utm)
const ATTR_FIELDS = [
  "gclid",
  "gbraid", // Google iOS web-to-app
  "wbraid", // Google iOS app-to-web
  "fbclid", // Meta
  "ttclid", // TikTok
  "msclkid", // Microsoft/Bing
  "utm_id",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_source_platform",
  "utm_creative_format",
  "utm_marketing_tactic",
];

// İlk kampanyalı dokunuşun kaydedildiğini işaretler (bir kez yazılır, bir daha ezilmez).
const FIRST_TOUCH_MARK = "first_utm_captured";

export type Attribution = Record<string, string>;

/** Belirli bir çerezi oku (SSR güvenli) */
function getCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const esc = name.replace(/([.$?*|{}()[\]\\/+^])/g, "\\$1");
  const m = document.cookie.match(new RegExp("(?:^|; )" + esc + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : "";
}

/** Sayfa açılışında URL + çerezlerden kimlikleri yakala; ilk dokunuşu koru (localStorage).
 * Not: organik ziyaretçi de yakalanır (ga_client_id / referrer / landing) — erken return YOK. */
export function captureAttribution() {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    const now = new Date().toISOString();
    const existing = getAttribution();

    const found: Attribution = {};
    ATTR_FIELDS.forEach((f) => {
      const v = url.searchParams.get(f);
      if (v) found[f] = v;
    });
    const hasCampaign = Object.keys(found).length > 0;

    // ---- İLK KAMPANYALI DOKUNUŞ (first_utm_*) ----
    // Neden: yukarıdaki merged'de `...found` mevcut utm_* alanlarının ÜZERİNE yazıyor.
    // Kişi önce reklamdan gelip (utm_content=ertelemek) sonra bio linkinden dönerse
    // (utm_content=link_in_bio) reklamın izi siliniyordu → satış reklama değil bio'ya
    // yazılıyordu. Burada ilk kampanyalı dokunuş ayrı alanlarda DONDURULUYOR.
    // Ayırt edici: utm_medium = "paid_social" (reklam) vs "social" (organik bio linki).
    const firstTouch: Attribution = {};
    if (!existing[FIRST_TOUCH_MARK]) {
      if (hasCampaign) {
        // Bu ziyaret kampanyalı ve daha önce ilk dokunuş kaydedilmemiş → dondur.
        Object.entries(found).forEach(([k, v]) => {
          firstTouch[`first_${k}`] = v;
        });
        firstTouch[FIRST_TOUCH_MARK] = now;
      } else if (existing.first_landing_url) {
        // Geriye dönük kurtarma: eski ziyaretçide first_utm_* yok ama ilk inişin
        // TAM URL'i saklanmış; UTM'leri oradan geri doldur (veri kaybını telafi eder).
        try {
          const firstUrl = new URL(existing.first_landing_url);
          ATTR_FIELDS.forEach((f) => {
            const v = firstUrl.searchParams.get(f);
            if (v) firstTouch[`first_${f}`] = v;
          });
          if (Object.keys(firstTouch).length) {
            firstTouch[FIRST_TOUCH_MARK] = existing.first_seen || now;
          }
        } catch {
          /* bozuk URL → geç */
        }
      }
    }

    // GA4 client id (_ga çerezi: "GA1.1.X.Y" → "X.Y")
    const ga = getCookie("_ga");
    const gaClientId = ga
      ? ga.split(".").slice(-2).join(".")
      : existing.ga_client_id || "";
    // Meta fbp / fbc (CAPI dedup için)
    const fbp = getCookie("_fbp") || existing.fbp || "";
    let fbc = getCookie("_fbc") || existing.fbc || "";
    const fbclid = found.fbclid || existing.fbclid || "";
    if (!fbc && fbclid) fbc = `fb.1.${Date.now()}.${fbclid}`;

    const merged: Attribution = {
      ...existing,
      ...found,
      ...firstTouch, // ilk dokunuş alanları — sonraki ziyaretler bunları EZEMEZ
      first_seen: existing.first_seen || now,
      first_landing_path: existing.first_landing_path || url.pathname,
      first_landing_url: existing.first_landing_url || url.href,
      // landing_* = kampanyalı son dokunuşun iniş sayfası (ilk yoksa şimdiki)
      landing_path: hasCampaign
        ? url.pathname
        : existing.landing_path || url.pathname,
      landing_url: hasCampaign ? url.href : existing.landing_url || url.href,
      page_url: url.href, // her zaman güncel sayfa
      last_seen: now,
      referrer: existing.referrer || document.referrer || "",
      ...(gaClientId ? { ga_client_id: gaClientId } : {}),
      ...(fbp ? { fbp } : {}),
      ...(fbc ? { fbc } : {}),
    };
    localStorage.setItem(ATTR_KEY, JSON.stringify(merged));
  } catch {
    /* sessizce geç */
  }
}

/** Kayıtlı attribution'ı oku (form gönderiminde lead'e eklenir) */
export function getAttribution(): Attribution {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(ATTR_KEY) || "{}");
  } catch {
    return {};
  }
}

// ---- First-party olay ölçümü (VSL milestone'ları → /api/track → Supabase) ----
// track() reklam pixel'lerine gider; trackServer() kendi verimize (teşhis/analiz).
const SID_KEY = "fvp_sid";

/** Oturum kimliği — huni analizi için (cihaz başına kalıcı, PII yok) */
export function getSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    let sid = localStorage.getItem(SID_KEY);
    if (!sid) {
      sid =
        (crypto as { randomUUID?: () => string })?.randomUUID?.() ||
        `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(SID_KEY, sid);
    }
    return sid;
  } catch {
    return "";
  }
}

/** Olayı kendi sunucumuza gönder (sendBeacon → sekme kapansa bile ulaşır) */
export function trackServer(
  name: string,
  opts: { path?: string; video?: string; meta?: Params } = {},
) {
  if (typeof window === "undefined") return;
  try {
    captureAttribution();
    const payload = JSON.stringify({
      name,
      path: opts.path ?? window.location.pathname,
      video: opts.video,
      sessionId: getSessionId(),
      attribution: getAttribution(),
      meta: opts.meta,
    });
    const w = window as unknown as { navigator: Navigator };
    if (w.navigator?.sendBeacon) {
      w.navigator.sendBeacon(
        "/api/track",
        new Blob([payload], { type: "application/json" }),
      );
    } else {
      fetch("/api/track", {
        method: "POST",
        body: payload,
        keepalive: true,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch {
    /* ölçüm asla akışı bozmaz */
  }
}
