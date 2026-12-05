"use client";

// /fitsistem-mentorluk teşekkür sayfası.

import { useEffect } from "react";
import { captureAttribution, track, trackServer } from "@/lib/tracking";
import { isInFrame } from "@/lib/thankyou-router";
import { OnGorusmeEgitimi } from "@/components/lp/OnGorusmeEgitimi";
import { BASLIK } from "@/components/lp/mentorluk/ui";

// SOSYAL KANIT — gerçek içerik Kadir'den gelir (uydurma YASAK).
// Doldurulunca aşağıdaki bölüm otomatik görünür; boşken hiç render olmaz.
const KANITLAR: { ad: string; sonuc: string; alinti: string; detay?: string }[] = [];

export default function MentorlukTesekkurlerPage() {
  useEffect(() => {
    // GHL takvimi randevu sonrası buraya yönlendiriyor; takvim kutusunun (iframe) içinde
    // açıldıysa sayfayı tam ekrana taşı. Ölçüm üst pencerede atılır (çift sayılmasın).
    if (isInFrame()) {
      try {
        window.top!.location.replace(window.location.href);
        return;
      } catch {
        /* üst pencereye erişilemezse burada göster */
      }
    }
    captureAttribution();
    track("vsl_thankyou_view", { location: "fitsistem-mentorluk" });
    trackServer("vsl_thankyou_view");
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
        {/* 1. ONAY */}
        <div className="text-center">
          <span className="inline-block rounded-full border !border-[#e6e8ea] bg-[#f4f6f9] px-4 py-2 text-sm text-[#5b6472]">
            Randevunuz oluşturuldu
          </span>
          <h1 className={`mx-auto mt-6 max-w-3xl text-[2rem] leading-[1.08] sm:text-5xl ${BASLIK}`}>
            Randevunuz hazır. Görüşmeden önce üç şey yeterli.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-gray-400 sm:text-lg">
            Görüşmede genel konulara zaman harcamak yerine doğrudan sizin işinize
            bakmak istiyorum. Bunun için aşağıdaki üç adım yeterli.
          </p>
        </div>

        {/* 2. ÜÇ HAZIRLIK — ilk adım: randevu maili (katılımı artırır) */}
        <div className="mt-10 rounded-[1.75rem] border !border-[#e6e8ea] bg-[#f4f6f9] p-6 sm:p-9">
          <ul className="space-y-6 text-sm text-gray-500">
            <li className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d204d] text-sm font-bold text-white">
                1
              </span>
              <span>
                <strong className="text-[#0d204d]">
                  E-posta kutunuzu kontrol edin.
                </strong>{" "}
                Görüşmenin saati e-posta adresinize gönderildi. O saatte
                başvuruda yazdığınız numaradan sizi arayacağız.
                Birkaç dakikada gelmezse spam ve promosyonlar klasörüne bakın.
                Maili bulunca görüşmeyi takviminize ekleyin; saat geldiğinde
                aklınızda olsun.
              </span>
            </li>
            <li className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d204d] text-sm font-bold text-white">
                2
              </span>
              <span>
                <strong className="text-[#0d204d]">
                  Önümüzdeki 90 günde neyi değiştirmek istediğinizi düşünün.
                </strong>{" "}
                Daha fazla danışan almak, daha fazla kişiye ulaşmak, gelirinizi
                artırmak ya da işinizi düzene sokmak olabilir. Sizin için en
                önemli olanı netleştirin.
              </span>
            </li>
            <li className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d204d] text-sm font-bold text-white">
                3
              </span>
              <span>
                <strong className="text-[#0d204d]">
                  Bildiğiniz rakamları yanınızda bulundurun.
                </strong>{" "}
                Son aylarda aşağı yukarı ne kadar ciro yaptığınızı, kaç kişinin
                size ulaştığını, kaç görüşme ve kaç satış yaptığınızı not alın.
                Hepsini bilmeniz şart değil.
              </span>
            </li>
          </ul>
        </div>

        {/* 3. GÖRÜŞME ÖNCESİ EĞİTİM — sayfa boş kalmasın, görüşmeye hazırlıklı gelsin */}
        <OnGorusmeEgitimi
          location="fitsistem-mentorluk"
          videoId="Nqq7-YbvEhE"
          heading="Görüşmeye kadar izleyebileceğiniz kısa bir video"
          description="Salonu arkada bırakıp online koçluk işimizi nasıl kurduğumuzu, bir danışanımla antrenman yaparken anlattığım yaklaşık 32 dakikalık video. Görüşmeden önce izlerseniz temel konulara zaman ayırmadan doğrudan sizin işinize odaklanabiliriz. Hepsini izlemeniz şart değil."
          iframeTitle="Online fitness koçluk işini nasıl kurduk"
          buttonLabel="Videoyu YouTube'da İzle →"
        />

        {/* 4. SOSYAL KANIT — yalnızca gerçek içerik girilince görünür */}
        {KANITLAR.length > 0 && (
          <div className="mt-14">
            <h2 className="text-center text-xl font-bold text-[#0d204d] sm:text-2xl">
              Onlar da buradan başladı
            </h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {KANITLAR.map((k) => (
                <div
                  key={k.ad}
                  className="rounded-2xl border border-[#e6e8ea] bg-white p-5 shadow-sm sm:p-6"
                >
                  <span className="inline-block rounded-full bg-[#0d204d] px-3 py-1 text-[11px] font-bold text-white">
                    {k.sonuc}
                  </span>
                  <blockquote className="mt-3 border-l-2 border-[#0d204d] pl-4 text-[15px] font-semibold leading-relaxed text-[#0d204d]">
                    “{k.alinti}”
                  </blockquote>
                  {k.detay && (
                    <p className="mt-3 text-[14px] leading-[1.7] text-gray-500">
                      {k.detay}
                    </p>
                  )}
                  <p className="mt-4 text-sm font-semibold text-gray-400">
                    {k.ad}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
