"use client";

// /fitsistem-mentorluk — ilk sayfa: başlık, video, CTA, başvuru süreci. Opt-in yok.

import { useEffect } from "react";
import Link from "next/link";
import { AnaVideo } from "@/components/lp/mentorluk/AnaVideo";
import { BASLIK, BUTON } from "@/components/lp/mentorluk/ui";
import { MENTORLUK } from "@/lib/funnel";
import { captureAttribution, track, trackServer } from "@/lib/tracking";

const SUREC = [
  {
    baslik: "Kısa formu doldurun",
    metin: "6 soruyla işinizin bugün nerede olduğunu ve nereye ulaşmak istediğinizi anlatın. Yaklaşık 2 dakika sürüyor.",
  },
  {
    baslik: "Görüşme saatinizi seçin",
    metin: "Formun ardından takvimden size uygun bir gün ve saat seçin. Görüşme saati e-postanıza gelir; o saatte sizi telefonla ararız.",
  },
  {
    baslik: "20 dakika telefonda görüşelim",
    metin: "İşinize birlikte bakıyoruz. Size yardımcı olabileceğimizi düşünürsek Fitsistem'i hangi sırayla kurabileceğinizi konuşuyoruz.",
  },
];

export default function FitsistemMentorlukPage() {
  useEffect(() => {
    captureAttribution();
    // Panel "ziyaret" sayısını bu olay adından okur.
    track("vsl_optin_view", { location: "fitsistem-mentorluk" });
    trackServer("vsl_optin_view");
  }, []);

  // Teşhis ölçümü (3 Ara): kalış süresi + kaydırma derinliği. Yalnız sunucuya (Supabase), pikselde yok.
  useEffect(() => {
    const zamanlayicilar = [5, 15, 30, 60].map((sn) =>
      window.setTimeout(() => {
        if (document.visibilityState === "visible") trackServer(`page_sure_${sn}s`);
      }, sn * 1000),
    );
    const gonderilen = new Set<number>();
    const kaydir = () => {
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (h <= 0) return;
      const oran = (window.scrollY / h) * 100;
      for (const esik of [25, 50, 75, 100]) {
        if (oran >= esik - 2 && !gonderilen.has(esik)) {
          gonderilen.add(esik);
          trackServer(`page_scroll_${esik}`);
        }
      }
    };
    window.addEventListener("scroll", kaydir, { passive: true });
    return () => {
      zamanlayicilar.forEach((t) => window.clearTimeout(t));
      window.removeEventListener("scroll", kaydir);
    };
  }, []);

  function basvur() {
    track("cta_click", { location: "fitsistem-mentorluk" });
    trackServer("cta_click", { video: MENTORLUK.videoId });
  }
  const cta = (
    <Link href="/fitsistem-mentorluk/basvuru-formu" onClick={basvur} className={`${BUTON} w-full sm:w-auto`}>
      {MENTORLUK.cta}
    </Link>
  );

  return (
    <div className="bg-white text-[#5b6472]">
      <section className="px-5 pt-10 text-center sm:pt-16">
        <p className="inline-flex items-center gap-3 rounded-full border !border-[#e6e8ea] bg-[#f4f6f9] px-4 py-2 text-left text-[13px] sm:text-sm">
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1d3670]" />
          Online koçluk işini sistemli yapıda büyütmek isteyen fitness koçları için
        </p>
        <h1 className={`mx-auto mt-9 max-w-5xl text-[1.85rem] leading-[1.08] sm:text-[3.4rem] ${BASLIK}`}>
          {MENTORLUK.baslik}
        </h1>
        <p className="mx-auto mt-7 max-w-2xl text-pretty text-[17px] leading-relaxed">
          {MENTORLUK.altBaslik}
        </p>

        <div className="mx-auto mt-14 max-w-[54rem] overflow-hidden rounded-2xl border !border-[#e6e8ea] shadow-[0_30px_110px_-30px_rgba(13,32,77,0.35)]">
          <AnaVideo />
        </div>
        {MENTORLUK.videoNotu && (
          <p className="mx-auto mt-6 max-w-2xl text-sm leading-relaxed">{MENTORLUK.videoNotu}</p>
        )}
      </section>

      <div className="mt-10 px-5 text-center">{cta}</div>

      {/* Başvuru süreci — gerçek bir sıra olduğu için numaralı */}
      <section aria-labelledby="surec" className="mx-auto w-full max-w-[54rem] px-5 pt-20 pb-16 sm:pt-28 sm:pb-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="surec" className={`text-4xl leading-[1.05] sm:text-5xl ${BASLIK}`}>
            Başvuru süreci nasıl işliyor?
          </h2>
          <p className="mt-4 text-pretty text-[17px] leading-relaxed">
            Başvurudan görüşmeye kadar üç adım var. Hepsi birkaç dakika sürüyor.
          </p>
        </div>
        <ol className="mt-10 grid gap-4 sm:grid-cols-3">
          {SUREC.map((a, i) => (
            <li key={a.baslik} className="rounded-2xl border !border-[#e6e8ea] bg-[#f4f6f9] p-6 text-left">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0d204d] text-sm font-semibold text-white">
                {i + 1}
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-tight text-[#0d204d]">{a.baslik}</h3>
              <p className="mt-2 text-[15px] leading-relaxed">{a.metin}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 text-center">{cta}</div>
      </section>

      <footer className="px-5 py-8 text-center text-xs">
        Fitness ve Pazarlama · Kadir Karaçavuşoğlu
      </footer>
    </div>
  );
}
