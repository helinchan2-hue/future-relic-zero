// ============================================================
// js/3d/explore-bridge.js — 探索桥接工程师
// 剧情关卡 ↔ 3D 探索层（World3D）之间的桥接模块。
//
// 职责：
//   1. 关卡内把 js/data/explore-spots.js 中尚未归档的证据，
//      以动态热点（id: 'spot-'+rid）注入当前 3D 现场；
//   2. 全局 hotspot 事件只绑一次，'spot-' 前缀路由到当前 session 的 onPick；
//   3. sync() 把已找到证据的热点标为 done；detach() 清空 session 与
//      对话上下文（动态热点随下次 World3D.load 自动清除，无需手动移除）；
//   4. showCharacterDialog() 人物广告牌点击 → 按剧情阶段选取对话组弹窗；
//      registerDialogCtx() 登记对话上下文并全局只绑一次 'character' 监听，
//      场景代码无需各自绑定；
//   5. UI 提醒：注入 ≥1 个点位时 #mode-toggle 加 pulse 类；全部点位
//      done / detach 时移除；点击 'spot-' 热点前自动退出探索模式，
//      保证证据查看 UI 在终端模式可见。
//   6. 剧情阶段热刷新（任务A）：registerDialogCtx 时对 game 的
//      'evidence'/'var' 事件只绑一次监听；事件或 sync() 触发时重新
//      resolveEnvVariant 当前环境，__stage 变化则 World3D.load 重建，
//      并重新注入未归档点位（避免死循环：load 本身不发射剧情事件）。
//
// 防御：
//   · available() 检测 window.__world3d_active（index.html 引导脚本置位）；
//   · attach() 内动态 import 全部 try/catch，3D 层缺失时 return false；
//   · Node 环境（无 window/document）所有方法静默 no-op；
//   · 模块顶层不触碰 DOM。
// ============================================================

// ---------- 角色 id → 头像文件名 / 显示名（assets/img 已确认存在）----------
const CHAR_META = {
  linyu:    { file: "char-linyu",    name: "林屿" },
  sys07:    { file: "char-sys07",    name: "档案助手07" },
  zhoulan:  { file: "char-zhoulan",  name: "周岚" },
  luozheng: { file: "char-luozheng", name: "罗峥" },
  xiaoman:  { file: "char-xiaoman",  name: "林小满" },
  guqinghe: { file: "char-guqinghe", name: "顾清禾" },
  chengye:  { file: "char-chengye",  name: "程野" },
};

// ---------- 模块私有状态（Node 环境下仅为内存数据，无 DOM 副作用）----------
let _session = null;    // 当前 attach 会话 { game, ui, levelId, onPick, spots, World3D }
let _bound = false;     // World3D.on('hotspot') 全局只绑一次
let _dialogCtx = null;  // registerDialogCtx 登记的对话上下文 { game, ui }
let _charBound = false; // World3D.on('character') 全局只绑一次

// ---------- 剧情阶段热刷新（任务A）私有状态 ----------
const _lastStages = Object.create(null); // envId -> 最近一次已呈现的阶段 id
let _stageBoundGame = null;              // 已绑定 evidence/var 监听的 game（只绑一次）
let _refreshing = false;                 // 热刷新进行中（防重入）
let _refreshQueued = false;              // 刷新期间又来了新事件：结束后再跑一轮

// 由 game 构建 resolveEnvVariant 所需的只读状态快照（引用传递，不做深拷贝）
function ctxOf(game) {
  const st = (game && game.state) || {};
  return { scene: st.scene, flags: st.flags, evidence: st.evidence, vars: st.vars };
}

// 注入当前会话内尚未归档的证据点位（attach 与热刷新重建后共用）
function injectSessionSpots(s) {
  let injected = 0;
  for (const sp of s.spots) {
    if (s.game.hasEvidence(sp.rid)) continue;
    s.World3D.addHotspot({
      id: "spot-" + sp.rid,
      label: sp.label,
      pos: sp.pos,
      variant: sp.variant,
    });
    injected++;
  }
  return injected;
}

// 已归档证据热点置 done；全部归档则撤下 pulse（sync 与热刷新共用，不触发刷新）
function syncSpots() {
  const s = _session;
  if (!s) return;
  try {
    for (const sp of s.spots) {
      if (s.game.hasEvidence(sp.rid)) {
        s.World3D.setHotspotState("spot-" + sp.rid, "done");
      }
    }
    if (s.spots.every((sp) => s.game.hasEvidence(sp.rid))) pulseToggle(false);
  } catch (_) { /* 静默 */ }
}

// 记录当前环境已呈现的阶段基线（attach 完成后调用：此时世界刚按当前 ctx 建好）
function noteStageBaseline(v2, World3D, game) {
  try {
    if (!v2 || typeof v2.resolveEnvVariant !== "function" || !World3D.current) return;
    const cfg = v2.resolveEnvVariant(World3D.current, ctxOf(game));
    _lastStages[World3D.current] = (cfg && cfg.__stage) || "base";
  } catch (_) { /* 静默 */ }
}

// 热刷新核心：阶段变化 → 重建当前环境并重新注入点位
async function doRefreshStage() {
  if (typeof window === "undefined" || !window.__world3d_active) return;
  const s = _session;
  if (!s || !s.World3D) return; // 仅在关卡探索会话内热刷新（world3d 枢纽自行 load）
  const World3D = s.World3D;
  if (!World3D.ok || !World3D.current) return;

  let v2 = null;
  try { v2 = await import("./environments.js"); } catch (_) { return; }
  if (!v2 || typeof v2.resolveEnvVariant !== "function") return;
  // 当前环境与会话所属关卡不符（切场竞态）：不动，交由场景流程处理
  const wantEnv = v2.ACT_ENV && v2.ACT_ENV[s.levelId];
  if (wantEnv && World3D.current !== wantEnv) return;

  // World3D.loading 标记等清零：load 进行期间重建会互相 dispose
  for (let i = 0; i < 60 && World3D.loading; i++) {
    await new Promise((r) => setTimeout(r, 50));
  }
  if (World3D.loading || _session !== s) return; // 等待期间会话已被替换/清理

  const envId = World3D.current;
  let cfg = null;
  try { cfg = v2.resolveEnvVariant(envId, ctxOf(s.game)); } catch (_) { return; }
  if (!cfg) return; // 静态环境（无 ctx）：不参与热刷新
  const stage = cfg.__stage || "base";
  if (_lastStages[envId] === stage) return; // 阶段未变：无需重建
  _lastStages[envId] = stage;

  // 重建世界（动态 spot 热点随本次 load 清除，需重新注入）
  const ok = await World3D.load(envId);
  if (!ok || _session !== s) return;
  const injected = injectSessionSpots(s);
  if (injected >= 1) pulseToggle(true);
  syncSpots();
}

// 刷新调度：防重入；进行中收到新事件则结束后再补一轮
function refreshStage() {
  if (typeof window === "undefined") return;
  if (_refreshing) { _refreshQueued = true; return; }
  _refreshing = true;
  (async () => {
    try {
      do {
        _refreshQueued = false;
        await doRefreshStage();
      } while (_refreshQueued);
    } catch (_) { /* 静默 */ } finally {
      _refreshing = false;
    }
  })();
}

function onStoryEvent() {
  try { refreshStage(); } catch (_) { /* 静默 */ }
}

// #mode-toggle 的 pulse 提醒（Node / 无按钮时静默 no-op）
function pulseToggle(on) {
  if (typeof document === "undefined") return;
  try {
    const btn = document.getElementById("mode-toggle");
    if (btn) btn.classList.toggle("pulse", !!on);
  } catch (_) { /* 静默 */ }
}

// 退出探索模式：等效于玩家点一次 #mode-toggle（Node 免疫）
function exitExploreMode() {
  if (typeof document === "undefined") return;
  try {
    if (document.body.classList.contains("world-explore")) {
      document.getElementById("mode-toggle")?.click();
    }
  } catch (_) { /* 静默 */ }
}

function bindHotspotOnce(World3D) {
  if (_bound) return;
  _bound = true;
  World3D.on("hotspot", (id) => {
    const s = _session;
    if (!s || typeof id !== "string" || !id.startsWith("spot-")) return;
    const rid = id.slice(5);
    // 先退出探索模式，保证证据查看 UI 在终端模式可见
    exitExploreMode();
    try {
      if (typeof s.onPick === "function") s.onPick(rid);
    } catch (_) { /* onPick 异常不冒泡进引擎回调 */ }
  });
}

// 'character' 监听全局只绑一次；绑定前对动态 import 容错
function bindCharacterOnce() {
  if (_charBound) return;
  import("./engine3d.js").then((e) => {
    const World3D = e && e.World3D;
    if (!World3D || _charBound) return;
    _charBound = true;
    World3D.on("character", (charId) => {
      const ctx = _dialogCtx;
      if (!ctx) return;
      try {
        ExploreBridge.showCharacterDialog(ctx.ui, ctx.game, charId);
      } catch (_) { /* 对话异常不冒泡进引擎回调 */ }
    });
  }).catch(() => { /* 3D 层缺失：静默 */ });
}

export const ExploreBridge = {
  /** 3D 探索层是否可用（index.html 引导脚本成功 init 后置位） */
  available() {
    return typeof window !== "undefined" && !!window.__world3d_active;
  },

  /**
   * 把某关未发现的证据点位注入 3D 现场。
   * 动态 import 失败 / World3D.ok=false → return false（调用方回退经典流程）。
   * @param {{game:object, ui:object, levelId:string, onPick:function}} opts
   * @returns {Promise<boolean>}
   */
  async attach({ game, ui, levelId, onPick } = {}) {
    if (typeof window === "undefined") return false; // Node 快速 no-op
    if (!game || !ui || !levelId) return false;
    try {
      const e = await import("./engine3d.js");
      const s = await import("../data/explore-spots.js");
      const v2 = await import("./environments.js");
      const World3D = e && e.World3D;
      if (!World3D) return false;
      // 启动/恢复竞态（浏览器走查确认的三重时序问题）：
      // ① boot 引导脚本是 async 的——three.module.js 体积大，其 import
      //    未完成前 __world3d_active 未置位、World3D.ok=false；
      // ② boot 先按默认场景加载 hub，scene 监听器随后才切到本关环境；
      // ③ load() 进行期间注入的动态热点会被 dispose 抹掉。
      // 统一等待：激活置位 + 引擎就绪 + 无进行中的 load + 已切到本关环境。
      const wantEnv = v2.ACT_ENV && v2.ACT_ENV[levelId];
      const ready = () =>
        window.__world3d_active && World3D.ok && !World3D.loading &&
        (!wantEnv || World3D.current === wantEnv);
      for (let i = 0; i < 120 && !ready(); i++) {
        await new Promise((r) => setTimeout(r, 50));
      }
      if (!ready()) return false;

      const spots = (s.EXPLORE_SPOTS && s.EXPLORE_SPOTS[levelId]) || [];
      _session = { game, ui, levelId, onPick, spots, World3D };
      bindHotspotOnce(World3D);
      // 关卡内人物广告牌点击也要能出对话（浏览器走查发现：只有 world3d
      // 登记过对话上下文，关卡 attach 时人物点击无人接听）
      this.registerDialogCtx(game, ui);

      // 只注入尚未归档的证据点位（随下次 World3D.load 自动清除）
      const injected = injectSessionSpots(_session);

      // 注入 ≥1 个点位：pulse 提醒玩家右上角可切换「探索」
      if (injected >= 1) pulseToggle(true);

      // 每关首次 attach：提示玩家可进入探索（flag 门控，不重复打扰）
      const tipKey = "exploreTip_" + levelId;
      if (!game.getFlag(tipKey)) {
        game.setFlag(tipKey, true);
        ui.toast("可点击右上角「探索」进入现场，寻找发光的遗物。", "system");
      }

      // 先记录当前环境阶段基线（世界刚按当前 ctx 建好），再 sync——
      // sync 内的热刷新比对以该基线为准，避免 attach 后立即误触发重建
      noteStageBaseline(v2, World3D, game);
      this.sync();
      return true;
    } catch (_) {
      return false; // 文件缺失 / 解析失败：静默降级
    }
  },

  /** 当前 session 内：已找到证据的热点标记为 done（琥珀色）；
      随后检查剧情阶段是否变化，变化则热刷新环境（氛围/人物立即生效） */
  sync() {
    syncSpots();
    refreshStage();
  },

  /** 清空当前 session 与对话上下文（热点随下次 World3D.load 自动清除） */
  detach() {
    _session = null;
    _dialogCtx = null;
    pulseToggle(false);
  },

  /**
   * 登记人物对话上下文，并全局只绑一次 World3D 'character' 监听。
   * 之后任意人物广告牌点击 → showCharacterDialog(ctx.ui, ctx.game, charId)。
   * 场景代码（world3d / 各关卡）统一走这里，无需各自绑定；
   * Node 环境 / 3D 不可用时静默 no-op。
   * @param {object} game
   * @param {object} ui
   */
  registerDialogCtx(game, ui) {
    if (!this.available() || !game || !ui) return;
    _dialogCtx = { game, ui };
    bindCharacterOnce();
    // 剧情阶段热刷新（任务A）：同一 game 只绑一次。
    // 证据归档（'evidence'）与变量变化（'var'）都可能推进剧情阶段——
    // 例如 R-13 归档后 b17core 转入玫红警示态、林屿影像显影。
    if (_stageBoundGame !== game && typeof game.on === "function") {
      _stageBoundGame = game;
      try {
        game.on("evidence", onStoryEvent);
        game.on("var", onStoryEvent);
      } catch (_) { /* 静默 */ }
    }
  },

  /**
   * 人物广告牌点击 → 按剧情阶段选取对话组，组内轮换弹窗。
   * 对话组由 char-dialogues.resolveCharLines(charId, ctx) 按当前状态快照
   * 选取（初见/调查中期/真相后…），选组失败回退基础组；
   * 组内仍按 game.getFlag('dlgIdx_'+charId) 递增轮换；
   * Node 环境 / 未知角色 / 数据缺失时静默 no-op。
   * @param {object} ui
   * @param {object} game
   * @param {string} charId  linyu/sys07/zhoulan/luozheng/xiaoman/guqinghe/chengye
   */
  showCharacterDialog(ui, game, charId) {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (!ui || !game || typeof ui.modal !== "function") return;
    const meta = CHAR_META[charId];
    if (!meta) return;

    // 动态 import 对话数据；失败静默
    import("../data/char-dialogues.js").then((mod) => {
      try {
        // 按当前剧情阶段选取对话组（任务A）；无匹配/无该导出时回退基础组
        let list = null;
        if (mod && typeof mod.resolveCharLines === "function") {
          list = mod.resolveCharLines(charId, ctxOf(game));
        }
        if (!list || !list.length) {
          list = mod.CHAR_DIALOGUES && mod.CHAR_DIALOGUES[charId];
        }
        if (!list || !list.length) return;
        const key = "dlgIdx_" + charId;
        const idx = Number(game.getFlag(key) || 0);
        const line = list[idx % list.length];
        game.setFlag(key, idx + 1);

        ui.modal({
          title: meta.name,
          body:
            `<img src="assets/img/${meta.file}.jpg" class="dlg-portrait" alt="${meta.name}">` +
            `<p class="dlg-line">${line}</p>`,
          actions: [{ label: "继续", value: true }],
        });
      } catch (_) { /* 静默 */ }
    }).catch(() => { /* 数据文件缺失：静默 */ });
  },
};
