// Meta kırılım CSV'lerini (yaş, cinsiyet, yerleşim, bölge) ad_breakdown tablosuna yükler.
// Kullanım: node scripts/ad-breakdown-import.mjs <funnel> <csv> [<csv> ...]
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
const [funnel, ...files] = process.argv.slice(2);
const env = Object.fromEntries(fs.readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const parse = (txt) => {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < txt.length; i++) { const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; } else if (c !== "\r") cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows;
};
const num = (v) => (v === "" || v == null ? 0 : Number(v) || 0);
const agg = new Map();
for (const f of files) {
  const [h, ...rows] = parse(fs.readFileSync(f, "utf8")).filter((r) => r.length > 3);
  const ix = (n) => h.findIndex((x) => x.startsWith(n));
  const iAd = (() => { const a = h.findIndex((x) => x === "Reklam Adı"); return a >= 0 ? a : ix("Reklam seti adı"); })(), iAge = h.indexOf("Yaş"), iG = h.indexOf("Cinsiyet"), iReg = h.indexOf("Bölge"), iPl = h.indexOf("Platform"), iAl = h.indexOf("Reklam Alanı");
  const iS = ix("Harcanan Tutar"), iI = h.indexOf("Gösterim"), iC = h.indexOf("Bağlantı Tıklamaları"), iL = h.indexOf("Sonuçlar"), iV = h.indexOf("Yönlendirme Sayfası Görüntülemeleri"), iD = h.indexOf("Rapor Başlangıcı");
  const hasAge = iAge >= 0;
  for (const r of rows) {
    const dims = [];
    if (hasAge) { dims.push(["age", r[iAge]]); if (iG >= 0) dims.push(["gender", r[iG]]); }
    else if (iG >= 0) dims.push(["gender", r[iG]]);
    else if (iReg >= 0) dims.push(["region", r[iReg]]);
    else if (iPl >= 0) dims.push(["placement", `${r[iPl]} · ${r[iAl]}`]);
    for (const [dimension, value] of dims) {
      const k = [r[iD], funnel, r[iAd], r[iAd], dimension, value].join("|");
      const o = agg.get(k) || { date: r[iD], funnel, campaign: r[iAd], creative: r[iAd], dimension, value, spend: 0, impressions: 0, clicks: 0, meta_leads: 0, landing_views: 0 };
      o.spend += num(r[iS]); o.impressions += num(r[iI]); o.clicks += num(r[iC]); o.meta_leads += num(r[iL]); o.landing_views += iV >= 0 ? num(r[iV]) : 0; agg.set(k, o);
    }
  }
}
if (process.env.REPLACE === "1") { const { error: e0 } = await sb.from("ad_breakdown").delete().eq("funnel", funnel); if (e0) { console.error(e0.message); process.exit(1); } }
const out = [...agg.values()].map((o) => ({ ...o, spend: +o.spend.toFixed(2) }));
const { error } = await sb.from("ad_breakdown").upsert(out, { onConflict: "date,funnel,campaign,creative,dimension,value" });
if (error) { console.error(error.message); process.exit(1); }
const by = {}; for (const o of out) by[o.dimension] = (by[o.dimension] || 0) + 1;
console.log("yüklendi", out.length, by);
