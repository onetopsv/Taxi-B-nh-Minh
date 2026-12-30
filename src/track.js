// Bộ dựng hình gộp, lớp ảnh bề mặt sinh bằng code, và mặt đường.
import * as THREE from 'three';
import { BufferGeometryUtils } from './util.js';

export const L = 240;            // chiều dài một đoạn lặp (m)
export const ROAD_W = 14, WALK_W = 4.2;

export function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (x, y) => x + r() * (y - x);
  r.int = (x, y) => Math.floor(r.range(x, y + 1));
  r.pick = (l) => l[Math.floor(r() * l.length)];
  return r;
}

// Gom mọi khối tĩnh thành một BufferGeometry (pos, normal, uv, color, aSurf).
const C = new THREE.Color();
export class Builder {
  constructor() { this.parts = []; }
  add(geo, color, surf, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, uvRect = null) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    C.set(color);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSurf', new THREE.BufferAttribute(new Float32Array(n).fill(surf), 1));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (uvRect) { const u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, uvRect[0] + u.getX(i) * uvRect[2], uvRect[1] + u.getY(i) * uvRect[3]); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'aSurf'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    this.parts.push(g);
    return this;
  }
  box(w, h, d, color, surf, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, surf, x, y, z, rx, ry, rz); }
  cyl(r0, r1, h, color, surf, x, y, z, seg = 8, rx, ry, rz) { return this.add(new THREE.CylinderGeometry(r0, r1, h, seg), color, surf, x, y, z, rx, ry, rz); }
  ball(r, color, surf, x, y, z, sx = 1, sy = 1, sz = 1, seg = 8) { const g = new THREE.SphereGeometry(r, seg, Math.max(5, seg - 2)); g.scale(sx, sy, sz); return this.add(g, color, surf, x, y, z); }
  // thanh nối hai điểm
  beam(a, b, t, color, surf) {
    const d = new THREE.Vector3().subVectors(b, a), g = new THREE.BoxGeometry(t, t, d.length());
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()));
    return this.add(g, color, surf, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  }
  // tấm chữ lấy từ atlas; ry: hướng mặt nhìn
  sign(w, h, rect, x, y, z, ry = 0) { return this.add(new THREE.PlaneGeometry(w, h), 0xffffff, 14, x, y, z, 0, ry, 0, rect); }
  // chia theo ô z để loại phần ngoài khung hình và ngoài vùng bóng
  buildBuckets(size = 40) {
    const map = new Map();
    for (const g of this.parts) {
      g.computeBoundingBox();
      const bb = g.boundingBox, key = bb.max.z - bb.min.z > size ? 'long' : Math.floor((bb.max.z + bb.min.z) / 2 / size);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(g);
    }
    this.parts = [];
    return [...map.values()].map((l) => { const g = BufferGeometryUtils.mergeGeometries(l); g.computeBoundingSphere(); return g; });
  }
  build() { const g = BufferGeometryUtils.mergeGeometries(this.parts); this.parts = []; g.computeBoundingSphere(); return g; }
}

// ---- Lớp ảnh bề mặt 256x256: R,G = pháp tuyến, B = độ sáng, A = roughness ----
function tileNoise(seed) {
  const r = rng(seed), N = 256, t = new Float32Array(N * N).map(() => r());
  return (x, y, f) => {
    x *= f; y *= f;
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (i, j) => t[((j % f + f) % f) * N + ((i % f + f) % f)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy;
  };
}
export function makeLayers(size = 256) {
  const data = new Uint8Array(size * size * 4 * 9);
  const n = tileNoise(11);
  const fr = (v) => v - Math.floor(v);
  const gens = [
    (u, v) => { const s = n(u, v, 128), k = n(u, v, 64), big = n(u, v, 8); return [s * 0.7 + k * 0.5, 0.5 + (s - 0.5) * 0.45 + (k - 0.5) * 0.25 + (big - 0.5) * 0.12, 0.5 + (0.5 - k) * 0.4, 1.6]; },
    (u, v) => { const row = Math.floor(v * 8), bx = fr(u * 8 + (row % 2) * 0.5), by = fr(v * 8); const edge = Math.min(bx, 1 - bx, by, 1 - by); const m = edge < 0.05 ? 0 : 1; const id = n((Math.floor(u * 8 + (row % 2) * 0.5) + 0.5) / 8, (row + 0.5) / 8, 8); return [m * 1.2 + n(u, v, 64) * 0.25, m ? 0.42 + id * 0.22 + (n(u, v, 32) - 0.5) * 0.15 : 0.3, 0.55, 3]; },
    (u, v) => { const a = n(u, v, 64), b = n(u, v, 16); return [a * 0.4 + b * 0.5, 0.5 + (a - 0.5) * 0.12 + (b - 0.5) * 0.14, 0.5, 2]; },
    (u, v) => { const s = fr(v * 14); return [Math.sin(s * Math.PI) * 1.4, 0.5 + (s < 0.1 ? -0.18 : 0) + (n(u, v, 16) - 0.5) * 0.15, 0.45 + n(u, v, 32) * 0.15, 3]; },
    (u, v) => { const rust = Math.max(0, n(u, v, 8) * 0.6 + n(u, v, 32) * 0.4 - 0.55) * 3; return [Math.sin(u * Math.PI * 24) * 0.9, 0.52 - rust * 0.3, 0.45 + rust, 3]; },
    (u, v) => { const row = Math.floor(v * 8), x = fr(u * 10 + (row % 2) * 0.5), y = fr(v * 8); return [Math.sin(x * Math.PI) * 0.8 + y * 0.9, 0.35 + y * 0.3 + (n(u, v, 16) - 0.5) * 0.3, 0.5, 2.5]; },
    (u, v) => { const a = n(u, v, 32), c = Math.abs(n(u, v, 6) - 0.5) < 0.012 ? 1 : 0; return [a * 0.4 - c, 0.5 + (n(u, v, 8) - 0.5) * 0.3 - c * 0.2, 0.55, 2]; },
    (u, v) => { const a = n(u, v, 128), w = Math.sin((u * 3 + n(u, v, 8) * 0.6 + v * 6) * Math.PI * 2); return [a * 0.3 + w * 0.35, 0.5 + (a - 0.5) * 0.3, 0.5, 2]; },
    (u, v) => { const a = n(u, v, 16), ridge = Math.abs(Math.sin((u * 14 + a * 2) * Math.PI)); return [ridge + n(u, v, 64) * 0.4, 0.34 + ridge * 0.25 + (n(u, v, 32) - 0.5) * 0.2, 0.55, 2.5]; },
  ];
  gens.forEach((gen, layer) => {
    const h = new Float32Array(size * size), o = layer * size * size * 4, aux = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const r = gen(x / size, y / size); h[y * size + x] = r[0]; aux.push(r); }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, [, alb, rough, str] = aux[i];
      const dx = h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)];
      const dy = h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x];
      const p = o + i * 4;
      data[p] = THREE.MathUtils.clamp(128 - dx * str * 64, 0, 255);
      data[p + 1] = THREE.MathUtils.clamp(128 - dy * str * 64, 0, 255);
      data[p + 2] = THREE.MathUtils.clamp(alb * 255, 0, 255);
      data[p + 3] = THREE.MathUtils.clamp(rough * 255, 0, 255);
    }
  });
  const tex = new THREE.DataArrayTexture(data, size, size, 9);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
  return tex;
}

// Nếu đã chạy `npm run assets`, thay lớp sinh bằng code bằng ảnh Poly Haven.
const PH = ['asphalt_04', 'worn_patterned_pavers', 'painted_plaster_wall', 'painted_metal_shutter', 'rusty_corrugated_iron', 'clay_roof_tiles_02', 'cracked_concrete_wall', null, 'japanese_camphor_bark'];
export async function loadRealLayers(tex, list) {
  if (!list.length) return;
  const size = tex.image.width, cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const pixels = async (url) => { const img = new Image(); img.src = url; await img.decode(); g.drawImage(img, 0, 0, size, size); return g.getImageData(0, 0, size, size).data; };
  for (let i = 0; i < PH.length; i++) {
    if (!PH[i] || !list.includes(PH[i])) continue;
    const [d, n, r] = await Promise.all(['diff', 'nor_gl', 'rough'].map((k) => pixels(`./tex/${PH[i]}_${k}_1k.jpg`)));
    let mean = 0;
    for (let p = 0; p < d.length; p += 4) mean += d[p] + d[p + 1] + d[p + 2];
    mean /= (d.length / 4) * 3;
    const o = i * size * size * 4;
    for (let p = 0; p < d.length; p += 4) {
      tex.image.data[o + p] = n[p];
      tex.image.data[o + p + 1] = 255 - n[p + 1];
      tex.image.data[o + p + 2] = Math.min(255, ((d[p] + d[p + 1] + d[p + 2]) / 3 / mean) * 128);
      tex.image.data[o + p + 3] = r[p];
    }
  }
  tex.needsUpdate = true;
}

// Mặt đường và vỉa hè của một đoạn, chung cho cả 4 cảnh.
export function buildRoad(b, { walkRight = true, walkLeft = true } = {}) {
  const plane = (w, d, color, surf, x, y, z) => b.add(new THREE.PlaneGeometry(w, d), color, surf, x, y, z, -Math.PI / 2);
  plane(ROAD_W, L, 0x4a4a4d, 7, 0, 0, -L / 2);
  for (let z = -2; z > -L; z -= 8) { plane(0.14, 4, 0xd8d8cc, 0, 3.5, 0.006, z - 2); plane(0.14, 4, 0xd8d8cc, 0, -3.5, 0.006, z - 2); }
  for (const x of [-0.12, 0.12]) plane(0.12, L, 0xe0b020, 0, x, 0.007, -L / 2);
  for (const x of [-6.6, 6.6]) plane(0.14, L, 0xd8d8cc, 0, x, 0.006, -L / 2);
  for (const [on, s] of [[walkRight, 1], [walkLeft, -1]]) {
    if (!on) continue;
    b.box(WALK_W, 0.16, L, 0xa89a90, 6, s * (7 + WALK_W / 2), 0.08, -L / 2);
    for (let z = 0; z > -L; z -= 2) b.box(0.22, 0.19, 1.96, (z / 2) % 2 ? 0xbdbdb5 : 0x99948c, 5, s * 7.05, 0.095, z - 1);
  }
}
