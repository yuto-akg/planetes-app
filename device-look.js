// デバイス画面の CG と色の選択。見た目だけで、針の動きや通信には関係しない。
// 画像は、サイトと同じ 3D モデルから書き出したもの（mark1/）。止まっているときは1枚絵、回るときは30コマ。
const KEY = 'planetes-device-look-v1';
const NAMES = { black: ['黒', 'Black'], white: ['白', 'White'] };
const FRAMES = 30;
const CELL = [460, 408];
const images = {};
const canvases = [...document.querySelectorAll('.device-unit')];
const kinds = [...document.querySelectorAll('.device-kind')];
const buttons = [...document.querySelectorAll('[data-color]')];
const stage = document.getElementById('device-stage');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (NAMES[saved?.body] && NAMES[saved?.dial]) return { body: saved.body, dial: saved.dial };
  } catch { /* 読めないときは標準の色 */ }
  return { body: 'black', dial: 'black' };
}
const look = load();
const key = () => look.body + '-' + look.dial;
const wrap = value => ((value % FRAMES) + FRAMES) % FRAMES;
let shown = key();
let frame = 0;
let turning = 0;

function picture(name) {
  if (!images[name]) {
    images[name] = new Image();
    images[name].onload = paint;
    images[name].src = './mark1/' + name + '.webp?v=ui3-4';
  }
  return images[name];
}

function paint() {
  const step = wrap(Math.round(frame));
  const moving = step !== 0 || turning !== 0;
  const spin = moving ? picture(shown + '-spin') : null;
  const useSpin = moving && spin.complete && spin.naturalWidth > 0;
  const image = useSpin ? spin : picture(shown);
  if (!image.complete || !image.naturalWidth) return;
  for (const canvas of canvases) {
    if (!canvas.getClientRects().length) continue;
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (useSpin) context.drawImage(image, step % 6 * CELL[0], Math.floor(step / 6) * CELL[1], ...CELL, 0, 0, canvas.width, canvas.height);
    else context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }
}

function describe() {
  const text = NAMES[look.body][1] + ' / ' + NAMES[look.dial][1];
  for (const element of kinds) element.textContent = text;
  for (const button of buttons) {
    const [part, color] = button.dataset.color.split(':');
    button.setAttribute('aria-pressed', String(look[part] === color));
  }
  document.getElementById('body-color').textContent = NAMES[look.body][0];
  document.getElementById('dial-color').textContent = NAMES[look.dial][0];
}

// 色の入れ替え：サイトと同じく、速く1回転して真ん中で色を変える。
function recolor(part, color) {
  if (look[part] === color) return;
  look[part] = color;
  try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* 保存できなくても、開いている間は使える */ }
  describe();
  cancelAnimationFrame(turning);
  turning = 0;
  picture(key());
  picture(key() + '-spin');
  if (reducedMotion.matches) {
    shown = key();
    frame = 0;
    paint();
    return;
  }
  const from = wrap(frame);
  const distance = from ? FRAMES * 2 - from : FRAMES;
  const began = performance.now();
  const tick = now => {
    const t = Math.max(0, Math.min(1, (now - began) / 750));
    frame = from + distance * t * t * (3 - 2 * t);
    if (t > 0.5) shown = key();
    if (t < 1) turning = requestAnimationFrame(tick);
    else {
      turning = 0;
      frame = 0;
    }
    paint();
  };
  turning = requestAnimationFrame(tick);
}
for (const button of buttons) button.addEventListener('click', () => recolor(...button.dataset.color.split(':')));

// 横になぞると回る。離すと正面へ戻る。
let drag = null;
let returning = 0;
stage.addEventListener('pointerdown', event => {
  if (!event.isPrimary || turning) return;
  cancelAnimationFrame(returning);
  drag = { id: event.pointerId, x: event.clientX, frame };
  stage.setPointerCapture(event.pointerId);
});
stage.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId || turning) return;
  frame = drag.frame + (event.clientX - drag.x) / 9;
  paint();
});
for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, event => {
  if (drag?.id !== event.pointerId) return;
  drag = null;
  const from = wrap(frame);
  const to = from > FRAMES / 2 ? FRAMES : 0;
  const began = performance.now();
  const back = now => {
    if (drag || turning) return;
    const t = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (now - began) / 450));
    frame = t < 1 ? from + (to - from) * (1 - (1 - t) ** 3) : 0;
    paint();
    if (t < 1) returning = requestAnimationFrame(back);
  };
  returning = requestAnimationFrame(back);
});

// 画像は、デバイス画面を開いたときに初めて読み込む。
window.addEventListener('planetes:page', event => {
  if (event.detail.page !== 'device') return;
  paint();
  if (event.detail.sub === 'look') for (const body of ['black', 'white']) for (const dial of ['black', 'white']) picture(body + '-' + dial + '-spin');
});
describe();
