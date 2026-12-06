// 每日学习计划引擎
import { Store } from './storage.js';
import { today, addDays, diffDays, shuffle } from './util.js';
import { Review } from './review-engine.js';

export const LEVEL_STATE = { LOCKED: 'locked', READY: 'ready', ACTIVE: 'active', DONE: 'done' };

export const Engine = {
  today() {
    return today(Store.state.settings.dateOffsetDays);
  },

  currentUnit(Data) {
    const id = Store.state.settings.unitId;
    return id ? Data.unitsById.get(id) : null;
  },

  // 已录入词汇的教材单元开放六关（第6关为句型测验）。
  availableLevels(unit) {
    if (!unit) return [];
    return [1, 2, 3, 4, 5, 6];
  },

  // 获取或创建今日计划（同一天刷新不重新生成）
  ensurePlan(Data) {
    const unit = this.currentUnit(Data);
    if (!unit) return null;
    const t = this.today();
    let plan = Store.state.plan;

    if (plan && plan.unitId === unit.id && plan.date === t) {
      // 兼容旧计划：补齐短语与句型字段、第6关状态
      let patched = false;
      if (!Array.isArray(plan.chunkIds)) {
        plan.chunkIds = Data.vocabOfUnit(unit.id).filter(v => v.type === 'chunk').map(v => v.id);
        patched = true;
      }
      if (!Array.isArray(plan.stemIds)) {
        plan.stemIds = Data.vocabOfUnit(unit.id).filter(v => v.type === 'sentenceStem').map(v => v.id);
        patched = true;
      }
      if (!plan.levels[6]) {
        plan.levels[6] = {
          status: plan.levels[5]?.status === LEVEL_STATE.DONE ? LEVEL_STATE.READY : LEVEL_STATE.LOCKED,
          progress: {},
          stats: { first: 0, firstCorrect: 0 }
        };
        patched = true;
      }
      if (patched) Store.save();
      return plan;
    }

    // 跨日期：归档旧计划的学习记录（不丢失）
    if (plan && plan.date !== t) this._archivePlan(plan);

    plan = this._createPlan(Data, unit, t);
    Store.update(s => { s.plan = plan; });
    return plan;
  },

  _archivePlan(plan) {
    const hist = Store.state.history;
    const h = hist[plan.date] || (hist[plan.date] = this._emptyDay());
    for (const [lv, st] of Object.entries(plan.levels || {})) {
      if (st.status === LEVEL_STATE.DONE && !h.levelsDone.includes(+lv)) h.levelsDone.push(+lv);
      h.firstTryTotal += st.stats?.first || 0;
      h.firstTryCorrect += st.stats?.firstCorrect || 0;
    }
    if (plan.finished) h.finished = true;
  },

  _emptyDay() {
    return { seconds: 0, levelsDone: [], wordsLearned: [], wrongIds: [], firstTryTotal: 0, firstTryCorrect: 0, finished: false };
  },

  _createPlan(Data, unit, dateStr) {
    const cfg = Data.plansConfig;
    const dailyNew = cfg.dailyNewCount || 8;
    // 第几个学习日：统计本单元已有计划天数（含历史）
    const dayIndex = (Store.state.history._unitDays?.[unit.id] || 0) + 1;
    const template = (cfg.templates?.[0]?.days) || [];
    const tplDay = template[(dayIndex - 1) % (template.length || 1)] || { focus: 'new', label: '新词汇' };

    const allVocab = Data.vocabOfUnit(unit.id);
    const allIds = allVocab.map(v => v.id);
    const due = Review.dueToday(allIds);
    const reviewQueue = Review.reviewQueue(allIds);

    // 依据模板挑选今日学习内容
    let wordIds = [];
    if (tplDay.focus === 'chunks') {
      wordIds = allVocab.filter(v => v.type === 'chunk').map(v => v.id).slice(0, dailyNew);
    } else if (tplDay.focus === 'sentenceStems') {
      wordIds = allVocab.filter(v => v.type === 'sentenceStem').map(v => v.id).slice(0, dailyNew);
    } else if (tplDay.focus === 'weak') {
      wordIds = Review.weakWords(allIds).slice(0, dailyNew);
    } else {
      // new / new+review / challenge：取未稳定掌握的“单词”
      const fresh = allVocab.filter(v => v.type === 'word').filter(v => {
        const w = Store.state.words[v.id];
        return !w || w.status === 'unseen';
      });
      wordIds = fresh.slice(0, dailyNew).map(v => v.id);
      if (!wordIds.length) {
        // 没有新词时复习薄弱词
        wordIds = Review.weakWords(allIds).filter(id => (Data.vocabById.get(id) || {}).type === 'word').slice(0, dailyNew);
      }
    }
    // 到期复习并入（去重）
    const reviewIds = [...new Set([...due, ...reviewQueue])].filter(id => !wordIds.includes(id)).slice(0, 6);

    // 本单元全部短语（语块）：每天全部进入五个关卡
    const chunkIds = allVocab.filter(v => v.type === 'chunk').map(v => v.id);
    // 本单元全部句型：每天全部进入第6关句型测验
    const stemIds = allVocab.filter(v => v.type === 'sentenceStem').map(v => v.id);

    const levels = {};
    const avail = this.availableLevels(unit);
    for (let n = 1; n <= 6; n++) {
      levels[n] = {
        status: avail.includes(n) ? (n === 1 ? LEVEL_STATE.READY : LEVEL_STATE.LOCKED) : 'pending',
        progress: {},
        stats: { first: 0, firstCorrect: 0 }
      };
    }

    return {
      date: dateStr, unitId: unit.id, dayIndex,
      focusLabel: tplDay.label || '每日学习',
      wordIds, reviewIds, chunkIds, stemIds,
      levels, finished: false,
      createdAt: Date.now()
    };
  },

  // 今日全部学习词汇（新学 + 复习）
  planWordIds(plan) {
    return [...plan.wordIds, ...plan.reviewIds];
  },

  // 今日全部短语（语块）
  planChunkIds(plan) {
    return Array.isArray(plan.chunkIds) ? plan.chunkIds : [];
  },

  // 今日全部句型（第6关句型测验）
  planStemIds(plan) {
    return Array.isArray(plan.stemIds) ? plan.stemIds : [];
  },

  // 今日进入关卡的全部条目（单词 + 复习 + 短语，去重）
  planAllIds(plan) {
    return [...new Set([...this.planWordIds(plan), ...this.planChunkIds(plan)])];
  },

  levelUnlocked(plan, n) {
    if (n === 1) return true;
    return plan.levels[n - 1]?.status === LEVEL_STATE.DONE;
  },

  levelState(plan, n) {
    const st = plan.levels[n];
    if (!st || st.status === 'pending') return 'pending';
    if (st.status === LEVEL_STATE.LOCKED && this.levelUnlocked(plan, n)) {
      st.status = LEVEL_STATE.READY;
      Store.save();
    }
    return st.status;
  },

  saveProgress(plan, n, patch) {
    Object.assign(plan.levels[n].progress, patch);
    if (plan.levels[n].status === LEVEL_STATE.READY) plan.levels[n].status = LEVEL_STATE.ACTIVE;
    Store.save();
  },

  // 记录一道题：写关卡统计 + 历史 + 错词引擎
  recordQuestion(plan, { vocabId, level, correct, firstTry }) {
    const st = plan.levels[level];
    if (firstTry) {
      st.stats.first++;
      if (correct) st.stats.firstCorrect++;
    }
    const t = plan.date;
    const h = Store.state.history[t] || (Store.state.history[t] = this._emptyDay());
    if (firstTry) {
      h.firstTryTotal++;
      if (correct) h.firstTryCorrect++;
    }
    if (!h.wordsLearned.includes(vocabId)) h.wordsLearned.push(vocabId);
    if (!correct && firstTry && !h.wrongIds.includes(vocabId)) h.wrongIds.push(vocabId);

    Review.record(vocabId, { correct, level, firstTry });
    Store.state.answers.push({ d: Date.now(), vocabId, level, correct, firstTry });
    if (Store.state.answers.length > 500) Store.state.answers = Store.state.answers.slice(-500);
    Store.save();
  },

  completeLevel(plan, n) {
    plan.levels[n].status = LEVEL_STATE.DONE;
    const h = Store.state.history[plan.date] || (Store.state.history[plan.date] = this._emptyDay());
    if (!h.levelsDone.includes(n)) h.levelsDone.push(n);
    // 解锁下一关
    if (plan.levels[n + 1] && plan.levels[n + 1].status === LEVEL_STATE.LOCKED) {
      plan.levels[n + 1].status = LEVEL_STATE.READY;
    }
    Store.save();
  },

  allDone(plan) {
    const avail = Object.values(plan.levels).filter(l => l.status !== 'pending');
    return avail.every(l => l.status === LEVEL_STATE.DONE);
  },

  finishPlan(plan) {
    plan.finished = true;
    const h = Store.state.history[plan.date] || (Store.state.history[plan.date] = this._emptyDay());
    h.finished = true;
    // 累计单元学习日
    const ud = Store.state.history._unitDays || (Store.state.history._unitDays = {});
    if (plan.date === this.today()) ud[plan.unitId] = Math.max(ud[plan.unitId] || 0, plan.dayIndex);
    Store.save();
  },

  nextLevel(plan, current) {
    for (let n = current + 1; n <= 6; n++) {
      if (this.levelState(plan, n) === LEVEL_STATE.READY || this.levelState(plan, n) === LEVEL_STATE.ACTIVE) return n;
    }
    return null;
  },

  // 本周学习日历
  weekStrip() {
    const t = this.today();
    const d = new Date(t + 'T00:00:00');
    const dow = (d.getDay() + 6) % 7; // 周一开头
    const monday = addDays(t, -dow);
    return Array.from({ length: 7 }, (_, i) => {
      const ds = addDays(monday, i);
      const h = Store.state.history[ds];
      // 兼容旧版本或导入记录中缺少 levelsDone 的情况。
      const levelsDone = Array.isArray(h?.levelsDone) ? h.levelsDone : [];
      return {
        date: ds,
        isToday: ds === t,
        isFuture: diffDays(t, ds) > 0,
        learned: !!(h && (levelsDone.length || h.finished))
      };
    });
  },

  estimatedMinutes(plan) {
    const per = 1.5;
    const n = plan.wordIds.length + plan.reviewIds.length
      + this.planChunkIds(plan).length + this.planStemIds(plan).length;
    return Math.round(n * per * 5 / 3);
  }
};
