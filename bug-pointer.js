// コンパスの角度を、Captured Bug に渡す向きに整える。
// ・センサーの細かい揺れで動き続けないように、3° 以上ずれたときだけ向け直す（着いたら止まる）。
// ・方位が一瞬とぎれても、1.5 秒は向きを保つ。
export const DEAD_ZONE = 3;
export const HOLD_MS = 1500;

export function createPointer(onChange) {
  let angle = null;
  let timer = null;
  const set = value => { angle = value; onChange(value); };
  return {
    get angle() { return angle; },
    update(value) {
      if (!Number.isFinite(value)) {
        if (angle !== null && timer === null) timer = setTimeout(() => { timer = null; set(null); }, HOLD_MS);
        return;
      }
      clearTimeout(timer);
      timer = null;
      const turn = angle === null ? Infinity : Math.abs(((value - angle) % 360 + 540) % 360 - 180);
      if (turn >= DEAD_ZONE) set(value);
    },
  };
}
