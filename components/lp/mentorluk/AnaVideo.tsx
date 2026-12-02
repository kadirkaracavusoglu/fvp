"use client";

import { useState } from "react";
import { VslPlayer } from "@/components/lp/VslPlayer";
import { MENTORLUK } from "@/lib/funnel";

// Kapak + üzerinde yazı + ortada oynat düğmesi; tıklanınca kendi oynatıcımız sesli açılır.
export function AnaVideo() {
  const [acik, setAcik] = useState(false);
  const id: string = MENTORLUK.videoId;
  if (acik && id) {
    return <VslPlayer videoId={id} autoplay autoplaySound location="fitsistem-mentorluk" />;
  }
  return (
    <button
      type="button"
      onClick={() => setAcik(true)}
      aria-label="Videoyu oynat"
      className="group relative block aspect-video w-full overflow-hidden bg-[#0d204d] text-left"
    >
      {id && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
      <span className="absolute inset-0 m-auto flex h-12 w-12 -translate-y-3 items-center justify-center rounded-full bg-white shadow-xl transition group-hover:scale-105 sm:h-[72px] sm:w-[72px] sm:translate-y-0">
        <svg viewBox="0 0 24 24" className="ml-1 h-6 w-6 fill-[#0d204d] sm:h-7 sm:w-7"><path d="M8 5v14l11-7z" /></svg>
      </span>
      {MENTORLUK.videoYazisi && <span className="absolute bottom-3 left-4 right-4 text-balance text-[15px] min-[390px]:text-lg font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:bottom-9 sm:left-11 sm:max-w-[60%] sm:text-[2.5rem]">
        {MENTORLUK.videoYazisi}
      </span>}
    </button>
  );
}
