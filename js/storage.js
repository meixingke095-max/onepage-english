// 本地存储：学习状态、设置、历史
const KEY = 'ope.data.v1';
export const SCHEMA_VERSION = 1;

function defaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      grade: 5,
      textbookId: 'gz-jkb',
      termId: '5a',
      unitId: null,          // 当前学习单元
      autoplay: true,
      repeatWait: 2.5,       // 跟读等待秒数（TTS演示时）
      sound: true,           // 游戏提示音
      reducedMotion: false,
      dateOffsetDays: 0      // 测试模式：模拟后续日期
    },
    words: {},               // vocabId -> 学习状态（见 review-engine）
    plan: null,              // 今日学习计划
    history: {},             // date -> {seconds, levelsDone, wordsLearned, wrongIds, firstTryTotal, firstTryCorrect, finished}
    answers: []              // 答题历史（限量保留）
  };
}

export const Store = {
  state: defaultState(),

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) { this.state = defaultState(); return this.state; }
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') throw new Error('bad data');
      if (data.schemaVersion !== SCHEMA_VERSION) {
        // 未来版本迁移入口；当前版本直接以默认值合并
        data.schemaVersion = SCHEMA_VERSION;
      }
      const merged = defaultState();
      Object.assign(merged.settings, data.settings || {});
      merged.words = data.words || {};
      merged.plan = data.plan || null;
      merged.history = data.history || {};
      merged.answers = Array.isArray(data.answers) ? data.answers.slice(-500) : [];
      this.state = merged;
    } catch (e) {
      console.warn('学习数据读取失败，已重置。', e);
      this.state = defaultState();
    }
    return this.state;
  },

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.state));
    } catch (e) {
      console.warn('学习数据保存失败。', e);
    }
  },

  update(fn) {
    fn(this.state);
    this.save();
  },

  exportText() {
    return JSON.stringify(this.state, null, 2);
  },

  importText(text) {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object') throw new Error('文件格式不正确');
    if (typeof data.schemaVersion !== 'number') throw new Error('缺少 schemaVersion 字段');
    if (data.schemaVersion > SCHEMA_VERSION) throw new Error(`数据版本(${data.schemaVersion})高于当前应用支持的版本(${SCHEMA_VERSION})`);
    if (data.settings && typeof data.settings !== 'object') throw new Error('settings 字段损坏');
    if (data.words && typeof data.words !== 'object') throw new Error('words 字段损坏');
    const merged = defaultState();
    Object.assign(merged.settings, data.settings || {});
    merged.words = data.words || {};
    merged.plan = data.plan || null;
    merged.history = data.history || {};
    merged.answers = Array.isArray(data.answers) ? data.answers.slice(-500) : [];
    this.state = merged;
    this.save();
    return true;
  },

  clear() {
    localStorage.removeItem(KEY);
    this.state = defaultState();
  }
};
