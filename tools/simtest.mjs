// Chạy giao thông 10 phút (tự lái, rồi lái ẩu) và đếm số lần xe chồng lên nhau.
import { Sim } from '../src/sim.js';
for (const manual of [false, true]) {
  const s = new Sim(7); let bad = 0, worst = 0, sum = 0;
  for (let i = 0; i < 36000; i++) {
    const t = i / 60;
    s.step(1 / 60, manual ? { any: true, steer: Math.sin(t * 0.9), throttle: Math.sin(t * 0.13) > -0.6 ? 1 : -1 } : { any: false, steer: 0, throttle: 0 });
    const n = s.overlaps(); if (n) { bad++; worst = Math.max(worst, n); }
    sum += s.p.v * 3.6;
    if (s.p.z < -120) s.shift(240);
  }
  console.log(manual ? 'lái tay:' : 'tự lái:', `khung có chồng lấn ${bad}/36000, nhiều nhất ${worst}, tốc độ TB ${(sum / 36000).toFixed(1)} km/h`);
}
