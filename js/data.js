/* ── 자체 제작 SVG 아이콘: 얇은 선, currentColor ── */
const svg = inner => `<svg viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
export const ICON = {
  beach: svg('<path d="M3 15c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0"/><path d="M3 19c1.5-1.2 3-1.2 4.5 0s3 1.2 4.5 0 3-1.2 4.5 0 3 1.2 4.5 0"/><path d="M8 11a4 4 0 0 1 8 0"/><path d="M12 4v1.5M6.3 6.5l1 1M17.7 6.5l-1 1"/>'),
  lake:  svg('<path d="M12 3l4 6h-2.5l3 4.5H14l3 4.5H7l3-4.5H8.5l3-4.5H9z"/><path d="M12 18v3"/><path d="M2.5 21c1.5-1 3-1 4.5 0"/><path d="M17 21c1.5-1 3-1 4.5 0"/>'),
  snow:  svg('<path d="M2 20L9 7l3 5 2-3 8 11z"/><path d="M6.8 11.2l1.1 1.3 1.1-1.5 1.1 1.5"/><path d="M14 9l1.2 1.4 1-1.4 1.2 1.4"/>'),
  dawn:      svg('<path d="M4 15h16"/><path d="M7.5 15a4.5 4.5 0 0 1 9 0"/><path d="M12 6v2M5.6 9.6l1.4 1.4M18.4 9.6l-1.4 1.4"/><path d="M6 19h5M13 19h5"/>'),
  afternoon: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>'),
  sunset:    svg('<path d="M3 16h18"/><path d="M7 16a5 5 0 0 1 10 0"/><path d="M12 6v2M6 9l1.4 1.4M18 9l-1.4 1.4"/><path d="M9 20h6"/>'),
  night:     svg('<path d="M15.5 3.5a8 8 0 1 0 5 13.5 7 7 0 0 1-5-13.5z"/><path d="M6 4l.6 1.4L8 6l-1.4.6L6 8l-.6-1.4L4 6l1.4-.6z"/>'),
  coffee:   svg('<path d="M5 9h11v5a5 5 0 0 1-10 0z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M4 21h14"/><path d="M8.5 3.5c-.8 1 .8 2 0 3M11.5 3.5c-.8 1 .8 2 0 3"/>'),
  whisky:   svg('<path d="M6 4h12l-1 16H7z"/><path d="M6.8 12h10.4"/><path d="M9.5 14.5h3v3h-3z"/>'),
  smoke:    svg('<path d="M3 18l13-6 1.5 3.2-13 6z"/><path d="M13.6 13.8l1.5 3.2"/><path d="M17.5 8c-1 1 1 2 0 3M20 6c-1 1 1 2 0 3"/>'),
  sparkler: svg('<path d="M6 21l7-9"/><path d="M13 12l-4-2M13 12l4-2M13 12l-2-5M13 12l2-5M13 12l5 1M13 12l-5 1M13 12l1 6M13 12l4 4"/>'),
  /* 도끼: 거의 세로인 자루 위쪽 한편에 머리, 바깥으로 휘어 벌어진 날 (자루와 같은 축에 날이 붙으면 삽처럼 보인다) */
  axe:      svg('<path d="M10.6 2.8c-.3 6-1 12-2.2 18.4"/><path d="M9.4 4.2h5l4.2-2.2c1.6 3 1.6 6.2 0 9.2l-4.2-2.2h-5z"/>'),
  /* 낚싯대: 비스듬한 대, 늘어진 줄 끝의 찌, 손잡이 쪽 릴 */
  rod:      svg('<path d="M4 20L19 4"/><path d="M19 4c1.6 3.5 1.6 7.5.4 11"/><circle cx="19.4" cy="16.6" r="1.3"/><circle cx="7.2" cy="15.2" r="1.7"/>'),
  /* 마시멜로 꼬치: 비스듬한 꼬치 끝에 꿰인 둥근 마시멜로 */
  marsh:    svg('<path d="M3 21L20.3 3.7"/><rect x="13.4" y="4.5" width="6.4" height="5.8" rx="2" transform="rotate(-45 16.6 7.4)"/>'),
  /* 총: 옆에서 본 리볼버 — 위로 긴 총신, 아래로 비스듬한 손잡이, 방아쇠 */
  gun:      svg('<path d="M3 7h17v4h-9l-1 3H8l-1 6H3.5l1.5-9H3z"/><path d="M10 11c0 1.6.8 2.6 2.2 2.6"/>'),
};

/* haze: 장소별 안개 배율. 시간대의 fogDen 에 곱한다 — 해변은 바다 습기로 조금 더, 설산은 맑은 고산 공기라 조금 덜
   호수 숲: 활엽수 420 · 덤불 240 (예전 260 · 90). 소나무 총 개수는 그대로 두고 vegetation.js 가 가까운 숲(10~50m)에 60% 를 모은다 */
export const BG = {
  beach: { key: 'beach', name: '바다가 보이는 모래사장', ic: ICON.beach, ground: 0xead9ad, rock: 0x8a7a66, amp: 0.7, mtAmp: 120, mtBase: 6, bloomMul: 0.45, haze: 1.3,
    water: { deep: 0x1c6d9c, shallow: 0x62c3d9, z: -9, size: 1200, wave: 1.0, wobble: 5 }, grass: { n: 2600, color: 0xbdaa6c, zmin: -4 }, palms: 16, bushes: 14, bushZmin: 6, rocks: 0, pines: 0, leafs: 0, birds: true, snow: false, fireflies: false, ambience: 'waves' },
  lake:  { key: 'lake', name: '호수가 보이는 숲속', ic: ICON.lake, ground: 0x4b8038, rock: 0x5c5a55, amp: 2.4, mtAmp: 300, mtBase: 25, bloomMul: 1.0, haze: 1.0,
    water: { deep: 0x173f52, shallow: 0x3c8a8c, z: -9, size: 600, wave: 0.28, wobble: 9 }, grass: { n: 9000, color: 0x58a03c, zmin: -8 }, palms: 0, bushes: 240, rocks: 14, pines: 1400, leafs: 420, birds: true, snow: false, fireflies: true, dock: true, ambience: 'forest' },
  snow:  { key: 'snow', name: '경치가 좋은 설산', ic: ICON.snow, ground: 0xf3f6fb, rock: 0x7d8792, amp: 6, mtAmp: 420, mtBase: 70, bloomMul: 0.35, haze: 0.7,
    water: null, grass: null, palms: 0, bushes: 0, rocks: 12, pines: 480, leafs: 0, birds: false, snow: true, fireflies: false, ambience: 'wind' },
};

/* 시간대 키프레임.
   fogDen: 지면 높이에서의 안개 밀도(1m 당). 거리 d 에서 대략 1 - exp(-fogDen·d) 만큼 흐려진다
           (0.0004 → 1km 에서 약 33%, 0.002 → 300m 에서 약 45%). 예전엔 fogFar 에서 거꾸로 계산해 낮에도 300m 에서 절반이 뿌옇었다
   fogH: 안개가 위로 옅어지는 높이 스케일, insc: 해/달 쪽 산란 세기 */
export const TIME = {
  dawn: { key: 'dawn', name: '안개 낀 새벽', ic: ICON.dawn, clock: 0.27, top: 0x3a4f86, bottom: 0xf0b892, sunColor: 0xffd2a8, sunI: 2.4, amb: 0.5, hemi: 0.8, ibl: 0.45, stars: 0.12, sunSize: 18, disc: 0xffd8a8, glow: 0.8, lantern: 3, tentLamp: 1.5, fireI: 10, fog: 0xe6c2ae, fogDen: 0.002, fogH: 40, insc: 0.6, exposure: 1.0, waterMul: 0.8, cloudCover: 0.62, cloudLit: 0xffd8c0, cloudShade: 0x6a6a8a,
    grade: { tint: [1.0, 0.98, 1.02], sat: 0.95, con: 1.0, bloom: 0.28 } },
  afternoon: { key: 'afternoon', name: '화창한 오후', ic: ICON.afternoon, clock: 0.58, top: 0x2b6fd6, bottom: 0xd8edff, sunColor: 0xfff3dc, sunI: 3.6, amb: 0.9, hemi: 1.3, ibl: 0.6, stars: 0, sunSize: 10, disc: 0xfff9e0, glow: 0.35, lantern: 0, tentLamp: 0, fireI: 6, fog: 0xd8edff, fogDen: 0.0004, fogH: 120, insc: 0.3, exposure: 0.92, waterMul: 1, cloudCover: 0.45, cloudLit: 0xffffff, cloudShade: 0x8a96a8,
    grade: { tint: [1, 1, 1], sat: 1.04, con: 1.0, bloom: 0.12 } },
  sunset: { key: 'sunset', name: '노을지는 저녁', ic: ICON.sunset, clock: 0.735, top: 0x2b2557, bottom: 0xff8c4c, sunColor: 0xffa25a, sunI: 3.4, amb: 0.5, hemi: 0.75, ibl: 0.5, stars: 0.3, sunSize: 24, disc: 0xffa040, glow: 1.1, lantern: 6, tentLamp: 3, fireI: 18, fog: 0xf7925e, fogDen: 0.0007, fogH: 80, insc: 0.8, exposure: 1.0, waterMul: 0.75, cloudCover: 0.5, cloudLit: 0xffb08a, cloudShade: 0x5a4a6a,
    grade: { tint: [1.03, 0.99, 0.96], sat: 1.08, con: 1.02, bloom: 0.34 } },
  night: { key: 'night', name: '별이 빛나는 밤', ic: ICON.night, clock: 0.0, top: 0x030614, bottom: 0x18243b, sunColor: 0x93aaff, sunI: 1.0, amb: 0.18, hemi: 0.35, ibl: 0.3, stars: 1, sunSize: 8, disc: 0xf0f3ff, glow: 0.3, lantern: 14, tentLamp: 6, fireI: 28, fog: 0x0c1426, fogDen: 0.0008, fogH: 80, insc: 0.3, exposure: 1.12, waterMul: 0.3, cloudCover: 0.35, cloudLit: 0x2a3550, cloudShade: 0x05070f,
    grade: { tint: [0.96, 0.98, 1.05], sat: 0.97, con: 1.02, bloom: 0.5 } },
};
/* 자정부터 4시 30분(0.19)까지는 밤을 유지하고, 그 뒤 해 뜨기 직전에 새벽으로 넘어간다.
   예전엔 0.0 → 0.27 을 바로 보간해서 새벽 3시에 이미 하늘이 절반쯤 밝았다 */
export const KEYS = [[0.0, 'night'], [0.19, 'night'], [0.27, 'dawn'], [0.58, 'afternoon'], [0.735, 'sunset'], [0.86, 'night'], [1.0, 'night']];

/* 트렁크 아이템. hold: 길게 누르면 계속 (마시는 것) / 아니면 클릭 한 번 */
export const ITEMS = {
  coffee:   { name: '커피', ic: ICON.coffee, act: '한 모금', hold: true, ds: '따뜻한 김이 천천히 올라온다' },
  whisky:   { name: '위스키', ic: ICON.whisky, act: '한 잔', hold: true, ds: '얼음이 잔에 살짝 부딪힌다' },
  smoke:    { name: '담배', ic: ICON.smoke, act: '한 모금', hold: true, ds: '연기가 바람에 흩어진다' },
  sparkler: { name: '스파클라', ic: ICON.sparkler, act: '불붙이기', hold: false, ds: '어둠 속에서 불티가 사방으로 튄다' },
  /* trunk: false — 트렁크 목록에 나오지 않는다 (아이스박스에서 꺼낸다) */
  marsh:    { name: '마시멜로 꼬치', ic: ICON.marsh, act: '먹기', hold: true, ds: '모닥불에 노릇하게 굽는다', trunk: false },
  /* 꿈속의 트렁크에서만 나온다 (dream.js) */
  gun:      { name: '총', ic: ICON.gun, act: '쏘기', hold: false, ds: '꿈속에서만 보이는 총', trunk: false },
};

/* 동물 (animals.js) — 바라보기만. 다가가면 달아나고, 멀리서 사진(P)을 찍으면 기록된다
   bg: 나오는 장소 · hours: 나오는 시각 [[시작, 끝], …](시. 24 를 넘으면 다음 날 새벽까지) · max: 한꺼번에 몇 마리(오리는 한 가족)
   every: 나올지 살피는 간격 [최소, 최대](초) · alert: 이 거리 안에 사람이 오면 멈춰 바라본다 · flee: 이 거리 안이면 달아난다 (m)
   photo: 사진 판정 반지름(m) — 프레임 높이 대비 ANIMAL.minShot 이상으로 잡혀야 기록된다
   far: 멀리서만 보이는 동물 — animals.js 가 아니라 whale.js 가 다룬다 (나오는 시각·간격·사진 반지름만 여기서 읽는다) */
/* ds: 도감에 적히는 설명 · hint: 아직 못 찍었을 때 도감에 보이는 힌트 */
export const ANIMALS = {
  duck:     { name: '흰뺨검둥오리 가족', bg: 'lake',  hours: [[0, 24]], max: 1, every: [50, 120],  alert: 13,  flee: 8,   photo: 0.35,
    ds: '어미가 지나간 길을 새끼들이 따라간다', hint: '호수 위를 여유롭게 바라보자' },
  squirrel: { name: '다람쥐',           bg: 'lake',  hours: [[0, 24]], max: 2, every: [25, 70],   alert: 7,   flee: 4,   photo: 0.16,
    ds: '등에 줄무늬가 있고 꼬리가 복슬복슬하다', hint: '나무 사이를 눈여겨보자' },
  hare:     { name: '산토끼',           bg: 'snow',  hours: [[0, 24]], max: 2, every: [35, 90],   alert: 14,  flee: 9,   photo: 0.2,
    ds: '동그란 몸으로 눈밭을 뛰어다닌다', hint: '하얀 눈밭에 움직임이 있는지 지켜보자' },
  fox:      { name: '여우',             bg: 'snow',  hours: [[0, 24]], max: 1, every: [45, 110],  alert: 18,  flee: 12,  photo: 0.35,
    ds: '가끔 먹이를 찾는지 눈 속으로 다이빙한다', hint: '돌아다니는 주황빛 털을 찾아보자' },
  crab:     { name: '달랑게',           bg: 'beach', hours: [[0, 24]], max: 3, every: [20, 50],   alert: 4.5, flee: 2.5, photo: 0.09,
    ds: '한쪽 집게가 더 크고 옆으로 달린다', hint: '모래사장을 조심히 살펴보자' },
  turtle:   { name: '바다거북',         bg: 'beach', hours: [[0, 24]], max: 1, every: [120, 260], alert: 7,   flee: 4,   photo: 0.5,
    ds: '모래를 파고 나면 다시 바다로 돌아간다', hint: '바다에서 올라온다. 해안가를 걸어보자' },
  whale:    { name: '혹등고래',         bg: 'beach', hours: [[0, 24]], max: 1, every: [200, 420], alert: 0,   flee: 0,   photo: 5, far: true,
    ds: '꼬리를 들며 잠수하고 가끔 수면 위로 솟구친다', hint: '바다를 오랫동안 바라보자' },
};
/* 동물 도감 (notebook.js): at = 탁자 가운데에서 노트 자리 [x, z] · y = 상호작용 높이 · pages = 페이지 순서
   카드 사진 (photo.js) — card: 크기(px) · quality: JPEG 품질 · room: 동물 크기의 몇 배 높이로 잘라 낼지
   minPx: 잘라 내는 최소 높이(px, 너무 확대해 흐려지지 않게) · full: 이보다 크게 잡히면 같은 크기로 친다 (1 = 프레임 높이를 꽉 채움) */
export const ALBUM = { at: [-0.17, 0.15], y: 0.53,
  card: [960, 640], quality: 0.84, room: 3, minPx: 320, full: 0.7,
  pages: [{ bg: 'beach', name: '해변' }, { bg: 'lake', name: '숲' }, { bg: 'snow', name: '설산' }] };
/* calm: 가만히 있는 사람과의 거리를 이만큼만 친다 · calmAfter: 모두 이만큼(초) 가만히 있으면 동물이 다가온다
   spawnMin: 사람에게서 이만큼 떨어져 나타난다 · gone: 모두에게서 이만큼 멀어지면 사라진다 · minShot: 사진에 잡혀야 하는 크기
   ik: 카메라에서 이 거리(m) 안의 동물만 지형 맞춤·다리 IK 를 돌린다 */
export const ANIMAL = { calm: 0.55, calmAfter: 15, spawnMin: 20, gone: 32, minShot: 0.02, ik: 35 };
/* 고래 (whale.js) — 해변 먼바다에 가끔 나타난다. 나오는 시각·간격은 ANIMALS.whale
   size: 몸길이 범위(m) · dist: 캠프에서 물길 가운데까지 거리 범위(m) · spread: 좌우로 벗어나는 정도(m)
   speed: 헤엄 빠르기(모형 단위/초 — 실제 빠르기는 몸집에 맞춰 커진다) · spout: 물기둥 높이(30m 고래 기준, m)
   first: 캠핑을 시작하고 처음 나올 수 있기까지(초)
   breach: 브리칭 — chance 나올 때마다 솟구칠 확률 · high 몸 가운데가 솟는 높이(30m 고래 기준, m) · roll 떨어질 때까지 도는 각도(°) · rate 움직임 빠르기(1 = 실제 중력) */
export const WHALE = { size: [27, 33], dist: [65, 100], spread: 25, speed: 2, spout: 11, first: [60, 150],
  breach: { chance: 0.35, high: 6, roll: 140, rate: 0.75 } };
/* 캠핑 메모에 적힌 할 일. 1인은 조수석 담요 위, 멀티는 운전석·조수석 사이 가운데 팔걸이 위의 줄노트
   key: 읽음 기록(state.js 의 records.memoRead)에 남는 이름표 — 한 번 정하면 바꾸지 않는다
   only: 이 장소에서만 메모에 적힌다 (없으면 모든 장소)
   새 콘텐츠를 넣을 때 여기에 한 줄 더하면, 그 장소 메모에 안 읽은 줄이 생겨 메모를 보자는 안내가 다시 뜬다 */
export const MEMO = [
  { key: 'trunk', text: '차 트렁크를 열어 짐 꺼내기' },
  { key: 'chop',  text: '모닥불 옆 장작 패기' },
  { key: 'fire',  text: '모닥불 피우기' },
  { key: 'marsh', text: '아이스박스에서 마시멜로 꺼내 구워 먹기' },
  { key: 'chair', text: '의자에 앉아 한숨 돌리기' },
  { key: 'animal', text: '멀리서 야생 동물들 사진 찍기' },
  { key: 'fish',  text: '부두 끝에서 낚시하기', only: ['lake'] },
  { key: 'snowman', text: '눈덩이를 굴려 눈사람 만들기', only: ['snow'] },
  { key: 'stars', text: '바닷가 돗자리에 누워 별 보기', only: ['beach'] },
  { key: 'meteor', text: '밤하늘에 별똥별보고 소원빌기' },
  { key: 'sleep', text: '텐트 안 침낭에서 하룻밤 자기' },
];
/* 이 장소의 메모에 적힐 줄 */
export const memoFor = bg => MEMO.filter(m => !m.only || m.only.includes(bg));

/* 눈사람 만들기 (설산 전용, snowman.js)
   start: 처음 뭉친 반지름 · min: 눈사람이 되는 최소 반지름 · max: 최대 반지름(머리·몸통 같다)
   grow: 커지는 빠르기 — 반지름² 이 굴러간 거리 × 2·grow 만큼 늘어난다 (0.18m 약 3m, 0.45m 약 25m)
   near: 두 눈덩이 사이가 이 안이면 "눈사람 만들기" · slow: 최대 크기일 때 걷는 속도 배율
   maxBalls·maxMen: 바닥 눈덩이·눈사람 최대 개수 · trackLife: 굴린 자국이 사라지는 시간(초) · range: 캠프에서 굴릴 수 있는 거리(m) */
export const SNOW = { start: 0.08, min: 0.18, max: 0.45, grow: 0.0039, near: 0.35, slow: 0.3, maxBalls: 8, maxMen: 10, trackLife: 30, range: 45 };

/* 마시멜로 굽기
   flameY: 꼬치 끝이 닿을 불꽃 높이 (x·z 는 캠프 배치표의 모닥불 자리 — camp().fire)
   near: 모닥불 가운데까지 수평 거리가 이 안이어야 굽는다 (m). 모닥불 충돌 때문에 가장 가까이 서도 약 1.05m
   aim: 시선과 불꽃 자리 사이 각도가 이보다 작으면 "불을 바라본다" (rad)
   at: 익음 단계가 바뀌는 시각(불에 댄 초) — 덜 익음 < 4 ≤ 잘 익음 < 8 ≤ 완벽 < 11 ≤ 탐. 11초를 넘겨 불에 대고 있으면 불이 붙는다
   eat: 단계별로 먹었을 때의 소식 */
export const ROAST = {
  flameY: 0.72, near: 1.55, aim: 0.6, at: [4, 8, 11],
  eat: ['아직 속은 차갑다', '달달한 맛이 느껴진다', '겉은 바삭하고 속은 촉촉하다', '쓴맛이 느껴진다'],
};
export const roastStage = c => c < ROAST.at[0] ? 0 : c < ROAST.at[1] ? 1 : c < ROAST.at[2] ? 2 : 3;

/* 해변 돗자리·파라솔 (beach.js). 호수의 부두처럼 캠프 오른쪽 앞, 해안선(z −9)에서 2.5m 떨어진 자리
   mat: 가운데·크기 (w 가로, l 길이 — 길이 방향 z, 발 = 바다 쪽)
   parasol: 기둥 자리 · tilt [x, z] 기울기(바다 쪽, 돗자리 쪽) · yaw 돌린 각
   head: 누운 머리 자리 · eye: 누운 눈높이(지면 위) · lie: 누울 때 올려다보는 각도
   look: 누운 동안 시선 [좌우, 아래, 위] (rad) · lantern: 머리맡 랜턴 자리 */
export const BEACH = {
  mat: { x: 5.5, z: -5.5, w: 1.3, l: 1.9 }, parasol: { x: 6.55, z: -4.9, tilt: [-0.12, 0.16], yaw: 0.2 },
  head: [5.5, -4.8], eye: 0.32, lie: 0.9, look: [1.75, -0.1, 1.3], lantern: [4.72, -4.65],
};

/* ══ 자동차·부두 자리 ══
   여러 파일이 이 값 하나를 읽는다 — 차나 부두를 옮기려면 여기만 고치면 된다.
   CAR: 차를 놓는 자리 (x, z). 차 기준 좌표는 props.js makeCar 와 같다 (앞 = −z, 원점 = 차 바닥 가운데).
        hw = 걷기 충돌 반폭, z0·z1 = 걷기 충돌 앞뒤 끝(범퍼 포함, 차 기준), top = 3인칭 카메라가 들어가지 않는 높이.
        차는 돌리지 않는다 (돌리려면 carPt 에 회전을 더해야 한다)
   carPt(차 기준 x, y, z) → 월드 [x, y, z] · carXZ(차 기준 x, z) → 월드 [x, z]
   DOCK: 부두. x = 가운데, top = 판자 윗면, z0 = 물가 쪽 끝, z1 = 물 쪽 끝 */
export const CAR = { x: 0, z: 8, hw: 0.98, z0: -2.48, z1: 2.5, top: 1.98 };
export const carPt = (lx, ly, lz) => [CAR.x + lx, ly, CAR.z + lz];
export const carXZ = (lx, lz) => [CAR.x + lx, CAR.z + lz];
export const DOCK = { x: 5.7, top: 0.36, z0: -8.2, z1: -19.2, half: 0.78 };

/* 1인 캠핑의 자리.
   pos: 앉은 눈 위치 · stand: 일어나 서는 자리 [x, z] · at: 아바타가 앉는 자리 [x, y, z, 몸 방향]
   부두 끝 자리는 위의 DOCK 에 맞춘다: 끝 판자 가장자리에 걸터앉은 눈높이
   멀티의 자리는 아래 캠프 배치표가 만든다 (CAMP.multi.seats) */
export const SEAT = {
  car:   { pos: carPt(-0.45, 1.28, 0.15), stand: carXZ(-2.1, 0.2), name: '운전석', up: '차에서 내리기', at: [...carPt(-0.45, 0, 0.08), 0] },
  chair: { pos: [1.5, 1.05, 0.95], stand: [1.5, -0.1], name: '의자', up: '일어나기', at: [1.5, 0, 0.84, 0] },
  tent:  { pos: [-1.6, 0.72, 1.85], stand: [-1.6, -1.3], name: '텐트 안', up: '텐트에서 나가기', at: [-1.6, 0.05, 1.7, 0] },
  bed:   { pos: [-1.1, 0.45, 1.95], yaw: Math.PI, pitch: 1.15, stand: [-1.6, -1.3], name: '침낭', up: '일어나기', at: [-1.1, 0.17, 2.0, 0] },
  dock:  { pos: [DOCK.x, DOCK.top + 0.76, DOCK.z1 + 0.25], stand: [DOCK.x, DOCK.z1 + 1.4], name: '부두 끝', up: '일어나기' },
  /* 해변 돗자리: pos 는 beach.js 가 땅 높이에 맞춰 채운다 */
  mat:   { pos: [5.5, 0.4, -4.8], stand: [4.6, -5.3], name: '돗자리', up: '일어나기' },
};
/* ── 걷기 충돌 ──
   규칙: 모양은 보이는 바닥 윤곽에 약 3cm 를 더한 것, 둥근 물건은 원(circle).
   플레이어는 몸 반지름 PR(0.35m)만큼 떨어져 멈추고 네모의 모서리는 둥글게 돌아 나간다(game.js blockedAt)
   → 어떤 사물이든 보이는 표면에서 약 0.4m 앞에 선다.
   원도 x·z 범위로 적어 두어 풀 배치(vegetation.js)는 지금처럼 네모로 읽는다.
   부두 소품처럼 한 맵에만 있는 것은 scene.js 가 W.trees 에 원으로 넣는다.
   캠프 소품의 충돌은 아래 캠프 배치표에서 만든다 (campBlocks) */
const circle = (cx, cz, r) => ({ x: [cx - r, cx + r], z: [cz - r, cz + r], round: true });

/* ══ 캠프 배치표: 1인(solo) · 멀티(multi) ══
   좌표는 [x, z] — x 는 오른쪽, −z 는 물(호수·바다) 쪽, +z 는 차 쪽.
   yaw 는 −z 를 보던 물건을 돌린 각 (three.js 의 rotation.y 와 같다).
   1인 값은 예전에 여러 파일에 흩어져 있던 숫자 그대로다 — 1인 캠핑은 바뀌지 않는다.
   멀티: 큰 텐트(침낭 4개)를 왼쪽에, 모닥불을 텐트에서 오른쪽 앞으로 띄우고,
         의자 4개를 불 뒤쪽(차 쪽)에 반원으로 붙여 모두 불 너머 물 쪽을 보게 한다.
         탁자·랜턴은 의자 줄 오른쪽 끝(의자와 0.85m 띄워 차에서 불가로 가는 통로를 남긴다),
         아이스박스·배낭은 탁자 뒤, 장작 패기 자리는 더 오른쪽.
   tent: 가운데 x·z, 폭 w, 높이 h, 길이 l, 말뚝 자리 stake [좌우, 앞뒤](가운데에서),
         sit: 안에 앉는 자리들의 x(가운데에서), bags: 침낭들의 x(가운데에서)
   chairs: [x, z, yaw] — 의자 모델의 자리와 방향
   table · cooler · pack(배낭) · stump(그루터기) · pile(장작더미): 가운데 [x, z]
   memo · blanket: 멀티의 차 안 메모·담요 자리 (월드 좌표 [x, y, z]) */
const DEG = Math.PI / 180;
/* 모닥불 c 를 가운데 두고 반지름 r 의 호 위에 의자를 놓는다 (각도: 0° = +x 오른쪽, 90° = 차 쪽). 모두 불을 바라본다 */
const arc = (c, r, degs) => degs.map(a => {
  const x = c[0] + Math.cos(a * DEG) * r, z = c[1] + Math.sin(a * DEG) * r;
  return [+x.toFixed(3), +z.toFixed(3), Math.atan2(x - c[0], z - c[1])];
});
/* 자리 p 에서 yaw 만큼 돌린 물건의 몸 기준 (lx, lz) 가 월드에서 어디인지 */
const turn = (p, yaw, lx, lz) => [p[0] + lx * Math.cos(yaw) + lz * Math.sin(yaw), p[1] - lx * Math.sin(yaw) + lz * Math.cos(yaw)];

/* lamp: 텐트 랜턴 자리 [x, z](텐트 가운데에서) · memo: 차 안 메모의 상호작용 자리 (월드 [x, y, z]) */
const SOLO = {
  multi: false,
  tent: { x: -1.6, z: 1.2, w: 2.4, h: 1.7, l: 2.6, stake: [1.95, 1.75], sit: [0], bags: [0.5], lamp: [-0.75, 0.9] },
  fire: [0.3, -1.4],
  chairs: [[1.5, 0.8, 0]],
  table: [0.6, 0.5], cooler: [2.4, 0.6], pack: [3.05, 0.15], stump: [2.55, -1.95], pile: [1.85, -2.55],
  memo: carPt(0.43, 0.83, 0.05),
};
/* ══ 홀덤 테이블 (멀티 배치에만, cards.js·scene.js·game.js) ══
   at: 테이블 가운데 [x, z] — 모닥불 오른쪽 뒤. 차에서 불가로 가는 길은 비켜 있다
   rx·rz: 상판 반지름 (장축 x · 단축 z — 살짝 타원. 같은 값이면 둥근 테이블) · h: 상판 높이(펠트 아래)
   gap: 의자 가운데가 상판 가장자리에서 떨어진 거리 · pole: 랜턴 폴대 자리 [x, z]
   look: 앉은 동안 시선 [좌우 범위, 아래 한계, 위 한계] (rad, 정면 = 테이블 가운데)
   sb·bb·start: 블라인드·시작 칩 (H3 부터 쓴다)
   demo: true 면 보기용 카드·칩을 깔아 둔다 (H1 확인용. H3 에서 실제 판으로 바뀐다)
   의자 순서는 위에서 보아 시계 방향: 차 쪽 → 왼쪽(−x) → 호수 쪽 → 오른쪽(+x). 이 순서가 판이 도는 방향이다 */
/* eye: 앉은 눈 [의자 가운데에서 앞(−)·뒤(+) 거리, 높이] — 캠프 의자처럼 등받이에 기대지 않고, 등을 떼고 테이블 쪽으로 숙인 자리 */
/* earn: 칩이 다 떨어진 사람이 장작을 패서 버는 칩 (poker.js). chop = 장작 하나, great = 한 번에 쪼갬,
   cap = 벌 수 있는 최대 칩, back = 다시 판에 낄 수 있는 칩 */
export const POKER = { at: [3.8, 3.0], rx: 0.8, rz: 0.64, h: 0.62, gap: 0.32, pole: [4.85, 2.05], eye: [-0.1, 1.17], look: [1.75, -1.2, 0.55], sb: 10, bb: 20, start: 1000, demo: false,
  earn: { chop: 25, great: 50, cap: 1000, back: 200 } };
/* 의자 자리 [x, z, yaw]: 방향마다 상판 가장자리 + gap. yaw 는 테이블 가운데를 바라보는 방향 */
const POKER_DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]];
const pokerChairs = P => POKER_DIRS.map(([dx, dz]) => {
  const e = 1 / Math.hypot(dx / P.rx, dz / P.rz) + P.gap, x = P.at[0] + dx * e, z = P.at[1] + dz * e;
  return [+x.toFixed(3), +z.toFixed(3), Math.atan2(dx, dz)];
});
const MULTI_FIRE = [1.0, -2.0];
const MULTI = {
  multi: true,
  /* 큰 텐트: 네 명이 각자 침낭 위에 앉아도 머리가 천장에 닿지 않는 크기. 넓어진 만큼 왼쪽으로 옮겨 앞 말뚝이 맨 왼쪽 의자에 닿지 않게.
     바깥 두 자리는 천장이 낮아 침낭 가운데보다 조금 안쪽(침낭 위)에 앉는다 */
  tent: { x: -3.5, z: 1.2, w: 4.4, h: 2.4, l: 2.8, stake: [2.6, 1.85], sit: [-0.97, -0.32, 0.32, 0.97], bags: [-1.08, -0.36, 0.36, 1.08], lamp: [0, 1.24] },
  fire: MULTI_FIRE,
  /* 반지름 1.9m, 왼쪽부터 129° · 103° · 77° · 51° — 의자 사이 약 0.2m */
  chairs: arc(MULTI_FIRE, 1.9, [129, 103, 77, 51]),
  table: [3.75, -0.6], cooler: [3.75, 0.25], pack: [4.6, 0.2], stump: [5.0, -2.2], pile: [5.6, -2.9],
  memo: carPt(0, 0.83, 0.3), blanket: carPt(0, 0.78, 1.3),
  poker: Object.assign({}, POKER, { chairs: pokerChairs(POKER) }),
};

/* 배치표 → 걷기 충돌 */
function campBlocks(L) {
  const t = L.tent, hw = t.w / 2 + 0.15, box = (p, hx, hz) => ({ x: [p[0] - hx, p[0] + hx], z: [p[1] - hz, p[1] + hz] });
  const out = [
    /* 자동차: 차체·범퍼 (바퀴는 옆으로 1.13m 까지 나오지만 서 있는 눈높이에서는 닿지 않는다) */
    { x: [CAR.x - CAR.hw, CAR.x + CAR.hw], z: [CAR.z + CAR.z0, CAR.z + CAR.z1] },
    /* 텐트: 플라이 양옆 + 뒤 플라이 끝. 앞은 문에서 약 0.4m 앞에 서도록 */
    { x: [t.x - hw, t.x + hw], z: [t.z - t.l / 2 - 0.08, t.z + t.l / 2 + 0.23] },
  ];
  /* 의자(등받이 꼭대기까지): 돌리지 않은 의자는 네모, 돌린 의자는 원 */
  L.chairs.forEach(([x, z, yaw]) => {
    if (!yaw) out.push({ x: [x - 0.35, x + 0.35], z: [z - 0.3, z + 0.42] });
    else { const c = turn([x, z], yaw, 0, 0.06); out.push(circle(c[0], c[1], 0.38)); }
  });
  /* 테이블 · 아이스박스 · 장작더미 */
  out.push(box(L.table, 0.34, 0.32), box(L.cooler, 0.28, 0.36), box(L.pile, 0.42, 0.42));
  /* 둥근 것: 모닥불(돌 둘레·삼각대 다리) · 그루터기 · 박힌 도끼 자루(무릎 높이) · 배낭(머그·물병 포함) */
  out.push(circle(L.fire[0], L.fire[1], 0.7), circle(L.stump[0], L.stump[1], 0.22), circle(L.stump[0] + 0.35, L.stump[1], 0.2), circle(L.pack[0], L.pack[1], 0.32));
  /* 텐트 말뚝 네 개 (줄은 통과한다) */
  for (const a of [1, -1]) for (const b of [-1, 1]) out.push(circle(t.x + a * t.stake[0], t.z + b * t.stake[1], 0.06));
  /* 홀덤 테이블(멀티): 상판 네모 · 의자(돌린 의자라 원) · 랜턴 폴대 */
  if (L.poker) {
    const P = L.poker;
    out.push({ x: [P.at[0] - P.rx - 0.03, P.at[0] + P.rx + 0.03], z: [P.at[1] - P.rz - 0.03, P.at[1] + P.rz + 0.03] });
    P.chairs.forEach(([x, z, yaw]) => { const c = turn([x, z], yaw, 0, 0.06); out.push(circle(c[0], c[1], 0.38)); });
    out.push(circle(P.pole[0], P.pole[1], 0.08));
  }
  return out;
}

/* 멀티의 자리. 같은 종류는 이름 뒤에 번호를 붙인다 (chair, chair2, chair3, chair4 …)
   차: car 운전석 · car2 조수석 · car3 뒷좌석 왼쪽 · car4 뒷좌석 오른쪽 (뒷좌석은 무릎을 굽힌 자세 pose: 'carRear')
   의자: 불을 바라보는 방향 yaw 로 앉는다. 일어나면 의자 앞(불 쪽) 0.8m 에 선다
   텐트: tentN 은 앉는 자리, bedN 은 그 앞의 침낭. 텐트에서 나오면 모두 문 앞에 선다
   부두·돗자리는 하나뿐이라 1인과 같은 자리를 쓴다 */
function campSeats(L) {
  const S = {}, t = L.tent, n = i => i ? String(i + 1) : '', out = [t.x, t.z - t.l / 2 - 1.2];
  S.car = SEAT.car;
  S.car2 = { pos: carPt(0.45, 1.28, 0.15), stand: carXZ(2.1, 0.2), name: '조수석', up: '차에서 내리기', at: [...carPt(0.45, 0, 0.08), 0], pose: 'carPass' };
  S.car3 = { pos: carPt(-0.4, 1.28, 1.37), stand: carXZ(-2.1, 1.4), name: '뒷좌석', up: '차에서 내리기', at: [...carPt(-0.4, 0, 1.3), 0], pose: 'carRear' };
  S.car4 = { pos: carPt(0.4, 1.28, 1.37), stand: carXZ(2.1, 1.4), name: '뒷좌석', up: '차에서 내리기', at: [...carPt(0.4, 0, 1.3), 0], pose: 'carRear' };
  L.chairs.forEach(([x, z, yaw], i) => {
    const e = turn([x, z], yaw, 0, 0.15), a = turn([x, z], yaw, 0, 0.04);
    S['chair' + n(i)] = { pos: [e[0], 1.05, e[1]], stand: turn([x, z], yaw, 0, -0.8), yaw, name: '의자', up: '일어나기', at: [a[0], 0, a[1], yaw] };
  });
  t.sit.forEach((sx, i) => {
    /* 침낭 위에 앉는다: 눌린 침낭 높이(바닥 위 8cm)만큼 몸과 눈을 올린다 */
    S['tent' + n(i)] = { pos: [t.x + sx, 0.8, t.z + 0.35], stand: out, name: '텐트 안', up: '텐트에서 나가기', at: [t.x + sx, 0.13, t.z + 0.2, 0] };
  });
  t.bags.forEach((bx, i) => {
    S['bed' + n(i)] = { pos: [t.x + bx, 0.45, t.z + 0.75], yaw: Math.PI, pitch: 1.15, stand: out, name: '침낭', up: '일어나기', at: [t.x + bx, 0.17, t.z + 0.8, 0] };
  });
  /* 홀덤 자리(poker, poker2 …): 테이블 가운데를 바라보고, 내려다보는 각도는 눈에서 상판 가운데까지. 일어나면 의자 뒤에 선다 */
  if (L.poker) {
    const P = L.poker;
    P.chairs.forEach(([x, z, yaw], i) => {
      const e = turn([x, z], yaw, 0, P.eye[0]), a = turn([x, z], yaw, 0, 0.04), dist = Math.hypot(e[0] - P.at[0], e[1] - P.at[1]);
      S['poker' + n(i)] = { pos: [e[0], P.eye[1], e[1]], stand: turn([x, z], yaw, 0, 0.9), yaw, pitch: -Math.atan2(P.eye[1] - P.h, dist), name: '홀덤 자리', up: '일어나기', at: [a[0], 0, a[1], yaw] };
    });
  }
  S.dock = SEAT.dock; S.mat = SEAT.mat;
  return S;
}

SOLO.blocks = campBlocks(SOLO); SOLO.seats = SEAT;
MULTI.blocks = campBlocks(MULTI); MULTI.seats = campSeats(MULTI);
/* 지금 쓰는 배치표는 camp.js 의 camp() 로 읽는다 */
export const CAMP = { solo: SOLO, multi: MULTI };

export const EYE = 1.6, PR = 0.35;
/* 텐트에서 자고 일어나는 시각 (아침 7시) */
export const WAKE = 7 / 24;
/* 장작 패기: 서는 거리(그루터기에서 플레이어 쪽으로 1.2m — 방향은 E 를 누른 자리에서 정한다),
   내려다보는 각도, 시선 허용 범위(좌우·상하 rad). 그루터기·장작더미 자리는 캠프 배치표의 stump·pile */
export const CHOP = { dist: 1.2, pitch: -0.64, look: [0.32, 0.22] };
/* 장작 패기 게이지: 삼각형 속도(초당 막대 비율), 성공·대성공 구간 폭, 쪼개는 데 필요한 성공 횟수 */
export const CHOP_GAUGE = { speed: 1.15, ok: 0.34, great: 0.08, hits: 3 };
/* 부두 낚시
   biteWin: 입질 후 챔질 가능 시간(초) · wait: 던진 뒤 입질까지(초) · nibbles: 헛입질 횟수 범위
   cast: 던지는 거리(m) — 시선이 낮으면 가까이, 수평선 근처면 멀리
   yaw: 물 쪽(정면 −z)에서 좌우로 돌아볼 수 있는 각도 · pitch: 내려볼 수 있는 한계(낚싯대가 물·부두에 닿지 않게)와 올려볼 수 있는 한계
   fails: 이만큼 실패하면 줄이 풀려 도망간다 */
export const FISHING = { biteWin: 2.0, wait: [3, 7], nibbles: [1, 3], cast: [6, 18], yaw: Math.PI / 2, pitch: [-0.35, 1.3], fails: 3 };

/* 캠핑 장비 색: 차와 텐트가 같은 이름의 색을 공유한다.
   car 는 도장이라 조금 깊고 차분하게, tent 는 천이라 조금 밝고 부드럽게. 메뉴 견본도 줄마다 각자의 값을 쓴다
   (화이트는 설산의 눈에 묻혀 빠졌다 — 다시 넣으려면 이 목록에 한 줄만 추가하면 된다) */
export const GEAR = [
  { key: 'burgundy', name: '버건디', car: 0x8f2b28, tent: 0x9a3a36 },
  { key: 'orange',   name: '오렌지', car: 0xc8642a, tent: 0xe0783a },
  { key: 'forest',   name: '포레스트', car: 0x34503f, tent: 0x56704a },
  { key: 'sky',      name: '스카이', car: 0x8fb3cc, tent: 0x7fa9c8 },
  { key: 'navy',     name: '네이비', car: 0x26384f, tent: 0x34496a },
  { key: 'black',    name: '블랙', car: 0x1c1d20, tent: 0x2a2b2d },
];
/* 처음 시작할 때의 색 (저장된 값이 목록에 없을 때도 이 값으로 돌아간다) */
export const GEAR_DEFAULT = { car: 'burgundy', tent: 'orange',  jacket: 'forest'  };

/* 꿈 (dream.js)
   chance: 첫 꿈 뒤로 잠들 때마다 꿈을 꿀 확률 (첫 꿈은 처음 텐트에서 잠들 때 반드시)
   dur: 운석 막기 시간(초) · endWait: 끝난 뒤 깨어나기 시작할 때까지(초)
   look: 총을 든 동안 시선 [처음 올려다보는 각도, 정면에서 좌우 범위, 아래 한계, 위 한계] (rad). 정면은 길이 뻗어 나가는 방향 (road.js roadYaw)
   every: 운석이 떨어지는 간격 [처음, 끝](초) · speed: 떨어지는 빠르기(m/s, 끝으로 갈수록 1.5배까지)
   spread: 정면에서 좌우로 퍼져 떨어지는 범위(rad) · size: 운석 머리 반지름(m) · trail: 꼬리 길이(m)
   land: 떨어지는 땅 — 기준 자리(1인 = 내 눈, 멀티 = 트렁크 뒤)에서 정면으로 [가까이, 멀리](m)
   hp: 캠프가 버티는 횟수 — 막지 못한 운석이 땅에 부딪힐 때마다 하나 줄고, 다 줄면 악몽에서 깬다
   aim: 조준 허용 각도 [PC, 모바일](rad) · cool: 쏘는 간격(초) · pool: 동시에 떠 있을 수 있는 운석 수 */
export const DREAM = {
  chance: 0.2, dur: 60, endWait: 2.8, look: [0.55, 1.25, 0.12, 1.3],
  every: [1.6, 0.6], speed: [18, 24], spread: 0.75, size: 1.6, trail: 26, land: [9, 30], hp: 5,
  aim: [0.035, 0.07], cool: 0.28, pool: 14,
};

/* 차 뒤쪽 길 (road.js) — 차가 이 길을 따라 들어와 캠프 앞에 멈춘 모습
   pts: 길 중심이 지나는 점 [x, z]. 차 밑(z 5)에서 시작해 뒤쪽(+z)으로 S자로 휘어 나간다 (모든 장소 같은 모양)
   hw: 길 반폭(m). 바퀴 자국 두 줄은 반폭의 절반 자리 (반폭 1.6 → 1.6m 간격, 실제 차 폭)
   flat: 길 가장자리(+0.6m)에서 지형이 원래 높이로 돌아가는 거리(m)
   clear: 나무·바위·덤불이 길 가장자리에서 비키는 거리(m) · clearStart: 차 바로 뒤 20m 는 이만큼 더 비운다 (꿈속에서 하늘을 올려다보는 자리)
   rut: 바퀴 자국 진하기 0..1
   tone: 장소별 색 — base 바탕 · rut 바퀴 자국 · mid 가운데 둔덕(숲 = 풀, 해변 = 덜 다져진 모래, 설산 = 덜 밟힌 눈) · midK 둔덕 세기 */
export const ROAD = {
  pts: [[0, 5], [0, 12], [-1.2, 22], [-4.5, 34], [-5, 48], [-1, 62], [6, 78], [11, 96], [10, 116], [4, 136], [-2, 156]],
  hw: 1.6, flat: 5.4, clear: 3, clearStart: 6, rut: 0.8,
  tone: {
    lake:  { base: 0x7a6446, rut: 0x54452f, mid: 0x5f8a3e, midK: 1 },
    beach: { base: 0xd2bc8a, rut: 0xb39b6c, mid: 0xe2d3a8, midK: 0.7 },
    snow:  { base: 0xdde3ec, rut: 0xa6b2c4, mid: 0xf2f5fa, midK: 0.8 },
  },
};

/* 카메라 (photo.js)
   zoom: 최대 배율 · wheel: 휠 한 칸(deltaY 100)에 약 1.2배 · step: +/− 한 번에 곱하는 배율
   ease: 줌이 따라가는 빠르기 · scan: 프레임 안 동물을 살피는 간격(초) · cool: 연속 촬영 간격(초) */
export const PHOTO = { zoom: 5, wheel: 0.0018, step: 1.25, ease: 9, scan: 0.15, cool: 0.45 };

/* 던지기 (throw.js) — power: 던지는 힘(m/s) · fall: 떨어지는 정도(1 = 실제 중력) · bounce: 튕김 · spin: 회전(rad/s)
   roll: 커피컵이 구르는 거리(m) · stay: 떨어진 뒤 남아 있는 시간(초) */
export const THROW = { power: 13, fall: 0.6, bounce: 0.1, spin: 7, roll: 0.3, stay: 5 };