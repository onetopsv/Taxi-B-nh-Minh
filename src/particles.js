// Nước văng theo bánh, bụi trong nắng, lá phi lao rơi, cát bay. Vệt kéo dài theo hướng bay.
import * as THREE from 'three';
import { U, WAVE } from './gpu.js';
import { rng } from './track.js';

export function makeParticles(mobile) {
  const N = mobile ? 900 : 2200, SPRAY = Math.floor(N * 0.6);
  const r = rng(99);
  const P = Array.from({ length: N }, () => ({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, type: 0 }));
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage); // đuôi xyz, loại
  geo.setAttribute('aHead', a); geo.setAttribute('aTail', b);
  geo.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: { ...U },
    vertexShader: /* glsl */`
      in vec3 aHead; in vec4 aTail; out float vType; out vec2 vQ; out vec3 vW;
      void main(){
        vec3 axis = aHead - aTail.xyz; vec3 mid = mix(aTail.xyz, aHead, position.y);
        vec3 side = normalize(cross(axis, cameraPosition - mid) + 1e-5);
        float w = aTail.w < .5 ? .011 : aTail.w < 1.5 ? .012 : aTail.w < 2.5 ? .012 : .016;
        vec3 p = mid + side * position.x * w;
        vType = aTail.w; vQ = position.xy; vW = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.0);
      }`,
    fragmentShader: /* glsl */`
      in float vType; in vec2 vQ; in vec3 vW; uniform vec3 uSunDir;
      layout(location=0) out highp vec4 oC; layout(location=1) out highp vec4 gVel;
      ${WAVE}
      void main(){
        float k = tk(8, vW); if(k < .01) discard;
        float soft = (1.0 - vQ.x*vQ.x) * sin(vQ.y*3.14159);
        float back = pow(max(dot(normalize(vW - cameraPosition), uSunDir),0.0), 4.0);
        vec3 c; float al;
        if(vType < .5){ c = vec3(.75,.82,.9) + back*vec3(2.0,1.4,.8); al = .34; }
        else if(vType < 1.5){ c = vec3(1.0,.8,.5)*(.4 + back*2.0); al = .4; }
        else if(vType < 2.5){ c = vec3(.2,.17,.06); al = .9; }
        else { c = vec3(.85,.68,.42); al = .3; }
        oC = vec4(c, al*soft*k); gVel = vec4(0.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  let cursor = 0;

  function update(dt, sim, scene) {
    const p = sim.p, wet = scene === 1 ? 1 : 0, coast = scene === 1 || scene === 2;
    // phun nước / bụi đường sau 4 bánh
    let spawn = wet ? Math.min(p.v / 14, 1.6) * 900 * dt : 0;
    while (spawn-- > 0) {
      const o = P[cursor = (cursor + 1) % SPRAY];
      const s = r() < 0.5 ? -1 : 1, rear = r() < 0.6, puddle = Math.sin(p.z * 0.23) + Math.sin(p.z * 0.071 + p.x) > -0.3;
      if (!puddle && r() < 0.75) continue;
      o.x = p.x + s * (0.82 + r() * 0.08); o.y = 0.06; o.z = p.z + (rear ? 1.5 : -1.1);
      o.vx = s * r.range(0.3, 2.4); o.vy = r.range(0.6, 2.8) * Math.min(p.v / 12, 1.3); o.vz = -p.v * r.range(0.35, 0.8);
      o.life = r.range(0.25, 0.65); o.type = 0;
    }
    for (let i = 0; i < N; i++) {
      const o = P[i];
      if (i >= SPRAY && (o.life <= 0 || o.z - p.z > 8)) { // hạt lơ lửng quanh camera
        const type = coast ? (i % 3 === 0 ? 3 : i % 7 === 0 || (scene === 2 && i % 5 === 0) ? 2 : 1) : 1;
        o.type = type; o.life = r.range(2, 7);
        o.x = r.range(-14, 14); o.z = p.z - r.range(-5, 45);
        o.y = type === 3 ? r.range(0.05, 0.7) : type === 2 ? r.range(2, 12) : r.range(0.3, 6);
        o.vx = type === 3 ? r.range(2, 5) : type === 2 ? r.range(0.3, 1.4) : r.range(-0.15, 0.25);
        o.vy = type === 2 ? -r.range(0.6, 1.2) : r.range(-0.05, 0.08); o.vz = r.range(-0.3, 0.3);
      }
      if (i < SPRAY && o.type === 0) o.vy -= 9.8 * dt;
      o.life -= dt;
      o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
      const dead = o.life <= 0 || o.y < 0;
      const stretch = o.type === 0 ? 0.022 : o.type === 3 ? 0.03 : 0;
      a.setXYZ(i, o.x, dead ? -50 : o.y, o.z);
      const minLen = o.type === 2 ? 0.11 : 0.022;
      b.setXYZW(i, o.x - o.vx * stretch, (dead ? -50 : o.y) - o.vy * stretch - minLen, o.z - (o.vz + (o.type === 0 ? p.v * 0.5 : 0)) * stretch, o.type);
    }
    a.needsUpdate = b.needsUpdate = true;
  }
  return { mesh, update, shift(dz) { for (const o of P) o.z += dz; } };
}
