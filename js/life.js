/* ══ 생명주기 레지스트리 ══
   씬은 그대로 두고 "판"만 새로 시작하거나 끝낼 때, 각 모듈이 스스로 정리하도록 정리 함수를 여기에 등록해 둔다.
   - 'reset': 같은 씬으로 다시 시작할 때(game.js resetSceneForStart)와 메뉴로 나갈 때(exitGame)
   - 'sleep': 잠들어 밤이 지나갈 때(game.js updateSleep — 화면이 까만 동안)
   새 콘텐츠 모듈을 만들면 그 파일 끝에 onLife 한 줄만 더하면 된다 — game.js 를 고칠 필요가 없다.
   규칙: 훅은 서로의 순서에 기대지 않는다 (등록 순서 = 모듈을 불러온 순서라 바뀔 수 있다).
   씬을 새로 만들 때(buildScene)는 쓰지 않는다 — 그쪽은 순서가 중요해서 scene.js 에 차례대로 적어 둔다.
   이 파일은 아무것도 import 하지 않는다 → 어느 모듈이 불러도 순환이 생기지 않는다 */
const PHASES = ['reset', 'sleep'];
const hooks = Object.fromEntries(PHASES.map(p => [p, []]));

/* 등록: 같은 단계에 같은 이름이 또 오면 덮어쓴다 */
export function onLife(phase, name, fn) {
  const list = hooks[phase];
  if (!list) throw new Error(`[life] 모르는 단계: ${phase}`);
  if (typeof fn !== 'function') throw new Error(`[life] ${phase}·${name}: 함수가 아니다`);
  const i = list.findIndex(h => h.name === name);
  if (i >= 0) list[i].fn = fn; else list.push({ name, fn });
}
/* 실행: 하나가 실패해도 나머지는 계속 정리한다 (실패는 콘솔에 남긴다) */
export function runLife(phase) {
  for (const h of hooks[phase] || []) {
    try { h.fn(); } catch (e) { console.error(`[life] ${phase}·${h.name} 실패`, e); }
  }
}
/* 확인용: 브라우저 콘솔에 lifeList() 를 치면 등록된 훅 이름이 나온다 */
export const lifeList = () => Object.fromEntries(PHASES.map(p => [p, hooks[p].map(h => h.name)]));
globalThis.lifeList = lifeList;