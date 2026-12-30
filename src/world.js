// Cảnh, camera, bóng nắng, phản chiếu phẳng, phản chiếu trên thân xe.
import * as THREE from 'three';
import { U, T, uberMaterial } from './gpu.js';
import { L, rng, makeLayers, loadRealLayers } from './track.js';
import { SCENES, buildScene, buildBackdrop } from './city.js';
import { makeAtlas } from './atlas.js';
import { makePlayerCar } from './car.js';
import { makeTraffic } from './traffic.js';
import { makeSignals } from './signals.js';
import { makeSky, SUN_EVENING, SUN_NOON } from './sky.js';

const COPIES = [1, 0, -1, -2];

function leafTexture(kind) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d'), r = rng(kind === 'needle' ? 3 : 4);
  if (kind === 'needle') {
    for (let i = 0; i < 620; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 96, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d * 0.8;
      g.strokeStyle = `hsl(${r.range(70, 100)},${r.range(30, 48)}%,${r.range(20, 38)}%)`; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r.range(-8, 8), y + 14, x + r.range(-18, 18), y + r.range(16, 38)); g.stroke();
    }
  } else {
    for (let i = 0; i < 230; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * 108;
      g.fillStyle = `hsl(${r.range(75, 110)},${r.range(35, 55)}%,${r.range(20, 40)}%)`;
      g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 17, 8, r() * 3.14, 0, 7); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// một cụm lá: nhiều thẻ xoay ngẫu nhiên, pháp tuyến hướng ra ngoài
function clumpGeometry(cards) {
  const r = rng(9), pos = [], nor = [], uv = [], surf = [], col = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    e.set(r.range(-0.7, 0.7), r() * 6.283, r.range(-0.7, 0.7)); q.setFromEuler(e);
    c.set(r.range(-0.6, 0.6), r.range(-0.4, 0.4), r.range(-0.6, 0.6));
    const n = c.clone().add(new THREE.Vector3(0, 0.45, 0)).normalize(), shade = 0.75 + 0.35 * (c.y + 0.4);
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((x - 0.5) * 1.15, (y - 0.5) * 1.15, 0).applyQuaternion(q).add(c);
      pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(x, y); surf.push(10); col.push(shade, shade, shade);
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, arr, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aSurf', surf, 1], ['color', col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(arr, n));
  return g;
}

export async function makeWorld(renderer, sim, { mobile }) {
  U.uLayers.value = makeLayers(mobile ? 128 : 256);
  U.uAtlas.value = makeAtlas();
  const manifest = location.protocol === 'file:' ? { tex: [] } : await fetch('./tex/manifest.json').then((r) => r.json()).catch(() => ({ tex: [] }));
  await loadRealLayers(U.uLayers.value, manifest.tex || []);

  const scene = new THREE.Scene();
  const sky = makeSky(renderer);
  if (manifest.hdr) {
    const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js');
    sky.useHdr(await new HDRLoader().loadAsync('./tex/' + manifest.hdr));
  }
  scene.add(sky.dome);
  scene.environment = sky.bake();

  const camera = new THREE.PerspectiveCamera(57, 1, 0.3, 1500);
  const staticMat = uberMaterial({ params: { side: THREE.DoubleSide } });
  const leafMats = {}, clumps = { needle: clumpGeometry(mobile ? 14 : 20), broad: clumpGeometry(mobile ? 12 : 18) };
  for (const k of ['needle', 'broad']) {
    const m = uberMaterial({ leaf: true, inst: false, params: { map: leafTexture(k), alphaTest: 0.45, side: THREE.DoubleSide } });
    m.userData.depth = new THREE.MeshBasicMaterial({ map: m.map, alphaTest: 0.45, side: THREE.DoubleSide });
    leafMats[k] = m;
  }

  const car = makePlayerCar();
  const traffic = makeTraffic(sim);
  const signals = makeSignals();
  scene.add(car.root, traffic.group, signals.group);

  const cache = [];
  let current = null, index = 0;
  function getScene(i) {
    if (cache[i]) return cache[i];
    const { geometries, leaves } = buildScene(i);
    const root = new THREE.Group(), chunks = new THREE.Group(), leafGroup = new THREE.Group();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), rr = rng(21);
    for (const k of COPIES) for (const geometry of geometries) {
      const mesh = new THREE.Mesh(geometry, staticMat);
      mesh.position.z = k * L; chunks.add(mesh);
    }
    for (const kind of ['needle', 'broad']) {
      const buckets = new Map();
      for (const l of leaves[kind]) { const key = Math.floor(l[2] / 60); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(l); }
      for (const list of buckets.values()) for (const k of COPIES) {
        const inst = new THREE.InstancedMesh(clumps[kind], leafMats[kind], list.length);
        list.forEach(([x, y, z, sc], j) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rr() * 6.283);
          inst.setMatrixAt(j, m.compose(p.set(x, y, z), q, s.setScalar(sc)));
          inst.setColorAt(j, new THREE.Color(kind === 'needle' ? 0xc4d29a : 0xd6e2b0));
        });
        inst.position.z = k * L; inst.computeBoundingSphere(); leafGroup.add(inst);
      }
    }
    const backdrop = new THREE.Mesh(buildBackdrop(SCENES[i].backdrop), staticMat);
    backdrop.frustumCulled = false;
    root.add(chunks, leafGroup, backdrop);
    return (cache[i] = { root, chunks, leafGroup, backdrop });
  }
  function setScene(i) {
    index = i;
    if (current) scene.remove(current.root);
    current = getScene(i);
    scene.add(current.root);
    U.uWet.value = SCENES[i].wet;
    U.uPlaneY.value = SCENES[i].planeY;
  }

  // ---- bóng nắng ----
  const SM = mobile ? 2048 : 3072, EXT = 60;
  const shadowRT = new THREE.WebGLRenderTarget(SM, SM, { depthTexture: new THREE.DepthTexture(SM, SM, THREE.UnsignedIntType) });
  shadowRT.depthTexture.minFilter = shadowRT.depthTexture.magFilter = THREE.NearestFilter;
  const shadowCam = new THREE.OrthographicCamera(-EXT, EXT, EXT, -EXT, 1, 301);
  U.uShadowTexel.value = 1 / SM;
  const depthMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const rot = new THREE.Matrix4(), inv = new THREE.Matrix4(), c = new THREE.Vector3();

  function renderShadow() {
    const L_ = U.uSunDir.value;
    // làm tròn tâm theo texel trong không gian đèn
    rot.lookAt(L_, new THREE.Vector3(), camera.up); inv.copy(rot).invert();
    c.set(U.uCarPos.value.x, 0, U.uCarPos.value.z - 35).applyMatrix4(inv);
    const tx = (2 * EXT) / SM;
    c.x = Math.round(c.x / tx) * tx; c.y = Math.round(c.y / tx) * tx;
    c.applyMatrix4(rot);
    shadowCam.position.copy(c).addScaledVector(L_, 150);
    shadowCam.quaternion.setFromRotationMatrix(rot);
    shadowCam.updateMatrixWorld();
    const swapped = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o === sky.dome || o === current.backdrop) { swapped.push([o, null, o.visible]); o.visible = false; return; }
      swapped.push([o, o.material, o.visible]);
      o.material = o.material.userData.depth || depthMat;
    });
    U.uShadowMap.value = null;
    renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(scene, shadowCam);
    for (const [o, m, v] of swapped) { if (m) o.material = m; o.visible = v; }
    U.uShadowMap.value = shadowRT.depthTexture;
    U.uShadowMat.value.multiplyMatrices(bias, shadowCam.projectionMatrix).multiply(shadowCam.matrixWorldInverse);
  }

  // ---- phản chiếu phẳng ----
  const reflRT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  const reflCam = new THREE.PerspectiveCamera();
  const fwd = new THREE.Vector3();
  function renderReflection() {
    const y = U.uPlaneY.value;
    camera.getWorldDirection(fwd);
    reflCam.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z);
    reflCam.up.set(0, 1, 0);
    reflCam.lookAt(reflCam.position.x + fwd.x, reflCam.position.y - fwd.y, reflCam.position.z + fwd.z);
    reflCam.projectionMatrix.copy(camera.projectionMatrix);
    reflCam.updateMatrixWorld();
    U.uReflMat.value.multiplyMatrices(bias, reflCam.projectionMatrix).multiply(reflCam.matrixWorldInverse);
    U.uReflTex.value = null;
    U.uClipY.value = y + 0.19;
    renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, reflCam);
    U.uClipY.value = -1e4;
    U.uReflTex.value = reflRT.texture;
  }

  // ---- phản chiếu trên thân xe: mỗi khung một mặt khối ----
  const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  const cubeCam = new THREE.CubeCamera(0.5, 800, cubeRT);
  cubeCam.coordinateSystem = renderer.coordinateSystem;
  cubeCam.updateCoordinateSystem();
  let face = 0;
  function renderCube() {
    cubeCam.position.copy(car.root.position).y += 1.1;
    cubeCam.updateMatrixWorld(true);
    car.root.visible = false;
    U.uCube.value = null;
    renderer.setRenderTarget(cubeRT, face);
    renderer.clear();
    renderer.render(scene, cubeCam.children[face]);
    car.root.visible = true;
    U.uCube.value = cubeRT.texture;
    face = (face + 1) % 6;
  }

  // ---- camera bám sau xe ----
  const camPos = new THREE.Vector3(), look = new THREE.Vector3();
  let first = true;
  function follow(dt, time) {
    const p = sim.p;
    const k = first ? 1 : 1 - Math.exp(-7 * dt), kx = first ? 1 : 1 - Math.exp(-4.5 * dt);
    first = false;
    camPos.x += (p.x - camPos.x) * kx;
    camPos.y += (2.4 - camPos.y) * k;
    camPos.z = p.z + 7.1 + (camPos.z - p.z - 7.1) * (1 - k);
    const speed = p.v / 30, shake = 0.006 + speed * 0.012;
    camera.position.set(camPos.x + Math.sin(time * 23) * shake * 0.5, camPos.y + Math.sin(time * 31) * shake, camPos.z);
    look.set(camPos.x + (p.x - camPos.x) * 0.6, 0.9, p.z - 11);
    camera.lookAt(look);
    const fov = 57 + Math.max(0, p.v - 14) * 0.75;
    const vfov = camera.aspect < 1 ? fov + 12 : fov * 0.82; // 57° theo chiều ngang rộng
    if (Math.abs(camera.fov - vfov) > 0.01) { camera.fov += (vfov - camera.fov) * Math.min(1, dt * 4 || 1); camera.updateProjectionMatrix(); }
  }
  const wrap = () => {
    if (sim.p.z < -L / 2) { sim.shift(L); camPos.z += L; return L; }
    if (sim.p.z > L / 2) { sim.shift(-L); camPos.z -= L; return -L; }
    return 0;
  };

  return {
    scene, camera, car, traffic, signals, sky, setScene, renderShadow, renderReflection, renderCube, follow, wrap, reflRT, leafMats,
    get index() { return index; },
    get current() { return current; },
    resize(w, h) { reflRT.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); },
    updateSun(kSky, hour = 17) {
      const a = (hour - 6) / 12 * Math.PI;
      U.uSunDir.value.set(-Math.cos(a), Math.max(0.31, Math.sin(a)), -0.22).normalize();
      sky.setHour(hour);
    },
    snapCamera() { first = true; },
    techValue: (i) => U.uTo.value[T[i] ?? i],
  };
}
