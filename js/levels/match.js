// LEVEL 02 单词连连看 Match & Connect
import { h, shuffle } from '../util.js';
import { AudioSys } from '../audio.js';
import { UI } from '../ui.js';
import { levelHeader, completePanel, letterCard } from './common.js';

export async function render(container, { Data, plan, app }) {
  const LEVEL = 2;
  const unit = Data.unitsById.get(plan.unitId);
  const allIds = [...new Set([...plan.wordIds, ...plan.reviewIds, ...(plan.chunkIds || [])])];
  const all = allIds.map(id => Data.vocabById.get(id)).filter(v => v && (v.type === 'word' || v.type === 'chunk'));

  if (all.length < 3) {
    container.appendChild(h('<div class="empty-state"><p>词汇不足，跳过本关。</p></div>'));
    app.completeLevel(LEVEL);
    return;
  }

  const isMobile = window.innerWidth < 560;
  // 单词与短语分组出题：单词组可出图词配对，短语组（无插画）只出中英 / 听音
  const wordItems = shuffle(all.filter(v => v.type === 'word'));
  const phraseItems = shuffle(all.filter(v => v.type !== 'word'));
  const rounds = [];
  const wordGroup = isMobile ? 4 : Math.min(5, Math.max(3, wordItems.length));
  for (let i = 0; i < wordItems.length; i += wordGroup) rounds.push(wordItems.slice(i, i + wordGroup));
  const phraseGroup = isMobile ? 3 : 4;
  for (let i = 0; i < phraseItems.length; i += phraseGroup) rounds.push(phraseItems.slice(i, i + phraseGroup));

  // 题型轮换：有插画时混入图词配对；短语没有插画，只出中英 / 听音配对。
  const roundTypes = rounds.map((words, i) => {
    const allHaveImage = words.every(v => v.image);
    if (!allHaveImage) return i % 2 === 0 ? 'en2zh' : 'listen';
    return ['en2zh', 'en2img', 'listen'][i % 3];
  });

  let round = Math.min(plan.levels[LEVEL].progress.round || 0, rounds.length - 1);
  const firstTryMap = new Map(); // pairKey -> true(已记录首次作答)

  const stage = h('<div class="level-stage"></div>');
  container.appendChild(stage);

  async function showRound() {
    AudioSys.stop();
    app.saveProgress(LEVEL, { round });
    app.setTopProgress(round / rounds.length);
    const type = roundTypes[round];
    const words = rounds[round];
    stage.innerHTML = '';

    const typeLabel = { en2zh: '英文 ↔ 中文', en2img: '英文 ↔ 图片', listen: '听音选词' }[type];
    const imageMatch = type === 'en2img' && words.every(v => v.image);
    stage.appendChild(levelHeader(h('<div></div>'), '第2关 · 单词连连看', `Match & Connect · ${typeLabel} · 第 ${round + 1}/${rounds.length} 组`));
    stage.appendChild(h(`<div class="word-hint">${imageMatch
      ? '先点击一个单词，再点击对应图片完成配对'
      : '根据记忆，点击左右两个对应选项完成配对'}</div>`));

    const board = imageMatch
      ? h(`<div class="match-board card image-match-board">
          <div class="image-match-layout">
            <div class="col-l image-match-words"></div>
            <div class="col-r image-match-grid"></div>
          </div>
        </div>`)
      : h(`<div class="match-board card">
          <svg id="match-svg"></svg>
          <div class="match-cols">
            <div class="col-l" style="display:flex;flex-direction:column;gap:10px"></div>
            <div class="col-r" style="display:flex;flex-direction:column;gap:10px"></div>
          </div>
        </div>`);
    stage.appendChild(board);

    const colL = board.querySelector('.col-l');
    const colR = board.querySelector('.col-r');

    // 左侧：英文
    shuffle(words).forEach((v) => {
      const btn = h(`<button class="match-item en ${v.type === 'word' ? '' : 'is-phrase'}" data-id="${v.id}" data-side="l">${v.english}</button>`);
      colL.appendChild(btn);
    });

    // 右侧：按题型
    for (const v of shuffle(words)) {
      let btn;
      const phraseCls = v.type === 'word' ? '' : 'is-phrase';
      if (type === 'en2zh') {
        btn = h(`<button class="match-item ${phraseCls}" data-id="${v.id}" data-side="r">${v.chinese}</button>`);
      } else if (type === 'en2img' && v.image) {
        const optionNumber = colR.children.length + 1;
        btn = h(`<button class="match-item image-choice" data-id="${v.id}" data-side="r" aria-label="图片选项 ${optionNumber}"><span class="img-slot"></span></button>`);
        Data.loadIllustration(v.image).then(svg => { if (svg) btn.querySelector('.img-slot').innerHTML = svg; });
      } else if (type === 'listen') {
        btn = h(`<button class="match-item" data-id="${v.id}" data-side="r">
          <span class="audio-btn small" style="pointer-events:none">
            <svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3z"/></svg>
          </span> 听一听</button>`);
      } else {
        btn = h(`<button class="match-item ${phraseCls}" data-id="${v.id}" data-side="r">${v.chinese}</button>`);
      }
      colR.appendChild(btn);
    }

    let selected = null;
    let matched = 0;

    board.addEventListener('click', async (e) => {
      const item = e.target.closest('.match-item');
      if (!item || item.classList.contains('matched')) return;
      const id = item.dataset.id;
      const side = item.dataset.side;

      // 听音题型：点击右侧播放发音
      if (type === 'listen' && side === 'r') {
        const v = Data.vocabById.get(id);
        AudioSys.playVocab(v, Data, {});
      }

      if (!selected) {
        selected = item;
        item.classList.add('selected');
        return;
      }
      if (selected === item) { item.classList.remove('selected'); selected = null; return; }
      if (selected.dataset.side === side) {
        selected.classList.remove('selected');
        selected = item;
        item.classList.add('selected');
        return;
      }

      // 判定
      const sid = selected.dataset.id;
      const pairId = [sid, id].sort().join('|');
      const isFirst = !firstTryMap.has(pairId);
      if (isFirst) firstTryMap.set(pairId, true);

      if (sid === id) {
        // 正确
        selected.classList.remove('selected');
        selected.classList.add('matched');
        item.classList.add('matched');
        drawLine(selected, item);
        AudioSys.sfx('correct');
        app.recordQuestion({ vocabId: sid, level: LEVEL, correct: true, firstTry: isFirst });
        selected = null;
        matched++;
        if (matched === words.length) {
          setTimeout(() => {
            if (round < rounds.length - 1) { round++; showRound(); }
            else finish();
          }, 700);
        }
      } else {
        // 错误：温和反馈，记录首次作答错误
        AudioSys.sfx('wrong');
        item.classList.add('shake');
        selected.classList.add('shake');
        UI.toast('再想一想～', 1200);
        const wrongVocab = selected.dataset.side === 'l' ? sid : id;
        app.recordQuestion({ vocabId: wrongVocab, level: LEVEL, correct: false, firstTry: isFirst });
        setTimeout(() => {
          item.classList.remove('shake');
          selected?.classList.remove('shake', 'selected');
          selected = null;
        }, 350);
      }
    });

    function drawLine(a, b) {
      // 图词配对采用“单词在上、图片网格在下”的布局，不绘制跨区域连线。
      if (board.classList.contains('image-match-board')) return;
      const svg = board.querySelector('#match-svg');
      const br = board.getBoundingClientRect();
      const ar = a.getBoundingClientRect();
      const brr = b.getBoundingClientRect();
      const x1 = ar.right - br.left, y1 = ar.top + ar.height / 2 - br.top;
      const x2 = brr.left - br.left, y2 = brr.top + brr.height / 2 - br.top;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1); line.setAttribute('y1', y1);
      line.setAttribute('x2', x2); line.setAttribute('y2', y2);
      svg.appendChild(line);
    }
  }

  function finish() {
    app.completeLevel(LEVEL);
    stage.innerHTML = '';
    const st = plan.levels[LEVEL].stats;
    const acc = st.first ? Math.round(st.firstCorrect / st.first * 100) : 0;
    completePanel(stage, {
      statsHtml: `<p style="color:var(--ink-soft)">完成 <b>${rounds.length}</b> 组配对 · 首次正确率 <b>${acc}%</b></p>`,
      onRetry: () => { round = 0; app.saveProgress(LEVEL, { round: 0 }); showRound(); },
      onHome: () => app.goHome(),
      onNext: app.nextLevelAfter(LEVEL) ? () => app.gotoLevel(app.nextLevelAfter(LEVEL)) : null
    });
  }

  showRound();
}
