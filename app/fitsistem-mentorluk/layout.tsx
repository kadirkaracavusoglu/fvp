import type { Metadata } from "next";
import { mentorlukJsonLd, mentorlukMeta, PROGRAM_ADI } from "@/lib/mentorluk-meta";

// (site) route group'unun dışında → header/footer YOK; kendi main'ini verir.
export const metadata: Metadata = mentorlukMeta({
  title: PROGRAM_ADI,
  path: "/fitsistem-mentorluk",
  absolute: true,
  index: true,
});

export default function FitsistemMentorlukLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(mentorlukJsonLd()) }} />
      {children}
    </main>
  );
}
