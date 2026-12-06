// 数据加载与校验
const FILES = {
  curriculum: 'data/curriculum.json',
  units: 'data/units.json',
  vocabulary: 'data/vocabulary.json',
  questions: 'data/questions.json',
  audioMap: 'data/audio-map.json',
  plans: 'data/learning-plans.json',
  glossary: 'data/glossary.json'
};

const illusCache = new Map();

export async function loadData() {
  const issues = [];
  const fetched = {};
  for (const [key, path] of Object.entries(FILES)) {
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      fetched[key] = await res.json();
    } catch (e) {
      issues.push(`数据文件加载失败：${path}（${e.message}）`);
      fetched[key] = {};
    }
  }

  const units = fetched.units.units || [];
  const vocabulary = fetched.vocabulary.vocabulary || [];
  const questions = fetched.questions.questions || [];
  const audioMap = { files: (fetched.audioMap || {}).files || {}, segments: (fetched.audioMap || {}).segments || {} };

  const unitsById = new Map(units.map(u => [u.id, u]));
  const vocabById = new Map();
  const vocabByUnitMap = new Map();
  const questionsByUnitMap = new Map();

  // ---- 数据校验 ----
  const seenVocab = new Set();
  for (const v of vocabulary) {
    if (!v.id || !v.english || !v.unitId || !v.type) {
      issues.push(`词汇条目缺少必要字段：${JSON.stringify(v).slice(0, 60)}`);
      continue;
    }
    if (seenVocab.has(v.id)) { issues.push(`重复的词汇ID：${v.id}`); continue; }
    seenVocab.add(v.id);
    if (!unitsById.has(v.unitId)) issues.push(`词汇 ${v.id} 指向不存在的单元 ${v.unitId}`);
    if (v.audioId && !audioMap.segments[v.audioId]) issues.push(`词汇 ${v.id} 的音频ID ${v.audioId} 不存在`);
    // 正式教材单词统一按词汇ID使用绘本插画和本地例句音频；语块和句型保留字母卡与TTS。
    if (v.type === 'word' && !v.image) v.image = `assets/illustrations/words/${v.id}.webp`;
    if (v.type === 'word' && v.example && !v.exampleAudio) v.exampleAudio = `assets/audio/examples/${v.id}.mp3`;
    vocabById.set(v.id, v);
    if (!vocabByUnitMap.has(v.unitId)) vocabByUnitMap.set(v.unitId, []);
    vocabByUnitMap.get(v.unitId).push(v);
  }

  const seenQ = new Set();
  for (const q of questions) {
    if (!q.id || !q.prompt || !Array.isArray(q.options) || q.answer == null) {
      issues.push(`题目缺少必要字段：${q.id || '(无ID)'}`); continue;
    }
    if (seenQ.has(q.id)) { issues.push(`重复的题目ID：${q.id}`); continue; }
    seenQ.add(q.id);
    if (!q.options.includes(q.answer)) { issues.push(`题目 ${q.id} 的正确答案不在选项中`); continue; }
    if (new Set(q.options).size !== q.options.length) issues.push(`题目 ${q.id} 存在重复选项`);
    if (!questionsByUnitMap.has(q.unitId)) questionsByUnitMap.set(q.unitId, []);
    questionsByUnitMap.get(q.unitId).push(q);
  }

  for (const [aid, seg] of Object.entries(audioMap.segments)) {
    if (!audioMap.files[seg.file]) issues.push(`音频片段 ${aid} 指向不存在的音频文件 ${seg.file}`);
    if (!(seg.end > seg.start)) issues.push(`音频片段 ${aid} 时间戳无效（${seg.start}–${seg.end}）`);
  }

  const Data = {
    curriculum: fetched.curriculum || {},
    plansConfig: fetched.plans || {},
    glossary: fetched.glossary.entries || {},
    units, unitsById,
    vocabulary, vocabById,
    audio: audioMap,
    issues,

    vocabOfUnit(unitId, types = null) {
      const list = vocabByUnitMap.get(unitId) || [];
      return types ? list.filter(v => types.includes(v.type)) : list;
    },
    questionsOfUnit(unitId) {
      return questionsByUnitMap.get(unitId) || [];
    },
    getSegment(audioId) {
      if (!audioId) return null;
      const seg = audioMap.segments[audioId];
      if (!seg) return null;
      const file = audioMap.files[seg.file];
      return file ? { ...seg, path: file.path } : null;
    },
    async loadIllustration(path) {
      if (!path) return null;
      // 位图插画：直接返回 <img>（PNG/JPG/WebP），SVG 则内联以保留动效
      if (/\.(png|jpe?g|webp|gif)$/i.test(path)) {
        return `<img class="vocab-art" src="${path}" alt="" width="600" height="540" decoding="async" draggable="false">`;
      }
      if (illusCache.has(path)) return illusCache.get(path);
      try {
        const res = await fetch(path);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        illusCache.set(path, text);
        return text;
      } catch (e) {
        console.warn('插画加载失败', path, e);
        return null;
      }
    }
  };

  if (issues.length) console.warn('[数据校验]', issues);
  return Data;
}
