import * as THREE from 'three';
import { ctx } from './state.js';
import { THROW, CAR } from './data.js';
import { clamp, rnd } from './util.js';
import { terrainH, WATER_Y } from './terrain.js';
import { camp } from './camp.js';
import { makeItem } from './props.js';
import { sfxAt } from './audio.js';
import { treeHit } from './treegrid.js';
import { onLife } from './life.js';
/* game.js 와 서로 부르지만 실행 중에만 쓰므로 순환이어도 괜찮다 */
import { surfaceAt } from './game.js';
import { animalNoise } from './animals.js';

/* ══ 던지기: 손에 든 컵·잔·꼬치·담배·스파클라 ══
   조준·입력은 game.js, 여기서는 날아가기부터 사라지기까지.
   수류탄 방식: 시선 한가운데에서 그 방향으로 출발해 포물선으로 떨어진다 (좌우로 벗어나지 않는다).
     모습만 손에서 출발해 JOIN 초 동안 시선 가운데로 모인다 (off).
   부딪히는 곳: 땅·부두 · 캠프 물건(윗면에는 얹힌다) · 텐트 천 · 나무와 바위 · 켜진 모닥불(불티) · 물(퐁당)
   떨어지면 눕고(커피컵은 조금 구른다) THROW.stay 초 뒤 작아지며 사라진다. 위스키잔은 깨진다.
   packThrow 의 값 하나로 똑같이 날아가므로, 멀티에서는 이 값만 보내면 된다 */

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), G = 9.8 * THROW.fall, JOIN = 0.14, DECEL = 1.5;
/* r: 바닥에서 뜨는 높이 · mid: 무게중심이 원점에 오도록 옮기는 값 · ax: 누웠을 때 눕는 축 */
const ITEM = {
  coffee:   { r: 0.047, mid: [0, 0, 0],    ax: new V3(0, 1, 0), drop: 'coffee', roll: true },
  whisky:   { r: 0.043, mid: [0, 0, 0],    ax: new V3(0, 1, 0), drop: 'whisky' },
  marsh:    { r: 0.032, mid: [0, 0, 0.27], ax: new V3(0, 0, 1) },
  smoke:    { r: 0.006, mid: [0, 0, 0],    ax: new V3(1, 0, 0) },
  sparkler: { r: 0.008, mid: [0, -0.15, 0], ax: new V3(0, 1, 0) },
};
const hT = (x, z) => terrainH(x, z, ctx.W.cfg);
const S = { scene: null, fly: [], bits: [], rings: [], layout: null, solids: [] };
const _n = new V3(), _a = new V3(), _b = new V3(), _q = new THREE.Quaternion();
/* net.js 가 채운다: bodies() = 맞을 수 있는 다른 사람 [{ id, x, z, y0, y1, quiet }] · hit(d) = 내가 던진 것이 사람에게 맞았다 */
export const throwHooks = { bodies: null, hit: null };
let throwN = 0, bodies = null, shake = 0, shakeT = 0;

/* ── 작은 조각·방울·물결: 지오메트리와 재질은 씬을 넘어 재사용한다 ── */
const shared = o => { o.userData.shared = true; return o; };
let FX = null;
function fx() {
  if (FX) return FX;
  const m = (c, o) => shared(new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.2 }, o || {})));
  FX = {
    shard: shared(new THREE.TetrahedronGeometry(1)), ball: shared(new THREE.SphereGeometry(1, 6, 5)), ring: shared(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2)),
    glass: m(0xdfefff, { transparent: true, opacity: 0.55, roughness: 0.04, side: THREE.DoubleSide, depthWrite: false }),
    coffee: m(0x3a2214), whisky: m(0xb8641a), water: m(0xd6ecf4, { transparent: true, opacity: 0.7 }),
  };
  return FX;
}
function scatter(p, n, kind, spd, up, size, life, y) {
  const F = fx(), geo = kind === 'glass' ? F.shard : F.ball;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, F[kind]), s = size * rnd(0.6, 1.3);
    m.position.copy(p); m.scale.setScalar(s); m.rotation.set(rnd(0, 6), rnd(0, 6), 0); ctx.scene.add(m);
    S.bits.push({ m, s, y, t: 0, life: life * rnd(0.85, 1.15), v: new V3(rnd(-spd, spd), rnd(0.2, 1) * up, rnd(-spd, spd)) });
  }
}
function ripple(x, z) {
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(fx().ring, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(x, WATER_Y + 0.05, z); m.visible = false; m.userData.noAO = true; ctx.scene.add(m); S.rings.push({ m, t: -i * 0.18 });
  }
}

/* ── 캠프 물건: 네모 { x, z, hx, hz, h } 나 원 { x, z, r, h }. h = 윗면 높이. 배치(1인·멀티)가 바뀌면 다시 만든다 ── */
function solids() {
  const L = camp(); if (S.layout === L) return S.solids;
  const box = (x, z, hx, hz, h) => ({ x, z, hx, hz, h }), cir = (x, z, r, h) => ({ x, z, r, h });
  const out = [
    box(CAR.x, CAR.z - 1.71, 0.96, 0.71, 1.14), box(CAR.x, CAR.z + 0.7, 0.96, 1.7, 1.9),
    box(L.table[0], L.table[1], 0.31, 0.3, 0.515), box(L.cooler[0], L.cooler[1], 0.22, 0.29, 0.45), box(L.pile[0], L.pile[1], 0.34, 0.34, 0.38),
    cir(L.stump[0], L.stump[1], 0.18, 0.32), cir(L.pack[0], L.pack[1], 0.2, 0.6),
  ];
  L.chairs.forEach(c => out.push(cir(c[0], c[1], 0.28, 0.46)));
  if (L.poker) { const P = L.poker; out.push(box(P.at[0], P.at[1], P.rx * 0.9, P.rz * 0.9, P.h + 0.02)); P.chairs.forEach(c => out.push(cir(c[0], c[1], 0.28, 0.46))); }
  S.layout = L; S.solids = out; return out;
}
const over = (c, x, z) => c.r ? Math.hypot(x - c.x, z - c.z) < c.r : Math.abs(x - c.x) < c.hx && Math.abs(z - c.z) < c.hz;
/* 그 자리의 바닥 높이. by = 직전의 아랫면 높이 — 그보다 높은 윗면은 바닥이 아니라 옆면으로 친다 */
function floorAt(x, z, by) {
  let f = hT(x, z); const L = camp(), t = L.tent;
  for (const p of ctx.W.platforms) if (x > p.x[0] && x < p.x[1] && z > p.z[0] && z < p.z[1] && by > p.y - 0.06) f = Math.max(f, p.y);
  if (Math.abs(x - t.x) < t.w / 2 && Math.abs(z - t.z) < t.l / 2) f = Math.max(f, 0.06);
  if (Math.hypot(x - L.fire[0], z - L.fire[1]) < 0.55) f = Math.max(f, 0.12);
  for (const c of solids()) if (by > c.h - 0.06 && over(c, x, z)) f = Math.max(f, c.h);
  return f;
}
/* 옆면에 닿았으면 p 를 밖으로 밀어내고 _n 에 방향을 적는다 */
function sideAt(p, by, r) {
  for (const c of solids()) {
    if (by > c.h - 0.06) continue;
    const dx = p.x - c.x, dz = p.z - c.z;
    if (c.r) {
      const d = Math.hypot(dx, dz) || 1e-3; if (d >= c.r + r) continue;
      _n.set(dx / d, 0, dz / d); p.x = c.x + _n.x * (c.r + r + 0.002); p.z = c.z + _n.z * (c.r + r + 0.002); return true;
    }
    const px = c.hx + r - Math.abs(dx), pz = c.hz + r - Math.abs(dz); if (px <= 0 || pz <= 0) continue;
    if (px < pz) { _n.set(dx < 0 ? -1 : 1, 0, 0); p.x = c.x + _n.x * (c.hx + r + 0.002); }
    else { _n.set(0, 0, dz < 0 ? -1 : 1); p.z = c.z + _n.z * (c.hz + r + 0.002); }
    return true;
  }
  if (treeHit(ctx.W.trees, p.x, p.z, r, 0.85)) {
    const h = by - hT(p.x, p.z);
    for (const t of ctx.W.trees) {
      const R = t[2] * 0.85 + r, dx = p.x - t[0], dz = p.z - t[1], d = Math.hypot(dx, dz) || 1e-3;
      /* 굵은 것은 바위라 낮고, 가는 것은 나무라 높다 */
      if (d >= R || h > (t[2] > 0.45 ? t[2] * 0.9 : 2.5)) continue;
      _n.set(dx / d, 0, dz / d); p.x = t[0] + _n.x * (R + 0.002); p.z = t[1] + _n.z * (R + 0.002); return true;
    }
  }
  return false;
}
/* 텐트 천: 비스듬한 두 면과 뒷면을 지나갔으면 되돌린다. 앞은 열려 있어 안으로 들어갈 수 있다 */
function tentAt(p0, p) {
  const t = camp().tent, hw = t.w / 2; if (p.y > t.h || p.y < 0) return false;
  const s = q => hw * (1 - q.y / t.h) - Math.abs(q.x - t.x), s0 = s(p0), s1 = s(p), zb = t.z + t.l / 2;
  if (Math.abs(p.z - t.z) < t.l / 2 && s0 * s1 < 0) {
    const k = Math.hypot(t.h, hw), out = s0 < 0 ? 1 : -1;
    _n.set(Math.sign(p.x - t.x || 1) * t.h / k * out, hw / k * out, 0);
    p.addScaledVector(_n, Math.abs(s1) * t.h / k + 0.004); return true;
  }
  if (s1 > 0 && (p0.z - zb) * (p.z - zb) < 0) { _n.set(0, 0, p0.z > zb ? 1 : -1); p.z = zb + _n.z * 0.004; return true; }
  return false;
}

/* ══ 던지는 순간 (game.js) ══ 지금 시선과 손에 든 물건으로 값을 만든다 */
const r3 = v => Math.round(v * 1000) / 1000, arr = v => [r3(v.x), r3(v.y), r3(v.z)];
export function packThrow(type, it) {
  const cam = ctx.camera, ud = it.userData, d = cam.getWorldDirection(new V3());
  const q = it.getWorldQuaternion(new THREE.Quaternion()), p = cam.position.clone().addScaledVector(d, 0.15);
  const off = it.getWorldPosition(new V3()).sub(_a.set(...ITEM[type].mid).applyQuaternion(q)).sub(p);
  const w = new V3(-1, 0, 0).applyQuaternion(cam.quaternion).add(_a.set(rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(-0.2, 0.2))).normalize();
  return { n: ++throwN, k: type, am: r3(ud.amount), ck: r3(ud.cook || 0), lit: !!ud.lit, p: arr(p), v: arr(d.multiplyScalar(THROW.power)), o: arr(off), w: arr(w), q: [r3(q.x), r3(q.y), r3(q.z), r3(q.w)] };
}
/* own = 던진 사람 (내가 던졌으면 없음). 사람에게 맞았는지는 던진 사람 화면에서만 판정한다 */
export function spawnThrow(p, own = null) {
  const I = ITEM[p.k]; if (!I || !ctx.scene) return;
  if (S.scene !== ctx.scene) { S.fly = []; S.bits = []; S.rings = []; S.scene = ctx.scene; }
  const it = makeItem(p.k), ud = it.userData, g = new THREE.Group();
  ud.amount = clamp(+p.am || 0, 0, 1); ud.setAmount(ud.amount);
  if (ud.setCook) ud.setCook(p.ck || 0);
  if (ud.setLit) ud.setLit(!!p.lit);
  it.position.set(...I.mid); g.add(it); g.quaternion.set(...p.q).normalize();
  const f = { own, n: p.n, struck: false, k: p.k, I, g, ud, p: new V3(...p.p), v: new V3(...p.v), off: new V3(...p.o), w: new V3(...p.w).normalize(), sp: THROW.spin, t: 0, hitT: -9, rest: -1,
    wet: !!I.drop && ud.amount > 0.05, slide: 0, dir: new V3(), side: new V3(1, 0, 0), qT: new THREE.Quaternion() };
  g.position.copy(f.p).add(f.off); ctx.scene.add(g); S.fly.push(f);
  if (S.fly.length > 24) drop(S.fly.shift());
}

/* ══ 부딪힘 ══ */
const say = (type, p, arg) => sfxAt(type, p.x, p.y, p.z, arg);
/* 근처 동물이 듣는 소리 크기. 담배·스파클라는 아주 가까울 때만 */
const LOUD = { coffee: 1, whisky: 1, marsh: 0.8, smoke: 0.3, sparkler: 0.3 };
const heard = (f, k = 1) => animalNoise(f.p.x, f.p.z, LOUD[f.k] * k);
/* 남은 음료는 처음 부딪힐 때 쏟아진다 */
function spill(f, y) { if (!f.wet) return; f.wet = false; scatter(f.p, 9, f.I.drop, 1.1, 1.6, 0.008, 0.7, y); f.ud.setAmount(0); }
function smash(f, y) {
  const wet = f.wet; scatter(f.p, 12, 'glass', 1.3, 1.6, 0.012, THROW.stay, y + 0.006);
  if (wet) scatter(f.p, 8, 'whisky', 1.1, 1.4, 0.008, 0.7, y);
  say('glassBreak', f.p); if (wet) say('clink', f.p, 0.6);
  heard(f, 2);
  return false;
}
function burn(f) {
  const W = ctx.W, c = _a.set(camp().fire[0], 0.4, camp().fire[1]);
  W.firePop = 1; W.fireBurst = true;
  /* 확 타오르는 정도: 술이 남은 위스키 > 꼬치·담배·스파클라·빈 잔 > 남은 커피 (main.js 가 서서히 줄인다) */
  W.fireFlare = Math.max(W.fireFlare || 0, !f.wet ? 0.5 : f.k === 'whisky' ? 1 : 0.2);
  for (let i = 0; i < 14; i++) W.embers.spawn(c, { x: 0, y: 2.4, z: 0 }, 0.3, 1.3, 1.3);
  if (f.k === 'whisky' && f.wet) for (let i = 0; i < 12; i++) W.fire.spawn(c, { x: 0, y: 2.2, z: 0 }, 0.35, 0.6, 0.5);
  say('marshFlame', c); return false;
}
function plunge(f) {
  heard(f);
  _b.set(f.p.x, WATER_Y + 0.03, f.p.z); ripple(_b.x, _b.z);
  scatter(_b, 9, 'water', 0.8, 2.2, 0.012, 0.6, WATER_Y); say('plop', _b); say('splash', _b, 0.35); return false;
}
function thump(f) {
  heard(f);
  const s = surfaceAt(f.p.x, f.p.z), soft = s === 'snow' || s === 'sand';
  if (f.k === 'smoke') say('marshOut', f.p);
  else { say('woodLand', f.p, { k: f.k === 'coffee' ? 0.6 : 0.3 }); if (soft) say('plant', f.p, s); }
}
/* 땅에 닿음: 거의 튀지 않는다. 튀는 힘이 남으면 한 번 더 뜨고, 아니면 눕는다 */
function land(f, fl) {
  const { p, v, I } = f; p.y = fl + I.r;
  if (f.k === 'whisky') return smash(f, fl);
  if (f.t - f.hitT > 0.15) thump(f);
  f.hitT = f.t; spill(f, fl);
  if (f.k === 'smoke') { f.ud.tip.material.color.setHex(0x3a2a22); f.ud.glow.material.opacity = 0; for (let i = 0; i < 4; i++) ctx.W.sparks.spawn(p, 0.7, 0.2); }
  const up = -v.y * THROW.bounce;
  if (up > 0.6) { v.set(v.x * 0.5, up, v.z * 0.5); f.sp *= 0.6; return true; }
  const hs = Math.hypot(v.x, v.z);
  if (hs > 0.01) f.dir.set(v.x / hs, 0, v.z / hs); else f.dir.set(0, 0, 0);
  f.slide = Math.min(hs, Math.sqrt(2 * DECEL * (I.roll ? THROW.roll : 0.04)));
  /* 눕는 방향: 컵은 굴러가는 쪽과 직각, 나머지는 지금 향한 쪽 그대로. 비탈이면 비탈에 맞춘다 */
  if (Math.abs(fl - hT(p.x, p.z)) < 0.01) { const e = 0.08; _n.set(hT(p.x - e, p.z) - hT(p.x + e, p.z), 2 * e, hT(p.x, p.z - e) - hT(p.x, p.z + e)).normalize(); } else _n.copy(UP);
  _a.copy(I.ax).applyQuaternion(f.g.quaternion);
  if (I.roll && hs > 0.01) { f.side.set(f.dir.z, 0, -f.dir.x); _b.copy(f.side); if (_a.dot(_b) < 0) _b.negate(); } else _b.copy(_a);
  _b.addScaledVector(_n, -_b.dot(_n)); if (_b.lengthSq() < 1e-4) _b.set(1, 0, 0); _b.normalize();
  f.qT.setFromUnitVectors(_a, _b).multiply(f.g.quaternion);
  f.rest = 0; return true;
}
/* ── 사람에게 맞음 ── 잔은 깨지지 않고 툭 떨어진다 (깨지는 건 땅에서) */
function knock(f) { f.struck = true; f.hitT = f.t; f.sp *= 0.5; say('rodUp', f.p); say('woodLand', f.p, { k: 0.4 }); spill(f, floorAt(f.p.x, f.p.z, f.p.y - f.I.r)); }
function bodyHit(f) {
  const { p, v, I } = f;
  for (const b of bodies) {
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1e-3;
    if (d > 0.25 + I.r || p.y < b.y0 || p.y > b.y1) continue;
    const nx = dx / d, nz = dz / d, into = -(v.x * nx + v.z * nz); if (into <= 0) continue;
    p.x = b.x + nx * (0.27 + I.r); p.z = b.z + nz * (0.27 + I.r);
    v.x += nx * into * (1 + THROW.bounce); v.z += nz * into * (1 + THROW.bounce); v.multiplyScalar(0.35);
    knock(f);
    if (throwHooks.hit) throwHooks.hit({ to: b.id, n: f.n, p: arr(p), v: arr(v), g: [r3(nx), r3(nz)], q: b.quiet ? 1 : 0 });
    return true;
  }
  return false;
}
/* ── 멀티에서 받은 것 (net.js) ── */
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
export const validThrow = p => !!p && Object.hasOwn(ITEM, p.k) && Number.isFinite(p.n) && nums(p.p, 3) && nums(p.v, 3) && nums(p.o, 3) && nums(p.w, 3) && nums(p.q, 4) && Math.hypot(...p.v) < 30;
export const validHit = d => nums(d.p, 3) && nums(d.v, 3) && nums(d.g, 2);
/* 다른 사람이 던진 것이 누군가에게 맞았다: 같은 물건을 찾아 그 자리에서 떨어뜨린다 */
export function throwStruck(own, d) {
  const f = S.fly.find(o => o.own === own && o.n === d.n && o.rest < 0); if (!f) return;
  f.p.fromArray(d.p); f.v.fromArray(d.v).clampLength(0, 15); knock(f);
}
/* 내가 맞았을 때 화면이 잠깐 흔들린다 (main.js 가 매 프레임 부른다) */
export function throwShake() { shake = 1; shakeT = 0; }
export function throwCamera(camera, dt) {
  if (shake < 0.01) return;
  shakeT += dt; shake *= Math.exp(-dt * 6);
  camera.rotation.z += 0.045 * shake * Math.sin(shakeT * 36); camera.rotation.x -= 0.035 * shake * Math.cos(shakeT * 29);
}
const _p0 = new V3();
function step(f, dt) {
  const { p, v, I } = f, W = ctx.W, F = camp().fire, by = p.y - I.r;
  f.t += dt; _p0.copy(p); v.y -= G * dt; p.addScaledVector(v, dt);
  f.g.quaternion.premultiply(_q.setFromAxisAngle(f.w, f.sp * dt));
  if (f.t > 12 || Math.hypot(p.x, p.z) > 140) return false;
  if (W.fireLit && p.y < 0.85 && Math.hypot(p.x - F[0], p.z - F[1]) < 0.4) return burn(f);
  const fl = floorAt(p.x, p.z, by);
  if (W.cfg.water && p.y - I.r < WATER_Y && fl < WATER_Y - 0.05) return plunge(f);
  if (p.y - I.r <= fl) return land(f, fl);
  if (bodies && !f.struck && bodyHit(f)) return true;
  const tent = tentAt(_p0, p), hit = tent || sideAt(p, by, I.r);
  if (hit) {
    const into = -v.dot(_n), first = f.t - f.hitT > 0.15; f.hitT = f.t;
    if (!tent && f.k === 'whisky' && into > 2) return smash(f, floorAt(p.x, p.z, p.y - I.r));
    if (into > 0) v.addScaledVector(_n, into * (1 + THROW.bounce));
    if (first) { v.multiplyScalar(0.5); f.sp *= 0.6; say(tent ? 'rodUp' : 'woodLand', p, tent ? undefined : { k: 0.5 }); heard(f, 0.7); spill(f, floorAt(p.x, p.z, p.y - I.r)); }
  }
  return true;
}
function air(f, dt) {
  bodies = !f.own && !f.struck && throwHooks.bodies ? throwHooks.bodies() : null;
  const n = Math.max(1, Math.ceil(f.v.length() * dt / 0.05));
  for (let i = 0; i < n && f.rest < 0; i++) if (!step(f, dt / n)) return false;
  const j = Math.max(0, 1 - f.t / JOIN); f.g.position.copy(f.p).addScaledVector(f.off, j * j);
  if (f.wet && Math.random() < dt * 25) scatter(f.g.position, 1, f.I.drop, 0.25, 0.2, 0.007, 0.6, floorAt(f.p.x, f.p.z, f.p.y));
  if (f.k === 'smoke' && Math.random() < dt * 40) ctx.W.sparks.spawn(f.g.position, 0.15, 0.18);
  return true;
}
/* 땅에 닿은 뒤: 눕고, 조금 구르고, stay 초 뒤 작아지며 사라진다. 가장자리를 벗어나면 다시 떨어진다 */
function settled(f, dt) {
  const { p, I, g } = f; f.rest += dt;
  if (f.slide > 0) {
    const d = f.slide * dt; f.slide = Math.max(0, f.slide - DECEL * dt);
    p.addScaledVector(f.dir, d);
    if (sideAt(p, p.y - I.r, I.r)) f.slide = 0;
    const fl = floorAt(p.x, p.z, p.y - I.r);
    if (fl + I.r < p.y - 0.08) { f.v.copy(f.dir).multiplyScalar(f.slide); f.rest = -1; f.sp = 3; g.position.copy(p); return true; }
    p.y = fl + I.r;
    if (I.roll) f.qT.premultiply(_q.setFromAxisAngle(f.side, d / I.r));
  }
  g.position.copy(p); g.quaternion.slerp(f.qT, Math.min(1, dt * 16));
  const out = f.rest - THROW.stay; if (out > 0) { const k = 1 - out / 0.4; if (k <= 0) return false; g.scale.setScalar(k); }
  return true;
}

function drop(f) { f.g.removeFromParent(); f.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); }); }
function clearThrow() {
  S.fly.forEach(drop); S.bits.forEach(b => b.m.removeFromParent()); S.rings.forEach(r => { r.m.removeFromParent(); r.m.material.dispose(); });
  S.fly = []; S.bits = []; S.rings = [];
}
/* 매 프레임 (main.js). 1인은 멈춘 동안 dt 0 */
export function updateThrow(dt) {
  if (dt <= 0 || S.scene !== ctx.scene) return;
  S.fly = S.fly.filter(f => {
    const keep = f.rest >= 0 ? settled(f, dt) : air(f, dt); if (!keep) { drop(f); return false; }
    if (f.ud.lit) { f.ud.emitter.getWorldPosition(_a); for (let i = 0; i < 2; i++) ctx.W.sparks.spawn(_a); f.ud.glow.material.opacity = 0.6 + Math.random() * 0.4; }
    return true;
  });
  S.bits = S.bits.filter(b => {
    b.t += dt; if (b.t >= b.life) { b.m.removeFromParent(); return false; }
    const q = b.m.position;
    if (q.y > b.y || b.v.y > 0) { b.v.y -= 9.8 * dt; q.addScaledVector(b.v, dt); if (q.y < b.y) { q.y = b.y; b.v.set(0, 0, 0); } }
    b.m.scale.setScalar(b.s * Math.min(1, (b.life - b.t) / 0.3)); return true;
  });
  S.rings = S.rings.filter(r => {
    r.t += dt; const u = r.t / 1.2; if (u >= 1) { r.m.removeFromParent(); r.m.material.dispose(); return false; }
    r.m.visible = u > 0; if (u > 0) { r.m.scale.setScalar(0.04 + 0.6 * (1 - (1 - u) * (1 - u))); r.m.material.opacity = 0.6 * (1 - u); } return true;
  });
}
onLife('reset', 'throw', clearThrow);
onLife('sleep', 'throw', clearThrow);