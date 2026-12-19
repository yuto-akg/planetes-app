// ホーム画面から開いたアプリでは、iPhone が画面の高さを時計の帯のぶん短く伝えるため、下に余りが出る。
// 時計の裏まで描けているとき（上の安全域が 0 より大きい）だけ、本当の画面の高さを使う。
const root = document.documentElement;
const probe = document.createElement('div');
probe.className = 'safe-top';
document.body.append(probe);

export const safeTop = () => probe.offsetHeight;

function fit() {
  const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const full = Math.max(screen.width, screen.height);
  const portrait = innerHeight > innerWidth;
  // 足りないのが時計の帯くらいのときだけ直す（文字の入力中など、ほかの理由で短いときは触らない）
  const short = full - innerHeight;
  if (installed && portrait && safeTop() > 0 && short > 0 && short <= safeTop() + 2) root.style.setProperty('--app-height', full + 'px');
  else if (!portrait || !installed) root.style.removeProperty('--app-height');
}
addEventListener('resize', fit);
addEventListener('pageshow', fit);
fit();
