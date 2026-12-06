// 学习统计
import { Store } from './storage.js';
import { Review } from './review-engine.js';
import { today, dateStr, fmtDur } from './util.js';

export const Stats = {
  // 学习时长打点（由 app.js 周期调用，仅在页面可见时累计）
  tick(seconds) {
    const t = today(Store.state.settings.dateOffsetDays);
    const h = Store.state.history[t] || (Store.state.history[t] = { seconds: 0, levelsDone: [], wordsLearned: [], wrongIds: [], firstTryTotal: 0, firstTryCorrect: 0, finished: false });
    h.seconds = (h.seconds || 0) + seconds;
    Store.save();
  },

  overview(Data) {
    const s = Store.state;
    let days = 0, seconds = 0, tasks = 0;
    for (const [date, h] of Object.entries(s.history)) {
      if (date.startsWith('_')) continue;
      if (h.levelsDone?.length || h.finished || h.firstTryTotal > 0 || (h.seconds || 0) > 0 || h.wordsLearned?.length) days++;
      seconds += h.seconds || 0;
      if (h.finished) tasks++;
    }
    const allIds = Data ? Object.keys(s.words).filter(id => Data.vocabById.has(id)) : Object.keys(s.words);
    const c = Review.counts(allIds);
    return {
      days, minutesText: fmtDur(seconds), seconds,
      tasks,
      learned: c.learned, familiar: c.familiar, mastered: c.mastered, review: c.review
    };
  },

  unitProgress(unitId, Data) {
    const vocab = Data.vocabOfUnit(unitId).filter(v => v.type === 'word');
    const ids = vocab.map(v => v.id);
    const c = Review.counts(ids);
    return { ...c, total: ids.length };
  },

  // 月历数据
  monthCalendar(year, month) {
    const first = new Date(year, month, 1);
    const startDow = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const t = today(Store.state.settings.dateOffsetDays);
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = dateStr(new Date(year, month, d));
      const h = Store.state.history[ds];
      cells.push({
        date: ds, day: d,
        isToday: ds === t,
        isFuture: ds > t,
        learned: !!(h && (h.levelsDone?.length || h.finished)),
        hasRecord: !!h
      });
    }
    return cells;
  },

  dayRecord(ds) {
    return Store.state.history[ds] || null;
  }
};
