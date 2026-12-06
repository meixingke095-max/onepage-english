// 错词记录与简化间隔复习引擎
import { Store } from './storage.js';
import { today, addDays } from './util.js';

const INTERVALS = [1, 3, 7, 14];      // 复习间隔（天）
const STABLE_DAYS = 3;                // 稳定掌握所需的不同学习日期数

export const STATUS = {
  UNSEEN: 'unseen',       // 未学习
  LEARNING: 'learning',   // 学习中
  REVIEW: 'review',       // 待复习
  FAMILIAR: 'familiar',   // 初步掌握
  MASTERED: 'mastered'    // 稳定掌握
};

export const STATUS_LABEL = {
  unseen: '未学习', learning: '学习中', review: '待复习',
  familiar: '初步掌握', mastered: '稳定掌握'
};

function now() {
  return today(Store.state.settings.dateOffsetDays);
}

export const Review = {
  get(id) {
    return Store.state.words[id] || null;
  },

  ensure(id) {
    const words = Store.state.words;
    if (!words[id]) {
      words[id] = {
        seen: 0, correct: 0, wrong: 0, streak: 0,
        lastDate: null, nextReview: null,
        wrongTypes: {}, selfRating: null,
        status: STATUS.UNSEEN, intervalIdx: 0,
        correctDays: [], lastAdvancedDate: null, firstLearnedDate: null
      };
    }
    return words[id];
  },

  // 记录一次作答（各关卡统一入口）
  record(id, { correct, level, firstTry }) {
    const w = this.ensure(id);
    const t = now();
    w.seen++;
    w.lastDate = t;
    if (!w.firstLearnedDate) w.firstLearnedDate = t;

    if (correct) {
      w.correct++;
      w.streak++;
      if (!w.correctDays.includes(t)) w.correctDays.push(t);
    } else {
      w.wrong++;
      w.streak = 0;
      if (firstTry && level) {
        const key = 'L' + level;
        w.wrongTypes[key] = (w.wrongTypes[key] || 0) + 1;
      }
    }

    this._updateStatus(w, t, correct);
    Store.save();
    return w;
  },

  // 自评熟悉程度（Level 1）
  selfRate(id, known) {
    const w = this.ensure(id);
    const t = now();
    w.selfRating = known ? 'known' : 'unfamiliar';
    w.lastDate = t;
    if (!w.firstLearnedDate) w.firstLearnedDate = t;
    if (w.status === STATUS.UNSEEN) w.status = STATUS.LEARNING;
    if (!known) {
      // “还不熟悉”进入待复习队列
      w.status = STATUS.REVIEW;
      w.nextReview = t;
    } else if (w.nextReview == null) {
      // 首次学习后安排次日复习（自评不推进间隔等级）
      w.nextReview = w.nextReview || this._nextDate(w, t);
      if (w.status === STATUS.UNSEEN) w.status = STATUS.LEARNING;
    }
    Store.save();
    return w;
  },

  _nextDate(w, fromDate) {
    const idx = Math.min(w.intervalIdx, INTERVALS.length - 1);
    return addDays(fromDate, INTERVALS[idx]);
  },

  _updateStatus(w, t, correct) {
    if (w.status === STATUS.UNSEEN) w.status = STATUS.LEARNING;

    if (!correct) {
      // 复习错误 → 缩短为次日复习
      w.intervalIdx = 0;
      w.nextReview = t;  // 当天结束前可再次出现
      if (w.status === STATUS.FAMILIAR || w.status === STATUS.MASTERED) w.status = STATUS.REVIEW;
      else w.status = STATUS.LEARNING;
      return;
    }

    // 正确：同一天内的重复正确不重复推进间隔等级
    if (w.lastAdvancedDate === t) return;
    w.lastAdvancedDate = t;

    // 跨学习日期的正确主动回忆 → 逐步延长复习间隔（1→3→7→14天）
    if (w.firstLearnedDate && t !== w.firstLearnedDate) {
      w.intervalIdx = Math.min(w.intervalIdx + 1, INTERVALS.length - 1);
    }
    w.nextReview = this._nextDate(w, t);

    // 状态推进：初步掌握=跨日期正确；稳定掌握=多个不同日期正确主动回忆 + 间隔等级足够
    const dayCount = w.correctDays.length;
    if (dayCount >= STABLE_DAYS && w.intervalIdx >= 2) {
      w.status = STATUS.MASTERED;
    } else if (dayCount >= 2 || (dayCount >= 1 && w.streak >= 2)) {
      if (w.status !== STATUS.MASTERED) w.status = STATUS.FAMILIAR;
    } else if (w.status !== STATUS.MASTERED) {
      w.status = STATUS.LEARNING;
    }
  },

  // 到期复习词汇
  dueToday(ids) {
    const t = now();
    return ids.filter(id => {
      const w = Store.state.words[id];
      return w && w.nextReview && w.nextReview <= t && w.status !== STATUS.UNSEEN;
    });
  },

  // 薄弱词汇（有错词记录或未稳定掌握）
  weakWords(ids) {
    return ids.filter(id => {
      const w = Store.state.words[id];
      return w && (w.wrong > 0 || w.status === STATUS.REVIEW);
    }).sort((a, b) => (Store.state.words[b].wrong - Store.state.words[a].wrong));
  },

  // 待复习队列（含“还不熟悉”标记）
  reviewQueue(ids) {
    const t = now();
    return ids.filter(id => {
      const w = Store.state.words[id];
      return w && w.status !== STATUS.UNSEEN &&
        ((w.nextReview && w.nextReview <= t) || w.selfRating === 'unfamiliar' || w.status === STATUS.REVIEW);
    });
  },

  counts(ids) {
    const c = { total: ids.length, learned: 0, familiar: 0, mastered: 0, review: 0, weak: 0 };
    for (const id of ids) {
      const w = Store.state.words[id];
      if (!w || w.status === STATUS.UNSEEN) continue;
      c.learned++;
      if (w.status === STATUS.FAMILIAR) c.familiar++;
      if (w.status === STATUS.MASTERED) c.mastered++;
      if (w.status === STATUS.REVIEW) { c.review++; c.weak++; }
      else if (w.wrong > 0) c.weak++;
    }
    return c;
  }
};
