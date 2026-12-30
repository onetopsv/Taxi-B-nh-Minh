// Vẽ giao thông bằng InstancedMesh: xe máy có người lái, và ô tô.
import * as THREE from 'three';
import { Builder } from './track.js';
import { uberMaterial } from './gpu.js';
import { trafficCarGeometry } from './car.js';
import { R, PLATE_STEP_BIKE, PLATE_STEP_CAR } from './atlas.js';

// aSurf: +100 = nhân màu phụ (nón, thân xe), không cộng = màu cố định hoặc áo (instanceColor)
function bikeGeometry() {
  const b = new Builder(), K = 0x111113;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const z of [-0.63, 0.63]) {
    b.add(new THREE.TorusGeometry(0.245, 0.065, 8, 18), K, 200, 0, 0.31, z, 0, Math.PI / 2);
    b.cyl(0.1, 0.1, 0.09, 0xb9bec4, 209, 0, 0.31, z, 10, 0, 0, Math.PI / 2);
  }
  b.ball(0.3, 0xffffff, 117, 0, 0.58, 0.22, 0.58, 0.62, 1.55, 12);
  b.box(0.25, 0.09, 0.68, K, 200, 0, 0.8, 0.22);
  b.box(0.3, 0.55, 0.13, 0xffffff, 117, 0, 0.66, -0.42, -0.35);
  b.box(0.22, 0.2, 0.34, 0x55585e, 209, 0, 0.36, -0.05);
  for (const s of [-0.09, 0.09]) b.beam(V(s, 0.31, -0.63), V(s, 0.98, -0.44), 0.05, 0xb9bec4, 209);
  b.ball(0.14, 0xffffff, 117, 0, 0.96, -0.5, 1, 0.8, 0.8).ball(0.075, 0xfff3d0, 213, 0, 0.95, -0.6);
  b.box(0.62, 0.04, 0.04, K, 200, 0, 1.05, -0.4).box(0.16, 0.07, 0.05, 0xd1140c, 213, 0, 0.72, 0.86);
  // người lái (cao 1,65 m khi đứng)
  for (const s of [-0.13, 0.13]) {
    b.beam(V(s, 0.86, 0.26), V(s * 1.2, 0.82, -0.14), 0.14, 0x2b3040, 200);
    b.beam(V(s * 1.2, 0.82, -0.14), V(s * 1.2, 0.4, -0.22), 0.11, 0x2b3040, 200);
    b.beam(V(s * 1.5, 1.33, 0.07), V(s * 2, 1.12, -0.16), 0.09, 0xffffff, 0);
    b.beam(V(s * 2, 1.12, -0.16), V(s * 2.1, 1.07, -0.4), 0.075, 0xc99472, 200);
  }
  const torso = new THREE.CapsuleGeometry(0.17, 0.34, 4, 10); torso.scale(1.1, 1, 0.8);
  b.add(torso, 0xffffff, 0, 0, 1.14, 0.17, -0.22);
  b.ball(0.11, 0xc99472, 200, 0, 1.55, 0.06);
  b.ball(0.145, 0xffffff, 117, 0, 1.61, 0.07, 1, 0.86, 1.05, 12);   // nón bảo hiểm
  b.sign(0.2, 0.15, R.mp0, 0, 0.56, 0.93, 0);
  return b.build();
}

const SHIRT = ['#d8423a', '#2f6db5', '#2f9a67', '#e3a62b', '#ecebe6', '#333a48', '#a4478f', '#e87f3a', '#5fb3c9', '#8c6a4f'];
const HELMET = ['#c31f27', '#1c4fa0', '#f0f0ee', '#141414', '#e9b51d', '#e86a9a', '#2d8a5a', '#8a8f96'];
const CARS = ['#e9e9e6', '#1c1e22', '#9a1b22', '#8e959c', '#24456e', '#c9ced2', '#3c6b4a', '#6d5a48'];

export function makeTraffic(sim) {
  const group = new THREE.Group();
  const make = (geo, items, colors, colors2, step) => {
    const n = items.length, mat = uberMaterial({ inst: true });
    const mesh = new THREE.InstancedMesh(geo.clone(), mat, n);
    const delta = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    const col2 = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    const plate = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    const c = new THREE.Color();
    items.forEach((_, i) => {
      mesh.setColorAt(i, c.set(colors[(i * 7 + 3) % colors.length]));
      c.set(colors2[(i * 5 + 1) % colors2.length]); col2.setXYZ(i, c.r, c.g, c.b);
      plate.setX(i, (i % 8) * step);
    });
    mesh.geometry.setAttribute('aDelta', delta);
    mesh.geometry.setAttribute('aCol2', col2);
    mesh.geometry.setAttribute('aPlate', plate);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, items, delta };
  };
  const bikes = make(bikeGeometry(), sim.list.filter((o) => !o.car), SHIRT, HELMET, PLATE_STEP_BIKE);
  // ô tô: màu sơn đi qua aCol2
  const cars = make(trafficCarGeometry(), sim.list.filter((o) => o.car), ['#ffffff'], CARS, PLATE_STEP_CAR);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const update = () => {
    for (const set of [bikes, cars]) {
      set.items.forEach((o, i) => {
        const yaw = (o.dir > 0 ? Math.PI : 0) + Math.max(-0.35, Math.min(0.35, -(o.dx / Math.max(Math.abs(o.dz), 0.03)) * -o.dir));
        m.compose(pos.set(o.x, 0, o.z), q.setFromAxisAngle(up, yaw), one);
        set.mesh.setMatrixAt(i, m);
        set.delta.setXYZ(i, o.dx, 0, o.dz);
      });
      set.mesh.instanceMatrix.needsUpdate = true;
      set.delta.needsUpdate = true;
    }
  };
  return { group, update };
}
