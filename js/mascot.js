// 品牌IP「小纸页」：可复用SVG组件
// 状态：wave / peek / breathe(眨眼呼吸) / point / listen / cheer(开心跳跃) / encourage(温柔鼓励) / celebrate
const STATE_CLASS = {
  wave: 'm-wave', peek: 'm-peek', breathe: 'm-breathe', point: 'm-point',
  listen: 'm-listen', cheer: 'm-jump', encourage: 'm-breathe', celebrate: 'm-celebrate'
};

function accessory(theme) {
  if (theme === 'space') {
    // 宇航头盔
    return `<circle cx="60" cy="48" r="46" fill="rgba(169,203,232,.28)" stroke="#9FB6D4" stroke-width="3.5"/>
      <path d="M22 34q10-14 24-16" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;
  }
  if (theme === 'harbin') {
    // 围巾
    return `<path d="M24 86q36 14 72 0l2 12q-38 14-76 0z" fill="#ECA88C" stroke="#44513D" stroke-width="3" stroke-linejoin="round"/>
      <rect x="82" y="92" width="14" height="24" rx="5" fill="#ECA88C" stroke="#44513D" stroke-width="3" transform="rotate(12 89 104)"/>`;
  }
  return '';
}

function face(state) {
  if (state === 'cheer' || state === 'celebrate') {
    return `<path d="M42 56q4-6 8 0" fill="none" stroke="#44513D" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M70 56q4-6 8 0" fill="none" stroke="#44513D" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M50 68q10 10 20 0" fill="#E8956D" stroke="#44513D" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (state === 'encourage') {
    return `<circle class="m-eye-open" cx="46" cy="56" r="3.6" fill="#44513D"/>
      <circle class="m-eye-open" cx="74" cy="56" r="3.6" fill="#44513D"/>
      <path class="m-eye-lid" d="M41 56h10M69 56h10" stroke="#44513D" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M52 70q8 5 16 0" fill="none" stroke="#44513D" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  if (state === 'listen') {
    return `<circle class="m-eye-open" cx="46" cy="56" r="3.6" fill="#44513D"/>
      <circle class="m-eye-open" cx="74" cy="56" r="4.6" fill="#44513D"/>
      <path class="m-eye-lid" d="M41 56h10M69 56h10" stroke="#44513D" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="61" cy="70" rx="4" ry="5" fill="#E8956D" stroke="#44513D" stroke-width="3"/>`;
  }
  // 默认微笑 + 眨眼支持
  return `<circle class="m-eye-open" cx="46" cy="56" r="3.6" fill="#44513D"/>
    <circle class="m-eye-open" cx="74" cy="56" r="3.6" fill="#44513D"/>
    <path class="m-eye-lid" d="M41 56h10M69 56h10" stroke="#44513D" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M52 68q8 7 16 0" fill="none" stroke="#44513D" stroke-width="3.2" stroke-linecap="round"/>`;
}

export const Mascot = {
  svg(state = 'breathe', theme = '') {
    const cls = STATE_CLASS[state] || 'm-breathe';
    return `<svg class="mascot ${cls}" viewBox="0 0 120 140" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="小纸页">
      <g class="mascot-body-g">
        <path class="mascot-leg-l" d="M44 112v12" stroke="#44513D" stroke-width="4" stroke-linecap="round"/>
        <path class="mascot-leg-r" d="M74 112v12" stroke="#44513D" stroke-width="4" stroke-linecap="round"/>
        <ellipse cx="38" cy="127" rx="7" ry="4" fill="#A9BE91" stroke="#44513D" stroke-width="3"/>
        <ellipse cx="80" cy="127" rx="7" ry="4" fill="#A9BE91" stroke="#44513D" stroke-width="3"/>
        <path class="mascot-arm-l" d="M24 66q-12 4-14 16" fill="none" stroke="#44513D" stroke-width="4" stroke-linecap="round"/>
        <circle cx="10" cy="84" r="5.5" fill="#FFFDF5" stroke="#44513D" stroke-width="3"/>
        <path class="mascot-arm-r" d="M96 66q13-2 17-14" fill="none" stroke="#44513D" stroke-width="4" stroke-linecap="round"/>
        <circle cx="114" cy="48" r="5.5" fill="#FFFDF5" stroke="#44513D" stroke-width="3"/>
        <path d="M30 22h50l18 18v66a12 12 0 0 1-12 12H34a12 12 0 0 1-12-12V34a12 12 0 0 1 8-12z"
              fill="#FFFDF5" stroke="#44513D" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M80 22l18 18H86a6 6 0 0 1-6-6z" fill="#F4D477" stroke="#44513D" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="36" cy="64" r="4.6" fill="#ECA88C" opacity=".55"/>
        <circle cx="84" cy="64" r="4.6" fill="#ECA88C" opacity=".55"/>
        ${face(state)}
        ${accessory(theme)}
      </g>
    </svg>`;
  },

  mount(el, state = 'breathe', theme = '') {
    el.innerHTML = this.svg(state, theme);
    this.startBlink(el);
    return el.firstElementChild;
  },

  setState(el, state, theme = '') {
    if (!el) return;
    this.stopBlink(el);
    this.mount(el, state, theme);
  },

  startBlink(el) {
    this.stopBlink(el);
    const svg = el.querySelector('.mascot');
    if (!svg) return;
    el._blinkTimer = setInterval(() => {
      if (!document.contains(svg)) { this.stopBlink(el); return; }
      svg.classList.remove('blink');
      void svg.offsetWidth; // 重启动画
      svg.classList.add('blink');
    }, 3200 + Math.random() * 1800);
  },

  stopBlink(el) {
    if (el && el._blinkTimer) { clearInterval(el._blinkTimer); el._blinkTimer = null; }
  }
};
