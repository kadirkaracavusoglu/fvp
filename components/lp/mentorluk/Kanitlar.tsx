"use client";

import { useState } from "react";
import { SONUCLAR, TASLAK, type Sonuc } from "@/lib/mentorluk-kanit";
import { BASLIK } from "./ui";
import { MENTORLUK } from "@/lib/funnel";
import { track, trackServer } from "@/lib/tracking";

function YerTutucu({ metin, oran }: { metin: string; oran: string }) {
  return (
    <div className={`flex ${oran} items-center justify-center rounded-2xl border-2 border-dashed !border-[#cfd5dc] bg-[#f4f6f9] p-4 text-center text-sm text-[#5b6472]`}>
      {metin}
    </div>
  );
}

function SonucKarti({ s }: { s: Sonuc }) {
  const [acik, setAcik] = useState(false);
  return (
    <article className="overflow-hidden rounded-2xl border !border-[#e6e8ea] bg-white text-left shadow-[0_30px_70px_-45px_rgba(13,32,77,0.4)]">
      {s.videoId && (
        <div className={`relative w-full bg-[#071331] ${s.kapak ? "aspect-[9/16]" : "aspect-video"}`}>
          {acik ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${s.videoId}?autoplay=1&rel=0&playsinline=1`}
              title={`${s.ad} videosu`}
              className="absolute inset-0 h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              className="group absolute inset-0 h-full w-full"
              aria-label={`${s.ad} videosunu oynat`}
              onClick={() => {
                setAcik(true);
                track("vsl_kanit_video_click", { location: "fitsistem-mentorluk" });
                trackServer("vsl_kanit_video_click");
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.kapak || `https://i.ytimg.com/vi/${s.videoId}/maxresdefault.jpg`}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <span className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-black/65 transition group-hover:scale-105">
                <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5 fill-white"><path d="M8 5v14l11-7z" /></svg>
              </span>
            </button>
          )}
        </div>
      )}
      <div className="p-5">
        <span className="inline-block rounded-full bg-[#f4f6f9] px-3 py-1 text-xs text-[#5b6472]">{s.etiket}</span>
        <h3 className={`mt-3 text-xl ${BASLIK}`}>{s.sonuc}</h3>
        <p className="mt-2 text-sm font-medium text-[#1d3670]">{s.detay}</p>
        {s.alinti && <blockquote className="mt-3 text-sm leading-relaxed text-[#5b6472]">“{s.alinti}”</blockquote>}
        <p className="mt-4 text-sm text-[#5b6472]">{s.ad}</p>
      </div>
    </article>
  );
}

export function Kanitlar() {
  const bos = TASLAK ? Math.max(0, 3 - SONUCLAR.length) : 0;
  const tek = SONUCLAR.length + bos === 1;
  return (
    <>
      {(SONUCLAR.length > 0 || TASLAK) && (
        <section id="sonuclar" aria-label="Sonuçlar" className="mx-auto w-full max-w-[54rem] px-5 py-16 text-left sm:py-24">
          {(MENTORLUK.kanitBaslik || MENTORLUK.kanitAltBaslik) && (
          <div className="mx-auto mb-10 max-w-2xl text-center">
            {MENTORLUK.kanitBaslik && <h2 className={`text-4xl leading-[1.05] sm:text-5xl ${BASLIK}`}>
              {MENTORLUK.kanitBaslik}
            </h2>}
            {MENTORLUK.kanitAltBaslik && <p className="mt-4 text-pretty text-[17px] leading-relaxed text-[#5b6472]">
              {MENTORLUK.kanitAltBaslik}
            </p>}
          </div>
          )}
          <div className={`grid items-start gap-5 ${tek ? "mx-auto max-w-sm" : "mx-auto max-w-sm sm:max-w-none sm:grid-cols-2 lg:grid-cols-3"}`}>
            {SONUCLAR.map((s) => <SonucKarti key={s.ad} s={s} />)}
            {Array.from({ length: bos }, (_, i) => (
              <YerTutucu key={i} oran="aspect-[9/19]" metin="Sizden gelecek: dikey koç videosu, sonuç rakamı ve kendi sözü" />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
