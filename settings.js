// 設定の一覧と各項目（センサーの状態、接続コードの削除の確認、アイコンの写真）。
const byId = id => document.getElementById(id);

// ---- 位置情報とセンサー ----
const gps = byId('gps-state');
const heading = byId('heading-state');
const summary = byId('sensor-state');
const resume = byId('resume-sensors');
const bad = text => text === '停止中' || text === '使えません';
function showSensors() {
  const stopped = [gps, heading].filter(element => bad(element.textContent));
  for (const element of [gps, heading]) element.dataset.error = String(bad(element.textContent));
  const text = stopped.length ? '停止中' : [gps, heading].every(element => element.textContent === '動作中') ? '動作中' : '準備中';
  if (summary.textContent !== text) summary.textContent = text;
  summary.dataset.error = String(stopped.length > 0);
  resume.hidden = !stopped.length;
  byId('sensor-help').hidden = !stopped.length;
}
new MutationObserver(showSensors).observe(gps, { childList: true, characterData: true, subtree: true });
new MutationObserver(showSensors).observe(heading, { childList: true, characterData: true, subtree: true });
resume.addEventListener('click', () => {
  // 方位センサーの許可は、このタップの中で求める必要がある。
  if (bad(heading.textContent)) byId('start-heading').click();
  if (bad(gps.textContent)) byId('watch').click();
});
showSensors();

// ---- 接続コードの削除 ----
const ask = byId('forget-ask');
const confirmBox = byId('forget-confirm');
const closeConfirm = () => { confirmBox.hidden = true; };
ask.addEventListener('click', () => { confirmBox.hidden = false; byId('forget-cancel').focus({ preventScroll: true }); });
byId('forget-cancel').addEventListener('click', () => { closeConfirm(); ask.focus({ preventScroll: true }); });
byId('connect-forget').addEventListener('click', closeConfirm);
window.addEventListener('planetes:page', closeConfirm);

// ---- アイコンの写真 ----
// 選んだ写真は小さく切り抜き、この iPhone の中だけに保存する。どこにも送らない。
const PHOTO_KEY = 'planetes-profile-photo-v1';
const faces = [...document.querySelectorAll('.avatar')];
const file = byId('profile-photo');
const reset = byId('profile-reset');
const note = byId('profile-note');
const person = faces.map(face => [...face.childNodes]);
function showPhoto(data) {
  faces.forEach((face, i) => {
    if (!data) return face.replaceChildren(...person[i]);
    const image = new Image();
    image.alt = '';
    image.src = data;
    face.replaceChildren(image);
  });
  reset.hidden = !data;
}
try {
  const saved = localStorage.getItem(PHOTO_KEY);
  if (saved?.startsWith('data:image/jpeg;base64,')) showPhoto(saved);
} catch { /* 保存領域を使えないときは標準のアイコン */ }
file.addEventListener('change', async () => {
  const chosen = file.files[0];
  file.value = '';
  if (!chosen) return;
  note.textContent = '';
  let data;
  try {
    const bitmap = await createImageBitmap(chosen);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 256, 256);
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
    bitmap.close?.();
    data = canvas.toDataURL('image/jpeg', 0.85);
  } catch {
    note.textContent = 'この写真は読み込めませんでした。別の写真で試してください。';
    return;
  }
  showPhoto(data);
  try { localStorage.setItem(PHOTO_KEY, data); } catch { note.textContent = '写真を保存できませんでした。次に開くと元のアイコンに戻ります。'; }
});
reset.addEventListener('click', () => {
  try { localStorage.removeItem(PHOTO_KEY); } catch { /* 画面だけ戻す */ }
  note.textContent = '';
  showPhoto(null);
});
