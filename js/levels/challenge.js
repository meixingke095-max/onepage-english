// LEVEL 05 记忆大挑战 Final Challenge
import { h, shuffle, sample, fmtDur, addDays } from '../util.js';
import { Store } from '../storage.js';
import { AudioSys } from '../audio.js';
import { Review, STATUS_LABEL } from '../review-engine.js';
import { UI } from '../ui.js';
import { Mascot } from '../mascot.js';
import { WordGloss } from '../word-gloss.js';
import { levelHeader, weakFirst } from './common.js';

// 也用于「错词专项复习」（extra 模式）
export async function render(container, { Data, plan, app, extraIds = null }) {
  const LEVEL = 5;
  const unit = Data.unitsById.get(plan?.unitId || Store.state.settings.unitId);

  // 题目池：今日新学 + 到期复习 + 本单元全部短语，薄弱词优先
  let poolIds = extraIds || [...new Set([...plan.wordIds, ...plan.reviewIds, ...(plan.chunkIds || [])])];
  const pool = weakFirst(poolIds).map(id => Data.vocabById.get(id)).filter(Boolean);
  const wordsOnly = pool.filter(v => v.type === 'word');
  const chunkList = pool.filter(v => v.type !== 'word');

  if (pool.length < 4) {
    container.appendChild(h(`<div class="empty-state">
      <div class="mascot-box" id="ce-m"></div><p>还没有足够的学习内容，先去完成前面的关卡吧。</p></div>`));
    Mascot.mount(container.querySelector('#ce-m'), 'encourage', unit?.theme);
    return;
  }

  // 生成综合题目（短语优先各出一题，再补单词题）
  const questions = buildQuestions(Data, pool, wordsOnly, unit, chunkList);
  let idx = 0;
  const results = []; // {vocabId, correct, firstTry:true}
  let requeue = [];   // 本轮答错的词在结束前再次出现
  const autoplayed = new Set(); // 已自动播放过发音的单词（同一个词只在第一次出现时自动播放）

  const stage = h('<div class="level-stage"></div>');
  container.appendChild(stage);

  // 进入题目时自动播放单词发音；切换题目或离开关卡后不再播放
  function autoPlayWord(vocab, anchorEl, btn, delay = 450) {
    setTimeout(() => {
      if (!anchorEl || !anchorEl.isConnected) return; // 题目已切换或已离开本关
      if (btn) btn.classList.add('playing');
      AudioSys.playVocab(vocab, Data, { onend: () => btn && btn.classList.remove('playing') });
    }, delay);
  }

  function showQ() {
    AudioSys.stop();
    const q = questions[idx];
    app.setTopProgress(idx / questions.length);
    stage.innerHTML = '';
    stage.appendChild(levelHeader(h('<div></div>'), extraIds ? '错词专项复习' : '第5关 · 记忆大挑战',
      `Final Challenge · 第 ${idx + 1}/${questions.length} 题`));

    const isPhrase = q.vocab.type !== 'word';
    const typeLabel = {
      en2zh: '选出正确的中文意思',
      zh2en: isPhrase ? '选出正确的英文短语' : '选出正确的英文',
      listen: isPhrase ? '听发音，选出正确的短语' : '听发音，选出正确的单词',
      spell: '补全缺失的字母',
      definition: '选出正确的英文释义'
    }[q.type];

    const card = h(`<div class="card" style="margin-bottom:14px;text-align:center">
      <span class="tag">${typeLabel}</span>
      <div style="margin:14px 0 4px" id="cq-prompt"></div>
    </div>`);
    stage.appendChild(card);
    const promptEl = card.querySelector('#cq-prompt');

    if (q.type === 'en2zh' || q.type === 'zh2en' || q.type === 'definition') {
      promptEl.innerHTML = `<div class="${q.type === 'zh2en' ? '' : 'en'}" style="font-size:1.5rem;font-weight:800;line-height:1.4">${q.type === 'definition' ? WordGloss.text(q.prompt) : q.prompt}</div>
        ${q.type === 'definition' ? '<div class="word-hint" style="margin-top:8px">点按释义中的英文单词，可看中文释义</div>' : ''}`;
      if (q.type === 'en2zh') {
        const v = q.vocab;
        const ab = h('<div style="margin-top:8px"></div>');
        ab.innerHTML = UI.audioButton('small');
        const btn = ab.querySelector('button');
        btn.onclick = () => {
          btn.classList.add('playing');
          AudioSys.playVocab(v, Data, { onend: () => btn.classList.remove('playing') });
        };
        promptEl.appendChild(ab);
        // 第一次跳转到这个单词时自动播放发音（英文已显示，播放不会泄露答案）
        if (Store.state.settings.autoplay && app.userGestured && !autoplayed.has(v.id)) {
          autoplayed.add(v.id);
          autoPlayWord(v, ab, btn);
        }
      }
      // zh2en / definition 题型不自动播放：播放发音会直接泄露正确选项
    } else if (q.type === 'listen') {
      promptEl.innerHTML = `<div style="display:flex;justify-content:center">${UI.audioButton()}</div>
        <div style="color:var(--ink-faint);font-size:.88rem;margin-top:8px">点击播放，仔细听</div>`;
      const btn = promptEl.querySelector('.audio-btn');
      btn.onclick = () => {
        btn.classList.add('playing');
        AudioSys.playVocab(q.vocab, Data, { onend: () => btn.classList.remove('playing') });
      };
      // 听音题必须播放，否则无法作答
      autoplayed.add(q.vocab.id);
      autoPlayWord(q.vocab, promptEl, btn, 500);
    } else if (q.type === 'spell') {
      promptEl.innerHTML = `<div class="en" style="font-size:2rem;font-weight:800;letter-spacing:4px">${q.display}</div>
        <div class="meaning-strong" style="margin-top:8px">${q.vocab.chinese}</div>`;
      // 补全字母题不自动播放：播放发音会泄露缺失的字母
    }

    // 选项
    const optWrap = h('<div><div class="word-hint">根据记忆，点击选项作答</div></div>');
    stage.appendChild(optWrap);
    let answered = false;
    q.options.forEach((opt, i) => {
      const enOpt = q.type === 'zh2en' || q.type === 'listen' || q.type === 'spell';
      const btn = h(`<button class="option-btn ${enOpt && isPhrase && q.type !== 'spell' ? 'is-phrase' : ''}" data-v="${String(opt).replace(/"/g, '&quot;')}">
        <span class="opt-key en">${'ABCD'[i]}</span>
        <span class="${enOpt ? 'en' : ''}" style="flex:1">${opt}</span>
      </button>`);
      btn.onclick = () => {
        if (answered) return;
        answered = true;
        const correct = String(opt) === String(q.answer);
        app.recordQuestion({ vocabId: q.vocab.id, level: LEVEL, correct, firstTry: true });
        results.push({ vocabId: q.vocab.id, correct });
        if (!correct && !requeue.includes(q.vocab.id)) requeue.push(q.vocab.id);

        optWrap.querySelectorAll('.option-btn').forEach(b => {
          b.disabled = true;
          if (b.dataset.v === String(q.answer)) b.classList.add('correct');
        });
        if (!correct) btn.classList.add('wrong');
        if (correct) { AudioSys.sfx('correct'); UI.feedback(true, '答对啦！'); }
        else { AudioSys.sfx('wrong'); UI.toast(`正确答案：${q.answer}`, 1600); }

        setTimeout(() => {
          if (idx < questions.length - 1) { idx++; showQ(); }
          else if (requeue.length) {
            // 答错词汇本轮结束前再次出现（限一轮）
            const again = requeue.map(id => questions.find(x => x.vocab.id === id)).filter(Boolean)
              .map(q0 => ({ ...q0, options: shuffle(q0.options) }));
            requeue = [];
            questions.push(...again.slice(0, 4));
            idx++; showQ();
          }
          else finish();
        }, correct ? 800 : 1400);
      };
      optWrap.appendChild(btn);
    });
  }

  function finish() {
    if (!extraIds) app.completeLevel(LEVEL);
    const total = results.length;
    const correctCount = results.filter(r => r.correct).length;
    const wrongIds = [...new Set(results.filter(r => !r.correct).map(r => r.vocabId))];
    const acc = total ? correctCount / total : 0;
    const starCount = acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;

    // 下一次复习安排
    const t = Store.state.settings.dateOffsetDays;
    const nextDates = {};
    pool.forEach(v => {
      const w = Review.get(v.id);
      if (w?.nextReview) {
        (nextDates[w.nextReview] = nextDates[w.nextReview] || []).push(v.english);
      }
    });

    const dayFinished = !extraIds && app.isAllDone();

    stage.innerHTML = '';
    const panel = h(`<div class="level-stage" style="text-align:center">
      <div style="width:100px;margin:0 auto 6px" id="fin-mascot"></div>
      <h2>${extraIds ? '复习完成！' : dayFinished ? '今日学习全部完成！' : '挑战完成！'}</h2>
      <div class="result-hero big-stars" style="margin:8px 0">${UI.stars(starCount)}</div>
      <div style="font-size:.85rem;color:var(--ink-faint)">星级依据首次作答正确率：≥90% 三星 · ≥70% 两星</div>
      <div class="stat-grid">
        <div class="stat-box"><div class="num en">${pool.length}</div><div class="lbl">今日学习词汇</div></div>
        <div class="stat-box"><div class="num en">${Math.round(acc * 100)}%</div><div class="lbl">首次作答正确率</div></div>
        <div class="stat-box"><div class="num en" style="color:var(--correct)">${correctCount}</div><div class="lbl">答对题数</div></div>
        <div class="stat-box"><div class="num en" style="color:var(--wrong)">${total - correctCount}</div><div class="lbl">答错题数</div></div>
        <div class="stat-box"><div class="num en">${wrongIds.length}</div><div class="lbl">待复习词汇</div></div>
        <div class="stat-box"><div class="num en">${fmtDur(app.todaySeconds())}</div><div class="lbl">今日学习时长</div></div>
      </div>
      ${wrongIds.length ? `<div class="card" style="text-align:left;margin-top:6px">
        <b style="font-size:.95rem">待复习词汇</b>
        <div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:6px">
          ${wrongIds.map(id => { const v = Data.vocabById.get(id); return v ? `<span class="tag tag-warn en">${v.english}</span>` : ''; }).join('')}
        </div></div>` : ''}
      ${Object.keys(nextDates).length ? `<div class="next-review" style="text-align:left">
        <b>下一次复习安排</b><br>
        ${Object.entries(nextDates).sort().slice(0, 3).map(([d, ws]) =>
          `${d}：${ws.slice(0, 4).join('、')}${ws.length > 4 ? ' 等' + ws.length + '个' : ''}`).join('<br>')}
      </div>` : ''}
      <div class="level-foot">
        ${wrongIds.length ? '<button class="btn btn-apricot" id="fin-review">重练错题</button>' : ''}
        <button class="btn btn-primary" id="fin-home">返回首页</button>
        ${!extraIds && !dayFinished && app.nextLevelAfter(LEVEL) ? '<button class="btn btn-warm" id="fin-next">下一关 →</button>' : ''}
        ${dayFinished ? '<button class="btn btn-warm" id="fin-result">查看今日报告</button>' : ''}
      </div>
    </div>`);
    stage.appendChild(panel);
    Mascot.mount(panel.querySelector('#fin-mascot'), 'celebrate', unit?.theme);
    AudioSys.sfx('complete');
    if (dayFinished) { app.finishPlan(); UI.confetti(); }

    const rv = panel.querySelector('#fin-review');
    if (rv) rv.onclick = () => app.startReview(wrongIds);
    panel.querySelector('#fin-home').onclick = () => app.goHome();
    const nx = panel.querySelector('#fin-next');
    if (nx) nx.onclick = () => app.gotoLevel(app.nextLevelAfter(LEVEL));
    const rs = panel.querySelector('#fin-result');
    if (rs) rs.onclick = () => app.navigate('#/result');
  }

  showQ();
}

// 题目生成
function buildQuestions(Data, pool, wordsOnly, unit, chunkList = []) {
  const questions = [];
  const zhPool = pool.map(v => v.chinese);
  const enPool = pool.map(v => v.english);
  const defQuestions = Data.questionsOfUnit(unit.id);
  const pick3 = (arr, exclude) => {
    const cand = arr.filter(x => x !== exclude);
    return sample(cand, Math.min(3, cand.length));
  };

  // 1) 本单元每个短语各出一题（英译中 / 中译英 / 听音 轮换）
  const chunkTypes = ['en2zh', 'zh2en', 'listen'];
  chunkList.forEach((v, i) => {
    const type = chunkTypes[i % chunkTypes.length];
    if (type === 'en2zh') {
      const distract = pick3(zhPool, v.chinese);
      if (distract.length < 3) return;
      questions.push({ type, vocab: v, prompt: v.english, options: shuffle([v.chinese, ...distract]), answer: v.chinese });
    } else if (type === 'zh2en') {
      const distract = pick3(enPool, v.english);
      if (distract.length < 3) return;
      questions.push({ type, vocab: v, prompt: v.chinese, options: shuffle([v.english, ...distract]), answer: v.english });
    } else {
      const distract = pick3(enPool, v.english);
      if (distract.length < 3) return;
      questions.push({ type, vocab: v, prompt: '', options: shuffle([v.english, ...distract]), answer: v.english });
    }
  });

  // 2) 单词题补足
  const maxN = Math.min(12, Math.max(6, wordsOnly.length + 2));
  const types = ['en2zh', 'zh2en', 'listen', 'en2zh', 'spell', 'definition', 'zh2en', 'listen', 'en2zh', 'spell', 'zh2en', 'definition'];
  const wordPool = wordsOnly.length ? wordsOnly : pool;

  let ti = 0;
  const usedVocab = new Set();
  while (questions.length < chunkList.length + maxN && ti < types.length + wordPool.length) {
    const type = types[ti % types.length];
    ti++;
    // 轮选词汇（薄弱优先，尽量不重复）
    const v = wordPool.find(x => !usedVocab.has(x.id + type)) || wordPool[questions.length % wordPool.length];
    if (!v) break;
    usedVocab.add(v.id + type);

    if (type === 'en2zh') {
      const distract = pick3(zhPool, v.chinese);
      if (distract.length < 3) continue;
      questions.push({ type, vocab: v, prompt: v.english, options: shuffle([v.chinese, ...distract]), answer: v.chinese });
    } else if (type === 'zh2en') {
      if (v.type !== 'word') continue;
      const distract = pick3(enPool, v.english);
      if (distract.length < 3) continue;
      questions.push({ type, vocab: v, prompt: v.chinese, options: shuffle([v.english, ...distract]), answer: v.english });
    } else if (type === 'listen') {
      if (v.type !== 'word') continue;
      const distract = pick3(enPool, v.english);
      if (distract.length < 3) continue;
      questions.push({ type, vocab: v, prompt: '', options: shuffle([v.english, ...distract]), answer: v.english });
    } else if (type === 'spell') {
      if (v.type !== 'word' || !/^[a-zA-Z]{3,10}$/.test(v.english)) continue;
      const pos = 1 + Math.floor(Math.random() * (v.english.length - 2));
      const missing = v.english[pos];
      const display = v.english.slice(0, pos) + '＿' + v.english.slice(pos + 1);
      const letters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(l => l !== missing.toLowerCase());
      const distract = sample(letters, 3);
      questions.push({ type, vocab: v, prompt: '', display, options: shuffle([missing, ...distract]), answer: missing });
    } else if (type === 'definition') {
      const dq = defQuestions.find(q => q.kind === 'def2word' && q.answer === v.id);
      if (!dq) continue;
      const opts = dq.options.map(id => Data.vocabById.get(id)?.english || id);
      questions.push({ type, vocab: v, prompt: dq.prompt, options: shuffle(opts), answer: v.english });
    }
  }
  return questions;
}
