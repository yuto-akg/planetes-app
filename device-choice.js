// 「デバイスを選ぶ」：Mark 1（本体）と Captured Bug（画面の中のデバイス）の切り替え。
// Captured Bug には、コンパスと同じ「正面から見た目的地の向き」をそのまま渡す。Mark 1 の通信や校正には触らない。
import { createPointer } from './bug-pointer.js?v=ui3-3';

const KEY = 'planetes-device-v1';
const byId = id => document.getElementById(id);
const main = document.querySelector('main');
const choices = [...document.querySelectorAll('[data-device]')];
const parts = [...document.querySelectorAll('[data-for-device]')];
const screen = byId('bug-screen');
const canvas = byId('bug-canvas');
let device = 'mark1';
try { if (localStorage.getItem(KEY) === 'bug') device = 'bug'; } catch { /* 読めないときは Mark 1 */ }
let connected = false;

function show() {
  for (const button of choices) button.setAttribute('aria-pressed', String(button.dataset.device === device));
  // Mark 1 につながっている間は、針を止めるボタンを隠さない。
  for (const part of parts) part.hidden = part.dataset.forDevice !== device && !(part.id === 'mark1-controls' && connected);
}
for (const button of choices) button.addEventListener('click', () => {
  device = button.dataset.device;
  try { localStorage.setItem(KEY, device); } catch { /* 保存できなくても、開いている間は使える */ }
  show();
  // Mark 1 の CG は見えているときだけ描かれるので、描き直しを頼む（device-look.js）。
  window.dispatchEvent(new CustomEvent('planetes:page', { detail: { page: main.dataset.view, sub: main.dataset.sub || null } }));
});
window.addEventListener('planetes:hw-state', event => {
  connected = Boolean(event.detail.connected);
  show();
});

// ── 全画面 ──
let bug = null;
let loading = false;
let problem = '';
let quiet = 0;
const pointer = createPointer(angle => {
  bug?.point(angle);
  if (screen.open && angle === null) wake();
});

function describe() {
  const distance = byId('compass-distance');
  byId('bug-destination').textContent = byId('compass-destination').textContent;
  byId('bug-distance').textContent = distance.hidden ? '' : distance.textContent;
  byId('bug-note').textContent = problem || (pointer.angle === null ? byId('compass-status').textContent : '');
}
// 触ると名前・距離・戻るを出し、3秒たつと消す。向きが分からない間は出したままにする。
function wake() {
  screen.classList.remove('is-quiet');
  clearTimeout(quiet);
  quiet = setTimeout(() => {
    if (pointer.angle !== null && !problem) screen.classList.add('is-quiet');
    else wake();
  }, 3000);
}
window.addEventListener('planetes:needle', event => {
  pointer.update(event.detail.angle);
  if (screen.open) describe();
});

async function open() {
  if (screen.open) return;
  screen.showModal();
  describe();
  wake();
  if (!bug && !loading) {
    loading = true;
    problem = '';
    try {
      // 描くプログラムは、初めて開いたときに読み込む。
      const { createBug } = await import('./captured-bug.js?v=ui3-3');
      bug = createBug(canvas, text => { problem = text; describe(); wake(); });
      bug.point(pointer.angle);
    } catch (error) {
      problem = '表示できませんでした。アプリを開き直してください。（' + error.message + '）';
      describe();
    }
    loading = false;
  }
  if (screen.open) bug?.start();
}
for (const button of document.querySelectorAll('[data-open-bug]')) button.addEventListener('click', open);
byId('bug-close').addEventListener('click', () => screen.close());
screen.addEventListener('close', () => {
  clearTimeout(quiet);
  bug?.stop();
});
screen.addEventListener('pointerdown', wake);
screen.addEventListener('focusin', wake);
new ResizeObserver(() => bug?.resize()).observe(canvas);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) bug?.stop();
  else if (screen.open) bug?.start();
});
show();
