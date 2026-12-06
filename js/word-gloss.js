// 本地逐词释义：不联网、不调用AI，不干扰题目作答。
import { h, escapeHtml } from './util.js';

let entries = {};
let popover = null;
let activeWord = null;

const IRREGULAR_BASE = {
  am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
  has: 'have', had: 'have', does: 'do', did: 'do', done: 'do', doing: 'do',
  goes: 'go', went: 'go', gone: 'go', got: 'get', gotten: 'get', gave: 'give', given: 'give',
  grew: 'grow', grown: 'grow', knew: 'know', known: 'know', made: 'make',
  lost: 'lose', wore: 'wear', worn: 'wear', said: 'say', saw: 'see', seen: 'see',
  took: 'take', taken: 'take', told: 'tell', thought: 'think', wrote: 'write', written: 'write',
  read: 'read', learnt: 'learn', learned: 'learn', practised: 'practise',
  better: 'good', best: 'good', worse: 'bad', worst: 'bad',
  children: 'child', people: 'person', men: 'man', women: 'woman', feet: 'foot', teeth: 'tooth',
  mice: 'mouse', lives: 'life', knives: 'knife', leaves: 'leaf', scarves: 'scarf',
  this: 'this', these: 'this', that: 'that', those: 'that',
  my: 'I', mine: 'I', me: 'I', our: 'we', ours: 'we', us: 'we',
  your: 'you', yours: 'you', his: 'he', her: 'she', hers: 'she', him: 'he',
  its: 'it', their: 'they', theirs: 'they', them: 'they',
  taller: 'tall', higher: 'high', lower: 'low', stronger: 'strong', shorter: 'short'
};

function normalize(word) {
  return String(word || '').toLowerCase().replace(/’/g, "'").replace(/^['"]+|['"]+$/g, '');
}

function candidates(key) {
  const out = [key];
  if (IRREGULAR_BASE[key]) out.push(IRREGULAR_BASE[key]);
  if (key.endsWith("'s") || key.endsWith("s'")) out.push(key.replace(/'s?$/, ''));
  if (key.length > 4 && key.endsWith('ies')) out.push(key.slice(0, -3) + 'y');
  if (key.length > 4 && key.endsWith('ied')) out.push(key.slice(0, -3) + 'y');
  if (key.length > 4 && /(ches|shes|sses|xes|zes|oes)$/.test(key)) out.push(key.slice(0, -2));
  if (key.length > 3 && key.endsWith('s') && !key.endsWith('ss')) out.push(key.slice(0, -1));
  if (key.length > 4 && key.endsWith('ing')) {
    const stem = key.slice(0, -3);
    out.push(stem, stem + 'e');
    if (/([b-df-hj-np-tv-z])\1$/.test(stem)) out.push(stem.slice(0, -1));
  }
  if (key.length > 4 && key.endsWith('ed')) {
    const stem = key.slice(0, -2);
    out.push(stem, stem + 'e');
    if (/([b-df-hj-np-tv-z])\1$/.test(stem)) out.push(stem.slice(0, -1));
  }
  if (key.length > 4 && key.endsWith('er')) out.push(key.slice(0, -2), key.slice(0, -1));
  if (key.length > 5 && key.endsWith('est')) out.push(key.slice(0, -3), key.slice(0, -2));
  return [...new Set(out)];
}

function lookup(word) {
  const key = normalize(word);
  for (const candidate of candidates(key)) {
    const value = entries[candidate];
    if (value) {
      const item = typeof value === 'string' ? { meaning: value } : value;
      return { word: key, base: candidate, meaning: item.meaning || item.zh || '', phonetic: item.phonetic || '' };
    }
  }
  return null;
}

function close() {
  if (popover) popover.remove();
  popover = null;
  activeWord = null;
}

function show(target) {
  const key = target.dataset.word || target.textContent;
  const item = lookup(key);
  if (!item) return;
  close();
  activeWord = target;
  const shownBase = item.base !== item.word ? `<span class="wg-base en">原形 ${escapeHtml(item.base)}</span>` : '';
  popover = h(`<div class="word-gloss-pop" role="status" aria-live="polite">
    <div class="wg-head"><b class="en">${escapeHtml(item.word)}</b>${shownBase}</div>
    ${item.phonetic ? `<div class="wg-phonetic en">${escapeHtml(item.phonetic)}</div>` : ''}
    <div class="wg-meaning">${escapeHtml(item.meaning)}</div>
    <div class="wg-tip">轻点空白处关闭</div>
  </div>`);
  document.body.appendChild(popover);
  const rect = target.getBoundingClientRect();
  const pw = popover.offsetWidth;
  const ph = popover.offsetHeight;
  const left = Math.max(10, Math.min(window.innerWidth - pw - 10, rect.left + rect.width / 2 - pw / 2));
  let top = rect.bottom + 10;
  if (top + ph > window.innerHeight - 12) top = Math.max(10, rect.top - ph - 10);
  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
}

function onActivate(event) {
  const target = event.target.closest?.('.tap-word');
  if (!target) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
  if (activeWord === target) close();
  else show(target);
}

export const WordGloss = {
  init(Data) {
    entries = Data.glossary || {};
    if (typeof document === 'undefined') return;
    document.removeEventListener('click', onActivate, true);
    document.removeEventListener('keydown', onActivate, true);
    document.addEventListener('click', onActivate, true);
    document.addEventListener('keydown', onActivate, true);
    document.addEventListener('click', (event) => {
      if (popover && !event.target.closest('.word-gloss-pop') && !event.target.closest('.tap-word')) close();
    });
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
  },

  // 将英文句子转为安全的可点按词条；标点保持原样。
  text(text) {
    const source = String(text == null ? '' : text);
    return source.split(/([A-Za-z]+(?:['’][A-Za-z]+)?)/g).map((part) => {
      if (!/^[A-Za-z]+(?:['’][A-Za-z]+)?$/.test(part)) return escapeHtml(part);
      const item = lookup(part);
      if (!item) return escapeHtml(part);
      return `<span class="tap-word en" role="button" tabindex="0" data-word="${escapeHtml(normalize(part))}" aria-label="${escapeHtml(part)}，点击查看中文释义">${escapeHtml(part)}</span>`;
    }).join('');
  },

  lookup,
  close
};
