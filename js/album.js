import { records } from './state.js';
import { ANIMALS, ALBUM } from './data.js';
import { clockLabel } from './time.js';
import { sfx } from './audio.js';
import { loadPhotos, keepPhotos } from './albumdb.js';

/* ══ 동물 도감 ══
   모닥불 옆 탁자 위의 초록 노트를 바라보고 E 를 누르면 열린다 (game.js 가 열고 닫는다). 서서도, 가까운 의자에 앉아서도.
   페이지는 장소마다 하나 (data.js ALBUM.pages). 열면 지금 있는 장소의 페이지부터, 탭이나 ← → 로 넘긴다.
   찍은 동물: 이름·횟수·처음 찍은 시각·설명 / 못 찍은 동물: 흐린 실루엣과 힌트. 기록은 state.js 의 records.animals.
   동물을 추가하면 ANIMALS 의 bg 를 따라 그 페이지에 저절로 들어간다 (실루엣은 아래 SIL 에 더한다. 없으면 빈칸) */

export const albumHooks = { close: null };
let el = null, page = 0;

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

const CSS = `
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
.apic{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:3/2;border-radius:8px;overflow:hidden;background:rgba(255,255,255,.04);color:var(--accent)}
.apic svg{width:66%;height:auto;fill:currentColor;opacity:.75}
.apic{position:relative}
.apic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:apicIn .25s ease-out}
.apic small{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:10.5px;color:var(--mute)}
@keyframes apicIn{from{opacity:0}to{opacity:1}}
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
.anm{margin-top:0}}`;

const keysOf = p => Object.keys(ANIMALS).filter(k => ANIMALS[k].bg === p.bg);
const gotOf = ks => ks.filter(k => records.animals[k]).length;

/* 창은 처음 열 때 #hud 안에 만든다 (물고기 도감·메모 창과 같은 자리) */
function ensure() {
  if (el && el.isConnected) return el;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  el = document.createElement('div'); el.className = 'modal'; el.id = 'album';
  el.innerHTML = '<div class="box"><h2>동물 도감</h2><div class="sub" data-k="sub"></div>' +
    '<div class="atabs" data-k="tabs"></div><div class="agrid" data-k="grid"></div>' +
    '<div class="row"><button class="b" data-k="close">닫기 <kbd>E</kbd></button></div></div>';
  document.querySelector('#hud').append(el);
  const close = () => { if (albumHooks.close) albumHooks.close(); };
  el.querySelector('[data-k=close]').onclick = close;
  el.addEventListener('click', e => { if (e.target === el) close(); });
  return el;
}
function card(k) {
  const a = ANIMALS[k], r = records.animals[k];
  const pic = `<div class="apic" data-p="${k}"><svg viewBox="0 0 120 80" aria-hidden="true">${SIL[k] || ''}</svg></div>`;
  if (!r) return `<div class="acard lock">${pic}<div><div class="anm">???</div><div class="ads">${a.hint || ''}</div></div></div>`;
  const first = r.first ? `<br>처음 찍은 시각 ${clockLabel(r.first.clock)}` : '';
  return `<div class="acard">${pic}<div><div class="anm">${a.name}</div><div class="ads">${a.ds || ''}</div><div class="art">${r.n}번 찍음${first}</div></div></div>`;
}
function render() {
  const all = Object.keys(ANIMALS), tabs = el.querySelector('[data-k=tabs]'); tabs.innerHTML = '';
  ALBUM.pages.forEach((p, i) => {
    const ks = keysOf(p), b = document.createElement('button');
    b.className = 'atab' + (i === page ? ' sel' : ''); b.innerHTML = `${p.name}<small>${gotOf(ks)} / ${ks.length}</small>`;
    b.onclick = () => turn(i); tabs.append(b);
  });
  tabs.insertAdjacentHTML('beforeend', '<span class="akeys"><kbd>←</kbd><kbd>→</kbd></span>');
  el.querySelector('[data-k=sub]').textContent = `찍은 동물 ${gotOf(all)} / ${all.length}`;
  el.querySelector('[data-k=grid]').innerHTML = keysOf(ALBUM.pages[page]).map(card).join('');
  fill();
}
/* 펼친 페이지의 사진만 읽어 실루엣 자리에 붙인다. 읽는 사이에 페이지를 넘겼으면 버린다 */
let fillN = 0;
function fill() {
  const n = ++fillN, ks = keysOf(ALBUM.pages[page]).filter(k => records.animals[k]);
  loadPhotos(ks).then(m => {
    if (n !== fillN || !m) return;
    ks.forEach(k => {
      const box = el.querySelector(`[data-p="${k}"]`); if (!box) return;
      if (!m[k]) { box.insertAdjacentHTML('beforeend', '<small>다시 찍으면 사진이 붙는다</small>'); return; }
      const img = new Image(); img.alt = ANIMALS[k].name; img.src = m[k]; box.replaceChildren(img);
    });
  });
}
function turn(i) { if (i === page) return; page = i; sfx('rodUp'); render(); }

/* ← → 로 넘기기: 끝에서는 반대쪽 끝으로 */
export function albumPage(dir) { const n = ALBUM.pages.length; turn((page + dir + n) % n); }
/* bg = 지금 장소 → 그 장소의 페이지부터 펼친다 */
export function showAlbum(bg) {
  const e = ensure(); page = Math.max(0, ALBUM.pages.findIndex(p => p.bg === bg));
  render(); e.classList.add('on'); keepPhotos();
}
export function hideAlbum() { if (el) el.classList.remove('on'); }