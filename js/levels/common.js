// 关卡共享辅助
import { h } from '../util.js';
import { UI } from '../ui.js';
import { Store } from '../storage.js';
import { Review } from '../review-engine.js';
import { Mascot } from '../mascot.js';
import { AudioSys } from '../audio.js';

export function levelHeader(container, title, sub) {
  const el = h(`<div class="level-head"><h2>${title}</h2><div class="sub">${sub}</div></div>`);
  container.appendChild(el);
  return el;
}

// 关卡完成面板
export function completePanel(container, { statsHtml = '', onRetry, onHome, onNext, nextLabel = '下一关' }) {
  const panel = h(`<div class="level-stage" style="text-align:center">
    <div class="mascot-inline" id="cp-mascot" style="width:96px;margin:0 auto 8px"></div>
    <h2 style="margin-bottom:8px">本关完成！</h2>
    ${statsHtml}
    <div class="level-foot" style="margin-top:18px">
      <button class="btn btn-ghost" id="cp-retry">${UI.icon('redo', 18)} 再练一次</button>
      <button class="btn btn-warm" id="cp-home">返回首页</button>
      ${onNext ? `<button class="btn btn-primary" id="cp-next">${nextLabel} →</button>` : ''}
    </div>
  </div>`);
  container.appendChild(panel);
  Mascot.mount(panel.querySelector('#cp-mascot'), 'cheer');
  AudioSys.sfx('complete');
  panel.querySelector('#cp-retry').onclick = onRetry;
  panel.querySelector('#cp-home').onclick = onHome;
  if (onNext) panel.querySelector('#cp-next').onclick = onNext;
  return panel;
}

// 薄弱词优先排序
export function weakFirst(ids) {
  return ids.slice().sort((a, b) => {
    const wa = Store.state.words[a], wb = Store.state.words[b];
    return ((wb?.wrong || 0) - (wa?.wrong || 0));
  });
}

export function recordAndFeedback(plan, { vocabId, level, correct, firstTry }) {
  const Engine_record = plan._recordQuestion;
  Engine_record({ vocabId, level, correct, firstTry });
  if (correct) { AudioSys.sfx('correct'); UI.feedback(true, '太棒了！'); }
  else { AudioSys.sfx('wrong'); UI.feedback(false, '再试一次，你可以的'); }
}

// TTS / 音频来源标注
export function audioBadge(vocab, Data) {
  const seg = vocab.audioId ? Data.getSegment(vocab.audioId) : null;
  if (!seg) {
    return AudioSys.ttsAvailable()
      ? '<span class="tag tag-demo">TTS 演示发音</span>'
      : '<span class="tag tag-warn">当前浏览器不支持语音</span>';
  }
  if (seg.verified === false) return '<span class="tag tag-warn">教材音频 · 时间戳待校对</span>';
  return '<span class="tag tag-ok">教材音频</span>';
}

// 没有插画时的字母卡片
export function letterCard(vocab, accent = '#F4D477') {
  const ch = (vocab.english || '?')[0].toUpperCase();
  return `<div style="width:min(40vw,150px);height:min(40vw,150px);margin:0 auto;border-radius:36px;
    background:${accent};border:2.5px solid var(--ink);display:flex;align-items:center;justify-content:center;
    font-size:4rem;font-weight:800;color:#fff;text-shadow:0 2px 0 rgba(68,81,61,.25)">${ch}</div>`;
}
