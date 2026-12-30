// Mọi âm thanh sinh bằng Web Audio. Chỉ khởi tạo sau cú bấm đầu tiên.
export function makeSound() {
  let ctx, master, noise, motor, motor2, motorG, tyre, water, wind, waves, laos, bikeG, bikeO, enabled = true, nextPass = 0;
  const gain = (v, to = master) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(); return o; };
  const hiss = (type, f, q) => {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
    const g = gain(0); s.connect(flt); flt.connect(g); s.start();
    return { g: g.gain, f: flt.frequency };
  };
  function init() {
    if (ctx) return ctx.resume();
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = enabled ? 0.6 : 0; master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = last * 1.8; }
    motorG = gain(0);
    motor = osc('sine', 120, motorG); motor2 = osc('triangle', 362, gain(0.25, motorG));
    tyre = hiss('bandpass', 700, 0.6); water = hiss('highpass', 2400, 0.4); wind = hiss('lowpass', 500, 0.3);
    waves = hiss('lowpass', 650, 0.5); laos = hiss('bandpass', 320, 3);
    bikeG = gain(0); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 800; f.connect(bikeG);
    bikeO = osc('sawtooth', 90, f);
  }
  const set = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.12);
  return {
    init,
    toggle() { enabled = !enabled; if (ctx) set(master.gain, enabled ? 0.6 : 0); return enabled; },
    horn() {
      init();
      const g = gain(0); g.gain.setTargetAtTime(0.18, ctx.currentTime, 0.01); g.gain.setTargetAtTime(0, ctx.currentTime + 0.35, 0.03);
      for (const f of [415, 523]) osc('square', f, g).stop(ctx.currentTime + 0.6);
    },
    update(t, sim, scene) {
      if (!ctx) return;
      const v = sim.p.v, k = Math.min(v / 30, 1), coast = scene === 1 || scene === 2;
      set(motor.frequency, 90 + v * 22); set(motor2.frequency, 272 + v * 66); set(motorG.gain, 0.015 + k * 0.07);
      set(tyre.g, k * 0.16); set(tyre.f, 500 + v * 30);
      set(water.g, scene === 1 ? k * 0.22 : 0);
      set(wind.g, 0.03 + k * k * 0.25);
      set(waves.g, coast ? 0.05 + 0.17 * Math.pow(0.5 + 0.5 * Math.sin(t * 0.75), 3) : 0);
      set(laos.g, 0.02 + 0.05 * Math.max(0, Math.sin(t * 0.31) * Math.sin(t * 0.83))); set(laos.f, 300 + 140 * Math.sin(t * 0.47));
      // tiếng xe máy chạy ngang: theo chiếc gần nhất
      let near = 99, o = null;
      for (const q of sim.list) if (!q.car) { const d = Math.hypot(q.x - sim.p.x, q.z - sim.p.z); if (d < near) { near = d; o = q; } }
      if (o) { set(bikeG.gain, Math.max(0, 1 - near / 14) * 0.07); set(bikeO.frequency, (70 + o.v * 7) * (o.z < sim.p.z ? 1.06 : 0.94)); }
      if (t > nextPass) { nextPass = t + 9 + Math.random() * 14; const g = gain(0); g.gain.setTargetAtTime(0.025, ctx.currentTime, 0.01); g.gain.setTargetAtTime(0, ctx.currentTime + 0.18, 0.02); osc('square', 640, g).stop(ctx.currentTime + 0.3); }
    },
  };
}
