// 音频系统：Web Audio MP3片段播放（不依赖服务器Range支持） + 明确标注的TTS演示发音 + 提示音
// 规则：同一时间仅播放一个学习音频；切换时停止旧音频与计时器。
import { Store } from './storage.js';

let activeSource = null;  // AudioBufferSourceNode
let stopTimer = null;     // 片段结束检查计时器
let ttsUtter = null;
let currentToken = 0;
let voiceCache = null;
let audioCtx = null;
const bufferCache = {};   // path -> Promise<AudioBuffer>

function ensureCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function loadBuffer(path) {
  if (!bufferCache[path]) {
    bufferCache[path] = fetch(path)
      .then(r => { if (!r.ok) throw new Error('音频加载失败 ' + r.status); return r.arrayBuffer(); })
      .then(buf => ensureCtx().decodeAudioData(buf))
      .catch(err => { delete bufferCache[path]; throw err; });
  }
  return bufferCache[path];
}

function pickVoice() {
  if (voiceCache) return voiceCache;
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  voiceCache =
    voices.find(v => /en[-_]US/i.test(v.lang) && /female|samantha|zira|google/i.test(v.name)) ||
    voices.find(v => /en[-_]US/i.test(v.lang)) ||
    voices.find(v => /^en/i.test(v.lang)) || null;
  return voiceCache;
}

if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = () => { voiceCache = null; };
}

export const AudioSys = {
  ttsAvailable() {
    return 'speechSynthesis' in window;
  },

  isPlaying() {
    return !!activeSource || (window.speechSynthesis && window.speechSynthesis.speaking);
  },

  stop() {
    currentToken++;
    if (activeSource) { try { activeSource.onended = null; activeSource.stop(); } catch (e) {} activeSource = null; }
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    ttsUtter = null;
  },

  // 播放音频片段（MP3时间戳，Web Audio精确seek，不依赖服务器Range）
  async playSegment(seg, { onend } = {}) {
    this.stop();
    const token = currentToken;
    const start = Math.max(0, seg.start || 0);
    let duration = Number.isFinite(seg.end) ? Math.max(0.1, seg.end - start) : null;
    let buffer;
    try {
      buffer = await loadBuffer(seg.path);
    } catch (err) {
      console.warn('音频解码失败', err);
      if (token === currentToken) { onend && onend(); }
      return { tts: false, error: true };
    }
    if (token !== currentToken) return { tts: false, cancelled: true };
    if (duration === null) duration = Math.max(0.1, buffer.duration - start);
    return new Promise((resolve) => {
      const ctx = ensureCtx();
      const finish = () => {
        if (stopTimer) { clearTimeout(stopTimer); stopTimer = null; }
        if (activeSource) { try { activeSource.onended = null; activeSource.stop(); } catch (e) {} activeSource = null; }
        if (token === currentToken) { onend && onend(); resolve({ tts: false }); }
        else resolve({ tts: false, cancelled: true });
      };
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      activeSource = src;
      // 原音频通常已含跟读停顿，segment.wait=0 时不额外等待
      const waitMs = (seg.wait || 0) * 1000;
      src.onended = () => {
        if (token !== currentToken) return;
        if (waitMs > 0) stopTimer = setTimeout(finish, waitMs);
        else finish();
      };
      // 兜底计时器（防止onended不触发）
      stopTimer = setTimeout(finish, duration * 1000 + waitMs + 800);
      try {
        src.start(0, Math.min(start, Math.max(0, buffer.duration - 0.05)), duration);
      } catch (err) {
        console.warn('音频播放失败', err);
        finish();
      }
    });
  },

  // TTS 演示发音（界面会明确标注）
  speak(text, { rate = 0.85, waitSec = 0, onend } = {}) {
    this.stop();
    const token = currentToken;
    return new Promise((resolve) => {
      if (!this.ttsAvailable()) { resolve({ tts: false, unavailable: true }); return; }
      const u = new SpeechSynthesisUtterance(text);
      const voice = pickVoice();
      if (voice) u.voice = voice;
      u.lang = voice ? voice.lang : 'en-US';
      u.rate = rate;
      ttsUtter = u;
      let settled = false;
      const finish = () => {
        if (settled) return; settled = true;
        if (token === currentToken) {
          if (waitSec > 0) {
            stopTimer = setTimeout(() => {
              if (token === currentToken) { onend && onend(); resolve({ tts: true }); }
            }, waitSec * 1000);
          } else { onend && onend(); resolve({ tts: true }); }
        } else resolve({ tts: true });
      };
      u.onend = finish;
      u.onerror = finish;
      window.speechSynthesis.speak(u);
      // 兜底：TTS 偶发不触发 onend
      stopTimer = setTimeout(finish, Math.max(2500, text.length * 160 + (waitSec * 1000)));
    });
  },

  // 播放例句：教材单词优先使用本地克隆MP3；文件缺失或解码失败时回退TTS，取消播放不触发回退。
  async playExample(vocab, { onend, rate = 0.8 } = {}) {
    if (vocab.exampleAudio) {
      const result = await this.playSegment({ path: vocab.exampleAudio, start: 0 });
      if (result.cancelled) return result;
      if (!result.error) {
        if (onend) onend();
        return { ...result, source: 'example-file' };
      }
    }
    return this.speak(vocab.example, { rate, onend });
  },

  // 播放词汇发音：优先真实音频片段，否则TTS演示
  playVocab(vocab, Data, { onend, rate } = {}) {
    const seg = vocab.audioId ? Data.getSegment(vocab.audioId) : null;
    if (seg) return this.playSegment(seg, { onend });
    return this.speak(vocab.english, {
      rate,
      waitSec: Store.state.settings.repeatWait,
      onend
    });
  },

  // 提示音（轻量合成，无外部音频资源）
  sfx(name) {
    if (!Store.state.settings.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const notes = {
        correct: [[523, 0], [784, 0.09]],
        wrong: [[220, 0], [180, 0.12]],
        complete: [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3]],
        tap: [[660, 0]]
      }[name] || [[440, 0]];
      notes.forEach(([freq, delay]) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, audioCtx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.12, audioCtx.currentTime + delay + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + delay + 0.18);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(audioCtx.currentTime + delay);
        osc.stop(audioCtx.currentTime + delay + 0.2);
      });
    } catch (e) { /* 忽略音频上下文错误 */ }
  }
};
