import type { Metadata } from "next";
import { mentorlukMeta, PROGRAM_ADI } from "@/lib/mentorluk-meta";

export const metadata: Metadata = mentorlukMeta({
  title: `Görüşme Saati — ${PROGRAM_ADI}`,
  path: "/fitsistem-mentorluk/randevu",
  absolute: true,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
