"use client";

// /fitsistem-mentorluk takvim sayfası.

import { useEffect, useState } from "react";
import Script from "next/script";
import { FUNNEL } from "@/lib/funnel";
import {
  captureAttribution,
  getAttribution,
  track,
  trackServer,
} from "@/lib/tracking";
import { BASLIK } from "@/components/lp/mentorluk/ui";
import { useBookingRedirect } from "@/lib/useBookingRedirect";

const CALENDAR_UTM_FIELDS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "gclid",
  "fbclid",
];

export default function MentorlukRandevuPage() {
  const [calendarUrl, setCalendarUrl] = useState<string>(FUNNEL.calendarUrl);

  // Randevu alınınca funnel'ın KENDİ teşekkür sayfasına yönlendir (ortak takvim düzeltmesi).
  useBookingRedirect("fitsistem-mentorluk", "/fitsistem-mentorluk/tesekkurler");

  useEffect(() => {
    captureAttribution();
    const attr = getAttribution();
    const query = new URLSearchParams(window.location.search);
    const url = new URL(FUNNEL.calendarUrl);
    CALENDAR_UTM_FIELDS.forEach((field) => {
      const value = query.get(field) || attr[field];
      if (value) url.searchParams.set(field, value);
    });
    setCalendarUrl(url.toString());
    track("vsl_calendar_view", { location: "fitsistem-mentorluk" });
    trackServer("vsl_calendar_view");
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
        <div className="mb-6 text-center">
          <h1 className={`mx-auto mt-2 max-w-3xl text-[2rem] leading-[1.08] sm:text-5xl ${BASLIK}`}>
            Başvurunuz tamamlandı. Şimdi size uygun görüşme saatini seçin.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-gray-400 sm:text-lg">
            Bu 20 dakikalık telefon görüşmesinde işinizin bugün nerede olduğuna, nereye
            ulaşmak istediğinize ve arada eksik kalan parçalara birlikte
            bakacağız.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-base text-gray-400 sm:text-lg">
            Size gerçekten yardımcı olabileceğimizi düşünürsek,
            Fitsistem&apos;i kendi işinizde hangi sırayla kurabileceğinizi ve birlikte nasıl ilerleyebileceğimizi de
            konuşacağız.
          </p>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-gray-400">
            Aşağıdaki takvimden gerçekten katılabileceğiniz bir gün ve saat seçin.
          </p>
        </div>

        <div className="overflow-hidden rounded-[1.75rem] border !border-[#e6e8ea] bg-white shadow-[0_30px_80px_-45px_rgba(13,32,77,0.4)]">
          <iframe
            id="SSw6HZHR3j9veTWH8xTp_fitsistem_mentorluk"
            src={calendarUrl}
            allow="payment; private-state-token-issuance; private-state-token-redemption"
            scrolling="yes"
            title="Online Koçluk Strateji Görüşmesi takvimi"
            className="h-[calc(100vh-96px)] min-h-[1040px] w-full"
            style={{ border: "none", overflow: "auto" }}
            onLoad={() => {
              track("vsl_calendar_loaded", { location: "fitsistem-mentorluk" });
              trackServer("vsl_calendar_loaded");
            }}
          />
          <Script
            src="https://link.fitsistem.co/js/form_embed.js"
            strategy="afterInteractive"
          />
        </div>
      </div>
    </div>
  );
}
