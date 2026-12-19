import { closeSheet } from './sheet.js?v=ui1-8-full1';
import { openTab, openSub } from './tabs.js?v=ui3-5';

const byId = id => document.getElementById(id);

// コンパスの目的地名を押すと、スポットの画面へ移る。
byId('open-spots').addEventListener('click', () => openTab('spots'));

// 接続コードの入力画面は、外側を押しても閉じる。
const connect = byId('connect-dialog');
connect.addEventListener('cancel', event => {
  event.preventDefault();
  closeSheet(connect);
});
let outsideDown = false;
const outside = event => {
  const rect = connect.getBoundingClientRect();
  return event.target === connect && (event.clientX < rect.left || event.clientX > rect.right ||
    event.clientY < rect.top || event.clientY > rect.bottom);
};
connect.addEventListener('pointerdown', event => { outsideDown = outside(event); });
connect.addEventListener('click', event => {
  if (outsideDown && outside(event)) closeSheet(connect);
  outsideDown = false;
});

// 開発者モード：バージョンを3秒長押しすると開く（連打は画面が拡大されて押しにくいため）。
const developerHoldMs = 3000;
const version = byId('app-version');
const versionLabel = byId('version-label');
const versionText = versionLabel.textContent;
let holdTimer = null;
let holdStart;
function cancelHold() {
  clearTimeout(holdTimer);
  holdTimer = null;
  versionLabel.textContent = versionText;
}
version.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  cancelHold();
  holdStart = { x: event.clientX, y: event.clientY };
  versionLabel.textContent = 'そのまま長押し…';
  holdTimer = setTimeout(() => {
    cancelHold();
    openSub('developer');
  }, developerHoldMs);
});
version.addEventListener('pointermove', event => {
  if (holdTimer !== null && Math.hypot(event.clientX - holdStart.x, event.clientY - holdStart.y) > 12) cancelHold();
});
for (const type of ['pointerup', 'pointercancel', 'pointerleave']) version.addEventListener(type, cancelHold);
// iPhone の長押し（文字の選択・拡大鏡・メニュー）に取られないよう、押した時点で標準の動作を止める。
version.addEventListener('touchstart', event => event.preventDefault(), { passive: false });
version.addEventListener('contextmenu', event => event.preventDefault());
version.addEventListener('selectstart', event => event.preventDefault());
// 開発者モードを離れたら、検証用の手動補正は自動に戻す。
let developerOpen = false;
window.addEventListener('planetes:page', event => {
  const open = event.detail.sub === 'developer';
  if (developerOpen && !open) {
    const mode = byId('correction-mode');
    mode.value = 'auto';
    mode.dispatchEvent(new Event('change'));
  }
  developerOpen = open;
});

let errors = [];
function recordError(message) {
  errors = [...errors.slice(-7), String(message).slice(0, 400)];
  byId('app-errors').textContent = errors.join('\n');
}
window.addEventListener('error', event => recordError(event.message || 'ファイルの読み込みエラー'));
window.addEventListener('unhandledrejection', event => recordError(event.reason?.message ?? event.reason));

const svg = byId('compass-dial');
function draw(tag, attributes, value) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, attribute] of Object.entries(attributes)) node.setAttribute(name, attribute);
  if (value !== undefined) node.textContent = value;
  svg.append(node);
}
function point(degrees, radius) {
  const radians = degrees * Math.PI / 180;
  return [180 + Math.sin(radians) * radius, 180 - Math.cos(radians) * radius];
}
for (let angle = 0; angle < 360; angle += 2) {
  const major = angle % 30 === 0;
  const [x1, y1] = point(angle, major ? 114 : angle % 10 === 0 ? 118 : 121);
  const [x2, y2] = point(angle, 134);
  draw('line', { x1, y1, x2, y2, 'stroke-width': major ? 1.8 : 0.75 });
  if (major) {
    // 数字は輪の外周（134）から離し、間に目的地の三角形（138〜147）が入るようにする。
    const [x, y] = point(angle, 163);
    draw('text', { x, y, 'font-size': 13 }, angle);
  }
}
for (const [angle, text] of [[0,'N'], [90,'E'], [180,'S'], [270,'W']]) {
  const [x, y] = point(angle, 87);
  draw('text', { x, y, 'font-size': 24, class: 'dial-' + text.toLowerCase() }, text);
}

