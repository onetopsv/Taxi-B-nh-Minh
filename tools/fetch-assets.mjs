// Tải texture và HDRI CC0 từ Poly Haven về public/tex (chạy một lần trên máy của bạn).
import fs from 'node:fs';
const TEX = ['asphalt_04', 'worn_patterned_pavers', 'painted_plaster_wall', 'cracked_concrete_wall', 'painted_metal_shutter', 'rusty_corrugated_iron', 'clay_roof_tiles_02', 'japanese_camphor_bark'];
const get = async (url, file) => { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); };
const manifest = { tex: [], hdr: null };
for (const t of TEX) {
  try { for (const k of ['diff', 'nor_gl', 'rough']) await get(`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${t}/${t}_${k}_1k.jpg`, `public/tex/${t}_${k}_1k.jpg`); manifest.tex.push(t); console.log('ok', t); }
  catch (e) { console.log('bỏ qua', t, e.message); }
}
try { const f = 'belfast_sunset_puresky_2k.hdr'; await get(`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/${f}`, 'public/tex/' + f); manifest.hdr = f; console.log('ok', f); }
catch (e) { console.log('bỏ qua HDRI', e.message); }
fs.writeFileSync('public/tex/manifest.json', JSON.stringify(manifest));
