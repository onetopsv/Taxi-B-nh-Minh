// Trời: trưa phẳng (khi tắt) và chiều muộn (sinh bằng shader hoặc HDR của Poly Haven).
import * as THREE from 'three';
import { U, WAVE, NOISE } from './gpu.js';

const EL = THREE.MathUtils.degToRad(18);
export const SUN_EVENING = new THREE.Vector3(-0.62 * Math.cos(EL), Math.sin(EL), -0.785 * Math.cos(EL)).normalize();
export const SUN_NOON = new THREE.Vector3(0.22, 0.95, 0.2).normalize();

const SKY_GLSL = /* glsl */`
uniform vec3 uSunEve; uniform sampler2D uHdr; uniform float uHasHdr, uHdrRot;
vec3 eveningSky(vec3 d){
  if(uHasHdr > .5){
    float c = cos(uHdrRot), s = sin(uHdrRot); vec3 q = vec3(c*d.x + s*d.z, d.y, -s*d.x + c*d.z);
    return texture2D(uHdr, vec2(atan(q.z,q.x)*.1591549+.5, asin(clamp(q.y,-1.0,1.0))*.3183099+.5)).rgb;
  }
  float y = max(d.y, 0.0), sd = max(dot(d, uSunEve), 0.0);
  float toward = max(dot(normalize(d.xz+1e-5), normalize(uSunEve.xz)), 0.0);
  vec3 hor = mix(vec3(.55,.55,.66), vec3(.98,.52,.28), pow(toward, 2.0));
  vec3 col = mix(hor, vec3(.34,.48,.74), smoothstep(0.0,.28,y));
  col = mix(col, vec3(.13,.24,.52), smoothstep(.25,.9,y));
  col += vec3(1.0,.6,.28)*pow(sd, 8.0)*.38 + vec3(1.0,.82,.55)*pow(sd, 90.0)*1.3;
  col += vec3(1.0,.85,.6)*smoothstep(.9994,.9997,sd)*28.0;
  if(d.y > 0.0){
    vec2 p = d.xz/(d.y+.12);
    float c = fbm(p*vec2(1.1,2.3) + vec2(3.0,1.0)); c = smoothstep(.5,.82,c + .12*fbm(p*7.0));
    vec3 lit = mix(vec3(.62,.54,.62), vec3(1.35,.76,.45), pow(sd,3.0)+.25*toward);
    col = mix(col, lit, c*.85*smoothstep(0.0,.12,y));
  } else col = mix(hor*.75, vec3(.2,.17,.14), smoothstep(0.0,-.25,d.y));
  return col;
}
`;

export function makeSky(renderer) {
  const own = { uSunEve: { value: SUN_EVENING }, uHdr: { value: null }, uHasHdr: { value: 0 }, uHdrRot: { value: 0 }, uHour: { value: 17.0 } };
  const vert = /* glsl */`
    varying vec3 vDir;
    void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position,1.0); gl_Position = p.xyww; }`;
  const dome = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false,
    uniforms: { ...U, ...own },
    vertexShader: vert.replace('varying', 'out'),
    fragmentShader: /* glsl */`
      in vec3 vDir; uniform mat4 uPrevVP, uCurVP; uniform float uHour;
      layout(location=0) out highp vec4 oC; layout(location=1) out highp vec4 gVel;
      ${WAVE}${NOISE}${SKY_GLSL}
      void main(){
        vec3 d = normalize(vDir);
        vec3 noon = mix(vec3(.70,.84,.98), vec3(.24,.52,.92), smoothstep(0.0,.6,d.y));
        float k = mix(uFrom[4], uTo[4], smoothstep(60.0, 200.0, uRadius));
        vec3 dayCol = mix(noon, eveningSky(d), k);
        float dusk = smoothstep(16.0,19.0,uHour)*(1.0-smoothstep(20.0,22.0,uHour));
        float dawn = smoothstep(4.5,7.0,uHour)*(1.0-smoothstep(7.0,9.0,uHour));
        float night = 1.0-max(smoothstep(5.0,8.0,uHour)*(1.0-smoothstep(17.0,20.5,uHour)),0.0);
        vec3 horizon = mix(vec3(.035,.065,.13),vec3(.98,.39,.25),max(dawn,dusk)*.8);
        vec3 nightCol = mix(vec3(.012,.025,.075),horizon,smoothstep(-.2,.3,d.y));
        float stars = step(.9975, fract(sin(dot(floor(d.xz*900.0),vec2(12.9898,78.233)))*43758.5453));
        nightCol += vec3(.55,.65,.9)*stars*night*smoothstep(0.05,.35,d.y);
        oC = vec4(mix(dayCol,nightCol,night),1.0);
        vec4 a = uCurVP*vec4(cameraPosition + d*1000.0,1.0), b = uPrevVP*vec4(cameraPosition + d*1000.0,1.0);
        gVel = vec4((a.xy/a.w - b.xy/b.w)*.5, 0.0, 1.0);
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 10;

  // môi trường cho PMREM: cùng bầu trời, nắng được giới hạn để khỏi loá
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms: { ...own },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; ${NOISE}${SKY_GLSL} void main(){ gl_FragColor = vec4(min(eveningSky(normalize(vDir)), vec3(3.0)), 1.0); }`,
  })));
  const bake = () => new THREE.PMREMGenerator(renderer).fromScene(envScene, 0.02).texture;

  // HDR thật: tìm mặt trời, xoay cho khớp hướng nắng của game
  const useHdr = (tex) => {
    const { data, width, height } = tex.image;
    let best = 0, at = 0;
    for (let i = 0; i < width * height; i++) {
      const half = data instanceof Uint16Array;
      const l = half ? THREE.DataUtils.fromHalfFloat(data[i * 4 + 1]) : data[i * 4 + 1];
      if (l > best) { best = l; at = i; }
    }
    const az = ((at % width) / width - 0.5) * Math.PI * 2;
    own.uHdrRot.value = az - Math.atan2(SUN_EVENING.z, SUN_EVENING.x);
    tex.wrapS = THREE.RepeatWrapping;
    own.uHdr.value = tex; own.uHasHdr.value = 1;
  };
  return { dome, bake, useHdr, setHour(h) { own.uHour.value = h; } };
}
