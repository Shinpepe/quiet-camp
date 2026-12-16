import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { records } from './state.js';
import { BG, ANIMALS, ALBUM } from './data.js';
import { FISH_SPECIES, fishModel } from './fish.js';
import { clockLabel } from './time.js';
import { sfx } from './audio.js';

/* ══ 노트 창 ══ 물고기 도감 · 동물 도감 · 캠핑 메모. 모두 game.js 가 열고 닫는다.
   1) 공통 창(sheet)  2) 물고기 도감  3) 동물 도감  4) 동물 도감 사진 보관함  5) 캠핑 메모 */

export const journalHooks = { close: null }, albumHooks = { close: null }, memoHooks = { close: null };

/* ── 공통 창 ──
   트렁크와 같은 .modal / .box 를 처음 열 때 #hud 안에 만든다. 닫기 버튼과 바깥 누르기는 hooks.close 를 부른다.
   make() 만들기 · q(이름) = data-k 로 찾기 · on()·off() 보이기·숨기기 */
function sheet(id, css, body, hooks) {
  let el = null, styled = false;
  const q = k => el.querySelector(`[data-k=${k}]`);
  return {
    q, el: () => el,
    make() {
      if (el && el.isConnected) return;
      if (!styled) { const st = document.createElement('style'); st.textContent = css; document.head.append(st); styled = true; }
      el = document.createElement('div'); el.className = 'modal'; el.id = id;
      el.innerHTML = `<div class="box">${body}<div class="row"><button class="b" data-k="close">닫기 <kbd>E</kbd></button></div></div>`;
      document.querySelector('#hud').append(el);
      const close = () => { if (hooks.close) hooks.close(); };
      q('close').onclick = close;
      el.addEventListener('click', e => { if (e.target === el) close(); });
    },
    on() { el.classList.add('on'); },
    off() { if (el) el.classList.remove('on'); },
  };
}

/* ══ 물고기 도감 ══
   부두 끝 태클 상자 위의 노트를 바라보고 E 를 누르면 열린다.
   카드: 잡은 종은 그림·이름·최고 크기, 아직 못 잡은 종은 흐린 실루엣과 "?".
   카드를 누르면 아래 칸에 두 줄로 기록이 나온다:
     붕어 / 3마리 잡음 / 최고 31cm(크기 : 15 ~ 40cm)
     처음 잡은 날 : 호수가 보이는 숲속, 14:03   (처음 잡은 곳을 모르는 예전 기록은 이 줄을 뺀다)
   세로 폰에서는 카드가 2열 4줄이라 아래 칸이 화면 밖일 수 있다 → 카드를 누르면 아래 칸이 보이게 스크롤한다.
   그림: 낚을 때 쓰는 fishModel 을 처음 열 때 한 번씩 렌더해 둔다 (그림 파일 없음, 종을 추가하면 그림도 저절로 생긴다).
     잡았을 때 눈앞에 든 모습과 같게 — 가로로 누운 옆모습, 머리 쪽이 7° 내려가고 등이 살짝 보인다.
     기울인 물고기 전체가 그림의 가로 84%·세로 74% 안에 들어오도록 카메라를 맞추고, 카드의 그림 칸은 넘치는 부분을 자른다 */
const TW = 320, TH = 160, LIFT = 0.18, TILT = -0.12, FILL_W = 0.84, FILL_H = 0.74;
let thumbs = null, sel = -1;

const J = sheet('journal', `
#journal .box{width:min(640px,94%)}
.jgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
.jcard{display:block;width:100%;padding:8px 8px 10px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--ink);font:inherit;font-family:var(--sans);text-align:center;overflow:hidden;transition:.2s}
.jcard.open{cursor:pointer}
.jcard.open:hover{background:rgba(233,197,138,.08);border-color:rgba(233,197,138,.35)}
.jcard.sel{background:rgba(233,197,138,.1);border-color:var(--accent)}
.jpic{position:relative;width:100%;aspect-ratio:2/1;overflow:hidden}
.jpic img{display:block;width:100%;height:100%;object-fit:contain}
.jq{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-size:22px;color:var(--mute)}
.jnm{font-family:var(--serif);font-size:14px;letter-spacing:.04em;margin-top:4px}
.jcard.lock .jnm{color:var(--mute)}
.jsz{font-size:11px;color:var(--mute);margin-top:2px}
.jdet{margin-top:14px;min-height:58px;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.03);font-size:12.5px;line-height:1.75;color:var(--mute)}
.jdet b{font-weight:500;color:var(--ink)}
@media (max-width:700px){.jgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}`,
'<h2>물고기 도감</h2><div class="sub" data-k="sub"></div><div class="jgrid" data-k="grid"></div><div class="jdet" data-k="det"></div>', journalHooks);

/* 그림의 알파만 남기고 흐린 밝은 색으로 칠한다 → 어두운 창 위에서 모양만 은은하게 보이는 실루엣 */
function silhouette(src) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(0, 0, TW, TH);
  return c.toDataURL('image/png');
}
/* 종마다 그림 한 장 + 실루엣 한 장. 작은 렌더러를 잠깐 만들어 쓰고 바로 버린다 (실패하면 그림 없이 글자만) */
function makeThumbs() {
  const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
  let r;
  try { r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true }); }
  catch (e) { console.warn('journal thumbs skipped', e); return FISH_SPECIES.map(() => null); }
  r.setPixelRatio(1); r.setSize(TW, TH, false); r.setClearColor(0x000000, 0);
  r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.1;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), env = pm.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture; scene.environmentIntensity = 0.6;
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1.5, 3, 4);
  scene.add(key, new THREE.HemisphereLight(0xdfe8f0, 0x3a3428, 0.8));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  const box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3();
  const out = FISH_SPECIES.map(sp => {
    const m = fishModel(sp); m.rotation.set(LIFT, 0, TILT); scene.add(m); m.updateMatrixWorld(true);
    box.setFromObject(m); box.getSize(size); box.getCenter(mid);
    /* 가로·세로 중 더 빠듯한 쪽에 맞춰 화면 폭을 정한다 → 어떤 종이든 그림 안에 여백을 두고 들어온다 */
    const halfW = Math.max(size.x / FILL_W, size.y / FILL_H * TW / TH) / 2, halfH = halfW * TH / TW;
    cam.left = -halfW; cam.right = halfW; cam.top = halfH; cam.bottom = -halfH; cam.updateProjectionMatrix();
    cam.position.set(mid.x, mid.y, mid.z + 5); cam.lookAt(mid);
    r.render(scene, cam);
    const t = { img: cv.toDataURL('image/png'), sil: silhouette(cv) };
    scene.remove(m); m.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    return t;
  });
  env.dispose(); pm.dispose(); r.dispose(); r.forceContextLoss();
  return out;
}
/* 아래 칸: 고른 종의 기록 두 줄 */
function fishDetail(caught) {
  if (sel < 0) return caught ? '카드를 누르면 기록을 볼 수 있다' : '아직 잡은 물고기가 없다. 부두 끝에 앉아 낚싯대를 드리워 보자';
  const sp = FISH_SPECIES[sel], r = records.fish[sp.n];
  const l1 = `<div><b>${sp.n}</b> / ${r.count}마리 잡음 / 최고 ${r.best}cm(크기 : ${sp.s[0]} ~ ${sp.s[1]}cm)</div>`;
  const l2 = r.first && BG[r.first.bg] ? `<div>처음 잡은 날 : ${BG[r.first.bg].name}, ${clockLabel(r.first.clock)}</div>` : '';
  return l1 + l2;
}
function drawJournal() {
  const grid = J.q('grid'); grid.innerHTML = '';
  let caught = 0;
  FISH_SPECIES.forEach((sp, i) => {
    const r = records.fish[sp.n], t = thumbs[i], got = !!r; if (got) caught++;
    const c = document.createElement(got ? 'button' : 'div');
    c.className = 'jcard' + (got ? ' open' : ' lock') + (i === sel ? ' sel' : '');
    c.innerHTML = `<div class="jpic">${t ? `<img src="${got ? t.img : t.sil}" alt="">` : ''}${got ? '' : '<span class="jq">?</span>'}</div>` +
      `<div class="jnm">${got ? sp.n : '???'}</div><div class="jsz">${got ? '최고 ' + r.best + 'cm' : '—'}</div>`;
    /* 아래 칸이 화면 밖이면(세로 폰) 보이는 곳까지 부드럽게 내린다. 이미 보이면 움직이지 않는다 */
    if (got) c.onclick = () => { sel = i; drawJournal(); J.q('det').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
    grid.append(c);
  });
  J.q('sub').textContent = `${caught} / ${FISH_SPECIES.length}`;
  J.q('det').innerHTML = fishDetail(caught);
}
export function showJournal() {
  J.make();
  if (!thumbs) thumbs = makeThumbs();
  sel = -1; drawJournal(); J.on();
}
export function hideJournal() { J.off(); }
/* 그림을 미리 만들어 둔다 — 부두가 있는 씬을 다 만든 뒤 한가할 때 (처음 열 때 멈칫하지 않게) */
export function prewarmJournal() {
  if (thumbs) return;
  const run = () => { if (!thumbs) thumbs = makeThumbs(); };
  if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 5000 }); else setTimeout(run, 2000);
}

/* ══ 동물 도감 ══
   모닥불 옆 탁자 위의 초록 노트를 바라보고 E 를 누르면 열린다. 서서도, 가까운 의자에 앉아서도.
   페이지는 장소마다 하나 (data.js ALBUM.pages). 열면 지금 있는 장소의 페이지부터, 탭이나 ← → 로 넘긴다.
   찍은 동물: 사진·이름·횟수·처음 찍은 시각·설명 / 못 찍은 동물: 흐린 실루엣과 힌트. 기록은 state.js 의 records.animals.
   동물을 추가하면 ANIMALS 의 bg 를 따라 그 페이지에 저절로 들어간다 (실루엣은 아래 SIL 에 더한다. 없으면 빈칸) */
let page = 0;

/* 실루엣: 120 × 80, 오른쪽을 본다 */
const LINE = 'fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
const SIL = {
  duck: '<path d="M14 44c8 2 14-2 24-4 14-3 28-1 36 2 4-3 5-8 4-14-1-9 6-15 14-15 7 0 12 5 13 11l11 4c1 1 0 3-2 3l-10 1c-2 6-6 9-7 15-2 13-16 21-36 21-24 0-40-9-47-24z"/>',
  squirrel: '<path d="M52 64C28 64 14 46 20 28 24 15 38 8 46 16 38 18 34 26 36 34 38 44 46 48 56 50z"/><ellipse cx="66" cy="52" rx="22" ry="17"/><circle cx="90" cy="36" r="12"/><ellipse cx="85" cy="24" rx="4" ry="5.5"/><ellipse cx="74" cy="69" rx="15" ry="4"/><ellipse cx="87" cy="53" rx="8" ry="4"/>',
  hare: '<ellipse cx="52" cy="50" rx="31" ry="19"/><ellipse cx="88" cy="36" rx="13" ry="11"/><path d="M82 30C74 16 74 4 80 3c6 0 9 12 9 26z"/><path d="M90 29C88 14 92 3 97 5c5 2 3 14-1 25z"/><circle cx="21" cy="44" r="7"/><ellipse cx="44" cy="69" rx="19" ry="5"/><path d="M72 50l11 23h-9L64 56z"/>',
  fox: '<ellipse cx="56" cy="42" rx="27" ry="11"/><path d="M74 38L84 20l4-12 6 9c6 1 10 5 14 10l8 4c0 3-3 4-7 4l-10 2c-6 8-14 12-22 12z"/><path d="M34 40C22 34 10 40 4 54c10 6 24 4 34-6z"/><path d="M38 46l-3 26h5l6-22z"/><path d="M46 48l1 24h5V49z"/><path d="M70 47l-1 25h5l3-25z"/><path d="M76 45l4 27h5l-1-29z"/>',
  crab: `<rect x="38" y="34" width="44" height="24" rx="10"/><g ${LINE}><path d="M50 36V22M70 36V22M40 46L24 42 14 60M42 52H28L20 68M46 56L36 60 32 72M80 46L96 42 106 60M78 52H92L100 68M74 56L84 60 88 72"/></g><circle cx="50" cy="20" r="4"/><circle cx="70" cy="20" r="4"/><path d="M44 40C32 37 23 30 23 21c0-7 9-9 13-2 1 5-2 7-5 6 2 5 8 8 15 10z"/><path d="M76 40c10-2 17-7 17-14 0-5-6-6-9-2 0 4 2 5 4 4-2 4-7 6-12 7z"/>`,
  turtle: '<path d="M22 52C24 30 44 20 62 20s36 12 38 32z"/><ellipse cx="107" cy="46" rx="10" ry="7"/><path d="M82 48c3 13-3 24-16 27 0-11 1-19 4-27z"/><path d="M36 48c-3 10-10 16-21 17 2-9 6-14 13-18z"/>',
  whale: `<path d="M8 22c6 0 10 4 12 9 4-6 10-8 15-7-2 8-7 12-12 14 10 6 22 2 34-4 16-8 40-8 52 6 5 6 6 12 4 16-10 10-32 14-54 10C38 62 22 52 14 38 10 34 6 28 8 22z"/><path d="M72 58c-4 10-13 17-24 18 2-9 6-16 12-20z"/><g ${LINE}><path d="M92 24V14M92 14c-2-6-8-7-12-5M92 14c2-6 8-7 12-5"/></g>`,
};

const A = sheet('album', `
#album .box{width:min(680px,94%)}
#album .sub{margin-bottom:16px}
.atabs{display:flex;align-items:center;gap:8px;margin-bottom:14px}
.atab{padding:8px 14px;border-radius:10px;border:1px solid var(--line);background:rgba(255,255,255,.03);color:var(--ink);font-family:var(--serif);font-size:14px;letter-spacing:.06em;cursor:pointer;white-space:nowrap;transition:.2s}
.atab small{margin-left:8px;font-family:var(--sans);font-size:11px;letter-spacing:0;color:var(--mute)}
.atab:hover{border-color:rgba(233,197,138,.35)}
.atab.sel{border-color:var(--accent);color:var(--accent);background:rgba(233,197,138,.1)}
.akeys{margin-left:auto;display:flex;gap:4px}
body.touch .akeys{display:none}
.agrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.acard{padding:10px 10px 14px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.apic{position:relative;display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:3/2;border-radius:8px;overflow:hidden;background:rgba(255,255,255,.04);color:var(--accent)}
.apic svg{width:66%;height:auto;fill:currentColor;opacity:.75}
.apic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:apicIn .25s ease-out}
.apic small{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:10.5px;color:var(--mute)}
@keyframes apicIn{from{opacity:0}to{opacity:1}}
.apic.has{cursor:zoom-in}
.apic.has img{transition:transform .25s}
.apic.has:hover img{transform:scale(1.04)}
.abig{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(5,8,13,.8);opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s .2s;cursor:zoom-out}
.abig.on{opacity:1;visibility:visible;transition:opacity .2s}
.abig figure{margin:0;padding:12px 12px 14px;background:#f4f1ea;border-radius:4px;color:#3b3328;text-align:center;box-shadow:0 24px 70px rgba(0,0,0,.6);transform:rotate(-1deg) scale(.94);transition:transform .25s}
.abig.on figure{transform:rotate(-1deg)}
.abig img{display:block;width:min(960px,86vw,102vh);aspect-ratio:3/2;object-fit:cover}
.abig b{display:block;margin-top:12px;font-family:var(--serif);font-weight:500;font-size:17px;letter-spacing:.04em}
.abig small{display:block;margin-top:3px;font-size:12px;color:#8c7b5e}
.acard.lock .apic{color:#fff}
.acard.lock .apic svg{opacity:.14}
.anm{margin-top:10px;font-family:var(--serif);font-size:15px;letter-spacing:.04em}
.acard.lock .anm{color:var(--mute)}
.ads{margin-top:5px;font-size:12px;line-height:1.6;color:var(--mute)}
.art{margin-top:7px;font-size:11.5px;line-height:1.6;color:var(--ink)}
@media (max-width:700px) and (orientation:portrait){
.atab{flex:1;padding:8px 4px}
.agrid{grid-template-columns:1fr}
.acard{display:flex;align-items:center;gap:14px;padding:10px}
.apic{flex:0 0 42%}
.anm{margin-top:0}}`,
'<h2>동물 도감</h2><div class="sub" data-k="sub"></div><div class="atabs" data-k="tabs"></div><div class="agrid" data-k="grid"></div>', albumHooks);

const keysOf = p => Object.keys(ANIMALS).filter(k => ANIMALS[k].bg === p.bg);
const gotOf = ks => ks.filter(k => records.animals[k]).length;
function animalCard(k) {
  const a = ANIMALS[k], r = records.animals[k];
  const pic = `<div class="apic" data-p="${k}"><svg viewBox="0 0 120 80" aria-hidden="true">${SIL[k] || ''}</svg></div>`;
  if (!r) return `<div class="acard lock">${pic}<div><div class="anm">???</div><div class="ads">${a.hint || ''}</div></div></div>`;
  const first = r.first ? `<br>처음 찍은 시각 ${clockLabel(r.first.clock)}` : '';
  return `<div class="acard">${pic}<div><div class="anm">${a.name}</div><div class="ads">${a.ds || ''}</div><div class="art">${r.n}번 찍음${first}</div></div></div>`;
}
function drawAlbum() {
  const all = Object.keys(ANIMALS), tabs = A.q('tabs'); tabs.innerHTML = '';
  ALBUM.pages.forEach((p, i) => {
    const ks = keysOf(p), b = document.createElement('button');
    b.className = 'atab' + (i === page ? ' sel' : ''); b.innerHTML = `${p.name}<small>${gotOf(ks)} / ${ks.length}</small>`;
    b.onclick = () => turn(i); tabs.append(b);
  });
  tabs.insertAdjacentHTML('beforeend', '<span class="akeys"><kbd>←</kbd><kbd>→</kbd></span>');
  A.q('sub').textContent = `찍은 동물 ${gotOf(all)} / ${all.length}`;
  A.q('grid').innerHTML = keysOf(ALBUM.pages[page]).map(animalCard).join('');
  fillPhotos();
}
/* 펼친 페이지의 사진만 읽어 실루엣 자리에 붙인다. 읽는 사이에 페이지를 넘겼으면 버린다. pics = 지금 페이지의 사진 { 종: 사진 } */
let fillN = 0, pics = {};
function fillPhotos() {
  const n = ++fillN, ks = keysOf(ALBUM.pages[page]).filter(k => records.animals[k]); pics = {};
  loadPhotos(ks).then(m => {
    if (n !== fillN || !m) return;
    pics = m;
    ks.forEach(k => {
      const box = A.el().querySelector(`[data-p="${k}"]`); if (!box) return;
      if (!m[k]) { box.insertAdjacentHTML('beforeend', '<small>다시 찍으면 사진이 붙는다</small>'); return; }
      const img = new Image(); img.alt = ANIMALS[k].name; img.src = m[k]; box.replaceChildren(img);
      box.classList.add('has'); box.onclick = () => openBig(k);
    });
  });
}
/* ── 사진 크게 보기 ── 카드의 사진을 누르면 도감 위에 크게 뜬다. bigK = 크게 보고 있는 종 (없으면 null).
   아무 데나 누르거나 E·ESC 면 사진만 닫힌다 (game.js closeAlbum 이 closeAlbumPhoto 를 먼저 부른다) */
let big = null, bigK = null;
function drawBig() {
  const r = records.animals[bigK], img = big.querySelector('img');
  img.src = pics[bigK]; img.alt = ANIMALS[bigK].name;
  big.querySelector('b').textContent = ANIMALS[bigK].name;
  big.querySelector('small').textContent = `${ALBUM.pages[page].name} / ${r.n}번 찍음` + (r.first ? ` / 처음 찍은 시각 ${clockLabel(r.first.clock)}` : '');
}
function openBig(k) {
  if (!big || !big.isConnected) {
    big = document.createElement('div'); big.className = 'abig';
    big.innerHTML = '<figure><img alt=""><figcaption><b></b><small></small></figcaption></figure>';
    big.onclick = () => closeAlbumPhoto();
    A.el().append(big);
  }
  bigK = k; drawBig(); void big.offsetWidth; big.classList.add('on'); sfx('rodUp');
}
/* 크게 보던 사진을 닫았으면 true */
export function closeAlbumPhoto() {
  if (!bigK) return false;
  bigK = null; big.classList.remove('on'); sfx('rodUp'); return true;
}
function turn(i) { if (i === page) return; page = i; sfx('rodUp'); drawAlbum(); }
/* ← → 로 넘기기: 끝에서는 반대쪽 끝으로. 사진을 크게 보는 중이면 같은 페이지의 다른 사진으로 */
export function albumPage(dir) {
  if (bigK) {
    const ks = Object.keys(pics); if (ks.length < 2) return;
    bigK = ks[(ks.indexOf(bigK) + dir + ks.length) % ks.length]; drawBig(); sfx('rodUp'); return;
  }
  const n = ALBUM.pages.length; turn((page + dir + n) % n);
}
/* bg = 지금 장소 → 그 장소의 페이지부터 펼친다 */
export function showAlbum(bg) {
  A.make(); page = Math.max(0, ALBUM.pages.findIndex(p => p.bg === bg));
  drawAlbum(); A.on(); keepPhotos();
}
export function hideAlbum() { if (bigK) { bigK = null; big.classList.remove('on'); } A.off(); }

/* ══ 동물 도감 사진 보관함 (IndexedDB) ══
   종마다 한 장: { s: 사진 점수, src: 사진(data URL) }. 이 기기에만 남고 멀티로 보내지 않는다.
   저장소가 막혀 있으면 조용히 넘어간다 — 찍은 기록(state.js records.animals)은 따로 남는다 */
const DB = 'quiet-camp-album', STORE = 'photos';
let opening = null, asked = false;
function openDB() {
  if (opening) return opening;
  const p = opening = new Promise((ok, no) => {
    const q = indexedDB.open(DB, 1);
    q.onupgradeneeded = () => q.result.createObjectStore(STORE);
    q.onsuccess = () => {
      const db = q.result;
      db.onversionchange = () => { db.close(); opening = null; };
      db.onclose = () => { opening = null; };
      ok(db);
    };
    q.onerror = () => no(q.error);
  });
  p.catch(() => { if (opening === p) opening = null; });
  return p;
}
/* photo.js 가 부른다. list = [{ k: 종, s: 점수, src }]. 지금 사진보다 점수가 높은 것만 바꾸고, 바뀐 종의 목록을 돌려준다.
   비교와 저장을 한 트랜잭션에서 하므로 연달아 찍어도 덜 좋은 사진이 덮지 않는다 */
export async function savePhotos(list) {
  if (!list.length) return [];
  try {
    const db = await openDB();
    return await new Promise((ok, no) => {
      const done = [], tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
      list.forEach(p => {
        const q = st.get(p.k);
        /* v 2 = 크게 볼 수 있는 사진. 그 전의 작은 사진은 점수가 80% 만 넘어도 바꾼다 */
        q.onsuccess = () => { const o = q.result; if (o && (o.v ? o.s >= p.s : o.s * 0.8 > p.s)) return; st.put({ v: 2, s: p.s, src: p.src }, p.k); done.push(p.k); };
      });
      tx.oncomplete = () => ok(done); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } catch (e) { console.warn('album photo not saved', e); return []; }
}
/* 종 목록 → { 종: 사진 }. 사진이 없는 종은 빠진다. 저장소를 읽지 못하면 null */
async function loadPhotos(keys) {
  if (!keys.length) return {};
  try {
    const db = await openDB();
    return await new Promise((ok, no) => {
      const out = {}, tx = db.transaction(STORE, 'readonly'), st = tx.objectStore(STORE);
      keys.forEach(k => { const q = st.get(k); q.onsuccess = () => { if (q.result && typeof q.result.src === 'string') out[k] = q.result.src; }; });
      tx.oncomplete = () => ok(out); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } catch (e) { console.warn('album photo not loaded', e); return null; }
}
/* 브라우저가 공간을 비울 때 지우지 않도록 부탁한다 (접속마다 한 번, 도감을 열 때) */
async function keepPhotos() {
  if (asked) return; asked = true;
  try { const s = navigator.storage; if (s && s.persist && !(await s.persisted())) await s.persist(); } catch (e) {}
}

/* ══ 캠핑 메모 ══
   차 안에 놓인 크림색 줄노트. 차에 앉아 바라보고 E 를 누르면 열린다.
   적힌 할 일은 data.js 의 memoFor 가 지금 장소에 맞는 줄만 골라 넘겨준다 (번호는 목록이 저절로 다시 매긴다).
   체크 표시는 아직 없다 — 글자로만 적는다. 창 안의 상자를 종이처럼 꾸민다.
   종이의 줄(32px 간격)과 글줄 높이(line-height 32px)를 맞춰 글이 줄 위에 앉는다 */
const M = sheet('memo', `
#memo .box{width:min(400px,92%);padding:0;background:none;border:none;box-shadow:none;overflow:visible;max-height:none}
.mpaper{position:relative;transform:rotate(-1.2deg);padding:20px 24px 28px 52px;border-radius:4px;color:#3b3328;line-height:32px;
  background-color:#efe6d1;
  background-image:linear-gradient(90deg,transparent 38px,rgba(200,96,84,.4) 38px,rgba(200,96,84,.4) 39px,transparent 39px),
    repeating-linear-gradient(180deg,transparent 0,transparent 31px,rgba(70,104,150,.22) 31px,rgba(70,104,150,.22) 32px);
  background-position:0 0,0 20px;
  box-shadow:0 18px 50px rgba(0,0,0,.45),0 2px 0 rgba(0,0,0,.08)}
.mpaper h3{margin:0;font-family:var(--serif);font-weight:500;font-size:17px;letter-spacing:.12em}
.mpaper ol{margin:0;padding-left:1.3em;font-family:var(--serif);font-size:14.5px;letter-spacing:.02em;word-break:keep-all}
.mpaper li::marker{color:#8c7b5e}
#memo .row{justify-content:center;margin-top:22px}
#memo .row .b{flex:0 0 auto;min-width:140px}
@media (max-height:440px){
.mpaper{line-height:26px;padding:12px 22px 16px 50px;
  background-image:linear-gradient(90deg,transparent 38px,rgba(200,96,84,.4) 38px,rgba(200,96,84,.4) 39px,transparent 39px),
    repeating-linear-gradient(180deg,transparent 0,transparent 25px,rgba(70,104,150,.22) 25px,rgba(70,104,150,.22) 26px);
  background-position:0 0,0 12px}
#memo .row{margin-top:12px}}`,
'<div class="mpaper"><h3>캠핑 메모</h3><ol data-k="list"></ol></div>', memoHooks);

/* list: data.js 의 memoFor(장소) 결과 */
export function showMemo(list) {
  M.make(); M.q('list').innerHTML = list.map(m => `<li>${m.text}</li>`).join(''); M.on();
}
export function hideMemo() { M.off(); }