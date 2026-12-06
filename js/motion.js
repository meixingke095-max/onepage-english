// 动效工具：原生 JS 复刻 AtomicMotion「Sticker Peel」贴纸揭起切换
// 不依赖 React / Framer Motion，保持离线可用。
// 弹簧与缓动参数取自 atomicmotion.dev 的 Sticker Peel 组件。

export const SPRING = {
  curl:   { stiffness: 170, damping: 15 },  // 卷角撕起
  smooth: { stiffness: 210, damping: 24 },
  pos:    { stiffness: 520, damping: 44, mass: 0.7 },
  carry:  { stiffness: 260, damping: 28 },
  slap:   { stiffness: 420, damping: 28 },  // 落下拍平
  squash: { stiffness: 340, damping: 24 },  // 挤压回弹
  rot:    { stiffness: 240, damping: 26 },
  rise:   { stiffness: 320, damping: 30 }
};

// cubic-bezier 缓动
export const EASE = {
  fly: [0.45, 0.05, 0.25, 1],
  out: [0.2, 0.8, 0.25, 1]
};

// 揭起几何
const PEEL_REACH = 92;   // 卷角最大推进距离（px）
const PEEL_PAD = 14;     // 卷角完全展开时的余量
const FLY_DELAY = 260;   // 撕起后等待再飞行（ms）
const FLY_MS = 560;      // 飞行时长

export function reducedMotion() {
  return document.body.classList.contains('reduce-motion')
    || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// ---------- cubic-bezier ----------
export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const fx = t => ((ax * t + bx) * t + cx) * t;
  const fy = t => ((ay * t + by) * t + cy) * t;
  const dfx = t => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {         // 牛顿迭代
      const d = dfx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (fx(t) - x) / d;
    }
    t = clamp(t, 0, 1);
    return fy(t);
  };
}

// ---------- 弹簧（半隐式欧拉 + 子步进） ----------
export function spring(from, to, cfg, onUpdate, maxMs) {
  const k = cfg.stiffness, c = cfg.damping, m = cfg.mass || 1;
  let x = from, v = 0, elapsed = 0;
  const STEP = 1 / 120;
  return new Promise(resolve => {
    let last = performance.now();
    const frame = (now) => {
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.064) dt = 0.064;
      let acc = dt;
      while (acc > 1e-6) {
        const s = Math.min(STEP, acc);
        v += ((-k * (x - to) - c * v) / m) * s;
        x += v * s;
        acc -= s;
      }
      elapsed += dt;
      const settled = Math.abs(x - to) < 0.0015 && Math.abs(v) < 0.02;
      if (settled || elapsed > 1.1 || (maxMs && elapsed * 1000 >= maxMs)) {
        if (settled) { onUpdate(to); resolve(); return; }
        onUpdate(x);
        resolve();
        return;
      }
      onUpdate(x);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

// ---------- 补间 ----------
export function tween(from, to, duration, onUpdate, ease) {
  const fn = ease || (t => t);
  const t0 = performance.now();
  return new Promise(resolve => {
    const frame = (now) => {
      const p = clamp((now - t0) / duration, 0, 1);
      onUpdate(from + (to - from) * fn(p), p);
      if (p >= 1) { resolve(); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

/**
 * 贴纸揭起：卡片右上角卷起 → 沿弧线飞出。
 * @param {HTMLElement} ghost 绝对定位的旧卡片克隆（.peel-ghost）
 * @param {{dir?: 1|-1, onDone?: Function}} opts dir=1 向右上飞出，dir=-1 向左上飞出
 */
export async function peelAway(ghost, { dir = 1, onDone } = {}) {
  if (!ghost) return;
  const finishUp = () => { ghost.remove(); if (onDone) onDone(); };
  if (reducedMotion()) { finishUp(); return; }

  ghost.classList.add('is-peeling');
  const flap = document.createElement('div');
  flap.className = 'peel-flap';
  ghost.appendChild(flap);

  const W = ghost.offsetWidth, H = ghost.offsetHeight;
  const maxSum = W + H;
  // 卷角推进距离：原组件按小贴纸取 92px，这里按卡片短边等比放大，保证大卡片也看得清
  const reach = clamp(Math.min(W, H) * 0.6, PEEL_REACH, 230);

  const setPeel = (v) => {
    const vv = clamp(v, 0, 1.15);
    const D = Math.max(0, maxSum + PEEL_PAD - vv * reach);
    const fold = (1 + clamp(0.5 + vv * 0.3, 0.5, 0.86)) / 2;
    const cut = `${(D * Math.SQRT1_2).toFixed(2)}px`;
    ghost.style.setProperty('--peel-cut', cut);
    flap.style.setProperty('--peel-cut', cut);
    flap.style.transform = `matrix(${1 - fold}, ${-fold}, ${-fold}, ${1 - fold}, ${fold * D}, ${fold * D})`;
    flap.style.opacity = vv < 0.012 ? '0' : '1';
  };
  setPeel(0);

  // 1) 卷角撕起（最多 240ms，避免长尾拖慢整体节奏）
  await spring(0, 1, SPRING.curl, setPeel, 240);

  // 2) 稍作停留后沿弧线飞出
  await wait(FLY_DELAY);

  const flyX = bezier(...EASE.fly);
  const outX = dir * (W * 0.85 + 90);
  const peakY = -Math.min(130, H * 0.22);
  const endY = -36;
  const endRot = dir * 16;
  const easeOut = q => 1 - (1 - q) * (1 - q);
  const easeIn = q => q * q;

  await tween(0, 1, FLY_MS, (p) => {
    const x = flyX(p) * outX;
    // y 关键帧：0 → 峰值（easeOut）→ 终点（easeIn）
    const y = p < 0.5
      ? peakY * easeOut(p / 0.5)
      : peakY + (endY - peakY) * easeIn((p - 0.5) / 0.5);
    const rot = (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2) * endRot;
    const op = p > 0.7 ? clamp(1 - (p - 0.7) / 0.3, 0, 1) : 1;
    ghost.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rot.toFixed(2)}deg)`;
    ghost.style.opacity = op.toFixed(3);
  });

  finishUp();
}

/**
 * 新卡片落下贴平：自上方落下 + 落地挤压回弹。
 * @param {HTMLElement} card 新卡片
 * @param {{dir?: 1|-1}} opts
 */
export async function dropIn(card, { dir = 1 } = {}) {
  if (!card || reducedMotion()) return;
  card.classList.add('is-dropping');
  const st = { y: 34, s: 0.9, r: dir * -5 };
  const apply = () => {
    card.style.transform = `translate(${st.y * 0.18 * dir}px, ${st.y.toFixed(2)}px) rotate(${st.r.toFixed(2)}deg) scale(${st.s.toFixed(4)})`;
    card.style.opacity = clamp(1 - (st.y / 34) * 0.75, 0.2, 1).toFixed(3);
  };
  apply();
  await Promise.all([
    spring(st.y, 0, SPRING.slap, v => { st.y = v; apply(); }),
    spring(st.s, 1, SPRING.squash, v => { st.s = v; apply(); }),
    spring(st.r, 0, SPRING.rot, v => { st.r = v; apply(); })
  ]);
  card.style.transform = '';
  card.style.opacity = '';
  card.classList.remove('is-dropping');
}
