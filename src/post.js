// Hậu kỳ: AO → volumetric → temporal upscaling → motion blur → bloom → color grade + làm nét.
import * as THREE from 'three';
import { U, WAVE, NOISE, SHADOW } from './gpu.js';

const VERT = 'out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.0,1.0); }';
const COMMON = 'precision highp float; precision highp int; in vec2 vUv; out vec4 o;\n';
const DEPTH = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uInvVP; uniform mat4 uVP; uniform vec3 uEye;
vec3 worldAt(vec2 uv, float d){ vec4 p = uInvVP * vec4(uv*2.0-1.0, d*2.0-1.0, 1.0); return p.xyz/p.w; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
`;

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export function makePost(renderer, mobile) {
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const cam = new THREE.Camera(), quad = new THREE.Mesh(tri), qs = new THREE.Scene();
  quad.frustumCulled = false; qs.add(quad);
  const shared = { tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uFrame: { value: 0 } };
  const pass = (frag, uniforms = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: COMMON + frag, uniforms: { ...U, ...shared, ...uniforms }, depthTest: false, depthWrite: false });
  const run = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qs, cam); };
  const rt = (opt = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...opt });

  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, count: 2, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
  const half = rt(), halfB = rt(), comp = rt(), mb = rt(), ldr = rt();
  let hist = [rt(), rt()];
  const bloom = Array.from({ length: 5 }, () => rt());

  // r = AO, gba = ánh sáng thể tích
  const gather = pass(/* glsl */`
    ${DEPTH}${WAVE}${SHADOW}
    uniform vec3 uSunDir; uniform float uFrame; uniform vec2 uNearFar;
    float lin(float d){ return uNearFar.x*uNearFar.y/(uNearFar.y - d*(uNearFar.y-uNearFar.x)); }
    void main(){
      float d = texture(tDepth, vUv).r; vec3 P = worldAt(vUv, d); vec3 ray = P - uEye; float len = length(ray); vec3 dir = ray/len;
      float n0 = ign(gl_FragCoord.xy + mod(uFrame,8.0)*5.588);
      float ao = 1.0;
      float ka = tk(3,P);
      if(ka > .001 && d < 1.0 && len < 120.0){
        vec3 N = normalize(cross(dFdx(P), dFdy(P))); if(dot(N,dir) > 0.0) N = -N;
        float occ = 0.0;
        vec3 t = normalize(cross(abs(N.y) < .9 ? vec3(0,1,0) : vec3(1,0,0), N)), b = cross(N,t);
        for(int i=0;i<${mobile ? 8 : 14};i++){
          float f = (float(i)+n0)/${mobile ? '8.0' : '14.0'}; float a = float(i)*2.39996 + n0*6.283; float c = 1.0-f*.85;
          vec3 h = (t*cos(a) + b*sin(a))*sqrt(1.0-c*c) + N*c;
          vec3 S = P + N*.04 + h*(.08 + 1.5*f*f);
          vec4 q = uVP*vec4(S,1.0); if(q.w <= 0.0) continue; vec2 uv = q.xy/q.w*.5+.5;
          if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0) continue;
          float zs = lin(texture(tDepth, uv).r); float diff = q.w - zs;
          if(diff > .05) occ += smoothstep(0.0,1.0, 1.6/max(diff,.001));
        }
        ao = 1.0 - ka * clamp(occ/${mobile ? '8.0' : '14.0'}*1.35, 0.0, .85) * (1.0 - smoothstep(70.0,120.0,len));
      }
      vec3 v = vec3(0.0);
      float kv = tk(9, d < 1.0 ? P : uEye + dir*60.0);
      if(kv > .001){
        float maxd = min(len, 90.0), step_ = maxd/16.0, sum = 0.0;
        for(int i=0;i<16;i++){
          vec3 S = uEye + dir*(float(i)+n0)*step_;
          if(S.y < 25.0) sum += shadowHard(S) * exp(-max(S.y,0.0)*.09) * step_;
        }
        float mu = max(dot(dir, uSunDir), 0.0);
        v = vec3(1.0,.72,.43) * sum * (.0007 + .0045*pow(mu,6.0)) * kv;
      }
      o = vec4(ao, v);
    }`, { uNearFar: { value: new THREE.Vector2() }, uShadowMap: U.uShadowMap });

  const blur = pass(/* glsl */`
    ${DEPTH} uniform sampler2D tIn; uniform vec2 uStep; uniform vec2 uNearFar;
    float lin(float d){ return uNearFar.x*uNearFar.y/(uNearFar.y - d*(uNearFar.y-uNearFar.x)); }
    void main(){
      float z = lin(texture(tDepth, vUv).r); vec4 s = vec4(0.0); float w = 0.0;
      for(int i=-3;i<=3;i++){ vec2 uv = vUv + uStep*float(i); float k = exp(-float(i*i)/6.0) * exp(-abs(lin(texture(tDepth,uv).r)-z)*4.0/max(z*.1,.3)) + 1e-4; s += texture(tIn,uv)*k; w += k; }
      o = s/w;
    }`, { tIn: { value: null }, uStep: { value: new THREE.Vector2() }, uNearFar: gather.uniforms.uNearFar });

  const composite = pass('uniform sampler2D tC, tA; void main(){ vec4 a = texture(tA,vUv); o = vec4(texture(tC,vUv).rgb*a.r + a.gba, 1.0); }', { tC: { value: null }, tA: { value: null } });

  const taa = pass(/* glsl */`
    uniform sampler2D tC, tH, tV, tDepth; uniform vec2 uPx, uJit; uniform float uReset;
    vec3 tm(vec3 c){ return c/(1.0+max(c.r,max(c.g,c.b))); }
    vec3 itm(vec3 c){ return c/max(1.0-max(c.r,max(c.g,c.b)), 1e-4); }
    void main(){
      vec2 uv = vUv + uJit;
      vec3 cur = tm(texture(tC, uv).rgb), lo = cur, hi = cur;
      vec2 best = uv; float bd = 1.0;
      for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
        vec2 q = uv + vec2(x,y)*uPx; vec3 c = tm(texture(tC,q).rgb); lo = min(lo,c); hi = max(hi,c);
        float d = texture(tDepth,q).r; if(d < bd){ bd = d; best = q; }
      }
      vec2 vel = texture(tV, best).xy, prev = vUv - vel;
      vec3 h = clamp(tm(texture(tH, prev).rgb), lo, hi);
      float a = mix(.11, .35, clamp(length(vel)*25.0, 0.0, 1.0));
      if(uReset > .5 || prev.x<0.0||prev.x>1.0||prev.y<0.0||prev.y>1.0) a = 1.0;
      o = vec4(itm(mix(h, cur, a)), 1.0);
    }`, { tC: { value: null }, tH: { value: null }, tV: { value: null }, uPx: { value: new THREE.Vector2() }, uJit: { value: new THREE.Vector2() }, uReset: { value: 1 } });

  const motion = pass(/* glsl */`
    ${DEPTH}${WAVE} uniform sampler2D tC, tV; uniform float uShutter;
    void main(){
      vec3 base = texture(tC,vUv).rgb; vec4 v = texture(tV,vUv);
      float k = tk(10, worldAt(vUv, texture(tDepth,vUv).r));
      vec2 vel = v.xy * uShutter * k; float l = length(vel); if(l > .028) vel *= .028/l;
      if(v.z > .5 || l < .0008){ o = vec4(base,1.0); return; }
      vec3 s = base; float w = 1.0, j = ign(gl_FragCoord.xy) - .5;
      for(int i=0;i<10;i++){ vec2 uv = vUv + vel*((float(i)+j)/9.0 - .5); if(texture(tV,uv).z > .5) continue; s += texture(tC,uv).rgb; w += 1.0; }
      o = vec4(s/w, 1.0);
    }`, { tC: { value: null }, tV: { value: null }, uShutter: { value: 1 } });

  const down = pass(/* glsl */`
    uniform sampler2D tIn; uniform vec2 uPx; uniform float uFirst;
    void main(){
      vec3 s = vec3(0.0);
      for(int i=0;i<4;i++){ vec2 off = vec2(i&1, i>>1)*2.0-1.0; vec3 c = texture(tIn, vUv + off*uPx).rgb; if(uFirst>.5) c = max(c - 1.6, 0.0); s += min(c, vec3(8.0)); }
      o = vec4(s*.25, 1.0);
    }`, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
  const up = pass('uniform sampler2D tIn; uniform vec2 uPx; void main(){ vec3 s = vec3(0.0); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) s += texture(tIn, vUv+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y))); o = vec4(s/16.0, 1.0); }', { tIn: { value: null }, uPx: { value: new THREE.Vector2() } });
  up.blending = THREE.AdditiveBlending; up.transparent = true;

  const grade = pass(/* glsl */`
    ${DEPTH}${WAVE}${NOISE} uniform sampler2D tC, tB; uniform float uFrame;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0.0, 1.0); }
    vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4))-.055, step(.0031308, c)); }
    void main(){
      float d = texture(tDepth,vUv).r; vec3 P = worldAt(vUv,d);
      float k = tk(11, d < 1.0 ? P : uCarPos + vec3(0,0,-150));
      vec3 hdr = texture(tC,vUv).rgb;
      vec3 film = aces((hdr + texture(tB,vUv).rgb*.06) * .74);
      float l = dot(film, vec3(.2126,.7152,.0722));
      film *= mix(vec3(.9,1.0,1.12), vec3(1.07,1.0,.91), smoothstep(.05,.65,l));
      film = mix(vec3(dot(film, vec3(.333))), film, 1.08);
      vec2 q = vUv - .5; film *= 1.0 - dot(q,q)*.42;
      vec3 c = srgb(clamp(mix(hdr, film, k), 0.0, 1.0));
      c += (hash12(gl_FragCoord.xy + mod(uFrame,64.0)*13.1) - .5) * .022 * k;
      o = vec4(c, 1.0);
    }`, { tC: { value: null }, tB: { value: null } });

  const sharpen = pass(/* glsl */`
    uniform sampler2D tC; uniform vec2 uPx;
    void main(){
      vec3 c = texture(tC,vUv).rgb, a = texture(tC,vUv+vec2(uPx.x,0)).rgb, b = texture(tC,vUv-vec2(uPx.x,0)).rgb, d = texture(tC,vUv+vec2(0,uPx.y)).rgb, e = texture(tC,vUv-vec2(0,uPx.y)).rgb;
      vec3 lo = min(c,min(min(a,b),min(d,e))), hi = max(c,max(max(a,b),max(d,e)));
      o = vec4(clamp(c + (c*4.0-a-b-d-e)*.16, lo, hi), 1.0);
    }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() } });

  let W = 4, H = 4, w = 4, h = 4, frame = 0, reset = true;
  const jitter = new THREE.Vector2();

  return {
    get size() { return [w, h]; },
    resize(dw, dh, scale) {
      W = dw; H = dh; w = Math.max(4, Math.round(dw * scale)); h = Math.max(4, Math.round(dh * scale));
      main.setSize(w, h); comp.setSize(w, h);
      half.setSize(w >> 1, h >> 1); halfB.setSize(w >> 1, h >> 1);
      for (const t of [...hist, mb, ldr]) t.setSize(W, H);
      bloom.forEach((t, i) => t.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
      reset = true;
    },
    reset() { reset = true; },
    render(scene, camera, dt) {
      frame++;
      const jx = halton((frame % 16) + 1, 2) - 0.5, jy = halton((frame % 16) + 1, 3) - 0.5;
      camera.updateMatrixWorld();
      U.uCurVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (reset) U.uPrevVP.value.copy(U.uCurVP.value);
      camera.setViewOffset(w, h, jx, jy, w, h);
      jitter.set(-jx / w, jy / h);
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
      const calls = renderer.info.render.calls;
      shared.tDepth.value = main.depthTexture;
      shared.uFrame.value = frame;
      shared.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      shared.uInvVP.value.copy(shared.uVP.value).invert();
      shared.uEye.value.copy(camera.position);
      camera.clearViewOffset();
      gather.uniforms.uNearFar.value.set(camera.near, camera.far);
      gather.uniforms.uShadowMap = U.uShadowMap;
      run(gather, half);
      blur.uniforms.tIn.value = half.texture; blur.uniforms.uStep.value.set(2 / w, 0); run(blur, halfB);
      blur.uniforms.tIn.value = halfB.texture; blur.uniforms.uStep.value.set(0, 2 / h); run(blur, half);
      composite.uniforms.tC.value = main.textures[0]; composite.uniforms.tA.value = half.texture; run(composite, comp);
      const tu = taa.uniforms;
      tu.tC.value = comp.texture; tu.tH.value = hist[0].texture; tu.tV.value = main.textures[1]; tu.tDepth = shared.tDepth;
      tu.uPx.value.set(1 / w, 1 / h); tu.uJit.value.copy(jitter); tu.uReset.value = reset ? 1 : 0;
      run(taa, hist[1]);
      hist.reverse();
      motion.uniforms.tC.value = hist[0].texture; motion.uniforms.tV.value = main.textures[1];
      motion.uniforms.uShutter.value = Math.min(2, (1 / 120) / Math.max(dt, 1e-3));
      run(motion, mb);
      let src = mb;
      bloom.forEach((t, i) => { down.uniforms.tIn.value = src.texture; down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); down.uniforms.uFirst.value = i === 0 ? 1 : 0; run(down, t); src = t; });
      renderer.autoClear = false;
      for (let i = bloom.length - 1; i > 0; i--) { up.uniforms.tIn.value = bloom[i].texture; up.uniforms.uPx.value.set(1 / bloom[i].width, 1 / bloom[i].height); run(up, bloom[i - 1]); }
      renderer.autoClear = true;
      grade.uniforms.tC.value = mb.texture; grade.uniforms.tB.value = bloom[0].texture; run(grade, ldr);
      sharpen.uniforms.tC.value = ldr.texture; sharpen.uniforms.uPx.value.set(1 / W, 1 / H); run(sharpen, null);
      U.uPrevVP.value.copy(U.uCurVP.value);
      reset = false;
      return calls;
    },
  };
}
