import { BG, TIME, GEAR, GEAR_DEFAULT, ANIMALS } from './data.js';

const fine = matchMedia('(pointer:fine)').matches;
export const ctx = { renderer: null, camera: null, hand: null, rod: null, post: null, pmrem: null, scene: null, W: {}, running: false, paused: false };

/* ── 저장: 설정·마지막 장소·시작 시각·장비 색·기록을 localStorage 한 키에 둔다.
   저장소가 막혀 있으면 조용히 기본값으로 돌아가고, 불러온 값은 타입과 범위를 검사한다 ── */
const KEY = 'quiet-camp:v1';
/* 저장 형식 버전. 2 부터 하루 길이(dayMin)를 사용자가 메뉴에서 고른다.
   그 전 저장본의 dayMin 은 슬라이더가 없던 시절의 옛 기본값(30)일 뿐이라 읽지 않는다 */
const SAVE_V = 2;
/* 하루 길이(실제 분): 메뉴·일시정지 슬라이더가 이 네 단계 중 하나를 고른다 */
export const DAY_LEN = [30, 60, 120, 240];
const DEFAULTS = { vol: 0.5, sens: 1, shadow: true, bloom: true, ao: fine, reflect: fine, flow: true, dayMin: 60, third: false };
const RANGE = { vol: [0, 1], sens: [0.3, 2], dayMin: [30, 240] };
function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
const saved = load();

export const settings = { ...DEFAULTS };
if (saved.settings && typeof saved.settings === 'object') {
  const oldSave = (saved.v || 1) < 2;
  for (const k in DEFAULTS) {
    if (k === 'dayMin' && oldSave) continue;
    const v = saved.settings[k];
    if (typeof v !== typeof DEFAULTS[k]) continue;
    if (typeof v === 'number') { if (!Number.isFinite(v)) continue; const r = RANGE[k]; settings[k] = r ? Math.min(r[1], Math.max(r[0], v)) : v; }
    else settings[k] = v;
  }
}
/* 하루 길이는 네 단계 중 가장 가까운 값으로 맞춘다 (슬라이더가 단계 번호로 읽는다) */
settings.dayMin = DAY_LEN.reduce((a, b) => Math.abs(b - settings.dayMin) < Math.abs(a - settings.dayMin) ? b : a);

const bg0 = BG[saved.bg] ? saved.bg : 'lake', time0 = TIME[saved.time] ? saved.time : 'sunset';
/* 목록에 없는 장비 색은 기본색으로 */
const pickGear = (k, def) => GEAR.some(g => g.key === k) ? k : def;

/* 지금 캠핑 방식 (저장하지 않는다): solo = 1인 캠핑, host = 캠핑장을 연 방장, guest = 놀러 간 친구. code = 초대 코드
   seed = 월드 시드. 방장은 초대할 때 정하고 친구는 연결되면 받는다(net.js). null 이면 빌드마다 새로 (1인)
   gear = 친구가 쓰는 방장의 차·텐트 색 { car, tent } (내 저장값은 그대로 둔다). null 이면 내 색 */
/* home = 친구로 놀러 간 동안 맡겨 둔 내 원래 장소·시각 { bg, time } (저장할 때 이 값을 쓴다) */
export const session = { mode: 'solo', code: null, seed: null, gear: null, home: null };

/* clock: 하루를 0..1 로 (0 = 자정, 0.5 = 정오). carColor·tentColor·jacketColor 는 GEAR 의 key. name = 멀티 캠핑 이름표 (12자까지) */
export const state = { bg: bg0, time: time0, clock: TIME[time0].clock, item: null, mode: 'seated', seat: 'car',
  carColor: pickGear(saved.carColor, GEAR_DEFAULT.car), tentColor: pickGear(saved.tentColor, GEAR_DEFAULT.tent), jacketColor: pickGear(saved.jacketColor, GEAR_DEFAULT.jacket),
  name: typeof saved.name === 'string' ? saved.name.slice(0, 12) : '' };

/* 기록
   fish: 종 이름 → { best: 최고 크기(cm), count: 잡은 수, first: { bg: 장소 key, clock: 게임 속 시각 0..1 } | null }
         물고기 도감(notebook.js)이 이 값을 보여 준다.
         예전 저장본은 최고 크기 숫자만 있었다 → 잡은 수 1, 처음 잡은 곳은 모름(null)으로 옮긴다
   chopBest: 장작 패기 최고 연속
   memoRead: 캠핑 메모에서 읽은 할 일 이름표 (data.js MEMO 의 key). 지금 장소의 메모에 여기 없는 줄이 있으면 안내를 띄운다
   dreams: 꿈을 꾼 횟수 (0 이면 다음에 텐트에서 잠들 때 반드시 꿈을 꾼다 — dream.js pickDream)
   dreamBest: 꿈속에서 막아 낸 운석 최고 기록 (1인)
   dreamTeamBest: 멀티 꿈에서 함께 막아 낸 운석 최고 기록 (1인 기록과 따로) */
/* poker: 홀덤 기록 — hands 함께한 판 / wins 이긴 판(팟을 하나라도 가져간 판) / best 한 판에 가져간 가장 많은 칩
   / broke 빈털터리가 된 횟수 / earned 장작으로 번 칩 / help 이미 본 홀덤 설명 소식 (poker.js NEWS 의 이름) */
export const records = { fish: Object.create(null), chopBest: 0, memoRead: [], dreams: 0, dreamBest: 0, dreamTeamBest: 0,
  poker: { hands: 0, wins: 0, best: 0, broke: 0, earned: 0, help: [] }, animals: {} };
if (saved.records && typeof saved.records === 'object') {
  const f = saved.records.fish, okSize = v => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 500;
  const okClock = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1;
  if (f && typeof f === 'object') for (const k in f) {
    const v = f[k];
    if (typeof v === 'number') { if (okSize(v)) records.fish[k] = { best: Math.round(v), count: 1, first: null }; continue; }
    if (!v || typeof v !== 'object' || !okSize(v.best)) continue;
    const count = typeof v.count === 'number' && Number.isFinite(v.count) && v.count >= 1 ? Math.min(99999, Math.floor(v.count)) : 1;
    const first = v.first && typeof v.first === 'object' && BG[v.first.bg] && okClock(v.first.clock) ? { bg: v.first.bg, clock: v.first.clock } : null;
    records.fish[k] = { best: Math.round(v.best), count, first };
  }
  const c = saved.records.chopBest; if (typeof c === 'number' && Number.isFinite(c) && c >= 0 && c < 1e4) records.chopBest = Math.floor(c);
  /* 읽은 이름표: 글자만, 중복 없이 */
  const mr = saved.records.memoRead;
  if (Array.isArray(mr)) records.memoRead = [...new Set(mr.filter(k => typeof k === 'string' && k.length > 0 && k.length < 40))].slice(0, 500);
  /* 꿈: 0 이상 정수만 */
  const okInt = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e6;
  if (okInt(saved.records.dreams)) records.dreams = Math.floor(saved.records.dreams);
  if (okInt(saved.records.dreamBest)) records.dreamBest = Math.floor(saved.records.dreamBest);
  if (okInt(saved.records.dreamTeamBest)) records.dreamTeamBest = Math.floor(saved.records.dreamTeamBest);
  /* 홀덤: 0 이상 정수, 본 설명은 짧은 글자만 */
  const pk = saved.records.poker;
  if (pk && typeof pk === 'object') {
    ['hands', 'wins', 'best', 'broke', 'earned'].forEach(k => { if (okInt(pk[k])) records.poker[k] = Math.floor(pk[k]); });
    if (Array.isArray(pk.help)) records.poker.help = [...new Set(pk.help.filter(k => typeof k === 'string' && k.length > 0 && k.length < 20))].slice(0, 20);
  }
  /* 동물 사진: 아는 종만, 사진 수는 1 이상 정수 */
  const sa = saved.records.animals;
  if (sa && typeof sa === 'object') for (const k in sa) {
    const v = sa[k]; if (!Object.hasOwn(ANIMALS, k) || !v || typeof v !== 'object') continue;
    const n = okInt(v.n) && v.n >= 1 ? Math.min(99999, Math.floor(v.n)) : 1;
    const first = v.first && typeof v.first === 'object' && BG[v.first.bg] && okClock(v.first.clock) ? { bg: v.first.bg, clock: v.first.clock } : null;
    records.animals[k] = { n, first };
  }
}

/* 슬라이더처럼 연달아 바뀌는 값은 300ms 모아서 한 번에 쓴다. 페이지를 닫을 때는 바로 기록 */
let saveT = null;
function flush() {
  clearTimeout(saveT); saveT = null;
  /* 친구로 놀러 간 동안 state.bg·time 은 방장 것이다 → 내 원래 값을 저장한다 */
  const h = session.home;
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: SAVE_V, settings, records,
      bg: h ? h.bg : state.bg, time: h ? h.time : state.time,
      carColor: state.carColor, tentColor: state.tentColor, jacketColor: state.jacketColor, name: state.name }));
  } catch (e) {}
}
export function saveSettings() { clearTimeout(saveT); saveT = setTimeout(flush, 300); }
addEventListener('pagehide', () => { if (saveT) flush(); });