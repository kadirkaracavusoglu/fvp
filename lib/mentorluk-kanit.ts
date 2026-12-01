// /fitsistem-mentorluk sosyal kanıtları. YALNIZ gerçek ve paylaşım izni olan içerik girilir.
// Boş liste → bölüm yayında hiç görünmez (taslak önizlemede yer tutucu çıkar).

/** Videonun altında kayan rakam şeridi. */
export const SAYILAR: { deger: string; aciklama: string }[] = [
  { deger: "1,5 ay", aciklama: "Hande Hoca ile sistemi kurma süresi" },
  { deger: "65", aciklama: "ilk duyuruda gelen başvuru" },
  { deger: "7", aciklama: "kazanılan online danışan" },
];

export type Sonuc = {
  ad: string;
  etiket: string;
  sonuc: string;
  detay: string;
  videoId?: string;
  /** Dikey (9:16) kapak görseli: public/mentorluk/ içine. Yoksa YouTube kapağı kullanılır. */
  kapak?: string;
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
