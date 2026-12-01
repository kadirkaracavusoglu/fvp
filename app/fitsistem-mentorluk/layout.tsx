import type { Metadata } from "next";
import { mentorlukMeta } from "@/lib/mentorluk-meta";

// (site) route group'unun dışında → header/footer YOK; kendi main'ini verir.
export const metadata: Metadata = mentorlukMeta({
  title: "Fitsistem Mentorluk",
  path: "/fitsistem-mentorluk",
  absolute: true,
});

export default function FitsistemMentorlukLayout({ children }: { children: React.ReactNode }) {
  return <main id="main" className="flex-1">{children}</main>;
}
