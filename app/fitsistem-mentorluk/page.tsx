"use client";

// /fitsistem-mentorluk — ilk sayfa: başlık, alt başlık, video, CTA. Opt-in yok.

import { useEffect } from "react";
import Link from "next/link";
import { VslPlayer } from "@/components/lp/VslPlayer";
import { MENTORLUK } from "@/lib/funnel";
import { captureAttribution, track, trackServer } from "@/lib/tracking";

export default function FitsistemMentorlukPage() {
  useEffect(() => {
    captureAttribution();
    // Panel "ziyaret" sayısını bu olay adından okur.
    track("vsl_optin_view", { location: "fitsistem-mentorluk" });
    trackServer("vsl_optin_view");
  }, []);

  return (
    <>
      <section className="glow-bg">
        <div className="mx-auto max-w-4xl px-5 pb-8 pt-16 text-center sm:pt-20">
          <h1 className="mx-auto max-w-3xl text-balance text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
            {MENTORLUK.baslik}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-gray-400">
            {MENTORLUK.altBaslik}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-5 pb-16">
        {MENTORLUK.videoId ? (
          <VslPlayer videoId={MENTORLUK.videoId} autoplay location="fitsistem-mentorluk" />
        ) : (
          <div className="flex aspect-video w-full items-center justify-center rounded-2xl bg-[#0b1a3a] text-sm font-semibold text-white shadow-2xl">
            Video buraya gelecek
          </div>
        )}
        <div className="mt-8 text-center">
          <Link
            href="/fitsistem-mentorluk/basvuru"
            className="btn-primary inline-block w-full px-8 py-4 text-base sm:w-auto"
            onClick={() => {
              track("cta_click", { location: "fitsistem-mentorluk" });
              trackServer("cta_click", { video: MENTORLUK.videoId });
            }}
          >
            {MENTORLUK.cta}
          </Link>
          <p className="mx-auto mt-3 max-w-xl text-sm text-gray-400">
            Birkaç soruyu cevaplayın, ardından size uygun görüşme saatini seçin.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 pb-14">
        <p className="text-center text-xs text-gray-400">
          Fitness ve Pazarlama · Kadir Karaçavuşoğlu
        </p>
      </section>
    </>
  );
}
