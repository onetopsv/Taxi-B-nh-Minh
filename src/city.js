// Bốn cảnh: nhà, cây, vỉa hè, địa danh. Đơn vị mét.
import * as THREE from 'three';
import { Builder, buildRoad, rng, L } from './track.js';
import { R } from './atlas.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HOUSE = [0xe8c56a, 0x8fc4b7, 0xe89a7a, 0xf1ead8, 0x9db8dd, 0xd8a7c0, 0xb7cf8a, 0xf0b85a, 0xc9d6d3, 0xe2775f, 0x7fb0c9, 0xede0a6];
const CLOTH = [0xd8423a, 0x2f6db5, 0x2f9a67, 0xe3a62b, 0xf0f0ec, 0x333a48, 0xa4478f];
const SIGNS = ['chaoluon', 'banhmuot', 'pho', 'caphe', 'banhmi', 'nuocmia', 'suaxe', 'nhathuoc'];

function person(b, r, x, z, y = 0.16, sit = false) {
  const shirt = r.pick(CLOTH), pants = r.pick([0x25282f, 0x3b4a66, 0x5a5048]);
  const h = sit ? -0.42 : 0;
  for (const s of [-0.1, 0.1]) {
    if (sit) { b.box(0.14, 0.14, 0.42, pants, 0, x + s, y + 0.45, z + 0.18); b.cyl(0.065, 0.055, 0.45, pants, 0, x + s, y + 0.22, z + 0.37, 6); }
    else b.cyl(0.075, 0.06, 0.82, pants, 0, x + s, y + 0.41, z, 6);
  }
  b.cyl(0.19, 0.15, 0.56, shirt, 0, x, y + 1.1 + h, z, 8);
  for (const s of [-0.24, 0.24]) b.cyl(0.05, 0.04, 0.55, shirt, 0, x + s, y + 1.07 + h, z, 5);
  b.ball(0.12, 0xc99472, 0, x, y + 1.52 + h, z, 1, 1, 1, 6);
  if (r() < 0.45) b.cyl(0.02, 0.27, 0.14, 0xd9c58c, 0, x, y + 1.66 + h, z, 10); // nón lá
  else b.ball(0.125, 0x1b1512, 0, x, y + 1.56 + h, z + 0.02, 1, 0.85, 1, 6);
}

function stool(b, r, x, z) {
  const c = r.pick([0xc9352c, 0x2763b0, 0x2f8f4e]);
  b.box(0.34, 0.05, 0.34, c, 0, x, 0.58, z);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.cyl(0.018, 0.028, 0.4, c, 0, x + dx * 0.13, 0.36, z + dz * 0.13, 4);
}
function table(b, r, x, z, people = true) {
  b.box(0.7, 0.04, 0.7, 0xb9bfc4, 9, x, 0.86, z);
  b.cyl(0.04, 0.04, 0.7, 0x777777, 9, x, 0.5, z, 5);
  for (let i = 0; i < 4; i++) b.cyl(0.07, 0.05, 0.07, 0xeeeae0, 0, x + r.range(-0.25, 0.25), 0.91, z + r.range(-0.25, 0.25), 7);
  for (const dz of [-0.6, 0.6]) { stool(b, r, x, z + dz); if (people && r() < 0.6) person(b, r, x, z + dz, 0.16, true); }
}

function parkedBike(b, r, x, z, ry) {
  const c = r.pick([0xb3202a, 0x1d3f8a, 0x151515, 0xe8e8e8, 0x6a6f76]);
  const p = new Builder();
  for (const dz of [-0.62, 0.62]) { p.add(new THREE.TorusGeometry(0.25, 0.065, 5, 10), 0x141414, 0, 0, 0.27, dz, 0, Math.PI / 2); p.cyl(0.09, 0.09, 0.08, 0xaaaaaa, 9, 0, 0.27, dz, 8, 0, 0, Math.PI / 2); }
  p.ball(0.3, c, 17, 0, 0.55, 0.2, 0.6, 0.6, 1.5).box(0.24, 0.1, 0.7, 0x18181a, 0, 0, 0.78, 0.25).box(0.3, 0.55, 0.14, c, 17, 0, 0.62, -0.42, -0.35);
  p.box(0.6, 0.05, 0.05, 0x222222, 9, 0, 1.02, -0.46).ball(0.11, 0xf5f0d8, 9, 0, 0.93, -0.55);
  const g = p.build(); g.rotateY(ry); g.translate(x, 0.16, z); b.parts.push(g);
}

// Nhà ống 3–5 tầng. side: +1 bên phải đường, -1 bên trái. Mặt tiền tại |x| = 11.2.
function tubeHouse(b, r, side, z, w) {
  const floors = r.int(3, 5), fh = 3.3, H = floors * fh + 0.4;
  const color = r.pick(HOUSE), trim = r.pick([0xf4efe2, 0x8a5a44, 0x4f6d7a, 0xffffff]);
  const x0 = 11.2, depth = 9, set = r.range(0, 0.45);
  const fx = side * (x0 + set), X = (off) => fx + side * off; // off > 0: lùi vào trong nhà
  b.box(depth, H, w - 0.04, color, 1, X(depth / 2), H / 2, z);
  // tầng trệt: cửa hàng
  const open = r() < 0.6;
  b.box(0.12, 2.75, w - 0.5, open ? 0x2b221c : 0x9aa4ab, open ? 0 : 2, X(-0.04), 1.55, z);
  if (open) {
    for (let k = 0; k < 3; k++) {
      b.box(0.1, 0.05, w - 0.8, 0x8b6b48, 0, X(-0.12), 0.7 + k * 0.6, z);
      for (let dz = -w / 2 + 0.6; dz < w / 2 - 0.6; dz += 0.28) b.box(0.08, r.range(0.14, 0.38), 0.18, r.pick(CLOTH), 0, X(-0.15), 0.88 + k * 0.6, z + dz);
    }
    b.box(0.14, 0.5, w - 0.5, 0x9aa4ab, 2, X(-0.08), 2.75, z);
  }
  const name = r.pick(SIGNS), ry = -side * Math.PI / 2;
  b.box(0.1, 0.82, w - 0.14, 0x3a3a3a, 9, X(-0.14), 3.42, z);
  b.sign(w - 0.2, 0.74, R[name], X(-0.2), 3.42, z, ry);
  // mái hiên bạt
  if (r() < 0.65) {
    const c = r.pick([0x2e7d5b, 0xc23b2e, 0x2c5f9e, 0xd98f26]);
    b.box(1.6, 0.05, w - 0.3, c, 10, X(-0.9), 2.78, z, 0, 0, side * 0.22);
    for (let dz = -w / 2 + 0.35; dz < w / 2 - 0.2; dz += 0.42) b.box(0.02, 0.22, 0.3, c, 10, X(-1.68), 2.5, z + dz);
  }
  if (r() < 0.35) b.sign(0.7, 1.6, R[r.pick(['comphong', 'nhanghi', 'sim'])], X(-0.75), 5.2, z - w / 2 + 0.12, side > 0 ? 0 : 0);
  // các tầng trên
  const style = r.int(0, 3);
  for (let f = 1; f < floors; f++) {
    const y = f * fh + 0.5;
    b.box(0.18, 0.16, w - 0.04, trim, 1, X(-0.05), y - 0.1, z);
    const wn = r.int(1, 3), ww = (w - 0.9) / wn;
    for (let i = 0; i < wn; i++) {
      const wz = z - (w - 0.9) / 2 + ww * (i + 0.5);
      b.box(0.08, 2.15, ww - 0.12, trim, 1, X(-0.02), y + 1.15, wz);
      b.box(0.1, 2.0, ww - 0.26, r.pick([0x1d2a33, 0x33414a, 0x4a3a2a]), 8, X(-0.03), y + 1.12, wz);
      b.box(0.12, 2.0, 0.05, trim, 0, X(-0.04), y + 1.12, wz);
    }
    if (style !== 3) {
      const d = style === 1 ? 0.95 : 0.7;
      b.box(d, 0.12, w - 0.2, trim, 5, X(-d / 2), y, z);
      if (style === 0) { // lan can song sắt
        b.box(0.06, 0.06, w - 0.2, 0x2a2e33, 9, X(-d + 0.05), y + 1.0, z);
        for (let dz = -w / 2 + 0.2; dz < w / 2 - 0.15; dz += 0.22) b.box(0.03, 0.95, 0.03, 0x2a2e33, 9, X(-d + 0.05), y + 0.52, z + dz);
      } else if (style === 1) b.box(0.1, 0.95, w - 0.2, color, 1, X(-d + 0.06), y + 0.5, z);
      else { b.box(0.05, 0.75, w - 0.3, 0x6f98a6, 8, X(-d + 0.05), y + 0.5, z); b.box(0.09, 0.07, w - 0.2, 0xd5d8da, 9, X(-d + 0.05), y + 0.93, z); }
      for (let i = 0; i < 3; i++) if (r() < 0.45) { // chậu cây
        const pz = z + r.range(-w / 2 + 0.5, w / 2 - 0.5);
        b.cyl(0.14, 0.1, 0.22, 0x9c5a3c, 0, X(-d + 0.3), y + 0.17, pz, 7).ball(r.range(0.16, 0.3), r.pick([0x3f6b2a, 0x56803a]), 16, X(-d + 0.3), y + 0.45, pz, 1, 1, 1, 6);
      }
      if (r() < 0.25) for (let dz = -1; dz < 1; dz += 0.4) b.box(0.02, r.range(0.4, 0.75), 0.3, r.pick(CLOTH), 10, X(-d + 0.2), y + 1.55, z + dz); // quần áo phơi
    }
    if (r() < 0.5) { const az = z + (r() < 0.5 ? -1 : 1) * (w / 2 - 0.55); b.box(0.32, 0.56, 0.8, 0xe4e4de, 0, X(-0.16), y + 2.55, az); b.cyl(0.2, 0.2, 0.02, 0x555a60, 9, X(-0.33), y + 2.55, az - 0.1, 10, 0, 0, Math.PI / 2); }
  }
  for (let f = 1; f < floors; f++) for (const e of [-1, 1]) for (const off of [2.2, 5.6]) {
    b.box(1.25, 1.55, 0.06, trim, 1, X(off), f * fh + 1.6, z + e * (w / 2 - 0.01));
    b.box(1.0, 1.3, 0.08, 0x243440, 8, X(off), f * fh + 1.6, z + e * (w / 2 - 0.005));
  }
  // mái: tôn hoặc tường chắn, bồn inox
  const roof = r.int(0, 2);
  if (roof === 0) b.box(3.4, 0.07, w - 0.1, r.pick([0xa8453a, 0x3f6f9a, 0x8a9096]), 3, X(1.3), H + 0.75, z, 0, 0, side * 0.3);
  else if (roof === 1) b.box(3, 0.1, w, 0xb5533c, 4, X(1.2), H + 0.6, z, 0, 0, side * 0.45);
  else b.box(0.2, 0.9, w - 0.04, color, 1, X(0.1), H + 0.45, z);
  if (r() < 0.6) {
    const tz = z + r.range(-0.8, 0.8), ty = H + (roof === 2 ? 0 : 1.2);
    b.cyl(0.55, 0.55, 1.3, 0xd9dde0, 9, X(3.2), ty + 1.0, tz, 14, Math.PI / 2);
    for (const dz of [-0.5, 0.5]) b.box(0.9, 0.9, 0.06, 0x6a6e72, 9, X(3.2), ty + 0.1, tz + dz);
  }
}

function streetLife(b, r, side) {
  for (let z = -3; z > -L + 3; z -= r.range(2.6, 4.4)) {
    const k = r(), x = side * r.range(8.3, 9.9);
    if (k < 0.34) parkedBike(b, r, side * 10, z, side * Math.PI / 2 + r.range(-0.2, 0.2));
    else if (k < 0.55) table(b, r, x, z);
    else if (k < 0.62) { // xe bánh mì
      b.box(0.8, 0.75, 1.5, 0xd8d8d2, 9, x, 0.85, z).box(0.7, 0.55, 1.4, 0x9fc3cc, 8, x, 1.52, z).box(0.95, 0.07, 1.7, 0xc23b2e, 10, x, 2.05, z);
      for (const dz of [-0.6, 0.6]) { b.add(new THREE.TorusGeometry(0.22, 0.04, 5, 12), 0x222222, 0, x - side * 0.42, 0.4, z + dz, 0, Math.PI / 2); b.box(0.04, 0.5, 0.04, 0x888888, 9, x, 1.9, z + dz); }
      for (let i = 0; i < 9; i++) b.ball(0.07, 0xd09a4a, 0, x + r.range(-0.2, 0.2), 1.3, z + r.range(-0.6, 0.6), 1, 0.8, 2.2, 6);
      b.sign(1.4, 0.3, R.banhmi, x - side * 0.41, 0.95, z, -side * Math.PI / 2);
      person(b, r, x + side * 0.75, z);
    } else if (k < 0.82) { person(b, r, x, z); if (r() < 0.5) person(b, r, x + 0.5, z - 0.4); }
  }
}

function poles(b, r, side) {
  const x = side * 7.55;
  for (let z = -6; z > -L; z -= 30) {
    b.cyl(0.11, 0.16, 8.6, 0xaaa69c, 5, x, 4.3, z, 8);
    b.box(1.1, 0.09, 0.09, 0x55524c, 9, x, 7.9, z).box(0.8, 0.08, 0.08, 0x55524c, 9, x, 7.2, z);
    b.box(0.35, 0.5, 0.25, 0x6d7278, 9, x, 6.2, z);
    // đèn đường
    b.box(1.4, 0.07, 0.07, 0x777777, 9, x - side * 0.7, 8.45, z).box(0.5, 0.12, 0.22, 0xdddddd, 9, x - side * 1.4, 8.4, z);
    for (let w = 0; w < 9; w++) { // dây điện chằng chịt
      const y0 = r.range(6.1, 8), y1 = r.range(6.1, 8), dx = r.range(-0.45, 0.45), sag = r.range(0.2, 0.75);
      let prev = V(x + dx, y0, z);
      for (let i = 1; i <= 6; i++) {
        const t = i / 6, p = V(x + dx * (1 - 2 * t), y0 + (y1 - y0) * t - sag * 4 * t * (1 - t), z - 30 * t);
        b.beam(prev, p, 0.016, 0x151515, 0); prev = p;
      }
    }
    if (r() < 0.6) b.beam(V(x, 7, z), V(side * 11.4, r.range(5, 8), z - r.range(2, 9)), 0.015, 0x151515, 0);
  }
}

// Cây: thân gộp vào tĩnh, tán là danh sách cụm lá (instanced).
function phiLao(b, r, leaves, x, z, h, lean = 0) {
  const top = V(x + lean, h, z + r.range(-0.4, 0.4));
  const mid = V(x + lean * 0.35, h * 0.5, z);
  const seg = (a, c, r0, r1, col, surf) => {
    const d = c.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
    b.add(g, col, surf, (a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2);
  };
  b.cyl(0.29, 0.34, 1.25, 0xe9e6da, 5, x, 0.62, z, 10); // gốc quét vôi trắng
  seg(V(x, 1.2, z), mid, 0.29, 0.22, 0x8d7a66, 12);
  seg(mid, top, 0.22, 0.05, 0x8d7a66, 12);
  const n = Math.round(h * 1.15);
  for (let i = 0; i < n; i++) {
    const t = r.range(0.36, 1.0), base = t < 0.5 ? V(x, 1.2, z).lerp(mid, t * 2) : mid.clone().lerp(top, (t - 0.5) * 2);
    const a = r() * Math.PI * 2, len = (1.15 - t) * h * 0.2 + 0.7;
    const end = base.clone().add(V(Math.cos(a) * len + lean * 0.12, r.range(0.1, 1.1), Math.sin(a) * len));
    seg(base, end, 0.055, 0.015, 0x6d5c4c, 12);
    leaves.needle.push([end.x, end.y, end.z, r.range(0.8, 1.45)]);
    if (r() < 0.45) { const m = base.clone().lerp(end, 0.55); leaves.needle.push([m.x, m.y + 0.2, m.z, r.range(0.8, 1.3)]); }
  }
  leaves.needle.push([top.x, top.y, top.z, 1.2]);
}
function broadTree(b, r, leaves, x, z, h) {
  b.cyl(0.14, 0.24, h * 0.55, 0x7a6552, 12, x, h * 0.27, z, 8);
  b.cyl(0.26, 0.28, 0.9, 0xe9e6da, 5, x, 0.45, z, 10);
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * h * 0.3;
    leaves.broad.push([x + Math.cos(a) * d, h * 0.68 + r.range(-0.9, 1.3), z + Math.sin(a) * d, r.range(0.9, 1.5)]);
  }
}

const ground = (b, x0, x1, y, color, surf, z0 = 0, z1 = -L) => b.add(new THREE.PlaneGeometry(x1 - x0, z0 - z1), color, surf, (x0 + x1) / 2, y, (z0 + z1) / 2, -Math.PI / 2);

function beachSide(b, r) { // bên trái: bãi cát và biển
  ground(b, -48, -11.2, 0.03, 0xd9bf8c, 11);
  ground(b, -900, -48, -0.12, 0x2e5f66, 15);
  for (let z = 0; z > -L; z -= 3) b.ball(1.6, 0xf2f5f2, 0, -48 + Math.sin(z * 0.21) * 1.1, -0.15, z, 0.5, 0.13, 1.3, 5); // bọt sóng
  for (let z = -10; z > -L; z -= r.range(9, 16)) {
    const x = r.range(-36, -18), c = r.pick([0xd8423a, 0xe3a62b, 0x2f6db5]);
    b.cyl(0.04, 0.04, 2.2, 0xcccccc, 9, x, 1.1, z, 5).cyl(0.05, 1.5, 0.55, c, 10, x, 2.3, z, 10);
    b.box(0.6, 0.08, 1.5, 0x8d6a45, 0, x + 1.1, 0.35, z); if (r() < 0.6) person(b, r, x - 1, z + 0.5, 0.03);
  }
  for (let i = 0; i < 5; i++) { // thuyền thúng
    const x = r.range(-46, -30), z = -r.range(5, L - 5);
    b.add(new THREE.CylinderGeometry(1.0, 0.7, 0.55, 16, 1, true), 0x6b4a2c, 12, x, 0.3, z);
    b.add(new THREE.TorusGeometry(1.0, 0.07, 5, 18), 0x3c2a1a, 0, x, 0.58, z, Math.PI / 2);
  }
}

function sceneVinh(b, r, leaves) {
  buildRoad(b);
  for (const side of [1, -1]) {
    let z = -0.1;
    while (z > -L) {
      // bên phải chừa Quảng trường Hồ Chí Minh
      if (side > 0 && z <= -96 && z > -152) { z = -152; continue; }
      let w = r.pick([4, 4, 4, 4.5, 5]);
      const stop = side > 0 && z > -96 ? -96 : -L;
      if (z - w < stop + 1.5) w = z - stop;
      tubeHouse(b, r, side, z - w / 2, w);
      z -= w;
    }
    poles(b, r, side);
    streetLife(b, r, side);
    ground(b, side > 0 ? 11.2 : -60, side > 0 ? 60 : -11.2, 0.02, 0x8d8a80, 5);
  }
  square(b, r, leaves, -124);
  for (let z = -20; z > -L; z -= 47) broadTree(b, r, leaves, -8.3, z, 6.5);
}

function square(b, r, leaves, zc) { // Quảng trường và tượng đài Bác
  ground(b, 11.2, 62, 0.05, 0x96999a, 6, -96, -152);
  // Quảng trường Bình Minh: lát granite theo ô, bó vỉa và bậc tiếp cận.
  for (let x = 14; x <= 60; x += 4) b.box(0.035, 0.018, 56, 0x777d80, 5, x, 0.075, -124);
  for (let z = -98; z >= -150; z -= 4) b.box(48, 0.018, 0.035, 0x777d80, 5, 37, 0.075, z);
  for (let i = 0; i < 4; i++) b.box(15 - i * 1.4, 0.22, 2.2, 0xbfc1bf, 5, 22, 0.12 + i * 0.22, -101 - i * 1.5);
  // Bồn hoa và lan can vòng quanh quảng trường.
  for (const z of [-145, -103]) {
    b.box(45, 0.48, 1.6, 0x6d7566, 5, 37, 0.28, z);
    for (let x = 16; x <= 58; x += 2.4) b.cyl(0.22, 0.18, 0.32, [0x4c7d42,0x668c4a,0x9c6d65][Math.floor(x)%3], 16, x, 0.62, z, 7);
  }
  for (const x of [13.5, 60.5]) {
    b.box(0.16, 1.0, 48, 0x777e80, 9, x, 0.65, -124);
    for (let z = -101; z >= -147; z -= 2.2) b.box(0.09, 0.95, 0.09, 0x9ca3a4, 9, x, 0.65, z);
  }
  for (const dz of [-17, 17]) ground(b, 13, 40, 0.07, 0x4f7a32, 16, zc + dz + 7, zc + dz - 7);
  const X = 22, sc = zc - 17;
  for (let i = 0; i < 3; i++) b.box(10 - i * 2, 0.6, 16 - i * 3, 0xcfc9bd, 5, X, 0.3 + i * 0.6, sc);
  b.box(3.4, 6, 4.4, 0x9d8f86, 5, X, 4.8, sc);
  // tượng (cách điệu): áo đại cán, tay phải giơ chào
  const bronze = 0x9a7648;
  for (const s of [-0.38, 0.38]) b.cyl(0.34, 0.3, 3.2, bronze, 9, X, 9.4, sc + s, 9);
  b.cyl(0.75, 1.0, 3.2, bronze, 9, X, 12.4, sc, 12).ball(0.62, bronze, 9, X, 14.75, sc, 1, 1.15, 0.95, 12);
  b.beam(V(X, 13.6, sc - 0.7), V(X - 1.2, 14.2, sc - 1.6), 0.36, bronze, 9);
  b.beam(V(X - 1.2, 14.2, sc - 1.6), V(X - 1.5, 15.6, sc - 1.7), 0.3, bronze, 9);
  b.beam(V(X, 13.6, sc + 0.7), V(X - 0.1, 11.2, sc + 1.05), 0.34, bronze, 9);
  for (let i = 0; i < 6; i++) { // cột cờ
    const z = zc - 20 + i * 8 + (i > 2 ? 3 : -3);
    b.cyl(0.05, 0.08, 9, 0xd0d0d0, 9, 17, 4.5, z, 6).box(0.03, 0.9, 1.4, 0xc8161d, 10, 17, 8.5, z - 0.72).box(0.04, 0.24, 0.24, 0xf7d117, 0, 17, 8.5, z - 0.72, Math.PI / 4);
  }
  for (let z = -100; z > -150; z -= 9) broadTree(b, r, leaves, 58, z, 9);
  // Cột cờ cao 15 m và cụm đèn pha hai bên.
  for (const x of [17, 57]) {
    b.cyl(0.055, 0.09, 15, 0xd5d9d9, 9, x, 7.5, zc, 10);
    b.box(0.06, 1.35, 2.0, 0xc8161d, 10, x + 0.9, 13.1, zc - 0.75);
    b.box(0.08, 0.12, 0.12, 0xf6e6a0, 13, x, 14.9, zc);
    for (let j = 0; j < 3; j++) b.box(0.18, 0.14, 0.35, 0x33383c, 9, x + (j-1)*0.55, 11.8, zc - 1.1);
  }
  // Ghế đá, thùng rác và biển tên nhìn từ trục đường.
  for (let z = -108; z >= -140; z -= 8) {
    b.box(0.55, 0.12, 2.0, 0xb8b5ad, 5, 16, 0.62, z);
    b.box(0.12, 0.48, 0.12, 0x777a7b, 9, 16, 0.34, z - 0.72);
    b.box(0.12, 0.48, 0.12, 0x777a7b, 9, 16, 0.34, z + 0.72);
    b.box(0.42, 0.72, 0.42, 0x344b4a, 9, 20, 0.38, z);
  }
  b.box(0.35, 2.0, 13, 0x263b40, 9, 12.2, 1.0, -124);
  b.box(0.12, 1.55, 11.8, 0xf0e8d5, 10, 12.0, 1.0, -124);
  // Nhà cao tầng, khối ngân hàng/khách sạn và quán cà phê bao quanh.
  for (const [x,z,w,h,c] of [[66,-108,12,34,0xd9dfe0],[69,-130,14,42,0xb8c8ce],[66,-148,11,29,0xe5d4bf]]) {
    b.box(w,h,8,c,1,x,h/2,z);
    for(let y=3;y<h-2;y+=3.2) for(let k=-4;k<=4;k+=2) b.box(0.09,1.65,1.35,0x344d5b,8,x-w/2-0.06,y,z+k);
  }
  for (let z=-110;z>=-142;z-=16) {
    b.box(5,9,7,0xe5e1d6,1,8,4.5,z);
    b.box(0.18,1.1,5.8,0x24566b,9,5.35,3.0,z);
    b.box(2.8,0.12,7.5,0x39735d,10,7.4,3.0,z-0.8,0,0,-0.12);
  }
  for (let i = 0; i < 9; i++) person(b, r, r.range(13, 36), zc + r.range(-24, 24));
}

function hotel(b, r, x, z, w, side = 1) {
  const floors = r.int(4, 8), H = floors * 3.2 + 1, c = r.pick([0xf2ede2, 0xf5d9a8, 0xbfdbe0, 0xe9b9a0]);
  b.box(9, H, w, c, 1, x + side * 4.5, H / 2, z);
  for (let f = 1; f < floors; f++) {
    b.box(1.0, 0.12, w - 0.6, 0xfaf7ee, 5, x - side * 0.45, f * 3.2, z);
    b.box(0.05, 0.8, w - 0.6, 0x7fa7b5, 8, x - side * 0.92, f * 3.2 + 0.55, z);
    for (let dz = -w / 2 + 1.3; dz < w / 2 - 0.8; dz += 2.2) b.box(0.1, 2.1, 1.5, 0x22343f, 8, x - side * 0.03, f * 3.2 + 1.25, z + dz);
  }
  b.box(0.12, 2.8, w - 1, 0x3b4a52, 8, x - side * 0.05, 1.5, z);
  b.sign(Math.min(w - 1, 6), 1.1, R[r.pick(['khachsan', 'nhanghi2', 'resort'])], x - side * 1.0, H + 0.1, z, -side * Math.PI / 2);
  b.box(2.2, 0.1, w - 1, r.pick([0x2c5f9e, 0xc23b2e]), 10, x - side * 1.1, 3.0, z, 0, 0, side * 0.15);
}

function seafoodStall(b, r, x, z) {
  const c = r.pick([0xc23b2e, 0x2c5f9e, 0x2e7d5b]);
  for (const [dx, dz] of [[-1.8, -2.4], [1.8, -2.4], [-1.8, 2.4], [1.8, 2.4]]) b.cyl(0.05, 0.05, 2.8, 0x99a0a6, 9, x + dx, 1.4, z + dz, 6);
  b.box(2.3, 0.05, 5.4, c, 10, x - 1.05, 2.95, z, 0, 0, 0.2).box(2.3, 0.05, 5.4, c, 10, x + 1.05, 2.95, z, 0, 0, -0.2);
  b.sign(4.4, 0.8, R[r.pick(['haisan', 'muc', 'haisan'])], x - 2.2, 2.5, z, -Math.PI / 2);
  // lò than và khói
  b.box(0.6, 0.8, 1.6, 0x3a3a3a, 9, x - 1.4, 0.55, z - 1.2);
  for (let i = 0; i < 12; i++) b.box(0.3, 0.03, 0.07, 0xff7a20, 13, x - 1.4, 0.97, z - 1.9 + i * 0.12);
  person(b, r, x - 0.8, z - 1.2);
  for (let i = 0; i < 3; i++) b.box(0.55, 0.25, 0.75, 0x2f6db5, 0, x - 1.6, 0.3, z + 0.4 + i * 0.85).ball(0.22, r.pick([0xe86a3a, 0xc9d3d8]), 9, x - 1.6, 0.46, z + 0.4 + i * 0.85, 1, 0.4, 1.5, 7);
  table(b, r, x + 0.3, z - 1); table(b, r, x + 0.8, z + 1.4);
}

function sceneCuaLo(b, r, leaves) {
  buildRoad(b);
  ground(b, 11.2, 90, 0.02, 0x8f887c, 5);
  beachSide(b, r);
  // cổng chợ hải sản và tháp đồng hồ
  const gz = -82, gx = 11.6;
  for (const dz of [-6, 6]) { b.box(1.3, 6, 1.3, 0xe8d29a, 1, gx, 3, gz + dz); b.box(1.6, 0.4, 1.6, 0xa8453a, 4, gx, 6.2, gz + dz); }
  b.box(0.7, 1.7, 11, 0xa93a2e, 1, gx, 5.4, gz).sign(10.4, 1.4, R.cho, gx - 0.37, 5.4, gz, -Math.PI / 2);
  b.box(2.6, 4.6, 2.6, 0xf1e3bb, 1, gx, 8.5, gz).box(3.0, 0.35, 3.0, 0xa8453a, 5, gx, 10.9, gz).cyl(0, 2.2, 1.8, 0xb5533c, 4, gx, 11.95, gz, 4, 0, Math.PI / 4);
  for (const ry of [-Math.PI / 2, 0, Math.PI]) b.add(new THREE.CircleGeometry(0.9, 24), 0xffffff, 14, gx + Math.sin(ry) * 1.32, 9.2, gz + Math.cos(ry) * 1.32, 0, ry, 0, R.clock);
  for (let z = -8; z > -L + 8; z -= 7.5) {
    if (Math.abs(z - gz) < 10) continue;
    seafoodStall(b, r, 13.8, z);
  }
  for (let z = -6; z > -L; z -= r.range(15, 21)) hotel(b, r, r.range(22, 30), z, r.range(9, 14));
  // biển chữ CỬA LÒ
  const sz = -66;
  b.box(0.5, 0.7, 9, 0xd8d3c6, 5, -13.2, 0.35, sz);
  b.sign(8.6, 2.2, R.cualo, -13.2, 1.85, sz, Math.PI / 2).sign(8.6, 2.2, R.cualo, -13.22, 1.85, sz, -Math.PI / 2);
  for (const dz of [-4, 4]) b.cyl(0.07, 0.07, 2.4, 0x888888, 9, -13.21, 1.2, sz + dz, 6);
  for (let z = -4; z > -L; z -= 11) if (Math.abs(z - sz) > 8) phiLao(b, r, leaves, -10.2 - (Math.abs(z - sz) < 24 ? 6 : 0), z, r.range(9, 13), r.range(-0.3, 0.8));
  streetLife(b, r, 1);
  poles(b, r, 1);
}

function sceneAvenue(b, r, leaves) {
  buildRoad(b);
  beachSide(b, r);
  ground(b, 11.2, 120, 0.02, 0x66803a, 16);
  for (let z = -3; z > -L + 1; z -= 8) {
    for (const s of [1, -1]) {
      const zz = z + r.range(-1, 1) - (s < 0 ? 4 : 0);
      phiLao(b, r, leaves, s * 8.4, Math.max(zz, -L + 0.5), r.range(18.5, 21), -s * r.range(3.2, 5));
    }
  }
  for (let z = -12; z > -L; z -= r.range(13, 24)) {
    tubeHouse(b, r, 1, z, 5);
    for (let i = 0; i < 4; i++) broadTree(b, r, leaves, r.range(19, 45), z - r.range(3, 12), r.range(5, 8));
    if (r() < 0.7) table(b, r, 9.6, z + 4);
    if (r() < 0.7) parkedBike(b, r, 10.2, z - 3.5, Math.PI / 2);
  }
  for (let z = -10; z > -L; z -= 19) { // ghế đá
    b.box(0.5, 0.1, 1.6, 0xb8b2a4, 5, -9.9, 0.6, z).box(0.1, 0.5, 1.6, 0xb8b2a4, 5, -10.15, 0.9, z);
    for (const dz of [-0.6, 0.6]) b.box(0.4, 0.4, 0.12, 0xb8b2a4, 5, -9.9, 0.36, z + dz);
    if (r() < 0.6) person(b, r, -9.9, z, 0.2, true);
  }
}

function sceneRiver(b, r, leaves) {
  buildRoad(b);
  // kè và lan can bờ sông
  b.box(0.5, 2.4, L, 0x8f8a80, 5, -11.4, -1.05, -L / 2);
  b.box(0.12, 0.1, L, 0xe8e4da, 5, -11.0, 1.15, -L / 2);
  for (let z = -1; z > -L; z -= 2) b.box(0.14, 1.0, 0.14, 0xe8e4da, 5, -11.0, 0.66, z);
  ground(b, -330, -11.4, -1.5, 0x4a5c44, 15);
  ground(b, -900, -330, -0.6, 0x55703a, 16);
  ground(b, 11.2, 120, 0.02, 0x6a8440, 16);
  for (let z = -8; z > -L; z -= 24) if (Math.abs(z + 125) > 26) broadTree(b, r, leaves, -9.6, z, r.range(5, 6.2));
  for (let z = -4; z > -L; z -= r.range(6, 10)) {
    if (r() < 0.55) tubeHouse(b, r, 1, z, 5); else { phiLao(b, r, leaves, r.range(13, 17), z, r.range(10, 14), r.range(-1, 0)); broadTree(b, r, leaves, r.range(18, 30), z, 7); }
    if (r() < 0.5) table(b, r, 9.4, z);
    else if (r() < 0.6) parkedBike(b, r, 10, z, Math.PI / 2);
  }
  for (let i = 0; i < 6; i++) { // thuyền trên sông Lam
    const x = -r.range(30, 230), z = -r.range(0, L);
    b.ball(1, 0x5a3d28, 12, x, -1.4, z, 1.1, 0.55, 4.2, 10).box(1.4, 0.9, 2.2, 0x8a6a48, 4, x, -0.65, z + 0.8);
    person(b, r, x, z - 1.8, -1.1);
  }
  // cầu Bến Thủy bắc ngang sông
  const bz = -125, deck = 9;
  b.box(330, 1.1, 10, 0x9b968c, 5, -176, deck, bz);
  for (const dz of [-4.8, 4.8]) {
    b.box(330, 0.25, 0.25, 0xd8d4c8, 5, -176, deck + 1.6, bz + dz);
    for (let x = -12; x > -340; x -= 4) b.box(0.18, 1.1, 0.18, 0xd8d4c8, 5, x, deck + 1.1, bz + dz);
    for (let x = -40; x > -330; x -= 30) { // giàn thép
      b.beam(V(x, deck, bz + dz), V(x - 15, deck + 6, bz + dz), 0.45, 0x6c7f86, 9);
      b.beam(V(x - 15, deck + 6, bz + dz), V(x - 30, deck, bz + dz), 0.45, 0x6c7f86, 9);
      if (x > -300) b.beam(V(x - 15, deck + 6, bz + dz), V(x - 45, deck + 6, bz + dz), 0.45, 0x6c7f86, 9);
    }
  }
  for (let x = -40; x > -340; x -= 30) b.box(2.4, 11, 7, 0x8d877d, 5, x, 3, bz);
  b.sign(9, 1.3, R.benthuy, -24, deck + 0.05, bz + 5.06, 0);
}

export const SCENES = [
  { name: 'Thành phố Vinh', build: sceneVinh, wet: 0, planeY: 0, backdrop: 'city' },
  { name: 'Bãi biển Cửa Lò sau mưa', build: sceneCuaLo, wet: 1, planeY: 0, backdrop: 'sea' },
  { name: 'Đại lộ ven biển Cửa Lò', build: sceneAvenue, wet: 0, planeY: 0, backdrop: 'sea' },
  { name: 'Sông Lam – cầu Bến Thủy', build: sceneRiver, wet: 0, planeY: -1.5, backdrop: 'river' },
];

export function buildScene(i) {
  const b = new Builder(), r = rng(1000 + i * 77), leaves = { needle: [], broad: [] };
  SCENES[i].build(b, r, leaves);
  return { geometries: b.buildBuckets(40), leaves };
}

// Phông xa đi theo xe: núi, toà nhà cao tầng, đảo.
export function buildBackdrop(kind) {
  const b = new Builder(), r = rng(5);
  const hill = (x, z, rx, h, col) => {
    const g = new THREE.ConeGeometry(rx, h, 28, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < h / 2 - 0.1) { const k = 1 + 0.22 * Math.sin(p.getX(i) * 0.07) * Math.cos(p.getZ(i) * 0.09 + p.getY(i) * 0.11); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    g.computeVertexNormals();
    b.add(g, col, 16, x, h / 2 - 4, z);
  };
  if (kind === 'river') {
    for (let i = 0; i < 9; i++) hill(-620 - r.range(0, 120), 320 - i * 105, r.range(110, 180), r.range(60, 125), 0x2f4a38); // núi Hồng
    hill(240, -420, 130, 55, 0x3c5a34); // núi Chung
    for (let i = 0; i < 16; i++) { // cao ốc thành phố Vinh
      const x = -r.range(350, 440), z = -r.range(-80, 560), h = r.range(30, 90), w = r.range(14, 24), c = r.pick([0xd9d4c8, 0xaec2cc, 0xe2c9a8]);
      b.box(w, h, w, c, 1, x, h / 2, z);
      for (let y = 4; y < h - 3; y += 4) b.box(w + 0.3, 1.8, w - 2, 0x3a5566, 8, x, y, z);
    }
  } else if (kind === 'sea') {
    hill(-520, -520, 90, 38, 0x39533a); // đảo Lan Châu / đảo Ngư
    hill(-430, -640, 60, 24, 0x39533a);
    for (let i = 0; i < 7; i++) hill(330 + r.range(0, 80), 200 - i * 130, r.range(90, 160), r.range(40, 80), 0x3a5340);
    for (let i = 0; i < 6; i++) { const x = -r.range(90, 260), z = -r.range(20, 500); b.ball(1, 0x2d5f8a, 0, x, 0.4, z, 1.6, 0.9, 5, 9); b.cyl(0.07, 0.07, 4, 0x333333, 0, x, 2.6, z, 5); b.box(0.05, 0.8, 1.2, 0xc8161d, 0, x, 4.2, z + 0.6); }
  } else {
    for (let i = 0; i < 26; i++) { const s = r() < 0.5 ? -1 : 1, x = s * r.range(70, 190), z = -r.range(-60, 600), h = r.range(14, 48); b.box(14, h, 14, r.pick(HOUSE), 1, x, h / 2, z); for (let y = 3; y < h - 2; y += 3.3) b.box(14.3, 1.3, 11, 0x33505f, 8, x, y, z); }
    for (let i = 0; i < 5; i++) hill(-380 + i * 190, -780, 150, r.range(45, 80), 0x3a5340);
  }
  return b.build();
}
