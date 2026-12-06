// UI 通用组件
import { h } from './util.js';

const ICONS = {
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  speaker: '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3z"/><path d="M16 8a5 5 0 0 1 0 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.5-5 4.4 1.5 6.5-6-3.6-6 3.6 1.5-6.5-5-4.4 6.6-.5z"/></svg>',
  redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 4v6h6"/><path d="M3.5 15a9 9 0 1 0 2-9.4L1 10"/></svg>'
};

export const UI = {
  icon(name, size = 22) {
    return `<span style="display:inline-flex;width:${size}px;height:${size}px">${ICONS[name] || ''}</span>`;
  },

  toast(msg, ms = 2200) {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = h('<div class="toast-wrap"></div>');
      document.body.appendChild(wrap);
    }
    const t = h(`<div class="toast">${msg}</div>`);
    wrap.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 320); }, ms);
  },

  confirm({ title, text, okText = '确定', cancelText = '取消', danger = false }) {
    return new Promise((resolve) => {
      const mask = h(`<div class="modal-mask">
        <div class="modal">
          <h3>${title}</h3>
          <p>${text}</p>
          <div class="modal-btns">
            <button class="btn btn-sm btn-ghost" data-x="no">${cancelText}</button>
            <button class="btn btn-sm ${danger ? 'btn-apricot' : 'btn-primary'}" data-x="ok">${okText}</button>
          </div>
        </div>
      </div>`);
      mask.addEventListener('click', (e) => {
        const x = e.target.dataset?.x;
        if (e.target === mask || x) {
          mask.remove();
          resolve(x === 'ok');
        }
      });
      document.body.appendChild(mask);
    });
  },

  stars(n, total = 3, cls = '') {
    let out = `<span class="stars ${cls}">`;
    for (let i = 0; i < total; i++) {
      out += `<svg viewBox="0 0 24 24" class="${i < n ? '' : 'star-off'}" fill="${i < n ? '#F4D477' : ''}" stroke="#C9A53F" stroke-width="1"><path d="M12 2.5l2.9 6 6.6.5-5 4.4 1.5 6.5-6-3.6-6 3.6 1.5-6.5-5-4.4 6.6-.5z"/></svg>`;
    }
    return out + '</span>';
  },

  // 正误反馈浮层
  feedback(ok, text) {
    const el = h(`<div class="feedback-pop ${ok ? 'ok' : 'no'}">${text}</div>`);
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, ok ? 750 : 1100);
  },

  confetti(count = 28) {
    const colors = ['#A9BE91', '#F4D477', '#ECA88C', '#9FB6D4', '#E3A7B0'];
    for (let i = 0; i < count; i++) {
      const c = h(`<i class="confetti"></i>`);
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = colors[i % colors.length];
      c.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
      c.style.animationDelay = (Math.random() * 0.5) + 's';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 4000);
    }
  },

  audioButton(cls = '') {
    return `<button class="audio-btn ${cls}" aria-label="播放发音">
      <svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3z"/><path d="M16 8a5 5 0 0 1 0 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>`;
  },

  wave() {
    return '<span class="wave"><i></i><i></i><i></i><i></i></span>';
  },

  topbar(title, progress) {
    return `<div class="topbar">
      <button class="back-btn" id="topbar-back" aria-label="返回">${UI.icon('back', 20)}</button>
      <span class="topbar-title">${title}</span>
      <div class="progress-track"><div class="progress-fill" style="width:${Math.round(progress * 100)}%"></div></div>
    </div>`;
  },

  setLevelMode(on) {
    document.body.classList.toggle('in-level', on);
    const nav = document.querySelector('.bottom-nav');
    if (nav) nav.classList.toggle('hidden-nav', on);
  }
};
