// /fitsistem-mentorluk sosyal kanıtları. YALNIZ gerçek ve paylaşım izni olan içerik girilir.
// Boş liste → bölüm yayında hiç görünmez (taslak önizlemede yer tutucu çıkar).

export type Sonuc = {
  ad: string;
  etiket: string;
  sonuc: string;
  detay: string;
  videoId?: string;
  /** Dikey (9:16) kapak görseli: public/mentorluk/ içine. Yoksa YouTube kapağı kullanılır. */
  kapak?: string;
  /** Video yoksa koçun fotoğrafı: public/mentorluk/koclar/ içine (ör. "/mentorluk/koclar/ayse.webp"). */
  foto?: string;
  alinti?: string;
};

export const SONUCLAR: Sonuc[] = [
  {
    ad: "Hande Hoca",
    etiket: "Sıfırdan online koçluk",
    sonuc: "7 online danışan",
    detay: "1,5 ayda sistem kuruldu · ilk duyuruda 65 başvuru",
    videoId: "L_2y4a_k5hY",
  },
];

export const TASLAK = process.env.NEXT_PUBLIC_MENTORLUK_TASLAK === "1";
