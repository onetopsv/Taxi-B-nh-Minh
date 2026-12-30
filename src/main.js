// Vòng lặp, nút bấm, phím.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/800.css';
import '@fontsource/be-vietnam-pro/900.css';
import * as THREE from 'three';
import { U, TECH, T } from './gpu.js';
import { Sim } from './sim.js';
import { SCENES } from './city.js';
import { makeWorld } from './world.js';
import { makeParticles } from './particles.js';
import { makePost } from './post.js';
import { makeSound } from './sound.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const mobile = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const shot = params.has('shot');
document.body.classList.toggle('touch', mobile);

const NAMES = ['Nhiễu', 'Pháp tuyến', 'Độ nhám', 'Che khuất', 'Trời HDR', 'Bóng mềm', 'Phản chiếu', 'Xuyên lá', 'Hạt', 'Tia nắng', 'Nhoè động', 'Chỉnh màu'];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

async function start() {
  await Promise.all(['400', '600', '800', '900'].map((w) => document.fonts.load(`${w} 40px "Be Vietnam Pro"`, 'CỬA LÒ ƯỚ')));
  const renderer = new THREE.WebGLRenderer({ canvas: $('#game'), antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio, mobile ? 1.5 : 1.25);
  renderer.setPixelRatio(dpr);
  renderer.info.autoReset = false;

  const sim = new Sim(7);
  const world = await makeWorld(renderer, sim, { mobile });
  const particles = makeParticles(mobile);
  world.scene.add(particles.mesh);
  const post = makePost(renderer, mobile);
  const sound = makeSound();

  let scale = mobile ? 0.6 : 0.67;
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    world.camera.aspect = innerWidth / innerHeight;
    world.camera.updateProjectionMatrix();
    post.resize(w, h, scale);
    world.resize(...post.size);
  }
  addEventListener('resize', resize);

  // ---- 12 kỹ thuật ----
  const tp = params.get('tech') || 'on';
  const on = TECH.map((_, i) => (tp.length === 12 ? Number(tp[i]) : tp === 'off' ? 0 : 1));
  let waveT = 9;
  const buttons = NAMES.map((n, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<kbd>${KEYS[i]}</kbd>${n}`;
    b.onclick = () => toggle(i);
    $('#tech').append(b);
    return b;
  });
  function apply(instant) {
    const k = instant ? 1 : Math.min(1, waveT);
    for (let i = 0; i < 12; i++) {
      U.uFrom.value[i] = instant ? on[i] : THREE.MathUtils.lerp(U.uFrom.value[i], U.uTo.value[i], k >= 1 ? 1 : U.uRadius.value > 40 ? 1 : 0);
      U.uTo.value[i] = on[i];
    }
    waveT = instant ? 9 : 0;
    U.uRadius.value = instant ? 1e4 : 0;
    buttons.forEach((b, i) => b.classList.toggle('on', !!on[i]));
  }
  const toggle = (i) => { on[i] = on[i] ? 0 : 1; apply(); };
  const beforeAfter = () => { on.fill(on.some((v) => v) ? 0 : 1); apply(); };
  apply(true);

  // ---- cảnh ----
  const setScene = (i) => {
    world.setScene(i);
    $('#scene').textContent = SCENES[i].name;
    sim.reset(); sim.want = 2.9; world.snapCamera(); post.reset();
  };

  // ---- điều khiển ----
  const held = new Set();
  const toggleAuto = () => { sim.p.auto = !sim.p.auto; };
  const actions = {
    next: () => setScene((world.index + 1) % 4),
    ba: beforeAfter,
    auto: toggleAuto,
    sound: () => { sound.init(); $('[data-a=sound]').classList.toggle('on', sound.toggle()); },
    hide: () => document.body.classList.toggle('hidden'),
    panel: () => document.body.classList.toggle('panel'),
  };
  document.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { actions[b.dataset.a](); b.blur(); }));
  addEventListener('keydown', (e) => {
    sound.init();
    const k = e.key.toLowerCase();
    if (k.startsWith('arrow') || 'wasd'.includes(k)) { held.add(k); e.preventDefault(); return; }
    if (e.repeat) return;
    const t = KEYS.indexOf(k);
    if (t >= 0) toggle(t);
    else if (k === 'p') actions.next();
    else if (k === 't') beforeAfter();
    else if (k === 'f') toggleAuto();
    else if (k === 'g') { phaseIndex=(phaseIndex+1)%4; setClock(hourStops[phaseIndex]); }
    else if (k === 'm') actions.sound();
    else if (k === 'h') actions.hide();
    else if (k === ' ') { e.preventDefault(); sound.horn(); }
  });
  addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  addEventListener('blur', () => held.clear());
  addEventListener('pointerdown', () => sound.init());
  document.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k;
    b.onpointerdown = (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); k === ' ' ? sound.horn() : held.add(k); };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => held.delete(k);
    b.oncontextmenu = (e) => e.preventDefault();
  });
  const input = () => {
    const l = held.has('arrowleft') || held.has('a'), r = held.has('arrowright') || held.has('d');
    const u = held.has('arrowup') || held.has('w'), d = held.has('arrowdown') || held.has('s');
    return { steer: (r ? 1 : 0) - (l ? 1 : 0), throttle: (u ? 1 : 0) - (d ? 1 : 0), any: l || r || u || d };
  };

  // ---- một khung hình ----
  let time = 0, spin = 0, calls = 0;
  let gameHour = 17, fastClock = false, phaseIndex = 0;
  const hourBtn = $('#hour');
  hourBtn.onpointerdown = () => { fastClock = true; };
  hourBtn.onpointerup = hourBtn.onpointercancel = hourBtn.onpointerleave = () => { fastClock = false; };
  const hourStops = [6, 12, 17.5, 21];
  const fmtHour = (h) => `${String(Math.floor(h)%24).padStart(2,'0')}:${String(Math.floor((h%1)*60)).padStart(2,'0')}`;
  const setClock = (h) => { gameHour = (h+24)%24; $('#clock').firstChild.textContent = fmtHour(gameHour)+' · '; };
  const daylight = (h) => Math.max(0, Math.min(1, (Math.sin((h-6)/12*Math.PI)*1.35)));

  const lastCar = new THREE.Vector3();
  function frame(dt, draw = true) {
    time += dt;
    U.uTime.value = time;
    sim.step(dt, input());
    const dz = world.wrap();
    if (dz) { particles.shift(dz); lastCar.z += dz; U.uPrevVP.value.multiply(new THREE.Matrix4().makeTranslation(0, 0, -dz)); }
    const p = sim.p, car = world.car;
    car.root.position.set(p.x, 0, p.z);
    car.root.rotation.y = -Math.atan2(p.vx, Math.max(p.v, 6));
    car.body.rotation.z = THREE.MathUtils.clamp(p.vx * p.v * 0.0012, -0.05, 0.05);
    car.body.rotation.x = THREE.MathUtils.clamp(p.accel * 0.0045, -0.04, 0.025);
    car.body.position.y = (Math.sin(p.z * 1.7) * 0.006 + Math.sin(p.z * 0.53) * 0.008) * Math.min(1, p.v / 8);
    spin -= (p.v * dt) / 0.34;
    for (const w of car.wheels) { w.mesh.rotation.x = spin; if (w.front) w.pivot.rotation.y = -p.steer * 0.42; }
    car.mat.userData.u.uDelta.value.set(p.dx, 0, p.dz);
    lastCar.copy(car.root.position);
    U.uCarPos.value.copy(car.root.position);
    world.traffic.update();
    world.follow(dt, time);
    particles.update(dt, sim, world.index);
    world.current.backdrop.position.z = p.z;
    if (waveT < 1) { waveT += dt; U.uRadius.value = 4 + Math.pow(Math.min(waveT, 1), 2) * 320; if (waveT >= 1) U.uRadius.value = 1e4; }
    const kSky = THREE.MathUtils.lerp(U.uFrom.value[T.sky], U.uTo.value[T.sky], Math.min(1, waveT));
    world.updateSun(kSky, gameHour);
    const ph = world.signals.update(time, night);
    const sig = ph[0];
    $('#signal').innerHTML = `ĐÈN GIAO THÔNG · <b>${['ĐỎ','VÀNG','XANH'][sig.state]}</b> · ${sig.remain}s`;
    // Chặn xe tự lái trước nút giao; không can thiệp chế độ người chơi tự lái tay.
    const stopZ = -58 - (Math.floor(Math.abs(p.z)/100)%2)*100;
    const dist = Math.abs(p.z - stopZ);
    if (p.auto && sig.state !== 2 && dist < 15) p.v = Math.min(p.v, dist < 2 ? 0 : Math.max(0, dist*0.7));
    $('#violation').style.display = (!p.auto && sig.state !== 2 && dist < 3) ? 'block' : 'none';
    const s = TECH.length && world.current;
    if (!s || !draw) return;
    const active = (n) => U.uTo.value[T[n]] > 0 || (waveT < 1 && U.uFrom.value[T[n]] > 0);
    renderer.info.reset();
    if (active('shadow') || active('vol')) world.renderShadow();
    if (active('sky')) world.renderCube();
    if (active('refl') && (world.index === 1 || world.index === 3)) world.renderReflection();
    post.render(world.scene, world.camera, dt);
    calls = renderer.info.render.calls;
  }

  // vẽ thử mọi cảnh sau màn hình chờ
  resize();
  const first = Number(params.get('scene') || 0);
  if (!shot) for (let i = 0; i < 4; i++) { if (i === first) continue; setScene(i); frame(1 / 60); await new Promise((r) => setTimeout(r)); }
  setScene(first);
  for (let i = 0; i < 6; i++) frame(1 / 60);
  $('#loading').remove();

  window.__game = {
    sim, renderer,
    get calls() { return calls; },
    setScene,
    setTech(v) { on.splice(0, 12, ...v); apply(true); post.reset(); },
    step(n, dt = 1 / 30, drawLast = 6) { for (let i = 0; i < n; i++) frame(dt, i >= n - drawLast); const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); },
  };
  if (shot) return;

  let last = performance.now(), acc = 0, frames = 0, fps = 60;
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(raw, 1 / 20);
    frame(dt);
    sound.update(time, sim, world.index);
    acc += raw; frames++;
    if (acc > 0.5) {
      fps = frames / acc; acc = 0; frames = 0;
      $('#fps').textContent = `${fps.toFixed(0)} fps`;
      // tự giảm / tăng độ phân giải vẽ, giữ độ phân giải màn hình
      const target = mobile ? 30 : 60;
      const next = fps < target * 0.85 ? Math.max(0.45, scale - 0.05) : fps > target * 0.97 ? Math.min(mobile ? 0.65 : 0.7, scale + 0.02) : scale;
      if (Math.abs(next - scale) > 0.001 && !document.hidden) { scale = next; post.resize(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr), scale); world.resize(...post.size); }
    }
    $('#kmh').textContent = Math.round(sim.p.v * 3.6);
    $('[data-a=auto]').classList.toggle('on', sim.p.auto);
  });
}

start().catch((e) => { console.error(e); const l = $('#loading'); if (l) l.textContent = 'Không khởi động được game: ' + e.message; });
