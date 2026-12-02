import type { Metadata } from "next";
import { SITE } from "@/lib/site";
import { MENTORLUK } from "@/lib/funnel";

// /fitsistem-mentorluk meta etiketleri — tek yerde.
// Ana sayfa aramaya AÇIK (2 Ara 2026, Kadir); başvuru/takvim/teşekkür sayfaları kapalı.
export const PROGRAM_ADI = "Fitsistem Mentorluk Programı";
export const PROGRAM_ACIKLAMA =
  "Salona ve ders saatlerine bağlı kalmadan online koçluk işini kurmak veya büyütmek isteyen fitness koçları için mentorluk programı. Hande Hoca ile 4 adımlı Fitsistem yapısını nasıl kurduğumuzu izleyin, görüşme için başvurun.";
const GORSEL = `https://i.ytimg.com/vi/${MENTORLUK.videoId}/maxresdefault.jpg`;

export function mentorlukMeta(opts: { title: string; path: string; absolute?: boolean; index?: boolean }): Metadata {
  const { title, path, absolute, index = false } = opts;
  const full = absolute ? title : `${title} — ${SITE.name}`;
  const description = PROGRAM_ACIKLAMA;
  const images = MENTORLUK.videoId ? [{ url: GORSEL, width: 1280, height: 720, alt: PROGRAM_ADI }] : undefined;
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    robots: index ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { type: "website", locale: SITE.locale, siteName: SITE.name, url: path, title: full, description, images },
    twitter: { card: images ? "summary_large_image" : "summary", title: full, description, images: images?.map((i) => i.url) },
  };
}

/** Arama motorları ve AI asistanları için yapılandırılmış veri (Service + WebPage). */
export function mentorlukJsonLd() {
  const url = `${SITE.url}/fitsistem-mentorluk`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        "@id": `${url}#program`,
        name: PROGRAM_ADI,
        serviceType: "Online koçluk iş mentorluğu",
        description: PROGRAM_ACIKLAMA,
        provider: { "@id": `${SITE.url}/#author` },
        audience: { "@type": "Audience", audienceType: "Fitness koçları ve kişisel antrenörler" },
        areaServed: { "@type": "Country", name: "Türkiye" },
        availableLanguage: "tr",
        url,
      },
      {
        "@type": "WebPage",
        "@id": url,
        url,
        name: PROGRAM_ADI,
        description: PROGRAM_ACIKLAMA,
        inLanguage: "tr-TR",
        isPartOf: { "@id": `${SITE.url}/#website` },
        about: { "@id": `${url}#program` },
        primaryImageOfPage: MENTORLUK.videoId ? GORSEL : undefined,
      },
    ],
  };
}
