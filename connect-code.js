// 本体とつなぐための接続コード（MQTT のパスワード）。この iPhone のブラウザーの中だけに保存する。
// 画面・ログ・URL・書き出しファイルには出さない。公開するファイルにも書かない。
const KEY = 'planetes-connect-code-v1';

export function loadCode() {
  try { return localStorage.getItem(KEY) || null; } catch { return null; }
}

export function saveCode(code) {
  try {
    localStorage.setItem(KEY, code);
    return localStorage.getItem(KEY) === code;
  } catch { return false; }
}

export function clearCode() {
  try {
    localStorage.removeItem(KEY);
    return localStorage.getItem(KEY) === null;
  } catch { return false; }
}

// コピーしたときに混ざる前後の空白・改行だけを取り除く。
export const cleanCode = text => String(text ?? '').trim();

// 切れたときに自動でつなぎ直すまでの時間（ミリ秒）。使い切ったら null（ボタンで再開する）。
const RETRY_MS = [2000, 5000, 10000, 20000, 30000];
export const retryDelay = attempt => RETRY_MS[attempt] ?? null;
