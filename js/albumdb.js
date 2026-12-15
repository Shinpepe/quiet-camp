/* ══ 동물 도감 사진 보관함 (IndexedDB) ══
   종마다 한 장: { s: 잡힌 크기, src: 사진(data URL) }. 이 기기에만 남고 멀티로 보내지 않는다.
   저장소가 막혀 있으면 조용히 넘어간다 — 찍은 기록(state.js records.animals)은 따로 남는다 */
const DB = 'quiet-camp-album', STORE = 'photos';
let opening = null, asked = false;

function open() {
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

/* list = [{ k: 종, s: 크기, src }]. 지금 사진보다 크게 잡힌 것만 바꾸고, 바뀐 종의 목록을 돌려준다.
   비교와 저장을 한 트랜잭션에서 하므로 연달아 찍어도 작은 사진이 큰 사진을 덮지 않는다 */
export async function savePhotos(list) {
  if (!list.length) return [];
  try {
    const db = await open();
    return await new Promise((ok, no) => {
      const done = [], tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
      list.forEach(p => {
        const q = st.get(p.k);
        q.onsuccess = () => { if (q.result && q.result.s >= p.s) return; st.put({ s: p.s, src: p.src }, p.k); done.push(p.k); };
      });
      tx.oncomplete = () => ok(done); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } catch (e) { console.warn('album photo not saved', e); return []; }
}

/* 종 목록 → { 종: 사진 }. 사진이 없는 종은 빠진다. 저장소를 읽지 못하면 null */
export async function loadPhotos(keys) {
  if (!keys.length) return {};
  try {
    const db = await open();
    return await new Promise((ok, no) => {
      const out = {}, tx = db.transaction(STORE, 'readonly'), st = tx.objectStore(STORE);
      keys.forEach(k => { const q = st.get(k); q.onsuccess = () => { if (q.result && typeof q.result.src === 'string') out[k] = q.result.src; }; });
      tx.oncomplete = () => ok(out); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } catch (e) { console.warn('album photo not loaded', e); return null; }
}

/* 브라우저가 공간을 비울 때 지우지 않도록 부탁한다 (접속마다 한 번, 도감을 열 때) */
export async function keepPhotos() {
  if (asked) return; asked = true;
  try { const s = navigator.storage; if (s && s.persist && !(await s.persisted())) await s.persist(); } catch (e) {}
}