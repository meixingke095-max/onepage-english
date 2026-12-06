// LEVEL 06 句型拼拼乐 Sentence Builder
// 题型：连词成句 —— 把打乱的单词块按正确语序拼成完整句型。
// 句型只有中英文与教材音频（无音标/例句/插画），因此不播放英文音频提示（会泄露答案），
// 答对后才播放教材原音作为确认。
import { h, shuffle } from '../util.js';
import { AudioSys } from '../audio.js';
import { UI } from '../ui.js';
import { levelHeader, completePanel } from './common.js';

const norm = (s) => String(s).trim().replace(/\s+/g, ' ').toLowerCase();

export async function render(container, { Data, plan, app }) {
  const LEVEL = 6;
  const stemIds = Array.isArray(plan.stemIds) ? plan.stemIds : [];
  const items = stemIds
    .map(id => Data.vocabById.get(id))
    .filter(v => v && v.type === 'sentenceStem' && v.english && /\s/.test(v.english));

  if (!items.length) {
    container.appendChild(h('<div class="empty-state"><p>本单元暂无句型内容。</p></div>'));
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

  function showStem() {
    cleanup();
    AudioSys.stop();
    const v = items[idx];
    const answer = v.english.trim().replace(/\s+/g, ' ');
    const tokens = answer.split(' ');
    // 单词块：每个词独立 ID（正确处理重复单词），标点跟随单词
    const tiles = tokens.map((text, i) => ({ tid: i, text, used: false }));
    const tileOrder = shuffle(tiles.slice());
    let placed = []; // 按槽位顺序的 tid
    let firstTryDone = false;

    app.saveProgress(LEVEL, { idx });
    app.setTopProgress(idx / items.length);

    stage.innerHTML = '';
    stage.appendChild(levelHeader(h('<div></div>'), '第6关 · 句型拼拼乐',
      `Sentence Builder · 连词成句 · ${idx + 1}/${items.length}`));

    const board = h(`<div class="card" style="text-align:center">
      <div class="meaning-strong">${v.chinese}</div>
      <div class="stem-hint">按正确语序点击单词，拼出完整的英文句子</div>
      <div class="stem-slots" id="sb-slots"></div>
      <div class="stem-tiles" id="sb-tiles"></div>
      <div class="stem-ops">
        <button class="btn btn-sm btn-ghost" id="sb-undo">撤销</button>
        <button class="btn btn-sm btn-ghost" id="sb-reset">重置</button>
        <button class="btn btn-sm btn-primary" id="sb-submit">提交答案</button>
      </div>
      <div id="sb-answer" class="stem-answer" hidden></div>
      <div id="sb-next" style="margin-top:12px" hidden>
        <button class="btn btn-warm btn-sm" id="sb-next-btn">${idx === items.length - 1 ? '完成本关 ✓' : '下一句 →'}</button>
      </div>
    </div>`);
    stage.appendChild(board);

    const slotsEl = board.querySelector('#sb-slots');
    const tilesEl = board.querySelector('#sb-tiles');
    const submitBtn = board.querySelector('#sb-submit');

    function renderSlots() {
      slotsEl.innerHTML = '';
      for (let i = 0; i < tokens.length; i++) {
        const tid = placed[i];
        const filled = tid != null;
        const d = h(`<button class="stem-slot ${filled ? 'filled' : ''}" data-i="${i}"
          ${filled ? '' : 'disabled'} aria-label="${filled ? '撤回 ' + tiles[tid].text : '空位'}">${filled ? tiles[tid].text : ''}</button>`);
        if (filled) d.onclick = () => removeAt(i);
        slotsEl.appendChild(d);
      }
    }

    function renderTiles() {
      tilesEl.innerHTML = '';
      tileOrder.forEach((t, order) => {
        const b = h(`<button class="stem-tile ${t.used ? 'used' : ''}" data-tid="${t.tid}">
          <span class="stem-key">${order + 1}</span><span class="en">${t.text}</span>
        </button>`);
        b.onclick = () => placeTile(t.tid);
        tilesEl.appendChild(b);
      });
    }

    function placeTile(tid) {
      const t = tiles[tid];
      if (!t || t.used || placed.length >= tokens.length) return;
      t.used = true;
      placed.push(tid);
      AudioSys.sfx('tap');
      renderSlots(); renderTiles();
    }

    function removeAt(i) {
      const tid = placed[i];
      if (tid == null) return;
      tiles[tid].used = false;
      placed.splice(i, 1);
      renderSlots(); renderTiles();
    }

    function undoLast() {
      if (!placed.length) return;
      removeAt(placed.length - 1);
    }

    function reset() {
      placed.forEach(tid => { tiles[tid].used = false; });
      placed = [];
      renderSlots(); renderTiles();
    }

    function submit() {
      if (placed.length < tokens.length) { UI.toast('还有空位哦'); return; }
      const built = placed.map(tid => tiles[tid].text).join(' ');
      const correct = norm(built) === norm(answer);
      const firstTry = !firstTryDone;
      firstTryDone = true;
      app.recordQuestion({ vocabId: v.id, level: LEVEL, correct, firstTry });

      if (correct) {
        AudioSys.sfx('correct');
        UI.feedback(true, '拼对啦！');
        AudioSys.playVocab(v, Data, {});
        board.querySelector('#sb-next').hidden = false;
        submitBtn.disabled = true;
        slotsEl.classList.add('is-correct');
      } else {
        AudioSys.sfx('wrong');
        const ans = board.querySelector('#sb-answer');
        ans.hidden = false;
        ans.innerHTML = `正确答案是 <span class="en stem-answer-en">${answer}</span>
          <button class="btn btn-sm btn-warm" id="sb-again">再练一次</button>`;
        ans.querySelector('#sb-again').onclick = () => {
          ans.hidden = true;
          reset();
          submitBtn.focus();
        };
      }
    }

    board.querySelector('#sb-undo').onclick = undoLast;
    board.querySelector('#sb-reset').onclick = reset;
    submitBtn.onclick = submit;
    board.querySelector('#sb-next-btn').onclick = () => {
      if (idx < items.length - 1) { idx++; showStem(); }
      else finish();
    };

    // 键盘：数字键选单词块，Backspace 撤销，Enter 提交
    keyHandler = (e) => {
      if (e.key === 'Enter') { submit(); return; }
      if (e.key === 'Backspace') { undoLast(); return; }
      if (/^[1-9]$/.test(e.key)) {
        const t = tileOrder[+e.key - 1];
        if (t) placeTile(t.tid);
      }
    };
    document.addEventListener('keydown', keyHandler);

    renderSlots(); renderTiles();
  }

  function finish() {
    cleanup();
    AudioSys.stop();
    app.completeLevel(LEVEL);
    stage.innerHTML = '';
    const st = plan.levels[LEVEL].stats;
    const acc = st.first ? Math.round(st.firstCorrect / st.first * 100) : 0;
    // 第6关是最后一关：完成后即当日全部通关，直接给出今日报告入口
    const dayDone = app.isAllDone();
    if (dayDone) { app.finishPlan(); UI.confetti(); }
    const next = app.nextLevelAfter(LEVEL);
    completePanel(stage, {
      statsHtml: `<p style="color:var(--ink-soft)">拼出 <b>${items.length}</b> 个句型 · 首次正确率 <b>${acc}%</b></p>`,
      onRetry: () => { idx = 0; app.saveProgress(LEVEL, { idx: 0 }); showStem(); },
      onHome: () => app.goHome(),
      onNext: next ? () => app.gotoLevel(next) : (dayDone ? () => app.navigate('#/result') : null),
      nextLabel: next ? '下一关' : '查看今日报告'
    });
  }

  showStem();
}
