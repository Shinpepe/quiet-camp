import * as THREE from 'three';
import { ctx, state, session } from './state.js';
import { GEAR, GEAR_DEFAULT, ROAST, carPt, ALBUM } from './data.js';
import { rnd, fbm, smooth, std, smoothM, METAL, shadowed, bar, jitter, softTex, shadowTex, canvasTex, NOISE_GLSL, stream } from './util.js';
import { terrainH } from './terrain.js';
import { tex, T } from './textures.js';
import { camp } from './camp.js';

const wood = (color, rx, ry, extra) => smoothM(color, Object.assign({ roughness: 0.75 }, tex('wood', rx, ry, 0.25), extra || {}));
const cloth = (color, rx, extra) => smoothM(color, Object.assign({ roughness: 0.95 }, tex('fabric', rx, rx, 0.3), extra || {}));
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg || 28);
function sagPlane(w, h, sag, seg = 8) { const g = new THREE.PlaneGeometry(w, h, seg, seg); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5, v = p.getY(i) / h + 0.5; p.setZ(i, sag * Math.sin(Math.PI * u) * Math.sin(Math.PI * v)); } g.computeVertexNormals(); return g; }

/* ── 모양 도우미: 아이스박스·침낭·베개·배낭·차 실내·유목이 같이 쓴다 ── */
const spow = (v, s) => Math.sign(v) * Math.pow(Math.abs(v), s);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/* 16진 색 → 정점색. 색 관리가 켜져 있어 sRGB → 선형으로 바뀌므로 화면에서는 적은 그대로의 색으로 보인다 */
const hexRGB = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
/* 가장 낮은 점을 y 0 에, 가로 가운데를 원점에 — 바닥에 바로 놓인다 */
function sitOnGround(g) { g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); return g; }
/* 모서리가 둥근 직사각형 Shape (가운데 원점) */
function roundRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}

/* 둥근 상자: 평평한 면은 완전히 평평하고, 모서리 반지름 r 안에만 정점을 모아 둥글게 깎는다. 원점 = 바닥 가운데.
   노멀은 "안쪽 상자에서 표면까지의 방향"을 그대로 넣어 면과 면 사이에 이음매가 생기지 않는다.
   opt.dome: 윗면 가운데를 이만큼 부풀린다 (뚜껑용)
   opt.warp(x, y, z, t): 모양을 더 비튼다 (t = 높이 비율 0..1). 이때 노멀은 변형의 야코비안으로 다시 계산해 음영이 모양을 따라간다
   (예전처럼 구를 초타원체로 늘리면, 각진 모양일수록 옆면 가운데에 정점이 비어 가로로 접힌 띠가 보였다) */
function roundedBox(w, h, d, r, opt) {
  const o = opt || {}, n = 16, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, nm = g.attributes.normal;
  const H = [w / 2, h / 2, d / 2], P = [0, 0, 0], I = [0, 0, 0], U = [0, 0, 0], E = 1e-4;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Cv = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3();
  const W = (x, y, z) => o.warp(x, y, z, y / h);
  for (let i = 0; i < p.count; i++) {
    U[0] = p.getX(i) * 2; U[1] = p.getY(i) * 2; U[2] = p.getZ(i) * 2;
    for (let k = 0; k < 3; k++) {
      const a = Math.abs(U[k]), inner = H[k] - r;
      /* 격자의 바깥 절반을 모서리 띠(r)에, 안쪽 절반을 평평한 면에 배정한다 */
      P[k] = Math.sign(U[k]) * (a < 0.5 ? a / 0.5 * inner : inner + (a - 0.5) / 0.5 * r);
      I[k] = Math.max(-inner, Math.min(inner, P[k]));
    }
    let nx = P[0] - I[0], ny = P[1] - I[1], nz = P[2] - I[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const x = I[0] + nx * r, z = I[2] + nz * r;
    let y = I[1] + ny * r + h / 2;
    if (o.dome && ny > 0.5) y += o.dome * ny * Math.max(0, 1 - (x / H[0]) ** 2) * Math.max(0, 1 - (z / H[2]) ** 2);
    if (o.warp) {
      const p0 = W(x, y, z), px = W(x + E, y, z), py = W(x, y + E, z), pz = W(x, y, z + E);
      A.set(px[0] - p0[0], px[1] - p0[1], px[2] - p0[2]); B.set(py[0] - p0[0], py[1] - p0[1], py[2] - p0[2]); Cv.set(pz[0] - p0[0], pz[1] - p0[1], pz[2] - p0[2]);
      /* 노멀 변환 = 야코비안의 역전치 ∝ (열벡터 외적들의 조합) */
      N.set(0, 0, 0).addScaledVector(T.crossVectors(B, Cv), nx).addScaledVector(T.crossVectors(Cv, A), ny).addScaledVector(T.crossVectors(A, B), nz).normalize();
      p.setXYZ(i, p0[0], p0[1], p0[2]); nm.setXYZ(i, N.x, N.y, N.z);
    } else { p.setXYZ(i, x, y, z); nm.setXYZ(i, nx, ny, nz); }
  }
  return g;
}
/* 베개처럼 부푼 모양: 구를 초타원체로 편다 (sq 0.4 이상으로 둥글 때만 쓴다 — 더 각지면 roundedBox). 원점 = 바닥 가운데 */
function pillowGeo(w, h, d, sq, warp) {
  const geo = new THREE.SphereGeometry(1, 28, 20), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = spow(p.getX(i), sq) * w / 2, y = (spow(p.getY(i), sq) + 1) * h / 2, z = spow(p.getZ(i), sq) * d / 2;
    if (warp) [x, y, z] = warp(x, y, z, y / h);
    p.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals(); return geo;
}
/* 격자 함수 fn(u,v) → [x,y,z,r,g,b] 로 정점색이 있는 면을 만든다 (uv 는 (u, v) 그대로 — 천 질감용).
   u 는 길이 방향, v 는 단면을 반시계(x → y)로 한 바퀴 — 이 방향일 때 겉면이 앞면이 되도록 감는다 */
function paramGeo(nu, nv, fn) {
  const pos = [], col = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = fn(i / nu, j / nv); pos.push(p[0], p[1], p[2]); col.push(p[3], p[4], p[5]); uv.push(i / nu, j / nv); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return g;
}

/* ── 장비 색: 메뉴에서 고르면 바로 바뀐다 (재질 색만 바꾸므로 재컴파일·재빌드가 없다) ──
   텐트는 천마다 원래 주황과의 밝기 비율을 곱해 음영을 유지한다(W.tentMats 의 두 번째 값).
   재질 색은 선형 공간이라 sRGB 밝기 비율을 2.2 제곱한 값을 쓴다 */
const gearOf = (k, def) => GEAR.find(g => g.key === k) || GEAR.find(g => g.key === def);
/* 친구는 방장의 차·텐트 색을 쓴다 (net.js 가 session.gear 를 채운다) */
export function applyGear() {
  const W = ctx.W, g = session.gear, car = g ? g.car : state.carColor, tent = g ? g.tent : state.tentColor;
  if (W.carBody) W.carBody.color.setHex(gearOf(car, GEAR_DEFAULT.car).car);
  if (W.tentMats) { const c = gearOf(tent, GEAR_DEFAULT.tent).tent; W.tentMats.forEach(([m, k]) => m.color.setHex(c).multiplyScalar(k)); }
}

/* 차 안 내비 화면: 간단한 지도 */
const naviTex = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#0d1522'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.05)'; g.lineWidth = 1;
  for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#1e4a66'; g.beginPath(); g.ellipse(196, 38, 58, 26, -0.35, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1b3222'; g.beginPath(); g.ellipse(48, 96, 46, 22, 0.25, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(110, 108, 34, 16, -0.2, 0, Math.PI * 2); g.fill();
  const road = (wd, col) => { g.strokeStyle = col; g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(-10, 112); g.bezierCurveTo(60, 104, 92, 60, 128, 64); g.bezierCurveTo(168, 68, 200, 102, 270, 92); g.stroke(); };
  road(8, '#3a4557'); road(3.5, '#8c96a8');
  g.strokeStyle = '#4c5668'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(128, 64); g.quadraticCurveTo(150, 30, 175, 6); g.stroke();
  g.fillStyle = 'rgba(90,168,255,0.22)'; g.beginPath(); g.arc(128, 64, 15, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#5aa8ff'; g.beginPath(); g.moveTo(128, 54); g.lineTo(135, 70); g.lineTo(128, 66); g.lineTo(121, 70); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, w, 18);
  g.fillStyle = 'rgba(255,255,255,0.88)'; g.font = 'bold 10px sans-serif'; g.textBaseline = 'middle';
  g.textAlign = 'left'; g.fillText('QUIET CAMP', 8, 9); g.textAlign = 'right'; g.fillText('2.4 km', w - 8, 9);
});
naviTex.colorSpace = THREE.SRGBColorSpace;

/* 조수석의 캠핑 메모: 크림색 줄노트에 손글씨 자국 몇 줄 (읽을 수 있는 글자는 notebook.js 의 창에 있다) */
const memoTex = canvasTex(256, 360, (g, w, h) => {
  g.fillStyle = '#efe6d1'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(70,104,150,.4)'; g.lineWidth = 1.5;
  for (let y = 56; y < h - 10; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.strokeStyle = 'rgba(200,96,84,.5)'; g.beginPath(); g.moveTo(34, 0); g.lineTo(34, h); g.stroke();
  /* 손글씨: 물결치는 짧은 선으로 제목 한 줄 + 번호와 할 일 일곱 줄 */
  g.strokeStyle = 'rgba(58,50,40,.7)'; g.lineCap = 'round';
  const scribble = (x, y, len, lw) => { g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); for (let t = 0; t <= len; t += 4) g.lineTo(x + t, y + Math.sin(t * 0.55) * 2.2 + Math.sin(t * 0.13) * 1.2); g.stroke(); };
  scribble(48, 44, 96, 3);
  [150, 118, 92, 140, 128, 104, 166].forEach((len, i) => { const y = 76 + i * 26; scribble(42, y, 6, 2.2); scribble(56, y, len, 2.2); });
});
memoTex.colorSpace = THREE.SRGBColorSpace;

export function contactShadow(x, z, sx, sz, op) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: op || 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, terrainH(x, z, ctx.W.cfg) + 0.02, z); ctx.scene.add(m);
}

/* ── 랜턴 ── */
export function makeLantern(lit) {
  const g = new THREE.Group(), frame = METAL();
  g.add(new THREE.Mesh(lathe([[0, 0], [0.075, 0], [0.08, 0.02], [0.07, 0.04], [0, 0.04]]), frame));
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x7a6a58, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })); glass.position.y = 0.09; g.add(glass);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), new THREE.MeshBasicMaterial({ color: 0x8a7a62 })); core.position.y = 0.09; g.add(core);
  g.add(at(new THREE.Mesh(lathe([[0, 0], [0.078, 0], [0.06, 0.03], [0.03, 0.05], [0, 0.05]]), frame), 0, 0.16, 0));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.005, 6, 16, Math.PI), frame); handle.position.y = 0.19; g.add(handle);
  [-0.05, 0.05].forEach(x => g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), frame), x, 0.193, 0)));
  g.userData.lit = null;
  g.userData.setLit = on => { on = !!on; if (on === g.userData.lit) return; g.userData.lit = on; core.material.color.setHex(on ? 0xfff0c8 : 0x8a7a62); if (on) { glass.material.color.setHex(0xffd9a0).multiplyScalar(1.5); glass.material.opacity = 0.55; } else { glass.material.color.setHex(0x7a6a58); glass.material.opacity = 0.35; } };
  g.userData.setLit(!!lit);
  return g;
}

/* ── 도끼: 그루터기에 꽂힌 것과 장작 패기 때 드는 것이 같은 모델 ──
   원점 = 뒤쪽 손이 쥐는 자리. 자루는 -z 쪽으로 약 0.8m, 머리는 z -0.7, 날은 -y 를 향한다.
   chop.js 는 AXE_EDGE(날 가운데의 원점 기준 위치)로 날이 장작 윗면 중앙에 닿는 피벗을 역산한다 */
export const AXE_EDGE = { y: -0.161, z: -0.701 };
export function makeAxe() {
  const g = new THREE.Group(), V3 = THREE.Vector3;
  const hickory = smoothM(0xb08a5a, Object.assign({ roughness: 0.6 }, tex('wood', 1, 4, 0.2)));
  const steel = new THREE.MeshStandardMaterial({ color: 0x8e949b, metalness: 0.85, roughness: 0.4 });
  const edgeM = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 0.9, roughness: 0.22 });
  const leather = smoothM(0x4a3324, { roughness: 0.9 });
  /* 자루: 살짝 S자로 휜 곡선. 굵기는 끝(손잡이 혹 쪽)이 굵고, 가운데가 가늘고, 머리 쪽으로 다시 굵어진다 */
  const path = new THREE.CatmullRomCurve3([[-0.014, 0.07], [-0.004, 0], [0.006, -0.2], [0.008, -0.45], [0.002, -0.66], [0, -0.745]].map(([y, z]) => new V3(0, y, z)));
  const SEG = 40, RAD = 10, hg = new THREE.TubeGeometry(path, SEG, 1, RAD, false), pa = hg.attributes.position, uv = hg.attributes.uv, P = new V3();
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG, r = 0.0148 + 0.0045 * Math.exp(-t * 30) + 0.0028 * smooth(0.55, 0.92, t);
    path.getPointAt(t, P);
    for (let j = 0; j <= RAD; j++) { const k = i * (RAD + 1) + j; pa.setXYZ(k, P.x + (pa.getX(k) - P.x) * r, P.y + (pa.getY(k) - P.y) * r, P.z + (pa.getZ(k) - P.z) * r); }
  }
  /* 튜브 uv 는 u 가 길이 방향이라 나뭇결이 고리처럼 감긴다 → u·v 를 바꿔 결이 길이를 따라 흐르게 */
  for (let k = 0; k < uv.count; k++) { const u = uv.getX(k); uv.setXY(k, uv.getY(k), u); }
  hg.computeVertexNormals(); g.add(new THREE.Mesh(hg, hickory));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), hickory); knob.position.copy(path.getPointAt(0)); knob.scale.set(1, 1, 0.8); g.add(knob);
  const wp = []; for (let i = 0; i <= 6; i++) wp.push(path.getPointAt(0.05 + 0.17 * i / 6));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wp), 12, 0.0172, RAD, false), leather));
  /* 머리: 옆에서 본 윤곽(뒤통수 → 눈 → 오목한 뺨 → 넓게 벌어진 날)을 두께 방향으로 뽑은 뒤, 날 쪽으로 갈수록 얇게 깎는다 */
  const s = new THREE.Shape();
  s.moveTo(-0.042, 0.045); s.lineTo(0.042, 0.045); s.lineTo(0.045, -0.03);
  s.quadraticCurveTo(0.028, -0.07, 0.085, -0.145);
  s.quadraticCurveTo(0, -0.175, -0.08, -0.14);
  s.quadraticCurveTo(-0.03, -0.07, -0.045, -0.03); s.closePath();
  const TH = 0.026, headG = new THREE.ExtrudeGeometry(s, { depth: TH, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10 });
  headG.translate(0, 0, -TH / 2);
  const hp = headG.attributes.position;
  for (let i = 0; i < hp.count; i++) hp.setZ(i, hp.getZ(i) * (1 - 0.85 * smooth(-0.03, -0.15, hp.getY(i))));
  headG.computeVertexNormals(); headG.rotateY(Math.PI / 2); headG.translate(0, 0, -0.7);
  g.add(new THREE.Mesh(headG, steel));
  /* 날 끝의 밝은 연마 띠: 휘어진 날을 그대로 따라간다 */
  const edgeC = new THREE.QuadraticBezierCurve3(new V3(0, -0.145, -0.785), new V3(0, -0.175, -0.7), new V3(0, -0.14, -0.62));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(edgeC, 16, 0.0028, 6, false), edgeM));
  return g;
}

/* ── 머미형 침낭: 원점 = 바닥(텐트 바닥 윗면) 가운데, 길이 방향 = z (머리 = +z). 길이 2.0m
   발 쪽도 넉넉한 풋박스(반폭 25cm), 어깨에서 가장 넓고(34cm), 머리 쪽은 후드가 살짝 솟아 있다 (지퍼를 닫은 채 접어 둔 모습).
   윗면엔 가로 칸막이(배플) 13줄이 볼록볼록하고, 옆엔 테두리, 한쪽엔 지퍼. 베개는 머리 쪽 윗면에 얹는다
   M: shell(겉감, 흰색 + 정점색) · piping(테두리) · zip(지퍼) · pillow(베개) ── */
function makeSleepingBag(M) {
  const g = new THREE.Group(), L = 2.0;
  const SHELL = hexRGB(0x2c4a7a), VALLEY = hexRGB(0x1a2f50), UNDER = hexRGB(0x22395e);
  const wOf = u => 0.25 + 0.09 * sstep(0.05, 0.7, u) - 0.03 * sstep(0.85, 1, u);                          // 반폭: 발 25 → 어깨 34 → 머리 31cm
  const hOf = u => 0.085 + 0.02 * (1 - sstep(0, 0.2, u)) + 0.05 * sstep(0.78, 0.95, u);                    // 반높이: 풋박스·후드에서 부푼다
  const endK = u => { const d = u < 0.06 ? (0.06 - u) / 0.06 : u > 0.95 ? (u - 0.95) / 0.05 : 0; return Math.sqrt(Math.max(0, 1 - d * d)); };
  const pt = (u, s) => {
    const w = wOf(u), h = hOf(u), e = endK(u), cs = Math.cos(s), sn = Math.sin(s), q = 0.5 + 0.5 * Math.cos(u * Math.PI * 2 * 13);
    const x = w * e * spow(cs, 0.45);
    let y = sn > 0 ? h * e * spow(sn, 0.6) * (1 + 0.25 * Math.sqrt(q)) : -0.25 * h * e * Math.pow(-sn, 0.6);
    y += 0.25 * h;
    return { x, y, z: -L / 2 + L * u, q, top: sn > 0 };
  };
  g.add(new THREE.Mesh(paramGeo(180, 40, (u, v) => {
    const p = pt(u, v * Math.PI * 2);
    const c = p.top ? mix3(VALLEY, SHELL, 0.4 + 0.6 * p.q) : UNDER;
    return [p.x, p.y, p.z, ...c];
  }), M.shell));
  /* 겉면을 따라가는 가는 관: 옆 테두리와 지퍼 */
  const tube = (s, u0, u1, out, r, mat) => {
    const pts = []; for (let i = 0; i <= 30; i++) { const p = pt(u0 + (u1 - u0) * i / 30, s); pts.push(new THREE.Vector3(p.x + Math.sign(p.x) * out, p.y, p.z)); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r, 6, false), mat)); return pts;
  };
  tube(-0.05, 0.07, 0.94, 0.003, 0.006, M.piping);
  tube(Math.PI + 0.05, 0.07, 0.94, 0.003, 0.006, M.piping);
  const zp = tube(0.3, 0.3, 0.9, 0.007, 0.004, M.zip), end = zp[zp.length - 1];
  const pull = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.03), M.zip); pull.position.set(end.x + 0.008, end.y - 0.004, end.z - 0.012); pull.rotation.x = 0.4; g.add(pull);
  /* 베개: 솜이 찬 납작한 쿠션. 가장자리 솔기가 살짝 조여 있고, 머리가 닿는 가운데가 눌려 있다 */
  const pl = new THREE.Mesh(pillowGeo(0.38, 0.11, 0.24, 0.42, (x, y, z, t) => {
    const pinch = 1 - 0.05 * Math.exp(-((t - 0.5) ** 2) / 0.004);
    return [x * pinch, t > 0.5 ? y - 0.025 * Math.exp(-(x * x / 0.012 + z * z / 0.006)) : y, z * pinch];
  }), M.pillow);
  /* 그 자리의 침낭 윗면 높이(가운데)에서 1.2cm 눌려 앉는다 — 칸막이 볼록한 곳은 베개 밑으로 살짝 묻힌다 */
  pl.position.set(0, pt(0.88, Math.PI / 2).y - 0.012, -L / 2 + L * 0.88); pl.rotation.y = 0.06; g.add(pl);
  return g;
}

/* ── 텐트 입구: 앞을 막지 않는다 — 문 천 두 장을 커튼처럼 바닥부터 꼭대기까지 양옆으로 걷어 모아 끈으로 묶었다.
   걷어 모은 천은 아래가 두툼하고 위로 갈수록 가늘어져 꼭대기에서 만나며, 주름이 잡혀 있고, 묶은 자리가 잘록하다.
   M: door(문 천 — 텐트 색을 따른다) · cord(묶은 끈) ── */
function addTentDoor(g, M, Wd, H, L) {
  const V3 = THREE.Vector3, zf = -L / 2 - 0.03;
  [-1, 1].forEach(s => {
    const a = new V3(s * (Wd / 2 - 0.12), 0.04, zf), b = new V3(s * 0.05, H - 0.07, zf), T = b.clone().sub(a).normalize(), curve = new THREE.LineCurve3(a, b);
    const NU = 48, NV = 10, geo = new THREE.TubeGeometry(curve, NU, 1, NV, false), p = geo.attributes.position, P = new V3();
    for (let i = 0; i <= NU; i++) {
      const t = i / NU; curve.getPointAt(t, P);
      const r = (0.075 - 0.045 * t) * (1 + 0.22 * Math.abs(Math.sin(t * Math.PI * 7))) * (1 - 0.45 * Math.exp(-(((t - 0.42) / 0.05) ** 2))) * Math.pow(Math.min(1, t / 0.04, (1 - t) / 0.04), 0.5);
      for (let j = 0; j <= NV; j++) { const k = i * (NV + 1) + j; p.setXYZ(k, P.x + (p.getX(k) - P.x) * r, P.y + (p.getY(k) - P.y) * r, P.z + (p.getZ(k) - P.z) * r * 0.55); }
    }
    geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, M.door));
    const tp = a.clone().lerp(b, 0.42);
    g.add(bar(tp.clone().addScaledVector(T, -0.01).toArray(), tp.clone().addScaledVector(T, 0.01).toArray(), 0.045, M.cord, 12));
  });
}

export function makeTent() {
  /* 크기·침낭·말뚝·랜턴 자리는 배치표의 텐트(1인 = 2인용 크기, 멀티 = 침낭 4개가 들어가는 큰 텐트) */
  const W = ctx.W, tc = camp().tent, g = new THREE.Group(), Wd = tc.w, H = tc.h, L = tc.l, linings = [];
  /* 천 색은 applyGear 가 정한다 (여기서는 흰색으로 만들어 두고 등록만) */
  const clothM = cloth(0xffffff, 8), flyM = cloth(0xffffff, 8), backM = cloth(0xffffff, 4), liningM = cloth(0xffffff, 8, { side: THREE.BackSide }), pole = METAL(), cord = smoothM(0xbfb7a8);
  const backInM = cloth(0xffffff, 4, { side: THREE.BackSide }), doorM = cloth(0xffffff, 2);
  /* 텐트 랜턴이 켜지면 main.js 가 이 천들의 emissive 를 올린다 */
  W.tentCloth = [clothM, flyM, backM];
  /* [재질, 원래 주황 대비 밝기 비율(선형)]: 몸체 / 플라이 / 뒷면 / 안감 / 뒷면 안쪽 / 문 천 */
  W.tentMats = [[clothM, 1], [flyM, 0.74], [backM, 0.65], [liningM, 0.79], [backInM, 0.53], [doorM, 0.89]];
  const slab = (m, halfW, h, y0, len, sag, inner) => { const side = Math.hypot(halfW, h), ang = Math.atan2(h, halfW); [-1, 1].forEach(sx => {
    const geo = sagPlane(side, len, -sag, 10); geo.rotateX(-Math.PI / 2); const w = new THREE.Mesh(geo, m); w.position.set(sx * halfW / 2, y0 + h / 2, 0); w.rotation.z = -sx * ang; g.add(w);
    if (inner) { const li = new THREE.Mesh(geo, inner); li.position.copy(w.position); li.rotation.copy(w.rotation); li.translateY(-0.035); g.add(li); linings.push(li); }
  }); };
  slab(clothM, Wd / 2, H, 0, L, 0.05, liningM); slab(flyM, Wd / 2 + 0.12, H + 0.02, 0.06, L + 0.4, 0.07, null);
  g.add(bar([0, H + 0.04, -L / 2 - 0.28], [0, H + 0.04, L / 2 + 0.28], 0.025, pole, 8));
  [-L / 2 - 0.05, L / 2 + 0.05].forEach(z => [-1, 1].forEach(sx => g.add(bar([sx * (Wd / 2 + 0.12), 0, z], [0, H + 0.03, z], 0.018, pole, 8))));
  const sh = new THREE.Shape(); sh.moveTo(-Wd / 2, 0); sh.lineTo(Wd / 2, 0); sh.lineTo(0, H);
  const backGeo = new THREE.ShapeGeometry(sh);
  const back = new THREE.Mesh(backGeo, backM); back.position.z = L / 2; g.add(back);
  const backIn = new THREE.Mesh(backGeo, backInM); backIn.position.z = L / 2 - 0.035; g.add(backIn); linings.push(backIn);
  /* 입구: 양옆으로 걷어 모아 묶은 문 천 (안에서 밖이 훤히 보인다) */
  addTentDoor(g, { door: doorM, cord }, Wd, H, L);
  /* 바닥은 뒷면 삼각형(z=L/2)보다 3cm 짧게 — 같은 평면에서 만나면 뒤쪽 아래가 깜빡인다 */
  const floor = new THREE.Mesh(new THREE.BoxGeometry(Wd - 0.04, 0.05, L - 0.06), cloth(0x3a2d24, 6)); floor.position.y = 0.025; g.add(floor);
  /* 침낭·베개: 바닥 윗면(y 0.05)에 놓는다. 머리 쪽이 텐트 뒤(+z). 자리는 배치표(tc.bags) — 1인 1개, 멀티 4개 나란히. 재질은 함께 쓴다 */
  const bagM = { shell: cloth(0xffffff, 4, { vertexColors: true }), piping: cloth(0x1a2840, 2), zip: smoothM(0x1b1d22, { roughness: 0.4, metalness: 0.4 }), pillow: cloth(0xd9d2c5, 3) };
  tc.bags.forEach(bx => { const s = makeSleepingBag(bagM); s.position.set(bx, 0.05, 0.05); g.add(s); });

  /* 앞 매트: 접지 그림자 평면(y 0.02)과 같은 높이가 되지 않게 살짝 띄운다 */
  const mat2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 0.45), cloth(0x6b5a45, 3)); mat2.position.set(0, 0.035, -L / 2 - 0.4); g.add(mat2);
  const [kx, kz] = tc.stake;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { g.add(bar([0, H + 0.04, sz * (L / 2 + 0.28)], [sx * kx, 0.02, sz * kz], 0.004, cord, 4)); const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 5), pole); stake.position.set(sx * kx, 0.04, sz * kz); stake.rotation.z = -sx * 0.45; g.add(stake); });
  /* 텐트 랜턴: 1인은 침낭 옆 구석, 멀티는 침낭 머리맡 뒤 가운데. 큰 텐트는 빛이 조금 더 멀리 닿는다 */
  const [lx, lz] = tc.lamp;
  const lamp = makeLantern(W.tentLampLit); lamp.scale.setScalar(0.7); lamp.position.set(lx, 0.05, lz); g.add(lamp); W.tentLampObj = lamp;
  /* 불빛은 랜턴에서 텐트 가운데 쪽으로 15cm, 문 쪽으로 10cm 띄운다 (벽이 하얗게 타지 않게). 가운데에 놓인 랜턴은 옆으로 비키지 않는다 */
  W.tentLamp = new THREE.PointLight(0xffc890, W.tentLampLit ? W.tm.tentLamp : 0, 4.5 + (Wd - 2.4), 2);
  W.tentLamp.position.set(lx - Math.sign(lx) * 0.15, 0.35, lz - 0.1); g.add(W.tentLamp);
  shadowed(g); linings.forEach(li => { li.castShadow = false; }); applyGear(); return g;
}
export function makeChair() {
  const g = new THREE.Group(), fabric = cloth(0x2f4f6a, 3, { side: THREE.DoubleSide }), frame = METAL(), arm = wood(0x8a6a48, 2, 1);
  const seatG = sagPlane(0.56, 0.5, -0.035); seatG.rotateX(-Math.PI / 2); const seat = new THREE.Mesh(seatG, fabric); seat.position.set(0, 0.46, 0); g.add(seat);
  const back = new THREE.Mesh(sagPlane(0.56, 0.62, 0.03), fabric); back.position.set(0, 0.76, 0.28); back.rotation.x = 0.28; g.add(back);
  [-0.29, 0.29].forEach(x => { g.add(bar([x, 0.02, -0.26], [x, 0.66, 0.26], 0.015, frame)); g.add(bar([x, 0.02, 0.26], [x, 0.66, -0.26], 0.015, frame)); g.add(bar([x, 0.66, -0.26], [x, 0.66, 0.26], 0.015, frame)); const a = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.5), arm); a.position.set(x, 0.685, 0); g.add(a); g.add(bar([x, 0.66, 0.26], [x, 1.06, 0.38], 0.015, frame)); });
  g.add(bar([-0.29, 0.02, -0.26], [0.29, 0.02, -0.26], 0.015, frame)); g.add(bar([-0.29, 0.02, 0.26], [0.29, 0.02, 0.26], 0.015, frame)); g.add(bar([-0.29, 1.06, 0.38], [0.29, 1.06, 0.38], 0.015, frame)); g.add(bar([-0.29, 0.46, -0.25], [0.29, 0.46, -0.25], 0.012, frame)); g.add(bar([-0.29, 0.46, 0.25], [0.29, 0.46, 0.25], 0.012, frame));
  return shadowed(g);
}
/* ── 동물 도감: 탁자 위의 초록 표지 노트. 고무 밴드를 둘렀고 폴라로이드 한 장이 삐져나와 있다. 원점 = 바닥 가운데 ── */
function makeAlbumBook() {
  const g = new THREE.Group(), cover = smoothM(0x3f5a3c, { roughness: 0.8 }), paper = smoothM(0xe8e0cc, { roughness: 0.95 });
  const part = (w, h, d, m, x, y, z, p = g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); p.add(b); return b; };
  part(0.15, 0.003, 0.2, cover, 0, 0.0015, 0);
  part(0.143, 0.014, 0.193, paper, 0, 0.01, 0);
  part(0.15, 0.003, 0.2, cover, 0, 0.0185, 0);
  part(0.006, 0.021, 0.202, smoothM(0x1e1e1e, { roughness: 0.6 }), 0.055, 0.0105, 0);
  part(0.07, 0.0008, 0.032, paper, -0.015, 0.0203, -0.03);          // 표지 이름표
  const ph = new THREE.Group(); ph.position.set(-0.03, 0.011, -0.112); ph.rotation.y = 0.22; g.add(ph);
  part(0.052, 0.001, 0.062, smoothM(0xf4f1ea, { roughness: 0.7 }), 0, 0, 0, ph);
  part(0.043, 0.0006, 0.04, smoothM(0x6f93a8, { roughness: 0.4 }), 0, 0.0007, -0.006, ph);
  return g;
}
export function makeTable() {
  const W = ctx.W, g = new THREE.Group(), frame = METAL(), R = stream('table');
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.1), wood(new THREE.Color(0x7a5636).multiplyScalar(R.rnd(0.9, 1.08)), 2, 0.5)); s.position.set(0, 0.5, -0.24 + i * 0.12); g.add(s); }
  [-0.26, 0.26].forEach(x => { g.add(bar([x, 0, -0.22], [x, 0.485, 0.22], 0.012, frame)); g.add(bar([x, 0, 0.22], [x, 0.485, -0.22], 0.012, frame)); });
  g.add(bar([-0.26, 0.24, 0], [0.26, 0.24, 0], 0.012, frame));
  const lamp = makeLantern(W.lanternLit); lamp.position.set(0.05, 0.515, 0); g.add(lamp); W.lanternObj = lamp;
  const book = makeAlbumBook(); book.position.set(ALBUM.at[0], 0.515, ALBUM.at[1]); book.rotation.y = 0.25; g.add(book);
  return shadowed(g);
}
export function makeFire() {
  const W = ctx.W, g = new THREE.Group(), char = smoothM(0x3d2a1c, Object.assign({ roughness: 1 }, tex('bark', 1, 1, 0.5))), R = stream('fire');
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const s = new THREE.Mesh(jitter(new THREE.DodecahedronGeometry(R.rnd(0.11, 0.16), 0), 0.3), std(new THREE.Color(0x6f6a64).multiplyScalar(R.rnd(0.85, 1.1)), tex('rock', 1, 1, 0.45))); s.position.set(Math.cos(a) * 0.5, 0.08, Math.sin(a) * 0.5); s.rotation.set(R.rnd(0, 3), R.rnd(0, 3), 0); g.add(s); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; g.add(bar([Math.cos(a) * 0.32, 0.05, Math.sin(a) * 0.32], [Math.cos(a + 2.4) * 0.05, 0.42, Math.sin(a + 2.4) * 0.05], 0.045, char, 8)); }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14), std(0x2b2724)); ash.rotation.x = -Math.PI / 2; ash.position.y = 0.03; g.add(ash);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0x2a1c14 })); core.position.y = 0.15; core.scale.y = 0.6; g.add(core); W.emberCore = core;
  W.fireLight = new THREE.PointLight(0xff8a3a, 0, 13, 2); W.fireLight.position.y = 0.55; g.add(W.fireLight);
  W.fireLight.shadow.mapSize.set(512, 512); W.fireLight.shadow.camera.near = 0.15; W.fireLight.shadow.camera.far = 16; W.fireLight.shadow.bias = -0.003; W.fireLight.shadow.normalBias = 0.02;
  const pole = METAL(), iron = smoothM(0x3b3b3f, { metalness: 0.7, roughness: 0.4 });
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; g.add(bar([Math.cos(a) * 0.62, 0.02, Math.sin(a) * 0.62], [0, 1.28, 0], 0.012, pole)); }
  g.add(bar([0, 1.28, 0], [0, 1.0, 0], 0.005, pole, 4));
  const kettle = new THREE.Group();
  kettle.add(new THREE.Mesh(lathe([[0, 0], [0.075, 0], [0.105, 0.02], [0.115, 0.07], [0.1, 0.12], [0.06, 0.145], [0.045, 0.15], [0.045, 0.165], [0, 0.165]]), iron));
  kettle.add(at(new THREE.Mesh(lathe([[0, 0], [0.05, 0], [0.055, 0.01], [0.02, 0.03], [0.012, 0.045], [0, 0.045]]), iron), 0, 0.165, 0));
  kettle.add(bar([0.1, 0.04, 0], [0.19, 0.12, 0], 0.014, iron, 8));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 16, Math.PI), pole); handle.position.y = 0.16; kettle.add(handle);
  kettle.position.y = 0.85; g.add(kettle);
  shadowed(g);
  const flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uTime: W.uTime, uK: { value: 0 }, uPh: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: NOISE_GLSL + `uniform float uTime,uK,uPh;varying vec2 vUv;
      void main(){float x=vUv.x*2.0-1.0;float y=clamp(vUv.y,0.0,1.0);float t=uTime+uPh;
        float n=vnoise(vec2(vUv.x*3.0+uPh,y*4.0-t*2.4))*0.6+vnoise(vec2(vUv.x*7.0+3.0,y*9.0-t*3.8))*0.4;
        float w=(1.0-y)*0.85+0.12;
        float shape=1.0-smoothstep(w*0.4,w*0.95,abs(x)+(n-0.5)*0.55);
        float body=shape*(1.0-smoothstep(0.45,1.0,y+(n-0.5)*0.4))*smoothstep(0.0,0.1,y);
        float core=smoothstep(0.45,1.0,body);
        vec3 col=mix(vec3(1.0,0.22,0.02),vec3(1.0,0.72,0.18),core);col=mix(col,vec3(1.0,0.95,0.62),pow(core,3.0)*0.85);
        float a=clamp(body*uK,0.0,1.0);gl_FragColor=vec4(col*a*1.5,a);}`,
  });
  W.flames = [];
  for (let i = 0; i < 4; i++) { const m = flameMat.clone(); m.uniforms.uTime = W.uTime; m.uniforms.uPh.value = i * 1.7; const f = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.0), m); f.position.set(0, 0.62, 0); f.rotation.y = i * Math.PI / 4; f.userData.noAO = true; f.frustumCulled = false; f.castShadow = false; g.add(f); W.flames.push(f); }
  W.logGlow = [];
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; const s = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff4a10, transparent: true, opacity: 0 })); s.position.set(Math.cos(a + 2.4) * 0.08, 0.38, Math.sin(a + 2.4) * 0.08); s.userData.noAO = true; s.castShadow = false; g.add(s); W.logGlow.push(s); }
  return g;
}

/* ── 차 실내: 차 기준 좌표(앞 = −z). makeCar 가 차 그룹에 붙인다 ──
   앞좌석은 방석 가운데 z 0.08 (운전석 시점 z 0.15 는 그대로 — 머리가 머리받침 바로 앞에 오는 자세), 뒷좌석 z 1.3.
   좌석: 받침 + 방석(양옆 볼스터) + 누빔 패널 + 뒤로 기운 60cm 등받이(볼스터가 앞으로 감쌈) + 머리받침.
   대시보드: 윗면이 앞유리 쪽으로 보닛 높이(1.14)까지 낮아져 앞유리 밑단과 만난다. 송풍구는 양 끝에 두 개.
   센터 콘솔: 앞쪽 기어 레버 → 20cm 띄워 뒤로 실제로 파인 컵홀더 두 개 → 팔걸이.
   지붕 안쪽 가운데에 실내등 — g.userData.dome = { light, lens } 를 main.js 가 W.domeLit 에 맞춰 밝힌다 */
function makeCarInterior(M) {
  const g = new THREE.Group(), D = -0.45, P = 0.45, FZ = 0.08;
  const add = (geo, mat, x, y, z, rx, ry, rz, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); (parent || g).add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const seat = (x, z, w, heads, inserts) => {
    const hw = w / 2, side = px => Math.pow(Math.min(1, Math.abs(px) / hw), 4);
    add(B(w - 0.1, 0.1, 0.4), M.frame, x, 0.56, z);
    add(roundedBox(w, 0.17, 0.5, 0.05, { warp: (px, py, pz, t) => [px, py + (t > 0.5 ? 0.025 * side(px) : 0), pz] }), M.seat, x, 0.6, z);
    inserts.forEach(ix => add(roundedBox(0.3, 0.02, 0.42, 0.01), M.insert, x + ix, 0.762, z - 0.01));
    const bk = new THREE.Group(); bk.position.set(x, 0.74, z + 0.28); bk.rotation.x = 0.14; g.add(bk);
    add(roundedBox(w, 0.6, 0.14, 0.05, { warp: (px, py, pz) => [px, py, pz - 0.03 * side(px)] }), M.seat, 0, 0, 0, 0, 0, 0, bk);
    inserts.forEach(ix => add(roundedBox(0.3, 0.44, 0.02, 0.01), M.insert, ix, 0.08, -0.072, 0, 0, 0, bk));
    heads.forEach(hx => {
      add(roundedBox(0.27, 0.17, 0.1, 0.04), M.seat, hx, 0.65, 0.01, 0, 0, 0, bk);
      [-0.08, 0.08].forEach(dx => add(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), M.chrome, hx + dx, 0.625, 0.01, 0, 0, 0, bk));
    });
  };
  seat(D, FZ, 0.5, [0], [0]); seat(P, FZ, 0.5, [0], [0]); seat(0, 1.3, 1.4, [-0.4, 0.4], [-0.38, 0.38]);
  /* 바닥 매트: 앞은 발 놓는 곳, 뒤는 앞좌석과 뒷좌석 사이 */
  [D, P].forEach(x => { add(roundedBox(0.45, 0.012, 0.45, 0.005), M.mat, x, 0.51, -0.42); add(roundedBox(0.45, 0.012, 0.4, 0.005), M.mat, x, 0.51, 0.78); });
  /* 센터 스택 아랫부분 (대시보드와 콘솔을 잇는다) + 콘솔 받침 */
  add(roundedBox(0.3, 0.32, 0.26, 0.03), M.trim, 0, 0.5, -0.6);
  add(roundedBox(0.3, 0.23, 0.95, 0.03), M.trim, 0, 0.51, 0.02);
  /* 콘솔 윗판(z −0.42 ~ 0.12): 컵홀더 구멍 두 개가 7cm 깊이로 뚫린 판. Shape 의 y 는 −z 방향 (윗판 가운데 z −0.15 기준) */
  const top = roundRectShape(0.3, 0.54, 0.03);
  [-0.07, 0.07].forEach(x => { const h = new THREE.Path(); h.absarc(x, -0.17, 0.045, 0, Math.PI * 2, true); top.holes.push(h); });
  const plate = new THREE.ExtrudeGeometry(top, { depth: 0.07, bevelEnabled: false, curveSegments: 20 }); plate.rotateX(-Math.PI / 2);
  add(plate, M.trim, 0, 0.74, -0.15);
  [-0.07, 0.07].forEach(x => {
    add(new THREE.CylinderGeometry(0.044, 0.044, 0.004, 24), M.black, x, 0.742, 0.02);                  // 바닥 고무 깔판
    add(new THREE.TorusGeometry(0.046, 0.004, 6, 28), M.black, x, 0.811, 0.02, Math.PI / 2);            // 가장자리 고무 테
  });
  /* 기어 레버와 부츠 (z −0.3 — 컵홀더와 20cm 떨어져 있다) */
  add(new THREE.CylinderGeometry(0.03, 0.05, 0.04, 12), M.black, 0, 0.83, -0.3);
  g.add(bar([0, 0.82, -0.3], [0.02, 0.97, -0.36], 0.012, M.chrome, 8)); add(new THREE.SphereGeometry(0.032, 12, 10), M.black, 0.02, 0.98, -0.36);
  /* 팔걸이 (컵홀더 뒤) */
  add(roundedBox(0.3, 0.08, 0.36, 0.03), M.seat, 0, 0.74, 0.3);
  /* 대시보드: 윗면이 앞유리 쪽으로 보닛 높이(1.14)까지 낮아진다 */
  add(roundedBox(1.8, 0.36, 0.42, 0.06, { warp: (x, y, z, t) => [x, y - (t > 0.5 ? 0.04 * Math.max(0, -z) / 0.21 : 0), z] }), M.dark, 0, 0.82, -0.9);
  /* 운전석 계기판 + 게이지 두 개 */
  add(roundedBox(0.42, 0.15, 0.02, 0.01), M.black, D, 0.99, -0.69);
  [D - 0.1, D + 0.1].forEach(x => add(new THREE.CylinderGeometry(0.052, 0.052, 0.01, 24), M.ivory, x, 1.065, -0.678, Math.PI / 2));
  /* 가운데 내비 */
  add(roundedBox(0.47, 0.27, 0.025, 0.012), M.black, 0, 0.86, -0.69);
  add(new THREE.PlaneGeometry(0.42, 0.22), M.navi, 0, 0.995, -0.676);
  /* 송풍구: 양 끝에 하나씩 (날개 세 줄) */
  [-0.78, 0.78].forEach(x => {
    add(roundedBox(0.1, 0.05, 0.02, 0.01), M.black, x, 1.08, -0.69);
    [1.093, 1.105, 1.117].forEach(y => add(B(0.088, 0.004, 0.006), M.trim, x, y, -0.68));
  });
  /* 조수석 글로브박스: 내비와 송풍구 사이 */
  add(roundedBox(0.38, 0.15, 0.02, 0.012), M.trim, 0.52, 0.86, -0.69);
  add(roundedBox(0.08, 0.015, 0.012, 0.005), M.chrome, 0.52, 0.985, -0.678);
  /* 핸들: 기둥, 림, 가운데 허브, 살 세 개 + 페달 */
  g.add(bar([D, 0.98, -0.7], [D, 1.05, -0.45], 0.03, M.dark, 8));
  add(new THREE.TorusGeometry(0.18, 0.022, 10, 32), M.dark, D, 1.05, -0.45, -0.45);
  add(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16), M.dark, D, 1.05, -0.45, Math.PI / 2 - 0.45);
  [[D - 0.18, 1.05, -0.45], [D + 0.18, 1.05, -0.45], [D, 0.888, -0.372]].forEach(p => g.add(bar([D, 1.05, -0.45], p, 0.012, M.dark, 6)));
  [D - 0.1, D + 0.1].forEach(x => add(B(0.08, 0.12, 0.02), M.black, x, 0.6, -0.85, -0.5));
  /* 햇빛 가리개 두 장: 헤드라이너 밑 5mm(윗면 y 1.80), 앞끝(z −0.58)이 앞유리에서 약 2.7cm 떨어지게.
     예전 자리(z −0.55)는 앞끝이 앞유리를 뚫고 지붕 앞으로 나와 밖에서 눈썹처럼 보였다. 룸미러 */
  [D, P].forEach(x => add(roundedBox(0.4, 0.025, 0.18, 0.01), M.trim, x, 1.775, -0.49));
  g.add(bar([0, 1.805, -0.58], [0, 1.71, -0.58], 0.008, M.black, 6));
  add(roundedBox(0.26, 0.07, 0.03, 0.015), M.black, 0, 1.64, -0.57);
  /* 문 안쪽: 팔걸이(앞·뒤), 문 손잡이 */
  [-1, 1].forEach(s => {
    [[0.15, 0.55], [1.15, 0.5]].forEach(([z, l]) => add(roundedBox(0.09, 0.05, l, 0.02), M.trim, s * 0.8, 0.995, z));
    add(roundedBox(0.03, 0.03, 0.12, 0.01), M.chrome, s * 0.78, 1.105, -0.2);
  });
  /* 접어 둔 담요와 캠핑 메모 (A5 줄노트 한 장, 위쪽(제목)이 앞유리 쪽).
     1인: 조수석에 담요, 그 위에 메모 (담요 윗면 0.825 에서 2mm).
     멀티: 조수석에도 사람이 앉으므로 메모는 운전석·조수석 사이 가운데 팔걸이 위(윗면 0.82)로, 담요는 뒷좌석 가운데 빈자리로.
     scene.js 의 메모 상호작용은 배치표의 memo 자리를 쓴다 */
  const memoM = smoothM(0xffffff, { map: memoTex, roughness: 0.92 }), memoG = new THREE.PlaneGeometry(0.15, 0.21);
  if (camp().multi) {
    add(roundedBox(0.36, 0.05, 0.32, 0.02), M.blanket, 0, 0.775, 1.3, 0, 0.2);
    add(memoG, memoM, 0, 0.823, 0.3, -Math.PI / 2, 0, 0.2);
  } else {
    add(roundedBox(0.36, 0.05, 0.32, 0.02), M.blanket, P, 0.775, FZ - 0.02, 0, 0.2);
    add(memoG, memoM, P - 0.02, 0.827, FZ - 0.03, -Math.PI / 2, 0, 0.45);
  }
  /* 실내등: 지붕 안쪽(헤드라이너 아랫면 y 1.805) 가운데. 빛 닿는 거리 3.2m — 차 안과 바로 주변만 비춘다. 그림자는 만들지 않는다 */
  add(roundedBox(0.24, 0.025, 0.13, 0.012), M.trim, 0, 1.78, 0.32);
  const lens = add(roundedBox(0.17, 0.012, 0.08, 0.006), M.lens, 0, 1.772, 0.32);
  const light = new THREE.PointLight(0xffe8c8, 0, 3.2, 2); light.position.set(0, 1.68, 0.32); g.add(light);
  g.userData.dome = { light, lens };
  return g;
}

/* ── 자동차: 왜건 (앞이 -z). 전장 4.63 = 보닛 1.2 / 캐빈 2.73 / 짐칸 0.7. 뒷좌석 무릎 공간은 앞좌석이 앞으로 와서 넉넉하다.
   겹치는 박스는 5mm 이상 어긋나게 두어 같은 평면이 생기지 않게 한다 ── */
export function makeCar() {
  const W = ctx.W, g = new THREE.Group();
  /* 차체 색은 applyGear 가 정한다 (테일게이트도 같은 재질이라 함께 바뀐다) */
  const body = new THREE.MeshPhysicalMaterial({ color: 0x8f2b28, roughness: 0.5, metalness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.4 });
  W.carBody = body;
  const dark = std(0x24252a, { roughness: 0.8 }), chrome = std(0xb8bcc2, { metalness: 0.85, roughness: 0.45 }), rubber = std(0x141414, { roughness: 0.95 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x7f9fb8, transparent: true, opacity: 0.28, roughness: 0.03, metalness: 0.0, envMapIntensity: 1.2, side: THREE.DoubleSide });
  /* 세워 둔 차: 전조등·후미등은 꺼져 있다. 유리 질감에 아주 약한 emissive 만 */
  const headM = std(0xd8d2b8, { roughness: 0.25, metalness: 0.1, emissive: 0xfff1c4, emissiveIntensity: 0.08 }), tailM = std(0x7a1a18, { roughness: 0.3, emissive: 0xff2a2a, emissiveIntensity: 0.12 });
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  /* 옆면 4점 유리창: (z,y) 네 점을 x 면에 세운다 — 앞 창은 A필러 기울기를 따른다 */
  const quad = (x, p) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([x, p[0][1], p[0][0], x, p[1][1], p[1][0], x, p[2][1], p[2][0], x, p[0][1], p[0][0], x, p[2][1], p[2][0], x, p[3][1], p[3][0]], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, glass); g.add(m); return m; };
  /* 하부 프레임·사이드실 (차체보다 2cm 넓어 아래 턱이 된다) */
  add(B(1.94, 0.12, 4.55), dark, 0, 0.44, 0.02);
  /* 보닛부 z -2.3 ~ -1.1: 보닛 상판이 벨트라인(1.14)까지 올라와 앞유리 밑단과 만난다 */
  add(B(1.9, 0.5, 1.2), body, 0, 0.66, -1.7);
  add(B(1.84, 0.24, 1.15), body, 0, 1.02, -1.675);
  add(B(1.8, 0.5, 0.03), dark, 0, 0.66, -1.085);                            // 방화벽 (실내에서 보이는 면)
  /* 도어 패널 z -1.1 ~ 1.63, 벨트라인(y 1.15)까지. 안쪽엔 어두운 트림, 위 가장자리에 벨트 몰딩 */
  [-1, 1].forEach(s => { add(B(0.1, 0.74, 2.73), body, s * 0.9, 0.78, 0.265); add(B(0.03, 0.72, 2.7), dark, s * 0.845, 0.78, 0.265); add(B(0.1, 0.03, 2.73), dark, s * 0.9, 1.165, 0.265); });
  /* 짐칸 z 1.63 ~ 2.33: 하부 박스 + 벨트라인까지 옆 패널 (안은 비어 있어 짐이 놓인다) */
  add(B(1.9, 0.5, 0.7), body, 0, 0.66, 1.98);
  [-1, 1].forEach(s => { add(B(0.1, 0.25, 0.7), body, s * 0.9, 1.03, 1.98); add(B(0.1, 0.03, 0.7), dark, s * 0.9, 1.165, 1.98); });
  add(B(1.8, 0.5, 0.03), dark, 0, 0.66, 1.645);                             // 짐칸 앞 격벽
  /* 지붕 z -0.6 ~ 2.35: 차체 폭에 맞춰 넓혀 옆창 윗변을 덮는다 (필러 바깥면 0.945 와 5mm 어긋나게 0.94). 안쪽 헤드라이너 */
  add(B(1.88, 0.07, 2.95), body, 0, 1.86, 0.875); add(B(1.7, 0.02, 2.85), dark, 0, 1.815, 0.875);
  /* 필러: A(기울어짐)·B·C·D — 문 이음새와 같은 z 에 세운다 */
  [-1, 1].forEach(s => {
    add(B(0.09, 0.9, 0.09), dark, s * 0.9, 1.49, -0.84, 0.64);
    add(B(0.09, 0.7, 0.09), dark, s * 0.9, 1.49, 0.35);
    add(B(0.09, 0.7, 0.09), dark, s * 0.9, 1.49, 1.42);
    add(B(0.09, 0.7, 0.09), dark, s * 0.9, 1.49, 2.27, -0.06);
  });
  /* 유리: 앞유리(벨트라인 → 지붕 앞). 옆창 세 장은 필러 두께 한가운데(x 0.925)에 두고,
     가장자리를 필러·벨트 몰딩(y 1.15~1.18)·지붕(1.825 위) 속으로 2~3cm 묻어 틈 없이 끼워진 것처럼 보이게 한다.
     유리면은 상자 속을 직각으로 지나갈 뿐 어떤 면과도 같은 평면에 있지 않아 깜빡이지 않는다 (가장 가까운 면 = 지붕 옆면, 1.5cm).
     앞창의 앞변은 A필러와 같은 기울기 (뒷유리는 테일게이트에) */
  add(new THREE.PlaneGeometry(1.7, 0.87), glass, 0, 1.49, -0.84, 0.64);
  [-1, 1].forEach(s => {
    quad(s * 0.925, [[-1.06, 1.16], [0.33, 1.16], [0.33, 1.83], [-0.56, 1.83]]);
    quad(s * 0.925, [[0.37, 1.16], [1.4, 1.16], [1.4, 1.83], [0.37, 1.83]]);
    quad(s * 0.925, [[1.44, 1.16], [2.25, 1.16], [2.25, 1.83], [1.44, 1.83]]);
  });
  /* 도어 이음새(A·B·C필러 자리)·손잡이 4개·사이드미러.
     손잡이: 앞·뒷문 모두 문 뒤 가장자리에서 0.22m 앞 (앞문 0.35 → 0.13, 뒷문 1.42 → 1.2).
     사이드미러: 다리는 옆창 유리(x 0.925)와 떨어진 바깥(x 0.955~)에, 유리 아래 벨트라인 높이(y 1.15)에 붙이고,
     거울 면은 머리 뒷면에서 5mm 띄운다 (예전엔 다리 안쪽 면이 유리와 같은 평면이라 차 안에서 보면 깜빡였다) */
  [-1, 1].forEach(s => {
    [-1.1, 0.35, 1.42].forEach(z => add(B(0.006, 0.74, 0.012), dark, s * 0.953, 0.78, z));
    [0.13, 1.2].forEach(z => add(B(0.03, 0.03, 0.16), chrome, s * 0.965, 1.0, z));
    add(B(0.12, 0.04, 0.05), dark, s * 1.015, 1.15, -0.72); add(B(0.22, 0.13, 0.11), dark, s * 1.14, 1.2, -0.72);
    add(new THREE.PlaneGeometry(0.19, 0.1), chrome, s * 1.14, 1.2, -0.66, 0, 0, 0);
  });
  /* 루프 레일 */
  [-1, 1].forEach(s => { g.add(bar([s * 0.75, 1.905, -0.35], [s * 0.75, 1.905, 2.2], 0.02, chrome, 8)); [-0.3, 0.9, 2.15].forEach(z => add(B(0.06, 0.03, 0.1), dark, s * 0.75, 1.905, z)); });
  /* 앞: 범퍼·그릴·전조등·번호판 — 전부 차체 앞면(z -2.3) 바깥에 */
  add(B(1.92, 0.14, 0.12), chrome, 0, 0.5, -2.37);
  add(B(0.9, 0.24, 0.05), dark, 0, 0.82, -2.335);
  [-1, 1].forEach(s => add(B(0.32, 0.15, 0.06), headM, s * 0.62, 0.88, -2.335));
  add(B(0.44, 0.12, 0.02), smoothM(0xe8e8e8), 0, 0.5, -2.44);
  /* 뒤: 범퍼·후미등·번호판·머플러 */
  add(B(1.92, 0.14, 0.12), chrome, 0, 0.5, 2.41);
  [-1, 1].forEach(s => add(B(0.34, 0.13, 0.05), tailM, s * 0.64, 0.76, 2.355));
  add(B(0.44, 0.12, 0.02), smoothM(0xe8e8e8), 0, 0.7, 2.345);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10), chrome, 0.6, 0.38, 2.4, Math.PI / 2);
  /* 바퀴 (축거 3.0) + 휠 아치 몰딩 */
  [[-1.0, -1.45], [1.0, -1.45], [-1.0, 1.55], [1.0, 1.55]].forEach(([x, z]) => {
    add(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18), rubber, x, 0.36, z, 0, 0, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 10), chrome, x, 0.36, z, 0, 0, Math.PI / 2);
    add(new THREE.TorusGeometry(0.42, 0.05, 6, 16, Math.PI), dark, x * 0.97, 0.36, z, 0, Math.PI / 2, 0);
  });

  /* ── 실내: 좌석·대시보드·콘솔·핸들·실내등 (makeCarInterior).
     둥근 부품이 많아 면이 각지지 않도록 flatShading 이 없는 재질(smoothM)을 쓴다 ── */
  const trim = smoothM(0x2e3036, { roughness: 0.85 }), carpet = cloth(0x1e2024, 4);
  const inner = makeCarInterior({
    seat: cloth(0x3d4249, 2), insert: cloth(0x2e3238, 2), frame: smoothM(0x1c1d21, { roughness: 0.8 }), trim,
    dark: smoothM(0x24252a, { roughness: 0.8 }), black: smoothM(0x141416, { roughness: 0.5 }), chrome: smoothM(0xb8bcc2, { metalness: 0.85, roughness: 0.45 }),
    ivory: smoothM(0xd8dfe8, { roughness: 0.6 }), mat: cloth(0x17181b, 4), blanket: cloth(0x4b5a3f, 3), navi: new THREE.MeshBasicMaterial({ map: naviTex }),
    lens: smoothM(0xf2ede4, { roughness: 0.3, emissive: 0xfff0d8, emissiveIntensity: 0 }),
  });
  g.add(inner); W.dome = inner.userData.dome;
  /* 짐칸: 바닥·옆 트림·쿨러·가방 */
  add(B(1.6, 0.02, 0.68), carpet, 0, 0.925, 1.99);
  [-1, 1].forEach(s => add(B(0.06, 0.3, 0.66), trim, s * 0.85, 1.07, 1.99));
  const cooler = new THREE.Mesh(B(0.5, 0.26, 0.35), smoothM(0x3d6f9e)); cooler.position.set(-0.4, 1.065, 2.0); g.add(cooler);
  const bag = new THREE.Mesh(B(0.45, 0.22, 0.4), cloth(0x6b5a3e, 3)); bag.position.set(0.4, 1.045, 2.05); g.add(bag);
  /* 테일게이트: 지붕 뒤 힌지에서 아래로 내려온 패널 + 뒷유리. main.js 가 rotation.x 를 -1.55 로 돌려 위로 연다 */
  const lid = new THREE.Group(); lid.position.set(0, 1.845, 2.33);
  const lidM = new THREE.Mesh(B(1.8, 0.6, 0.06), body); lidM.position.set(0, -0.64, 0); lid.add(lidM);
  const lidG = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.34), glass); lidG.position.set(0, -0.18, 0.005); lid.add(lidG);
  const lidH = new THREE.Mesh(B(0.2, 0.03, 0.03), chrome); lidH.position.set(0, -0.5, 0.04); lid.add(lidH);
  g.add(lid); W.trunkLid = lid;
  shadowed(g); g.traverse(o => { if (o.material === glass) o.castShadow = false; }); applyGear(); return g;
}

/* ── 아이스박스: 원점 = 바닥 가운데, 앞(걸쇠 쪽) = +z. 크기 0.57 × 0.45 × 0.40
   M: body(몸통) · lid(뚜껑·손잡이·걸쇠) · dark(바닥 고무 띠) · trim(경첩) ── */
function makeCooler(M) {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; };
  /* 바닥 고무 띠 → 몸통. 뚜껑은 몸통 위에 바로 얹혀, 둘의 둥근 모서리가 만나는 자리에 자연스러운 홈이 생긴다 */
  add(roundedBox(0.56, 0.035, 0.39, 0.012), M.dark, 0, 0, 0);
  add(roundedBox(0.55, 0.36, 0.38, 0.03), M.body, 0, 0.02, 0);
  /* 앞면의 살짝 도드라진 판 (사출 성형 느낌) */
  add(roundedBox(0.42, 0.2, 0.014, 0.006), M.body, 0, 0.09, 0.19);
  /* 안쪽: 뚜껑이 들릴 때 보이는 어두운 바닥 (닫혀 있으면 뚜껑 속에 묻힌다) */
  add(new THREE.ShapeGeometry(roundRectShape(0.49, 0.32, 0.02)).rotateX(-Math.PI / 2), M.dark, 0, 0.3805, 0);
  /* 뚜껑: 뒤쪽 경첩(z −0.2)을 축으로 열린다. 가운데가 8mm 부풀어 있고, 걸쇠 윗부분이 함께 움직인다.
     g.userData.lid 를 main.js 가 돌린다 (아이스박스에서 꼬치를 꺼내거나 넣을 때 열렸다 닫힌다) */
  const lid = new THREE.Group(); lid.position.set(0, 0.38, -0.2); g.add(lid); g.userData.lid = lid;
  const lidPart = (geo, x, y, z) => { const m = new THREE.Mesh(geo, M.lid); m.position.set(x, y - 0.38, z + 0.2); lid.add(m); return m; };
  lidPart(roundedBox(0.57, 0.07, 0.4, 0.025, { dome: 0.008 }), 0, 0.38, 0);
  /* 뒤 경첩 두 개, 앞 걸쇠(몸통 쪽 받침 + 뚜껑 가장자리를 붙잡는 윗부분) */
  [-0.16, 0.16].forEach(x => add(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 10), M.trim, x, 0.378, -0.204, 0, 0, Math.PI / 2));
  add(new THREE.BoxGeometry(0.07, 0.05, 0.018), M.lid, 0, 0.355, 0.196);
  lidPart(new THREE.BoxGeometry(0.05, 0.012, 0.022), 0, 0.393, 0.205);
  /* 양옆 손잡이: 받침 두 개 + 가로 막대 */
  [-1, 1].forEach(s => {
    [-0.085, 0.085].forEach(z => add(new THREE.BoxGeometry(0.03, 0.04, 0.026), M.lid, s * 0.285, 0.3, z));
    add(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 10), M.lid, s * 0.302, 0.3, 0, Math.PI / 2);
  });
  return g;
}

/* ── 배낭 ──
   원점 = 바닥 가운데, 앞(주머니 쪽) = +z, 등판(어깨끈 쪽) = −z, 머그 쪽 = −x, 물병 쪽 = +x. (makeProps 에서 1.15배로 키운다)
   몸통·덮개·앞주머니는 둥근 상자(roundedBox)에 테이퍼·불룩함을 입혀 만든다 — 노멀이 변형을 따라가 가로 띠가 생기지 않는다.
   끈·지퍼의 점은 이 둥근 상자의 실제 표면에서 끈 두께만큼 바깥에 잡혀 있다.
   M: 재질 묶음 (body·dark·pocket·strap·web·buckle·metal·mesh·bottle·pad·padIn·mug·rim) */
function makeBackpack(M) {
  const g = new THREE.Group(), V = THREE.Vector3;
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; };
  /* 납작한 끈: 곡선을 따라가는 튜브의 단면을 한 축(wide: 0=x, 1=y)으로만 넓힌다 */
  const strap = (pts, wide, a, b, mat) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(q => new V(q[0], q[1], q[2]))), SEG = 24, RAD = 8;
    const geo = new THREE.TubeGeometry(curve, SEG, 1, RAD, false), p = geo.attributes.position, P = new V(), o = [0, 0, 0];
    for (let i = 0; i <= SEG; i++) {
      curve.getPointAt(i / SEG, P);
      for (let j = 0; j <= RAD; j++) {
        const k = i * (RAD + 1) + j; o[0] = p.getX(k) - P.x; o[1] = p.getY(k) - P.y; o[2] = p.getZ(k) - P.z;
        for (let c = 0; c < 3; c++) o[c] *= c === wide ? a : b;
        p.setXYZ(k, P.x + o[0], P.y + o[1], P.z + o[2]);
      }
    }
    geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat || M.web); g.add(m); return m;
  };

  /* 몸통: 바닥에 바로 선다. 위로 갈수록 살짝 좁아지고, 앞(+z)은 짐이 차서 불룩, 등판(−z)은 평평하게 */
  const BW = 0.34, BH = 0.46, BD = 0.2, BY = 0.02, LY = BY + BH - 0.06;
  add(roundedBox(BW, BH, BD, 0.05, { warp: (x, y, z, t) => [x * (1 - 0.12 * t), y, z > 0 ? z + 0.03 * Math.sin(Math.PI * t) * (1 - Math.min(1, Math.abs(x) / (BW / 2))) : z * 0.92] }), M.body, 0, BY, 0);
  /* 상단 덮개: 몸통보다 살짝 크고, 앞쪽이 아래로 늘어진다 */
  add(roundedBox(0.33, 0.1, 0.23, 0.045, { warp: (x, y, z) => [x, y - (z > 0 ? 0.025 * (z / 0.115) ** 2 : 0), z] }), M.dark, 0, LY, 0.012);
  /* 덮개 위에 묶은 돌돌 만 매트 + 고정 끈 두 줄 */
  const RY = LY + 0.1 + 0.058;
  add(new THREE.CylinderGeometry(0.065, 0.065, 0.42, 24), M.pad, 0, RY, -0.008, 0, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.028, 0.028, 0.424, 12), M.padIn, 0, RY, -0.008, 0, 0, Math.PI / 2);
  [-0.13, 0.13].forEach(x => add(new THREE.TorusGeometry(0.067, 0.005, 6, 24), M.web, x, RY, -0.008, 0, Math.PI / 2, 0));
  /* 앞주머니 + 지퍼 */
  add(roundedBox(0.24, 0.2, 0.06, 0.028, { warp: (x, y, z, t) => [x, y, z > 0 ? z + 0.01 * Math.sin(Math.PI * t) : z] }), M.pocket, 0, 0.06, 0.128);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V(-0.095, 0.222, 0.166), new V(0, 0.226, 0.168), new V(0.095, 0.222, 0.166)]), 12, 0.003, 5, false), M.metal, 0, 0, 0);
  /* 덮개를 잡아 주는 앞 끈 두 줄 + 버클.
     매트 밑(덮개 윗면)에서 나와 덮개 윗면 → 둥근 앞 모서리 → 덮개 앞면 → 몸통 앞면을 따라 내려간다 */
  [-0.085, 0.085].forEach(x => {
    strap([[x, 0.522, 0.03], [x, 0.517, 0.065], [x, 0.513, 0.086], [x, 0.5, 0.106], [x, 0.477, 0.124], [x, 0.45, 0.13], [x, 0.415, 0.124], [x, 0.37, 0.113], [x, 0.31, 0.117]], 0, 0.014, 0.003);
    add(new THREE.BoxGeometry(0.036, 0.024, 0.01), M.buckle, x, 0.37, 0.12);
  });
  /* 옆면 압축 끈: 왼쪽(−x) 두 줄, 오른쪽(+x) 위 한 줄. hw = 그 높이의 몸통 반폭(테이퍼 반영) */
  [[0.19, 0.1625], [0.35, 0.1554]].forEach(([y, hw]) => {
    strap([[-hw + 0.011, y, 0.085], [-hw - 0.004, y, 0], [-hw + 0.008, y, -0.075]], 1, 0.012, 0.003);
    add(new THREE.BoxGeometry(0.01, 0.026, 0.034), M.buckle, -hw - 0.004, y, 0.05);
  });
  strap([[0.1444, 0.35, 0.085], [0.1594, 0.35, 0], [0.1474, 0.35, -0.075]], 1, 0.012, 0.003);
  /* 오른쪽 그물 주머니 + 물병 */
  add(new THREE.CylinderGeometry(0.047, 0.043, 0.12, 18, 1, true), M.mesh, 0.205, 0.1, 0.005);
  add(new THREE.CylinderGeometry(0.036, 0.036, 0.2, 18), M.bottle, 0.205, 0.145, 0.005);
  add(new THREE.CylinderGeometry(0.021, 0.024, 0.03, 14), M.buckle, 0.205, 0.26, 0.005);
  add(new THREE.TorusGeometry(0.012, 0.003, 6, 12), M.buckle, 0.205, 0.283, 0.005);
  /* 등판: 패드 어깨끈 두 줄 + 가슴끈, 아래엔 허리벨트, 덮개 뒤엔 손잡이 */
  [-0.075, 0.075].forEach(x => strap([[x, 0.46, -0.075], [x, 0.4, -0.105], [x, 0.26, -0.115], [x, 0.12, -0.105], [x, 0.06, -0.08]], 0, 0.028, 0.011, M.strap));
  add(new THREE.BoxGeometry(0.16, 0.014, 0.006), M.web, 0, 0.32, -0.124);
  strap([[-0.165, 0.1, -0.06], [-0.15, 0.09, -0.095], [0, 0.085, -0.11], [0.15, 0.09, -0.095], [0.165, 0.1, -0.06]], 1, 0.026, 0.012, M.strap);
  add(new THREE.TorusGeometry(0.03, 0.006, 6, 14, Math.PI), M.web, 0, 0.45, -0.115);
  /* 왼쪽 끈에 카라비너로 매단 법랑 머그 */
  add(new THREE.TorusGeometry(0.012, 0.0025, 6, 14), M.metal, -0.172, 0.17, 0.05, 0, Math.PI / 2, 0);
  const mug = new THREE.Group(); mug.position.set(-0.215, 0.115, 0.05); mug.rotation.z = 0.35; g.add(mug);
  mug.add(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.031, 0], [0.034, 0.004], [0.034, 0.062], [0.031, 0.062], [0.031, 0.006], [0, 0.006]].map(([x, y]) => new THREE.Vector2(x, y)), 24), M.mug));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.0325, 0.0022, 6, 24), M.rim); rim.rotation.x = Math.PI / 2; rim.position.y = 0.062; mug.add(rim);
  const hd = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0035, 6, 12, Math.PI), M.mug); hd.position.set(0.034, 0.034, 0); hd.rotation.z = -Math.PI / 2; mug.add(hd);
  return g;
}

/* ── 쿨러, 배낭, 장작더미, 도끼 박힌 그루터기, 잔가지 ── */
export function makeProps() {
  const scene = ctx.scene, R = stream('props'), cp = camp();
  /* 아이스박스: 걸쇠가 있는 앞면이 캠프 가운데를 보도록 돌려 둔다 */
  const cooler = makeCooler({
    body: smoothM(0x3d6f9e, { roughness: 0.55 }), lid: smoothM(0xdde6ee, { roughness: 0.5 }),
    dark: smoothM(0x2a2c30, { roughness: 0.8 }), trim: smoothM(0x9aa3ab, { roughness: 0.45, metalness: 0.2 }),
  });
  cooler.position.set(cp.cooler[0], 0, cp.cooler[1]); cooler.rotation.y = -1.8; scene.add(shadowed(cooler)); ctx.W.coolerLid = cooler.userData.lid;
  /* 배낭: 게임 질감(천 노멀)을 입힌 재질로 makeBackpack 을 만들고 1.15배로 키운다 (높이 약 75cm).
     머그가 아이스박스와 붙어 보이지 않게 아이스박스 반대쪽으로 조금 떼어 놓는다 (걷기 충돌·접지 그림자도 캠프 배치표의 이 자리를 쓴다) */
  const pack = makeBackpack({
    body: cloth(0x4d6b3a, 3), dark: cloth(0x3e5730, 3), pocket: cloth(0x46633a, 3),
    strap: cloth(0x2c3029, 2), web: smoothM(0x25272a, { roughness: 0.8 }), buckle: smoothM(0x141414, { roughness: 0.4 }),
    metal: METAL(), mesh: cloth(0x2a2f2a, 6, { side: THREE.DoubleSide }), bottle: smoothM(0x6a8fa8, { metalness: 0.5, roughness: 0.35 }),
    pad: cloth(0xb8743a, 4), padIn: smoothM(0x6a4020, { roughness: 0.9 }),
    mug: smoothM(0xece6d6, { roughness: 0.35, side: THREE.DoubleSide }), rim: smoothM(0x24405e, { roughness: 0.35 }),
  });
  pack.scale.setScalar(1.15); pack.position.set(cp.pack[0], 0, cp.pack[1]); pack.rotation.y = -0.6; scene.add(shadowed(pack));

  const bark = smoothM(0x5a3d28, Object.assign({ roughness: 0.95 }, tex('bark', 1, 1, 0.5))), cut = smoothM(0xc9a97c, Object.assign({ roughness: 0.85 }, tex('wood', 1, 1, 0.3)));
  const pile = new THREE.Group();
  [[-0.24, -0.08, 0.08, 0.24], [-0.16, 0, 0.16], [-0.08, 0.08]].forEach((zs, r) => zs.forEach(z => {
    const rad = R.rnd(0.068, 0.082), l = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, R.rnd(0.5, 0.6), 10), [bark, cut, cut]);
    l.rotation.set(R.rnd(0, 6.3), R.rnd(-0.05, 0.05), Math.PI / 2); l.position.set(R.rnd(-0.03, 0.03), 0.075 + r * 0.139, z); pile.add(l);
  }));
  pile.position.set(cp.pile[0], 0, cp.pile[1]); pile.rotation.y = -0.35; scene.add(shadowed(pile)); contactShadow(cp.pile[0], cp.pile[1], 0.95, 0.8, 0.6);

  const stump = new THREE.Group();
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.32, 12), [bark, cut, cut]); st.position.y = 0.16; stump.add(st);
  {
    /* 그루터기에 박힌 도끼: 장작 패기 때 드는 것과 같은 모델(makeAxe).
       날 가운데가 윗면(y 0.32)에서 3cm 박히고, 자루는 31° 위로 비스듬히 월드 +x 쪽(캠프 반대편)으로 뻗는다.
       장작을 패는 동안에는 chop.js 가 이 도끼(holder)를 숨기고 같은 모양의 작업용 도끼를 보여 준다 */
    const holder = new THREE.Group(), axe = makeAxe(), tilt = -0.55, c = Math.cos(tilt), s = Math.sin(tilt);
    axe.rotation.x = tilt;
    axe.position.set(0, 0.32 - 0.03 - (AXE_EDGE.y * c - AXE_EDGE.z * s), -(AXE_EDGE.y * s + AXE_EDGE.z * c));
    holder.add(axe); holder.rotation.y = Math.PI / 2 - 0.5; stump.add(holder); ctx.W.stumpAxe = holder;
    /* 칼자국은 도끼를 들어도 남도록 그루터기에 붙인다 */
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, 0.17), std(0x1a1410)); slot.position.set(0, 0.322, 0); slot.rotation.y = holder.rotation.y; stump.add(slot);
  }
  stump.position.set(cp.stump[0], 0, cp.stump[1]); stump.rotation.y = 0.5; scene.add(shadowed(stump)); contactShadow(cp.stump[0], cp.stump[1], 0.55, 0.55, 0.6);

  for (let i = 0; i < 6; i++) { const x = cp.pile[0] + R.rnd(-0.35, 0.65), z = cp.pile[1] + R.rnd(-0.4, 0.4), a = R.rnd(0, 6.3), L = R.rnd(0.18, 0.32); scene.add(shadowed(bar([x - Math.cos(a) * L / 2, 0.012, z - Math.sin(a) * L / 2], [x + Math.cos(a) * L / 2, 0.012, z + Math.sin(a) * L / 2], R.rnd(0.008, 0.014), bark, 6))); }
  for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(R.rnd(0.06, 0.12), 0.012, R.rnd(0.03, 0.06)), bark); c.position.set(cp.pile[0] + R.rnd(-0.25, 0.75), 0.008, cp.pile[1] + R.rnd(-0.35, 0.45)); c.rotation.set(R.rnd(-0.2, 0.2), R.rnd(0, 6.3), 0); scene.add(shadowed(c)); }
}

/* ── 해변 유목: 원점 = 바닥 가운데, 길이 방향 = x. scene.js 가 모래 위에 3개 놓는다 ──
   단면이 찌그러지고, 결을 따라 꼬인 깊은 갈라짐 여섯 줄, 뿌리 쪽이 굵게 퍼지고 반대쪽으로 가늘어진다.
   색: 빛바랜 회갈색 바탕에 크고 불규칙한 얼룩, 갈라진 틈은 어둡게.
   양끝: 부러지고 닳은 단면이 안쪽으로 오목하게 파여 있다 — 가장자리는 들쭉날쭉, 가운데로 갈수록 어두운 속살.
   옆에 부러진 곁가지 하나. seed(0..1)가 같으면 같은 모양 */
function driftwoodGeo(len, seed) {
  const V3 = THREE.Vector3;
  let st = Math.floor(seed * 1e6) % 2147483646 + 1; const rand = () => (st = st * 16807 % 2147483647) / 2147483647;
  const BASE = hexRGB(0xa89e8f), BASE2 = hexRGB(0x8c8174), GROOVE = hexRGB(0x564e44), CUT = hexRGB(0xb39d7e), CORE = hexRGB(0x6e5d48);
  const pos = [], col = [], uv = [], idx = [];
  const limb = (pts, r0, ph, flare) => {
    const curve = new THREE.CatmullRomCurve3(pts), NU = 40, NV = 14, fr = curve.computeFrenetFrames(NU, false), P = new V3(), o = pos.length / 3;
    const knotT = 0.25 + rand() * 0.5, knotA = rand() * Math.PI * 2, ph2 = rand() * 6;
    for (let i = 0; i <= NU; i++) {
      const t = i / NU; curve.getPointAt(t, P);
      const N = fr.normals[i], Bn = fr.binormals[i];
      const body = (1.1 - 0.35 * t) * (1 + 0.07 * Math.sin(t * 9 + ph)) * (1 + flare * Math.pow(Math.max(0, 1 - t / 0.14), 2));
      const brk = t < 0.04 || t > 0.96;
      for (let j = 0; j <= NV; j++) {
        const a = j / NV * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const shape = 1 + 0.13 * Math.sin(2 * a + ph + t * 2) + 0.07 * Math.sin(3 * a + ph * 2);
        const groove = Math.pow(0.5 + 0.5 * Math.sin(a * 6 + t * 5 + ph), 5);
        const da = Math.abs(((a - knotA) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        const knot = Math.exp(-(((t - knotT) / 0.04) ** 2) - (da / 0.5) ** 2);
        let r = r0 * body * shape * (1 - 0.13 * groove + 0.22 * knot);
        if (brk) r *= 0.82 + 0.28 * (0.5 + 0.5 * Math.sin(a * 5 + ph * 3 + i * 1.7));      // 부러진 끝의 들쭉날쭉한 테두리
        pos.push(P.x + r * (ca * N.x + sa * Bn.x), P.y + r * (ca * N.y + sa * Bn.y), P.z + r * (ca * N.z + sa * Bn.z));
        /* 얼룩: 길이·둘레 방향으로 아주 느리게 바뀌는 두 물결을 곱해 크고 불규칙한 반점만 남긴다 */
        const blot = sstep(0.1, 0.7, 0.5 + 0.5 * Math.sin(t * 5.3 + ph2) * Math.cos(a * 1.3 + t * 2.7 + ph));
        col.push(...mix3(mix3(BASE, BASE2, blot), GROOVE, Math.min(1, groove * 0.85 + knot * 0.4))); uv.push(t * 4, j / NV);
      }
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = o + i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    /* 양끝: 안쪽으로 오목하게 파인 단면 — 테두리 → 중간 고리(60% 지름, 조금 들어감) → 가운데(가장 깊음) */
    [[0, -1], [NU, 1]].forEach(([i, sgn]) => {
      curve.getPointAt(i / NU, P); const Tn = fr.tangents[i], dep = r0 * (0.3 + 0.2 * rand()), ring = o + i * (NV + 1), inner = pos.length / 3;
      for (let j = 0; j <= NV; j++) {
        const q = ring + j;
        pos.push(P.x + (pos[q * 3] - P.x) * 0.6 - Tn.x * sgn * dep * 0.55, P.y + (pos[q * 3 + 1] - P.y) * 0.6 - Tn.y * sgn * dep * 0.55, P.z + (pos[q * 3 + 2] - P.z) * 0.6 - Tn.z * sgn * dep * 0.55);
        col.push(...CUT); uv.push(0.5, 0.5);
      }
      const cI = pos.length / 3; pos.push(P.x - Tn.x * sgn * dep, P.y - Tn.y * sgn * dep, P.z - Tn.z * sgn * dep); col.push(...CORE); uv.push(0.5, 0.5);
      for (let j = 0; j < NV; j++) {
        const r0i = ring + j, r1i = ring + j + 1, i0 = inner + j, i1 = inner + j + 1;
        if (sgn > 0) idx.push(i0, r0i, r1i, i0, r1i, i1, cI, i0, i1); else idx.push(i0, r1i, r0i, i0, i1, r1i, cI, i1, i0);
      }
    });
  };
  const r0 = 0.09 + rand() * 0.04, p1 = rand() * 6, p2 = rand() * 6, pts = [];
  for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(new V3(-len / 2 + len * t, r0 + 0.04 * Math.sin(t * 4 + p1), 0.07 * len * Math.sin(t * 2.4 + p2))); }
  limb(pts, r0, rand() * 6, 0.3);
  const bp = new THREE.CatmullRomCurve3(pts).getPointAt(0.3 + rand() * 0.4), side = rand() < 0.5 ? -1 : 1, bl = len * (0.18 + rand() * 0.12);
  limb([bp.clone(), bp.clone().add(new V3(bl * 0.3, r0 * 0.5, side * bl * 0.5)), bp.clone().add(new V3(bl * 0.55, r0 * 0.7, side * bl))], r0 * 0.45, rand() * 6, 0);
  const g = new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); return sitOnGround(g);
}
export function makeDriftwood(len, seed) {
  return shadowed(new THREE.Mesh(driftwoodGeo(len, seed), smoothM(0xffffff, { roughness: 0.95, vertexColors: true })));
}


/* ── 등대: 바위섬 위 콘크리트 기초, 흰 탑에 빨간 띠, 난간·등롱·빨간 지붕, 관리사. 밤에만 켜지고 광선 두 줄기가 돈다 ── */
const beamTex = canvasTex(256, 32, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,.6)'); gr.addColorStop(0.25, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-in'; g.fillStyle = v; g.fillRect(0, 0, w, h);
});
export function makeLighthouse() {
  const W = ctx.W, g = new THREE.Group(), R = stream('lighthouse');
  const white = smoothM(0xf2f0ea, { roughness: 0.7 }), red = smoothM(0xb8322a, { roughness: 0.6 }), dark = std(0x2a2c30, { roughness: 0.6 }), concrete = std(0x8d8a82, { roughness: 0.95 });
  const rock = new THREE.Mesh(jitter(new THREE.DodecahedronGeometry(13, 1), 0.25), std(0x5a5f66, tex('rock', 3, 3, 0.5))); rock.scale.set(1.3, 0.5, 1); rock.position.y = -2.5; g.add(rock);
  for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(jitter(new THREE.DodecahedronGeometry(R.rnd(2, 4), 0), 0.4), std(0x555a60, tex('rock', 2, 2, 0.5))); const a = R.rnd(0, 6.3), d = R.rnd(12, 17); r.position.set(Math.cos(a) * d, R.rnd(-1.5, 0.5), Math.sin(a) * d * 0.8); r.rotation.set(R.rnd(0, 3), R.rnd(0, 3), 0); g.add(r); }
  const top = 4.0;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 3.2, 18), concrete); base.position.y = top - 1.4; g.add(base);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.2, 7.2), concrete); slab.position.set(4.6, top - 1.4, 2.5); g.add(slab);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.8, 12, 18), white); tower.position.y = top + 6; g.add(tower);
  const rAt = y => 1.8 - 0.4 * (y / 12) + 0.06;
  [3, 6.6].forEach(h => { const b = new THREE.Mesh(new THREE.CylinderGeometry(rAt(h + 0.75), rAt(h - 0.75), 1.5, 18), red); b.position.y = top + h; g.add(b); });
  const gal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.9, 0.35, 18), dark); gal.position.y = top + 12.1; g.add(gal);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.05, 6, 24), dark); rail.rotation.x = Math.PI / 2; rail.position.y = top + 13.1; g.add(rail);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add(bar([Math.cos(a) * 2.05, top + 12.3, Math.sin(a) * 2.05], [Math.cos(a) * 2.05, top + 13.1, Math.sin(a) * 2.05], 0.03, dark, 4)); }
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fb8cc, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })); glass.position.y = top + 13.5; g.add(glass);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.add(bar([Math.cos(a) * 1.15, top + 12.3, Math.sin(a) * 1.15], [Math.cos(a) * 1.15, top + 14.7, Math.sin(a) * 1.15], 0.05, dark, 4)); }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.4, 16), red); cap.position.y = top + 15.4; g.add(cap);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), new THREE.MeshBasicMaterial({ color: 0x8c8a80 })); lamp.position.y = top + 13.5; g.add(lamp);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffe6a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); glow.position.y = top + 13.5; glow.scale.setScalar(8); g.add(glow);
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: 0xffe9b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const pivot = new THREE.Group(); pivot.position.y = top + 13.5; g.add(pivot);
  const beams = [0, Math.PI].map(a => { const b = new THREE.Mesh(new THREE.PlaneGeometry(140, 7), beamMat); b.position.set(Math.cos(a) * 70, 0, Math.sin(a) * 70); b.rotation.y = -a; b.frustumCulled = false; pivot.add(b); return b; });
  const house = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3, 5), white); house.position.set(4.6, top + 1.5, 2.5); g.add(house);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, 3.2, 1.8, 4), red); roof.scale.set(1, 1, 1.3); roof.rotation.y = Math.PI / 4; roof.position.set(4.6, top + 3.9, 2.5); g.add(roof);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ color: 0x4a5560 })); win.position.set(6.71, top + 1.8, 2.0); win.rotation.y = Math.PI / 2; g.add(win);
  shadowed(g); [glass, glow, lamp, rock, ...beams].forEach(o => { o.castShadow = false; }); [glass, glow, lamp, ...beams].forEach(o => { o.userData.noAO = true; });
  W.lighthouse = { group: g, pivot, glow, beamMat, lamp, win };
  return g;
}
const _lhD = new THREE.Vector3();
export function updateLighthouse(T) {
  const W = ctx.W, L = W.lighthouse; if (!L) return;
  const on = smooth(0.15, 0.5, W.tm.stars);
  L.pivot.rotation.y = T * 0.785;
  L.beamMat.opacity = 0.14 * on;
  L.lamp.material.color.setHex(on > 0.05 ? 0xfff1c0 : 0x8c8a80); L.win.material.color.setHex(on > 0.05 ? 0xffd28a : 0x4a5560);
  _lhD.copy(ctx.camera.position).sub(L.group.position); _lhD.y = 0; _lhD.normalize();
  const a = L.pivot.rotation.y, dot = Math.abs(_lhD.x * Math.cos(a) - _lhD.z * Math.sin(a)), flash = Math.pow(Math.max(0, (dot - 0.94) / 0.06), 1.5);
  L.glow.material.opacity = on * (0.12 + 0.85 * flash); L.glow.scale.setScalar(8 + 22 * flash);
}

/* ── 마시멜로 꼬치 ──
   원점 = 손이 쥐는 자리, 꼬치는 −z 로 약 0.53m 뻗는다.
   손잡이 쪽 30% 는 껍질이 남은 생가지, 나머지는 껍질을 벗긴 밝은 나무, 끝으로 갈수록 불에 그을렸다.
   마시멜로는 캠핑용 큰 것(지름 6.4cm·길이 5.8cm — MR·MH 로 정한다). 원점에서 MARSH_AT 에 꿰여 있고 꼬치 끝이 약 1cm 삐져나온다.
   익음(userData.cook = 불에 댄 초)에 따라 셰이더가 흰색 → 크림 → 금빛 → 황갈색 → 검은 그을음으로 물들인다.
   노이즈를 섞어 한꺼번에 변하지 않고 군데군데·모서리부터 번지며, 금빛일 때 윤기가 돈다.
   익을수록 조금 부풀고 겉이 쭈글쭈글해지며, 타면 쪼그라들고 갈라진 틈이 보인다. 불이 붙으면(setBurn) 틈이 빨갛게 빛나고 끝에 작은 불꽃이 선다 */
export const MARSH_AT = 0.49;
const MR = 0.032, MH = 0.029;
function marshGeo() {
  const R = MR, H = MH, F = 0.011, B = 0.0014, D = 0.0018, V2 = THREE.Vector2, pts = [];
  /* 옆에서 본 윤곽: 아랫면(가운데가 꼬치 자리로 살짝 눌림) → 둥근 모서리 → 살짝 볼록한 옆면 → 둥근 모서리 → 윗면 */
  for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(new V2(t * (R - F), -H + D * (1 - t) ** 2)); }
  for (let i = 1; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI / 2; pts.push(new V2(R - F + F * Math.cos(a), -H + F + F * Math.sin(a))); }
  for (let i = 1; i < 10; i++) { const u = i / 10; pts.push(new V2(R + B * Math.sin(Math.PI * u), -H + F + u * (2 * H - 2 * F))); }
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; pts.push(new V2(R - F + F * Math.cos(a), H - F + F * Math.sin(a))); }
  for (let i = 1; i <= 5; i++) { const t = 1 - i / 5; pts.push(new V2(t * (R - F), H - D * (1 - t) ** 2)); }
  const g = new THREE.LatheGeometry(pts, 40); g.rotateX(Math.PI / 2);
  /* 손으로 만든 듯 살짝 찌그러뜨린다. 둘레 방향 사인만 써서 이음매(각도 0 = 2π)에서 어긋나지 않는다. 노멀은 선반 노멀 그대로 (변형이 2% 안팎이라 충분) */
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), k = 1 + 0.02 * Math.sin(3 * a + 1.3) + 0.012 * Math.sin(5 * a + z * 90); p.setXY(i, x * k, y * k); }
  return g;
}
function marshMat() {
  const u = { uCook: { value: 0 }, uBurn: { value: 0 }, uSeed: { value: Math.random() * 50 } };
  const m = smoothM(0xffffff, { roughness: 0.9, normalMap: T.foliage.normalMap, normalScale: new THREE.Vector2(0.12, 0.12) });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vMP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMP=position;');
    sh.fragmentShader = NOISE_GLSL + 'varying vec3 vMP;uniform float uCook,uBurn,uSeed;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mkN=vnoise(vMP.xz*150.0+uSeed)*0.6+vnoise(vMP.yz*150.0-uSeed)*0.4;
        float mkN2=vnoise(vMP.xz*420.0+uSeed*2.0)*0.5+vnoise(vMP.yz*420.0+7.0)*0.5;
        float mkA=abs(vMP.z)/${MH.toFixed(4)},mkR=length(vMP.xy)/${MR.toFixed(4)};
        float mkRim=smoothstep(0.7,1.0,mkA)*smoothstep(0.55,1.0,mkR);
        float mkC=uCook*(0.78+0.34*mkN+0.2*mkRim)+0.04*(mkN2-0.5)*step(0.05,uCook);
        vec3 mkCol=vec3(0.96,0.95,0.92);
        mkCol=mix(mkCol,vec3(0.93,0.8,0.55),smoothstep(0.06,0.4,mkC));
        mkCol=mix(mkCol,vec3(0.78,0.47,0.17),smoothstep(0.36,0.76,mkC));
        mkCol=mix(mkCol,vec3(0.45,0.2,0.06),smoothstep(0.72,1.02,mkC));
        mkCol=mix(mkCol,vec3(0.03,0.022,0.016),smoothstep(0.98,1.12,mkC));
        float mkCrack=(1.0-smoothstep(0.0,0.05,abs(mkN2-0.5)))*smoothstep(1.0,1.12,mkC);
        mkCol=mix(mkCol,vec3(0.32,0.14,0.04),mkCrack*0.8);
        diffuseColor.rgb*=mkCol;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor=mix(mix(0.92,0.5,smoothstep(0.4,0.85,mkC)),0.9,smoothstep(0.98,1.1,mkC));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=vec3(1.0,0.32,0.05)*uBurn*(mkCrack*2.0+0.25*smoothstep(1.0,1.1,mkC));`);
  };
  m.customProgramCacheKey = () => 'marsh';
  m.userData.u = u;
  return m;
}
function makeMarsh() {
  const g = new THREE.Group(), V3 = THREE.Vector3, ud = g.userData;
  const path = new THREE.CatmullRomCurve3([[0, 0, 0.05], [0.003, 0.004, -0.13], [0.004, 0.003, -0.3], [0.001, 0.001, -0.45], [0, 0, -0.53]].map(q => new V3(...q)));
  /* 굵기: 손잡이 8.5mm → 끝 4mm, 마디마다 아주 조금 울퉁불퉁, 마지막 3% 에서 뾰족하게 */
  const radius = t => (0.0085 - 0.0045 * t) * (0.4 + 0.6 * (1 - sstep(0.97, 1, t))) * (1 + 0.05 * Math.sin(t * 37));
  /* 곡선을 따라가는 관. uv 를 바꿔 나뭇결이 길이 방향으로 흐르게 한다 (makeAxe 와 같은 방식) */
  const tube = (curve, seg, rFn, colFn) => {
    const RAD = 8, geo = new THREE.TubeGeometry(curve, seg, 1, RAD, false), pa = geo.attributes.position, uv = geo.attributes.uv, P = new V3(), col = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, r = rFn(t); curve.getPointAt(t, P);
      for (let j = 0; j <= RAD; j++) {
        const k = i * (RAD + 1) + j; pa.setXYZ(k, P.x + (pa.getX(k) - P.x) * r, P.y + (pa.getY(k) - P.y) * r, P.z + (pa.getZ(k) - P.z) * r);
        if (colFn) col.push(...colFn(t, j));
      }
    }
    for (let k = 0; k < uv.count; k++) { const a = uv.getX(k); uv.setXY(k, uv.getY(k), a); }
    if (colFn) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals(); return geo;
  };
  const PEEL = hexRGB(0xdcc7a0), SCORCH = hexRGB(0x8b6440), CHAR = hexRGB(0x2a1d14);
  const woodM = smoothM(0xffffff, { vertexColors: true, roughness: 0.75, map: T.wood.map });
  const barkM = smoothM(0x5b4230, { roughness: 0.95, map: T.bark.map, normalMap: T.bark.normalMap, normalScale: new THREE.Vector2(0.5, 0.5) });
  /* 벗긴 나무: 끝으로 갈수록 그을리고, 둘레를 따라 결이 아주 조금 얼룩진다 */
  g.add(new THREE.Mesh(tube(path, 48, radius, (t, j) => mix3(mix3(PEEL, SCORCH, sstep(0.78, 0.9, t)), CHAR, sstep(0.9, 0.99, t)).map(c => c * (0.92 + 0.08 * Math.sin(j * 2.3 + t * 40)))), woodM));
  /* 손잡이 쪽 껍질: 벗긴 나무보다 1.2mm 두껍고, 끝자락이 살짝 들쭉날쭉하게 벗겨졌다 */
  const bp = []; for (let i = 0; i <= 6; i++) bp.push(path.getPointAt(0.3 * i / 6));
  g.add(new THREE.Mesh(tube(new THREE.CatmullRomCurve3(bp), 16, t => (radius(t * 0.3) + 0.0012) * (t > 0.92 ? 0.97 : 1)), barkM));
  /* 손잡이 끝의 잘린 단면: 곡선 시작점에 붙인다 (꼬치 길이를 바꿔도 따라간다) */
  const cut = new THREE.Mesh(new THREE.CircleGeometry(radius(0) + 0.0012, 12), smoothM(0xc9a97c, { roughness: 0.85, map: T.wood.map })); cut.position.copy(path.getPointAt(0)); g.add(cut);
  /* 마시멜로 */
  const mm = new THREE.Mesh(marshGeo(), marshMat()); mm.position.set(0, 0, -MARSH_AT); g.add(mm);
  const core = new THREE.Object3D(); core.position.copy(mm.position); g.add(core);
  /* 불붙은 마시멜로의 작은 불꽃: 바깥 주황 + 안쪽 노랑. 바닥 쪽을 기준점으로 세워 위로 타오르게 (main.js 가 월드 위쪽으로 자리를 맞춘다) */
  const flame = new THREE.Group(); flame.position.copy(mm.position); flame.visible = false; g.add(flame);
  const fm = c => new THREE.SpriteMaterial({ map: softTex, color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const fo = new THREE.Sprite(fm(0xff6a1e)), fi = new THREE.Sprite(fm(0xffd67a)); fo.center.set(0.5, 0.15); fi.center.set(0.5, 0.1); flame.add(fo, fi);
  const emitter = new THREE.Object3D(); emitter.position.copy(mm.position); g.add(emitter);
  Object.assign(ud, { emitter, core, flame, amount: 1, cook: 0, burnT: 0 });
  ud.setAmount = a => { mm.visible = a > 0; if (a <= 0) flame.visible = false; };
  ud.setCook = c => {
    ud.cook = c; const k = c / ROAST.at[2], m = mm.material;
    m.userData.u.uCook.value = k; m.normalScale.setScalar(0.12 + 0.55 * sstep(0.3, 1.0, k));
    const puff = 1 + 0.1 * sstep(0.15, 0.85, k) - 0.13 * sstep(1.0, 1.2, k);
    mm.scale.set(puff, puff, 1 + 0.06 * sstep(0.15, 0.85, k) - 0.1 * sstep(1.0, 1.2, k));
  };
  ud.setBurn = b => {
    mm.material.userData.u.uBurn.value = b; flame.visible = b > 0.01 && mm.visible;
    if (!flame.visible) return;
    const f = 0.85 + 0.3 * Math.random();
    fo.material.opacity = 0.85 * b; fi.material.opacity = 0.9 * b;
    fo.scale.set(0.045 + 0.02 * b, (0.06 + 0.05 * b) * f, 1); fi.scale.set(0.022 + 0.01 * b, (0.03 + 0.025 * b) * f, 1);
  };
  ud.setCook(0); ud.setBurn(0);
  return g;
}

/* ── 손에 드는 것 ── */
export function makeItem(type) {
  if (type === 'marsh') return makeMarsh();
  const g = new THREE.Group(); const emitter = new THREE.Object3D(); g.userData.emitter = emitter; g.userData.amount = 1;
  if (type === 'coffee') {
    const cer = smoothM(0xf2ede4, { roughness: 0.3, side: THREE.DoubleSide });
    g.add(new THREE.Mesh(lathe([[0, -0.045], [0.034, -0.045], [0.04, -0.041], [0.044, -0.02], [0.046, 0.02], [0.047, 0.045], [0.042, 0.045], [0.041, 0.02], [0.039, -0.02], [0.036, -0.033], [0, -0.033]], 30), cer));
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.041, 30), smoothM(0x2c1a10, { roughness: 0.2 })); coffee.rotation.x = -Math.PI / 2; g.add(coffee);
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0075, 10, 20, 3.52), cer); h.position.set(0.05, 0.003, 0); h.rotation.z = -1.76; g.add(h);
    g.userData.setAmount = a => { coffee.position.y = -0.03 + 0.06 * a; coffee.scale.setScalar(0.88 + 0.12 * a); coffee.visible = a > 0.02; emitter.position.y = coffee.position.y + 0.01; };
  } else if (type === 'whisky') {
    const gm = new THREE.MeshStandardMaterial({ color: 0xdfefff, transparent: true, opacity: 0.32, roughness: 0.04, metalness: 0.05, side: THREE.DoubleSide, depthWrite: false });
    const glass = new THREE.Mesh(lathe([[0, -0.042], [0.034, -0.042], [0.04, -0.036], [0.041, 0.043], [0.037, 0.043], [0.036, -0.024], [0, -0.024]], 30), gm); glass.renderOrder = 3; g.add(glass);
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.0355, 0.034, 0.038, 30), smoothM(0xb8641a, { roughness: 0.12 })); liq.renderOrder = 1; g.add(liq);
    const ice = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.05, depthWrite: false }), ices = [];
    [[0.008, 0.012, 0.005, 0.4, 0.5], [-0.012, 0.018, -0.006, 0.9, 1.6]].forEach(([x, y, z, rx, ry]) => { const c = new THREE.Mesh(jitter(new THREE.BoxGeometry(0.026, 0.026, 0.026, 2, 2, 2), 0.15), ice); c.position.set(x, y, z); c.rotation.set(rx, ry, 0.2); c.renderOrder = 2; c.userData.y0 = y; ices.push(c); g.add(c); });
    emitter.position.y = 0.04;
    g.userData.setAmount = a => { liq.scale.y = Math.max(0.03, a); liq.position.y = -0.023 + 0.019 * a; liq.visible = a > 0.02; ices.forEach(c => { c.position.y = Math.max(-0.014, c.userData.y0 - (1 - a) * 0.034); }); };
  } else if (type === 'sparkler') {
    /* 철사 스틱. 위쪽 회색 코팅이 끝에서부터 타 들어가 검게 남고, 발광점이 아래로 내려온다.
       스틱 부품은 stick 서브그룹에 — 꽂을 때 기울기는 stick 에만 주고, 발밑 데칼은 부모에서 평평하게 유지 */
    const stick = new THREE.Group(); g.add(stick); g.userData.stick = stick;
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.3, 6), smoothM(0x5c5a55, { metalness: 0.6, roughness: 0.5 })); wire.position.y = 0.15; stick.add(wire);
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0038, 1, 8), smoothM(0x8d8880, { roughness: 1 })); stick.add(coat);
    const burnt = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0034, 1, 8), smoothM(0x2b2622, { roughness: 1 })); stick.add(burnt);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff6d8 })); tip.visible = false; stick.add(tip); g.userData.tip = tip;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffd08a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(0.14); stick.add(glow); g.userData.glow = glow;
    const light = new THREE.Object3D(); stick.add(light); g.userData.light = light;
    const decal = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24), new THREE.MeshBasicMaterial({ map: softTex, color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    decal.rotation.x = -Math.PI / 2; decal.position.y = 0.08; decal.visible = false; decal.userData.noAO = true; decal.castShadow = decal.receiveShadow = false; g.add(decal); g.userData.decal = decal;
    g.userData.lit = false; g.userData.igniting = false;
    g.userData.setAmount = a => {
      const y0 = 0.08, L = 0.22, end = y0 + L * a;
      coat.scale.y = Math.max(0.001, L * a); coat.position.y = y0 + L * a * 0.5; coat.visible = a > 0.005;
      burnt.scale.y = Math.max(0.001, L * (1 - a)); burnt.position.y = end + L * (1 - a) * 0.5; burnt.visible = a < 0.995;
      tip.position.y = end; glow.position.y = end; light.position.y = end; emitter.position.y = end;
    };
    g.userData.setLit = on => { g.userData.lit = on; tip.visible = on; if (!on) { glow.material.opacity = 0; decal.visible = false; } };
    stick.add(emitter); g.userData.setAmount(1); return g;
  } else if (type === 'gun') {
    /* 꿈속의 총 (dream.js): 원점 = 손잡이를 쥐는 자리, 총구는 −z. 짙은 강철 몸통·탄창에 나무 손잡이. 길이 약 25cm.
       userData.flash: 쏠 때 총구에서 번쩍이는 빛 — dream.js 가 반동과 함께 밝기를 조절한다. 줄어드는 양이 없어 setAmount 는 비워 둔다 */
    const steel = smoothM(0x2b2d31, { metalness: 0.8, roughness: 0.35 }), grip = smoothM(0x6a4128, { roughness: 0.7 });
    const box = (w, h, d, m, x, y, z, rx) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.x = rx || 0; g.add(b); return b; };
    const cyl = (r0, r1, l, m, y, z) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, l, 12), m); c.rotation.x = Math.PI / 2; c.position.set(0, y, z); g.add(c); return c; };
    box(0.026, 0.08, 0.034, grip, 0, -0.035, 0.012, -0.3);     // 손잡이
    box(0.028, 0.034, 0.1, steel, 0, 0.02, -0.035);            // 몸통
    cyl(0.019, 0.019, 0.042, steel, 0.02, -0.03);              // 탄창
    cyl(0.0075, 0.0085, 0.13, steel, 0.028, -0.145);           // 총신
    box(0.004, 0.009, 0.006, steel, 0, 0.04, -0.205);          // 가늠쇠
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0025, 6, 14, Math.PI), steel);
    guard.position.set(0, 0.003, -0.02); guard.rotation.set(0, Math.PI / 2, Math.PI); g.add(guard);
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    flash.scale.setScalar(0.09); flash.position.set(0, 0.028, -0.225); g.add(flash);
    emitter.position.set(0, 0.028, -0.215);
    g.userData.flash = flash; g.userData.setAmount = () => {};
  } else {
    const paper = smoothM(0xf4f1ea, { roughness: 0.9 });
    const cig = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.07, 12), paper); cig.rotation.z = Math.PI / 2; g.add(cig);
    const filt = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.022, 12), smoothM(0xd9a15a, { roughness: 0.9 })); filt.rotation.z = Math.PI / 2; filt.position.x = -0.041; g.add(filt);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.002, 12), smoothM(0xc08a3a)); ring.rotation.z = Math.PI / 2; ring.position.x = -0.03; g.add(ring);
    const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.004, 0.008, 12), smoothM(0x8e8a84, { roughness: 1 })); ash.rotation.z = Math.PI / 2; g.add(ash);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.0042, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff5a1a })); g.add(tip); g.userData.tip = tip;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff7a2a, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); glow.scale.setScalar(0.022); g.add(glow); g.userData.glow = glow;
    emitter.position.set(0, 0.003, 0);
    g.userData.setAmount = a => { const end = -0.03 + 0.07 * a; cig.scale.y = Math.max(0.05, a); cig.position.x = -0.03 + 0.035 * a; ash.position.x = end + 0.004; tip.position.x = end + 0.008; glow.position.x = end + 0.008; emitter.position.x = end + 0.008; };
  }
  g.userData.setAmount(1); g.add(emitter); return g;
}

/* ── 점 파티클 ── */
export class Particles {
  constructor(n, opt) {
    this.n = n; this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.i = 0;
    for (let i = 0; i < n; i++) this.pos[i * 3 + 1] = -999;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mesh = new THREE.Points(g, new THREE.PointsMaterial(Object.assign({ map: softTex, size: 0.06, transparent: true, opacity: 0.35, depthWrite: false }, opt))); this.mesh.frustumCulled = false;
    this.size0 = this.mesh.material.size;
  }
  spawn(p, v, spread, life, vs) {
    const i = this.i; this.i = (i + 1) % this.n; vs = vs || 0.08;
    this.pos[i * 3] = p.x + (Math.random() - .5) * spread; this.pos[i * 3 + 1] = p.y + (Math.random() - .5) * spread * 0.3; this.pos[i * 3 + 2] = p.z + (Math.random() - .5) * spread;
    this.vel[i * 3] = v.x + (Math.random() - .5) * vs; this.vel[i * 3 + 1] = v.y + Math.random() * vs * 0.8; this.vel[i * 3 + 2] = v.z + (Math.random() - .5) * vs;
    this.life[i] = 0; this.max[i] = life * rnd(0.7, 1.3);
  }
  update(dt, wind) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] < this.max[i]) { this.life[i] += dt; this.vel[i * 3] += (Math.sin(this.life[i] * 3 + i) * 0.02 + (wind || 0)) * dt; this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt; }
      else this.pos[i * 3 + 1] = -999;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.material.size = this.size0 * (ctx.zoom || 1);
  }
}

/* ── 연기 ── */
const puffTex = canvasTex(128, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 28, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, rr = 18 + Math.random() * 22; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  g.globalCompositeOperation = 'destination-in'; const m = g.createRadialGradient(64, 64, 18, 64, 64, 64); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, w, h);
});
export class Smoke {
  constructor(n, opt = {}) {
    this.n = n; this.i = 0;
    this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.rs = new Float32Array(n);
    this.age = new Float32Array(n); this.size = new Float32Array(n); this.rot = new Float32Array(n); this.op = new Float32Array(n);
    for (let i = 0; i < n; i++) { this.pos[i * 3 + 1] = -999; this.life[i] = 1; this.max[i] = 1; this.age[i] = 1; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1)); g.setAttribute('aRot', new THREE.BufferAttribute(this.rot, 1)); g.setAttribute('aOp', new THREE.BufferAttribute(this.op, 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uMap: { value: puffTex }, uCol: { value: new THREE.Color(opt.color || 0xb9bdc5) }, uWarm: { value: new THREE.Color(0xff9a50) }, uWarmK: { value: opt.warm || 0 }, uPx: { value: 500 } },
      vertexShader: `attribute float aAge,aSize,aRot,aOp;varying float vAge,vRot,vOp;uniform float uPx;
        void main(){vAge=aAge;vRot=aRot;vOp=aOp;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=min(aSize*uPx/max(-mv.z,0.05),900.0);gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform sampler2D uMap;uniform vec3 uCol,uWarm;uniform float uWarmK;varying float vAge,vRot,vOp;
        void main(){vec2 c=gl_PointCoord-0.5;float s=sin(vRot),co=cos(vRot);vec2 uv=vec2(co*c.x-s*c.y,s*c.x+co*c.y)+0.5;
          float a=texture2D(uMap,uv).a;float fade=smoothstep(0.0,0.1,vAge)*(1.0-smoothstep(0.3,1.0,vAge));
          vec3 col=mix(uCol,uWarm,pow(1.0-vAge,3.0)*uWarmK);gl_FragColor=vec4(col,a*fade*vOp);}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.userData.noAO = true;
  }
  spawn(p, v, spread, life, vs, s0, s1, op) {
    const i = this.i; this.i = (i + 1) % this.n; vs = vs || 0.08;
    this.pos[i * 3] = p.x + (Math.random() - .5) * spread; this.pos[i * 3 + 1] = p.y + (Math.random() - .5) * spread * 0.3; this.pos[i * 3 + 2] = p.z + (Math.random() - .5) * spread;
    this.vel[i * 3] = v.x + (Math.random() - .5) * vs; this.vel[i * 3 + 1] = v.y + Math.random() * vs * 0.8; this.vel[i * 3 + 2] = v.z + (Math.random() - .5) * vs;
    this.life[i] = 0; this.max[i] = life * rnd(0.7, 1.3); this.age[i] = 0;
    this.s0[i] = s0 === undefined ? 0.04 : s0; this.s1[i] = s1 === undefined ? 0.2 : s1; this.op[i] = op === undefined ? 0.25 : op;
    this.size[i] = this.s0[i]; this.rot[i] = rnd(0, 6.28); this.rs[i] = rnd(-0.5, 0.5);
  }
  update(dt, wind) {
    const P = this.pos, V = this.vel;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] < this.max[i]) {
        this.life[i] += dt; const a = this.age[i] = this.life[i] / this.max[i], L = this.life[i];
        V[i * 3] += (Math.sin(L * 2.1 + i) * 0.05 + (wind || 0)) * dt; V[i * 3 + 1] += (0.28 - V[i * 3 + 1]) * 0.45 * dt; V[i * 3 + 2] += Math.cos(L * 1.7 + i * 0.7) * 0.04 * dt;
        P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
        this.rot[i] += this.rs[i] * dt; this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(a);
      } else if (P[i * 3 + 1] > -900) { P[i * 3 + 1] = -999; this.age[i] = 1; }
    }
    const at = this.mesh.geometry.attributes; at.position.needsUpdate = at.aAge.needsUpdate = at.aSize.needsUpdate = at.aRot.needsUpdate = at.aOp.needsUpdate = true;
    if (ctx.renderer) this.mesh.material.uniforms.uPx.value = ctx.renderer.domElement.height * 0.5 * (ctx.zoom || 1);
  }
}

/* ── 발자국 ── */
const printTex = canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#000'; g.shadowColor = '#000'; g.shadowBlur = 9;
  const el = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  el(32, 40, 19, 24); el(29, 66, 12, 14); el(31, 94, 15, 19);
});
const _fpN = new THREE.Vector3(), _fpUP = new THREE.Vector3(0, 1, 0), _fpQ1 = new THREE.Quaternion(), _fpQ2 = new THREE.Quaternion(), _fpM = new THREE.Matrix4(), _fpP = new THREE.Vector3(), _fpS = new THREE.Vector3(1, 1, 1);
export class Footprints {
  constructor(n, col, life) {
    this.n = n; this.i = 0; this.life = life; this.age = new Float32Array(n).fill(1e9); this.k = new Float32Array(n);
    const g = new THREE.PlaneGeometry(0.13, 0.28); g.rotateX(-Math.PI / 2);
    g.setAttribute('aK', new THREE.InstancedBufferAttribute(this.k, 1));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: printTex }, uCol: { value: new THREE.Color(col[0], col[1], col[2]) } },
      vertexShader: `attribute float aK;varying vec2 vUv;varying float vK;varying vec3 vW;
        void main(){vUv=uv;vK=aK;vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.0);vW=wp.xyz;gl_Position=projectionMatrix*viewMatrix*wp;}`,
      fragmentShader: `uniform sampler2D uMap;uniform vec3 uCol;varying vec2 vUv;varying float vK;varying vec3 vW;
        void main(){float t=texture2D(uMap,vUv).r;float d=1.0-smoothstep(30.0,70.0,length(vW-cameraPosition));float k=(1.0-t)*vK*d;gl_FragColor=vec4(mix(vec3(1.0),uCol,k),1.0);}`,
      /* MultiplyBlending 은 premultipliedAlpha 가 true 여야 three 가 블렌드 함수를 설정한다 (아니면 콘솔 에러 + 이전 블렌딩을 물려받음).
         출력 알파가 1 이라 프리멀티플라이 여부와 무관하게 결과 색은 같다 */
      blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), n);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, zero);
    this.mesh.frustumCulled = false; this.mesh.userData.noAO = true; this.mesh.castShadow = this.mesh.receiveShadow = false; this.mesh.renderOrder = 1;
  }
  /* skip(x, z) 가 있으면 그 자리에는 찍지 않는다 (해변 돗자리 — scene.js 가 연결한다) */
  stamp(x, z, fx, fz, side) {
    const cfg = ctx.W.cfg;
    const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L;
    const px = x - fx * 0.15 - fz * 0.12 * side, pz = z - fz * 0.15 + fx * 0.12 * side;
    if (this.skip && this.skip(px, pz)) return;
    const i = this.i; this.i = (i + 1) % this.n;
    const h = terrainH(px, pz, cfg), nx = -(terrainH(px + 0.3, pz, cfg) - terrainH(px - 0.3, pz, cfg)) / 0.6, nz = -(terrainH(px, pz + 0.3, cfg) - terrainH(px, pz - 0.3, cfg)) / 0.6;
    _fpN.set(nx, 1, nz).normalize(); _fpQ1.setFromUnitVectors(_fpUP, _fpN); _fpQ2.setFromAxisAngle(_fpUP, Math.atan2(-fx, -fz)); _fpQ1.multiply(_fpQ2);
    _fpM.compose(_fpP.set(px, h + 0.02, pz), _fpQ1, _fpS); this.mesh.setMatrixAt(i, _fpM); this.mesh.instanceMatrix.needsUpdate = true;
    this.age[i] = 0; this.k[i] = 1; this.mesh.geometry.attributes.aK.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.n; i++) { if (this.age[i] >= this.life) continue; this.age[i] += dt; const t = this.age[i] / this.life; this.k[i] = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.75); any = true; }
    if (any) this.mesh.geometry.attributes.aK.needsUpdate = true;
  }
}

/* ── 불티: 짧은 선분. 빠르게 튀어나가 공기 저항과 중력으로 휘며 꺼지고, 일부는 끝에서 두 갈래로 갈라진다 ── */
export class Sparks {
  constructor(n) {
    this.n = n; this.i = 0; this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n);
    this.pts = new Float32Array(n * 6); this.col = new Float32Array(n * 6);
    for (let i = 0; i < n * 6; i += 3) { this.pts[i + 1] = -999; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pts, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.userData.noAO = true;
  }
  spawn(p, speed, life) {
    const i = this.i; this.i = (i + 1) % this.n;
    const th = Math.random() * Math.PI * 2, ph = Math.acos(rnd(-1, 1)), s = speed || rnd(1.6, 4.2);
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = Math.sin(ph) * Math.cos(th) * s; this.vel[i * 3 + 1] = Math.cos(ph) * s + 0.6; this.vel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * s;
    this.life[i] = 0; this.max[i] = life || (Math.random() < 0.3 ? rnd(0.35, 0.6) : rnd(0.1, 0.28));
  }
  update(dt) {
    const P = this.pos, V = this.vel, Q = this.pts, C = this.col;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] >= this.max[i]) { if (Q[i * 6 + 1] > -900) { Q[i * 6 + 1] = Q[i * 6 + 4] = -999; } continue; }
      this.life[i] += dt; const k = this.life[i] / this.max[i];
      V[i * 3] *= 1 - 2.2 * dt; V[i * 3 + 1] = (V[i * 3 + 1] - 6 * dt) * (1 - 2.2 * dt); V[i * 3 + 2] *= 1 - 2.2 * dt;
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      const tail = 0.022;
      Q[i * 6] = P[i * 3]; Q[i * 6 + 1] = P[i * 3 + 1]; Q[i * 6 + 2] = P[i * 3 + 2];
      Q[i * 6 + 3] = P[i * 3] - V[i * 3] * tail; Q[i * 6 + 4] = P[i * 3 + 1] - V[i * 3 + 1] * tail; Q[i * 6 + 5] = P[i * 3 + 2] - V[i * 3 + 2] * tail;
      const a = 1 - k * k, r = 1.0 * a, gg = (0.85 - 0.25 * k) * a, b = (0.55 - 0.4 * k) * a;
      C[i * 6] = r; C[i * 6 + 1] = gg; C[i * 6 + 2] = b; C[i * 6 + 3] = r * 0.3; C[i * 6 + 4] = gg * 0.3; C[i * 6 + 5] = b * 0.3;
      if (this.life[i] >= this.max[i] && Math.random() < 0.35 && this.max[i] > 0.3) { const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2]; for (let j = 0; j < 2; j++) this.spawn({ x: px, y: py, z: pz }, rnd(0.6, 1.4), rnd(0.06, 0.12)); }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}

/* ── 새: 지오메트리와 재질은 한 벌만 만들어 모든 새가 공유한다.
   예전엔 무리마다 새로 만들고 버릴 때 dispose 하지 않아 GPU 버퍼가 계속 쌓였다.
   userData.shared 표시가 있으면 scene.js 의 disposeScene 도 건너뛴다 ── */
export const birdMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.9, side: THREE.DoubleSide });
birdMat.userData.shared = true;
function wingPart(len, c0, c1) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -c0 * 0.35, len, 0, -c1 * 0.3 - len * 0.12, len, 0, c1 * 0.7 - len * 0.12, 0, 0, -c0 * 0.35, len, 0, c1 * 0.7 - len * 0.12, 0, 0, c0 * 0.65], 3));
  g.computeVertexNormals(); return g;
}
let BIRD_GEO = null;
function birdGeo() {
  if (BIRD_GEO) return BIRD_GEO;
  BIRD_GEO = {
    body: new THREE.SphereGeometry(0.06, 10, 8), head: new THREE.SphereGeometry(0.038, 8, 6), beak: new THREE.ConeGeometry(0.012, 0.05, 5),
    tail: wingPart(0.14, 0.05, 0.1), inner: wingPart(0.24, 0.16, 0.12), outer: wingPart(0.3, 0.12, 0.03),
  };
  Object.values(BIRD_GEO).forEach(g => { g.userData.shared = true; });
  return BIRD_GEO;
}
function makeBird() {
  const b = new THREE.Group(), G = birdGeo();
  const body = new THREE.Mesh(G.body, birdMat); body.scale.set(0.75, 0.7, 2.4); b.add(body);
  const head = new THREE.Mesh(G.head, birdMat); head.position.set(0, 0.025, -0.16); b.add(head);
  const beak = new THREE.Mesh(G.beak, birdMat); beak.rotation.x = -Math.PI / 2; beak.position.set(0, 0.02, -0.21); b.add(beak);
  const tail = new THREE.Mesh(G.tail, birdMat); tail.rotation.y = -Math.PI / 2; tail.position.set(0, 0.01, 0.12); b.add(tail);
  const wings = [];
  [1, -1].forEach(sx => {
    const inner = new THREE.Mesh(G.inner, birdMat); inner.position.set(sx * 0.03, 0.02, -0.02);
    const outer = new THREE.Mesh(G.outer, birdMat); outer.position.x = 0.24; inner.add(outer);
    inner.scale.x = sx; b.add(inner); wings.push({ inner, outer, sx });
  });
  b.userData = { ph: rnd(0, 6), glide: rnd(0, 6), wings, body }; return b;
}
export function spawnFlock() {
  const g = new THREE.Group(), n = 3 + Math.floor(Math.random() * 5), side = Math.random() < 0.5 ? -1 : 1;
  g.position.set(side * 170, rnd(22, 42), rnd(-90, -15));
  const vel = new THREE.Vector3(-side * rnd(5, 8), 0, rnd(-1.5, 1.5)); g.userData.vel = vel; g.rotation.y = Math.atan2(-vel.x, -vel.z); g.userData.birds = [];
  for (let i = 0; i < n; i++) { const b = makeBird(); const k = Math.ceil(i / 2), sx = i % 2 ? 1 : -1; b.position.set(sx * k * 1.3 + rnd(-0.2, 0.2), rnd(-0.5, 0.5), k * 1.1 + rnd(-0.2, 0.2)); b.scale.setScalar(rnd(0.9, 1.3)); g.add(b); g.userData.birds.push(b); }
  ctx.scene.add(g); ctx.W.flocks.push(g);
}
export function updateFlocks(dt, T) {
  const W = ctx.W;
  W.flocks = W.flocks.filter(g => {
    g.position.addScaledVector(g.userData.vel, dt);
    g.userData.birds.forEach(b => {
      const u = b.userData, amp = 0.3 + 0.7 * Math.max(0, Math.min(1, Math.sin(T * 0.35 + u.glide) * 1.5 + 0.5));
      const a = Math.sin(T * 8 + u.ph) * 0.6 * amp, a2 = Math.sin(T * 8 + u.ph - 0.7) * 0.55 * amp;
      u.wings.forEach(w => { w.inner.rotation.z = w.sx * a; w.outer.rotation.z = w.sx * a2; });
      u.body.position.y = Math.sin(T * 8 + u.ph) * 0.012 * amp;
    });
    /* 지오메트리·재질이 공유라서 씬에서 떼어 내기만 하면 된다 (정리할 GPU 자원이 없다) */
    if (Math.abs(g.position.x) > 200) { ctx.scene.remove(g); return false; } return true;
  });
}

/* ── 설산: 차 위에 쌓인 눈 (왜건 지붕·보닛 비율에 맞춤) ── */
function snowCapGeo(w, d, h, slope, seed) {
  const sx = Math.max(6, Math.round(w * 14)), sz = Math.max(4, Math.round(d * 14));
  const g = new THREE.PlaneGeometry(w, d, sx, sz); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), u = Math.abs(x) / (w / 2), v = Math.abs(z) / (d / 2);
    const r = Math.pow(Math.pow(u, 5) + Math.pow(v, 5), 0.2), f = Math.max(0, Math.min(1, (1 - r) / 0.55)), dome = f * f * (3 - 2 * f);
    const n = 0.72 + 0.56 * fbm(x * 3.1 + seed, z * 3.1 + seed * 0.7, 2);
    p.setY(i, h * dome * n - Math.abs(x) * (slope || 0));
  }
  g.computeVertexNormals(); return g;
}
export function makeSnowCaps() {
  const scene = ctx.scene, snow = smoothM(0xf5f8fc, Object.assign({ roughness: 0.95 }, tex('snow', 2, 2, 0.35)));
  let seed = 1;
  const cap = (w, d, h, x, y, z, ry, slope) => { const m = new THREE.Mesh(snowCapGeo(w, d, h, slope, seed += 2.3), snow); m.position.set(x, y, z); m.rotation.y = ry || 0; m.castShadow = false; m.receiveShadow = true; scene.add(m); };
  cap(1.7, 2.8, 0.1, ...carPt(0, 1.9, 0.875));
  /* 보닛 상판 윗면은 y 1.14 (1.02 + 0.24/2). 그 위 5mm 에서 시작해야 보인다 — 예전 1.07 은 보닛 안에 묻혀 있었다 */
  cap(1.75, 1.05, 0.07, ...carPt(0, 1.145, -1.675));
}