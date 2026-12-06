// 应用入口与路由
import { $, h, today, fmtDur, weekdayCn, diffDays } from './util.js';
import { Store } from './storage.js';
import { loadData } from './data-loader.js';
import { AudioSys } from './audio.js';
import { Mascot } from './mascot.js';
import { UI } from './ui.js';
import { Engine, LEVEL_STATE } from './learning-engine.js';
import { Review, STATUS_LABEL } from './review-engine.js';
import { Stats } from './statistics.js';
import { WordGloss } from './word-gloss.js';

import * as L1 from './levels/listen.js?v=20261205-7';
import * as L2 from './levels/match.js?v=20261205-7';
import * as L3 from './levels/spell.js?v=20261205-7';
import * as L4 from './levels/guess.js?v=20261205-7';
import * as L5 from './levels/challenge.js?v=20261205-7';
import * as L6 from './levels/sentence.js?v=20261205-7';

const LEVEL_MODULES = { 1: L1, 2: L2, 3: L3, 4: L4, 5: L5, 6: L6 };

let Data = null;
let reviewIds = null;   // 错词专项复习

const app = {
  userGestured: false,
  navigate(hash) { location.hash = hash; },
  goHome() { location.hash = '#/home'; },
  gotoLevel(n) { location.hash = '#/level/' + n; },
  nextLevelAfter(n) { return Engine.nextLevel(currentPlan(), n); },
  isAllDone() { return Engine.allDone(currentPlan()); },
  finishPlan() { Engine.finishPlan(currentPlan()); },
  saveProgress(level, patch) { Engine.saveProgress(currentPlan(), level, patch); },
  completeLevel(level) { Engine.completeLevel(currentPlan(), level); },
  recordQuestion(q) { Engine.recordQuestion(currentPlan(), q); },
  markWordSeen(vocabId) {
    const plan = currentPlan();
    const h = Store.state.history[plan.date] || (Store.state.history[plan.date] = { seconds: 0, levelsDone: [], wordsLearned: [], wrongIds: [], firstTryTotal: 0, firstTryCorrect: 0, finished: false });
    if (!h.wordsLearned.includes(vocabId)) h.wordsLearned.push(vocabId);
    Store.save();
  },
  setTopProgress(pct) {
    const bar = $('#top-progress-fill');
    if (bar) bar.style.width = Math.round(pct * 100) + '%';
  },
  todaySeconds() {
    return (Store.state.history[Engine.today()]?.seconds) || 0;
  },
  startReview(ids) { reviewIds = ids; location.hash = '#/review'; }
};

function currentPlan() {
  return Engine.ensurePlan(Data);
}

// ---------------- 路由 ----------------
function route() {
  AudioSys.stop();
  WordGloss.close();
  window.scrollTo(0, 0);
  UI.setLevelMode(false);
  document.querySelectorAll('.result-mask').forEach(m => m.remove()); // 清理关卡弹窗残留
  document.querySelectorAll('.confetti').forEach(c => c.remove());   // 清理彩带残留
  const hash = location.hash || '#/home';
  const view = $('#view');
  view.innerHTML = '';
  reviewIds = hash === '#/review' ? reviewIds : null;

  const unit = Engine.currentUnit(Data);

  if (hash.startsWith('#/level/')) {
    const n = +hash.split('/')[2];
    if (!unit) { location.hash = '#/units'; return; }
    renderLevel(view, n);
    return;
  }
  switch (hash) {
    case '#/units': renderUnits(view); setNav('learn'); break;
    case '#/home':
      if (!unit) { location.hash = '#/units'; return; }
      renderHome(view); setNav('learn'); break;
    case '#/result':
      if (!unit) { location.hash = '#/units'; return; }
      renderResult(view); setNav('learn'); break;
    case '#/profile': renderProfile(view); setNav('profile'); break;
    case '#/review':
      if (!unit || !reviewIds?.length) { location.hash = '#/home'; return; }
      UI.setLevelMode(true);
      view.appendChild(h(UI.topbar('错词专项复习', 0)));
      $('#topbar-back').onclick = () => { location.hash = '#/profile'; };
      $('#topbar-back').id = 'topbar-back';
      view.querySelector('.progress-fill').id = 'top-progress-fill';
      L5.render(view, { Data, plan: currentPlan(), app, extraIds: reviewIds });
      break;
    default: location.hash = unit ? '#/home' : '#/units';
  }
}

function setNav(active) {
  $$('.bottom-nav .nav-item').forEach(n => n.classList.toggle('active', n.dataset.tab === active));
}
function $$(s, r) { return Array.from((r || document).querySelectorAll(s)); }

// ---------------- 关卡页 ----------------
async function renderLevel(view, n) {
  const plan = currentPlan();
  const st = Engine.levelState(plan, n);
  if (st === 'pending') { UI.toast('本关内容编写中，敬请期待'); location.hash = '#/home'; return; }
  if (st === LEVEL_STATE.LOCKED) { UI.toast('先完成上一关才能解锁哦'); location.hash = '#/home'; return; }

  UI.setLevelMode(true);
  const names = { 1: '第1关 · 耳朵热身站', 2: '第2关 · 单词连连看', 3: '第3关 · 字母修理铺', 4: '第4关 · 英语小侦探', 5: '第5关 · 记忆大挑战', 6: '第6关 · 句型拼拼乐' };
  const top = h(UI.topbar(names[n], 0));
  top.querySelector('.progress-fill').id = 'top-progress-fill';
  view.appendChild(top);
  top.querySelector('#topbar-back').onclick = () => { AudioSys.stop(); location.hash = '#/home'; };

  const body = h('<div class="level-body"></div>');
  view.appendChild(body);
  await LEVEL_MODULES[n].render(body, { Data, plan, app });
}

// ---------------- 单元选择 ----------------
function renderUnits(view) {
  const s = Store.state.settings;
  const page = h('<div class="page-enter"></div>');
  view.appendChild(page);

  page.appendChild(h(`<div class="brand-head">
    <div class="brand-logo"></div>
    <div class="brand-name">一页学习社<small>ONE PAGE ENGLISH</small></div>
    <div class="brand-slogan">每天一页，进步一点。</div>
  </div>`));

  page.appendChild(h(`<h2 class="sec-title">选择学习单元 <span class="sec-extra">选择教材与单元开始今日学习</span></h2>`));

  // 年级/教材/学期选择
  const grades = Data.curriculum.grades || [];
  const textbooks = Data.curriculum.textbooks || [];
  const picker = h('<div></div>');
  page.appendChild(picker);

  function renderPicker() {
    picker.innerHTML = '';
    const gRow = h('<div class="picker-row"></div>');
    grades.forEach(g => gRow.appendChild(h(`<button class="picker-chip ${s.grade === g.id ? 'active' : ''}">${g.label}</button>`)));
    picker.appendChild(gRow);

    const tRow = h('<div class="picker-row"></div>');
    textbooks.forEach(t => {
      const b = h(`<button class="picker-chip ${s.textbookId === t.id ? 'active' : ''}">${t.label}</button>`);
      b.onclick = () => { s.textbookId = t.id; s.termId = t.terms[0].id; Store.save(); renderPicker(); renderList(); };
      tRow.appendChild(b);
    });
    picker.appendChild(tRow);

    const tb = textbooks.find(t => t.id === s.textbookId);
    const termRow = h('<div class="picker-row"></div>');
    (tb?.terms || []).forEach(term => {
      const b = h(`<button class="picker-chip ${s.termId === term.id ? 'active' : ''}">${term.label}</button>`);
      b.onclick = () => { s.termId = term.id; Store.save(); renderPicker(); renderList(); };
      termRow.appendChild(b);
    });
    picker.appendChild(termRow);
  }

  const list = h('<div class="unit-list"></div>');
  page.appendChild(list);

  function renderList() {
    list.innerHTML = '';
    const tb = textbooks.find(t => t.id === s.textbookId);
    const term = tb?.terms.find(t => t.id === s.termId);
    const unitIds = term?.unitIds || [];
    unitIds.forEach(uid => {
      const u = Data.unitsById.get(uid);
      if (!u) return;
      const prog = Stats.unitProgress(uid, Data);
      const pct = prog.total ? Math.round(prog.learned / prog.total * 100) : 0;
      const isCurrent = s.unitId === uid;
      const card = h(`<button class="unit-card ${isCurrent ? 'current' : ''}" aria-label="学习第${u.order}单元 ${u.title}，${u.titleZh}">
        <span class="unit-cover">
          <img src="${u.image}" alt="${u.imageAlt}" width="1200" height="720" loading="lazy" decoding="async">
          <span class="unit-badge" style="background:${u.accent}">${u.order}</span>
          ${isCurrent ? '<span class="tag tag-ok unit-current">学习中</span>' : ''}
        </span>
        <span class="unit-body">
          <span class="unit-title en">${u.title}</span>
          <span class="unit-zh">${u.titleZh}</span>
          <span class="unit-meta">
            <span>已学 ${prog.learned}/${prog.total} 词</span>
            ${prog.review ? `<span style="color:var(--wrong)">待复习 ${prog.review}</span>` : ''}
            ${u.status === 'preview' ? '<span class="tag tag-warn">部分关卡待更新</span>' : ''}
          </span>
          <span class="unit-progress"><i style="width:${pct}%"></i></span>
        </span>
      </button>`);
      card.onclick = () => {
        s.unitId = uid;
        Store.save();
        Engine.ensurePlan(Data);
        location.hash = '#/home';
      };
      list.appendChild(card);
    });
    if (!unitIds.length) list.appendChild(h('<div class="empty-state"><p>该学期内容待更新。</p></div>'));
  }

  renderPicker();
  renderList();
}

// ---------------- 每日任务首页 ----------------
function renderHome(view) {
  const unit = Engine.currentUnit(Data);
  const plan = currentPlan();
  const page = h('<div class="page-enter"></div>');
  view.appendChild(page);

  page.appendChild(h(`<div class="brand-head">
    <div class="brand-logo"></div>
    <div class="brand-name">一页学习社<small>ONE PAGE ENGLISH</small></div>
    <button class="tag" id="switch-unit" style="cursor:pointer">切换单元</button>
  </div>`));
  page.querySelector('#switch-unit').onclick = () => { location.hash = '#/units'; };

  // 当前单元主题横幅
  page.appendChild(h(`<section class="unit-hero" aria-label="当前单元：${unit.titleZh}">
    <img src="${unit.image}" alt="${unit.imageAlt}" width="1200" height="720" decoding="async">
    <div class="unit-hero-copy">
      <span class="unit-hero-kicker en">UNIT ${unit.order}</span>
      <strong class="unit-hero-title en">${unit.title}</strong>
      <span class="unit-hero-zh">${unit.titleZh}</span>
    </div>
  </section>`));

  // 小纸页欢迎
  const doneCount = Object.values(plan.levels).filter(l => l.status === LEVEL_STATE.DONE).length;
  const greetText = plan.finished ? '今天的任务全部完成啦，你真棒！' :
    doneCount > 0 ? `已经完成 ${doneCount} 关啦，继续加油！` : '早上好呀！准备好开始今天的英语闯关了吗？';
  const welcome = h(`<div class="welcome">
    <div class="mascot-box" id="home-mascot"></div>
    <div class="bubble">${greetText}<br><span style="color:var(--ink-faint);font-size:.85rem">${unit.titleZh} · ${plan.focusLabel}</span></div>
  </div>`);
  page.appendChild(welcome);
  Mascot.mount(welcome.querySelector('#home-mascot'), plan.finished ? 'celebrate' : 'wave', unit.theme);

  // 今日概览
  page.appendChild(h(`<h3 class="sec-title">今日学习任务 <span class="sec-extra">${plan.date} 周${weekdayCn(plan.date)}</span></h3>`));
  page.appendChild(h(`<div class="today-summary">
    <div class="stat-box"><div class="num en">${plan.wordIds.length}</div><div class="lbl">今日新词</div></div>
    <div class="stat-box"><div class="num en">${Engine.planChunkIds(plan).length}</div><div class="lbl">本单元短语</div></div>
    <div class="stat-box"><div class="num en">${Engine.planStemIds(plan).length}</div><div class="lbl">本单元句型</div></div>
    <div class="stat-box"><div class="num en">${plan.reviewIds.length}</div><div class="lbl">待复习词汇</div></div>
    <div class="stat-box"><div class="num en">~${Engine.estimatedMinutes(plan)}′</div><div class="lbl">预计时长</div></div>
  </div>`));

  // 本周日历
  const week = Engine.weekStrip();
  const strip = h('<div class="week-strip"></div>');
  const wdNames = ['一', '二', '三', '四', '五', '六', '日'];
  week.forEach((d, i) => {
    strip.appendChild(h(`<div class="week-day ${d.isToday ? 'today' : ''} ${d.learned ? 'learned' : ''}">
      ${wdNames[i]}<b>${+d.date.slice(8)}</b>${d.learned ? '✓' : ''}
    </div>`));
  });
  page.appendChild(strip);

  // 五关路径
  page.appendChild(h(`<h3 class="sec-title">闯关路线 <span class="sec-extra">完成上一关解锁下一关</span></h3>`));
  const cfgLevels = Data.plansConfig.levels || [];
  const path = h('<div class="path-list"></div>');
  for (let n = 1; n <= 6; n++) {
    const st = Engine.levelState(plan, n);
    const cfg = cfgLevels.find(l => l.level === n) || { name: '第' + n + '关', nameEn: '' };
    const stateHtml = {
      locked: `<span class="tag">${UI.icon('lock', 14)} 未解锁</span>`,
      ready: '<span class="tag tag-warn">等待开始</span>',
      active: '<span class="tag tag-demo">正在学习</span>',
      done: '<span class="tag tag-ok">✓ 已完成</span>',
      pending: '<span class="tag">待更新</span>'
    }[st] || '';
    const node = h(`<button class="path-node st-${st}" ${st === 'locked' || st === 'pending' ? 'disabled' : ''}>
      <span class="node-num">${st === 'done' ? '✓' : n}</span>
      <span><span class="node-name">${cfg.name}</span><br><span class="node-en en">${cfg.nameEn}</span></span>
      <span class="node-state">${stateHtml}</span>
    </button>`);
    if (st !== 'locked' && st !== 'pending') {
      node.onclick = () => { app.userGestured = true; location.hash = '#/level/' + n; };
    }
    path.appendChild(node);
  }
  page.appendChild(path);

  // 开始/继续按钮
  const nextLv = [1, 2, 3, 4, 5, 6].find(n => {
    const st = Engine.levelState(plan, n);
    return st === LEVEL_STATE.READY || st === LEVEL_STATE.ACTIVE;
  });
  const cta = h('<div style="margin-top:20px"></div>');
  if (plan.finished) {
    cta.appendChild(h(`<button class="btn btn-primary btn-block" id="cta">查看今日学习报告 ✓</button>`));
    cta.querySelector('#cta').onclick = () => { location.hash = '#/result'; };
    const extra = h(`<button class="btn btn-ghost btn-block" style="margin-top:10px">额外错词复习</button>`);
    extra.onclick = () => {
      const allIds = Data.vocabOfUnit(unit.id).map(v => v.id);
      const ids = Review.reviewQueue(allIds);
      if (!ids.length) { UI.toast('太棒了，目前没有需要复习的错词'); return; }
      app.startReview(ids);
    };
    cta.appendChild(extra);
  } else if (nextLv) {
    cta.appendChild(h(`<button class="btn btn-primary btn-block" id="cta" style="font-size:1.15rem;min-height:56px">
      ${doneCount ? '继续学习' : '开始学习'} · 第${nextLv}关 →</button>`));
    cta.querySelector('#cta').onclick = () => { app.userGestured = true; location.hash = '#/level/' + nextLv; };
  } else {
    cta.appendChild(h(`<button class="btn btn-primary btn-block" id="cta">完成今日任务 ✓</button>`));
    cta.querySelector('#cta').onclick = () => { Engine.finishPlan(plan); UI.confetti(); route(); };
  }
  page.appendChild(cta);
}

// ---------------- 学习结果页 ----------------
function renderResult(view) {
  const unit = Engine.currentUnit(Data);
  const plan = currentPlan();
  const t = Engine.today();
  const hst = Stats.dayRecord(t) || {};
  const acc = hst.firstTryTotal ? Math.round(hst.firstTryCorrect / hst.firstTryTotal * 100) : 0;
  const starCount = acc >= 90 ? 3 : acc >= 70 ? 2 : 1;
  const wrongIds = hst.wrongIds || [];

  const page = h(`<div class="page-enter result-hero"></div>`);
  view.appendChild(page);
  page.appendChild(h(`<div style="width:110px;margin:10px auto 4px" id="rs-mascot"></div>`));
  Mascot.mount(page.querySelector('#rs-mascot'), 'celebrate', unit.theme);
  page.appendChild(h(`<h2 style="text-align:center">${plan.finished ? '今日学习完成！' : '今日学习进行中'}</h2>
    <div style="text-align:center;margin:6px 0" class="big-stars">${UI.stars(starCount)}</div>
    <div style="text-align:center;font-size:.82rem;color:var(--ink-faint)">星级依据今日首次作答正确率</div>`));

  page.appendChild(h(`<div class="stat-grid">
    <div class="stat-box"><div class="num en">${plan.wordIds.length + plan.reviewIds.length}</div><div class="lbl">今日学习词汇</div></div>
    <div class="stat-box"><div class="num en">${acc}%</div><div class="lbl">首次作答正确率</div></div>
    <div class="stat-box"><div class="num en" style="color:var(--correct)">${hst.firstTryCorrect || 0}</div><div class="lbl">正确题目</div></div>
    <div class="stat-box"><div class="num en" style="color:var(--wrong)">${(hst.firstTryTotal || 0) - (hst.firstTryCorrect || 0)}</div><div class="lbl">错误题目</div></div>
    <div class="stat-box"><div class="num en">${wrongIds.length}</div><div class="lbl">待复习词汇</div></div>
    <div class="stat-box"><div class="num en">${fmtDur(app.todaySeconds())}</div><div class="lbl">今日学习时长</div></div>
  </div>`));

  if (wrongIds.length) {
    const box = h('<div class="card"><b>今日错词</b><div style="margin-top:8px;display:flex;flex-direction:column;gap:6px"></div></div>');
    const inner = box.lastElementChild;
    wrongIds.forEach(id => {
      const v = Data.vocabById.get(id);
      if (!v) return;
      const w = Review.get(id);
      inner.appendChild(h(`<div style="display:flex;align-items:center;gap:10px">
        <span class="en" style="font-weight:800">${v.english}</span>
        <span style="color:var(--ink-soft);font-size:.9rem">${v.chinese}</span>
        <span class="tag tag-warn" style="margin-left:auto">${STATUS_LABEL[w?.status] || ''} ${w?.nextReview ? '· ' + w.nextReview + ' 复习' : ''}</span>
      </div>`));
    });
    page.appendChild(box);
  }

  const btns = h(`<div class="level-foot" style="margin-top:18px">
    ${wrongIds.length ? '<button class="btn btn-apricot" id="rs-review">复习今日错词</button>' : ''}
    <button class="btn btn-primary" id="rs-home">返回首页</button>
  </div>`);
  page.appendChild(btns);
  btns.querySelector('#rs-home').onclick = () => { location.hash = '#/home'; };
  const rv = btns.querySelector('#rs-review');
  if (rv) rv.onclick = () => app.startReview(wrongIds);
}

// ---------------- 我的页面 ----------------
function renderProfile(view) {
  const page = h('<div class="page-enter"></div>');
  view.appendChild(page);
  const ov = Stats.overview(Data);

  page.appendChild(h(`<div class="brand-head">
    <div class="brand-logo"></div>
    <div class="brand-name">我的学习<small>PROFILE</small></div>
  </div>`));

  page.appendChild(h('<h3 class="sec-title">学习概览</h3>'));
  page.appendChild(h(`<div class="stat-grid">
    <div class="stat-box"><div class="num en">${ov.days}</div><div class="lbl">累计学习天数</div></div>
    <div class="stat-box"><div class="num">${ov.minutesText}</div><div class="lbl">累计学习时长</div></div>
    <div class="stat-box"><div class="num en">${ov.tasks}</div><div class="lbl">已完成任务</div></div>
    <div class="stat-box"><div class="num en">${ov.learned}</div><div class="lbl">已学习词汇</div></div>
    <div class="stat-box"><div class="num en">${ov.familiar}</div><div class="lbl">初步掌握</div></div>
    <div class="stat-box"><div class="num en">${ov.mastered}</div><div class="lbl">稳定掌握</div></div>
  </div>`));

  // 学习日历
  page.appendChild(h('<h3 class="sec-title">学习日历</h3>'));
  const calBox = h('<div class="card"></div>');
  page.appendChild(calBox);
  let calDate = new Date();
  calDate.setDate(calDate.getDate() + Store.state.settings.dateOffsetDays);

  function renderCal() {
    const y = calDate.getFullYear(), m = calDate.getMonth();
    calBox.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
      <button class="btn btn-sm btn-ghost" id="cal-prev">←</button>
      <b>${y}年${m + 1}月</b>
      <button class="btn btn-sm btn-ghost" id="cal-next">→</button></div>`;
    const grid = h('<div class="cal-grid"></div>');
    ['一', '二', '三', '四', '五', '六', '日'].forEach(d => grid.appendChild(h(`<div class="cal-cell head">${d}</div>`)));
    Stats.monthCalendar(y, m).forEach(c => {
      if (!c) { grid.appendChild(h('<div></div>')); return; }
      const cell = h(`<button class="cal-cell ${c.isToday ? 'today' : ''} ${c.learned ? 'learned' : ''} ${c.isFuture ? 'future' : ''} ${c.hasRecord ? 'clickable' : ''}">${c.day}</button>`);
      if (c.hasRecord) {
        cell.onclick = () => {
          const r = Stats.dayRecord(c.date);
          UI.confirm({
            title: `${c.date} 学习记录`,
            text: `学习时长：${fmtDur(r.seconds || 0)}<br>完成关卡：${r.levelsDone?.length || 0} 个<br>学习词汇：${r.wordsLearned?.length || 0} 个<br>首次正确率：${r.firstTryTotal ? Math.round(r.firstTryCorrect / r.firstTryTotal * 100) + '%' : '—'}`,
            okText: '知道了', cancelText: '关闭'
          });
        };
      }
      grid.appendChild(cell);
    });
    calBox.appendChild(grid);
    calBox.querySelector('#cal-prev').onclick = () => { calDate.setMonth(calDate.getMonth() - 1); renderCal(); };
    calBox.querySelector('#cal-next').onclick = () => { calDate.setMonth(calDate.getMonth() + 1); renderCal(); };
  }
  renderCal();

  // 单元掌握情况
  page.appendChild(h('<h3 class="sec-title">单元掌握情况</h3>'));
  const unitBox = h('<div class="card" style="padding:6px 16px"></div>');
  Data.units.forEach(u => {
    const p = Stats.unitProgress(u.id, Data);
    if (!p.total) return;
    unitBox.appendChild(h(`<div class="setting-row">
      <div><div class="s-label en">${u.title}</div>
      <div class="s-desc">已学 ${p.learned}/${p.total} · 初步掌握 ${p.familiar} · 稳定掌握 ${p.mastered} · 薄弱 ${p.weak} · 待复习 ${p.review}</div></div>
      <div class="s-ctl" style="width:80px"><div class="unit-progress"><i style="width:${p.total ? Math.round(p.mastered / p.total * 100) : 0}%"></i></div></div>
    </div>`));
  });
  page.appendChild(unitBox);

  // 错词复习本
  page.appendChild(h('<h3 class="sec-title">错词复习本</h3>'));
  const wrongBox = h('<div></div>');
  page.appendChild(wrongBox);
  let filterUnit = 'all', filterType = 'all';

  function renderWrong() {
    wrongBox.innerHTML = '';
    const filter = h(`<div class="filter-row">
      <button class="picker-chip ${filterUnit === 'all' ? 'active' : ''}" data-fu="all">全部单元</button>
      ${Data.units.map(u => `<button class="picker-chip ${filterUnit === u.id ? 'active' : ''}" data-fu="${u.id}">${u.titleZh.slice(0, 6)}</button>`).join('')}
    </div>
    <div class="filter-row">
      <button class="picker-chip ${filterType === 'all' ? 'active' : ''}" data-ft="all">全部题型</button>
      <button class="picker-chip ${filterType === 'L2' ? 'active' : ''}" data-ft="L2">配对错词</button>
      <button class="picker-chip ${filterType === 'L3' ? 'active' : ''}" data-ft="L3">拼写错词</button>
      <button class="picker-chip ${filterType === 'L4' ? 'active' : ''}" data-ft="L4">释义错词</button>
      <button class="picker-chip ${filterType === 'L5' ? 'active' : ''}" data-ft="L5">挑战错词</button>
    </div>`);
    wrongBox.appendChild(filter);
    filter.querySelectorAll('[data-fu]').forEach(b => b.onclick = () => { filterUnit = b.dataset.fu; renderWrong(); });
    filter.querySelectorAll('[data-ft]').forEach(b => b.onclick = () => { filterType = b.dataset.ft; renderWrong(); });

    let ids = Object.keys(Store.state.words).filter(id => {
      const w = Store.state.words[id];
      if (!w || (!w.wrong && w.selfRating !== 'unfamiliar' && w.status !== 'review')) return false;
      const v = Data.vocabById.get(id);
      if (!v) return false;
      if (filterUnit !== 'all' && v.unitId !== filterUnit) return false;
      if (filterType !== 'all' && !(w.wrongTypes && w.wrongTypes[filterType])) return false;
      return true;
    }).sort((a, b) => Store.state.words[b].wrong - Store.state.words[a].wrong);

    if (!ids.length) {
      wrongBox.appendChild(h(`<div class="empty-state"><div class="mascot-box" id="wb-m"></div><p>没有错词，继续保持！</p></div>`));
      Mascot.mount(wrongBox.querySelector('#wb-m'), 'cheer');
      return;
    }
    const listCard = h('<div class="card" style="padding:4px 16px"></div>');
    ids.forEach(id => {
      const v = Data.vocabById.get(id);
      const w = Store.state.words[id];
      const u = Data.unitsById.get(v.unitId);
      const item = h(`<div class="wrong-item">
        <button class="audio-btn small" aria-label="播放">
          <svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 5V4L7 9H3z"/></svg>
        </button>
        <div><div class="w-en en">${v.english}</div><div class="w-zh">${v.chinese}</div>
        ${v.englishDefinition ? `<div style="font-size:.78rem;color:var(--ink-faint)">${v.englishDefinition}</div>` : ''}</div>
        <div class="w-meta">${u ? u.titleZh : ''}<br>错 ${w.wrong} 次 · ${STATUS_LABEL[w.status]}${w.nextReview ? '<br>' + w.nextReview + ' 复习' : ''}</div>
      </div>`);
      item.querySelector('.audio-btn').onclick = () => AudioSys.playVocab(v, Data, {});
      listCard.appendChild(item);
    });
    wrongBox.appendChild(listCard);
    const startBtn = h(`<button class="btn btn-primary btn-block" style="margin-top:12px">开始专项复习（${ids.length}词）</button>`);
    startBtn.onclick = () => app.startReview(ids);
    wrongBox.appendChild(startBtn);
  }
  renderWrong();

  // 设置
  page.appendChild(h('<h3 class="sec-title">设置</h3>'));
  const s = Store.state.settings;
  const setBox = h('<div class="card" style="padding:6px 16px"></div>');
  page.appendChild(setBox);

  function switchRow(label, desc, key, onChange) {
    const row = h(`<div class="setting-row">
      <div><div class="s-label">${label}</div><div class="s-desc">${desc}</div></div>
      <button class="switch ${s[key] ? 'on' : ''}" class="s-ctl" style="margin-left:auto" aria-label="${label}"></button>
    </div>`);
    row.querySelector('.switch').onclick = (e) => {
      s[key] = !s[key];
      e.target.classList.toggle('on', s[key]);
      Store.save();
      onChange && onChange(s[key]);
    };
    setBox.appendChild(row);
  }
  switchRow('自动播放', '进入单词卡时自动播放发音', 'autoplay');
  switchRow('游戏提示音', '答对答错的轻量音效（无背景音乐）', 'sound');
  switchRow('减少动画', '关闭大部分动效，更安静的学习体验', 'reducedMotion', v => applyMotion());

  // 跟读等待
  const waitRow = h(`<div class="setting-row">
    <div><div class="s-label">跟读等待时间</div><div class="s-desc">TTS演示发音后留出跟读时间：<b id="wait-val">${s.repeatWait}s</b></div></div>
    <input type="range" min="1" max="6" step="0.5" value="${s.repeatWait}" class="s-ctl" style="width:110px">
  </div>`);
  waitRow.querySelector('input').oninput = (e) => {
    s.repeatWait = +e.target.value;
    waitRow.querySelector('#wait-val').textContent = s.repeatWait + 's';
    Store.save();
  };
  setBox.appendChild(waitRow);

  // 测试模式：模拟后续日期
  const testRow = h(`<div class="setting-row">
    <div><div class="s-label">测试模式 · 日期模拟</div><div class="s-desc">当前偏移：<b id="offset-val">${s.dateOffsetDays} 天</b>（验证复习机制用）</div></div>
    <div class="s-ctl" style="display:flex;gap:6px">
      <button class="btn btn-sm btn-ghost" id="off-plus">+1天</button>
      <button class="btn btn-sm btn-ghost" id="off-zero">归零</button>
    </div>
  </div>`);
  testRow.querySelector('#off-plus').onclick = () => {
    s.dateOffsetDays++;
    testRow.querySelector('#offset-val').textContent = s.dateOffsetDays + ' 天';
    Store.save(); UI.toast('已模拟到 ' + Engine.today());
  };
  testRow.querySelector('#off-zero').onclick = () => {
    s.dateOffsetDays = 0;
    testRow.querySelector('#offset-val').textContent = '0 天';
    Store.save(); UI.toast('已回到真实日期');
  };
  setBox.appendChild(testRow);

  // 数据导出/导入/清空
  const dataRow = h(`<div class="setting-row">
    <div><div class="s-label">学习数据</div><div class="s-desc">本地记录仅适用于当前浏览器，可导出备份</div></div>
    <div class="s-ctl" style="display:flex;gap:6px">
      <button class="btn btn-sm" id="d-export">导出</button>
      <button class="btn btn-sm" id="d-import">导入</button>
    </div>
  </div>`);
  setBox.appendChild(dataRow);
  dataRow.querySelector('#d-export').onclick = () => {
    const blob = new Blob([Store.exportText()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `onepage-english-backup-${Engine.today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    UI.toast('已导出学习数据');
  };
  dataRow.querySelector('#d-import').onclick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        Store.importText(text);
        applyMotion();
        UI.toast('导入成功');
        route();
      } catch (e) {
        UI.confirm({ title: '导入失败', text: String(e.message || e), okText: '知道了', cancelText: '关闭', danger: true });
      }
    };
    input.click();
  };

  const clearRow = h(`<div class="setting-row" style="border-bottom:none">
    <div><div class="s-label" style="color:var(--wrong)">清空学习记录</div><div class="s-desc">删除本浏览器中的全部学习数据</div></div>
    <button class="btn btn-sm btn-apricot s-ctl" id="d-clear">清空</button>
  </div>`);
  setBox.appendChild(clearRow);
  clearRow.querySelector('#d-clear').onclick = async () => {
    const ok1 = await UI.confirm({ title: '清空学习记录？', text: '将删除本浏览器中的全部学习进度、错词记录与统计数据。此操作不可恢复！', okText: '继续', danger: true });
    if (!ok1) return;
    const ok2 = await UI.confirm({ title: '请再次确认', text: '确定要永久删除所有学习记录吗？', okText: '确定删除', danger: true });
    if (!ok2) return;
    Store.clear();
    applyMotion();
    UI.toast('已清空学习记录');
    location.hash = '#/units';
    route();
  };
}

// ---------------- 动效偏好 ----------------
function applyMotion() {
  document.body.classList.toggle('reduce-motion', !!Store.state.settings.reducedMotion);
}

// ---------------- 启动 ----------------
async function boot() {
  Store.load();
  applyMotion();
  Data = await loadData();
  // 内容库移除某单元后，保留学习历史，但清除无效的当前选择/未完成任务。
  const firstTextbook = Data.curriculum.textbooks?.[0];
  if (!Data.curriculum.textbooks?.some(t => t.id === Store.state.settings.textbookId) && firstTextbook) {
    Store.state.settings.textbookId = firstTextbook.id;
    Store.state.settings.termId = firstTextbook.terms?.[0]?.id || null;
  }
  if (Store.state.settings.unitId && !Data.unitsById.has(Store.state.settings.unitId)) Store.state.settings.unitId = null;
  if (Store.state.plan && !Data.unitsById.has(Store.state.plan.unitId)) Store.state.plan = null;
  Store.save();
  WordGloss.init(Data);

  // 底部导航：学习 / 我的
  document.body.appendChild(h(`<nav class="bottom-nav">
    <button class="nav-item" data-tab="learn">${UI.icon('book', 22)}<span>学习</span><span class="nav-dot" hidden></span></button>
    <button class="nav-item" data-tab="profile">${UI.icon('user', 22)}<span>我的</span><span class="nav-dot" hidden></span></button>
  </nav>`));
  $$('.bottom-nav .nav-item').forEach(n => {
    n.onclick = () => { location.hash = n.dataset.tab === 'learn' ? '#/home' : '#/profile'; };
  });

  // 数据校验提示
  if (Data.issues.length) {
    console.warn('[数据校验提示]', Data.issues);
  }

  // 首次交互标记（浏览器自动播放策略）
  document.addEventListener('pointerdown', () => { app.userGestured = true; }, { once: false });

  // 有效学习时长：页面可见时每10秒累计
  setInterval(() => {
    if (document.visibilityState === 'visible' && Engine.currentUnit(Data)) {
      Stats.tick(10);
    }
  }, 10000);

  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', () => Store.save());

  route();
}

boot();
