// ============================================================
// js/3d/inspect.js — 调查模式控制器（核心，通用内容包架构）
// 角色标签：交互系统_调查模式
// 依据：docs/XIAOMAN_ROOM_REDESIGN.md §三、docs/HOSPITAL_ROOM_REDESIGN.md §七
//
// 职责：
//   1) 就近提示：World3D.on('proximity', id) → 底部小胶囊「调查 · 名称」
//   2) 调查面板：World3D.on('inspect', id) → 相机环绕 + 侧栏叙事面板
//      （观察 / 标记异常 / 加入证据记录 / 播放语音）
//   3) 三态状态机（内容包驱动）：初始态 →（播放语音）语音态 →
//      （关键物件齐备）完成态；flags <prefix>_state / <prefix>_inv_<id> /
//      <prefix>_anom_<id> 持久化，刷新恢复
//   4) 环境声循环：enter 启动内容包 ambient，exit 停止
//
// 内容包（js/3d/inspect/content-<envId>.js）：
//   enter 时按 envId 从静态注册表加载；无包的空间静默不激活。
//   包契约见 content-birthday.js 头部注释。
//
// 契约约束：
//   - world3d.js 以动态 import 消费本模块；必须可加载、不抛错，
//     模块顶层不触碰 DOM / window（Node 动态 import 校验安全）。
//   - World3D 契约无 off()：事件只订阅一次，用 M.active 门控响应。
//   - 只消费引擎 API（inspectFocus / exitInspect / roomSetState /
//     getInspectables / on），不修改引擎与房间文件。
// ============================================================

import { Audio } from "../audio.js";

/* ---------------- 内容包静态注册表（避免缺失包产生 404 噪音） ---------------- */
const PACK_LOADERS = {
  birthday: () => import("./inspect/content-birthday.js"),
  hospital: () => import("./inspect/content-hospital.js"),
  oldtown: () => import("./inspect/content-oldtown.js"),
};

/* ---------------- 模块内部状态（私有） ---------------- */
const M = {
  active: false,        // 当前是否处于调查模式
  ctx: null,            // { game, ui, World3D, envId }
  pack: null,           // 当前内容包
  packToken: 0,         // 异步加载令牌（防 enter/exit 竞态）
  subscribed: false,    // World3D 事件只订阅一次（契约无 off()）
  keysBound: false,     // ESC 监听只绑一次
  ambientRetryBound: false, // 首次手势补播环境声只绑一次
  hintEl: null,         // 就近提示胶囊
  panelEl: null,        // 调查面板
  currentId: null,      // 当前打开面板的物件 id
};

/* ---------------- 工具 ---------------- */

// 按当前状态解析状态差分文本（字符串原样返回）
function byState(v, state) {
  if (v == null) return null;
  if (typeof v === "string") return v;
  const fb = (M.pack && M.pack.fallbackState) || "waiting";
  return v[state] || v[fb] || null;
}

function flagKey(suffix) { return M.pack.flagPrefix + "_" + suffix; }

function readState() {
  const fallback = (M.pack && M.pack.fallbackState) || "waiting";
  const s = M.ctx && M.pack && M.ctx.game.getFlag(flagKey("state"));
  return typeof s === "string" && s ? s : fallback;
}

function setState(s) {
  M.ctx.game.setFlag(flagKey("state"), s);
  try { M.ctx.World3D.roomSetState(s); } catch (_) { /* 静默 */ }
}

function isRecorded(id) { return !!M.ctx.game.getFlag(flagKey("inv_" + id)); }
function isAnomalyMarked(id) { return !!M.ctx.game.getFlag(flagKey("anom_" + id)); }

// 关键物件齐备 + 语音态 → 完成态（每次标记后与语音态后各检查一次；只触发一次）
function checkDone() {
  if (!M.ctx || !M.pack) return;
  const v = M.pack.voice, d = M.pack.done;
  if (!d) return;
  if (readState() !== (v ? v.toState : M.pack.fallbackState)) return;
  const all = M.pack.keyItems.every((id) => M.ctx.game.getFlag(flagKey("inv_" + id)));
  if (!all) return;
  setState(d.state);
  if (d.file) Audio.playFile(d.file, { volume: d.volume ?? 0.25 });
  if (d.toast) M.ctx.ui.toast(d.toast, "system");
  renderPanelContent(); // 面板开着则同步差分文本
}

// 播放语音；播完（或无法播放/超时兜底时）fromState → toState（只触发一次）
function playVoice(onEnded) {
  const v = M.pack && M.pack.voice;
  if (!v) { if (typeof onEnded === "function") onEnded(); return; }
  const el = Audio.playFile(v.file, { volume: v.volume ?? 0.85 });
  let advanced = false;
  const advance = () => {
    if (advanced) return;
    advanced = true;
    clearTimeout(timer);
    if (M.ctx && M.pack && readState() === v.fromState) {
      setState(v.toState);
      if (v.toast) M.ctx.ui.toast(v.toast, "system");
      renderPanelContent();
      checkDone(); // 关键物件可能已提前集齐：补触发完成态
    }
    if (typeof onEnded === "function") onEnded();
  };
  // 兜底：'ended' 未达（自动播放被拒/解码失败/标签页冻结）时按语音时长+余量推进
  const timer = setTimeout(advance, 8000);
  if (el && !el.ended) {
    el.addEventListener("ended", advance, { once: true });
    el.addEventListener("error", advance, { once: true });
  } else {
    advance(); // 无声环境 / 播放被拒：立即推进，不阻塞剧情
  }
}

/* ---------------- 环境声 ---------------- */

function startAmbient() {
  if (!M.pack || !M.pack.ambient) return;
  Audio.playFile(M.pack.ambient.file, { volume: M.pack.ambient.volume ?? 0.25, loop: true });
}

function stopAmbient() {
  if (!M.pack || !M.pack.ambient) return;
  try { Audio.stopFile(M.pack.ambient.file); } catch (_) { /* 静默 */ }
}

/* ---------------- 就近提示胶囊 ---------------- */

function ensureHint() {
  if (M.hintEl || typeof document === "undefined") return M.hintEl;
  const el = document.createElement("div");
  el.className = "inspect-hint";
  el.style.display = "none";
  document.body.appendChild(el);
  M.hintEl = el;
  return el;
}

function showHint(id) {
  const item = M.pack && M.pack.items[id];
  const el = ensureHint();
  if (!el || !item || M.panelEl) { hideHint(); return; }
  el.textContent = "调查 · " + item.name;
  el.style.display = "";
}

function hideHint() {
  if (M.hintEl) M.hintEl.style.display = "none";
}

/* ---------------- 调查面板 ---------------- */

function openPanel(id) {
  const item = M.pack && M.pack.items[id];
  if (!M.ctx || !item || typeof document === "undefined") return;
  closePanel();                       // 先收起旧面板（不重复 exitInspect 语义，见下）
  M.currentId = id;
  hideHint();
  // 相机环绕观察点：优先房间侧注册的 focus（物件真实摆位），内容包表为兜底
  let focus = item.focus;
  try {
    const roomIt = M.ctx.World3D.getInspectables().find((r) => r.id === id);
    if (roomIt && roomIt.focus) focus = roomIt.focus;
  } catch (_) { /* 静默 */ }
  try { M.ctx.World3D.inspectFocus(focus); } catch (_) { /* 静默 */ }

  const el = document.createElement("div");
  el.className = "inspect-panel";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "调查：" + item.title);
  el.innerHTML =
    '<div class="inspect-panel-head">' +
    '<h3 class="inspect-panel-title"></h3>' +
    '<button class="inspect-close" type="button" aria-label="关闭调查面板">✕</button>' +
    "</div>" +
    '<div class="inspect-panel-body"></div>' +
    '<div class="inspect-actions"></div>';
  el.querySelector(".inspect-panel-title").textContent = item.title;
  el.querySelector(".inspect-close").addEventListener("click", () => closePanel());
  document.body.appendChild(el);
  M.panelEl = el;
  renderPanelContent();
}

function closePanel() {
  if (!M.panelEl) return;
  M.panelEl.remove();
  M.panelEl = null;
  M.currentId = null;
  // 退出调查相机（引擎内部幂等：非调查态时为空操作）
  if (M.ctx) { try { M.ctx.World3D.exitInspect(); } catch (_) { /* 静默 */ } }
}

// 依据当前状态 / flags 重绘面板正文与按钮组（状态切换时同步）
function renderPanelContent() {
  const el = M.panelEl;
  const item = M.currentId && M.pack && M.pack.items[M.currentId];
  if (!el || !item || !M.ctx) return;
  const state = readState();
  const bodyEl = el.querySelector(".inspect-panel-body");
  const actEl = el.querySelector(".inspect-actions");
  const mk = (cls, text) => {
    const p = document.createElement("p");
    if (cls) p.className = cls;
    p.textContent = text;
    return p;
  };

  // 正文：初见 + 已观察细节 + 已标记异常 + 已记录提示
  bodyEl.innerHTML = "";
  const body = byState(item.body, state);
  if (body) bodyEl.appendChild(mk("inspect-intro", body));
  if (el._observed) {
    const d = byState(item.detail, state);
    if (d) bodyEl.appendChild(mk("inspect-detail", d));
  }
  if (isAnomalyMarked(M.currentId)) {
    const a = byState(item.anomaly, state);
    if (a) bodyEl.appendChild(mk("inspect-anomaly", a));
  }
  if (isRecorded(M.currentId)) {
    bodyEl.appendChild(mk("inspect-recorded", "✓ 已加入证据记录"));
  }

  // 按钮组
  actEl.innerHTML = "";
  const addBtn = (label, cls, disabled, onClick) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn inspect-btn" + (cls ? " " + cls : "");
    b.textContent = label;
    b.disabled = !!disabled;
    if (onClick) b.addEventListener("click", onClick);
    actEl.appendChild(b);
    return b;
  };

  if (item.actions.includes("observe")) {
    addBtn(el._observed ? "已观察 ✓" : "观察", "", !!el._observed, () => {
      el._observed = true;
      renderPanelContent();
    });
  }
  const anomalyText = byState(item.anomaly, state);
  if (item.actions.includes("mark") && anomalyText) {
    const marked = isAnomalyMarked(M.currentId);
    addBtn(marked ? "已标记 ✓" : "标记异常", "inspect-btn--anomaly", marked, () => {
      M.ctx.game.setFlag(flagKey("anom_" + M.currentId), true);
      renderPanelContent();
    });
  }
  if (item.actions.includes("record")) {
    const rec = isRecorded(M.currentId);
    addBtn(rec ? "已记录 ✓" : "加入证据记录", "btn--human", rec, () => {
      M.ctx.game.setFlag(flagKey("inv_" + M.currentId), true);
      M.ctx.ui.toast("已加入证据记录：" + item.name, "system");
      renderPanelContent();
      checkDone();
    });
  }
  if (item.actions.includes("play-voice") && M.pack.voice) {
    const played = readState() !== M.pack.voice.fromState;
    const b = addBtn(played ? "重播语音留言" : "播放语音留言", "btn--primary", false, () => {
      b.disabled = true;
      b.textContent = "播放中…";
      playVoice(() => {
        b.disabled = false;
        b.textContent = "重播语音留言";
      });
    });
  }
}

/* ---------------- World3D 事件（只订阅一次，M.active 门控） ---------------- */

function onProximity(id) {
  if (!M.active || !M.pack) return;
  if (id && M.pack.items[id]) showHint(id);
  else hideHint();
}

function onInspectPick(id) {
  if (!M.active || !M.pack || !M.pack.items[id]) return;
  openPanel(id);
}

function onKeyDown(e) {
  if (!M.active || e.key !== "Escape" || !M.panelEl) return;
  closePanel(); // 引擎自身的 ESC 处理同时退出相机；exitInspect 幂等
}

/* ---------------- 导出 ---------------- */

export const Inspect = {
  // ctx: { game, ui, World3D, envId }
  enter(ctx) {
    if (!ctx || !ctx.game || !ctx.World3D) return;
    M.ctx = ctx;
    if (!M.subscribed) {
      M.subscribed = true;
      try {
        ctx.World3D.on("proximity", onProximity);
        ctx.World3D.on("inspect", onInspectPick);
      } catch (_) { /* 静默 */ }
    }
    if (!M.keysBound && typeof window !== "undefined") {
      M.keysBound = true;
      try { window.addEventListener("keydown", onKeyDown); } catch (_) { /* 静默 */ }
    }
    // 按内容包注册表激活；无包的空间静默
    const loader = PACK_LOADERS[ctx.envId];
    if (!loader) { M.active = false; M.pack = null; return; }
    const token = ++M.packToken;
    M.active = false;
    loader().then((mod) => {
      if (token !== M.packToken || !M.ctx) return;   // 已 exit 或又 enter 了别的空间
      M.pack = mod.default || mod;
      M.active = true;
      // 恢复现场：无存档时可用 initialState 钩子（如 R-12 已归档 → dawn）
      let state = M.ctx.game.getFlag(flagKey("state"));
      if (!state && typeof M.pack.initialState === "function") {
        try { state = M.pack.initialState(M.ctx) || null; } catch (_) { state = null; }
        if (state) M.ctx.game.setFlag(flagKey("state"), state);
      }
      try { M.ctx.World3D.roomSetState(readState()); } catch (_) { /* 静默 */ }
      startAmbient(); // 环境声循环
      // 首次进入时浏览器可能尚未放行音频（自动播放策略）：借首次手势重试一次
      if (!M.ambientRetryBound && typeof window !== "undefined") {
        M.ambientRetryBound = true;
        const retry = () => { if (M.active) startAmbient(); };
        try {
          window.addEventListener("pointerdown", retry, { once: true });
          window.addEventListener("keydown", retry, { once: true });
        } catch (_) { /* 静默 */ }
      }
    }).catch(() => { /* 包加载失败：静默不激活 */ });
  },

  exit() {
    M.packToken++;            // 使进行中的异步加载失效
    M.active = false;
    closePanel();
    hideHint();
    stopAmbient();
    M.pack = null;
    M.ctx = null;
  },
};
