import { ctx, state, records } from './state.js';
import { BG, ANIMALS, PHOTO, ALBUM } from './data.js';
import { savePhotos } from './notebook.js';
import { clamp, isTouch } from './util.js';
import { clockLabel } from './time.js';
import { sfx } from './audio.js';
import { toast } from './gauge.js';
import { beginView, endView } from './view.js';
import { animalsInView, animalPhoto } from './animals.js';

/* ══ 카메라: 꺼내기 → 프레임 맞추기·확대 → 찍기 ══
   P(모바일은 카메라 버튼)로 꺼내면 뷰파인더가 뜬다. 프레임 밖은 어둡게, 안에는 3분할 선과 가운데 초점 상자.
   찍기: 클릭(모바일은 셔터). 저장되는 사진은 프레임 안쪽만 잘라 낸 것이다. 찍은 뒤에도 카메라는 그대로 들고 있다.
   확대: 휠·+/−(모바일은 줌 막대). 1× ~ PHOTO.zoom×. 줌은 로그 공간에서 부드럽게 따라가고,
     실제 시야각은 chop.js 의 chopCamera 가 ctx.zoom 으로 바꾼다. 확대할수록 시선이 천천히 돈다 (game.js look).
   동물이 프레임 안에 충분히 크게 잡히면 모서리가 강조색으로 바뀌고 이름이 뜬다 (아직 못 찍은 종은 "처음 보는 동물").
   카메라를 든 동안: 1인칭 고정(view.js — ctx.photoMode), 손에 든 것은 숨기고(game.js photoHooks), E·손에 든 것 사용은 쉰다.
   닫기: P · 우클릭 · ESC(잠시 멈춤) · 모바일 닫기 버튼 */

/* game.js 가 연결한다: changed(켜졌는지) = 카메라를 꺼내거나 넣었을 때 (손 숨기기·안내 갱신) */
export const photoHooks = { changed: null };
const LZ = Math.log(PHOTO.zoom);
const P = { on: false, z: 1, zt: 1, px: { x: 0, y: 0, w: 1, h: 1 }, ndc: [-1, -1, 1, 1], scanT: 0, tag: '', zs: '', pc: '', drag: false, shooting: false, cool: 0, thumbT: null };
let R = null;

const CSS = `
#finder{position:absolute;inset:0;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .25s,visibility 0s .25s;z-index:6}
#finder.on{opacity:1;visibility:visible;transition:opacity .25s}
#finder .fr{position:absolute;box-shadow:0 0 0 200vmax rgba(0,0,0,.4)}
#finder .ln{position:absolute;top:0;bottom:0;width:1px;background:rgba(255,255,255,.14)}
#finder .ln.h{bottom:auto;left:0;right:0;width:auto;height:1px}
#finder .c{position:absolute;width:28px;height:28px;border:0 solid rgba(255,255,255,.92);transition:border-color .2s}
#finder .tl{left:-2px;top:-2px;border-width:2px 0 0 2px}
#finder .tr{right:-2px;top:-2px;border-width:2px 2px 0 0}
#finder .bl{left:-2px;bottom:-2px;border-width:0 0 2px 2px}
#finder .br{right:-2px;bottom:-2px;border-width:0 2px 2px 0}
#finder .af{position:absolute;left:50%;top:50%;width:44px;height:30px;margin:-15px 0 0 -22px;border:1px solid rgba(255,255,255,.55);border-radius:3px;transition:border-color .2s}
#finder .fr.got .c,#finder .fr.got .af{border-color:var(--accent)}
#finder .zl{position:absolute;left:14px;bottom:12px;font-family:var(--serif);font-size:13px;letter-spacing:.08em;text-shadow:0 1px 6px #000;font-variant-numeric:tabular-nums}
#finder .tg{position:absolute;left:0;right:0;bottom:12px;text-align:center;font-size:12.5px;letter-spacing:.06em;color:var(--accent);text-shadow:0 1px 6px #000}
#finder .x{position:absolute;right:10px;top:10px;width:38px;height:38px;border-radius:50%;border:1px solid var(--line);background:var(--glass);color:var(--ink);display:flex;align-items:center;justify-content:center;padding:0;pointer-events:auto;-webkit-tap-highlight-color:transparent}
#finder .x svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}
#finder .zb{position:absolute;display:flex;align-items:center;gap:10px;font-size:11px;color:var(--mute);text-shadow:0 1px 6px #000}
#finder .tk{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,.18);position:relative}
#finder .tk i{position:absolute;left:0;top:0;bottom:0;border-radius:2px;background:var(--accent)}
#finder .tk em{position:absolute;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
body.touch #finder .zb{pointer-events:auto;touch-action:none;padding:12px 0}
body.touch #finder .tk em{width:22px;height:22px;margin:-11px 0 0 -11px}
#finder .sh{position:absolute;width:70px;height:70px;border-radius:50%;border:3px solid rgba(255,255,255,.92);background:rgba(0,0,0,.2);padding:0;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#finder .sh i{position:absolute;inset:5px;border-radius:50%;background:#fff;transition:transform .1s}
#finder .sh:active i{transform:scale(.88)}
#finder .hint{position:absolute;left:0;right:0;margin-top:0;text-align:center;font-size:11.5px;color:var(--mute);letter-spacing:.05em;text-shadow:0 1px 6px #000}
#finder .bk{position:absolute;inset:0;background:#000;opacity:0}
#shotThumb{position:absolute;left:calc(30px + var(--sal));bottom:calc(30px + var(--sab));width:132px;padding:6px 6px 20px;background:#f4f1ea;border-radius:3px;box-shadow:0 10px 30px rgba(0,0,0,.5);transform:rotate(-4deg) translateY(16px) scale(.85);opacity:0;transition:opacity .3s,transform .35s;z-index:6;pointer-events:none}
#shotThumb.on{opacity:1;transform:rotate(-4deg)}
#shotThumb img{display:block;width:100%}
body.photo-mode #cross,body.photo-mode #prompt,body.photo-mode #itembox,body.photo-mode #mobile,body.photo-mode #legend,
body.photo-mode #caption,body.photo-mode #viewbtn,body.photo-mode #camBtn{display:none!important}`;

const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/* 뷰파인더는 처음 꺼낼 때 #hud 안에 만든다 (도감·메모 창과 같은 방식) */
function ensure() {
  if (R && R.root.isConnected) return R;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const root = document.createElement('div'); root.id = 'finder';
  root.innerHTML =
    '<div class="fr">' +
      '<i class="ln" style="left:33.333%"></i><i class="ln" style="left:66.666%"></i><i class="ln h" style="top:33.333%"></i><i class="ln h" style="top:66.666%"></i>' +
      '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><i class="af"></i>' +
      '<span class="zl"></span><span class="tg"></span>' +
      (isTouch ? `<button class="x" aria-label="카메라 넣기">${X_ICON}</button>` : '') +
    '</div>' +
    `<div class="zb"><span>1×</span><div class="tk"><i></i><em></em></div><span>${PHOTO.zoom}×</span></div>` +
    (isTouch ? '<button class="sh" aria-label="찍기"><i></i></button>' : '<div class="hint">클릭 찍기 / 휠 확대·축소 / 우클릭·P 넣기</div>') +
    '<div class="bk"></div>';
  const th = document.createElement('div'); th.id = 'shotThumb'; th.innerHTML = '<img alt="">';
  document.querySelector('#hud').append(root, th);
  const q = s => root.querySelector(s);
  R = { root, th, fr: q('.fr'), zl: q('.zl'), tg: q('.tg'), zb: q('.zb'), tk: q('.tk'), fill: q('.tk i'), knob: q('.tk em'), sh: q('.sh'), x: q('.x'), hint: q('.hint'), bk: q('.bk') };
  /* 모바일: 줌 막대는 끄는 동안, 셔터·닫기는 click 으로 (공유 창을 띄우려면 사용자 동작이 필요하다) */
  if (isTouch) {
    const at = x => { const r = R.tk.getBoundingClientRect(); P.zt = Math.exp(clamp((x - r.left) / Math.max(1, r.width), 0, 1) * LZ); };
    R.zb.addEventListener('pointerdown', e => { e.preventDefault(); P.drag = true; try { R.zb.setPointerCapture(e.pointerId); } catch (_) {} at(e.clientX); });
    R.zb.addEventListener('pointermove', e => { if (P.drag) at(e.clientX); });
    const up = () => { P.drag = false; }; R.zb.addEventListener('pointerup', up); R.zb.addEventListener('pointercancel', up);
    R.sh.onclick = () => photoShutter();
    R.x.onclick = () => exitPhoto();
  }
  addEventListener('resize', layout);
  return R;
}

/* 프레임 자리: 가로 화면은 3:2, 세로 화면은 4:5. 모바일은 아래에 줌 막대·셔터 자리를 남긴다.
   P.px = 화면 좌표(CSS px), P.ndc = [왼쪽, 아래, 오른쪽, 위] (동물 판정용) */
function layout() {
  if (!R) return;
  const W = innerWidth, H = innerHeight, land = W >= H, asp = land ? 3 / 2 : 4 / 5;
  const h = Math.min(W * (land ? 0.8 : 0.88) / asp, H * (isTouch ? (land ? 0.66 : 0.6) : 0.78)), w = h * asp;
  const x = (W - w) / 2, y = (H - h) / 2 - (isTouch ? (land ? 22 : 64) : 10);
  Object.assign(R.fr.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  P.px = { x, y, w, h }; P.ndc = [x / W * 2 - 1, 1 - (y + h) / H * 2, (x + w) / W * 2 - 1, 1 - y / H * 2];
  const zw = Math.min(280, w * 0.7);
  Object.assign(R.zb.style, { left: (W - zw) / 2 + 'px', top: (y + h + 14) + 'px', width: zw + 'px' });
  if (R.sh) { const sx = land ? x + w + (W - x - w) / 2 - 35 : W / 2 - 35, sy = land ? H / 2 - 35 : y + h + 66; Object.assign(R.sh.style, { left: sx + 'px', top: sy + 'px' }); }
  if (R.hint) R.hint.style.top = (y + h + 40) + 'px';
}

/* ── game.js 가 부르는 것 ── */
export const photoOn = () => P.on;
/* 지금 배율 (꺼낸 뒤·넣은 뒤 부드럽게 바뀌는 중에도). game.js 의 시선 감도가 이 값으로 나눈다 */
export const photoZoom = () => P.z;
export function enterPhoto() {
  if (P.on) return;
  ensure(); layout();
  P.on = true; ctx.photoMode = true; P.zt = 1; P.tag = ''; P.scanT = 0; R.tg.textContent = ''; R.fr.classList.remove('got');
  R.root.classList.add('on'); document.body.classList.add('photo-mode');
  sfx('uiOpen');
  if (photoHooks.changed) photoHooks.changed(true);
}
/* quiet: 소리 없이, 배율도 바로 1 로 (잠시 멈춤·메뉴로·잠들 때) */
export function exitPhoto(quiet) {
  if (!P.on) return;
  P.on = false; ctx.photoMode = false; P.zt = 1; P.drag = false;
  if (quiet) { P.z = 1; ctx.zoom = 1; } else sfx('uiClose');
  R.root.classList.remove('on'); document.body.classList.remove('photo-mode');
  if (photoHooks.changed) photoHooks.changed(false);
}
/* 휠: 처리했으면 true */
export function photoWheel(dy) { if (!P.on || !dy) return false; P.zt = clamp(P.zt * Math.exp(-dy * PHOTO.wheel), 1, PHOTO.zoom); return true; }
export function photoZoomStep(dir) { if (P.on) P.zt = clamp(P.zt * (dir > 0 ? PHOTO.step : 1 / PHOTO.step), 1, PHOTO.zoom); }

/* ── 매 프레임 (main.js, chopCamera 보다 먼저): 배율을 따라가고, 뷰파인더 표시와 동물 초점을 갱신한다 ── */
export function updatePhoto(dt) {
  const k = 1 - Math.exp(-dt * PHOTO.ease);
  P.z = Math.exp(Math.log(P.z) + (Math.log(P.zt) - Math.log(P.z)) * k);
  if (!P.on && P.z < 1.002) P.z = 1;
  ctx.zoom = P.z;
  if (P.cool > 0) P.cool -= dt;
  if (!P.on) return;
  const s = P.z.toFixed(1) + '×', pc = (Math.log(P.z) / LZ * 100).toFixed(1) + '%';
  if (s !== P.zs) { P.zs = s; R.zl.textContent = s; }
  if (pc !== P.pc) { P.pc = pc; R.fill.style.width = pc; R.knob.style.left = pc; }
  if ((P.scanT -= dt) <= 0) { P.scanT = PHOTO.scan; scan(); }
}
/* 프레임 안에 잡힌 동물: 모서리를 강조하고 이름을 띄운다 (못 찍은 종은 이름 대신 "처음 보는 동물") */
function scan() {
  const got = [...animalsInView(ctx.camera, P.ndc).keys()];
  const names = got.map(k => records.animals[k] ? ANIMALS[k].name : '처음 보는 동물');
  const tag = names.length ? names[0] + (names.length > 1 ? ` 외 ${names.length - 1}` : '') : '';
  R.fr.classList.toggle('got', !!tag);
  if (tag !== P.tag) { P.tag = tag; R.tg.textContent = tag; }
}

/* ── 찍기: 한 프레임을 다시 그려 바로 복사하고(WebGL 버퍼는 표시 뒤 비워질 수 있다), 프레임 안쪽만 잘라 캡션을 얹는다 ── */
export function photoShutter() {
  if (!P.on || P.shooting || P.cool > 0 || !ctx.running || ctx.paused) return;
  P.shooting = true; P.cool = PHOTO.cool; sfx('shutter');
  const cam = ctx.camera, third = beginView(cam);
  ctx.post.render();
  const hit = animalPhoto(cam, P.ndc);
  const src = ctx.renderer.domElement, sx = src.width / innerWidth, sy = src.height / innerHeight, r = P.px;
  const w = Math.max(1, Math.round(r.w * sx)), h = Math.max(1, Math.round(r.h * sy));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.drawImage(src, Math.round(r.x * sx), Math.round(r.y * sy), w, h, 0, 0, w, h);
  if (third) endView(cam);
  /* 도감 카드: 캡션을 얹기 전의 깨끗한 사진에서 잘라 낸다 */
  const cards = savePhotos(hit.shots.map(p => ({ k: p.k, s: p.s, src: cardShot(cv, w, h, p) })));
  caption(g, w, h); blink();
  const name = `quiet-camp-${state.bg}-${clockLabel(state.clock).replace(':', '')}.png`;
  cv.toBlob(async blob => {
    if (blob) showThumb(blob);
    /* 도감 저장이 늦어져도 셔터가 막히지 않게 0.6초까지만 기다린다 */
    const up = await Promise.race([cards, new Promise(ok => setTimeout(ok, 600, []))]);
    save(blob, name, hit.note(up)).finally(() => { P.shooting = false; });
  }, 'image/png');
}
/* 도감 카드 사진: 동물을 가운데 두고 기준 크기(c)의 ALBUM.room 배 높이로 잘라 낸다. 프레임 밖으로는 나가지 않는다.
   ALBUM.card 보다 크면 줄이고, 작으면 늘리지 않고 그대로 저장한다 */
function cardShot(src, w, h, p) {
  const [CW, CH] = ALBUM.card, asp = CW / CH, max = Math.min(h, w / asp);
  const ch = clamp(p.c * h * ALBUM.room, Math.min(ALBUM.minPx, max), max), cw = ch * asp;
  const x = clamp(p.x * w - cw / 2, 0, Math.max(0, w - cw)), y = clamp(p.y * h - ch / 2, 0, Math.max(0, h - ch));
  const k = Math.min(1, cw / CW), c = document.createElement('canvas'); c.width = Math.round(CW * k); c.height = Math.round(CH * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, cw, ch, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', ALBUM.quality);
}
function caption(g, w, h) {
  const s = Math.max(w, h) / 1620, x0 = 44 * s;
  const grd = g.createLinearGradient(0, h - 170 * s, 0, h); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.5)');
  g.fillStyle = grd; g.fillRect(0, h - 170 * s, w, 170 * s);
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(233,197,138,.95)'; g.font = `500 ${Math.round(13 * s)}px "Pretendard Variable", Pretendard, sans-serif`;
  try { g.letterSpacing = '0.35em'; } catch (_) {} g.fillText('QUIET CAMP', x0, h - 76 * s);
  g.fillStyle = 'rgba(255,255,255,.92)'; g.font = `400 ${Math.round(27 * s)}px "Noto Serif KR", serif`;
  try { g.letterSpacing = '0.06em'; } catch (_) {} g.fillText(`${BG[state.bg].name} — ${clockLabel(state.clock)}`, x0, h - 40 * s);
}
/* 셔터가 닫혔다 열리는 듯 짧게 어두워진다 */
function blink() {
  const b = R.bk; b.style.transition = 'none'; b.style.opacity = 0.85;
  requestAnimationFrame(() => requestAnimationFrame(() => { b.style.transition = 'opacity .3s'; b.style.opacity = 0; }));
}
/* 왼쪽 아래에 폴라로이드처럼 2.6초 */
function showThumb(blob) {
  const img = R.th.firstChild, old = img.src;
  img.src = URL.createObjectURL(blob); if (old && old.startsWith('blob:')) URL.revokeObjectURL(old);
  R.th.classList.remove('on'); void R.th.offsetWidth; R.th.classList.add('on');
  clearTimeout(P.thumbT); P.thumbT = setTimeout(() => R.th.classList.remove('on'), 2600);
}
/* 저장: 모바일은 공유 창을 먼저, 안 되면 내려받기 (예전 game.js savePhoto 그대로) */
async function save(blob, name, note) {
  const say = m => toast(note ? `${m}. ${note}` : m);
  if (!blob) { toast('사진을 저장하지 못했다'); return; }
  if (isTouch && navigator.canShare) {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Quiet Camp' }); say('사진을 공유했다'); return; }
      catch (e) { if (e && e.name === 'AbortError') { say('사진 공유를 취소했다'); return; } }
    }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  say('사진을 저장했다');
}