// LEVEL 04 英语小侦探 English to English
import { h, shuffle, sample } from '../util.js';
import { AudioSys } from '../audio.js';
import { UI } from '../ui.js';
import { WordGloss } from '../word-gloss.js';
import { levelHeader, completePanel } from './common.js';

export async function render(container, { Data, plan, app }) {
  const LEVEL = 4;
  let questions = Data.questionsOfUnit(plan.unitId);

  if (!questions.length) {
    container.appendChild(h('<div class="empty-state"><p>本单元英英释义题库编写中，敬请期待。</p></div>'));
    app.completeLevel(LEVEL);
    return;
  }

  // 难度混合排布
  const byDiff = { 1: [], 2: [], 3: [] };
  questions.forEach(q => (byDiff[q.difficulty] || byDiff[2]).push(q));
  questions = [...shuffle(byDiff[1]), ...shuffle(byDiff[2]), ...shuffle(byDiff[3])];
  const maxQ = Math.min(10, questions.length);
  questions = questions.slice(0, maxQ);

  // 短语题：本单元每个短语一题，方向交替（短语没有英文释义，用中文 ↔ 英文短语）
  const chunks = (plan.chunkIds || []).map(id => Data.vocabById.get(id)).filter(Boolean);
  if (chunks.length >= 4) {
    const chunkQs = chunks.map((c, i) => {
      const others = chunks.filter(x => x.id !== c.id);
      const distract = sample(others, 3);
      const zh2en = i % 2 === 0;
      return zh2en
        ? {
            id: `cq-${c.id}`, kind: 'zh2chunk', vocabId: c.id, difficulty: 2,
            prompt: c.chinese,
            options: shuffle([c.english, ...distract.map(d => d.english)]),
            answer: c.english,
            explain: `${c.english}：${c.chinese}`
          }
        : {
            id: `cq-${c.id}`, kind: 'chunk2zh', vocabId: c.id, difficulty: 2,
            prompt: c.english,
            options: shuffle([c.chinese, ...distract.map(d => d.chinese)]),
            answer: c.chinese,
            explain: `${c.english}：${c.chinese}`
          };
    });
    questions = [...questions, ...chunkQs];
  }

  let idx = Math.min(plan.levels[LEVEL].progress.idx || 0, questions.length - 1);
  const stage = h('<div class="level-stage"></div>');
  container.appendChild(stage);

  function vocabOfQuestion(q) {
    if (q.kind === 'def2word') return q.answer;
    if (q.vocabId) return q.vocabId;
    const found = Data.vocabulary.find(v => v.unitId === q.unitId && v.english.toLowerCase() === q.prompt.toLowerCase());
    return found ? found.id : null;
  }

  function showQ() {
    AudioSys.stop();
    document.querySelectorAll('.result-mask').forEach(m => m.remove()); // 清理上一题残留弹窗
    document.querySelectorAll('.confetti').forEach(c => c.remove());   // 清理上一题残留彩带
    WordGloss.close();                                                // 清理上一题残留的释义气泡
    document.querySelectorAll('.word-gloss-pop').forEach(p => p.remove());
    const q = questions[idx];
    app.saveProgress(LEVEL, { idx });
    app.setTopProgress(idx / questions.length);

    const diffStars = UI.stars(q.difficulty, 3);
    const isDef2Word = q.kind === 'def2word';
    const isChunkQ = q.kind === 'zh2chunk' || q.kind === 'chunk2zh';
    const optionIsVocabId = isDef2Word;              // 选项是词汇ID（显示英文单词）
    const optionIsEnglish = isDef2Word || q.kind === 'zh2chunk';
    const promptIsDef = isDef2Word;                  // 题干是英文释义（可点词查义）
    const promptIsEnglish = q.kind === 'word2def' || q.kind === 'chunk2zh';
    const typeTag = {
      def2word: '释义 → 单词', word2def: '单词 → 释义',
      zh2chunk: '中文 → 短语', chunk2zh: '短语 → 中文'
    }[q.kind] || '';
    const subLabel = {
      def2word: '根据释义选单词', word2def: '根据单词选释义',
      zh2chunk: '根据中文选短语', chunk2zh: '根据短语选中文'
    }[q.kind] || '';
    const options = shuffle(q.options.map((opt, i) => ({ id: String(opt), key: 'ABCD'[i] })));
    // 重新分配ABCD标签（随机分布正确答案位置）
    options.forEach((o, i) => o.key = 'ABCD'[i]);

    stage.innerHTML = '';
    stage.appendChild(levelHeader(h('<div></div>'), '第4关 · 英语小侦探',
      `English to English · ${subLabel} · ${idx + 1}/${questions.length}`));

    const promptVocab = promptIsEnglish ? Data.vocabulary.find(v => v.english.toLowerCase() === q.prompt.toLowerCase()) : null;
    const card = h(`<div class="card" style="margin-bottom:14px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span class="tag">难度 ${diffStars}</span>
        <span class="tag">${typeTag}</span>
      </div>
      <div class="${promptIsEnglish ? 'en' : ''}" style="font-size:${promptIsDef ? '1.15rem' : (promptIsEnglish ? (isChunkQ ? '1.5rem' : '2rem') : '1.5rem')};font-weight:${promptIsDef ? '600' : '800'};text-align:center;padding:10px 4px;line-height:1.5">
        ${promptIsDef ? WordGloss.text(q.prompt) : q.prompt}
      </div>
      ${promptIsDef ? '<div class="word-hint">点按释义中的英文单词，可看中文释义</div>' : ''}
    </div>`);
    stage.appendChild(card);

    const optWrap = h(`<div><div class="word-hint">点击选项作答</div></div>`);
    stage.appendChild(optWrap);

    // 作答结果弹窗：答对放彩带，答错弹窗摇晃
    function showResult({ correct, key, ansVocab, defText, explain }) {
      const isLast = idx === questions.length - 1;
      const mask = h(`<div class="modal-mask result-mask">
        <div class="modal result-modal ${correct ? 'is-correct' : 'is-wrong'}" role="dialog" aria-modal="true" aria-label="${correct ? '回答正确' : '回答错误'}">
          <div class="result-head">
            <span class="result-badge">${correct ? '✓' : '✗'}</span>
            <b class="result-title">${correct ? '回答正确' : '正确答案：' + key}</b>
          </div>
          <div id="gq-explain">
            ${ansVocab ? `<div class="result-word"><span class="en">${ansVocab.english}</span> — ${ansVocab.chinese}</div>` : ''}
            ${defText ? `<div class="result-def">${WordGloss.text(defText)}</div>` : ''}
            ${explain ? `<div class="result-explain">${explain}</div>` : ''}
          </div>
          <div class="result-foot">
            <button class="btn btn-primary" id="gq-next">${isLast ? '完成本关 ✓' : '下一题 →'}</button>
          </div>
        </div>
      </div>`);
      document.body.appendChild(mask);
      if (correct) UI.confetti(40);

      const nextBtn = mask.querySelector('#gq-next');
      nextBtn.onclick = () => {
        mask.remove();
        if (idx < questions.length - 1) { idx++; showQ(); }
        else finish();
      };
      nextBtn.focus({ preventScroll: true });
    }

    let answered = false;
    options.forEach(o => {
      const label = optionIsVocabId ? (Data.vocabById.get(o.id)?.english || o.id) : o.id;
      // 选项整条点击即作答：不做点词释义（否则点单词会被释义气泡吞掉点击，无法作答）
      const btn = h(`<button class="option-btn ${optionIsEnglish && isChunkQ ? 'is-phrase' : ''}" data-id="${o.id.replace(/"/g, '&quot;')}">
        <span class="opt-key en">${o.key}</span><span class="${optionIsEnglish ? 'en' : ''}" style="flex:1">${label}</span>
      </button>`);
      btn.onclick = () => {
        if (answered) return;
        answered = true;
        const correct = o.id === String(q.answer);
        const vocabId = vocabOfQuestion(q);
        if (vocabId) app.recordQuestion({ vocabId, level: LEVEL, correct, firstTry: true });

        optWrap.querySelectorAll('.option-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.id === String(q.answer)) b.classList.add('correct');
        });
        if (!correct) btn.classList.add('wrong');

        if (correct) AudioSys.sfx('correct');
        else AudioSys.sfx('wrong');

        // 解析弹窗
        const ansVocab = isDef2Word ? Data.vocabById.get(q.answer) : (isChunkQ ? Data.vocabById.get(q.vocabId) : promptVocab);
        const defText = isDef2Word ? q.prompt : (isChunkQ ? '' : q.answer);
        showResult({
          correct,
          key: options.find(x => x.id === String(q.answer)).key,
          ansVocab,
          defText,
          explain: q.explain || ''
        });
      };
      optWrap.appendChild(btn);
    });
  }

  function finish() {
    app.completeLevel(LEVEL);
    stage.innerHTML = '';
    const st = plan.levels[LEVEL].stats;
    const acc = st.first ? Math.round(st.firstCorrect / st.first * 100) : 0;
    completePanel(stage, {
      statsHtml: `<p style="color:var(--ink-soft)">完成 <b>${questions.length}</b> 道题（含 <b>${questions.filter(q => q.kind === 'zh2chunk' || q.kind === 'chunk2zh').length}</b> 道短语题） · 首次正确率 <b>${acc}%</b></p>`,
      onRetry: () => { idx = 0; app.saveProgress(LEVEL, { idx: 0 }); showQ(); },
      onHome: () => app.goHome(),
      onNext: app.nextLevelAfter(LEVEL) ? () => app.gotoLevel(app.nextLevelAfter(LEVEL)) : null
    });
  }

  showQ();
}
