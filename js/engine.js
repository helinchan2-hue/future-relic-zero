// ============================================================
// js/engine.js — 游戏核心：状态、变量、存档、场景路由、事件总线
// 模块顶层不得触碰 DOM（契约 §10.10），一切 DOM 操作在函数内。
// ============================================================
import { UI } from "./components.js";
import prologue from "./scenes/prologue.js";
import level1 from "./scenes/level1.js";
import level2 from "./scenes/level2.js";
import level3 from "./scenes/level3.js";
import level4 from "./scenes/level4.js";
import level5 from "./scenes/level5.js";
import multiplayer from "./scenes/multiplayer.js";
// ---- ARCH3D（W4 追加）：3D 枢纽场景注册 ----
import world3d from "./scenes/world3d.js";

const SCENES = { prologue, level1, level2, level3, level4, level5, multiplayer, world3d };

const SAVE_KEY = "fr0_save_v1"; // 契约 §10.7：存档键统一
const COUNTDOWN_TOTAL = 2520;   // 42 分钟未来追踪倒计时（契约 §10.2）

// 变量范围：TI/FS/PI 0-100；TR -3..+3
const VAR_RANGES = { TI: [0, 100], FS: [0, 100], PI: [0, 100], TR: [-3, 3] };

function defaultState(playerCount = 1) {
  return {
    vars: { TI: 0, FS: 50, PI: 0, TR: 0 },
    flags: {},
    evidence: {},
    timeline: [],
    scene: "prologue",
    checkpoint: "",
    countdownLeft: COUNTDOWN_TOTAL,
    countdownEverStarted: false,
    playerCount,
    secretsRevealed: {},
    log: [],
  };
}

function clamp(name, v) {
  const [min, max] = VAR_RANGES[name] || [0, 100];
  return Math.min(max, Math.max(min, v));
}

// ---- 倒计时内部状态（不放入 Game.state，随存档信封持久化）----
const cd = {
  timer: null,      // setInterval 句柄
  endsAt: 0,        // 基于真实时钟的截止时刻（切页/刷新不产生重复计时）
  paused: false,
  zeroFired: false, // 归零回调是否已触发（持久化，防止刷新后重复触发）
  zeroCbs: [],
  lastSavedLeft: -1,
};

function storageGet() {
  try { return localStorage.getItem(SAVE_KEY); } catch { return null; }
}

// art.js（A3）与 audio.js（B7）由其他开发者并行创建；
// 采用惰性动态导入，文件缺失时优雅降级为 null，引擎不受影响。
let _art = null, _audio = null, _depsTried = false;
async function loadDeps() {
  if (_depsTried) return;
  _depsTried = true;
  try { _art = (await import("./art.js")).Art; } catch { _art = null; }
  try { _audio = (await import("./audio.js")).Audio; } catch { _audio = null; }
}

export const Game = {
  state: defaultState(),

  // ---------- 生命周期 ----------
  async init() {
    const restored = this.load();
    if (!restored) this.newGame(1);
    this._mountChrome();
    UI.refreshHud();
    // 刷新恢复：若倒计时曾启动且未暂停，按真实截止时刻恢复，不新建重复计时逻辑。
    // 计时器未运行时才重启（幂等）。"页面关闭期间耗尽"（left=0 且 zeroFired=false）
    // 的归零事件由 onZero 注册时的补发机制负责，避免在此与场景回调注册竞争。
    if (
      this.state.countdownEverStarted && !cd.paused && !cd.timer &&
      this.state.countdownLeft > 0
    ) {
      this._runTimer();
    }
    await this.goto(this.state.scene, { resume: true });
  },

  newGame(playerCount = 1) {
    this.state = defaultState(playerCount);
    // ARCH3D（W4 追加）：默认启用 3D 枢纽；浏览器 init 失败时不置
    // window.__world3d_active，流程自动与经典模式一致（仅新增默认值）
    this.state.flags.world3d = true;
    cd.endsAt = 0; cd.paused = false; cd.zeroFired = false;
    cd.zeroCbs = []; cd.lastSavedLeft = -1;
    this._stopTimer();
    this.save();
  },

  // ---------- 场景路由 ----------
  async goto(sceneId, opts = {}) {
    // ---- ARCH3D（W4 追加）：3D 重定向钩子 ----
    // 浏览器 3D 激活（index.html 内联脚本在 World3D.init 成功时置
    // window.__world3d_active）且 flags.world3d 开启时，序章→关卡、
    // 关卡→关卡的推进先回到 3D 枢纽 world3d；world3d 场景内部直达 levelN
    // 不重定向。Node 测试无 __world3d_active → 钩子不触发，既有测试零影响。
    // multiplayer 的中场往返（mpNext → levelN）保持直达，不经过枢纽，
    // 以保住已验证的多人流程语义（对契约条件的收窄，已在汇报中注明）。
    if (
      typeof window !== "undefined" && window.__world3d_active &&
      this.state.flags.world3d &&
      /^level[1-5]$/.test(sceneId) &&
      this.state.scene !== "world3d" &&
      this.state.scene !== "multiplayer"
    ) {
      const cur = /^level([1-5])$/.exec(this.state.scene);
      const tgt = /^level([1-5])$/.exec(sceneId);
      // 当前场景也是 levelN（N<目标）：记录已完成幕，供枢纽推进解锁数
      if (cur && tgt && Number(cur[1]) < Number(tgt[1])) {
        this.state.flags.world_lastDone = Number(cur[1]); // 下方 save() 一并持久化
      }
      sceneId = "world3d";
    }
    const scene = SCENES[sceneId];
    if (!scene) throw new Error(`未注册的场景：${sceneId}`);
    if (this.state.scene !== sceneId && !opts.keepCheckpoint) this.state.checkpoint = "";
    this.state.scene = sceneId;
    this.save();
    this.emit("scene", { id: sceneId });
    UI.dockSet(null);
    UI.setScreen("");
    await loadDeps();
    await scene.run(this, UI, _art, _audio);
  },

  checkpoint(id) {
    this.state.checkpoint = id;
    this.save();
  },

  // ---------- 变量（自动夹取 + 日志 + HUD 刷新）----------
  addVar(name, delta, reason = "") {
    if (!(name in VAR_RANGES)) return;
    const next = clamp(name, (this.state.vars[name] ?? 0) + delta);
    // TR 按整数档位计
    this.state.vars[name] = name === "TR" ? Math.round(next) : Math.round(next * 10) / 10;
    this.state.log.push({
      t: new Date().toISOString(),
      text: `变量 ${name} ${delta >= 0 ? "+" : ""}${delta}${reason ? `（${reason}）` : ""}`,
    });
    this.emit("var", { name, delta });
    UI.refreshHud();
    this.save();
  },

  getVar(name) { return this.state.vars[name]; },

  // ---------- 标记 ----------
  setFlag(k, v) { this.state.flags[k] = v; this.save(); },
  getFlag(k) { return this.state.flags[k]; },

  // ---------- 证据（幂等）----------
  foundEvidence(rid, tags = []) {
    if (this.state.evidence[rid]) return; // 幂等：重复发现不重复提示
    this.state.evidence[rid] = { found: true, tags, note: "" };
    this.state.log.push({ t: new Date().toISOString(), text: `证据归档：${rid}` });
    UI.toast(`新证据已归档：${rid}`, "system");
    this.emit("evidence", { rid });
    this.save();
  },

  hasEvidence(rid) { return !!this.state.evidence[rid]; },
  evidenceCount() { return Object.keys(this.state.evidence).length; },

  // ---------- 倒计时 ----------
  countdown: {
    // 幂等：已启动则仅按需校准，绝不重复创建计时器
    start(seconds = COUNTDOWN_TOTAL) {
      if (!Game.state.countdownEverStarted) {
        Game.state.countdownEverStarted = true;
        Game.state.countdownLeft = seconds;
        cd.endsAt = Date.now() + seconds * 1000;
        cd.paused = false;
        cd.zeroFired = false;
        Game.save();
        Game._runTimer();
      } else if (cd.paused) {
        this.resume();
      } else {
        Game._runTimer(); // 保险：确保计时器存活（重复调用是安全的）
      }
      UI.refreshHud();
    },
    add(sec) {
      Game.state.countdownLeft = Math.max(0, Game.state.countdownLeft + sec);
      if (!cd.paused) cd.endsAt = Date.now() + Game.state.countdownLeft * 1000;
      if (Game.state.countdownLeft > 0) cd.zeroFired = false; // 重置缓冲后允许再次触发归零事件
      // 归零后计时器已停：补充缓冲时重启计时器（_runTimer 自带幂等守卫）
      if (Game.state.countdownLeft > 0 && !cd.paused && !cd.timer) Game._runTimer();
      Game.save();
      UI.refreshHud();
    },
    pause() {
      if (cd.paused) return;
      if (!Game.state.countdownEverStarted) return; // 防御：倒计时从未启动时不得把 countdownLeft 置 0
      Game.state.countdownLeft = Math.max(0, Math.ceil((cd.endsAt - Date.now()) / 1000));
      cd.paused = true;
      Game._stopTimer();
      Game.save();
      UI.refreshHud();
    },
    resume() {
      if (!cd.paused) return;
      cd.paused = false;
      cd.endsAt = Date.now() + Game.state.countdownLeft * 1000;
      Game.save();
      Game._runTimer();
      UI.refreshHud();
    },
    onZero(cb) {
      if (typeof cb === "function") cd.zeroCbs.push(cb);
      // 补发"到期未触发"的归零事件：倒计时在页面关闭期间耗尽后刷新，
      // countdownLeft=0 但 zeroFired=false——场景注册回调时立即补发一次，
      // 保证归零压力事件不丢失，且只在有监听者后才消耗 zeroFired。
      if (
        Game.state.countdownEverStarted && !cd.paused &&
        Game.state.countdownLeft <= 0 && !cd.zeroFired
      ) {
        cd.zeroFired = true;
        Game.save();
        const cbs = cd.zeroCbs.slice();
        setTimeout(() => {
          cbs.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
        }, 0);
      }
    },
  },

  _runTimer() {
    if (cd.timer) return; // 幂等核心：同一时刻只允许一个计时器
    const tick = () => {
      const left = Math.max(0, Math.ceil((cd.endsAt - Date.now()) / 1000));
      Game.state.countdownLeft = left;
      UI.refreshHud();
      // 节流存档：仅在剩余秒数变化时写盘
      if (left !== cd.lastSavedLeft) {
        cd.lastSavedLeft = left;
        Game.save();
      }
      if (left <= 0) {
        Game._stopTimer();
        if (!cd.zeroFired) {
          cd.zeroFired = true; // 持久化的归零标记：刷新后不重复触发
          Game.save();
          // 叙事压力事件，绝不替玩家做选择（契约 §10.4）
          cd.zeroCbs.forEach((cb) => { try { cb(); } catch (e) { console.error(e); } });
        }
      }
    };
    // 首个 tick 交给 interval（不同步执行）：init 恢复路径下场景可在首个 tick
    // 之前完成 onZero 注册，避免归零事件在无人监听时落空。
    cd.timer = setInterval(tick, 250);
    // 切页/后台恢复：回到前台时立即按真实时钟校准，不产生第二计时器
    if (typeof document !== "undefined" && !cd._visBound) {
      cd._visBound = true;
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && !cd.paused && Game.state.countdownEverStarted) tick();
      });
    }
  },

  _stopTimer() {
    if (cd.timer) { clearInterval(cd.timer); cd.timer = null; }
  },

  // ---------- 存档 ----------
  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        v: 1,
        state: this.state,
        cd: {
          endsAt: cd.endsAt,
          paused: cd.paused,
          zeroFired: cd.zeroFired,
        },
      }));
    } catch { /* 隐私模式等场景下静默降级 */ }
  },

  load() {
    const raw = storageGet();
    if (!raw) return false;
    try {
      const data = JSON.parse(raw);
      if (!data || !data.state) return false;
      // 与默认状态合并，兼容旧存档缺字段
      this.state = { ...defaultState(), ...data.state, vars: { ...defaultState().vars, ...(data.state.vars || {}) } };
      if (data.cd) {
        cd.endsAt = data.cd.endsAt || 0;
        cd.paused = !!data.cd.paused;
        cd.zeroFired = !!data.cd.zeroFired;
        // 刷新后按真实截止时刻重算剩余时间
        if (this.state.countdownEverStarted && !cd.paused) {
          this.state.countdownLeft = Math.max(0, Math.ceil((cd.endsAt - Date.now()) / 1000));
        }
      }
      return true;
    } catch {
      return false;
    }
  },

  hasSave() { return storageGet() !== null; },

  clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    this._stopTimer();
  },

  // ---------- 事件总线 ----------
  _listeners: {},
  on(evt, cb) {
    (this._listeners[evt] ||= []).push(cb);
  },
  off(evt, cb) {
    const list = this._listeners[evt];
    if (list) this._listeners[evt] = list.filter((f) => f !== cb);
  },
  emit(evt, payload) {
    (this._listeners[evt] || []).forEach((cb) => { try { cb(payload); } catch (e) { console.error(e); } });
  },

  // ---------- 外壳装配（HUD / dock）----------
  _mountChrome() {
    if (typeof document === "undefined" || this._chromeMounted) return;
    this._chromeMounted = true;
    document.querySelectorAll("#dock [data-dock]").forEach((btn) => {
      btn.addEventListener("click", () => {
        UI.openDock(btn.dataset.dock);
        UI.dockSet(btn.dataset.dock);
      });
    });
    this.on("var", () => UI.refreshHud());
    this.on("scene", () => UI.refreshHud());
  },
};
