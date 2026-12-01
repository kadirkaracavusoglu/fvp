"use client";

// /fitsistem-mentorluk — ilk sayfa: başlık, video, CTA, sosyal kanıt. Opt-in yok.

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnaVideo } from "@/components/lp/mentorluk/AnaVideo";
import { RakamSeridi } from "@/components/lp/mentorluk/RakamSeridi";
import { Kanitlar } from "@/components/lp/mentorluk/Kanitlar";
import { BASLIK, BUTON } from "@/components/lp/mentorluk/ui";
import { MENTORLUK } from "@/lib/funnel";
import { captureAttribution, track, trackServer } from "@/lib/tracking";

export default function FitsistemMentorlukPage() {
  useEffect(() => {
    captureAttribution();
    // Panel "ziyaret" sayısını bu olay adından okur.
    track("vsl_optin_view", { location: "fitsistem-mentorluk" });
    trackServer("vsl_optin_view");
  }, []);

  function basvur() {
    track("cta_click", { location: "fitsistem-mentorluk" });
    trackServer("cta_click", { video: MENTORLUK.videoId });
  }
  const cta = (
    <Link href="/fitsistem-mentorluk/basvuru" onClick={basvur} className={`${BUTON} w-full sm:w-auto`}>
      {MENTORLUK.cta}
    </Link>
  );

  return (
    <div className="bg-white text-[#5b6472]">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-5 py-3 sm:py-4">
        <Image src="/mentorluk/logo.png" alt="Fitness ve Pazarlama" width={821} height={280} sizes="(min-width: 640px) 124px, 104px" className="h-auto w-[104px] sm:w-[124px]" priority />
        <Link
          href="/fitsistem-mentorluk/basvuru"
          onClick={basvur}
          className="shrink-0 whitespace-nowrap rounded-full border !border-[#e6e8ea] px-4 py-3 text-sm sm:px-5 font-medium text-[#0d204d] hover:!border-[#0d204d]"
        >
          {MENTORLUK.cta}
        </Link>
      </header>

      <section className="px-5 pt-10 text-center sm:pt-20">
        <p className="inline-flex items-center gap-3 rounded-full border !border-[#e6e8ea] bg-[#f4f6f9] px-4 py-2 text-left text-[13px] sm:text-sm">
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1d3670]" />
          Online koçluk işini kurmak veya büyütmek isteyen fitness koçları için
        </p>
        <h1 className={`mx-auto mt-9 max-w-5xl text-[2.6rem] leading-[1.02] sm:text-[5rem] ${BASLIK}`}>
          {MENTORLUK.baslik}
        </h1>
        <p className="mx-auto mt-7 max-w-2xl text-pretty text-[17px] leading-relaxed">
          {MENTORLUK.altBaslik}
        </p>
        <div className="mt-9">{cta}</div>

        <div className="mx-auto mt-14 max-w-[54rem] overflow-hidden rounded-2xl border !border-[#e6e8ea] shadow-[0_30px_110px_-30px_rgba(13,32,77,0.35)]">
          <AnaVideo />
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed">{MENTORLUK.videoNotu}</p>
      </section>

      <RakamSeridi />

      <div className="mt-10 px-5 text-center">{cta}</div>

      <Kanitlar />

      <footer className="px-5 py-8 text-center text-xs">
        Fitness ve Pazarlama · Kadir Karaçavuşoğlu
      </footer>
    </div>
  );
}
