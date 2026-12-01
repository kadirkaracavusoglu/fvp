import type { Metadata } from "next";
import { mentorlukMeta } from "@/lib/mentorluk-meta";

export const metadata: Metadata = mentorlukMeta({
  title: "Randevunuz hazır",
  path: "/fitsistem-mentorluk/tesekkurler",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
