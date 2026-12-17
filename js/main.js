import * as THREE from 'three';
import { ctx, state, settings, session } from './state.js';
import { updateNet, clockRule, netBusy, netTrunk, netSparks } from './net.js';
import { $, rnd, smooth, clamp, wrapPI } from './util.js';
import { applyTime, rebakeEnv, updateMeteors } from './scene.js';
import { paramsAt } from './time.js';
import { createPost } from './post.js';
import { spawnFlock, updateFlocks, updateLighthouse, MARSH_AT } from './props.js';
import { WATER_Y } from './terrain.js';
import { startAmbience, updateAudio, sfx, setSparkler, sparklerLevel, menuAmbience, setSipFocus, setRoast, setLying } from './audio.js';
import { bindInput, player, cam, anim, walk, updateHUD, updatePrompt, updateCaption, resetHand, isNightClock, itemEmptied, updateSleep, buildWithLoading, roastSpot, roastTarget, eatMarsh } from './game.js';
import { updateChop, chopCamera } from './chop.js';
import { updateFish } from './fish.js';
import { ROAST } from './data.js';
import { updateSnowman, snowMoving } from './snowman.js';
import { updateBeach, parasolMoving } from './beach.js';
import { updateDream, dreamOn, tintDream, dreamCamera } from './dream.js';
import { updateView, beginView, endView, viewThird } from './view.js';
import { camp } from './camp.js';
/* 홀덤 규칙 엔진 — 지금은 콘솔 시험용 (pokerTest()). H3 부터 방장이 판을 돌리는 데 쓴다 */
import './pokerEngine.js';
import { updateAnimals } from './animals.js';
import { updateWhale } from './whale.js';
import { updatePhoto } from './photo.js';
import { updateThrow, throwCamera } from './throw.js';

const FINE = matchMedia('(pointer:fine)').matches;
const canvas = $('#c');
const renderer = ctx.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, FINE ? 2 : 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = settings.shadow; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
/* AgX: 밝아질수록 하얗게 수렴해 불꽃·노을의 주황이 노랗게 틀어지지 않는다. 채도 보정은 post.js 에서 */
renderer.toneMapping = THREE.AgXToneMapping;
const camera = ctx.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 3000);
camera.rotation.order = 'YXZ';
ctx.hand = new THREE.Group(); camera.add(ctx.hand); ctx.hand.visible = false;
ctx.post = createPost(renderer, camera);
ctx.post.setBloom(settings.bloom);

/* 세로 화면(폰)은 수평 시야 78° 기준으로 수직 FOV 를 다시 계산한다. 기준 시야는 ctx.baseFov (장작 패기의 시야 펀치가 이 위에 더해진다) */
function fitView() {
  const a = innerWidth / innerHeight; camera.aspect = a;
  camera.fov = ctx.baseFov = a < 1 ? Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(78) / 2) / a))) : 70;
  camera.updateProjectionMatrix();
}
/* 물 반사용 렌더타깃·카메라 (데스크톱, 설정 켜짐일 때만) */
const reflSize = () => [Math.max(256, Math.round(innerWidth * 0.45)), Math.max(144, Math.round(innerHeight * 0.45))];
/* 물 반사는 PC 에서만 쓴다 → 모바일에서는 만들지 않는다 (terrain.js 의 uRefl 은 null 을 받아도 된다) */
ctx.reflRT = FINE ? new THREE.WebGLRenderTarget(...reflSize(), { type: THREE.HalfFloatType }) : null;
ctx.reflCam = new THREE.PerspectiveCamera(70, 1, 0.05, 3000);
const reflMat = new THREE.Matrix4(), _lk = new THREE.Vector3(), _rd = new THREE.Vector3(), clipArr = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -WATER_Y + 0.02)];
ctx.reflClip = clipArr;
/* 반사를 그리는 동안 숨긴 물체들의 원래 보임 상태 (매 프레임 재사용) */
const _noReflVis = [];
/* 손과 낚싯대는 카메라에 붙어 있어 반사 카메라에 엉뚱하게 잡히므로 숨긴다.
   W.noRefl 의 물체(낚싯줄·찌·물결 고리처럼 원래 숨겨져 있을 수 있는 것)는 숨기기 전 상태를 기억했다가 그대로 되돌린다 */
function renderReflection(scene) {
  const W = ctx.W; if (!W.water || !settings.reflect || !FINE) return;
  const rc = ctx.reflCam;
  rc.fov = camera.fov; rc.aspect = camera.aspect; rc.near = camera.near; rc.far = camera.far; rc.updateProjectionMatrix();
  rc.position.set(camera.position.x, 2 * WATER_Y - camera.position.y, camera.position.z);
  camera.getWorldDirection(_rd); _rd.y = -_rd.y; _lk.copy(rc.position).add(_rd);
  rc.up.set(0, -1, 0); rc.lookAt(_lk); rc.updateMatrixWorld();
  reflMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
  W.water.material.uniforms.uReflMat.value.copy(reflMat);
  const hv = ctx.hand.visible, rv = !!ctx.rod && ctx.rod.visible, wv = W.water.visible;
  const nr = W.noRefl; _noReflVis.length = nr.length;
  for (let i = 0; i < nr.length; i++) { _noReflVis[i] = nr[i].visible; nr[i].visible = false; }
  W.water.visible = false; ctx.hand.visible = false; if (ctx.rod) ctx.rod.visible = false;
  try {
    renderer.clippingPlanes = clipArr; renderer.setRenderTarget(ctx.reflRT); renderer.render(scene, rc);
  } finally {
    renderer.setRenderTarget(null); renderer.clippingPlanes = [];
    W.water.visible = wv; ctx.hand.visible = hv; if (ctx.rod) ctx.rod.visible = rv;
    for (let i = 0; i < nr.length; i++) nr[i].visible = _noReflVis[i];
  }
}
fitView();
addEventListener('resize', () => { fitView(); renderer.setSize(innerWidth, innerHeight); ctx.post.resize(innerWidth, innerHeight); if (ctx.reflRT) ctx.reflRT.setSize(...reflSize()); });

/* ── 바람(0..1): 풀·나무·연기·배경음·돌풍 소리가 모두 이 값을 읽는다. 느린 흐름 위에 가끔 돌풍이 솟는다 ── */
const WIND_BIAS = { lake: 0, beach: 0.05, snow: 0.1 };
function windAt(T, key) {
  const base = 0.35 + 0.12 * Math.sin(T * 0.023 + 1.1) + (WIND_BIAS[key] || 0);
  const g = Math.max(0, 0.6 * Math.sin(T * 0.091) + 0.5 * Math.sin(T * 0.047 + 2.3) + 0.15 * Math.sin(T * 0.31 + 0.7));
  return clamp(base + g * 0.55, 0, 1);
}

let last = performance.now(), T = 0, lastSec = -1;
const _c = new THREE.Color(), tmpV = new THREE.Vector3(), fwdV = new THREE.Vector3(), basePos = new THREE.Vector3(), sipPos = new THREE.Vector3(), firePos = new THREE.Vector3(), _sp = new THREE.Vector3();
/* 텐트 랜턴이 천에 비치는 색: 랜턴의 주황(_gw)과 천 색(_gc)을 섞는다 */
const _gw = new THREE.Color(0xff8a30), _gc = new THREE.Color();
const lampTo = (light, lit, base, floor, flick, dt) => { const tgt = lit ? Math.max(base, floor) * flick : 0; light.intensity += (tgt - light.intensity) * Math.min(1, dt * 6); };
function startExhale(h) { const k = Math.min(h, 3) / 3; anim.exhale = 0.35 + k * 0.75; anim.exhaleStr = 0.6 + k * 0.8; sfx('exhale'); }
/* 길게 마실 때 다음 '꿀꺽'까지의 간격. 위스키는 천천히 머금으므로 더 길다 */
const gulpGap = type => type === 'whisky' ? rnd(1.6, 2.2) : rnd(1.2, 1.7);
function burnSparkler(W, ud, dt) {
  ud.amount = Math.max(0, ud.amount - dt / 40); ud.setAmount(ud.amount);
  ud.emitter.getWorldPosition(tmpV);
  const n = 2 + (Math.random() < 0.6 ? 1 : 0); for (let i = 0; i < n; i++) W.sparks.spawn(tmpV);
  ud.glow.material.opacity = 0.6 + Math.random() * 0.4; ud.glow.scale.setScalar(0.12 + Math.random() * 0.05);
}
/* ── 스파클라 조명: 타는 스파클라를 1.2m 안에서 묶고, 카메라에 가까운 묶음부터 고정 개수의 라이트를 배정한다 ── */
const groups = [];
function assignSparkLights(W) {
  groups.length = 0;
  const each = ud => {
    ud.light.getWorldPosition(_sp);
    let g = null; for (const c of groups) if (c.p.distanceToSquared(_sp) < 1.44) { g = c; break; }
    if (g) { g.n++; g.p.lerp(_sp, 1 / g.n); } else groups.push({ p: _sp.clone(), n: 1, d: 0 });
  };
  if (W.item && W.item.userData.lit) each(W.item.userData);
  for (const s of W.planted) if (s.ud.lit) each(s.ud);
  for (const ud of netSparks()) each(ud);
  for (const g of groups) g.d = g.p.distanceToSquared(camera.position);
  groups.sort((a, b) => a.d - b.d);
  for (let i = 0; i < W.sparkLights.length; i++) {
    const l = W.sparkLights[i], g = groups[i];
    if (g) { l.position.copy(g.p); l.intensity = (2.0 + Math.random() * 1.3) * Math.min(g.n, 3); } else l.intensity = 0;
  }
}

/* ── 마시멜로 꼬치: 손 자세(쉬는 자세 ↔ 불에 내민 자세 ↔ 입으로 가져간 자세)와 익히기·불붙음 ──
   불에 내민 자세는 마시멜로가 불꽃 자리(roastTarget)에 오도록 매 프레임 꼬치를 그쪽으로 겨눈다.
   그 자리가 꼬치 길이보다 멀면 팔을 뻗듯 앞으로 밀어 준다 (최대 0.75m)
   먹는 자세는 꼬치를 아래에서 비스듬히 들어 올려 마시멜로를 입 앞으로 가져온다 */
const M_POS = new THREE.Vector3(0.24, -0.4, -0.42), M_ROT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.85, 0.12, 0));
const M_FWD = new THREE.Vector3(0, 0, -1), MOUTH = new THREE.Vector3(0.02, -0.07, -0.17), EAT_DIR = new THREE.Vector3(-0.3, 0.85, 0.43).normalize();
const _mp = new THREE.Vector3(), _mq = new THREE.Quaternion(), _rp = new THREE.Vector3(), _rq = new THREE.Quaternion(), _ep = new THREE.Vector3(), _eq = new THREE.Quaternion();
const _md = new THREE.Vector3(), _mw = new THREE.Vector3(), _up = new THREE.Vector3(), _iq = new THREE.Quaternion();
const ease = k => k * k * (3 - 2 * k);
let roastLv = 0, burnLv = 0;
function updateMarsh(W, ud, dt) {
  const hand = ctx.hand, spot = roastSpot();
  /* 굽는 자리에 들어오고 나갈 때 아이템 상자 안내(굽기 ↔ 먹기)를 바꾼다 */
  if (spot !== anim.spotPrev) { anim.spotPrev = spot; updateHUD(); }
  if (anim.roast) { anim.roastMin -= dt; if (spot !== 'roast' || (!anim.holding && anim.roastMin <= 0)) anim.roast = false; }
  anim.roastK += ((anim.roast ? 1 : 0) - anim.roastK) * Math.min(1, dt * 6);
  const inFire = anim.roast && anim.roastK > 0.85 && !ctx.paused && ud.amount > 0;
  if (inFire) ud.setCook(Math.min(ud.cook + dt, ROAST.at[2] + 3));
  /* 불붙음: 다 탄 뒤에도 불에 대고 있으면 불이 붙고, 떼면 1.6초 뒤 스스로 꺼진다 */
  if (!ctx.paused) {
    if (inFire && ud.cook >= ROAST.at[2]) { if (ud.burnT <= 0) sfx('marshFlame'); ud.burnT = 1.6; }
    else if (ud.burnT > 0) { ud.burnT -= dt; if (ud.burnT <= 0) sfx('marshOut'); }
  }
  const bk = ud.amount > 0 ? Math.min(1, Math.max(0, ud.burnT) / 0.4) : 0;
  ud.setBurn(bk > 0 ? bk * (0.85 + 0.1 * Math.sin(T * 23) + 0.05 * Math.sin(T * 41)) : 0);

  /* 자세: 쉬는 자세(걸을 때 살짝 흔들림) → 불에 내민 자세 → 먹는 자세 순으로 섞는다 */
  _mp.copy(M_POS); _mq.copy(M_ROT);
  _mp.x += Math.sin(player.bob * 0.5) * 0.01; _mp.y += Math.abs(Math.sin(player.bob)) * 0.012;
  if (anim.roastK > 0.001) {
    ctx.camera.worldToLocal(roastTarget(_md));
    _md.sub(M_POS); const dist = _md.length(); _md.normalize();
    _rp.copy(M_POS).addScaledVector(_md, clamp(dist - MARSH_AT, -0.15, 0.75)); _rq.setFromUnitVectors(M_FWD, _md);
    const k = ease(anim.roastK); _mp.lerp(_rp, k); _mq.slerp(_rq, k);
  }
  if (anim.eatT !== null) {
    anim.eatT += dt / 1.1; const u = anim.eatT, k = ease(u < 0.4 ? u / 0.4 : u < 0.6 ? 1 : Math.max(0, 1 - (u - 0.6) / 0.4));
    _ep.copy(MOUTH).addScaledVector(EAT_DIR, -MARSH_AT); _eq.setFromUnitVectors(M_FWD, EAT_DIR);
    _mp.lerp(_ep, k); _mq.slerp(_eq, k);
    if (u >= 0.45 && !anim.ate) { anim.ate = true; eatMarsh(); }
    if (u >= 1) anim.eatT = null;
  }
  hand.position.copy(_mp); hand.quaternion.copy(_mq);

  /* 불 앞에서: 가는 연기가 오르고(익을수록 진하게), 불이 붙으면 불티가 튄다. 작은 불꽃은 월드 위쪽으로 세운다 */
  if (inFire || bk > 0) {
    ud.core.getWorldPosition(_mw);
    const ck = Math.min(1, ud.cook / ROAST.at[2]);
    if (inFire && Math.random() < dt * (3 + 6 * ck)) W.smoke.spawn(_mw, { x: 0, y: 0.25, z: 0 }, 0.01, 1.8, 0.03, 0.012, 0.08, 0.1 + 0.15 * ck);
    if (bk > 0 && Math.random() < dt * 8) W.embers.spawn(_mw, { x: 0, y: 0.5, z: 0 }, 0.02, 0.5, 0.15);
    if (bk > 0) { W.item.getWorldQuaternion(_iq).invert(); _up.set(0, 1, 0).applyQuaternion(_iq); ud.flame.position.copy(ud.core.position).addScaledVector(_up, 0.02); }
  }
  roastLv = inFire ? 0.5 + 0.5 * Math.min(1, ud.cook / ROAST.at[2]) : 0; burnLv = bk;
}

function loop(now) {
  requestAnimationFrame(loop);
  /* 가려진 동안 bgTick 이 last 를 앞서 옮겨 두었을 수 있어 음수를 막는다 */
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  frame(dt, true);
}

/* ── 가려진 탭 (멀티) ──
   브라우저는 가려진 탭의 requestAnimationFrame 을 멈춘다. 그대로 두면 방장의 시계·동물·홀덤이 모두 멈추므로,
   Worker 타이머(가려져도 느려지지 않는다)로 그리기만 뺀 계산을 이어 간다. 한 걸음은 평소 최댓값인 0.05초로 나눈다 */
let bgWorker = null, bgTimer = null;
function bgTick() {
  if (!document.hidden || session.mode === 'solo') return;
  const now = performance.now();
  let rest = Math.min(2, (now - last) / 1000); last = now;
  while (rest > 0.001) { const dt = Math.min(0.05, rest); rest -= dt; frame(dt, false); }
}
function bgRun(on) {
  clearInterval(bgTimer); bgTimer = null;
  if (on && !bgWorker) {
    try {
      const src = 'let t=0;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),100);};';
      bgWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      bgWorker.onmessage = bgTick;
    } catch (e) { bgWorker = null; }
  }
  if (bgWorker) bgWorker.postMessage(on);
  else if (on) bgTimer = setInterval(bgTick, 100);
}
document.addEventListener('visibilitychange', () => bgRun(document.hidden));

/* 한 프레임. draw = false 면 계산만 하고 그리지 않는다 */
function frame(dt, draw) {
  const W = ctx.W, scene = ctx.scene;
  /* 씬이 없거나 사전 컴파일 중에는 그리지 않는다 (로딩 화면이 덮고 있다) */
  if (!scene || ctx.compiling) return;
  T += dt; W.uTime.value = T; ctx.post.update(T);
  W.wind.value = windAt(T, W.cfg.key);
  const hand = ctx.hand;

  /* 시간 흐름: 잠자는 동안(잠자기 화면이 직접 돌린다)과 꿈속(0:00 에 멈춘다)에는 흐르지 않는다.
     멀티에서는 일시정지해도 세계가 멈추지 않고, 친구는 방장의 하루 길이·시간 흐름을 따른다 (net.js clockRule) */
  const cr = clockRule();
  if (ctx.running && cr.flow && (!ctx.paused || session.mode !== 'solo') && state.mode !== 'sleep' && !dreamOn()) state.clock = (state.clock + dt / (cr.dayMin * 60)) % 1;
  /* 꿈속이면 시간대 값 위에 꿈의 하늘색을 덮어쓴다 */
  paramsAt(state.clock, W.tm); tintDream(W.tm);
  if (Math.floor(T) !== lastSec) { lastSec = Math.floor(T); if (ctx.running) updateCaption(); }
  { const night = isNightClock(state.clock); if (ctx.running && night !== W.wasNight) { W.wasNight = night; startAmbience(W.cfg.ambience, night ? 'night' : 'day'); } }

  if (!ctx.running) { const a = T * 0.06; camera.position.set(Math.sin(a) * 9.5, 2.3 + Math.sin(T * 0.13) * 0.3, 2 + Math.cos(a) * 9.5); camera.lookAt(0, 0.9, 0.3); }
  else {
    if (cam.t < 1) {
      cam.t = Math.min(1, cam.t + dt / 1.3); const k = smooth(0, 1, cam.t);
      camera.position.lerpVectors(cam.from, cam.to, k); camera.position.y += Math.sin(k * Math.PI) * 0.18;
      player.yaw = cam.yawFrom + wrapPI(cam.yawTo - cam.yawFrom) * k; player.pitch = cam.pitchFrom + (cam.pitchTo - cam.pitchFrom) * k;
      if (cam.t >= 1) { player.yaw = cam.yawTo; player.pitch = cam.pitchTo; updateHUD(); anim.lastTargetId = undefined; }
    } else if (state.mode === 'walk' && !ctx.paused) walk(dt);
    camera.rotation.y = player.yaw; camera.rotation.x = player.pitch + Math.sin(T * 0.7) * 0.003; camera.rotation.z = Math.sin(T * 0.5) * 0.002;
    updatePrompt(); if (!ctx.paused || session.mode !== 'solo') updateSleep(dt);
  }
  updatePhoto(dt);
  chopCamera(camera, dt, cam.t >= 1);
  /* 꿈: 운석이 부딪힌 충격만큼 화면이 흔들린다 */
  dreamCamera(camera, dt);
  /* 던진 물건에 맞으면 잠깐 흔들린다 */
  throwCamera(camera, dt);
  camera.updateMatrixWorld();
  updateFish(ctx.paused ? 0 : dt);
  applyTime();
  updateAudio(dt);
  W.envT += dt; if (draw && W.envT > 6) { W.envT = 0; if (cr.flow) rebakeEnv(); }
  /* 그림자맵: 손 가까이 빠르게 움직이는 것(장작·눈덩이·파라솔)은 매 프레임,
     3인칭 내 몸·다른 사람 아바타는 초당 30번(사람 걸음에는 충분), 그 밖에는 0.1초마다 */
  {
    const hard = ctx.running && (state.mode === 'chop' || snowMoving() || parasolMoving());
    const soft = ctx.running && (viewThird() || netBusy());
    W.shT += dt;
    if (W.shT >= (hard ? 0 : soft ? 1 / 30 : 0.1)) { W.shT = 0; renderer.shadowMap.needsUpdate = true; }
  }

  /* 트렁크 뚜껑: 트렁크 창이 열린 동안, 또는 꿈속에서 총을 꺼낼 때 W.trunkT 동안 열린다 */
  if (W.trunkLid) { W.trunkT = Math.max(0, (W.trunkT || 0) - dt); const tgt = state.mode === 'trunk' || W.trunkT > 0 || netTrunk() ? -1.55 : 0; W.trunkLid.rotation.x += (tgt - W.trunkLid.rotation.x) * Math.min(1, dt * 5); }
  /* 아이스박스 뚜껑: 꼬치를 꺼내거나 넣을 때 W.coolerT 동안 80° 까지 열렸다가 바로 닫힌다 */
  if (W.coolerLid) { W.coolerT = Math.max(0, (W.coolerT || 0) - dt); const tgt = W.coolerT > 0 ? -1.4 : 0; W.coolerLid.rotation.x += (tgt - W.coolerLid.rotation.x) * Math.min(1, dt * 6); }
  if (W.snow) { W.snow.material.size = 0.12 * (ctx.zoom || 1); const p = W.snow.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.array[i * 3 + 1] - dt * 1.1; p.array[i * 3] += Math.sin(T * 0.8 + i) * 0.4 * dt; if (y < -1) { y = 30; p.array[i * 3] = camera.position.x + rnd(-35, 35); p.array[i * 3 + 2] = camera.position.z + rnd(-40, 20); } p.array[i * 3 + 1] = y; } p.needsUpdate = true; }
  if (W.ff) { W.ff.material.size = 0.14 * (ctx.zoom || 1); const p = W.ff.geometry.attributes.position; W.ffBase.forEach((b, i) => { p.array[i * 3] = b[0] + Math.sin(T * 0.5 + b[3]) * 1.2; p.array[i * 3 + 1] = b[1] + Math.sin(T * 0.9 + b[3] * 2) * 0.4; p.array[i * 3 + 2] = b[2] + Math.cos(T * 0.4 + b[3]) * 1.2; }); p.needsUpdate = true; W.ff.material.opacity = (0.45 + 0.4 * Math.sin(T * 1.7)) * Math.min(1, W.tm.stars * 2.5); }
  if (W.cfg.birds && W.sunUp) { W.birdT -= dt; if (W.birdT < 0) { spawnFlock(); W.birdT = rnd(16, 38); } }
  updateFlocks(dt, T);
  updateMeteors(dt);
  updateLighthouse(T);
  updateAnimals(ctx.running && (!ctx.paused || session.mode !== 'solo') ? dt : 0);
  updateWhale(ctx.running && (!ctx.paused || session.mode !== 'solo') ? dt : 0);
  if (!ctx.paused) updateChop(dt);
  /* 눈사람: 메뉴에서는 dt 0. 1인은 멈춘 동안에도 0 (굴리는 소리도 잦아든다), 멀티는 세계가 멈추지 않는다 */
  updateSnowman(ctx.running && (!ctx.paused || session.mode !== 'solo') ? dt : 0);
  /* 해변 파라솔·랜턴 (1인은 멈춘 동안 움직이지 않는다) */
  updateBeach(ctx.paused && session.mode === 'solo' ? 0 : dt);
  /* 던진 물건 (모닥불 계산보다 먼저 — 불에 들어가면 그 프레임에 불티가 솟는다) */
  updateThrow(ctx.running && (!ctx.paused || session.mode !== 'solo') ? dt : 0);
  /* 꿈: 운석·총의 반동·번쩍임·남은 시간 (메뉴에서는 dt 0, 1인은 멈춘 동안에도 0 — 멀티는 세계가 멈추지 않는다) */
  updateDream(ctx.running && (!ctx.paused || session.mode !== 'solo') ? dt : 0);
  const flick = 0.92 + 0.06 * Math.sin(T * 13) + 0.04 * Math.sin(T * 31);
  if (W.lantern) { lampTo(W.lantern, W.lanternLit, W.tm.lantern * 0.7, 1.5, flick, dt); if (W.lanternObj) W.lanternObj.userData.setLit(W.lanternLit); }
  if (W.tentLamp) { lampTo(W.tentLamp, W.tentLampLit, W.tm.tentLamp, 1.2, flick, dt); if (W.tentLampObj) W.tentLampObj.userData.setLit(W.tentLampLit); }
  /* 차 실내등: 빛은 항상 장면에 있고 세기만 바뀐다 (재컴파일 없음) */
  if (W.dome) {
    W.domeK += ((W.domeLit ? 1 : 0) - W.domeK) * Math.min(1, dt * 10);
    W.dome.light.intensity = 1.5 * W.domeK; W.dome.lens.material.emissiveIntensity = 0.8 * W.domeK;
  }
  /* 텐트 랜턴이 켜지면 밖에서 천이 은은하게 빛난다. 어두운 천일수록 덜 비치고,
     큰 면이 빠르게 깜빡이면 지직거려 보이므로 점광원의 떨림(flick)은 곱하지 않는다 */
  if (W.tentCloth) {
    W.tentGlow = (W.tentGlow || 0) + ((W.tentLampLit ? 1 : 0) - (W.tentGlow || 0)) * Math.min(1, dt * 3);
    const k = 0.32 * W.tentGlow * (0.97 + 0.03 * Math.sin(T * 1.7));
    W.tentCloth.forEach(m => {
      const c = m.color, mx = Math.max(c.r, c.g, c.b, 1e-3), pass = 0.2 + 0.8 * Math.min(1, mx * 1.6);
      _gc.setRGB(c.r / mx, c.g / mx, c.b / mx); m.emissive.copy(_gw).lerp(_gc, 0.5).multiplyScalar(k * pass);
    });
  }
  if (W.dockLight) { W.dockLight.intensity = W.tm.lantern * 0.8 * (0.96 + 0.04 * Math.sin(T * 3.1)); if (W.dockLampObj) W.dockLampObj.userData.setLit(W.tm.lantern > 0.5); }
  /* 홀덤 테이블 랜턴: 부두 랜턴처럼 시간대에 맞춰 저절로 켜진다 */
  if (W.pokerLight) { W.pokerLight.intensity = W.tm.lantern * 0.35 * (0.96 + 0.04 * Math.sin(T * 2.7)); if (W.pokerLampObj) W.pokerLampObj.userData.setLit(W.tm.lantern > 0.5); }
  if (W.stars) W.stars.material.uniforms.uOp.value = W.tm.stars;

  /* ── 모닥불: 기본 밝기는 부드럽게 따라가고, 오디오의 파칙(W.firePop)이 순간적으로 얹힌다. 큰 파칙(W.fireBurst)에는 불티가 솟는다 ── */
  W.fireK = (W.fireK || 0) + ((W.fireLit ? 1 : 0) - (W.fireK || 0)) * Math.min(1, dt * 2.5);
  if (W.fireLight) W.fireLight.shadow.autoUpdate = W.fireK > 0.01;
  W.firePop *= Math.exp(-dt * 10);
  /* 무언가를 불에 던져 넣으면 1~2초 크게 타오른다 (throw.js burn) */
  W.fireFlare = (W.fireFlare || 0) * Math.exp(-dt * 1.8);
  if (W.flames) W.flames.forEach((f, i) => { f.material.uniforms.uK.value = W.fireK; f.visible = W.fireK > 0.02; f.scale.y = W.fireK * (0.85 + 0.2 * Math.sin(T * 8.5 + i * 1.3) + 0.1 * Math.sin(T * 21 + i) + 0.25 * W.firePop + 0.7 * W.fireFlare); f.scale.x = 0.9 + 0.1 * Math.sin(T * 6.7 + i * 2) + 0.2 * W.fireFlare; });
  if (W.logGlow) W.logGlow.forEach((s, i) => { s.material.opacity = Math.min(1, W.fireK * (0.55 + 0.45 * Math.sin(T * 13 + i * 1.9) + 0.3 * W.firePop)); });
  if (W.fireLight) {
    { const f = camp().fire; firePos.set(f[0], 0.25, f[1]); }
    W.fireBase += ((W.fireLit ? W.tm.fireI : 0) - W.fireBase) * Math.min(1, dt * 4);
    W.fireLight.intensity = W.fireBase * (0.88 + 0.07 * Math.sin(T * 17) + 0.05 * Math.sin(T * 41) + 0.45 * W.firePop + 0.8 * W.fireFlare);
    W.emberCore.material.color.lerp(_c.setHex(W.fireLit ? 0xff6a1a : 0x2a1c14), Math.min(1, dt * 3));
    if (W.fireLit) {
      if (Math.random() < W.fireFlare) W.fire.spawn(firePos, { x: 0, y: 2.0, z: 0 }, 0.32, 0.55, 0.35);
      if (Math.random() < 0.45) W.fire.spawn(firePos, { x: 0, y: 1.3, z: 0 }, 0.3, 0.45, 0.3);
      if (Math.random() < 0.3) W.fireCore.spawn(firePos, { x: 0, y: 1.4, z: 0 }, 0.12, 0.35, 0.2);
      if (Math.random() < 0.14) W.embers.spawn(firePos, { x: 0, y: 1.8, z: 0 }, 0.3, 1.6, 0.6);
      if (Math.random() < 0.09) W.smoke.spawn(tmpV.copy(firePos).setY(1.2), { x: 0.04, y: 0.5, z: 0 }, 0.2, 5.0, 0.1, 0.2, 1.0, 0.16);
      if (W.fireBurst) {
        W.fireBurst = false;
        for (let i = 0; i < 8; i++) W.embers.spawn(firePos, { x: 0, y: 2.6, z: 0 }, 0.25, 1.4, 1.2);
        for (let i = 0; i < 3; i++) W.fireCore.spawn(firePos, { x: 0, y: 1.8, z: 0 }, 0.15, 0.3, 0.3);
      }
    } else W.fireBurst = false;
  }

  roastLv = burnLv = 0;
  /* ── 손에 든 것 (장작을 패는 동안에는 손을 숨기므로 건너뛴다). 꿈의 총은 dream.js 가 반동을 맡는다 ── */
  if (W.item && ctx.running && state.mode !== 'chop') {
    const type = state.item, ud = W.item.userData;
    if (type === 'sparkler') {
      if (ud.lit && (!ctx.paused || session.mode !== 'solo')) { burnSparkler(W, ud, dt); if (ud.amount === 0) { ud.setLit(false); itemEmptied(); } }
    } else if (type === 'marsh') updateMarsh(W, ud, dt);
    else if (type !== 'gun') {
      if (anim.sipT !== null) {
        const atMouth = anim.holding && anim.sipT >= 0.5 && ud.amount > 0 && !ctx.paused;
        if (atMouth) { anim.sipT = 0.5; anim.holdT += dt; } else anim.sipT += dt / 1.7;
        const k = Math.sin(Math.PI * Math.min(anim.sipT, 1));
        if (type === 'smoke') { basePos.set(0.2, -0.13, -0.4); sipPos.set(0.04, -0.045, -0.2); hand.rotation.set(0, 0.6 + k * 0.5, 0.15 + k * 0.1); }
        else { basePos.set(0.22, -0.2, -0.45); sipPos.set(0.06, -0.08, -0.27); hand.rotation.set(k * 0.55, 0, k * -0.1); }
        hand.position.lerpVectors(basePos, sipPos, k);
        if (k > 0.85 && ud.amount > 0) {
          const rate = type === 'smoke' ? 0.07 : type === 'coffee' ? 0.22 : 0.28;
          ud.amount = Math.max(0, ud.amount - rate * dt); ud.setAmount(ud.amount);
          /* 잔이 입에 닿아 있는 동안 배경이 살짝 물러나고, 길게 들고 있으면 불규칙한 간격으로 다시 넘긴다 */
          if (type !== 'smoke') {
            if (!anim.mouth) { anim.mouth = true; anim.leftLips = false; anim.nextSwallow = T + gulpGap(type); setSipFocus(true); }
            else if (anim.holding && T >= anim.nextSwallow) { anim.lastGulp = T; anim.nextSwallow = T + gulpGap(type); sfx('swallow', type); }
          }
          if (ud.amount === 0) { if (type === 'smoke') startExhale(anim.holdT); itemEmptied(); }
        }
        /* 잔이 입술에서 떨어질 때 한 모금을 넘긴다. 방금 넘겼다면 겹치지 않게 건너뛴다 */
        if (type !== 'smoke' && anim.mouth && !anim.leftLips && anim.sipT > 0.5 && k < 0.9) {
          anim.leftLips = true; setSipFocus(false);
          if (!ctx.paused && T - anim.lastGulp > 0.6) { anim.lastGulp = T; sfx('swallow', type); }
        }
        /* 잔을 다 내렸을 때: 담배는 연기를 내쉬고, 위스키는 얼음이 자리를 잡는다 */
        if (W.item && anim.sipT >= 1) {
          anim.sipT = null; anim.holding = false;
          if (type === 'smoke') startExhale(anim.holdT);
          else if (type === 'whisky') sfx('clink', 0.3);
          anim.mouth = false; resetHand();
        }
      }
      if (W.item && !ctx.photoMode) {
        ud.emitter.getWorldPosition(tmpV);
        if (type === 'coffee' && ud.amount > 0.02 && T - anim.lastSteam > 0.07) { anim.lastSteam = T; W.steam.spawn(tmpV, { x: 0, y: 0.22, z: 0 }, 0.02, 2.2); }
        if (type === 'smoke') { const puff = anim.sipT !== null && anim.sipT > 0.35; ud.tip.material.color.setHex(puff ? 0xffb060 : 0xff5a1a); ud.glow.material.opacity = puff ? 0.95 : 0.5 + 0.1 * Math.sin(T * 6); if (T - anim.lastSteam > (puff ? 0.03 : 0.12)) { anim.lastSteam = T; W.smoke.spawn(tmpV, { x: 0.02, y: 0.16, z: 0 }, 0.01, 3.2, 0.03, 0.02, 0.16, 0.22); } }
      }
    }
  }
  /* 던지려고 조준하는 동안 손목을 살짝 젖힌다 (꼬치는 updateMarsh 가 자세를 맡는다) */
  anim.aimK += ((anim.aim ? 1 : 0) - anim.aimK) * Math.min(1, dt * 12);
  if (W.item && ctx.running && anim.sipT === null && anim.aimK > 0.002 && state.item !== 'marsh' && state.item !== 'gun') hand.rotation.x = (state.item === 'sparkler' ? -0.2 : 0) + 0.45 * anim.aimK;
  /* 마시는 중이 아니면 포커스를 풀어 둔다 (도중에 끊겨도 남지 않게). 같은 상태면 audio.js 가 아무것도 하지 않는다 */
  if (anim.sipT === null) setSipFocus(false);
  /* 돗자리에 누워 있는 동안 배경 바람이 살짝 물러나 파도가 또렷해진다 */
  setLying(ctx.running && state.mode === 'seated' && state.seat === 'mat');
  /* 마시멜로 굽는 소리 (게임 중에만, 멈춘 동안에는 불꽃 소리도 멈춘다) */
  setRoast(ctx.running ? roastLv : 0, ctx.running && !ctx.paused ? burnLv : 0);
  if (anim.exhale > 0 && ctx.running) {
    anim.exhale -= dt; camera.getWorldDirection(fwdV); tmpV.copy(camera.position).addScaledVector(fwdV, 0.22); tmpV.y -= 0.06;
    for (let i = 0; i < 2; i++) W.smoke.spawn(tmpV, { x: fwdV.x * 0.5, y: 0.1 + fwdV.y * 0.5, z: fwdV.z * 0.5 }, 0.05, 2.6 * anim.exhaleStr, 0.18, 0.06, 0.4, 0.3);
  }

  /* ── 땅에 꽂힌 스파클라: 다 타면 20초 뒤 2초에 걸쳐 사라진다. 치익 소리는 가장 가까운 것 기준 ── */
  let sparkLv = W.item && W.item.userData.lit ? 1 : 0;
  for (const s of W.planted) {
    const ud = s.ud;
    if (ud.lit) {
      if (!ctx.paused || session.mode !== 'solo') {
        burnSparkler(W, ud, dt);
        sparkLv = Math.max(sparkLv, 1 / (1 + 0.35 * tmpV.distanceToSquared(camera.position)));
        if (ud.amount === 0) { ud.setLit(false); s.doneT = 0; sfx('sparkOff'); }
      } else { ud.emitter.getWorldPosition(tmpV); sparkLv = Math.max(sparkLv, 1 / (1 + 0.35 * tmpV.distanceToSquared(camera.position))); }
      if (ud.decal) { ud.decal.visible = ud.lit; ud.decal.material.opacity = 0.3 + Math.random() * 0.2; }
    } else if (s.doneT >= 0) {
      s.doneT += dt; const k = 1 - smooth(18, 20, s.doneT); s.g.scale.setScalar(Math.max(0.001, k));
      if (s.doneT >= 20) { scene.remove(s.g); s.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); s.gone = true; }
    }
  }
  if (W.planted.length) W.planted = W.planted.filter(s => !s.gone);
  /* 다른 사람 손에서 타는 스파클라도 가까우면 치익 소리가 커진다 */
  for (const ud of netSparks()) { ud.emitter.getWorldPosition(tmpV); sparkLv = Math.max(sparkLv, 1 / (1 + 0.35 * tmpV.distanceToSquared(camera.position))); }
  if (W.sparkLights) assignSparkLights(W);
  /* 스파클라 소리는 게임 중에만 */
  const sparkOn = ctx.running && sparkLv > 0;
  setSparkler(sparkOn); if (sparkOn) sparklerLevel(sparkLv);

  if (W.prints) W.prints.update(dt);
  W.sparks.update(dt);
  /* 연기·김은 바람을 따라 옆으로 흐른다 */
  const wv = W.wind.value;
  W.steam.update(dt, 0.01 + 0.04 * wv); W.smoke.update(dt, 0.015 + 0.06 * wv); W.fire.update(dt); W.fireCore.update(dt); W.embers.update(dt, 0.1);
  /* 멀티: 스냅샷 보내기·받은 아바타 움직이기·방장 시계 (1인이면 아무것도 하지 않는다) */
  updateNet(dt);
  updateView(dt);
  if (!draw) return;
  const third = beginView(camera);
  renderReflection(scene);
  ctx.post.render();
  if (third) endView(camera);
}

/* 루프는 바로 돌리고, 첫 빌드도 buildWithLoading 을 거친다 (로딩 중에 장소를 바꿔도 마지막 요청만 반영).
   로딩 중에 첫 입력이 들어오면 boot() 의 menuAmbience 는 씬이 없어 넘어가므로, 빌드가 끝난 뒤 여기서 시작한다 */
bindInput();
requestAnimationFrame(loop);
buildWithLoading(() => { if (!ctx.running) menuAmbience(state.bg); });