import type { Metadata } from "next";
import { mentorlukMeta } from "@/lib/mentorluk-meta";

export const metadata: Metadata = mentorlukMeta({
  title: "Başvuru formu",
  path: "/fitsistem-mentorluk/basvuru",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
