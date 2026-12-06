// LEVEL 03 字母修理铺 Spell & Build
import { h, shuffle } from '../util.js';
import { AudioSys } from '../audio.js';
import { UI } from '../ui.js';
import { levelHeader, completePanel } from './common.js';

export async function render(container, { Data, plan, app }) {
  const LEVEL = 3;
  const allIds = [...new Set([...plan.wordIds, ...plan.reviewIds, ...(plan.chunkIds || [])])];
  const vocab = allIds.map(id => Data.vocabById.get(id)).filter(Boolean);
  // 单词：纯字母、3–12 个字母（保证每题都需要拼写 ≥3 个字母）
  const words = vocab.filter(v => v.type === 'word' && /^[a-zA-Z]+$/.test(v.english)
    && v.english.length >= 3 && v.english.length <= 12);
  // 短语/句型：含空格等分隔符，按「短语补全字母」出题
  const phrases = vocab.filter(v => v.type !== 'word' && /[a-zA-Z]/.test(v.english)
    && (v.english.match(/[a-zA-Z]/g) || []).length >= 4);
  const items = [...words, ...phrases];

  if (!items.length) {
    container.appendChild(h('<div class="empty-state"><p>本单元暂无可拼写的内容。</p></div>'));
    app.completeLevel(LEVEL);
    return;
  }

  let idx = Math.min(plan.levels[LEVEL].progress.idx || 0, items.length - 1);
  let keyHandler = null;

  const stage = h('<div class="level-stage"></div>');
  container.appendChild(stage);

  function cleanup() {
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
  }

  function showWord() {
    cleanup();
    AudioSys.stop();
    const v = items[idx];
    const word = v.english;
    const isPhrase = v.type !== 'word';
    // 模式交替：A 缺失字母 / B 字母重排（短语只出缺失字母）
    const mode = isPhrase ? 'missing' : (idx % 2 === 0 ? 'missing' : 'scramble');
    app.saveProgress(LEVEL, { idx });
    app.setTopProgress(idx / items.length);

    stage.innerHTML = '';
    stage.appendChild(levelHeader(h('<div></div>'), '第3关 · 字母修理铺',
      `Spell & Build · ${mode === 'missing' ? (isPhrase ? '短语补全字母' : '缺失字母补全') : '字母重新排序'} · ${idx + 1}/${items.length}`));

    // 目标槽位
    let slots;       // [{ch, given, filledBy, isLetter}]
    const chars = Array.from(word);
    const letterIdx = chars.map((ch, i) => (/[a-zA-Z]/.test(ch) ? i : -1)).filter(i => i >= 0);
    if (mode === 'missing') {
      // 每题至少需要孩子拼写 3 个字母：缺失字母不少于 3 个（3 字母单词全部缺失）
      let hideCount;
      if (isPhrase) {
        hideCount = Math.min(Math.max(3, Math.round(letterIdx.length * 0.3)), Math.min(6, letterIdx.length));
      } else {
        const base = word.length <= 4 ? 1 : word.length <= 7 ? 2 : 3;
        hideCount = Math.min(Math.max(3, base), word.length);
      }
      const candidates = shuffle(letterIdx.slice(isPhrase ? 0 : (word.length <= 3 ? 0 : 1)));
      const hideSet = new Set(candidates.slice(0, hideCount));
      slots = chars.map((ch, i) => ({ ch, given: !hideSet.has(i), filledBy: null, isLetter: /[a-zA-Z]/.test(ch) }));
    } else {
      slots = chars.map(ch => ({ ch, given: false, filledBy: null, isLetter: true }));
    }

    // 字母块：每个字母独立ID（正确处理重复字母）
    const tiles = slots.map((s, i) => ({ tid: i, ch: s.ch, used: s.given || !s.isLetter }));
    const tileOrder = shuffle(tiles.filter(t => !t.used));

    const board = h(`<div class="card" style="text-align:center">
      <div class="meaning-strong">${v.chinese}</div>
      <div style="display:flex;justify-content:center;gap:10px;align-items:center;margin:6px 0">
        <button class="audio-btn small" id="sp-audio" aria-label="听发音">
          <svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3z"/></svg>
        </button>
        <span style="font-size:.85rem;color:var(--ink-faint)">可以边听边拼</span>
      </div>
      <div class="spell-slots ${isPhrase ? 'is-phrase' : ''}" id="sp-slots"></div>
      <div class="spell-tiles ${isPhrase ? 'is-phrase' : ''}" id="sp-tiles"></div>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:8px;flex-wrap:wrap">
        <button class="btn btn-sm btn-ghost" id="sp-undo">撤销</button>
        <button class="btn btn-sm btn-ghost" id="sp-reset">重置</button>
        <button class="btn btn-sm btn-primary" id="sp-submit">提交答案</button>
      </div>
      <div id="sp-answer" style="margin-top:12px;font-size:1.3rem;font-weight:800" hidden></div>
      <div id="sp-next" style="margin-top:12px" hidden>
        <button class="btn btn-warm btn-sm" id="sp-next-btn">${idx === items.length - 1 ? '完成本关 ✓' : '下一个 →'}</button>
      </div>
    </div>`);
    stage.appendChild(board);

    board.querySelector('#sp-audio').onclick = () => AudioSys.playVocab(v, Data, {});

    const slotsEl = board.querySelector('#sp-slots');
    const tilesEl = board.querySelector('#sp-tiles');
    let placed = [];  // 按槽位顺序的 tile 引用（含 null）

    function renderSlots() {
      slotsEl.innerHTML = '';
      slots.forEach((s, i) => {
        // 短语中的空格、斜杠等分隔符：直接显示，不作为可填槽位
        if (!s.isLetter) {
          slotsEl.appendChild(h(`<span class="spell-gap">${s.ch === ' ' ? '&nbsp;' : s.ch}</span>`));
          return;
        }
        const d = h(`<button class="spell-slot ${s.given ? 'given' : ''} ${s.filledBy != null ? 'filled' : ''}" data-i="${i}" ${s.given ? 'disabled' : ''}></button>`);
        if (s.given) d.textContent = s.ch;
        else if (s.filledBy != null) {
          const t = tiles.find(t => t.tid === s.filledBy);
          d.textContent = t.ch;
          d.classList.add('fly-in');
        }
        d.onclick = () => undoSlot(i);
        slotsEl.appendChild(d);
      });
    }

    function renderTiles() {
      tilesEl.innerHTML = '';
      tileOrder.forEach(t => {
        const b = h(`<button class="spell-tile ${t.used ? 'used' : ''}" data-tid="${t.tid}">${t.ch}</button>`);
        b.onclick = () => placeTile(t.tid);
        tilesEl.appendChild(b);
      });
    }

    function placeTile(tid) {
      const t = tiles.find(t => t.tid === tid);
      if (!t || t.used) return;
      const slotIdx = slots.findIndex(s => !s.given && s.filledBy == null);
      if (slotIdx === -1) return;
      t.used = true;
      slots[slotIdx].filledBy = tid;
      placed.push({ slotIdx, tid });
      AudioSys.sfx('tap');
      renderSlots(); renderTiles();
    }

    function undoSlot(i) {
      const s = slots[i];
      if (s.given || s.filledBy == null) return;
      const t = tiles.find(t => t.tid === s.filledBy);
      t.used = false;
      s.filledBy = null;
      placed = placed.filter(p => p.slotIdx !== i);
      renderSlots(); renderTiles();
    }

    function undoLast() {
      const last = placed.pop();
      if (!last) return;
      const s = slots[last.slotIdx];
      const t = tiles.find(t => t.tid === last.tid);
      t.used = false;
      s.filledBy = null;
      renderSlots(); renderTiles();
    }

    function reset() {
      placed.forEach(p => { tiles.find(t => t.tid === p.tid).used = false; slots[p.slotIdx].filledBy = null; });
      placed = [];
      renderSlots(); renderTiles();
    }

    let firstTryDone = false;
    let retries = 0;

    function submit() {
      if (slots.some(s => !s.given && s.filledBy == null)) { UI.toast('还有空位哦'); return; }
      const answer = slots.map(s => s.given ? s.ch : tiles.find(t => t.tid === s.filledBy).ch).join('');
      const correct = answer.toLowerCase() === word.toLowerCase();
      const firstTry = !firstTryDone;
      firstTryDone = true;
      app.recordQuestion({ vocabId: v.id, level: LEVEL, correct, firstTry });

      if (correct) {
        AudioSys.sfx('correct');
        UI.feedback(true, '拼对啦！');
        AudioSys.playVocab(v, Data, {});
        board.querySelector('#sp-next').hidden = false;
        board.querySelector('#sp-submit').disabled = true;
      } else {
        retries++;
        AudioSys.sfx('wrong');
        const ans = board.querySelector('#sp-answer');
        ans.hidden = false;
        ans.innerHTML = `正确答案是 <span class="en" style="color:var(--correct)">${word}</span>　<button class="btn btn-sm btn-warm" id="sp-again">再练一次</button>`;
        ans.querySelector('#sp-again').onclick = () => {
          ans.hidden = true;
          reset();
          // 隐藏按钮不能继续持有焦点，否则部分浏览器会丢失后续键盘输入。
          board.querySelector('#sp-submit').focus();
        };
      }
    }

    board.querySelector('#sp-submit').onclick = submit;
    board.querySelector('#sp-undo').onclick = undoLast;
    board.querySelector('#sp-reset').onclick = reset;
    board.querySelector('#sp-next-btn').onclick = () => {
      if (idx < items.length - 1) { idx++; showWord(); }
      else finish();
    };

    // 键盘输入
    keyHandler = (e) => {
      if (e.key === 'Enter') { submit(); return; }
      if (e.key === 'Backspace') { undoLast(); return; }
      if (/^[a-zA-Z]$/.test(e.key)) {
        const t = tileOrder.find(t => !t.used && t.ch.toLowerCase() === e.key.toLowerCase());
        if (t) placeTile(t.tid);
      }
    };
    document.addEventListener('keydown', keyHandler);

    renderSlots(); renderTiles();
  }

  function finish() {
    cleanup();
    app.completeLevel(LEVEL);
    stage.innerHTML = '';
    const st = plan.levels[LEVEL].stats;
    const acc = st.first ? Math.round(st.firstCorrect / st.first * 100) : 0;
    completePanel(stage, {
      statsHtml: `<p style="color:var(--ink-soft)">拼写 <b>${words.length}</b> 个单词、<b>${phrases.length}</b> 个短语 · 首次正确率 <b>${acc}%</b></p>`,
      onRetry: () => { idx = 0; app.saveProgress(LEVEL, { idx: 0 }); showWord(); },
      onHome: () => app.goHome(),
      onNext: app.nextLevelAfter(LEVEL) ? () => app.gotoLevel(app.nextLevelAfter(LEVEL)) : null
    });
  }

  showWord();
}
