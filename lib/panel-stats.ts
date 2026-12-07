// Panel matrisleri için sade ama doğru istatistik yardımcıları. Küçük örneklemde
// "fark var" demeden önce güven aralığı ve anlamlılık testi kullanılır.

/** Wilson %95 güven aralığı (oran için; küçük n'de normal yaklaşıma göre çok daha güvenilir). */
export function wilson(k: number, n: number, z = 1.96): { p: number; lo: number; hi: number } | null {
  if (!n) return null;
  const p = k / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { p, lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

/** Bir oran, referans orandan güvenilir şekilde farklı mı? (aralık referansı dışarıda bırakıyor mu) */
export function differsFrom(k: number, n: number, ref: number): "higher" | "lower" | "same" | null {
  const w = wilson(k, n);
  if (!w) return null;
  if (w.lo > ref) return "higher";
  if (w.hi < ref) return "lower";
  return "same";
}

/** İki oran testi (iki yönlü, havuzlanmış z). Büyük sayılar (tık/gösterim) için uygundur. */
export function twoProportionP(k1: number, n1: number, k2: number, n2: number): number | null {
  if (!n1 || !n2) return null;
  const p = (k1 + k2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (!se) return null;
  const z = (k1 / n1 - k2 / n2) / se;
  return 2 * (1 - normalCdf(Math.abs(z)));
}

function normalCdf(x: number): number {
  // Abramowitz–Stegun yaklaşımı
  const t = 1 / (1 + 0.2316419 * x);
  const d = 0.3989423 * Math.exp((-x * x) / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return 1 - p;
}

/** Sayım (Poisson) için %95 aralık: n başvuru → maliyet aralığı (harcama / n). */
export function costRange(spend: number, n: number): { lo: number; hi: number } | null {
  if (!n || !spend) return null;
  const hw = 1.96 * Math.sqrt(n);
  const nHi = n + hw;
  const nLo = Math.max(0.5, n - hw);
  return { lo: spend / nHi, hi: spend / nLo };
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export const pctTxt = (x: number) => `%${Math.round(x * 100)}`;
