// Captured Bug：磁性流体と砂鉄が、目的地の側の画面のふちへ引かれる「画面の中のデバイス」。
// 見た目は PLANETES_Preview の UI案34 と同じ（2026-12-19 に決定）。ここでは描くだけで、方位は device-choice.js から受け取る。
//
// 長さの単位：画面の短い辺の半分が 1 / SIZE。SIZE を小さくすると、形の比率を変えずに全体が小さくなる。
const SIZE = 0.95;
const CORNER = 0.16; // 画面の角の丸み
// 決めた割合（2026-12-19）：砂嵐の広がり280・濃さ60・山の高さ100・粘り気20・ばらけ40
const SPREAD = 2.8;
const DUST = 0.6;
const STICKY = 0.2;
const LOOSE = 0.4;

const TAU = Math.PI * 2;
const GRAINS = 5200; // 液体の粒（先頭の WET 個）と砂鉄
const WET = 1500;
const STRIDE = 7; // x, y, 角度, 長さ, 濃さ, 色, 液体の量
const SAND = 46000; // 砂嵐の粒の上限
const GUST = 128; // 風の地図の大きさ
const STEP = 0.0125;

const NOISE = `
float h1(vec2 p) { vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float n1(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }`;
const CORNERED = `
float wall(vec2 p) { vec2 j = float(${CORNER}) - (H - abs(p)); return float(${CORNER}) - length(max(j, 0.)) - min(max(j.x, j.y), 0.); }`;
const FULL = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';

// 液体の濃さを集める
const WET_VS = 'attribute vec4 p; attribute vec3 q; uniform vec2 A; uniform float K; varying float d; void main() { gl_Position = vec4(p.xy * A, 0., 1.); gl_PointSize = 25.; d = q.z * K; }';
const WET_FS = 'precision highp float; varying float d; void main() { vec2 c = gl_PointCoord * 2. - 1.; float f = max(0., 1. - dot(c, c)); gl_FragColor = vec4(f * f * .0235 * d); }';

// 磁性流体の粘り気：うしろに引きのばされ、表面張力で細くなり、くびれて切れる。S 前の糸、J 今の液体
const STRING_FS = `precision highp float; varying vec2 uv; uniform sampler2D S, J; uniform vec2 A, N, P; uniform float dt, V, F, L; ${NOISE}
void main() {
  vec2 q = uv - N * mix(.95, .42, V) * dt * A * .5, p = (uv * 2. - 1.) / A;
  float ok = step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.);
  vec2 o = texture2D(S, q).rg * ok; float k = o.r;
  float l = texture2D(S, q + vec2(P.x, 0.)).r + texture2D(S, q - vec2(P.x, 0.)).r + texture2D(S, q + vec2(0., P.y)).r + texture2D(S, q - vec2(0., P.y)).r - 4. * k;
  float s = min(1.5, dt * 120.), age = o.g + dt / mix(.34, 1.15, V);
  vec2 w = vec2(dot(p, N), dot(p, vec2(-N.y, N.x)));
  float tear = n1(vec2(w.x * 3.2, w.y * 26.)) * .86 + n1(p * 15.) * .14;
  float a = .46 + age * .42 + (.5 - tear) * 1.3 * min(1., .3 + age * 1.5);
  k = clamp(k + s * (.16 * l + .62 * k * (1. - k) * (k - a)) - dt * .9 * smoothstep(.8, 1.6, age), 0., 1.);
  vec2 b = N * A * .5; float raw = texture2D(J, uv).r;
  for (int i = 1; i < 12; i++) { float h = float(i) / 11.; raw = max(raw, texture2D(J, uv + b * L * h).r * (1. - .25 * h)); }
  float d = mix(smoothstep(.44, .58, texture2D(J, uv).r), smoothstep(.0, .22, raw - mix(2.0, 1.15, V)), F);
  k -= dt * 8. * (1. - F) * (1. - d); // 着いたあとは、山の外に糸を残さない
  gl_FragColor = vec4(max(k, d), mix(min(age, 4.), mix(.75, 0., F), d), 0., 1.);
}`;

// 背景と体。液体・糸・山を1枚の面として描くので、飛んでいる間も着いたあとも質感が同じ
const BODY_FS = `precision highp float; varying vec2 uv; uniform sampler2D I, S, Z; uniform vec2 A, H, O; uniform float U, W; ${NOISE}
const vec3 SUN = vec3(-.45, .62, .64);
float q(vec2 o) { return texture2D(I, uv + o * A * .5).r; }
float k(vec2 o) { return U > .5 ? texture2D(S, uv + o * A * .5).r : 0.; }
float tall(vec2 o) {
  float h = .016, a = log(1. + q(o)) * .62, b = (k(o) * 2. + k(o + vec2(h, 0.)) + k(o - vec2(h, 0.)) + k(o + vec2(0., h)) + k(o - vec2(0., h))) / 6. * .55;
  float s = clamp(.5 + (a - b) * 2.5, 0., 1.); return mix(b, a, s) + s * (1. - s) * .2;
}
float fb3(vec2 p) { return (n1(p) * .5 + n1(p * 2.03 + 5.3) * .27 + n1(p * 4.1 + 11.) * .15) / .92; }
// 質感「粒まぜ」：光る鉄粉の粒と、光を吸う煤の粒が半々
vec3 skin(vec3 n, vec2 p) {
  vec4 c = vec4(0.);
  for (int i = 0; i < 2; i++) {
    float Q = float(i); vec2 g = mat2(.8, .6, -.6, .8) * p * (95. + 48. * Q) + Q * 13., cell = floor(g) + Q * 31., j = vec2(h1(cell), h1(cell + 19.7));
    float a = j.x * 6.283; vec2 o = fract(g) - .5 - (j - .5) * .55;
    o = vec2(dot(o, vec2(cos(a), sin(a))), dot(o, vec2(-sin(a), cos(a))) * (1.3 + j.y));
    float l = max(dot(normalize(n + vec3(j - .5, 0.) * 1.7 + vec3(o * .9, 0.)), SUN), 0.);
    c = mix(c, vec4(l, j, 1.), smoothstep(.42, .28, length(o)));
  }
  vec3 iron = mix(vec3(.022, .021, .020), vec3(.27, .255, .24) * (.12 + c.x * c.x * 1.5) + vec3(1., .97, .90) * pow(c.x, 22.) * step(.5, c.z), c.w);
  float w = fb3(p * 46.), v = fb3(p * 11. + w * 1.5);
  vec3 soot = vec3(.034, .031, .030) + vec3(.105, .098, .092) * smoothstep(.35, .75, w) * v * (.5 + .8 * max(dot(n, SUN), 0.));
  return mix(soot, iron, c.w * step(.5, c.y));
}
void main() {
  vec2 p = (uv * 2. - 1.) / A, z = (H - abs(p)) * float(${SIZE}), c = p - O;
  float far = 1. - smoothstep(-.25, 1., z.x) * smoothstep(-.25, 1., z.y);
  vec3 col = mix(vec3(.988, .994, 1.), vec3(.818, .824, .834), smoothstep(.3, 1., far)) + (h1(floor(p * 420.)) - .5) * .006;
  float d = q(vec2(0.)), g0 = k(vec2(0.)), edge = (n1(c * 90.) - .5) * .55;
  float body = max(smoothstep(.40, .56, d + edge), smoothstep(.40, .58, g0 + edge * .6 * g0));
  col *= 1. - .30 * max(smoothstep(.1, .8, q(vec2(-.014, .026))), smoothstep(.1, .8, k(vec2(-.012, .022))));
  if (W > .5) { vec4 dust = texture2D(Z, uv * .5); col = col * (1. - dust.a) + dust.rgb; }
  if (body > 0.) {
    float e = .010; vec2 g = vec2(tall(vec2(e, 0.)) - tall(vec2(-e, 0.)), tall(vec2(0., e)) - tall(vec2(0., -e))) / (2. * e);
    col = mix(col, skin(normalize(vec3(-g * .13, 1.)), c), body);
  }
  gl_FragColor = vec4(col, 1.);
}`;

// 砂鉄の1本ずつ：丸い棒として光を当てる
const BAR_VS = 'attribute vec4 p; attribute vec3 q; uniform float S; uniform vec2 A; varying vec4 v; varying vec2 d, at; void main() { at = p.xy; gl_Position = vec4(p.xy * A, 0., 1.); float s = p.w * 2. + 3.; gl_PointSize = s * S; v = vec4(cos(p.z), sin(p.z), p.w, s); d = q.xy; }';
const BAR_FS = `precision highp float; varying vec4 v; varying vec2 d, at; uniform sampler2D I; uniform vec2 A;
void main() {
  vec2 c = (gl_PointCoord - .5) * v.w; c.y = -c.y; vec2 t = v.xy, o = vec2(-v.y, v.x); float u = dot(c, t), w = dot(c, o);
  bool dark = fract(d.y * 37.3) < .5;
  float a = dark ? exp(-u * u / (v.z * v.z * .42) - w * w * .62) * .88 : smoothstep(v.z, v.z * .4, abs(u)) * smoothstep(1.85, .65, abs(w));
  a *= d.x * (1. - .62 * smoothstep(.5, 1.5, texture2D(I, at * A * .5 + .5).r)); if (a < .004) discard;
  float k = clamp(w / 1.55, -1., 1.); vec3 n = normalize(vec3(o * k * .95 + t * (u / v.z) * .45, sqrt(max(.05, 1. - k * k * .9))));
  float l = max(dot(n, vec3(-.45, .62, .64)), 0.);
  vec3 col = dark ? vec3(.045, .041, .039) + .10 * d.y * d.y : mix(vec3(.05, .048, .046), vec3(.34, .33, .32), d.y * d.y) * (.35 + l) + vec3(1., .97, .9) * pow(l, 14.) * step(.55, fract(d.y * 91.7)) * .8;
  gl_FragColor = vec4(col * a, a);
}`;

// 砂嵐。D=1 は砂ぼこり（ぼんやり）、D=0 は1粒ずつ
const SAND_VS = `attribute vec4 p; attribute vec2 q; uniform vec2 A; uniform float S, D; varying vec3 v; varying vec2 w;
float r1(float n) { return fract(sin(n * 91.7) * 4375.5); }
void main() {
  float c = r1(p.z + 3.); w = p.xy + q * float(${SPREAD}); gl_Position = vec4(w * A, 0., 1.);
  if ((D > .5 ? step(.94, c) : step(r1(p.z), float(${0.1 + 0.9 * DUST}))) < .5) gl_Position = vec4(9., 9., 0., 1.);
  gl_PointSize = D > .5 ? S * (110. + 120. * p.z) * float(${1 + 0.22 * (SPREAD - 1)}) : max(1., S * (1.05 + .95 * p.z * p.z)); v = vec3(p.w, c, D);
}`;
const SAND_FS = `precision highp float; varying vec3 v; varying vec2 w; uniform vec2 H; ${CORNERED}
void main() {
  vec2 c = gl_PointCoord * 2. - 1.; float r = dot(c, c);
  float a = v.z > .5 ? pow(max(0., 1. - r), 2.) * .030 * float(${DUST}) : smoothstep(1.2, .5, r) * float(${0.34 + 0.5 * DUST});
  vec3 col = v.z > .5 ? vec3(.30, .295, .29) : mix(vec3(.06), vec3(.46, .45, .435), v.y * v.y);
  a *= v.x * smoothstep(-.002, .006, wall(w)); gl_FragColor = vec4(col * a, a);
}`;

const floats = length => new Float32Array(length);
const bell = u => Math.exp(-4.6 * u * u) * (1 - u * u * u * u); // 山の形。端までなだらかに下がる
const hill = u => Math.pow(Math.max(0, 1 - u * u), 1.2);

// くり返せる風の地図（渦だけで、湧き出しがない）
function makeGust() {
  const gust = floats(GUST * GUST * 2);
  const waves = [];
  for (let i = 0; i < 46; i++) {
    const k = 1 + Math.floor(Math.random() ** 1.6 * 11), a = Math.random() * TAU;
    const kx = Math.round(k * Math.cos(a)), ky = Math.round(k * Math.sin(a)), length = Math.hypot(kx, ky);
    if (length) waves.push([kx, ky, Math.random() * TAU, 1 / length ** 1.75]);
  }
  let sum = 0;
  for (let y = 0; y < GUST; y++) for (let x = 0; x < GUST; x++) {
    let u = 0, v = 0;
    for (const [kx, ky, o, a] of waves) {
      const c = Math.cos((kx * x + ky * y) / GUST * TAU + o) * a;
      u += c * ky; v -= c * kx;
    }
    const j = (y * GUST + x) * 2;
    gust[j] = u; gust[j + 1] = v; sum += u * u + v * v;
  }
  const f = 1 / Math.sqrt(sum / GUST / GUST);
  return gust.map(value => value * f);
}

// 上と下へ向かうときは山を大きくして、時計の帯や下のタブに隠れないようにする。
// tallTop：上のふちが iPhone の時計の帯に隠れるときは true
export function createBug(canvas, onProblem, tallTop = () => false) {
  const gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) throw new Error('このブラウザでは表示できません（WebGL が使えません）。');

  // ── 画面の形 ──
  let raised = false, HX = 1, HY = 1, AX = 1, AY = 1, scale = 1, FW = 0, FH = 0;
  const hit = [0, 0, 0, 0, 0]; // 一番近い壁までの距離、内側の向き、壁の上の場所
  function wallAt(x, y) {
    const qx = Math.abs(x) - HX + CORNER, qy = Math.abs(y) - HY + CORNER, ax = x < 0 ? 1 : -1, ay = y < 0 ? 1 : -1;
    if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy); hit[0] = CORNER - l; hit[1] = ax * qx / l; hit[2] = ay * qy / l; }
    else if (qx > qy) { hit[0] = CORNER - qx; hit[1] = ax; hit[2] = 0; }
    else { hit[0] = CORNER - qy; hit[1] = 0; hit[2] = ay; }
  }
  // 壁にそった道のり：上の真ん中から時計回り。角もつづけて回り込む。
  const ARC = CORNER * Math.PI / 2;
  const BLEND = .5; // 角の手前から少しずつ向きを変え、高い山どうしが角でぶつからないようにする
  let base = 0; // 目的地の側の壁の場所
  function contact(n) {
    let lo = 0, hi = 8;
    for (let i = 0; i < 24; i++) { const c = (lo + hi) / 2; wallAt(n[0] * c, n[1] * c); if (hit[0] > 0) lo = c; else hi = c; }
    const x = Math.abs(n[0] * lo), y = Math.abs(n[1] * lo), a = HX - CORNER, b = HY - CORNER, quarter = a + ARC + b;
    const t = x <= a ? x : y <= b ? a + ARC + b - y : a + CORNER * Math.atan2(x - a, y - b);
    base = n[0] >= 0 ? (n[1] >= 0 ? t : 2 * quarter - t) : (n[1] < 0 ? 2 * quarter + t : 4 * quarter - t);
  }
  function onWall(off, h) {
    const a = HX - CORNER, b = HY - CORNER, quarter = a + ARC + b, s = (base + off + 8 * quarter) % (4 * quarter);
    const side = Math.floor(s / quarter), t = side % 2 ? quarter - (s - side * quarter) : s - side * quarter, sx = side < 2 ? 1 : -1, sy = side === 0 || side === 3 ? 1 : -1;
    let x, y;
    if (t < a) { x = t; y = HY; }
    else if (t > a + ARC) { x = HX; y = quarter - t; }
    else { const turn = (t - a) / CORNER; x = a + CORNER * Math.sin(turn); y = b + CORNER * Math.cos(turn); }
    const lean = Math.min(1, Math.max(0, (t - a + BLEND) / (ARC + 2 * BLEND))) * Math.PI / 2;
    hit[1] = -sx * Math.sin(lean); hit[2] = -sy * Math.cos(lean);
    hit[3] = sx * x + hit[1] * h; hit[4] = sy * y + hit[2] * h;
  }

  // ── 粒の動き ──
  // 目的地の側の壁に「磁石」があり、粒はそれぞれまっすぐ引かれる。真反対へは、ふちを回らず画面の中を突っ切る。
  const X = floats(GRAINS), Y = floats(GRAINS), U = floats(GRAINS), V = floats(GRAINS), out = floats(GRAINS * STRIDE);
  const A = floats(GRAINS), B = floats(GRAINS), C = floats(GRAINS), PU = floats(GRAINS), PV = floats(GRAINS);
  const seats = floats(GRAINS * 6); // 向きが変わらない間は、砂鉄の行き先を計算し直さない
  let seatKey = '', clock = 0, aim = 0, split = 0, flip = 1, jumps = 0, last = [0, 1], azimuth = 0, found = false;
  for (let i = 0; i < GRAINS; i++) {
    A[i] = Math.random(); B[i] = Math.random(); C[i] = Math.random();
    do { PU[i] = Math.random() * 2 - 1; PV[i] = Math.random(); } while (PV[i] > hill(PU[i]));
    const r = Math.sqrt(Math.random()) * .21, w = Math.random() * TAU;
    X[i] = r * Math.cos(w); Y[i] = r * Math.sin(w);
  }
  const tooth = u => 1 + .16 * (Math.pow(Math.abs(Math.cos(u * 10.5 + .345)), 5) * 2 - .6) * (1 - .5 * u * u);
  let grow = 0, wide = 0, tall = 0; // grow：上向き・下向きのときの大きさ（0〜1）
  function step(dt) {
    clock += dt;
    const n = [Math.sin(azimuth), Math.cos(azimuth)], t = clock;
    aim += ((found ? 1 : 0) - aim) * (1 - Math.exp(-dt * 4));
    const up = !found ? 0 : Math.max(0, Math.abs(n[1]) * 2 - 1) * (n[1] < 0 ? .85 : raised ? 1 : .5);
    grow += (up - grow) * (1 - Math.exp(-dt * 5));
    if (Math.abs(up - grow) < .002) grow = up;
    wide = (.36 + .26 * LOOSE) * (1 + .3 * grow); tall = .2 * (1 + 1.4 * grow);
    contact(n);
    const turn = Math.hypot(n[0] - last[0], n[1] - last[1]);
    if (turn > .5) { if (n[0] * last[0] + n[1] * last[1] < 0) flip = -flip; jumps++; split = Math.min(1, turn * .6); }
    last = n;
    split *= Math.exp(-dt * 1.7);
    const drag = Math.exp(-dt * 9), lean = Math.atan2(n[1], n[0]);
    const key = aim > .998 ? [azimuth, HX, HY, flip, grow].join() : '', still = key !== '' && key === seatKey;
    seatKey = key;
    for (let i = 0; i < GRAINS; i++) {
      const a = A[i], b = B[i], c = C[i], wet = i < WET, o = i * STRIDE, seat = i * 6;
      let x = X[i], y = Y[i], gx, gy, k, flow, len = 3, alpha = 1, face = null;
      if (still && !wet) {
        gx = seats[seat]; gy = seats[seat + 1]; face = seats[seat + 2]; k = seats[seat + 3]; len = seats[seat + 4]; alpha = seats[seat + 5]; flow = .2 + 4 * split;
      } else {
        const u = PU[i], v = PV[i];
        let off, h;
        if (wet) { // 液体：壁にそって薄く広がり、真ん中だけ盛り上がる
          const film = i % 7 === 0, part = v / Math.max(.02, hill(u));
          off = flip * u * wide * (film ? 2.3 : 1.55) * (1 - .45 * split);
          h = film ? part * (.022 * (1 - u * u) + tall * .5 * bell(Math.min(1, Math.abs(u) * 1.48))) : part * (bell(u) * tall * 1.18 * tooth(u) + .012) - .018;
          alpha = 0; k = 44 + [26, 4, 40, 12, 52, 0, 30][Math.floor((u + 1) * 3.5)] + 7 * v + 3 * c; flow = .25 + .6 * split;
        } else {
          const kind = i % 10;
          len = 3.4 + 2.2 * c; k = 26 + 80 * b; flow = .2 + 4 * split;
          if (kind < 7) { // 液体の表面に立つ砂鉄
            const j = Math.floor((u + 1) * 34), root = (j + .5) / 34 - 1, l = (.045 + .085 * ((j * 37 % 23) / 23)) * (.7 + .7 * LOOSE) * (.16 + .84 * bell(root));
            off = flip * (root * wide * 1.55 + root * l * a * 1.5 + (b - .5) * .022 * (1.25 - a));
            h = bell(root) * tall * 1.18 * tooth(root) * .85 + l * a; face = lean + Math.PI + flip * root * .9;
          } else if (kind < 9) { // 壁ぞいにこぼれた砂鉄
            const far = Math.pow(a, 1.35), side = b < .5 ? -1 : 1;
            off = side * wide * (.35 + 2 * far);
            h = .008 + c * (bell(Math.min(1, (.35 + 2 * far) / 1.55)) * tall * 1.1 + .05 * (1 - far) * (1 - far));
            face = lean + Math.PI + side * (.5 + .9 * far); alpha = .95 - .5 * far; len *= 1 - .45 * far;
          } else { // まわりに散った砂鉄
            const z = (a + c + v * .5 - 1.25) * 1.3;
            off = z * wide; h = tall * 1.1 * bell(Math.min(1, Math.abs(z) / 1.55)) + .03 + .3 * b * b * b * (.4 + LOOSE);
            face = lean; alpha = .75; len = 3; k = 18 + 30 * c;
          }
        }
        onWall(off, h);
        if (face !== null) face += Math.atan2(-hit[2], -hit[1]) - lean;
        // 目的地が分からない間は、真ん中でゆっくり漂う
        const rest = wet ? Math.sqrt(a) * .21 : .16 + .16 * a;
        gx = hit[3] * aim + (rest * Math.cos(b * TAU) + .12 * Math.sin(t * .5)) * (1 - aim);
        gy = hit[4] * aim + (rest * Math.sin(b * TAU) + .12 * Math.sin(t * .7)) * (1 - aim);
        if (!wet) { seats[seat] = gx; seats[seat + 1] = gy; seats[seat + 2] = face; seats[seat + 3] = k; seats[seat + 4] = len; seats[seat + 5] = alpha; }
      }
      flow *= Math.min(1, Math.max(0, Math.sqrt((gx - x) * (gx - x) + (gy - y) * (gy - y)) - .015) * 7); // ゆらぎは飛んでいる間だけ
      k *= 1 - .78 * split; // 大きく移るときは、目で追える速さにする
      const fx = !flow ? 0 : Math.sin(y * 7 + t * 1.1 + c) + .6 * Math.sin(y * 15 - t * 1.7), fy = !flow ? 0 : Math.sin(x * 7 - t * 1.3 + c * 2) + .6 * Math.sin(x * 16 + t * 1.5);
      U[i] = (U[i] + ((gx - x) * k + fx * flow) * dt) * drag; V[i] = (V[i] + ((gy - y) * k + fy * flow) * dt) * drag;
      x += U[i] * dt * 1.6; y += V[i] * dt * 1.6;
      wallAt(x, y);
      const over = hit[0] - (wet ? -.03 : .015);
      if (over < 0) { x -= hit[1] * over; y -= hit[2] * over; }
      X[i] = x; Y[i] = y;
      const speed = Math.sqrt(U[i] * U[i] + V[i] * V[i]);
      out[o] = x; out[o + 1] = y; out[o + 2] = face === null || speed > .9 ? Math.atan2(V[i], U[i]) : face;
      out[o + 3] = len + Math.min(9, speed * 4); out[o + 4] = alpha; out[o + 5] = c; out[o + 6] = wet ? 1 : 0;
    }
  }

  // ── 砂嵐：飛んでいる粒からこぼれた細かい砂を、1粒ずつ風で流す。元の粒の動きには影響しない ──
  const gust = makeGust();
  const sx = floats(SAND), sy = floats(SAND), sv = floats(SAND), sw = floats(SAND), dx = floats(SAND), dy = floats(SAND), du = floats(SAND), dw = floats(SAND);
  const hard = floats(SAND).map(() => Math.random()), age = floats(SAND).fill(9), span = floats(SAND).fill(1), grains = floats(SAND * 6);
  let next = 0, live = 0, wind = 0, push = 0, energy = 0, calm = 0, axis = [0, 1], latched = 0;
  function blow(dt) {
    let sum = 0;
    for (let i = 0; i < GRAINS; i += 7) sum += Math.hypot(U[i], V[i]);
    push = Math.min(1, sum / (GRAINS / 7) * .9);
    energy += (push - energy) * (1 - Math.exp(-dt * (push > energy ? 14 : 2)));
    if (latched !== jumps) { latched = jumps; axis = last; }
    if (energy < .01 && push < .01) energy = 0;
    calm = energy ? 0 : calm + dt;
    wind += dt;
    let born = push > .03 ? Math.round(Math.min(1150, dt * 60 * 950 * Math.min(1, push * 1.5))) : 0;
    for (let tries = born * 3; born > 0 && tries > 0; tries--) {
      const i = Math.floor(Math.random() * GRAINS), vx = U[i], vy = V[i], v = Math.sqrt(vx * vx + vy * vy);
      if (v < .25 || Math.random() > v) continue;
      const j = next;
      next = (j + 1) % SAND; born--;
      const g = (Math.random() + Math.random() - 1) * (Math.random() < .35 ? .26 : .09), back = Math.random() * dt, keep = .12 + .5 * Math.random() ** 2, side = g * 2.2;
      sx[j] = X[i] - vx * back - vy / v * g; sy[j] = Y[i] - vy * back + vx / v * g;
      sv[j] = vx * keep - vy / v * side; sw[j] = vy * keep + vx / v * side;
      age[j] = 0; span[j] = (.7 + 2.1 * Math.random() ** 1.5) * (1 + .18 * (SPREAD - 1));
      const o = Math.random() * TAU, q = .05 + .34 * Math.sqrt(Math.random());
      dx[j] = dy[j] = 0; du[j] = Math.cos(o) * q; dw[j] = Math.sin(o) * q;
    }
    live = 0;
    const o1 = wind * 5, o2 = wind * 8;
    for (let i = 0; i < SAND; i++) {
      if (age[i] >= span[i]) continue;
      age[i] += dt;
      const t = age[i] / span[i];
      if (t >= 1) continue;
      const x = sx[i] + dx[i], y = sy[i] + dy[i], h = hard[i], rate = dt * (2.2 + 4 * (1 - h)), pull = rate / (1 + rate), small = .13 + .22 * (1 - h);
      const j = ((Math.floor(y * 34 - o2) & 127) * GUST + (Math.floor(x * 34 + o1) & 127)) * 2;
      const k = ((Math.floor(y * 13 + o1 * .4) & 127) * GUST + (Math.floor(x * 13 - o2 * .3) & 127)) * 2;
      sv[i] += (axis[0] * .1 - sv[i]) * pull; sw[i] += (axis[1] * .1 - sw[i]) * pull; sx[i] += sv[i] * dt; sy[i] += sw[i] * dt;
      du[i] += (gust[j] * small + gust[k] * .05 - du[i]) * pull; dw[i] += (gust[j + 1] * small + gust[k + 1] * .05 - dw[i]) * pull;
      dx[i] += du[i] * dt; dy[i] += dw[i] * dt;
      const q = live++ * 6;
      grains[q] = sx[i]; grains[q + 1] = sy[i]; grains[q + 2] = h; grains[q + 3] = Math.min(1, t * 14) * (1 - t) ** 1.3; grains[q + 4] = dx[i]; grains[q + 5] = dy[i];
    }
  }

  // ── 描画 ──
  let P, quad, grainBuffer, sandBuffer, pool, dust, strings, types, fine;
  function program(vs, fs, names) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
    }
    gl.bindAttribLocation(p, 0, 'p');
    gl.bindAttribLocation(p, 1, 'q');
    gl.linkProgram(p);
    const uniforms = { p };
    for (const name of names) uniforms[name] = gl.getUniformLocation(p, name);
    return uniforms;
  }
  function bufferOf(data, usage) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return buffer;
  }
  function plane() {
    const t = gl.createTexture(), f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const name of ['TEXTURE_MIN_FILTER', 'TEXTURE_MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl[name], gl.LINEAR);
    for (const name of ['TEXTURE_WRAP_S', 'TEXTURE_WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl[name], gl.CLAMP_TO_EDGE);
    return { t, f };
  }
  function sizePlane(o) {
    gl.bindTexture(gl.TEXTURE_2D, o.t);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.f);
    for (const type of types) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FW, FH, 0, gl.RGBA, type, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) break;
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  function setup() {
    const half = gl.getExtension('OES_texture_half_float');
    fine = Boolean(half && gl.getExtension('OES_texture_half_float_linear') && gl.getExtension('EXT_color_buffer_half_float'));
    types = fine ? [half.HALF_FLOAT_OES, gl.UNSIGNED_BYTE] : [gl.UNSIGNED_BYTE];
    P = {
      wet: program(WET_VS, WET_FS, ['A', 'K']),
      body: program(FULL, BODY_FS, ['I', 'S', 'Z', 'A', 'H', 'O', 'U', 'W']),
      bar: program(BAR_VS, BAR_FS, ['S', 'A', 'I']),
      sand: program(SAND_VS, SAND_FS, ['A', 'H', 'S', 'D']),
      string: fine ? program(FULL, STRING_FS, ['S', 'J', 'A', 'N', 'P', 'V', 'F', 'L', 'dt']) : null,
    };
    quad = bufferOf(new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    grainBuffer = bufferOf(out.byteLength, gl.DYNAMIC_DRAW);
    sandBuffer = bufferOf(grains.byteLength, gl.DYNAMIC_DRAW);
    pool = plane();
    dust = plane();
    strings = fine ? [plane(), plane()] : [];
    FW = 0;
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    raised = tallTop();
    if (!w || !h) return;
    const dpr = Math.min(2, Math.max(devicePixelRatio || 1, 1), 2600 / Math.max(w, h)), s = Math.min(w, h) * SIZE;
    const width = Math.round(w * dpr), height = Math.round(h * dpr);
    if (FW && canvas.width === width && canvas.height === height) return;
    canvas.width = width; canvas.height = height;
    HX = w / s; HY = h / s; AX = 1 / HX; AY = 1 / HY; scale = s * dpr / 2 / 367.8;
    FW = Math.round(367.8 * HX); FH = Math.round(367.8 * HY);
    for (const o of [pool, dust, ...strings]) sizePlane(o);
    calm = 0;
  }
  const bindTo = (unit, texture) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texture); };
  function cover() {
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.disableVertexAttribArray(1);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function points(buffer, stride, count) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride * 4, 0);
    gl.vertexAttribPointer(1, stride - 4, gl.FLOAT, false, stride * 4, 16);
    gl.drawArrays(gl.POINTS, 0, count);
  }
  function drawSand(size, hazy) {
    const p = P.sand;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.p);
    gl.uniform2f(p.A, AX, AY); gl.uniform2f(p.H, HX, HY); gl.uniform1f(p.S, size); gl.uniform1f(p.D, hazy);
    points(sandBuffer, 6, live);
  }
  function draw(dt) {
    gl.bindBuffer(gl.ARRAY_BUFFER, grainBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, out);
    if (live) { gl.bindBuffer(gl.ARRAY_BUFFER, sandBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, grains.subarray(0, live * 6)); }
    for (const unit of [2, 1, 0]) bindTo(unit, null); // 書き込む先を、前のコマの絵として読まないようにする
    // ① 液体の濃さ
    gl.bindFramebuffer(gl.FRAMEBUFFER, pool.f);
    gl.viewport(0, 0, FW, FH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(P.wet.p);
    gl.uniform2f(P.wet.A, AX, AY); gl.uniform1f(P.wet.K, 1 + 2.6 * grow);
    points(grainBuffer, STRIDE, WET);
    // ② 引きのばされる糸
    if (fine && calm <= 6) {
      let sum = 0, count = 0;
      for (let i = 0; i < WET; i += 9) { const v = U[i] * U[i] + V[i] * V[i]; if (v > .04) { sum += Math.sqrt(v); count++; } }
      const p = P.string;
      gl.disable(gl.BLEND);
      gl.useProgram(p.p);
      gl.uniform1i(p.S, 0); gl.uniform1i(p.J, 1);
      gl.uniform2f(p.A, AX, AY); gl.uniform2f(p.N, last[0] * aim, last[1] * aim); gl.uniform2f(p.P, 1 / FW, 1 / FH);
      gl.uniform1f(p.V, STICKY); gl.uniform1f(p.F, Math.min(1, energy * 4)); gl.uniform1f(p.dt, dt / 2);
      gl.uniform1f(p.L, count ? Math.min(.24, sum / count * 2.08 * dt) : 0);
      for (let i = 0; i < 2; i++) {
        strings.reverse();
        bindTo(1, pool.t);
        bindTo(0, strings[1].t);
        gl.bindFramebuffer(gl.FRAMEBUFFER, strings[0].f);
        cover();
      }
    }
    // ③ 砂ぼこり（体のうしろに置くので、先に別の絵へ描く）
    if (live) {
      const w = FW >> 1, h = FH >> 1;
      gl.bindFramebuffer(gl.FRAMEBUFFER, dust.f);
      gl.viewport(0, 0, w, h);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.SCISSOR_TEST);
      drawSand(.25, 1);
    }
    // ④ 背景と体、砂鉄、砂
    const p = P.body;
    let cx = 0, cy = 0, count = 0;
    for (let i = 0; i < WET; i += 5) { cx += X[i]; cy += Y[i]; count++; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    gl.useProgram(p.p);
    bindTo(2, dust.t); bindTo(1, fine ? strings[0].t : pool.t); bindTo(0, pool.t);
    gl.uniform1i(p.I, 0); gl.uniform1i(p.S, 1); gl.uniform1i(p.Z, 2);
    gl.uniform1f(p.U, fine ? 1 : 0); gl.uniform1f(p.W, live ? 1 : 0);
    gl.uniform2f(p.A, AX, AY); gl.uniform2f(p.H, HX, HY); gl.uniform2f(p.O, cx / count, cy / count);
    cover();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.bar.p);
    gl.uniform1i(P.bar.I, 0); gl.uniform1f(P.bar.S, scale); gl.uniform2f(P.bar.A, AX, AY);
    points(grainBuffer, STRIDE, GRAINS);
    if (live) drawSand(scale, 0);
  }

  // ── 動かす・止める ──
  let request = 0, before = 0, broken = false;
  function tick(now) {
    request = requestAnimationFrame(tick);
    const dt = Math.max(.001, Math.min(.05, (now - before) / 1000));
    before = now;
    // 着いて完全に止まったら、次に向きが変わるまで計算も描画も休む（電池と熱のため）
    if (calm > 6 && found && aim > .998) return;
    for (let left = dt; left > .0005; left -= STEP) step(Math.min(left, STEP));
    blow(dt);
    draw(dt);
  }
  function start() {
    if (request || broken || document.hidden) return;
    resize();
    calm = 0;
    before = performance.now();
    request = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(request);
    request = 0;
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    broken = true;
    stop();
    onProblem('表示を読み込み直しています');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    setup();
    broken = false;
    onProblem('');
    if (canvas.getClientRects().length) start();
  });
  setup();
  return {
    start,
    stop,
    resize() { if (request) resize(); },
    // 画面の上から時計回りの角度（°）。分からないときは null
    point(degrees) {
      const value = degrees === null ? azimuth : degrees / 360 * TAU;
      if (value === azimuth && found === (degrees !== null)) return;
      azimuth = value;
      found = degrees !== null;
      calm = 0;
    },
  };
}
