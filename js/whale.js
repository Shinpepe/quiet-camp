import * as THREE from 'three';
import { ctx, state, session } from './state.js';
import { WHALE, ANIMALS, ANIMAL, ALBUM } from './data.js';
import { clamp, rnd } from './util.js';
import { WATER_Y } from './terrain.js';
import { whaleSound } from './audio.js';
import { onLife } from './life.js';
/* dream.js → game.js → … 로 이어지는 순환이지만, 실행 중에만 부르므로 괜찮다 (animals.js 와 같은 방식) */
import { dreamOn } from './dream.js';

/* ══ 고래: 해변 먼바다의 혹등고래 ══
   캠프에서 WHALE.dist m 떨어진 바다에 가끔(ANIMALS.whale 의 시각·간격) 나타난다. 평소에는 세 번 숨을 쉬고 꼬리를 들며 잠수하고,
   WHALE.breach.chance 의 확률로 한 번 숨을 쉰 뒤 깊이 잠수했다가 솟구쳐 등으로 떨어지고, 다시 숨을 쉬고 잠수한다.
   등을 높이 굽힌 뒤 꼬리를 들며 잠수해 사라진다 몸집이 클수록 느리다 (30m면 한 번 나타나서 사라지기까지 1분 30초쯤).
   모형: 몸길이 13 의 "모형 단위"로 만들고 root 를 키운다 (WHALE.size m ÷ 13 배). 모형·재질·물보라는 처음 한 번만 만들어 씬마다 다시 쓴다.
   헤엄: 머리가 정해진 물길(PATH_N·A·B — 옆에서 본 [앞, 높이])을 따라가고, 등뼈 33 마디의 기울기를 이어 붙여 몸을 세운다 (build)
     → 몸길이가 늘 같고 어디서도 꺾이지 않는다. 꼬리는 위아래로 천천히 찬다 (물결 하나가 몸을 타고 뒤로 흐른다).
     잠수: 머리부터 기울고(lean) 뒤쪽이 조금 늦게 따라 기울며, 절반 넘게 잠기면 꼬리가 들려 같은 자리로 미끄러져 들어간다.
     브리칭: 몸을 거의 곧게 편 자세(rise)로 솟았다가 돌며 떨어지고, 물속에서 물길 B 의 헤엄으로 섞여 들어간다.
     등뼈 마디(uSp)는 CPU 가 매 프레임 계산하고, 셰이더가 정점마다 자기 마디 사이를 보간해 옮긴다 (mapLocal 이 같은 계산의 JS 판).
   물속: 셰이더가 수면 아래 깊이만큼 바닷물 색으로 묻는다 → 떠오를 때 서서히 짙어진다.
   물보라: 숨 — 폭발하듯 솟는 물기둥(core) · 튀었다 떨어지는 물방울(drop) · 위에서 퍼져 바람에 흐르는 물안개(mist).
     등이 수면을 가를 때 거품(foam), 꼬리를 들 때 쏟아지는 물, 잠수한 자리의 물결 고리와 매끈한 물자국.
   소리: 숨·꼬리 물보라를 고래 자리에서, 거리만큼 늦게 (audio.js whaleSound).
   사진: whaleInView — 수면 위로 나온 몸이 프레임 안에 있으면 animals.js 의 사진 판정에 'whale' 로 들어간다.
   멀티: 방장(1인 포함)이 나올 때를 정하고, 동물 소식(animalPack)에 [id, 지난 시간, 방향, 자리 x·z, 크기]를 실어 보낸다.
     친구는 같은 값으로 같은 고래를 그리고, 1.5초 넘게 어긋나면 방장 시간에 맞춘다 */

const V3 = THREE.Vector3;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const hx = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const lr = (a, b, t) => a + (b - a) * t;
function h3(x, y, z) { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
function n3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz), c = (i, j, k) => h3(ix + i, iy + j, iz + k);
  return lr(lr(lr(c(0, 0, 0), c(1, 0, 0), u), lr(c(0, 1, 0), c(1, 1, 0), u), v), lr(lr(c(0, 0, 1), c(1, 0, 1), u), lr(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const inHours = (hours, h) => hours.some(([s, e]) => (h >= s && h < e) || (h + 24 >= s && h + 24 < e));

/* ── 몸 모양 (모형 단위: 몸길이 13, 머리 = +z, 등 = +y) — 몸 위치 KU 마다 반폭 KW · 반높이 KH ── */
const L = 13, KU = [0, .1, .3, .5, .7, .86, .96, 1], KW = [.13, .3, .95, 1.2, 1.15, .95, .62, .3], KH = [.3, .45, 1, 1.12, 1, .8, .52, .25];
const lk = (K, u) => { for (let i = 0; i < KU.length - 1; i++) if (u <= KU[i + 1]) return K[i] + (K[i + 1] - K[i]) * ss(KU[i], KU[i + 1], u); return K[K.length - 1]; };
const zOf = u => -L / 2 + u * L, wOf = u => lk(KW, u), hOf = u => lk(KH, u);
const yc = u => 0.08 * Math.sin(Math.PI * u) - 0.12 * ss(0.8, 1, u), topF = u => 1 - 0.3 * ss(0.82, 1, u);
/* 등뼈: 코끝(HEADZ)에서 꼬리지느러미 끝까지 SPAN 을 NS 마디로 */
const SPAN = 14.8, HEADZ = L / 2 + 0.2, NS = 32, FZ = zOf(0) + 0.12;

function ringGeo(NR, NV, fn) {
  const pos = [], cl = [], idx = [];
  for (let r = 0; r < NR; r++) for (let j = 0; j <= NV; j++) { const o = fn(r, j); pos.push(o[0], o[1], o[2]); cl.push(o[3], o[4], o[5]); }
  for (let r = 0; r < NR - 1; r++) for (let j = 0; j < NV; j++) { const a = r * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  g.computeVertexNormals(); return g;
}
function paint(g, fn) { const p = g.attributes.position, a = []; for (let i = 0; i < p.count; i++) a.push(...fn(p.getX(i), p.getY(i), p.getZ(i))); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; }
/* aFin: 가슴지느러미(±1)만 셰이더가 붙은 자리를 축으로 젓는다. 나머지는 0 */
const finAttr = (g, v) => { g.setAttribute('aFin', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };

/* 몸통 · 가슴지느러미 둘 · 등지느러미 · 꼬리지느러미 · 머리 혹·따개비·눈 */
function makeGeos() {
  const BACK = hx(0x20262c), SIDE = hx(0x363e47), BELLY = hx(0xdde1e4), GRV = hx(0x7a838c), DARK = hx(0x14181c), WHITE = hx(0xeef1f3);
  const PALE = hx(0x9aa2a8), SCAR = hx(0xb9c0c6), BARN = hx(0xc4c8ca);
  /* 몸통: 배 쪽만 둘레 점을 촘촘히(주름 NG 줄 × 5점) 두어 목 주름을 실제 홈으로 판다. 주름은 턱 끝에서 배 가운데까지, 바깥쪽일수록 짧다 */
  const FOLD = hx(0x6f6a6a), NU = 96, NG = 26, GS = 5, NT = 40, BD = 0.25;
  const body = ringGeo(NU + 2, NT + NG * GS, (r, j) => {
    const cap = r === 0 || r === NU + 1, u = r === 0 ? 0 : r === NU + 1 ? 1 : (r - 1) / (NU - 1), z = zOf(u) + (r === 0 ? -0.1 : r === NU + 1 ? 0.2 : 0);
    const inB = j >= NT, a = inB ? Math.PI + BD + (Math.PI - 2 * BD) * (j - NT) / (NG * GS) : -BD + (Math.PI + 2 * BD) * j / NT, s = Math.sin(a), c = Math.cos(a);
    let gv = 0;
    if (inB) {
      const p = (j - NT) / GS, e = Math.abs((j - NT) / (NG * GS) * 2 - 1);
      gv = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * p), 2.2) * ss(0.43 + 0.2 * e * e, 0.53 + 0.2 * e * e, u) * (1 - ss(0.955, 0.985, u)) * (1 - ss(0.93, 1, e));
    }
    const thr = 1 + 0.07 * ss(0.5, 0.72, u) * (1 - ss(0.86, 0.97, u));
    const w = cap ? 0 : wOf(u) * (1 - 0.035 * gv), h = cap ? 0 : hOf(u) * (s < 0 ? lr(0.85, 1.05, ss(0.45, 0.65, u)) * thr : topF(u)) * (1 - 0.06 * gv);
    const x = w * c, y = yc(u) + h * s;
    let cc = mix(BELLY, SIDE, ss(-0.55, -0.1, s + 0.16 * (n3(z * 0.9, c * 2, 5) - 0.5))); cc = mix(cc, BACK, ss(-0.05, 0.5, s));
    const nn = n3(x * 1.3 + 7, y * 1.3, z * 1.3);
    if (s > -0.2) cc = mul(cc, 0.82 + 0.32 * nn); else cc = mix(cc, GRV, 0.45 * ss(0.58, 0.74, n3(x * 1.7 + 2, y * 1.5, z * 1.1)));
    if (u > 0.28 && u < 0.72 && s > -0.55 && s < -0.05 && n3(x * 0.8 + 3, y * 2, z * 0.9) > 0.66) cc = mix(cc, PALE, 0.55);
    if (gv > 0) cc = mix(cc, s < -0.35 ? FOLD : mul(cc, 0.45), 0.8 * gv);
    if (s > 0.2 && nn > 0.55 && Math.abs(Math.sin(z * 2.7 + nn * 9)) < 0.03) cc = mix(cc, SCAR, 0.7);
    if (((u > 0.92 && s < 0.1 && gv < 0.2) || (u > 0.86 && s > 0.6)) && n3(x * 7, y * 7, z * 7) > 0.74) cc = BARN;
    if (u > 0.8 && Math.abs(s + 0.2) < 0.058) cc = DARK;
    return [x, y, z, ...cc];
  });
  finAttr(body, 0);
  /* 가슴지느러미: 몸길이의 1/3 쯤, 아랫면은 희고 윗면은 끝으로 갈수록 희다. 앞 가장자리에 혹과 따개비 */
  const fin = sx => {
    const u0 = 0.66, b = new V3(sx * wOf(u0) * 0.8, yc(u0) - hOf(u0) * 0.5, zOf(u0)), d = new V3(sx, -0.42, -0.6).normalize();
    const C = new V3().crossVectors(d, new V3(0, 1, 0)).normalize(), N = new V3().crossVectors(C, d).normalize(), P = new V3();
    return finAttr(ringGeo(41, 20, (r, j) => {
      const t = r / 40, tip = t > 0.9 ? Math.sqrt(Math.max(0, (1 - t) / 0.1)) : 1, ch = (0.6 - 0.4 * t) * (1 + 0.06 * Math.sin(t * 38)) * tip, th = 0.11 * (1 - 0.55 * t) * tip;
      const a = j / 20 * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      P.copy(b).addScaledVector(d, 4.3 * t).addScaledVector(N, -0.5 * t * t).addScaledVector(C, c * ch).addScaledVector(N, s * th);
      let cc = s < 0 ? WHITE : mix(BACK, WHITE, ss(0.25, 1, t) * 0.75);
      if (c > 0.8 && n3(P.x * 6, P.y * 6, P.z * 6) > 0.66) cc = BARN;
      return [P.x, P.y, P.z, ...cc];
    }), sx);
  };
  /* 등지느러미: 작은 혹 위의 낮은 지느러미 */
  const ds = new THREE.Shape(), dp = [[-0.7, 0], [0, 0.18], [0.3, 0.34], [0.42, 0.3], [0.55, 0.08], [0.6, 0], [0.6, -0.15], [-0.7, -0.15]];
  ds.moveTo(...dp[0]); dp.slice(1).forEach(p => ds.lineTo(...p));
  const dorsal = new THREE.ExtrudeGeometry(ds, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  dorsal.rotateY(Math.PI / 2); dorsal.translate(-0.1, yc(0.33) + hOf(0.33) - 0.04, zOf(0.33)); paint(dorsal, () => BACK); finAttr(dorsal, 0);
  /* 꼬리지느러미: 뒷가장자리가 톱니. 아랫면은 흰 바탕에 검은 무늬와 테두리 */
  const fp = [[0, 0.2], [0.35, 0.05], [0.9, -0.18], [1.5, -0.5], [1.95, -0.85], [2.15, -1.06]];
  for (let i = 0; i <= 16; i++) { const k = i / 16; fp.push([2.02 - 1.86 * k, -1.12 + 0.28 * ss(0, 1, k) - (i % 2 ? 0.06 : 0)]); }
  fp.push([0, -0.78]);
  const fall = [...fp, ...fp.slice(1, -1).reverse().map(([x, v]) => [-x, v])], fs = new THREE.Shape();
  fs.moveTo(...fall[0]); fall.slice(1).forEach(p => fs.lineTo(...p));
  const fluke = new THREE.ExtrudeGeometry(fs, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 });
  fluke.rotateX(Math.PI / 2); fluke.translate(0, 0.07, FZ);
  paint(fluke, (x, y, z) => y > 0 ? mul(BACK, 0.85 + 0.3 * n3(x * 2, z * 2, 3)) : (n3(x * 2.6, z * 2.6, 1) > 0.62 || Math.abs(x) > 1.85 || z < FZ - 0.88 ? mix(WHITE, DARK, 0.78) : WHITE));
  finAttr(fluke, 0);
  /* 머리 위의 혹 · 턱 밑의 따개비 · 눈: 작은 구를 한 지오메트리로 합친다 */
  const kp = [];
  for (const u of [0.84, 0.87, 0.9, 0.93, 0.96, 0.985]) for (const ad of [72, 90, 108]) { const a = ad * Math.PI / 180; kp.push([wOf(u) * Math.cos(a), yc(u) + hOf(u) * Math.sin(a) * topF(u) + 0.01, zOf(u) + rnd(-0.03, 0.03), 0.075, DARK]); }
  for (const u of [0.93, 0.96, 0.985]) for (const ad of [250, 270, 290]) { const a = ad * Math.PI / 180; kp.push([wOf(u) * Math.cos(a), yc(u) + hOf(u) * Math.sin(a) * 1.05 - 0.01, zOf(u), 0.07, BARN]); }
  for (const sx of [-1, 1]) kp.push([sx * wOf(0.83) * Math.cos(0.2) * 0.98, yc(0.83) - hOf(0.83) * Math.sin(0.2) * 1.05 + 0.06, zOf(0.83), 0.085, hx(0x050607)]);
  const sg = new THREE.SphereGeometry(1, 8, 6).toNonIndexed(), sp_ = sg.attributes.position, sn = sg.attributes.normal, P2 = [], N2 = [], C2 = [];
  kp.forEach(([x, y, z, r, c]) => { for (let i = 0; i < sp_.count; i++) { P2.push(x + sp_.getX(i) * r, y + sp_.getY(i) * r, z + sp_.getZ(i) * r); N2.push(sn.getX(i), sn.getY(i), sn.getZ(i)); C2.push(...c); } });
  sg.dispose();
  const knobs = new THREE.BufferGeometry();
  knobs.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); knobs.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); knobs.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3));
  finAttr(knobs, 0);
  return [body, fin(1), fin(-1), dorsal, fluke, knobs];
}

/* ── 셰이더 값: 등뼈 마디 · 지느러미 젓기 · 물속 색 ── */
const WU = {
  uSp: { value: Array.from({ length: NS + 1 }, () => new THREE.Vector4()) }, uSpan: { value: SPAN }, uHead: { value: HEADZ },
  uRoll: { value: 0 },
  uFin: { value: 0 }, uFinP: { value: new THREE.Vector2(wOf(0.66) * 0.8, yc(0.66) - hOf(0.66) * 0.5) },
  uDeep: { value: new THREE.Color() }, uShal: { value: new THREE.Color() }, uAbs: { value: 0.5 }, uWY: { value: 0 },
};
function makeMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.04, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, WU);
    s.vertexShader = 'uniform vec4 uSp[33];uniform float uSpan;uniform float uHead;uniform float uFin;uniform float uRoll;uniform vec2 uFinP;attribute float aFin;varying float vWY;\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 bp=position;vec3 bn=normal;
        if(abs(aFin)>.5){vec2 pv=vec2(aFin*uFinP.x,uFinP.y);vec2 rl=bp.xy-pv;float fa=aFin*uFin;float cf=cos(fa),sf=sin(fa);
          bp.xy=pv+vec2(cf*rl.x-sf*rl.y,sf*rl.x+cf*rl.y);bn.xy=vec2(cf*bn.x-sf*bn.y,sf*bn.x+cf*bn.y);}
        float rc=cos(uRoll),rs=sin(uRoll);
        bp.xy=vec2(rc*bp.x-rs*bp.y,rs*bp.x+rc*bp.y);bn.xy=vec2(rc*bn.x-rs*bn.y,rs*bn.x+rc*bn.y);
        float qq=uHead-bp.z;float ff=clamp(qq/uSpan*32.,0.,31.999);int ii=int(ff);float fr=ff-float(ii);vec4 sa=uSp[ii];vec4 sb=uSp[ii+1];
        float th=mix(sa.z,sb.z,fr);float ct=cos(th),st=sin(th);
        vec3 bpos=vec3(bp.x,mix(sa.y,sb.y,fr)+ct*bp.y,mix(sa.x,sb.x,fr)-st*bp.y);
        vec3 objectNormal=vec3(bn.x,bn.y*ct+bn.z*st,-bn.y*st+bn.z*ct);`)
      .replace('#include <begin_vertex>', 'vec3 transformed=bpos;vWY=(modelMatrix*vec4(bpos,1.)).y;');
    s.fragmentShader = 'uniform vec3 uDeep;uniform vec3 uShal;uniform float uAbs;uniform float uWY;varying float vWY;\n' + s.fragmentShader
      .replace('#include <fog_fragment>', `float wDep=max(0.,uWY-vWY);float wAb=1.-exp(-wDep*uAbs);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uShal,uDeep,clamp(wDep*.12,0.,1.))*.6,wAb);
        #include <fog_fragment>`);
  };
  m.customProgramCacheKey = () => 'whale';
  m.userData.shared = true;
  return m;
}

/* ── 물길: 옆에서 본 [앞, 높이] (모형 단위) ──
   N 평소: 떠오름 → 숨 세 번 → 수면에서 머리부터 기울며 꼬리 들고 잠수
   A 브리칭 앞: 떠오름 → 숨 한 번 → 깊이 잠수 (몸이 다 가려진 깊은 곳에서 솟구치는 자세로 넘어간다)
   B 브리칭 뒤: 물속에서 헤엄쳐 나가 떠오름 → 숨 한 번 → 잠수
   잠수는 N·B 의 DE 지점에서 시작한다. 물길은 수면에 그대로 있고, 몸의 기울기(lean)만 더한다 */
const PATH_N = [[-30, -11], [-22, -6], [-15, -2.4], [-10, -0.72], [-3, -0.62], [2, -1.2], [7, -3], [13, -3.2], [18, -1.4], [22, -0.72],
  [29, -0.6], [33, -1.1], [38, -2.8], [43, -2.9], [47, -1.3], [51, -0.75], [57, -0.5], [63, -0.4], [70, -0.4], [92, -0.4]];
const PATH_A = [[-30, -11], [-22, -6], [-15, -2.4], [-10, -0.72], [-3, -0.62], [2, -1.2], [7, -3.2], [12, -6.5], [17, -11], [22, -17], [26, -24]];
const PATH_B = [[0, -4.2], [12, -4.2], [24, -4.1], [34, -3.9], [40, -3.2], [45, -1.7], [49, -0.75], [55, -0.5], [61, -0.4], [68, -0.4], [90, -0.4]];
/* at(거리) = 그 자리 · tang(거리) = 기울기 · knot(i) = i 번째 점까지의 거리 · reach(h) = 앞으로 h 에 닿는 거리. 양끝 밖은 곧게 늘린다 */
function route(P) {
  const pt = [], len = [0], o1 = { h: 0, y: 0 }, o2 = { h: 0, y: 0 };
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 40; k++) {
      const u = k / 40, u2 = u * u, u3 = u2 * u;
      const f = c => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3);
      pt.push([f(0), f(1)]);
    }
  }
  pt.push(P[P.length - 1]);
  for (let i = 1; i < pt.length; i++) len.push(len[i - 1] + Math.hypot(pt[i][0] - pt[i - 1][0], pt[i][1] - pt[i - 1][1]));
  const n = pt.length;
  const at = (d, o) => {
    let lo = 0, hi = n - 1;
    if (d <= 0) hi = 1; else if (d >= len[n - 1]) lo = n - 2;
    else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= d) lo = m; else hi = m; }
    const t = (d - len[lo]) / (len[hi] - len[lo]);
    o.h = lr(pt[lo][0], pt[hi][0], t); o.y = lr(pt[lo][1], pt[hi][1], t); return o;
  };
  return { at, tang: d => { at(d - 0.4, o1); at(d + 0.4, o2); return Math.atan2(o2.y - o1.y, o2.h - o1.h); },
    knot: i => len[Math.min(n - 1, i * 40)], reach: h => len[pt.findIndex(p => p[0] >= h)] };
}
const RN = route(PATH_N), RA = route(PATH_A), RB = route(PATH_B), DEN = RN.knot(17), DEB = RB.knot(8);
const DQ = SPAN / NS, QM = 15 * DQ;   // 마디 간격 · 몸 가운데(15번 마디)
const SPv = new Float32Array((NS + 1) * 4), bh = new Float32Array(NS + 1), by = new Float32Array(NS + 1), ba = new Float32Array(NS + 1), AN = { h: 0, y: 0, q: 0 };

/* 지금 상태 · 다음에 나올 때까지 남은 초(next)
   kind: 0 평소 · 1 브리칭 / u: 떨어진 순간부터의 시간(브리칭이 아니면 −99) / slow: 브리칭 동안 물보라도 같은 빠르기로 / mute: 솟구치는 동안에는 숨·등지느러미 물결을 내지 않는다 */
const Wh = { on: false, active: false, id: 0, kind: 0, t: 0, dur: 0, S: 2.3, tf: 1.5, sgn: 1, cx: 0, cz: -80, next: 60,
  cool: 0, blow: null, first: true, pBH: 0, pDor: 0, pFl: 0, pU: -99, rig: false, u: -99, slow: 1, mute: false, roll: 0 };

/* 등뼈 세우기: 마디 기울기(ba)를 이어 붙여 자리(bh·by)를 만든다 → 몸길이가 늘 같고 꺾이지 않는다. 머리에서 q0 떨어진 점이 (ah, ay) 에 온다 */
function build(q0, ah, ay) {
  bh[0] = by[0] = 0;
  for (let k = 1; k <= NS; k++) { const a = (ba[k] + ba[k - 1]) / 2; bh[k] = bh[k - 1] - Math.cos(a) * DQ; by[k] = by[k - 1] - Math.sin(a) * DQ; }
  const f = clamp(q0 / DQ, 0, NS - 0.001), i = f | 0, fr = f - i, ox = ah - lr(bh[i], bh[i + 1], fr), oy = ay - lr(by[i], by[i + 1], fr);
  for (let k = 0; k <= NS; k++) { bh[k] += ox; by[k] += oy; }
}
/* 꼬리 차기: 꼬리 쪽일수록 크게, 물결이 뒤로 흐른다 */
const wave = (q, A, ph) => A * Math.pow(ss(2.5, SPAN, q), 1.4) * Math.cos(ph - 2 * Math.PI * q / 16);
/* 헤엄: 머리가 물길 R 위 dH 에. 잠수 지점 de 를 p 만큼 지나면 머리부터 기울고, 뒤쪽은 lag 만큼 늦게 따라 기운다.
   몸이 절반 넘게 잠기면 lag 가 줄어 꼬리가 들리고, 수면을 지나는 점은 de 에 머문다 → 같은 자리로 미끄러져 들어간다. 기준점은 AN 에 */
const lean = p => -74 * Math.PI / 180 * ss(-2, 9, p);
function swim(R, de, dH, ta) {
  const p = dH - de, lag = lr(0.6, 0.26, ss(5, 10.5, p)), amp = 0.1 * lr(1, 0.15, ss(-1, 6, p)), ph = ta * 2 * Math.PI / 4.2;
  Wh.rig = p > 0;
  for (let k = 0; k <= NS; k++) { const q = k * DQ; ba[k] = R.tang(dH - q) + lean(p - lag * q) + wave(q, amp, ph); }
  AN.q = lr(QM, clamp(p, 0, SPAN), ss(-5, -2.2, p));
  if (p > SPAN) { R.at(de, AN); AN.h += Math.cos(ba[NS]) * (p - SPAN); AN.y += Math.sin(ba[NS]) * (p - SPAN); } else R.at(dH - AN.q, AN);
}

/* ── 브리칭 ── 시간 t(초, 30m 고래 기준)는 정점이 0. TB 전에는 일정하게 솟고, 그 뒤 포물선, TL 에 물에 닿는다.
   UB: 떨어진 뒤 이 시각에 물길 B 의 앞 41 에 이어 붙인다 · HB: 솟구치는 자리(앞) */
const BR = WHALE.breach, TF = Math.sqrt(2.3), GR = 9.8, Y1 = -2, VH = 3.6, UB = 1.7, HB = 20;
const TB = Math.sqrt(2 * (BR.high - Y1) / GR), TL = Math.sqrt(2 * Math.max(0.6, BR.high - 1) / GR), T0 = -TB - 2.3;
const rateAt = t => lr(BR.rate, 1, ss(TL + 1, TL + 3, t));
/* 흐른 시간 → t. 솟구치는 동안 BR.rate 배로 흐르다가 떨어진 뒤 제 속도로 돌아온다 (멀티에서 같은 시각이면 같은 자세가 되게 표로 굽는다) */
const BT = [T0]; while (BT[BT.length - 1] < TL + 3) { const t = BT[BT.length - 1]; BT.push(t + 0.02 * rateAt(t)); }
const btOf = e => { const f = e / 0.02, n = BT.length - 1; if (f >= n) return BT[n] + e - n * 0.02; const i = f | 0; return lr(BT[i], BT[i + 1], f - i); };
const BP = { h: 0, y: 0, pitch: 0, bend: 0, fin: 0 };
function rise(t) {
  const u = t - TL;
  let y, h;
  if (t < -TB) y = Y1 + GR * TB * (t + TB); else if (u < 0) y = BR.high - 0.5 * GR * t * t;
  else y = BR.high - 0.5 * GR * TL * TL - GR * TL * 0.4 * (1 - Math.exp(-u / 0.4)) - 3 * ss(0.5, 2.6, u);
  if (u < 0) h = VH * t; else h = VH * TL + 3 * u + 0.48 * (1 - Math.exp(-u / 0.8));
  BP.h = HB + h / 2.3; BP.y = y / 2.3;
  BP.pitch = lr(1.16, 0.1, Math.pow(ss(-1.15, TL + 0.15, t), 1.15)) - 0.3 * ss(TL, TL + 1.4, t);
  BP.bend = 0.28 * ss(-TB - 1, -0.5, t) * (1 - ss(TL - 0.5, TL + 0.3, t)) - 0.34 * ss(TL + 0.05, TL + 0.9, t) * (1 - ss(TL + 1.6, TL + 3, t));
  BP.fin = u < 0 ? lr(-0.35, 0.75, ss(-TB - 0.3, 0.1, t)) : lr(lr(0.75, -0.3, ss(0.1, 1.6, u)), 0.16 * Math.sin(t * 0.6), ss(2.4, 4, u));
  /* 배가 캠프 쪽으로 보이게 돌고, 떨어진 뒤 같은 쪽으로 마저 돌아 등이 위로 온다 */
  Wh.roll = u > 2.7 ? 0 : -Wh.sgn * Math.PI / 180 * (BR.roll * ss(-TB - 0.5, TL + 0.1, t) + (360 - BR.roll) * ss(TL - 0.2, TL + 2.7, t));
}
const rodA = (q, u) => BP.pitch + BP.bend * (QM - q) / SPAN * 2 + (u > 0 ? wave(q, 0.2 * ss(0.3, 1.4, u), u * 2 * Math.PI / 3) : 0);
const DREF = RB.reach(41);
rise(TL + UB); for (let k = 0; k <= NS; k++) ba[k] = rodA(k * DQ, UB); build(QM, BP.h, BP.y);
const OFF = 41 - bh[0]; Wh.roll = 0;
function breach(e, ta) {
  const t = btOf(e), u = t - TL, w = ss(0.6, 2.8, u);
  rise(t); Wh.u = u; Wh.slow = rateAt(t); Wh.mute = u < 3; Wh.rig = false;
  if (w <= 0) { for (let k = 0; k <= NS; k++) ba[k] = rodA(k * DQ, u); build(QM, BP.h, BP.y); return; }
  swim(RB, DEB, DREF + WHALE.speed * (u - UB) / TF, ta);
  if (w < 1) for (let k = 0; k <= NS; k++) ba[k] = lr(rodA(k * DQ, u), ba[k], w);
  build(AN.q, lr(BP.h, AN.h - OFF, w), lr(BP.y, AN.y, w));
}
/* 한 번 나타나는 길이(모형 시간, 초): 꼬리까지 다 들어가고 조금 뒤까지. AE = 앞 물길(A)에서 솟구치기로 넘어가는 거리 */
const HC = 26, AE = RA.knot(5) + SPAN + 7, TMN = (DEN + SPAN + 6) / WHALE.speed + 2;
const TMB = AE / WHALE.speed + ((BT.length - 1) * 0.02 + TL + UB + (DEB + SPAN + 6 - DREF) * TF / WHALE.speed - BT[BT.length - 1]) / TF + 2;

/* 지금 시각(모형 시간 ta)의 자세를 잡아 셰이더로 넘긴다 */
function pose(ta) {
  const d = WHALE.speed * ta;
  Wh.u = -99; Wh.slow = 1; Wh.mute = false; Wh.roll = 0; BP.fin = 0.16 * Math.sin(ta * 0.9) + 0.05 * Math.sin(ta * 2.3);
  if (Wh.kind && d >= AE) breach((ta - AE / WHALE.speed) * TF, ta);
  else { if (Wh.kind) swim(RA, 1e9, d, ta); else swim(RN, DEN, d, ta); build(AN.q, AN.h, AN.y); }
  for (let k = 0; k <= NS; k++) { const i = k * 4; SPv[i] = bh[k]; SPv[i + 1] = by[k]; SPv[i + 2] = ba[k]; WU.uSp.value[k].set(bh[k], by[k], ba[k], 0); }
  WU.uFin.value = BP.fin; WU.uRoll.value = Wh.roll;
}
/* 셰이더와 같은 계산: 모형 자리 (x, y, z) → root 기준 자리 */
function mapLocal(x, y, z, o) {
  const rc = Math.cos(Wh.roll), rs = Math.sin(Wh.roll), xr = rc * x - rs * y, yr = rs * x + rc * y;
  const q = HEADZ - z, f = Math.min(31.999, Math.max(0, q / SPAN * 32)), i = f | 0, fr = f - i, a = i * 4, b = a + 4;
  const th = SPv[a + 2] + (SPv[b + 2] - SPv[a + 2]) * fr, h = SPv[a] + (SPv[b] - SPv[a]) * fr, yy = SPv[a + 1] + (SPv[b + 1] - SPv[a + 1]) * fr;
  return o.set(xr, yy + Math.cos(th) * yr, h - Math.sin(th) * yr);
}
/* 몸의 몇 군데: 숨구멍 · 등지느러미 · 꼬리지느러미(양끝·가운데·사이) · 사진 판정점 */
const BH = [0, yc(0.86) + hOf(0.86) * topF(0.86) + 0.05, zOf(0.86)], DOR = [0, yc(0.33) + hOf(0.33) + 0.25, zOf(0.33)];
const FLK = [[2.1, 0.07, FZ - 1.06], [-2.1, 0.07, FZ - 1.06], [0, 0.07, FZ - 0.8], [1.05, 0.07, FZ - 1.08], [-1.05, 0.07, FZ - 1.08]];
const SHOT = [BH, DOR, [0, hOf(0.5) * 0.9, zOf(0.5)], FLK[2]];

/* ── 물보라 입자: 0 물안개 · 1 물기둥 · 2 물방울 · 3 수면 거품 (모두 월드 좌표) ── */
const NP = 7500, pp = new Float32Array(NP * 3), pv = new Float32Array(NP * 3), age = new Float32Array(NP).fill(1), life = new Float32Array(NP);
const psz = new Float32Array(NP), s0a = new Float32Array(NP), s1a = new Float32Array(NP), typ = new Float32Array(NP), drg = new Float32Array(NP), grv = new Float32Array(NP);
const WK = [1, 0.5, 0.2, 0.15], WIND = [1.1, 0.3];
const PU = { uScale: { value: 500 }, uCol: { value: new THREE.Color(0xffffff) } };
let pi = 0, alive = 0;
function sp(t, x, y, z, vx, vy, vz, lf, a, b, dg, gv) {
  const i = pi; pi = (pi + 1) % NP;
  pp[i * 3] = x; pp[i * 3 + 1] = y; pp[i * 3 + 2] = z; pv[i * 3] = vx; pv[i * 3 + 1] = vy; pv[i * 3 + 2] = vz;
  age[i] = 0; life[i] = lf; s0a[i] = a; s1a[i] = b; psz[i] = a; typ[i] = t; drg[i] = dg; grv[i] = gv; alive = 1;
}

/* ── 모형·재질·물보라: 처음 한 번만 만들고 씬마다 다시 붙인다 (userData.shared — scene.js 정리에서 빠진다) ── */
let K = null;
function assets() {
  if (K) return K;
  WU.uWY.value = WATER_Y;
  const M = makeMat(), root = new THREE.Group(); root.visible = false;
  makeGeos().forEach(g => { g.userData.shared = true; const m = new THREE.Mesh(g, M); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; root.add(m); });
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('aAge', new THREE.BufferAttribute(age, 1));
  pg.setAttribute('aSize', new THREE.BufferAttribute(psz, 1)); pg.setAttribute('aT', new THREE.BufferAttribute(typ, 1));
  pg.userData.shared = true;
  const pm = new THREE.ShaderMaterial({
    uniforms: PU, transparent: true, depthWrite: false,
    vertexShader: `attribute float aAge;attribute float aSize;attribute float aT;uniform float uScale;varying float vA;varying float vT;
      void main(){vA=aAge;vT=aT;vec4 mv=modelViewMatrix*vec4(position,1.);float mn=aT>1.5&&aT<2.5?1.8:(aT>2.5?1.2:0.);
        gl_PointSize=aAge>=1.?0.:clamp(aSize*uScale/max(-mv.z,.1),mn,900.);gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `uniform vec3 uCol;varying float vA;varying float vT;
      void main(){if(vA>=1.)discard;float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float a;vec3 c=uCol;
        if(vT<.5)a=(1.-smoothstep(0.,1.,d))*pow(1.-vA,1.3)*.22;
        else if(vT<1.5)a=(1.-smoothstep(.25,1.,d))*pow(1.-vA,2.)*.85;
        else if(vT<2.5){a=(1.-smoothstep(.55,1.,d))*(1.-vA)*.95;c=min(uCol*1.15,vec3(1.));}
        else{a=(1.-smoothstep(.2,1.,d))*pow(1.-vA,1.5)*.5;c=uCol*vec3(.94,.98,1.);}
        gl_FragColor=vec4(c,a);}`,
  });
  pm.userData.shared = true;
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; pts.renderOrder = 3; pts.userData.noAO = true; pts.userData.noRefl = true;
  /* 물결 고리 7 개 + 매끈한 물자국 2 개 */
  const rg = new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2), cg = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  rg.userData.shared = cg.userData.shared = true;
  const rings = [];
  for (let i = 0; i < 9; i++) {
    const slick = i >= 7, mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    mat.userData.shared = true;
    const m = new THREE.Mesh(slick ? cg : rg, mat); m.renderOrder = 2; m.visible = false; m.userData.noAO = true; m.userData.noRefl = true;
    rings.push({ m, t: 9, life: 1, s: 1, slick });
  }
  return K = { root, pg, pts, rings };
}
function ring(x, z, s, slick) {
  const pool = K.rings.filter(r => r.slick === !!slick), r = pool.find(o => o.t >= 1) || pool[0];
  r.t = 0; r.life = (slick ? 8 : 2.6) * Math.sqrt(Wh.S / 2.3); r.s = s; r.m.position.set(x, WATER_Y + 0.25, z); r.m.visible = true;
}

/* 모형 자리 → 월드 자리 */
const _a = new V3(), _b = new V3(), _dir = new V3();
const wpt = (l, o) => { mapLocal(l[0], l[1], l[2], o); return K.root.localToWorld(o); };

/* ── 나타나기·사라지기 ──
   p = { id, sgn: 헤엄 방향(±1 — 왼쪽·오른쪽으로, 조금씩 멀어지며), cx·cz: 물길 가운데 자리, S: 몸 배율 }, t0 = 이미 지난 초 (친구가 중간에 받을 때) */
function begin(p, t0) {
  const k = assets();
  Object.assign(Wh, { active: true, id: p.id, kind: p.kind ? 1 : 0, sgn: p.sgn, cx: p.cx, cz: p.cz, S: p.S, t: Math.max(0, t0 || 0), blow: null, cool: 0, first: true });
  Wh.tf = Math.sqrt(Wh.S); Wh.dur = (Wh.kind ? TMB : TMN) * Wh.tf;
  const hd = Wh.sgn > 0 ? Math.PI / 2 + 0.3 : -(Math.PI / 2 + 0.3);
  _dir.set(Math.sin(hd), 0, Math.cos(hd));
  k.root.rotation.set(0, hd, 0); k.root.scale.setScalar(Wh.S);
  k.root.position.set(Wh.cx, WATER_Y, Wh.cz).addScaledVector(_dir, -HC * Wh.S);
  k.root.updateMatrixWorld(true); k.root.visible = true;
}
function end() { Wh.active = false; Wh.blow = null; Wh.slow = 1; if (K) K.root.visible = false; }
/* kind 를 주면 그대로(1 = 브리칭), 안 주면 WHALE.breach.chance 로 뽑는다 */
function startRandom(kind) {
  const C = WHALE; Wh.id = Wh.id % 9999 + 1;
  begin({ id: Wh.id, kind: kind === undefined ? (Math.random() < C.breach.chance ? 1 : 0) : kind, sgn: Math.random() < 0.5 ? -1 : 1,
    cx: rnd(-C.spread, C.spread), cz: -rnd(C.dist[0], C.dist[1]), S: rnd(C.size[0], C.size[1]) / L }, 0);
}

/* ── 브리칭 물보라: 솟는 동안 몸에서 쏟아지는 물, 떨어질 때 양옆으로 튀는 물과 물안개, 조금 뒤 가운데서 되솟는 물 ── */
const _s = new V3(), many = x => Math.floor(x) + (Math.random() < x % 1 ? 1 : 0);
const onB = (k, lat) => K.root.localToWorld(_s.set(lat / 2.3, by[k], bh[k]));
function breachFx(dt) {
  const u = Wh.u, Sf = Wh.S / 2.3, vs = Math.sqrt(Sf), wy = WATER_Y, fx_ = _dir.x, fz = _dir.z, sx = _dir.z, sz = -_dir.x, side = () => Math.random() < 0.5 ? -1 : 1;
  if (u < 0) {
    let c = -1; for (let k = 0; k < NS; k++) if (by[k] > 0 && by[k + 1] <= 0) { c = k; break; }
    if (c < 0) return;
    for (let n = many(dt * 420); n--;) { const a = rnd(0, 6.28), r = rnd(2, 4.2) * Sf, ca = Math.cos(a), sa = Math.sin(a); onB(c, 0); sp(1, _s.x + ca * r, wy + 0.1, _s.z + sa * r, ca * rnd(1, 4) * vs, rnd(3, 8.5) * vs, sa * rnd(1, 4) * vs, rnd(0.9, 1.6) * vs, 0.5 * Sf, 1.5 * Sf, 0.5, 9.8); }
    for (let n = many(dt * 90); n--;) { const a = rnd(0, 6.28), r = rnd(2, 6) * Sf, ca = Math.cos(a), sa = Math.sin(a); onB(c, 0); sp(3, _s.x + ca * r, wy + 0.12, _s.z + sa * r, ca * 1.2, 0, sa * 1.2, rnd(4, 7), 1.2 * Sf, 4 * Sf, 0.4, 0); }
    for (let n = many(dt * 900); n--;) { const k = (Math.random() * (c + 1)) | 0, uu = clamp((HEADZ - k * DQ + L / 2) / L, 0, 1); onB(k, rnd(-1, 1) * wOf(uu) * 2.3); sp(2, _s.x, _s.y + rnd(-1.5, 1.5) * Sf, _s.z, (rnd(-1, 1) + fx_ * 2) * vs, rnd(-1, 2.5) * vs, rnd(-1, 1) * vs, rnd(1, 2) * vs, 0.13 * Sf, 0.1 * Sf, 0.1, 9.8); }
    return;
  }
  if (Wh.pU < 0) { onB(14, 0); whaleSound('splash', _s.x, wy, _s.z, 1); ring(_s.x, _s.z, 11 * Sf, false); ring(_s.x, _s.z, 9 * Sf, true); }
  if (u < 0.45) {
    const e = 1 - u / 0.55, pw = (0.75 + 0.05 * BR.high) * vs;
    for (let n = many(dt * 4600 * e); n--;) { const k = 2 + ((Math.random() * (NS - 8)) | 0), d = side(), o = rnd(3, 11) * pw; onB(k, d * rnd(1.8, 3.4)); sp(1, _s.x, wy + 0.2, _s.z, sx * d * o + fx_ * rnd(0, 5), rnd(5, 17) * pw * (1 - 0.35 * Math.abs(k - 12) / 14), sz * d * o + fz * rnd(0, 5), rnd(1.6, 2.8) * vs, 0.7 * Sf, 2.6 * Sf, 0.45, 9.8); }
    for (let n = many(dt * 2600 * e); n--;) { const k = 2 + ((Math.random() * (NS - 8)) | 0), d = side(), o = rnd(4, 15) * pw; onB(k, d * rnd(1.8, 3.6)); sp(2, _s.x, wy + 0.3, _s.z, sx * d * o + fx_ * rnd(-1, 4), rnd(7, 21) * pw, sz * d * o + fz * rnd(-1, 4), rnd(2, 3.4) * vs, 0.17 * Sf, 0.14 * Sf, 0.12, 9.8); }
    for (let n = many(dt * 420); n--;) { onB((Math.random() * NS) | 0, rnd(-7, 7)); sp(0, _s.x, wy + rnd(1, 8) * Sf, _s.z, rnd(-1.5, 1.5), rnd(0.5, 3), rnd(-1.5, 1.5), rnd(3, 5.5) * vs, 3 * Sf, 10 * Sf, 0.5, 0.35); }
  }
  if (u < 2.8) for (let n = many(dt * 260); n--;) { onB((Math.random() * NS) | 0, rnd(-1, 1) * (4 + u * 3)); sp(3, _s.x - fx_ * u * 1.6 * Sf, wy + 0.12, _s.z - fz * u * 1.6 * Sf, rnd(-1, 1), 0, rnd(-1, 1), rnd(5, 9) * vs, 1.8 * Sf, 6 * Sf, 0.4, 0); }
  if (u > 0.7 && u < 1.1) for (let n = many(dt * 1000); n--;) { onB(13 + ((Math.random() * 7) | 0), rnd(-1.5, 1.5)); sp(1, _s.x, wy + 0.2, _s.z, rnd(-2, 2) * vs, rnd(5, 11) * vs, rnd(-2, 2) * vs, rnd(1.2, 2) * vs, 0.6 * Sf, 2 * Sf, 0.5, 9.8); }
}

/* ── 한 프레임: 등뼈를 맞추고, 숨·거품·물방울·물결을 일으킨다 ── */
function step(dt) {
  const S = Wh.S, Sf = S / 2.3, vs = Math.sqrt(Sf), ta = Wh.t / Wh.tf, wy = WATER_Y;
  pose(ta);
  if (dt <= 0) return;
  dt *= Wh.slow;
  const B = wpt(BH, _b), bhy = B.y - wy;
  if (Wh.first) { Wh.first = false; Wh.pBH = bhy; Wh.pDor = wpt(DOR, _a).y - wy; Wh.pFl = wpt(FLK[2], _a).y - wy; Wh.pU = Wh.u; return; }
  if (Wh.u > -90) breachFx(dt);
  Wh.pU = Wh.u;
  /* 숨: 숨구멍이 수면을 뚫는 순간 물결 고리, 0.3초 뒤 물기둥 */
  Wh.cool -= dt;
  if (Wh.pBH < 0 && bhy >= 0 && Wh.cool <= 0 && !Wh.rig && !Wh.mute) { Wh.blow = { t: -0.3 * vs, snd: false }; Wh.cool = 6 * vs; ring(B.x, B.z, 4 * Sf, false); }
  Wh.pBH = bhy;
  const bl = Wh.blow;
  if (bl) {
    bl.t += dt; const bt = bl.t;
    if (bt >= 0 && !bl.snd) {
      bl.snd = true; whaleSound('blow', B.x, B.y, B.z, 1);
      for (let i = 0; i < 40; i++) sp(3, B.x + rnd(-1, 1) * Sf, wy + 0.12, B.z + rnd(-1, 1) * Sf, rnd(-0.8, 0.8), 0, rnd(-0.8, 0.8), rnd(3, 5), 0.6 * Sf, 2.4 * Sf, 0.6, 0);
    }
    if (bt >= 0 && bt < 0.5) {
      const n = Math.round(dt * 900), m = Math.round(dt * 420);
      for (let i = 0; i < n; i++) sp(1, B.x + rnd(-0.15, 0.15) * Sf, B.y, B.z + rnd(-0.15, 0.15) * Sf, rnd(-0.9, 0.9) * vs, rnd(19, 24) * vs, rnd(-0.9, 0.9) * vs, rnd(1.1, 1.7) * vs, 0.35 * Sf, 1.6 * Sf, 0.9 / vs, 9.8);
      for (let i = 0; i < m; i++) sp(2, B.x, B.y, B.z, rnd(-3, 3) * vs, rnd(7, 17) * vs, rnd(-3, 3) * vs, 2.4 * vs, 0.07 * Sf, 0.07 * Sf, 0.15, 9.8);
    }
    if (bt >= 0.1 && bt < 1.4) {
      const hc = Math.min(1, bt) * WHALE.spout * Sf, m = Math.round(dt * 170);
      for (let i = 0; i < m; i++) sp(0, B.x + rnd(-0.4, 0.4) * Sf, B.y + rnd(0.15, 1) * hc, B.z + rnd(-0.4, 0.4) * Sf, rnd(-0.6, 0.6) * vs, rnd(0.2, 1.4) * vs, rnd(-0.6, 0.6) * vs, rnd(3, 4.5) * vs, 1.2 * Sf, 5.5 * Sf, 0.4, 0.15);
    }
    if (bt > 1.5) Wh.blow = null;
  }
  /* 등이 수면을 가르는 마디마다 양옆에 하얀 거품 */
  for (let k = 0; k <= 30; k++) {
    const q = k * SPAN / NS, u = (HEADZ - q + L / 2) / L; if (u < 0 || u > 1) continue;
    const sy = SPv[k * 4 + 1], top = sy + hOf(u) * topF(u) * Math.cos(SPv[k * 4 + 2]);
    if (top > -0.2 && sy < 0.35 && Math.random() < dt * 7) {
      const lat = (Math.random() < 0.5 ? -1 : 1) * wOf(u) * rnd(0.7, 1.25);
      K.root.localToWorld(_a.set(lat, 0, SPv[k * 4]));
      sp(3, _a.x, wy + 0.12, _a.z, rnd(-0.3, 0.3), 0, rnd(-0.3, 0.3), rnd(3, 5) * vs, 0.5 * Sf, 2.2 * Sf, 0.5, 0);
    }
  }
  /* 꼬리를 든 동안 쏟아지는 물 */
  for (const f of FLK) {
    wpt(f, _a); if (_a.y - wy <= 0.25 * S) continue;
    if (Math.random() < dt * 90) sp(2, _a.x + rnd(-0.2, 0.2) * Sf, _a.y, _a.z + rnd(-0.2, 0.2) * Sf, rnd(-0.4, 0.4), rnd(-1.5, 0.3), rnd(-0.4, 0.4), 2.2, 0.06 * Sf, 0.06 * Sf, 0.1, 9.8);
    if (Math.random() < dt * 6) sp(0, _a.x, _a.y, _a.z, rnd(-0.3, 0.3), rnd(-0.4, 0.2), rnd(-0.3, 0.3), 2.5, 0.6 * Sf, 2 * Sf, 0.5, 0.2);
  }
  /* 등지느러미가 물에 잠기는 자리의 물결 */
  const dy = wpt(DOR, _a).y - wy;
  if (Wh.pDor > 0 && dy <= 0 && !Wh.mute) ring(_a.x, _a.z, 3 * Sf, false);
  Wh.pDor = dy;
  /* 꼬리가 물에 들어가는 순간: 큰 물결 · 매끈한 물자국 · 물보라 · 소리 */
  const fc = wpt(FLK[2], _a), fy = fc.y - wy;
  if (Wh.rig && Wh.pFl > 0.2 * S && fy <= 0.2 * S) {
    ring(fc.x, fc.z, 6 * Sf, false); ring(fc.x, fc.z, 5 * Sf, true); whaleSound('splash', fc.x, wy, fc.z, 1);
    for (let i = 0; i < 80; i++) sp(2, fc.x + rnd(-1.5, 1.5) * Sf, wy + 0.2, fc.z + rnd(-1.5, 1.5) * Sf, rnd(-2, 2) * vs, rnd(3, 7) * vs, rnd(-2, 2) * vs, 2, 0.07 * Sf, 0.07 * Sf, 0.15, 9.8);
    for (let i = 0; i < 40; i++) sp(3, fc.x + rnd(-2, 2) * Sf, wy + 0.12, fc.z + rnd(-2, 2) * Sf, rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5), rnd(4, 6), 0.8 * Sf, 3 * Sf, 0.5, 0);
  }
  Wh.pFl = fy;
}
/* 입자·물결 움직이기 (고래가 사라진 뒤에도 남은 물보라는 끝까지 흩어진다) */
function fx(dt) {
  if (dt > 0 && alive) {
    let n = 0;
    for (let i = 0; i < NP; i++) {
      if (age[i] >= 1) continue;
      age[i] = Math.min(1, age[i] + dt / life[i]);
      const dr = Math.exp(-drg[i] * dt), ty = typ[i], wk = WK[ty];
      pv[i * 3 + 1] -= grv[i] * dt; pv[i * 3] *= dr; pv[i * 3 + 1] *= dr; pv[i * 3 + 2] *= dr;
      pp[i * 3] += (pv[i * 3] + WIND[0] * wk) * dt; pp[i * 3 + 1] += pv[i * 3 + 1] * dt; pp[i * 3 + 2] += (pv[i * 3 + 2] + WIND[1] * wk) * dt;
      if (ty === 2 && pp[i * 3 + 1] < WATER_Y) age[i] = 1;
      psz[i] = s0a[i] + (s1a[i] - s0a[i]) * Math.sqrt(age[i]);
      if (age[i] < 1) n++;
    }
    const at = K.pg.attributes; at.position.needsUpdate = at.aAge.needsUpdate = at.aSize.needsUpdate = at.aT.needsUpdate = true;
    alive = n;
  }
  for (const r of K.rings) {
    if (r.t >= 1) { r.m.visible = false; continue; }
    r.t += dt / r.life; const u = Math.min(1, r.t), e = 1 - Math.pow(1 - u, 3);
    r.m.scale.setScalar(r.slick ? r.s * (0.7 + 0.4 * e) : r.s * (0.3 + 1.2 * e)); r.m.material.opacity = (r.slick ? 0.3 : 0.5) * Math.pow(1 - u, 1.5);
  }
}
/* 시간대에 맞춘 물속 색·물보라 밝기 (밤에 물보라가 혼자 빛나지 않게 — snowman.js 의 눈가루와 같은 식) */
function tint() {
  const W = ctx.W, w = W.cfg.water;
  WU.uDeep.value.set(w.deep).multiplyScalar(W.tm.waterMul); WU.uShal.value.set(w.shallow).multiplyScalar(W.tm.waterMul);
  const lv = clamp(0.25 + 0.15 * W.hemi.intensity + 0.12 * W.sun.intensity, 0.2, 1);
  PU.uCol.value.setScalar(lv); K.rings.forEach(r => r.m.material.color.setScalar(lv * (r.slick ? 0.85 : 1)));
  PU.uScale.value = ctx.renderer.domElement.height / (2 * Math.tan(ctx.camera.fov * Math.PI / 360));
}

/* ══ 밖에서 부르는 것 ══ */
/* 씬마다 (scene.js, 동물 다음): 해변이면 고래·물보라를 씬에 붙이고 다음에 나올 때를 정한다 */
export function buildWhale(cfg) {
  Wh.on = false; Wh.active = false;
  if (cfg.key !== 'beach' || !cfg.water) return;
  const k = assets(), sc = ctx.scene;
  sc.add(k.root, k.pts); k.rings.forEach(r => sc.add(r.m));
  Wh.on = true; resetWhale();
}
/* 출발·메뉴로·잠들 때 (life.js): 고래와 물보라를 치우고 다음에 나올 때를 새로 정한다 */
export function resetWhale() {
  end(); age.fill(1); alive = 0;
  if (K) { K.pg.attributes.aAge.needsUpdate = true; K.rings.forEach(r => { r.t = 9; r.m.visible = false; }); }
  Wh.next = rnd(WHALE.first[0], WHALE.first[1]); Wh.id = 0;
}
/* 매 프레임 (main.js). 1인은 멈춘 동안 dt 0 */
export function updateWhale(dt) {
  if (!Wh.on || !ctx.running) return;
  const C = ANIMALS.whale;
  /* 나올 때 정하기: 1인·방장만. 잠자는 동안·꿈속에서는 나오지 않는다 */
  if (session.mode !== 'guest' && dt > 0 && !Wh.active && state.mode !== 'sleep' && !dreamOn()) {
    Wh.next -= dt;
    if (Wh.next <= 0) { Wh.next = rnd(C.every[0], C.every[1]); if (inHours(C.hours, state.clock * 24)) startRandom(); }
  }
  tint();
  if (Wh.active) { Wh.t += dt; if (Wh.t >= Wh.dur) end(); else step(dt); }
  fx(dt * Wh.slow);
}
/* 사진 (animals.js animalsInView): 수면 위로 나온 몸이 프레임 안에 충분히 크게 잡혔으면 { s, c, x, y }, 아니면 null.
   s: 도감 사진을 고르는 점수 = 크기 × 장면 점수 · c: 카드에서 잘라 낼 기준 크기 · x·y: 프레임 안에서 가운데로 둘 자리 0..1 (왼쪽 위가 0)
   POSE: [장면 점수, 자르는 크기 배율] — 솟구칠 때 > 꼬리 들 때 > 물기둥 > 등 */
const _pv = new V3(), POSE = { breach: [6, 0.9], fluke: [3, 0.7], spout: [1, 1], back: [0.5, 0.7] };
export function whaleInView(cam, rect) {
  if (!Wh.on || !Wh.active || !K) return null;
  const r = rect || [-0.92, -0.92, 0.92, 0.92], fh = (r[3] - r[1]) / 2, tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
  const Sf = Wh.S / 2.3, vs = Math.sqrt(Sf), rad = ANIMALS.whale.photo * Sf;
  /* _pv(월드 자리) → 프레임 안 자리 [x, y]. 프레임 밖이면 null */
  const inFrame = () => {
    _pv.project(cam);
    return _pv.z < 1 && _pv.x >= r[0] && _pv.x <= r[2] && _pv.y >= r[1] && _pv.y <= r[3] ? [(_pv.x - r[0]) / (r[2] - r[0]), (r[3] - _pv.y) / (r[3] - r[1])] : null;
  };
  let size = 0;
  const hit = SHOT.map(p => {
    wpt(p, _pv); if (_pv.y < WATER_Y + 0.3) return null;
    const s = rad / (_pv.distanceTo(cam.position) * tanH * fh); if (s < ANIMAL.minShot) return null;
    const q = inFrame(); if (q) size = Math.max(size, s);
    return q;
  });
  const on = hit.filter(Boolean); if (!on.length) return null;
  /* 물기둥: 숨구멍이 수면을 뚫은 뒤(cool 이 6·vs 에서 줄어든다) 물기둥이 서 있는 동안 */
  const since = 6 * vs - Wh.cool, spout = !!hit[0] && since > 0.3 * vs + 0.15 && since < 0.3 * vs + 2.6;
  const up = Wh.u > -3 && Wh.u < 0.8 && !!hit[0] && wpt(BH, _pv).y - WATER_Y > Wh.S;
  const fluke = !!hit[3] && Wh.rig && wpt(FLK[2], _pv).y - WATER_Y > 0.8 * Wh.S;
  const kind = up ? 'breach' : fluke ? 'fluke' : spout ? 'spout' : 'back';
  let at;
  if (kind === 'fluke') at = hit[3];
  else if (kind === 'spout') { wpt(BH, _pv); _pv.y += WHALE.spout * Sf * 0.4; at = inFrame() || hit[0]; }
  else { const xs = on.map(q => q[0]), ys = on.map(q => q[1]); at = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; }
  const [w, room] = POSE[kind];
  return { s: Math.min(ALBUM.full, size) * w, c: size * room, x: at[0], y: at[1] };
}
/* 멀티 — 방장: 지금 고래 [id, 지난 시간, 방향, 자리 x·z, 크기] (없으면 null) */
export function whaleNet() {
  if (!Wh.on || !Wh.active || session.mode !== 'host') return null;
  const r1 = v => Math.round(v * 10) / 10;
  return [Wh.id, r1(Wh.t), Wh.sgn, r1(Wh.cx), r1(Wh.cz), Math.round(Wh.S * 1000) / 1000, Wh.kind];
}
/* 멀티 — 친구: 방장 고래에 맞춘다. 방장 고래가 사라졌다면(null) 거의 끝난 게 아니면 바로 치운다 */
export function whaleRecv(w) {
  if (!Wh.on || session.mode !== 'guest') return;
  if (!Array.isArray(w) || w.length < 6 || !w.slice(0, 6).every(Number.isFinite)) { if (Wh.active && Wh.t < Wh.dur - 4) end(); return; }
  const [id, t, sgn, cx, cz, S, kind] = w;
  /* 내 화면에서 이미 끝난 고래면 다시 띄우지 않는다 (방장보다 조금 먼저 끝났을 때) */
  if (!Wh.active && Wh.id === id) return;
  if (!Wh.active || Wh.id !== id) begin({ id, kind: kind === 1 ? 1 : 0, sgn: sgn < 0 ? -1 : 1, cx, cz, S: clamp(S, 1, 3) }, t);
  /* 시간을 맞출 때는 지난 프레임 비교값도 새로 잡는다 (숨·물보라가 한 번 더 나지 않게) */
  else if (Math.abs(Wh.t - t) > 1.5) { Wh.t = t; Wh.first = true; Wh.blow = null; }
}

/* 콘솔 시험: spawnWhale() — 지금 고래를 띄운다 (해변, 1인·방장만). 'breach' = 브리칭, 'dive' = 평소, 없으면 확률대로 */
globalThis.spawnWhale = mode => {
  if (!Wh.on || !ctx.running || session.mode === 'guest') return null;
  startRandom(mode === 'breach' ? 1 : mode === 'dive' ? 0 : undefined); return Wh.kind ? 'breach' : 'dive';
};
onLife('reset', 'whale', resetWhale);
onLife('sleep', 'whale', resetWhale);