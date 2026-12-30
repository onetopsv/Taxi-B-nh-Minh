// Ô tô: thân liền khối dựng bằng cách nối các mặt cắt (loft).
import * as THREE from 'three';
import { Builder } from './track.js';
import { uberMaterial } from './gpu.js';
import { R } from './atlas.js';

// z âm là đầu xe. [z, y đáy, y vai (mép kính), y nóc, nửa rộng]
const PROFILE = [
  [-2.0, 0.42, 0.56, 0.58, 0.50], [-1.93, 0.30, 0.68, 0.70, 0.74], [-1.7, 0.26, 0.77, 0.80, 0.84],
  [-1.25, 0.26, 0.86, 0.89, 0.89], [-0.85, 0.26, 0.93, 0.98, 0.90], [-0.45, 0.26, 0.96, 1.30, 0.90],
  [0.0, 0.26, 0.97, 1.55, 0.90], [0.55, 0.26, 0.98, 1.62, 0.90], [1.15, 0.26, 1.0, 1.58, 0.89],
  [1.6, 0.28, 1.02, 1.42, 0.87], [1.88, 0.34, 1.0, 1.10, 0.82], [2.0, 0.46, 0.84, 0.90, 0.68],
];
const WHEEL_Z = [-1.28, 1.3], WHEEL_R = 0.34;

function at(z) {
  let i = 0; while (i < PROFILE.length - 2 && z > PROFILE[i + 1][0]) i++;
  const p0 = PROFILE[Math.max(i - 1, 0)], p1 = PROFILE[i], p2 = PROFILE[i + 1], p3 = PROFILE[Math.min(i + 2, PROFILE.length - 1)];
  const t = (z - p1[0]) / (p2[0] - p1[0]);
  return [1, 2, 3, 4].map((k) => { // nội suy mượt
    const m1 = ((p2[k] - p0[k]) / (p2[0] - p0[0])) * (p2[0] - p1[0]), m2 = ((p3[k] - p1[k]) / (p3[0] - p1[0])) * (p2[0] - p1[0]);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[k] + (t3 - t2) * m2;
  });
}

export function loftBody(paint, nz = 96, nr = 40) {
  const pos = [], col = [], surf = [], idx = [];
  const cP = new THREE.Color(paint), cG = new THREE.Color(0x0d1418), cD = new THREE.Color(0x111214);
  const half = nr / 2;
  for (let i = 0; i <= nz; i++) {
    const z = -2 + (4 * i) / nz;
    let [yb, ys, yt, w] = at(z);
    for (const wz of WHEEL_Z) { const d = Math.abs(z - wz); if (d < 0.43) yb = Math.max(yb, 0.34 + Math.sqrt(0.43 * 0.43 - d * d)); } // hốc bánh
    ys = Math.max(ys, yb + 0.05);
    const glassy = yt - ys > 0.12;
    for (let j = 0; j <= nr; j++) {
      // nửa vòng: đáy giữa -> hông -> vai -> nóc giữa, rồi đối xứng
      const side = j <= half ? 1 : -1, t = (j <= half ? j : nr - j) / half;
      let x, y, c = cP, s = 17;
      if (t < 0.14) { x = (t / 0.14) * w * 0.86; y = yb; c = cD; s = 0; }
      else if (t < 0.56) {
        const u = (t - 0.14) / 0.42; y = yb + (ys - yb) * u;
        x = w * (0.86 + 0.14 * Math.sin(Math.min(1, u * 1.7) * Math.PI / 2)) - w * 0.07 * Math.max(0, u - 0.72) / 0.28;
        if (u < 0.13) { c = cD; s = 0; }
      } else {
        const u = (t - 0.56) / 0.44, a = u * Math.PI / 2;
        x = w * 0.93 * Math.pow(Math.max(0, Math.cos(a)), glassy ? 0.55 : 0.8);
        y = ys + (yt - ys) * Math.pow(Math.sin(a), glassy ? 0.75 : 1);
        const pillar = Math.abs(z - 0.2) < 0.06 || Math.abs(z - 1.22) < 0.09;
        const screen = z < -0.04 || z > 1.42;
        if (glassy && u < 0.62 && !pillar) { c = cG; s = 8; }
        else if (glassy && screen) { c = cG; s = 8; }
      }
      pos.push(x * side, y, z); col.push(c.r, c.g, c.b); surf.push(s);
    }
  }
  const row = nr + 1;
  for (let i = 0; i < nz; i++) for (let j = 0; j < nr; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  // bịt đầu và đuôi
  for (const [i, flip] of [[0, false], [nz, true]]) {
    const c = pos.length / 3; let cy = 0;
    for (let j = 0; j < nr; j++) cy += pos[(i * row + j) * 3 + 1] / nr;
    pos.push(0, cy, -2 + (4 * i) / nz + (flip ? 0.02 : -0.02)); col.push(cP.r, cP.g, cP.b); surf.push(17);
    for (let j = 0; j < nr; j++) { const a = i * row + j; flip ? idx.push(c, a, a + 1) : idx.push(c, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function trim(b, taxi, plateRect) {
  for (const s of [-1, 1]) {
    b.box(0.34, 0.055, 0.28, 0x202a2c, 9, s * 0.52, 0.66, -1.91)
      .box(0.27, 0.035, 0.22, 0xfff6dc, 13, s * 0.52, 0.69, -1.93); // viền + mặt đèn pha
    b.box(0.13, 0.3, 0.1, 0xd1140c, 13, s * 0.66, 0.94, 1.93);                    // đèn hậu
    b.box(0.2, 0.05, 0.08, 0x151515, 9, s * 0.96, 0.99, -0.55)
      .beam(new THREE.Vector3(s * 0.9, 1.0, -0.55), new THREE.Vector3(s * 1.16, 1.12, -0.55), 0.055, 0x25282b, 9)
      .box(0.23, 0.09, 0.13, taxi ? 0x17b3a3 : 0xdddddd, 17, s * 1.23, 1.14, -0.55); // gương cánh
    b.box(0.045, 0.055, 0.22, 0xc9ced2, 9, s * 0.91, 0.88, -0.05)
      .box(0.045, 0.055, 0.22, 0xc9ced2, 9, s * 0.91, 0.88, 0.9); // tay nắm lồi
    for (const z of [-0.5, 0.33, 1.2]) b.box(0.006, 0.52, 0.012, 0x0c3f3b, 0, s * 0.897, 0.68, z); // khe cửa
  }
  b.box(1.15, 0.045, 0.04, 0xa80f0a, 13, 0, 1.02, 1.955).box(1.1, 0.04, 0.22, 0x0b0c0e, 9, 0, 1.55, 1.36, 0.35); // dải đèn, cánh gió
  b.box(0.8, 0.09, 0.05, 0x0b0c0e, 9, 0, 0.47, -1.99).box(1.2, 0.14, 0.1, 0x111214, 0, 0, 0.42, 1.97);
  // Gân dập thân xe: đường character line chạy dọc hai hông.
  for (const s of [-1, 1]) {
    b.box(0.018, 0.035, 2.75, 0x087e75, 0, s * 0.902, 0.78, 0.02);
    b.box(0.012, 0.018, 0.78, 0x087e75, 0, s * 0.895, 0.94, -1.52);
    b.box(0.012, 0.018, 0.62, 0x087e75, 0, s * 0.89, 0.96, 1.58);
  }
  // Panel capo/cốp phẳng, mép gấp sắc.
  b.box(1.28, 0.018, 0.68, 0x07988e, 0, 0, 0.765, -1.48);
  b.box(1.24, 0.018, 0.42, 0x07988e, 0, 0, 0.805, 1.58);
  if (plateRect) {
    b.sign(0.5, 0.147, plateRect, 0, 0.66, 2.035, 0);
    b.sign(0.46, 0.135, plateRect, 0, 0.52, -2.03, Math.PI);
  }
}

function wheelGeometry() {
  const b = new Builder();
  const tyre = new THREE.TorusGeometry(WHEEL_R - 0.09, 0.09, 10, 28); tyre.scale(1, 1, 1.25);
  b.add(tyre, 0x0e0e0f, 0, 0, 0, 0, 0, Math.PI / 2);
  b.cyl(0.23, 0.23, 0.15, 0x22252a, 9, 0, 0, 0, 24, 0, 0, Math.PI / 2);
  for (const s of [-0.085, 0.085]) {
    b.add(new THREE.TorusGeometry(0.215, 0.022, 6, 28), 0xc8ced3, 9, s, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.box(0.028, 0.205, 0.052, 0xc8ced3, 9, s, Math.cos(a) * 0.11, Math.sin(a) * 0.11, a);
      b.box(0.032, 0.075, 0.018, 0x101214, 0, s * 1.01, Math.cos(a) * 0.155, Math.sin(a) * 0.155, a);
    }
    b.cyl(0.05, 0.05, 0.03, 0xdfe3e6, 9, s, 0, 0, 10, 0, 0, Math.PI / 2);
  }
  return b.build();
}

// Xe của người chơi: thân, 4 bánh quay, bánh trước bẻ lái.
export function makePlayerCar() {
  const root = new THREE.Group(), body = new THREE.Group();
  const mat = uberMaterial({ car: true, mask: 1 });
  const b = new Builder();
  b.parts.push(loftBody(0x0fb5a4));
  trim(b, true, R.taxiplate);
  b.box(0.7, 0.19, 0.26, 0xf4f6f4, 13, 0, 1.73, 0.45).sign(0.66, 0.16, R.taxi, 0, 1.73, 0.585, 0).sign(0.66, 0.16, R.taxi, 0, 1.73, 0.315, Math.PI);
  for (const s of [-1, 1]) b.sign(1.15, 0.19, R.taxi, s * 0.912, 0.6, 0.35, s * Math.PI / 2);
  body.add(new THREE.Mesh(b.build(), mat));
  root.add(body);
  const wg = wheelGeometry(), wheels = [];
  for (const [i, z] of WHEEL_Z.entries()) for (const s of [-1, 1]) {
    const pivot = new THREE.Group(), w = new THREE.Mesh(wg, mat);
    pivot.position.set(s * 0.8, WHEEL_R, z); pivot.add(w); root.add(pivot);
    wheels.push({ pivot, mesh: w, front: i === 0 });
  }
  return { root, body, wheels, mat };
}

// Hình ô tô rút gọn cho giao thông (instanced).
export function trafficCarGeometry() {
  const b = new Builder();
  b.parts.push(loftBody(0xffffff, 36, 20));
  trim(b, false, null);
  for (const z of WHEEL_Z) for (const s of [-1, 1]) { b.cyl(WHEEL_R, WHEEL_R, 0.2, 0x101011, 0, s * 0.8, WHEEL_R, z, 14, 0, 0, Math.PI / 2); b.cyl(0.2, 0.2, 0.22, 0xbfc5ca, 9, s * 0.8, WHEEL_R, z, 10, 0, 0, Math.PI / 2); }
  b.sign(0.5, 0.11, R.cp0, 0, 0.66, 2.035, 0).sign(0.46, 0.1, R.cp0, 0, 0.52, -2.03, Math.PI);
  const g = b.build();
  // chỉ phần sơn đổi màu theo từng xe
  const col = g.attributes.color, s = g.attributes.aSurf;
  for (let i = 0; i < s.count; i++) if (s.getX(i) === 17 && col.getX(i) > 0.9) s.setX(i, 117);
  return g;
}
