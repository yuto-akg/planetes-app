import { beginCompass } from './compass-ui.js?v=ui2-5';

const splash = document.getElementById('startup');
const main = document.querySelector('main');
const light = splash.querySelector('.startup-light');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const duration = 4000;
const revealDuration = 650;
const startAngle = -35 * Math.PI / 180;
let frame;
let entered = false;
let origin;

function complete() {
  cancelAnimationFrame(frame);
  splash.classList.add('startup-ready');
  light.style.removeProperty('transform');
}

function sweep(now) {
  origin ??= now;
  const elapsed = now - origin;
  if (elapsed >= duration + revealDuration) {
    complete();
    return;
  }
  const progress = Math.min(1, elapsed / duration);
  const reveal = Math.max(0, (elapsed - duration) / revealDuration);
  if (elapsed >= duration) splash.classList.add('startup-reveal');
  const angle = startAngle + 2 * Math.PI * progress;
  light.style.opacity = String(Math.min(1, elapsed / 180) * Math.max(0, 1 - reveal * 3));
  light.style.transform = 'rotate(' + angle + 'rad)';
  frame = requestAnimationFrame(sweep);
}

splash.addEventListener('click', () => {
  if (entered) return;
  entered = true;
  // Safari の許可は、このタップの同期処理で開始する。
  // 位置情報の許可は、方位センサーの許可に答えたあとに続けて求める（2つの画面を重ねない）。
  beginCompass().finally(() => window.dispatchEvent(new Event('planetes:start')));
  // 登録した内容を自動で消さないよう、ブラウザーに頼む（対応していなければ何もしない）。
  navigator.storage?.persist?.().catch(() => {});
  cancelAnimationFrame(frame);
  splash.classList.add('startup-exit');
  const finish = () => {
    splash.hidden = true;
    main.inert = false;
  };
  if (motion.matches) finish();
  else setTimeout(finish, 380);
});
motion.addEventListener('change', () => { if (motion.matches && !entered) complete(); });
if (motion.matches) complete();
else frame = requestAnimationFrame(sweep);


