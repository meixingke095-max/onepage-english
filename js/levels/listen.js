// LEVEL 01 耳朵热身站 Listen & Repeat
import { h } from '../util.js';
import { Store } from '../storage.js';
import { AudioSys } from '../audio.js';
import { Review } from '../review-engine.js';
import { Mascot } from '../mascot.js';
import { UI } from '../ui.js';
import { WordGloss } from '../word-gloss.js';
import { levelHeader, completePanel, audioBadge, letterCard } from './common.js';
import { peelAway, dropIn, reducedMotion } from '../motion.js?v=20261206-1';

export async function render(container, { Data, plan, app }) {
  const LEVEL = 1;
  // 今日单词 + 到期复习 + 本单元全部短语（去重）
  const ids = [...new Set([...plan.wordIds, ...plan.reviewIds, ...(plan.chunkIds || [])])];
  const words = ids.map(id => Data.vocabById.get(id)).filter(Boolean);
  const unit = Data.unitsById.get(plan.unitId);

  if (!words.length) {
    container.appendChild(h('<div class="empty-state"><p>今天没有需要听读的词汇。</p></div>'));
    return;
  }

  let idx = Math.min(plan.levels[LEVEL].progress.idx || 0, words.length - 1);
  let zhHidden = false;

  const stage = h('<div class="level-stage"></div>');
  container.appendChild(stage);

  // 把当前卡片克隆成绝对定位的“贴纸”，供揭起飞出动效使用
  function takeGhost() {
    const old = stage.querySelector('.wordcard');
    if (!old || reducedMotion()) return null;
    const r = old.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const ghost = old.cloneNode(true);
    ghost.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    ghost.classList.add('peel-ghost');
    ghost.style.left = `${r.left - s.left}px`;
    ghost.style.top = `${r.top - s.top}px`;
    ghost.style.width = `${r.width}px`;
    ghost.style.height = `${r.height}px`;
    return ghost;
  }

  // dir: 1 下一词 / -1 上一词 / 0 首次进入（无切换动效）
  async function showCard(dir = 0) {
    AudioSys.stop();
    const v = words[idx];
    zhHidden = false;
    app.saveProgress(LEVEL, { idx });
    app.setTopProgress(idx / words.length);

    stage.querySelectorAll('.peel-ghost').forEach(g => g.remove()); // 清理上一轮未播完的贴纸
    const ghost = dir ? takeGhost() : null;
    stage.innerHTML = '';
    if (ghost) stage.appendChild(ghost);
    stage.appendChild(levelHeader(h('<div></div>'), '第1关 · 耳朵热身站', 'Listen & Repeat · 听一听，跟着读'));

    const isWord = v.type === 'word';
    const firstCh = (v.english[0] || 'A');
    const letterChip = `<span class="fc-letter en">${firstCh.toUpperCase()}${firstCh.toLowerCase()}</span>`;
    const unitTag = `<span class="fc-unit en">UNIT ${unit?.order || ''}</span>`;
    const wordHtml = isWord && v.english.length > 1
      ? `<span class="fc-first">${v.english[0]}</span>${v.english.slice(1)}` : v.english;

    const card = h(`<div class="wordcard flashcard">
      <div class="fc-top">${letterChip}${unitTag}</div>
      <div class="illus-wrap ${v.image ? 'has-art' : ''}" id="wc-illus">${v.image ? '' : letterCard(v, unit?.accent)}</div>
      <div class="word-en en fc-word">${wordHtml}</div>
      <div class="fc-pill">
        ${v.phonetic ? `<span class="word-phonetic en">${v.phonetic}</span><span class="fc-dot">·</span>` : ''}
        <span class="word-zh" id="wc-zh">${v.chinese}</span>
      </div>
      ${v.example ? `<div class="word-example en fc-example" id="wc-example">
        <div>${WordGloss.text(v.example)}</div>
        <button type="button" class="btn btn-sm btn-ghost example-speak" id="wc-example-play" aria-label="朗读例句">${UI.icon('speaker', 16)} 朗读例句</button>
        <div class="word-hint" style="margin:6px 0 0">点按例句中的单词看释义</div>
      </div>` : ''}
      <div class="fc-foot">
        <div class="fc-audio">
          ${UI.audioButton()}
          ${UI.wave()}
        </div>
        <div class="repeat-dots"><i></i><i></i><i></i></div>
        <div class="word-type-chip">${isWord ? '<span class="tag">单词</span>' : v.type === 'chunk' ? '<span class="tag">语块</span>' : '<span class="tag">句型</span>'} ${audioBadge(v, Data)}</div>
      </div>
    </div>`);
    stage.appendChild(card);

    const exampleBtn = card.querySelector('#wc-example-play');
    if (exampleBtn) {
      exampleBtn.onclick = () => {
        card.querySelector('.audio-btn')?.classList.remove('playing');
        card.querySelector('.wave')?.classList.remove('on');
        exampleBtn.classList.add('playing');
        AudioSys.playExample(v, { rate: 0.8 }).then(result => {
          exampleBtn.classList.remove('playing');
          if (result.unavailable) UI.toast('当前浏览器不支持例句朗读');
        });
      };
    }

    // 插画
    if (v.image) {
      const svg = await Data.loadIllustration(v.image);
      if (svg) card.querySelector('#wc-illus').innerHTML = svg;
    }

    // 贴纸揭起切换：旧卡卷角飞出，新卡落下贴平
    if (ghost) peelAway(ghost, { dir });
    if (dir) dropIn(card, { dir });

    // 阶段提示
    const phases = h(`<div class="listen-phase">
      <span class="phase-chip" data-p="1">① 听 Listen</span>
      <span class="phase-chip" data-p="2">② 读 Repeat</span>
      <span class="phase-chip" data-p="3">③ 想 Recall</span>
      <span class="phase-chip" data-p="4">④ 评 Check</span>
    </div>`);
    stage.appendChild(phases);

    // 操作区
    const ops = h(`<div class="listen-ops">
      <div class="listen-ops-row">
        <button class="btn btn-sm btn-warm" id="op-repeat">🔊 再听一遍</button>
        <button class="btn btn-sm" id="op-recall">考考我（隐藏中文）</button>
      </div>
      <div class="self-check" id="op-check" hidden>
        <button class="btn btn-primary" id="op-known">我记住了 ✓</button>
        <button class="btn btn-apricot" id="op-unknown">还不熟悉</button>
      </div>
    </div>`);
    stage.appendChild(ops);

    // 导航
    const nav = h(`<div class="listen-nav">
      <button class="btn btn-sm btn-ghost" id="nav-prev" ${idx === 0 ? 'disabled' : ''}>← 上一词</button>
      <span class="listen-progress en">${idx + 1} / ${words.length}</span>
      <button class="btn btn-sm btn-ghost" id="nav-next">${idx === words.length - 1 ? '完成本关 ✓' : '下一词 →'}</button>
    </div>`);
    stage.appendChild(nav);

    // 小纸页提示
    const tip = h(`<div class="listen-tip">
      <span id="listen-mascot" class="listen-mascot"></span><span id="listen-tip">点一下黄色按钮，仔细听发音</span>
    </div>`);
    stage.appendChild(tip);
    Mascot.mount(tip.querySelector('#listen-mascot'), 'listen', unit?.theme);

    const dots = Array.from(card.querySelectorAll('.repeat-dots i'));
    const waveEl = card.querySelector('.wave');
    const audioBtn = card.querySelector('.audio-btn');
    const setPhase = (p) => phases.querySelectorAll('.phase-chip').forEach(c => c.classList.toggle('on', +c.dataset.p <= p));

    function playOnce(afterRepeat) {
      audioBtn.classList.add('playing');
      waveEl.classList.add('on');
      Mascot.setState(tip.querySelector('#listen-mascot'), 'listen', unit?.theme);
      AudioSys.playVocab(v, Data, {
        onend: () => {
          audioBtn.classList.remove('playing');
          waveEl.classList.remove('on');
          if (afterRepeat) {
            // 跟读等待：逐个点亮进度圆点
            setPhase(2);
            tip.querySelector('#listen-tip').textContent = '轮到你了，跟着读一遍！';
            Mascot.setState(tip.querySelector('#listen-mascot'), 'point', unit?.theme);
            const wait = Store.state.settings.repeatWait;
            dots.forEach((d, i) => setTimeout(() => d.classList.add('on'), (wait * 1000 / 3) * (i + 1)));
            setTimeout(() => {
              setPhase(3);
              tip.querySelector('#listen-tip').textContent = '你还记得它的意思吗？点「考考我」试试';
            }, wait * 1000 + 400);
          }
        }
      });
      setPhase(1);
    }

    audioBtn.onclick = () => playOnce(true);
    ops.querySelector('#op-repeat').onclick = () => playOnce(true);
    ops.querySelector('#op-recall').onclick = (e) => {
      zhHidden = !zhHidden;
      card.querySelector('#wc-zh').style.visibility = zhHidden ? 'hidden' : 'visible';
      e.target.textContent = zhHidden ? '显示中文释义' : '考考我（隐藏中文）';
      if (zhHidden) {
        setPhase(4);
        ops.querySelector('#op-check').hidden = false;
        tip.querySelector('#listen-tip').textContent = '想起来了吗？给自己一个评价吧';
      }
    };
    ops.querySelector('#op-known').onclick = () => { Review.selfRate(v.id, true); app.markWordSeen(v.id); goNext(); };
    ops.querySelector('#op-unknown').onclick = () => {
      Review.selfRate(v.id, false);
      app.markWordSeen(v.id);
      UI.toast('已加入待复习队列，稍后再练');
      goNext();
    };

    nav.querySelector('#nav-prev').onclick = () => { if (idx > 0) { idx--; showCard(-1); } };
    nav.querySelector('#nav-next').onclick = () => goNext();

    function goNext() {
      if (idx < words.length - 1) { idx++; showCard(1); }
      else finish();
    }

    // 自动播放（由用户交互进入页面后触发，符合浏览器自动播放策略）
    if (Store.state.settings.autoplay && app.userGestured) playOnce(true);
  }

  function finish() {
    AudioSys.stop();
    app.completeLevel(LEVEL);
    const ghost = takeGhost();
    stage.innerHTML = '';
    if (ghost) { stage.appendChild(ghost); peelAway(ghost, { dir: 1 }); }
    completePanel(stage, {
      statsHtml: `<p style="color:var(--ink-soft)">听读了 <b>${words.length}</b> 个词汇/语块</p>`,
      onRetry: () => { idx = 0; app.saveProgress(LEVEL, { idx: 0 }); showCard(0); },
      onHome: () => app.goHome(),
      onNext: app.nextLevelAfter(LEVEL) ? () => app.gotoLevel(app.nextLevelAfter(LEVEL)) : null
    });
  }

  showCard();
}
