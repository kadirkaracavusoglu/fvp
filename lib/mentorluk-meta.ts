import type { Metadata } from "next";
import { SITE } from "@/lib/site";

// /fitsistem-mentorluk funnel'ının meta etiketleri — tek yerde. Arama motoruna kapalı.
export function mentorlukMeta(opts: { title: string; path: string; absolute?: boolean }): Metadata {
  const { title, path, absolute } = opts;
  const full = absolute ? title : `${title} — ${SITE.name}`;
  const description = "Fitsistem Mentorluk Programı";
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    robots: { index: false, follow: false },
    openGraph: { type: "website", locale: SITE.locale, siteName: SITE.name, url: path, title: full, description },
    twitter: { card: "summary", title: full, description },
  };
}
