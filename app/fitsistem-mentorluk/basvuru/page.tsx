"use client";

// VSL detaylı başvuru — Typeform tarzı: tek ekran tek soru. Sorular lib/funnel.ts'te.
// Opt-in kapısı olmadığı için ad, soyad ve e-posta da son ekranda alınır.
// Sonunda → /api/basvuru → /fitsistem-mentorluk/randevu.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AcikUcluSoru } from "@/components/lp/AcikUcluSoru";
import {
  BASVURU_SORULARI,
  adimSayaci,
  gorunurCevaplar,
  oncekiAdim,
  sonrakiAdim,
  type BasvuruCevaplar,
  type BasvuruSoru,
} from "@/lib/funnel";
import {
  captureAttribution,
  track,
  trackServer,
  getAttribution,
} from "@/lib/tracking";
import { BASLIK, BUTON } from "@/components/lp/mentorluk/ui";

// Soruların anahtarı ve seçenekleri ortak; yalnız "sen" diliyle yazılmış metinler
// bu funnel için "siz" diline çevrilir (diğer funnel'lar etkilenmez).
const SIZ_METIN: Record<string, Partial<BasvuruSoru>> = {
  gelir: { soru: "Son 3 ayda aylık ortalama cironuz hangi aralıkta?" },
  hedef_12_ay: {
    aciklama: "Mümkün olduğunca net yazın. Görüşmede hedefinizi buradan başlayarak değerlendireceğiz.",
  },
};

const fieldClass =
  "w-full rounded-2xl border !border-[#cfd5dc] bg-white px-4 py-3.5 text-base text-[#0d204d] outline-none transition focus:!border-[#0d204d] focus:ring-1 focus:ring-[#0d204d]";

export default function MentorlukBasvuruPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<BasvuruCevaplar>({});
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [instagram, setInstagram] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState("");
  const started = useRef(false);

  useEffect(() => {
    captureAttribution();
    if (!started.current) {
      started.current = true;
      track("vsl_basvuru_start", { location: "fitsistem-mentorluk" });
      trackServer("vsl_basvuru_start");
    }
  }, []);

  useEffect(() => {
    const n = step + 1;
    const question =
      step < BASVURU_SORULARI.length ? BASVURU_SORULARI[step]?.key : "iletisim";
    track(`vsl_basvuru_s${n}`, { location: "fitsistem-mentorluk", question });
    trackServer(`vsl_basvuru_s${n}`, { meta: { step: n, question } });
    if (question === "iletisim") {
      track("vsl_basvuru_contact_view", { location: "fitsistem-mentorluk" });
      trackServer("vsl_basvuru_contact_view");
    }
    window.scrollTo({ top: 0 });
  }, [step]);

  function answerValid(q: BasvuruSoru): boolean {
    const value = answers[q.key];
    if (q.tip === "coklu") return Array.isArray(value) && value.length > 0;
    if (q.tip === "metin")
      return (
        typeof value === "string" && value.trim().length >= (q.minLength || 1)
      );
    return typeof value === "string" && Boolean(value);
  }

  function recordAnswer(q: BasvuruSoru) {
    track("vsl_basvuru_answer", {
      location: "fitsistem-mentorluk",
      question: q.key,
      type: q.tip,
    });
    trackServer("vsl_basvuru_answer", {
      meta: { question: q.key, type: q.tip },
    });
  }

  function choose(q: BasvuruSoru, value: string) {
    setErr("");
    // Yeni cevapla birlikte hesapla: koşullu sorular (ör. 2. soru) buna göre atlanır.
    const nextAnswers = { ...answers, [q.key]: value };
    setAnswers(nextAnswers);
    recordAnswer(q);
    setTimeout(() => setStep((s) => sonrakiAdim(s, nextAnswers)), 180);
  }

  function toggle(q: BasvuruSoru, value: string) {
    setErr("");
    setAnswers((a) => {
      const current = Array.isArray(a[q.key]) ? (a[q.key] as string[]) : [];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return { ...a, [q.key]: next };
    });
  }

  function updateText(q: BasvuruSoru, value: string) {
    setErr("");
    setAnswers((a) => ({ ...a, [q.key]: value }));
  }

  function next(q: BasvuruSoru) {
    if (!answerValid(q)) {
      setErr(
        q.tip === "coklu"
          ? "En az bir seçenek seçin."
          : "Birkaç kelimeyle de olsa yazmanız yeterli.",
      );
      return;
    }
    recordAnswer(q);
    setStep((s) => sonrakiAdim(s, answers));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!firstName.trim()) return setErr("Adınızı girin.");
    if (!lastName.trim()) return setErr("Soyadınızı girin.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return setErr("Geçerli bir e-posta girin.");
    }
    if (phone.trim().length < 7) return setErr("Telefon numaranızı girin.");
    if (!instagram.trim()) return setErr("Instagram kullanıcı adınızı girin.");
    setSending(true);
    try {
      captureAttribution();
      const attribution = getAttribution();
      const res = await fetch("/api/basvuru", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          phone,
          instagram,
          cevaplar: gorunurCevaplar(answers),
          website,
          attribution,
          funnel: "fitsistem-mentorluk",
        }),
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !data.ok) {
        setErr(data.error || "Bir sorun oluştu, tekrar deneyin.");
        setSending(false);
        return;
      }
      track("vsl_basvuru_submit", { location: "fitsistem-mentorluk" });
      trackServer("vsl_basvuru_submit");
      router.push("/fitsistem-mentorluk/randevu");
    } catch {
      setErr("Bağlantı sorunu, tekrar deneyin.");
      setSending(false);
    }
  }

  const isContact = step === BASVURU_SORULARI.length;
  const ham = isContact ? undefined : BASVURU_SORULARI[step];
  const soru = ham && { ...ham, ...SIZ_METIN[ham.key] };
  const sayac = adimSayaci(step, answers);
  const pct = Math.round((sayac.sira / sayac.toplam) * 100);

  return (
    <div className="min-h-screen bg-white pb-40 sm:pb-0">
      {/* İlerleme */}
      <div className="fixed inset-x-0 top-0 z-10 h-1.5 bg-[#e6e8ea]">
        <div
          className="h-full bg-[#0d204d] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
        {step === 0 && (
          <div className="mb-5 text-center sm:mb-8">
            <h2 className={`text-[1.6rem] leading-[1.1] sm:text-5xl ${BASLIK}`}>
              Şimdi sizin işinize bakalım: hangi parçalar eksik?
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-[#5b6472]">
              Aşağıdaki sorular işinizin bugün nerede olduğunu, nereye ulaşmak
            istediğinizi ve Fitsistem&apos;in size gerçekten yardımcı olup
            olamayacağını anlamamız için.
            </p>
            <p className="mx-auto mt-2 max-w-xl text-[15px] leading-relaxed text-[#5b6472]">
              Nasıl ilerleyeceksiniz: önce birkaç kısa soruyu cevaplıyorsunuz, sonra
              iletişim bilgilerini bırakıyorsunuz, en son da size uygun görüşme
              saatini seçiyorsunuz. Hepsi yaklaşık 3 dakika sürüyor.
            </p>
          </div>
        )}
        <div className="rounded-[1.75rem] border !border-[#e6e8ea] bg-[#f4f6f9] p-5 sm:p-8">
        <div className="mb-5 flex items-center justify-between gap-3 text-sm text-[#5b6472]">
          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                onClick={() => setStep((s) => oncekiAdim(s, answers))}
                className="-mx-2 -my-3 min-h-11 px-2 hover:text-[#0d204d]"
              >
                ← Geri
              </button>
            )}
            <span>
              {sayac.sira} / {sayac.toplam}
            </span>
          </div>
          <span>Yaklaşık 3 dk</span>
        </div>

        {!isContact && soru ? (
          <div>
            <h1 className="text-balance text-[1.6rem] font-medium leading-tight tracking-[-0.03em] text-[#0d204d] sm:text-3xl">
              {soru.soru}
            </h1>
            {soru.aciklama && (
              <p className="mt-2 text-sm text-gray-400">{soru.aciklama}</p>
            )}
            {soru.tip === "metin" ? (
              <div className="[&_button]:min-h-11">
              <AcikUcluSoru
                name={soru.key}
                label={soru.soru}
                value={
                  typeof answers[soru.key] === "string"
                    ? (answers[soru.key] as string)
                    : ""
                }
                onChange={(v) => updateText(soru, v)}
                onNext={() => next(soru)}
                ornekler={soru.ornekler}
                minLength={soru.minLength}
                error={err}
                fieldClass={fieldClass}
                yerTutucu="Kendi cümlelerinizle yazın…"
                ornekBaslik="Aklınıza gelmiyorsa bunlardan biriyle başlayın"
              />
              </div>
            ) : (
              <div className="mt-6 space-y-2.5">
                {(soru.secenekler || []).map((opt) => {
                  const value = answers[soru.key];
                  const active =
                    soru.tip === "coklu"
                      ? Array.isArray(value) && value.includes(opt.deger)
                      : value === opt.deger;
                  return (
                    <button
                      key={opt.deger}
                      type="button"
                      onClick={() =>
                        soru.tip === "coklu"
                          ? toggle(soru, opt.deger)
                          : choose(soru, opt.deger)
                      }
                      aria-pressed={active}
                      className={`flex min-h-14 w-full items-start gap-3 rounded-2xl border bg-white px-4 py-4 text-left transition-colors ${active ? "!border-[#0d204d] ring-1 ring-[#0d204d]" : "!border-[#dde1e7] hover:!border-[#0d204d]"}`}
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${active ? "!border-[#0d204d] bg-[#0d204d] text-white" : "!border-[#cfd5dc] text-transparent"}`}
                      >
                        ✓
                      </span>
                      <span>
                        <span className="font-semibold text-[#0d204d]">
                          {opt.deger}
                        </span>
                        {opt.alt && (
                          <span className="mt-1 block text-sm text-gray-400">
                            {opt.alt}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
                {soru.tip === "coklu" && (
                  <>
                    {err && <p className="text-sm text-red-600">{err}</p>}
                    <button
                      type="button"
                      onClick={() => next(soru)}
                      className={`${BUTON} mt-2 w-full sm:w-auto`}
                    >
                      Devam et →
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={submit}>
            <h1 className="text-[1.6rem] font-medium leading-tight tracking-[-0.03em] text-[#0d204d] sm:text-3xl">
              İletişim bilgileriniz
            </h1>
            <p className="mt-2 text-sm text-gray-400">
              Görüşme ve başvurunuzla ilgili gerektiğinde size buradan ulaşacağız.
              Başvurunuzu tamamladıktan sonra size uygun görüşme saatini
              seçebileceksiniz.
            </p>
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              name="website"
              style={{
                position: "absolute",
                left: "-9999px",
                width: 1,
                height: 1,
              }}
              aria-hidden="true"
            />
            <div className="mt-6 space-y-3">
              <input
                type="text"
                name="firstName"
                aria-label="Adınız"
                placeholder="Adınız"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className={fieldClass}
                autoComplete="given-name"
                required
              />
              <input
                type="text"
                name="lastName"
                aria-label="Soyadınız"
                placeholder="Soyadınız"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className={fieldClass}
                autoComplete="family-name"
                required
              />
              <input
                type="email"
                name="email"
                aria-label="E-posta adresiniz"
                placeholder="E-posta adresiniz"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={fieldClass}
                autoComplete="email"
                required
              />
              <input
                type="tel"
                name="phone"
                aria-label="Telefon numaranız"
                placeholder="Telefon numaranız"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={fieldClass}
                autoComplete="tel"
                required
              />
              <input
                type="text"
                name="instagram"
                aria-label="Instagram kullanıcı adınız"
                placeholder="Instagram kullanıcı adınız"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                className={fieldClass}
                autoComplete="off"
                autoCapitalize="none"
                required
              />
              {err && <p className="text-sm text-red-600">{err}</p>}
              <button
                type="submit"
                disabled={sending}
                className={`${BUTON} w-full disabled:opacity-60`}
              >
                {sending
                  ? "Gönderiliyor…"
                  : "Başvurumu Tamamla ve Görüşme Saatimi Seç →"}
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
}
