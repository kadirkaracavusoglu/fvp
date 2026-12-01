import type { Metadata } from "next";
import { mentorlukMeta } from "@/lib/mentorluk-meta";

export const metadata: Metadata = mentorlukMeta({
  title: "Görüşme saatinizi seçin",
  path: "/fitsistem-mentorluk/randevu",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
