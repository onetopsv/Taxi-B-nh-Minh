// Xe mình và giao thông. Không phụ thuộc three.js để kiểm thử được bằng node.
import { rng } from './track.js';

export const HALF_CAR = { w: 0.92, l: 2.02 }, HALF_BIKE = { w: 0.36, l: 0.95 };
const BIKE_LANES = [1.15, 4.7, 6.1], CAR_LANE = 2.9, AHEAD = 420, BEHIND = 60;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class Sim {
  constructor(seed = 7, bikes = 90, cars = 8) {
    this.r = rng(seed);
    this.p = { x: 2.9, z: 0, v: 50 / 3.6, vx: 0, steer: 0, accel: 0, auto: true, ...HALF_CAR };
    this.list = [];
    for (let i = 0; i < bikes + cars; i++) {
      const car = i >= bikes, dir = i % 2 ? 1 : -1; // dir -1: cùng chiều (đi về -z)
      const lane = car ? CAR_LANE : BIKE_LANES[(i >> 1) % 3];
      const o = { car, dir, lane, x: 0, z: 0, v: 0, yaw: 0, dx: 0, dz: 0, ...(car ? HALF_CAR : HALF_BIKE) };
      o.x = -dir * lane;
      o.base = car ? this.r.range(8.5, 12) : this.r.range(6, 10.5);
      o.v = o.base;
      this.list.push(o);
    }
    this.reset();
  }

  reset() {
    this.p.x = 2.9; this.p.z = 0;
    const placed = [this.p];
    for (const o of this.list) {
      o.x = -o.dir * o.lane;
      for (let k = 0; k < 200; k++) {
        o.z = this.r.range(-AHEAD + 5, BEHIND - 5);
        if (!placed.some((q) => Math.abs(q.x - o.x) < q.w + o.w + 0.1 && Math.abs(q.z - o.z) < q.l + o.l + 3)) break;
      }
      placed.push(o);
    }
  }

  // Khoảng trống phía trước theo hướng dir trong dải ngang quanh x.
  gap(self, x, dir, extra = 0.15) {
    let best = 1e3, lead = null;
    const look = (q) => {
      if (q === self || Math.abs(q.x - x) > q.w + self.w + extra) return;
      const d = (q.z - self.z) * dir - q.l - self.l;
      if (d > -1.5 && d < best) { best = d; lead = q; }
    };
    for (const q of this.list) look(q);
    if (self !== this.p) look(this.p);
    return [best, lead];
  }

  step(dt, input) {
    const p = this.p, pz = p.z, px = p.x;
    if (input.any) p.auto = false;
    let target = p.x, acc = 0;
    if (p.auto) {
      // chọn làn thông thoáng nhất bên phải đường
      const score = (x) => Math.min(this.gap(p, x, -1, 0.3)[0], 60) - Math.abs(x - p.x) * 2.2 - Math.abs(x - 2.9) * 0.8;
      if (this.want === undefined) this.want = 2.9;
      let best = this.want, bs = score(best) + 4;
      for (const x of [1.6, 2.9, 4.6, 6.0]) { const s = score(x); if (s > bs) { bs = s; best = x; } }
      this.want = best; target = best;
      const [d, lead] = this.gap(p, p.x, -1, 0.2);
      let vt = 50 / 3.6;
      if (lead && d < 4 + p.v * 1.2) vt = Math.min(vt, Math.max(0, (lead.dir < 0 ? lead.v : 0) + (d - 5) * 0.5));
      acc = clamp((vt - p.v) * 1.6, -9, 3.5);
      p.steer = damp(p.steer, clamp((target - p.x) * 0.35, -0.6, 0.6), 5, dt);
    } else {
      p.steer = damp(p.steer, input.steer, 7, dt);
      acc = input.throttle > 0 ? 6 * (1 - p.v / 34) : input.throttle < 0 ? -11 : -0.7;
    }
    const v0 = p.v;
    p.v = clamp(p.v + acc * dt, 0, 110 / 3.6);
    p.accel = damp(p.accel, (p.v - v0) / Math.max(dt, 1e-4), 8, dt);
    p.vx = p.steer * Math.min(p.v * 0.45, 6.5);
    p.x = clamp(p.x + p.vx * dt, -8.8, 8.8);
    p.z -= p.v * dt;

    for (const o of this.list) {
      const ox = o.x, oz = o.z;
      let want = -o.dir * o.lane, vt = o.base;
      // né xe mình: xe máy tách sang hai bên
      const rel = o.z - p.z;
      if (!o.car && rel < 6 && rel > -22 && Math.abs(o.x - p.x) < 2.7) {
        const s = o.x >= p.x ? 1 : -1;
        want = clamp(p.x + s * 2.5, -6.7, 6.7);
        if (Math.abs(want - p.x) < 1.6) want = p.x - s * 2.5;
      }
      const nx = damp(o.x, want, o.car ? 1 : 2.2, dt);
      // chỉ lạng sang khi bên đó trống
      const blocked = this.list.some((q) => q !== o && Math.abs(q.z - o.z) < q.l + o.l + 0.3 && Math.abs(q.x - nx) < q.w + o.w + 0.05 && Math.abs(q.x - nx) < Math.abs(q.x - o.x));
      if (!blocked) o.x = nx;
      const [d, lead] = this.gap(o, o.x, o.dir);
      if (lead && d < 2 + o.v * 0.9) vt = Math.min(vt, Math.max(0, (lead === p ? (o.dir < 0 ? p.v : 0) : lead.dir === o.dir ? lead.v : 0) + (d - 2) * 0.7));
      o.v = damp(o.v, vt, vt < o.v ? 6 : 1.2, dt);
      o.z += o.dir * o.v * dt;
      o.yaw = damp(o.yaw, Math.atan2(-(o.x - ox), -o.dir * Math.max(o.v * dt, 0.02)) * -o.dir * -1, 6, dt);
      o.dx = o.x - ox; o.dz = o.z - oz;

      // ra khỏi tầm nhìn thì dùng lại ở phía trước (hoặc phía sau lưng camera)
      const rz = o.z - p.z;
      if (rz > BEHIND) this.respawn(o, p.z - AHEAD + this.r.range(0, 40));
      else if (rz < -AHEAD - 5) this.respawn(o, p.z + BEHIND - this.r.range(8, 30));
    }
    this.separate();
    p.dx = p.x - px; p.dz = p.z - pz;
  }

  respawn(o, z) {
    for (let k = 0; k < 40; k++) {
      if (!this.list.some((q) => q !== o && Math.abs(q.x + o.dir * o.lane) < q.w + o.w + 0.1 && Math.abs(q.z - z) < q.l + o.l + 3)) break;
      z += this.r.range(-9, 9);
    }
    o.x = -o.dir * o.lane; o.z = z; o.v = o.base; o.dx = o.dz = 0;
  }

  // Tách cứng mọi cặp chồng nhau. Xe mình không bị đẩy.
  separate() {
    const all = [this.p, ...this.list];
    for (let it = 0; it < 30; it++) {
      all.sort((a, b) => a.z - b.z);
      let hit = false;
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        if (b.z - a.z > 4.2) break;
        const ox = a.w + b.w - Math.abs(a.x - b.x), oz = a.l + b.l - Math.abs(a.z - b.z);
        if (ox <= 0 || oz <= 0) continue;
        hit = true;
        const wa = a === this.p ? 0 : b === this.p ? 1 : 0.5, wb = 1 - wa;
        if (ox < oz && it < 12) { const s = a.x <= b.x ? 1 : -1; a.x -= s * (ox + 0.01) * wa; b.x += s * (ox + 0.01) * wb; }
        else { a.z -= (oz + 0.01) * wa; b.z += (oz + 0.01) * wb; }
      }
      if (!hit) break;
    }
  }

  shift(dz) { this.p.z += dz; for (const o of this.list) o.z += dz; }

  overlaps() {
    const all = [this.p, ...this.list]; let n = 0;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (a.w + b.w - Math.abs(a.x - b.x) > 0.08 && a.l + b.l - Math.abs(a.z - b.z) > 0.08) n++;
    }
    return n;
  }
}
