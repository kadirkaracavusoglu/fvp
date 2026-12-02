import type { Metadata } from "next";
import { mentorlukMeta, PROGRAM_ADI } from "@/lib/mentorluk-meta";

export const metadata: Metadata = mentorlukMeta({
  title: `Randevunuz Hazır — ${PROGRAM_ADI}`,
  path: "/fitsistem-mentorluk/tesekkurler",
  absolute: true,
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
