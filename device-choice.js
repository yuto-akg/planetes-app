// 「デバイスを選ぶ」：Mark 1（本体）と Captured Bug（画面の中のデバイス）の切り替え。
// Captured Bug を選ぶと、メイン画面のコンパスの代わりに出る。目的地の名前・距離・下のタブは、コンパスのときと同じものを使う。
// 向きもコンパスと同じ「正面から見た目的地の向き」を渡すだけで、Mark 1 の通信や校正には触らない。
import { createPointer } from './bug-pointer.js?v=ui3-4';
import { openTab } from './tabs.js?v=ui3-4';

const KEY = 'planetes-device-v1';
const byId = id => document.getElementById(id);
const main = document.querySelector('main');
const choices = [...document.querySelectorAll('[data-device]:not(main)')];
const parts = [...document.querySelectorAll('[data-for-device]')];
const canvas = byId('bug-canvas');
const note = byId('bug-note');
const barColor = document.querySelector('meta[name="theme-color"]');
let device = 'mark1';
try { if (localStorage.getItem(KEY) === 'bug') device = 'bug'; } catch { /* 読めないときは Mark 1 */ }
let connected = false;
let started = false;
let bug = null;
let loading = false;

const pointer = createPointer(angle => bug?.point(angle));
window.addEventListener('planetes:needle', event => pointer.update(event.detail.angle));

const onMain = () => device === 'bug' && main.dataset.view === 'compass';

async function load() {
  loading = true;
  try {
    // 描くプログラムは、初めて使うときに読み込む。
    const { createBug } = await import('./captured-bug.js?v=ui3-4');
    bug = createBug(canvas, text => { note.textContent = text; });
    bug.point(pointer.angle);
    update();
  } catch (error) {
    note.textContent = '表示できませんでした。アプリを開き直してください。（' + error.message + '）';
  }
}
function update() {
  const shown = onMain();
  // 時計の帯など、画面の外側も背景と同じ色にそろえる。
  document.documentElement.classList.toggle('bug-view', shown && started);
  barColor.content = shown && started ? '#d1d2d5' : '#000000';
  if (!shown || !started || document.hidden) bug?.stop();
  else if (bug) bug.start();
  else if (!loading) load();
}
function show() {
  main.dataset.device = device;
  for (const button of choices) button.setAttribute('aria-pressed', String(button.dataset.device === device));
  // Mark 1 につながっている間は、針を止めるボタンを隠さない。
  for (const part of parts) part.hidden = part.dataset.forDevice !== device && !(part.id === 'mark1-controls' && connected);
  update();
}
for (const button of choices) button.addEventListener('click', () => {
  device = button.dataset.device;
  try { localStorage.setItem(KEY, device); } catch { /* 保存できなくても、開いている間は使える */ }
  show();
  // Mark 1 の CG は見えているときだけ描かれるので、描き直しを頼む（device-look.js）。
  window.dispatchEvent(new CustomEvent('planetes:page', { detail: { page: main.dataset.view, sub: main.dataset.sub || null } }));
});
for (const button of document.querySelectorAll('[data-open-bug]')) button.addEventListener('click', () => openTab('compass'));
window.addEventListener('planetes:hw-state', event => {
  connected = Boolean(event.detail.connected);
  show();
});
window.addEventListener('planetes:page', update);
window.addEventListener('planetes:start', () => { started = true; update(); });
document.addEventListener('visibilitychange', update);
new ResizeObserver(() => bug?.resize()).observe(canvas);
show();
