/*
 * js/audio.js —— B7 音频系统（契约 §8）
 * 导出：export const Audio = { enabled, toggle(), initOnGesture(), ambient(mode), sfx(name), voiceBlip(tone) }
 *
 * - 全部 WebAudio 实时合成，零外部音频文件，零依赖。
 * - 浏览器自动播放限制：首次用户手势（pointerdown/touchstart/keydown）才创建或恢复
 *   AudioContext；环境不支持或被策略阻拦时全程静默降级，不抛错、不阻塞剧情。
 * - toggle() 持久化到 localStorage（键 "fr0_audio_enabled"）。
 * - 模块顶层不触碰 window / document / localStorage / AudioContext，
 *   保证 Node 动态 import 校验安全（硬性规则 §10）。
 */

const PREF_KEY = "fr0_audio_enabled"; // 音频开关偏好（与存档键 fr0_save_v1 区分）

/* ---------------- 内部状态（模块私有，不导出） ---------------- */
let ctx = null;        // AudioContext 实例（惰性创建）
let master = null;     // 主增益：所有声音的总出口
let ambBus = null;     // 底景总线增益
let ambNodes = [];     // 当前底景占用的节点，切换/关闭时统一清理
let ambMode = "off";   // 当前底景模式
let noiseBuf = null;   // 共享白噪声缓冲
let gestureBound = false; // 手势监听是否已绑定
let prefsLoaded = false;  // 偏好是否已从 localStorage 读取

/* ---------------- 内部工具 ---------------- */

// 惰性读取持久化开关（首次真正使用音频时）
function loadPrefs() {
  if (prefsLoaded) return;
  prefsLoaded = true;
  try {
    if (typeof localStorage !== "undefined") {
      const v = localStorage.getItem(PREF_KEY);
      if (v === "0") Audio.enabled = false;
      else if (v === "1") Audio.enabled = true;
    }
  } catch { /* 存储不可用时保持默认值 */ }
}

function persistPrefs() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(PREF_KEY, Audio.enabled ? "1" : "0");
    }
  } catch { /* 静默降级 */ }
}

// 创建/恢复 AudioContext；失败返回 null（静默降级核心）
function ensureCtx() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    if (!ctx) {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
      ambBus = ctx.createGain();
      ambBus.gain.value = 0.0; // 底景淡入时逐步提升
      ambBus.connect(master);
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => { /* 仍在自动播放限制内，保持静默 */ });
    }
    return ctx;
  } catch {
    return null;
  }
}

// 共享白噪声缓冲（2 秒循环）
function getNoise() {
  if (noiseBuf || !ctx) return noiseBuf;
  const len = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

// 便捷建节点
function osc(type, freq) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
}
function gain(v) {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
}
function noiseSrc() {
  const s = ctx.createBufferSource();
  s.buffer = getNoise();
  s.loop = true;
  return s;
}

/* ---------------- 底景（ambient）五模式 ---------------- */

// 停止当前底景：淡出后断开全部节点
function stopAmbient(fadeSec = 0.6) {
  if (!ctx || ambNodes.length === 0) { ambNodes = []; ambMode = "off"; return; }
  const t = ctx.currentTime;
  try {
    ambBus.gain.cancelScheduledValues(t);
    ambBus.gain.setTargetAtTime(0.0, t, fadeSec / 3);
  } catch { /* ignore */ }
  const old = ambNodes;
  ambNodes = [];
  ambMode = "off";
  setTimeout(() => {
    for (const n of old) {
      try { if (typeof n.stop === "function") n.stop(); } catch { /* ignore */ }
      try { n.disconnect(); } catch { /* ignore */ }
    }
  }, fadeSec * 1000 + 120);
}

// 各模式构建器：返回 { nodes:[...], level:目标音量 }
const AMBIENT_BUILDERS = {
  // boot：低频嗡鸣 —— 设备启动时的双微失谐正弦 + 缓慢呼吸 LFO
  boot() {
    const g = gain(1);
    const o1 = osc("sine", 55);
    const o2 = osc("sine", 55.7); // 微失谐产生缓慢拍频
    const lfo = osc("sine", 0.12);
    const lfoAmp = gain(0.25);
    const carrier = gain(0.75);
    lfo.connect(lfoAmp).connect(carrier.gain);
    o1.connect(carrier); o2.connect(carrier);
    carrier.connect(g);
    g.connect(ambBus);
    o1.start(); o2.start(); lfo.start();
    return { nodes: [o1, o2, lfo, lfoAmp, carrier, g], level: 0.10 };
  },

  // terminal：设备底噪 —— 低通滤波噪声 + 极轻的电源哼声
  terminal() {
    const n = noiseSrc();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 0.6;
    const ng = gain(0.5);
    const hum = osc("sine", 120);
    const humG = gain(0.12);
    n.connect(lp).connect(ng).connect(ambBus);
    hum.connect(humG).connect(ambBus);
    n.start(); hum.start();
    return { nodes: [n, lp, ng, hum, humG], level: 0.055 };
  },

  // tense：紧张脉冲 —— 低频载波被方波 LFO 门控，约 1.1Hz 的心跳式脉冲 + 噪声起伏
  tense() {
    const carrier = osc("sine", 72);
    const gate = gain(0.0);
    const lfo = osc("square", 1.1);
    const lfoAmp = gain(0.5);
    const lfoBias = gain(1);
    lfo.connect(lfoAmp).connect(gate.gain); // 方波在 -0.5..0.5 间门控
    carrier.connect(gate).connect(ambBus);
    const n = noiseSrc();
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 240; bp.Q.value = 1.2;
    const ng = gain(0.25);
    n.connect(bp).connect(ng).connect(ambBus);
    carrier.start(); lfo.start(); n.start();
    return { nodes: [carrier, gate, lfo, lfoAmp, lfoBias, n, bp, ng], level: 0.085 };
  },

  // memory：暖色磁带感 —— 微失谐双正弦（磁带抖晃）+ 轻低通噪声"磁带底噪"
  memory() {
    const o1 = osc("sine", 220);
    const o2 = osc("sine", 221.5);
    const wow = osc("sine", 0.5); // 抖晃
    const wowAmp = gain(1.8);
    wow.connect(wowAmp);
    wowAmp.connect(o1.frequency); wowAmp.connect(o2.frequency);
    const warmG = gain(0.55);
    o1.connect(warmG); o2.connect(warmG);
    warmG.connect(ambBus);
    const n = noiseSrc();
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 900; lp.Q.value = 0.4;
    const ng = gain(0.10);
    n.connect(lp).connect(ng).connect(ambBus);
    o1.start(); o2.start(); wow.start(); n.start();
    return { nodes: [o1, o2, wow, wowAmp, warmG, n, lp, ng], level: 0.06 };
  },
};

/* ---------------- 短音效（sfx）七种 ---------------- */

// 一次性音效的公共出口；vol 为峰值增益
function blip(nodeChain, peak, durSec, when = 0) {
  const t = ctx.currentTime + when;
  const env = gain(0);
  nodeChain(env);
  env.connect(master);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(peak, t + Math.min(0.012, durSec / 4));
  env.gain.exponentialRampToValueAtTime(0.0004, t + durSec);
  return { env, t };
}

const SFX_PLAYERS = {
  // glitch：故障爆点 —— 噪声爆 + 方波快速下扫，短促刺耳但控制在 0.16s
  glitch() {
    blip((env) => {
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 1400 + Math.random() * 1800; bp.Q.value = 2;
      n.connect(bp).connect(env);
      n.start(); n.stop(ctx.currentTime + 0.16);
    }, 0.22, 0.16);
    blip((env) => {
      const o = osc("square", 420);
      o.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.12);
      o.connect(env);
      o.start(); o.stop(ctx.currentTime + 0.14);
    }, 0.12, 0.14);
  },

  // beep：确认 —— 干净的双音正弦
  beep() {
    blip((env) => { const o = osc("sine", 880); o.connect(env); o.start(); o.stop(ctx.currentTime + 0.09); }, 0.16, 0.09);
    blip((env) => { const o = osc("sine", 1320); o.connect(env); o.start(); o.stop(ctx.currentTime + 0.12); }, 0.10, 0.10, 0.07);
  },

  // tick：倒计时 —— 极短高通"咔"声
  tick() {
    blip((env) => {
      const o = osc("square", 1500);
      o.connect(env); o.start(); o.stop(ctx.currentTime + 0.03);
    }, 0.10, 0.03);
  },

  // connect：连接光路 —— 上行扫频，柔和的"接通"感
  connect() {
    blip((env) => {
      const o = osc("sine", 320);
      o.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.22);
      o.connect(env); o.start(); o.stop(ctx.currentTime + 0.26);
    }, 0.15, 0.26);
  },

  // warm：人类记忆提示 —— 三角波大三度双音，温暖短句
  warm() {
    blip((env) => { const o = osc("triangle", 392); o.connect(env); o.start(); o.stop(ctx.currentTime + 0.18); }, 0.14, 0.18);
    blip((env) => { const o = osc("triangle", 494); o.connect(env); o.start(); o.stop(ctx.currentTime + 0.30); }, 0.14, 0.28, 0.14);
  },

  // alarm：短促告警 —— 中低频双脉冲，避免高频疲劳
  alarm() {
    for (let i = 0; i < 2; i++) {
      blip((env) => {
        const o = osc("square", 392);
        o.connect(env); o.start(); o.stop(ctx.currentTime + 0.11);
      }, 0.13, 0.11, i * 0.16);
    }
  },

  // paper：纸张 —— 带通噪声快速衰减，模拟翻纸摩擦
  paper() {
    blip((env) => {
      const n = noiseSrc();
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 2100; bp.Q.value = 0.8;
      n.connect(bp).connect(env);
      n.start(); n.stop(ctx.currentTime + 0.14);
    }, 0.12, 0.14);
  },
};

/* ---------------- 打字机字符音（voiceBlip） ---------------- */

// 按角色音色微差异：键可为角色名（07/林屿/周岚/罗峥/小满/系统/未知…）
// 或色调关键字（system/human/future），未识别走中性默认。
const VOICE_TONES = [
  { match: ["07", "sys07", "系统", "system", "archive"], type: "square",   freq: 520, dur: 0.028, vol: 0.055 },
  { match: ["林屿", "linyu", "顾清禾", "human"],          type: "triangle", freq: 330, dur: 0.034, vol: 0.06  },
  { match: ["周岚", "zhoulan", "future", "未来"],          type: "sawtooth", freq: 660, dur: 0.026, vol: 0.045 },
  { match: ["罗峥", "luozheng"],                            type: "square",   freq: 260, dur: 0.032, vol: 0.06  },
  { match: ["小满", "xiaoman"],                             type: "sine",     freq: 720, dur: 0.030, vol: 0.05  },
  { match: ["程野", "chengye"],                             type: "triangle", freq: 290, dur: 0.032, vol: 0.055 },
];
const VOICE_DEFAULT = { type: "sine", freq: 440, dur: 0.026, vol: 0.05 };

function resolveTone(tone) {
  if (tone && typeof tone === "object") {
    // 允许直接传入自定义 { type, freq, dur, vol }
    return { ...VOICE_DEFAULT, ...tone };
  }
  const key = String(tone == null ? "" : tone).toLowerCase();
  if (key) {
    for (const t of VOICE_TONES) {
      if (t.match.some((m) => key.includes(m.toLowerCase()))) return t;
    }
  }
  return VOICE_DEFAULT;
}

/* ---------------- 外部音频文件播放（调查模式追加，不影响既有合成架构） ---------------- */
// 正在播放的文件句柄表：同一路径防重复；HTMLAudio 方案，
// 浏览器自动播放限制下 play() 拒绝时静默（不抛错、不阻塞剧情）。
const filePlayers = new Map(); // path -> HTMLAudioElement

function stopFile(path) {
  const el = filePlayers.get(path);
  if (!el) return;
  filePlayers.delete(path);
  try { el.pause(); } catch { /* ignore */ }
  try { el.removeAttribute("src"); el.load(); } catch { /* ignore */ }
}

function stopAllFiles() {
  for (const path of [...filePlayers.keys()]) stopFile(path);
}

/* ---------------- 导出对象（契约 §8） ---------------- */

export const Audio = {
  enabled: true,

  // 开关切换；关闭时立即停止底景；持久化到 localStorage
  toggle() {
    loadPrefs();
    this.enabled = !this.enabled;
    persistPrefs();
    if (!this.enabled) { stopAmbient(0.25); stopAllFiles(); }
    else if (ambMode !== "off") this.ambient(ambMode); // 恢复之前的底景
    return this.enabled;
  },

  // 首次用户手势时创建/恢复 AudioContext（绑定一次性监听；也可在手势回调里直接调用）
  initOnGesture() {
    loadPrefs();
    if (gestureBound || typeof window === "undefined") { ensureCtx(); return; }
    gestureBound = true;
    const kick = () => {
      const c = ensureCtx();
      if (c && c.state === "running") {
        window.removeEventListener("pointerdown", kick);
        window.removeEventListener("touchstart", kick);
        window.removeEventListener("keydown", kick);
      }
    };
    try {
      window.addEventListener("pointerdown", kick, { passive: true });
      window.addEventListener("touchstart", kick, { passive: true });
      window.addEventListener("keydown", kick);
    } catch { /* 静默降级 */ }
    kick(); // 若调用本身就在手势内，立即生效
  },

  // 循环底景："boot" | "terminal" | "tense" | "memory" | "off"
  ambient(mode) {
    loadPrefs();
    const m = typeof mode === "string" ? mode : "off";
    if (m === ambMode && (m === "off" || ambNodes.length > 0)) return;
    if (m === "off" || !AMBIENT_BUILDERS[m]) { stopAmbient(); return; }
    if (!this.enabled) { stopAmbient(); return; }
    if (!ensureCtx() || !ctx) return; // 无声环境下静默放弃
    stopAmbient(0.4);
    try {
      const built = AMBIENT_BUILDERS[m]();
      ambNodes = built.nodes;
      ambMode = m;
      const t = ctx.currentTime;
      ambBus.gain.cancelScheduledValues(t);
      ambBus.gain.setTargetAtTime(built.level, t, 0.5); // 淡入
    } catch { /* 静默降级 */ }
  },

  // 短音效："glitch" | "beep" | "tick" | "connect" | "warm" | "alarm" | "paper"
  sfx(name) {
    loadPrefs();
    if (!this.enabled) return;
    if (!ensureCtx() || !ctx || ctx.state !== "running") return;
    const play = SFX_PLAYERS[name];
    if (!play) return;
    try { play(); } catch { /* 静默降级 */ }
  },

  // 打字机字符音：tone 为角色名/色调关键字，或自定义 { type, freq, dur, vol }
  voiceBlip(tone) {
    loadPrefs();
    if (!this.enabled) return;
    if (!ensureCtx() || !ctx || ctx.state !== "running") return;
    const t = resolveTone(tone);
    try {
      blip((env) => {
        const o = osc(t.type, t.freq * (0.98 + Math.random() * 0.04)); // 微随机避免机械感
        o.connect(env);
        o.start(); o.stop(ctx.currentTime + t.dur + 0.01);
      }, t.vol, t.dur);
    } catch { /* 静默降级 */ }
  },

  // 播放外部音频文件（mp3 等）：HTMLAudio 方案，与程序化合成层相互独立。
  // 返回 HTMLAudioElement 句柄（可挂 'ended' 监听）；无声环境/被禁用时返回 null。
  // 同一路径正在播放时直接返回现有句柄，不重复起播。
  playFile(path, { volume = 1, loop = false } = {}) {
    loadPrefs();
    if (!this.enabled) return null;
    if (typeof window === "undefined" || typeof window.Audio !== "function") return null;
    const cur = filePlayers.get(path);
    if (cur && !cur.ended) {
      // 防重复守卫；若上次 play() 被自动播放策略拦截（paused），借本次调用重试
      if (cur.paused) {
        try {
          const p = cur.play();
          if (p && typeof p.catch === "function") p.catch(() => { /* 仍被拦：保持静默 */ });
        } catch { /* 静默 */ }
      }
      return cur;
    }
    try {
      const el = new window.Audio(path);
      el.loop = !!loop;
      el.volume = Math.max(0, Math.min(1, Number(volume) || 0));
      el.addEventListener("ended", () => {
        if (filePlayers.get(path) === el) filePlayers.delete(path);
      });
      filePlayers.set(path, el);
      const p = el.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => { /* 自动播放限制：保持静默，由调用方决定后续 */ });
      }
      return el;
    } catch {
      return null;
    }
  },

  // 停止指定文件播放（循环底景等手动关闭用）
  stopFile(path) { stopFile(path); },

  // 雨夜环境声：独立文件循环（不进 WebAudio 底景总线，避免与 ambient 模式互斥）
  startRain() {
    this.playFile("assets/audio/rain-night.mp3", { volume: 0.25, loop: true });
  },
  stopRain() { stopFile("assets/audio/rain-night.mp3"); },
};

export default Audio;
