// Genel uç noktalara gelen girdiyi temizler + webhook sırlarını sabit zamanda karşılaştırır (9 Ara 2026, güvenlik incelemesi).
import { timingSafeEqual } from "node:crypto";

// Yalnız sunucunun yazması gereken (ciro/ulaşılma) olaylar; herkese açık /api/track ile yazılamaz.
const SERVER_ONLY_EVENTS = new Set(["vsl_sale", "vsl_closed_won", "vsl_reached"]);
export const isServerOnlyEvent = (name: string) => SERVER_ONLY_EVENTS.has(name);

// Sunucuya ait anahtarlar istemciden gelemez (ör. funnel_override yolu değiştirirdi).
const RESERVED = new Set(["funnel_override"]);

export function sanitizeAttribution(v: unknown): Record<string, string> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Record<string, string> = {};
  let n = 0;
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (n >= 40) break;
    if (!/^[a-z0-9_]{1,40}$/i.test(k) || RESERVED.has(k)) continue;
    if (typeof val !== "string" && typeof val !== "number") continue;
    out[k] = String(val).slice(0, 300);
    n++;
  }
  return n ? out : null;
}

export function sanitizeMeta(v: unknown): Record<string, string | number | boolean> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: Record<string, string | number | boolean> = {};
  let n = 0;
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (n >= 20) break;
    if (!/^[a-z0-9_]{1,40}$/i.test(k)) continue;
    if (typeof val === "string") out[k] = val.slice(0, 200);
    else if (typeof val === "number" && Number.isFinite(val)) out[k] = val;
    else if (typeof val === "boolean") out[k] = val;
    else continue;
    n++;
  }
  return n ? out : null;
}

export function secretMatches(provided: string, expected: string): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
