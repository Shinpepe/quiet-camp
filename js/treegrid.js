import { ctx } from './state.js';

/* ══ 나무 줄기 격자 (걷기·동물·눈덩이 충돌) ══
   W.trees([x, z, 반지름] 목록 — 나무 줄기·바위·유목·파라솔 기둥·태클 상자·눈덩이·눈사람)를 CELL m 칸으로 나눠 둔다.
   충돌을 물을 때 그 자리 근처 칸만 살펴보므로, 호수 숲처럼 줄기가 2000개쯤 되어도 수십 개만 비교한다.
   결과는 예전처럼 목록 전체를 훑었을 때와 똑같다 (콘솔에서 treeGridTest() 로 확인한다).
   W.trees 는 그대로 진짜 목록이다 — 넣고(push) 빼는(splice) 곳은 고치지 않아도 된다.
   목록이 바뀌면(배열이 새것이거나, 길이나 마지막 항목이 달라지면) 다음 물음 때 격자를 다시 만든다 (2000개에 1ms 안팎).
   주의: 항목 안의 숫자를 그 자리에서 고치면 알아채지 못한다. 옮기려면 빼고 새 배열로 넣는다 (지금 모든 코드가 그렇게 한다) */
const CELL = 4, OFF = 4096, SPAN = 8192;
const key = (i, j) => (i + OFF) * SPAN + (j + OFF);
let src = null, len = -1, last, cells = new Map();

/* 항목마다 그 원이 걸치는 칸 모두에 넣는다 */
function rebuild(T) {
  cells = new Map(); src = T; len = T.length; last = T[len - 1];
  for (const t of T) {
    const r = t[2];
    const i0 = Math.floor((t[0] - r) / CELL), i1 = Math.floor((t[0] + r) / CELL);
    const j0 = Math.floor((t[1] - r) / CELL), j1 = Math.floor((t[1] + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = key(i, j), c = cells.get(k);
      if (c) c.push(t); else cells.set(k, [t]);
    }
  }
}

/* (x, z) 가 어떤 항목에 닿는지: 중심 거리 < 반지름 × k + extra 이면 닿는다.
   blockedAt: extra = 몸 반지름(PR) · 동물: k 0.85, extra = 여유 · 눈덩이: extra = 눈덩이 반지름.
   k 는 1 이하만 쓴다 (칸은 반지름 그대로의 원으로 나눠 두었다) */
export function treeHit(T, x, z, extra, k = 1) {
  if (T !== src || T.length !== len || T[T.length - 1] !== last) rebuild(T);
  const i0 = Math.floor((x - extra) / CELL), i1 = Math.floor((x + extra) / CELL);
  const j0 = Math.floor((z - extra) / CELL), j1 = Math.floor((z + extra) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const c = cells.get(key(i, j)); if (!c) continue;
    for (const t of c) { const dx = x - t[0], dz = z - t[1], r = t[2] * k + extra; if (dx * dx + dz * dz < r * r) return true; }
  }
  return false;
}

/* 콘솔 시험: treeGridTest() — 지금 씬에서 무작위 자리 n 곳을 예전 방식(전체 훑기)과 격자로 각각 물어 결과가 같은지, 얼마나 걸리는지 */
globalThis.treeGridTest = (n = 20000) => {
  const T = ctx.W && ctx.W.trees; if (!T) return '씬이 아직 없다';
  const lin = (x, z, e, k) => { for (const t of T) { const dx = x - t[0], dz = z - t[1], r = t[2] * k + e; if (dx * dx + dz * dz < r * r) return true; } return false; };
  const E = [0.35, 0.12, 0.45, 0.05], pts = [];
  for (let i = 0; i < n; i++) pts.push([Math.random() * 160 - 80, Math.random() * 160 - 80, E[i % 4], i % 2 ? 1 : 0.85]);
  treeHit(T, 0, 0, 0.35);
  let t0 = performance.now(); const a = pts.map(p => lin(p[0], p[1], p[2], p[3])); const tl = performance.now() - t0;
  t0 = performance.now(); const b = pts.map(p => treeHit(T, p[0], p[1], p[2], p[3])); const tg = performance.now() - t0;
  let bad = 0, hit = 0; for (let i = 0; i < n; i++) { if (a[i] !== b[i]) bad++; if (a[i]) hit++; }
  return `항목 ${T.length}개 · 자리 ${n}곳 (닿음 ${hit}) · 결과 다름 ${bad} · 예전 ${tl.toFixed(1)}ms → 격자 ${tg.toFixed(1)}ms`;
};