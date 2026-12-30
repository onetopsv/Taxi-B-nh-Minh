// Uniform và shader dùng chung cho mọi vật liệu.
import * as THREE from 'three';

export const TECH = ['noise', 'normal', 'rough', 'ao', 'sky', 'shadow', 'refl', 'sss', 'part', 'vol', 'mblur', 'grade'];
export const T = Object.fromEntries(TECH.map((n, i) => [n, i]));

const arr = () => new Array(12).fill(0);
const dummy = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
dummy.needsUpdate = true;
const dummyCube = new THREE.CubeTexture(Array(6).fill({ width: 1, height: 1, data: new Uint8Array(4) }));

export const U = {
  uFrom: { value: arr() }, uTo: { value: arr() }, uRadius: { value: 1e4 },
  uCarPos: { value: new THREE.Vector3() }, uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.2, 0.95, 0.2).normalize() },
  uPrevVP: { value: new THREE.Matrix4() }, uCurVP: { value: new THREE.Matrix4() },
  uWet: { value: 0 }, uPlaneY: { value: 0 }, uClipY: { value: -1e4 },
  uShadowMap: { value: dummy }, uShadowMat: { value: new THREE.Matrix4() }, uShadowTexel: { value: 1 / 3072 },
  uReflTex: { value: dummy }, uReflMat: { value: new THREE.Matrix4() },
  uLayers: { value: null }, uAtlas: { value: dummy }, uCube: { value: dummyCube },
};

// k(i): giá trị kỹ thuật thứ i tại một điểm thế giới, lan thành vòng tròn từ xe.
export const WAVE = /* glsl */`
uniform float uFrom[12], uTo[12], uRadius;
uniform vec3 uCarPos;
float waveAt(vec3 p){ return 1.0 - smoothstep(uRadius - 5.0, uRadius, distance(p.xz, uCarPos.xz)); }
float tk(int i, vec3 p){ return mix(uFrom[i], uTo[i], waveAt(p)); }
`;

export const NOISE = /* glsl */`
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03 + 17.1; a *= .5; } return s / .9375; }
`;

// PCSS trên shadow map tự vẽ (độ sâu trực giao).
export const SHADOW = /* glsl */`
uniform sampler2D uShadowMap; uniform mat4 uShadowMat; uniform float uShadowTexel;
vec2 vogel(int i, int n, float phi){ float r = sqrt((float(i)+.5)/float(n)); float a = float(i)*2.39996 + phi; return r*vec2(cos(a), sin(a)); }
float shadowHard(vec3 p){
  vec4 c = uShadowMat * vec4(p, 1.0); vec3 s = c.xyz;
  if(any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0))) || s.z > 1.0) return 1.0;
  return step(s.z - .0006, texture2D(uShadowMap, s.xy).r);
}
float shadowPCSS(vec3 p, float ang){
  vec4 c = uShadowMat * vec4(p, 1.0); vec3 s = c.xyz;
  if(any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0))) || s.z > 1.0) return 1.0;
  float z = s.z - .0005, blk = 0.0, n = 0.0;
  for(int i=0;i<8;i++){ float d = texture2D(uShadowMap, s.xy + vogel(i,8,ang)*(0.7/120.0)).r; if(d < z){ blk += d; n += 1.0; } }
  if(n < .5) return 1.0;
  // bóng nửa tối rộng theo khoảng cách vật chắn (vùng 120 m, sâu 300 m)
  float pen = clamp((z - blk/n) * 300.0 * 0.025 / 120.0, uShadowTexel*1.2, 0.9/120.0);
  float lit = 0.0;
  for(int i=0;i<12;i++) lit += step(z, texture2D(uShadowMap, s.xy + vogel(i,12,ang)*pen).r);
  return lit / 12.0;
}
`;

const VERT_PARS = /* glsl */`
attribute float aSurf;
varying vec3 vWP; varying vec3 vWN; varying vec4 vCur; varying vec4 vPrev; varying float vSurf; varying vec2 vUv2; varying vec3 vObj;
uniform mat4 uPrevVP, uCurVP; uniform vec3 uDelta; uniform float uTime;
#ifdef INSTVEL
attribute vec3 aDelta; attribute vec3 aCol2; attribute float aPlate;
#endif
#ifdef LEAF
uniform float uSway;
#endif
`;

// Thay toàn bộ phần chiếu sáng của MeshStandardMaterial để 12 kỹ thuật chạy bằng uniform.
const FRAG_PARS = /* glsl */`
layout(location = 1) out highp vec4 gVel;
precision highp sampler2DArray;
varying vec3 vWP; varying vec3 vWN; varying vec4 vCur; varying vec4 vPrev; varying float vSurf; varying vec2 vUv2; varying vec3 vObj;
uniform float uTime, uWet, uPlaneY, uClipY, uMask;
uniform vec3 uSunDir;
uniform sampler2DArray uLayers; uniform sampler2D uAtlas; uniform samplerCube uCube;
uniform sampler2D uReflTex; uniform mat4 uReflMat;
` + WAVE + NOISE + SHADOW + /* glsl */`
vec3 SURF_N; float SURF_R, SURF_M, SURF_E, SURF_SSS, SURF_WET;

void surface(inout vec3 alb, inout float alpha){
  vec3 P = vWP; vec3 N = normalize(vWN) * (gl_FrontFacing ? 1.0 : -1.0);
  int s = int(vSurf + .5);
  SURF_M = 0.0; SURF_E = 0.0; SURF_SSS = 0.0; SURF_WET = 0.0; SURF_R = .8;
  vec3 an = abs(N);
  vec2 uv; vec3 Tg, Bt;
  if(an.y > .6){ uv = P.xz; Tg = vec3(1,0,0); Bt = vec3(0,0,1); }
  else if(an.x > an.z){ uv = P.zy; Tg = vec3(0,0,1); Bt = vec3(0,1,0); }
  else { uv = P.xy; Tg = vec3(1,0,0); Bt = vec3(0,1,0); }
  float kn = tk(0,P), knm = tk(1,P), kr = tk(2,P);

  // lớp ảnh: 0 nhựa đường,1 gạch hè,2 vữa,3 cửa cuốn,4 tôn,5 ngói,6 bê tông,7 cát,8 vỏ cây
  int layer = -1; float scale = 1.0, bump = 1.0;
  if(s==1){ layer=2; scale=2.5; bump=.6; SURF_R=.85; }
  else if(s==2){ layer=3; scale=1.2; SURF_R=.45; SURF_M=.35; }
  else if(s==3){ layer=4; scale=1.6; SURF_R=.5; SURF_M=.45; }
  else if(s==4){ layer=5; scale=1.6; SURF_R=.75; }
  else if(s==5){ layer=6; scale=3.0; SURF_R=.9; }
  else if(s==6){ layer=1; scale=2.0; SURF_R=.82; }
  else if(s==7){ layer=0; scale=3.2; SURF_R=.9; }
  else if(s==8){ SURF_R=.06; SURF_M=.6; }
  else if(s==9){ SURF_R=.25; SURF_M=.9; }
  else if(s==10){ SURF_R=.7; SURF_SSS=1.0; }
  else if(s==11){ layer=7; scale=2.0; SURF_R=.95; }
  else if(s==12){ layer=8; scale=1.0; bump=1.6; SURF_R=.95; }
  else if(s==13){ SURF_E=1.0; }
  else if(s==14){ vec4 t = texture2D(uAtlas, vUv2); alb *= t.rgb; SURF_R=.55; }
  else if(s==15){ SURF_R=.04; }               // mặt nước
  else if(s==16){ SURF_R=.9; SURF_SSS=.5; }   // cỏ
  else if(s==17){ SURF_R=.28; }               // sơn xe

  vec3 nrm = N;
  if(layer >= 0){
    vec4 t = texture(uLayers, vec3(uv/scale, float(layer)));
    float detail = max(kn, knm);
    alb *= mix(1.0, t.b * 2.0, detail);
    vec2 g = (t.rg*2.0-1.0) * bump * knm;
    nrm = normalize(N + Tg*g.x + Bt*g.y);
    SURF_R = mix(.8, clamp(SURF_R + (t.a-.5)*.5, .2, 1.0), kr);
  } else SURF_R = mix(.8, SURF_R, kr);

  // nhiễu theo toạ độ thế giới
  if(kn > 0.001){
    if(s==7){
      float patchN = vnoise(floor(P.xz*vec2(.7,.22))+3.0);
      float pm = step(.86, patchN);
      alb *= 1.0 - kn*(.28*pm);
      float oil = smoothstep(.62,.8, fbm(P.xz*vec2(1.6,.35))) * (1.0 - smoothstep(.3,1.3, abs(abs(P.x)-3.2)));
      alb *= 1.0 - kn*.45*oil;
      alb = mix(alb, vec3(.24,.19,.13), kn*smoothstep(5.4,7.0,abs(P.x))*fbm(P.xz*1.3)*.75);
      alb *= mix(1.0, .7 + .6*fbm(P.xz*.09), kn);
      float crack = 1.0 - smoothstep(.0,.025, abs(fbm(P.xz*.55)-.5));
      alb *= 1.0 - kn*.35*crack*step(.55, vnoise(P.xz*.11));
    } else if(s==1 || s==5 || s==3 || s==6 || s==2 || s==4){
      alb *= mix(1.0, .72 + .55*fbm(uv*.6 + P.x), kn);
      if(an.y < .6){
        float streak = smoothstep(.55,.85, vnoise(vec2(uv.x*7.0, uv.y*.35))) * fbm(uv*1.7);
        alb *= 1.0 - kn*.5*streak;
        alb = mix(alb, alb*vec3(.55,.5,.42), kn*(1.0-smoothstep(.1,1.3,P.y))*fbm(uv*2.3));
      }
      alb = mix(alb, vec3(dot(alb, vec3(.33))), kn*.3*vnoise(uv*.23));
    } else if(s==11 || s==16){
      alb *= mix(1.0, .65 + .7*fbm(P.xz*.25), kn);
    }
  }

  // ổ gà và nắp cống lõm xuống
  if(s==7 && knm > 0.001){
    vec2 cell = floor(P.xz/vec2(7.0,13.0)); vec2 c = (cell + .25 + .5*vec2(hash12(cell), hash12(cell+9.0))) * vec2(7.0,13.0);
    vec2 d = P.xz - c; float r = length(d); bool drain = hash12(cell+4.0) < .35;
    float R = drain ? .36 : .25 + .4*hash12(cell+2.0);
    if(hash12(cell+7.0) < .6 && r < R*1.3){
      float rim = smoothstep(R*.6, R, r)*(1.0-smoothstep(R, R*1.3, r));
      nrm = normalize(nrm - vec3(d.x,0,d.y)/max(r,.01) * rim * 1.4 * knm);
      if(drain && r < R){ alb = mix(alb, vec3(.07,.065,.06)*(1.0+.8*step(.5,fract(d.x*9.0))), knm); SURF_M=.6; SURF_R=.45; }
      else if(r < R) alb *= 1.0 - .2*knm;
    }
  }

  // vũng nước
  float wet = 0.0;
  if((s==7 || s==6) && uWet > 0.0){
    float f = fbm(P.xz*vec2(.23,.12) + 4.0);
    f += .1*smoothstep(3.0,6.5,abs(P.x));
    wet = smoothstep(.46,.56,f) * uWet;
    float damp = smoothstep(.36,.5,f) * uWet;
    float w = max(kr, tk(6,P));
    alb *= 1.0 - w*.5*damp;
    SURF_R = mix(SURF_R, .32, w*damp);
    SURF_R = mix(SURF_R, .05, w*wet);
    nrm = normalize(mix(nrm, N, w*wet));
    SURF_WET = max(wet, damp*.35) * uWet;
  }
  if(s==15){ SURF_WET = 1.0; }
  if(SURF_WET > 0.0){
    float a = s==15 ? .09 : .012;
    vec2 q = P.xz*(s==15 ? .5 : 1.9);
    float t = uTime*(s==15 ? .5 : 1.2);
    vec2 g = vec2(vnoise(q+t) - vnoise(q*1.7-t), vnoise(q.yx-t*.8) - vnoise(q.yx*1.9+t));
    nrm = normalize(nrm + vec3(g.x,0,g.y)*a*2.0);
  }
  SURF_N = nrm;
}

vec3 envColor(vec3 dir, float rough){
  #ifdef ENVMAP_TYPE_CUBE_UV
    return textureCubeUV(envMap, envMapRotation * dir, rough).rgb;
  #else
    return vec3(.4,.55,.75);
  #endif
}

vec3 shade(vec3 alb){
  vec3 P = vWP, N = SURF_N, V = normalize(cameraPosition - P), L = uSunDir;
  float ks = tk(4,P), ksh = tk(5,P);
  float rough = SURF_R, metal = SURF_M * ks;
  float ndl = max(dot(N,L), 0.0);
  float ang = hash12(gl_FragCoord.xy + fract(uTime)*61.0)*6.2832;
  float sh = 1.0;
  if(ksh > 0.001) sh = mix(1.0, shadowPCSS(P + normalize(vWN)*(gl_FrontFacing?.05:-.05), ang), ksh);
  vec3 sunC = mix(vec3(1.0,.98,.95)*1.9, vec3(1.0,.74,.47)*4.2, ks);
  vec3 diffC = alb * (1.0 - metal);
  vec3 amb = mix(mix(vec3(.45,.4,.36), vec3(.62,.7,.82), N.y*.5+.5), envColor(N, 1.0)*1.05 + vec3(.04,.035,.03), ks);
  vec3 col = diffC * (sunC*ndl*sh/1.9*mix(1.0,.62,ks) + amb);

  vec3 H = normalize(L+V);
  float a2 = max(rough*rough, .01); a2 *= a2;
  float nh = max(dot(N,H),0.0), nv = max(dot(N,V),1e-3);
  float D = a2 / max(3.14159*pow(nh*nh*(a2-1.0)+1.0, 2.0), 1e-6);
  vec3 F0 = mix(vec3(.04), alb, metal);
  float fh = pow(1.0 - max(dot(V,H),0.0), 5.0);
  float shine = max(tk(2,P), ks);
  col += min(D*.25/max(nv*.5+.5,.2), 12.0) * (F0 + (1.0-F0)*fh) * sunC * ndl * sh * shine * .5 * mix(1.0, .25, smoothstep(.55,.9,rough));

  // phản chiếu môi trường
  float fv = pow(1.0-nv, 5.0);
  vec3 F = F0 + (max(vec3(1.0-rough), F0)-F0)*fv;
  vec3 R = reflect(-V, N);
  vec3 env = envColor(R, rough);
  #ifdef CAR
    if(SURF_R < .4) env = mix(env, textureLod(uCube, vec3(R.x, R.y, R.z), rough*7.0).rgb, ks);
  #endif
  float occl = an_occl(P, N);
  vec3 spec = env * F * (1.0 - rough*.9) * ks * occl;

  // phản chiếu phẳng cho đường ngập và mặt sông
  float kp = tk(6,P);
  if(kp > 0.001 && SURF_WET > 0.01 && abs(P.y - uPlaneY) < .3){
    vec4 rc = uReflMat * vec4(P.x, uPlaneY, P.z, 1.0);
    vec2 ruv = rc.xy / rc.w + (N.xz)*.35;
    vec3 rf = textureLod(uReflTex, ruv, rough*9.0).rgb;
    float fres = .045 + .955*pow(1.0-max(V.y,0.0), 4.0);
    spec = mix(spec, rf * min(fres*1.0 + .05, .85), kp*SURF_WET);
  }
  col += spec;

  // tán xạ dưới bề mặt: lá, mái bạt sáng lên khi nắng ở phía sau
  if(SURF_SSS > 0.0){
    float back = pow(max(dot(-V, L),0.0), 3.0)*.9 + .25*max(dot(-N,L),0.0);
    col += alb * vec3(1.6,1.45,.45) * back * sunC * .55 * tk(7,P) * SURF_SSS * mix(.35,1.0,sh);
  }
  col = mix(col, alb*1.6, SURF_E);
  col += alb * SURF_E * ks * 1.2;

  // sương mù nhẹ
  float dist = distance(P, cameraPosition);
  float fog = 1.0 - exp(-max(dist-60.0, 0.0) * mix(.0012, .0016, ks));
  vec3 fogC = mix(vec3(.62,.76,.92), min(envColor(normalize(vec3(-V.x, .12, -V.z)), .6), vec3(.7,.56,.5)), ks);
  return mix(col, fogC, min(fog, .5));
}
`;

export function patch(mat, { inst = false, leaf = false, car = false, mask = 0 } = {}) {
  const own = { uDelta: { value: new THREE.Vector3() }, uMask: { value: mask }, uSway: { value: 1 } };
  mat.userData.u = own;
  mat.defines = { ...(mat.defines || {}), ...(inst ? { INSTVEL: 1 } : {}), ...(leaf ? { LEAF: 1 } : {}), ...(car ? { CAR: 1 } : {}) };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <color_vertex>', /* glsl */`
        #include <color_vertex>
        #ifdef INSTVEL
          // aSurf >= 100: tô theo màu thứ hai của từng xe
          if(aSurf >= 200.0) vColor.rgb = color.rgb;
          else if(aSurf >= 100.0) vColor.rgb = color.rgb * aCol2;
        #endif`)
      .replace('#include <project_vertex>', /* glsl */`
        #ifdef LEAF
          {
            float ph = instanceMatrix[3].x*.7 + instanceMatrix[3].z*.45;
            float g = sin(uTime*1.7 + ph) + .5*sin(uTime*3.9 + ph*2.0 + transformed.x*3.0);
            transformed.x += g*.045*uSway; transformed.y += cos(uTime*2.3+ph+transformed.z*2.0)*.02*uSway;
          }
        #endif
        #include <project_vertex>
        vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
        #endif
        wp = modelMatrix * wp;
        vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * wn); vObj = transformed;
        vSurf = mod(aSurf, 100.0); vUv2 = uv;
        vec3 d = uDelta;
        #ifdef INSTVEL
          d = aDelta;
          if(vSurf > 13.5 && vSurf < 14.5) vUv2.y = uv.y - aPlate;
        #endif
        vCur = uCurVP * wp; vPrev = uPrevVP * vec4(wp.xyz - d, 1.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>')
      .replace('#include <envmap_physical_pars_fragment>', '#include <envmap_physical_pars_fragment>\n' +
        FRAG_PARS.replace('vec3 envColor', `float an_occl(vec3 P, vec3 N){ return N.y < -.3 ? .35 : mix(.55, 1.0, smoothstep(0.0, 1.5, P.y - uPlaneY + N.y)); }\nvec3 envColor`))
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif(vWP.y < uClipY) discard;')
      .replace('#include <opaque_fragment>', /* glsl */`
        {
          vec3 alb = diffuseColor.rgb; float al = diffuseColor.a;
          surface(alb, al);
          outgoingLight = shade(alb);
        }
        gl_FragColor = vec4(outgoingLight, 1.0);
        gVel = vec4((vCur.xy/vCur.w - vPrev.xy/vPrev.w)*.5, uMask, 1.0);`);
  };
  mat.customProgramCacheKey = () => `u${inst}${leaf}${car}`;
  return mat;
}

export function uberMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...(opts.params || {}) });
  return patch(m, opts);
}
