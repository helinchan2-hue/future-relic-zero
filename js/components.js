// ============================================================
// js/components.js — UI 渲染助手（UI 对象）
// 所有 DOM 操作限定在 #screen / #overlay / #fx / #hud / #dock 内；
// 模块顶层不触碰 DOM（契约 §10.10），元素均按需惰性获取。
// 类名以 css/main.css 头部契约为准（D1 修复：全部生成类名对齐契约）。
// 说明：`.choice` / `.hold-btn` / `.holding` / `.overlay-backdrop` 为
// tests/driver.mjs 与 level5.js 依赖的兼容钩子类（无样式），
// 待测试驱动与场景侧改用契约类名后可移除。
// ============================================================
import { Game } from "./engine.js";

// 根据说话人推断对话色调：紫=系统，玫红=未来，琥珀=人类
function autoColor(speaker) {
  if (["系统", "07", "档案助手07", "穹顶"].includes(speaker)) return "system";
  if (/未知|未来|Z\.L\./.test(speaker)) return "future";
  return "human";
}

// 由变量推导 HUD 模糊状态语（不向玩家显示具体数值，契约 §3/§10）
function statusText(vars) {
  const { FS } = vars;
  if (FS >= 70) return "证据链稳定";
  if (FS >= 45) return "证据链存在轻微波动";
  if (FS >= 25) return "未来波动加剧";
  return "未来信号极不稳定";
}

// HUD 状态语对应的契约类（#hud-status.st-stable/.st-wave/.st-unstable）
function statusClass(vars) {
  const { FS } = vars;
  if (FS >= 70) return "st-stable";
  if (FS >= 45) return "st-wave";
  return "st-unstable";
}

// 减少动态偏好（无障碍）：为 true 时打字机等逐帧效果直接呈现终态
function prefersReducedMotion() {
  return typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// 非浏览器环境（Node 语法/逻辑测试）下 UI 静默降级
const hasDOM = typeof document !== "undefined";

function fmtClock(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

// 07 头像允许的 mood 类（契约：.avatar07.mood-archive/glitch/wake/person）
const SEVEN_MOODS = ["archive", "glitch", "wake", "person"];

export const UI = {
  // #screen 元素（惰性获取，保证 Node 语法检查安全）
  get screenEl() { return document.getElementById("screen"); },
  get overlayEl() { return document.getElementById("overlay"); },
  get fxEl() { return document.getElementById("fx"); },

  // HTML 转义
  esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  },

  // 从 HTML 字符串创建元素
  el(html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = html.trim();
    return tpl.content.firstElementChild;
  },

  // 替换工作区 HTML（场景唯一挂载点）
  setScreen(html) {
    const el = this.screenEl;
    if (el) el.innerHTML = html;
  },

  // 对话行容器：优先场景自建的 .dialogue 容器，否则直接挂 #screen
  _dialogueHost() {
    return this.screenEl.querySelector(".dialogue") || this.screenEl;
  },

  // 终端对话行：打字机效果，点击 / Enter / Space 可跳过（tabindex 键盘可达）
  say(speaker, text, opts = {}) {
    const color = opts.color || "auto";
    const tone = color === "auto" ? autoColor(speaker) : color;
    const line = this.el(
      `<div class="dlg tone-${tone}${opts.glitch ? " dlg--glitch" : ""}" tabindex="0" role="button" aria-label="点击或按回车跳过">` +
      `<span class="dlg-speaker">${this.esc(speaker)}</span>` +
      `<p class="dlg-text"></p></div>`
    );
    this._dialogueHost().appendChild(line);
    line.scrollIntoView({ block: "nearest" });
    const p = line.querySelector(".dlg-text");
    // 减少动态偏好：不做逐字动画，直接呈现全文
    if (prefersReducedMotion()) {
      p.textContent = text;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let i = 0, done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearInterval(t);
        p.textContent = text;
        line.removeEventListener("click", finish);
        line.removeEventListener("keydown", onKey);
        resolve();
      };
      const onKey = (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); finish(); }
      };
      line.addEventListener("click", finish);
      line.addEventListener("keydown", onKey);
      const t = setInterval(() => {
        i += 1;
        p.textContent = text.slice(0, i);
        if (i >= text.length) finish();
      }, 24);
    });
  },

  // 紫色系统行（无打字机，直接出现）
  async sysMsg(text) {
    const line = this.el(`<div class="sys-line">${this.esc(text)}</div>`);
    this._dialogueHost().appendChild(line);
    line.scrollIntoView({ block: "nearest" });
  },

  // 玫红未来消息覆盖层；同一 id 全局只弹一次（flags["fm_"+id] 去重，刷新后不重复弹）
  futureMsg(id, sender, text) {
    const key = "fm_" + id;
    if (Game.state.flags[key]) return Promise.resolve();
    Game.setFlag(key, true);
    Game.state.log.push({ t: new Date().toISOString(), text: `收到未来消息：${id}（${sender}）` });
    Game.emit("futureMsg", { id });
    Game.save();
    if (!hasDOM) return Promise.resolve(); // 无 DOM 环境下仅保留去重逻辑
    const box = this.el(
      `<div class="modal-backdrop overlay-backdrop">` +
      `<div class="future-msg" role="alertdialog" aria-label="来自未来的消息">` +
      `<div class="future-msg-head">来信监测 · 回声协议</div>` +
      `<div class="future-msg-sender">${this.esc(sender)}</div>` +
      `<p class="future-msg-text">${this.esc(text)}</p>` +
      `<button class="btn btn--danger future-msg-ok">接收并归档</button>` +
      `</div></div>`
    );
    this.overlayEl.appendChild(box);
    this.fxGlitch(1);
    return new Promise((resolve) => {
      box.querySelector(".future-msg-ok").addEventListener("click", () => {
        box.remove();
        resolve();
      });
    });
  },

  // 选项按钮组 → resolve 选中 option.value
  // 容器契约类 .choice-block；.choice 为测试驱动兼容钩子（无样式）
  choice(prompt, options) {
    const wrap = this.el(
      `<div class="choice-block choice">` +
      (prompt ? `<p class="choice-prompt">${this.esc(prompt)}</p>` : "") +
      `<div class="choice-options"></div></div>`
    );
    const list = wrap.querySelector(".choice-options");
    options.forEach((op) => {
      const btn = this.el(
        `<button class="btn choice-btn tone-${op.tone || "normal"}">` +
        `<span class="choice-label">${this.esc(op.label)}</span>` +
        (op.desc ? `<span class="choice-desc">${this.esc(op.desc)}</span>` : "") +
        `</button>`
      );
      btn.addEventListener("click", () => {
        list.querySelectorAll("button").forEach((b) => (b.disabled = true));
        btn.classList.add("is-chosen"); // 选中态（main.css 暂无 .is-chosen 规则，见修复汇报）
        cleanup();
        resolveOp(op.value);
      });
      list.appendChild(btn);
    });
    this._dialogueHost().appendChild(wrap);
    wrap.scrollIntoView({ block: "nearest" });
    let resolveOp;
    const cleanup = () => {};
    return new Promise((resolve) => { resolveOp = resolve; });
  },

  // 长按确认（最终选择用）：按住 ms 毫秒后 resolve(true)；松开中断；可取消 resolve(false)
  // 契约体系：.lp-btn/.lp-fill/.lp-label + .is-holding（与 prologue.js 内联版一致，
  // 进度由 CSS transition var(--lp-ms) 驱动）；.hold-btn/.holding 为测试驱动兼容钩子。
  // 注意：取消按钮不得放入 .modal-actions（通用弹窗按钮位），避免被当作普通弹窗按钮误点。
  confirmLongPress(label, ms = 3000) {
    const box = this.el(
      `<div class="modal-backdrop overlay-backdrop">` +
      `<div class="modal" role="alertdialog" aria-label="长按确认">` +
      `<div class="modal-body">` +
      `<p>${this.esc(label)}</p>` +
      `<button class="lp-btn hold-btn" type="button" style="--lp-ms:${ms}ms;" aria-label="长按确认">` +
      `<div class="lp-fill"></div><span class="lp-label">长按确认</span>` +
      `</button>` +
      `<div class="mt center"><button class="btn btn--ghost hold-cancel">取消</button></div>` +
      `</div>` +
      `</div></div>`
    );
    this.overlayEl.appendChild(box);
    const holdBtn = box.querySelector(".lp-btn");
    return new Promise((resolve) => {
      let timer = null, done = false;
      const finish = (val) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        holdBtn.classList.remove("is-holding", "holding");
        box.remove();
        resolve(val);
      };
      const begin = (e) => {
        e.preventDefault();
        if (done || holdBtn.classList.contains("is-holding")) return;
        holdBtn.classList.add("is-holding", "holding");
        timer = setTimeout(() => finish(true), ms);
      };
      const cancel = () => {
        if (done) return;
        clearTimeout(timer);
        holdBtn.classList.remove("is-holding", "holding");
      };
      holdBtn.addEventListener("pointerdown", begin);
      holdBtn.addEventListener("pointerup", cancel);
      holdBtn.addEventListener("pointerleave", cancel);
      holdBtn.addEventListener("pointercancel", cancel);
      // 键盘可操作：按住空格/回车等同长按
      holdBtn.addEventListener("keydown", (e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) begin(e);
      });
      holdBtn.addEventListener("keyup", (e) => {
        if (e.key === " " || e.key === "Enter") cancel();
      });
      box.querySelector(".hold-cancel").addEventListener("click", () => finish(false));
    });
  },

  // 轻提示（契约：.toast tone-*；出场动画内置于 .toast，出场用 .is-out）
  toast(text, tone = "system") {
    if (!hasDOM) return;
    const t = this.el(`<div class="toast tone-${tone}">${this.esc(text)}</div>`);
    this.overlayEl.appendChild(t);
    setTimeout(() => { t.classList.add("is-out"); setTimeout(() => t.remove(), 320); }, 2400);
  },

  // 弹窗：actions:[{label,value,tone}] → resolve value
  // 动作按钮契约：.btn + .btn--primary/--danger/--human
  modal({ title, body, actions = [] }) {
    const toneBtn = (tone) =>
      tone === "danger" ? "btn--danger" : tone === "human" ? "btn--human" : "btn--primary";
    const box = this.el(
      `<div class="modal-backdrop overlay-backdrop">` +
      `<div class="modal" role="dialog" aria-modal="true">` +
      (title ? `<h3 class="modal-title">${this.esc(title)}</h3>` : "") +
      `<div class="modal-body">${typeof body === "string" ? body : ""}</div>` +
      `<div class="modal-actions"></div>` +
      `</div></div>`
    );
    if (body instanceof HTMLElement) box.querySelector(".modal-body").appendChild(body);
    const actWrap = box.querySelector(".modal-actions");
    this.overlayEl.appendChild(box);
    // 虚拟键盘遮挡防御：输入框聚焦时滚入可视区
    box.querySelectorAll("input, textarea").forEach((inp) => {
      inp.addEventListener("focus", () => inp.scrollIntoView({ block: "center" }));
    });
    return new Promise((resolve) => {
      actions.forEach((a) => {
        const btn = this.el(`<button class="btn ${toneBtn(a.tone)}">${this.esc(a.label)}</button>`);
        btn.addEventListener("click", () => { box.remove(); resolve(a.value); });
        actWrap.appendChild(btn);
      });
      if (!actions.length) {
        const btn = this.el(`<button class="btn">关闭</button>`);
        btn.addEventListener("click", () => { box.remove(); resolve(null); });
        actWrap.appendChild(btn);
      }
    });
  },

  // 防卡提示（不扣分，只影响结算统计，由场景记录）
  // 契约 .hint::before 已带"提示 · "前缀，JS 不再重复添加
  hint(text) {
    const old = this.overlayEl.querySelector(".hint");
    if (old) old.remove();
    const h = this.el(`<div class="hint">${this.esc(text)}</div>`);
    this.overlayEl.appendChild(h);
    setTimeout(() => h.remove(), 5000);
  },

  // 弹出证据卡（数据来自 story.js RELICS；惰性导入，缺失时回退到存档记录）
  // 契约体系：.evi-card/.evi-head/.evi-id/.evi-name/.evi-type/.evi-section/.evi-facts/.evi-links/.chip
  async showEvidence(rid) {
    let relic = null;
    try {
      const mod = await import("./data/story.js");
      relic = mod.RELICS ? mod.RELICS[rid] : null;
    } catch { relic = null; }
    let visual = "";
    try {
      const Art = (await import("./art.js")).Art;
      if (Art && relic && typeof Art.relicVisual === "function") visual = Art.relicVisual(rid);
    } catch { visual = ""; }
    const rec = Game.state.evidence[rid];
    const restored = !!(relic && rec && Game.getFlag("restored_" + rid));
    const body = this.el(
      `<div class="evi-card">` +
      `<div class="evi-head">` +
      `<span class="evi-id">${this.esc(rid)}</span>` +
      `<h4 class="evi-name">${this.esc(relic ? relic.name : "未命名遗物")}</h4>` +
      (relic && relic.type ? `<span class="evi-type">${this.esc(relic.type)}</span>` : "") +
      `</div>` +
      (visual ? `<div class="evi-visual">${visual}</div>` : "") +
      `<div class="evi-section ${restored ? "evi-section--restored" : "evi-section--broken"}">` +
      `<h4>${restored ? "修复记录" : "破损记录"}</h4>` +
      `<p>${this.esc(
        relic ? (restored ? relic.restored : relic.broken)
              : "终端中暂无该遗物的详细数据。"
      )}</p></div>` +
      (relic && relic.facts && relic.facts.length
        ? `<div class="evi-facts">` + relic.facts.map((f) => `<span class="chip">${this.esc(f)}</span>`).join("") + `</div>`
        : "") +
      (rec && rec.tags && rec.tags.length
        ? `<div class="evi-links">关联标记：` + rec.tags.map((t) => `<span class="chip">${this.esc(t)}</span>`).join("") + `</div>`
        : "") +
      `</div>`
    );
    return this.modal({ title: "证据卡", body, actions: [{ label: "关闭", value: null }] });
  },

  // 刷新年份 / 倒计时 / 状态语
  refreshHud() {
    if (!hasDOM) return;
    const yearEl = document.getElementById("hud-year");
    const cdEl = document.getElementById("hud-countdown");
    const stEl = document.getElementById("hud-status");
    if (!yearEl || !cdEl || !stEl) return;
    const year = Game.state.flags.hudYear || "2026";
    // 年份波动：契约 #hud-year .hud-year-alt（玫红闪烁的第二年份）
    if (Game.state.flags.yearFlux) {
      yearEl.innerHTML = `${this.esc(year)} <span class="hud-year-alt">⇄ 2049</span>`;
    } else {
      yearEl.textContent = year;
    }
    if (Game.state.countdownEverStarted) {
      const left = Game.state.countdownLeft;
      cdEl.textContent = `追踪 ${fmtClock(left)}`;
      cdEl.classList.toggle("is-urgent", left > 0 && left <= 300); // ≤5 分钟末段压力
    } else {
      cdEl.textContent = "追踪 --:--";
      cdEl.classList.remove("is-urgent");
    }
    stEl.textContent = statusText(Game.state.vars);
    stEl.classList.remove("st-stable", "st-wave", "st-unstable");
    stEl.classList.add(statusClass(Game.state.vars));
  },

  // 高亮 dock 页签（传 null 清除高亮）
  dockSet(tab) {
    if (!hasDOM) return;
    document.querySelectorAll("#dock [data-dock]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.dock === tab);
    });
  },

  // 打开 dock 面板：档案 / 时间线 / 通讯 / 07（读取 Game.state 渲染）
  // 契约 sheet 体系：.sheet/.sheet-head/.sheet-title/.sheet-close/.sheet-body
  async openDock(tab) {
    this.closeDock();
    const panel = this.el(
      `<div class="sheet" role="dialog" aria-label="终端工具面板">` +
      `<div class="sheet-head"><h3 class="sheet-title"></h3>` +
      `<button class="sheet-close" aria-label="关闭面板">×</button></div>` +
      `<div class="sheet-body"></div>` +
      `</div>`
    );
    const titleEl = panel.querySelector(".sheet-title");
    const bodyEl = panel.querySelector(".sheet-body");
    panel.querySelector(".sheet-close").addEventListener("click", () => this.closeDock());

    if (tab === "archive") {
      titleEl.textContent = "档案 · 已归档遗物";
      const ids = Object.keys(Game.state.evidence);
      if (!ids.length) {
        bodyEl.innerHTML = `<p class="dim">尚未归档任何证据。</p>`;
      } else {
        let relics = {};
        try { relics = (await import("./data/story.js")).RELICS || {}; } catch { relics = {}; }
        const grid = this.el(`<div class="arch-grid"></div>`);
        ids.sort().forEach((rid) => {
          const r = relics[rid];
          const item = this.el(
            `<button class="arch-item">` +
            `<span class="arch-id">${this.esc(rid)}</span>` +
            `<span>${this.esc(r ? r.name : "数据待修复")}</span>` +
            `</button>`
          );
          item.addEventListener("click", () => { this.closeDock(); this.showEvidence(rid); });
          grid.appendChild(item);
        });
        bodyEl.appendChild(grid);
      }
    } else if (tab === "timeline") {
      titleEl.textContent = "时间线 · 白噪事件";
      const tl = Game.state.timeline;
      if (!tl.length) {
        bodyEl.innerHTML = `<p class="dim">时间线尚未建立。已确认的事件将按时刻排列在这里。</p>`;
      } else {
        const list = this.el(`<ul class="tl-list"></ul>`);
        [...tl].sort((a, b) => String(a.time).localeCompare(String(b.time))).forEach((ev) => {
          list.appendChild(this.el(
            `<li><span class="tl-t">${this.esc(ev.time)}</span>` +
            `<span>${this.esc(ev.label)}</span></li>`
          ));
        });
        bodyEl.appendChild(list);
      }
    } else if (tab === "comms") {
      titleEl.textContent = "通讯 · 回声协议来信";
      const fmIds = Object.keys(Game.state.flags)
        .filter((k) => k.startsWith("fm_") && Game.state.flags[k])
        .map((k) => k.slice(3));
      if (!fmIds.length) {
        bodyEl.innerHTML = `<p class="dim">尚未收到任何来自 2049 年的消息。</p>`;
      } else {
        let msgs = {};
        try { msgs = (await import("./data/story.js")).FUTURE_MESSAGES || {}; } catch { msgs = {}; }
        fmIds.forEach((id) => {
          const m = msgs[id];
          bodyEl.appendChild(this.el(
            `<div class="comm-item">` +
            `<div class="comm-from">${this.esc(m ? m.sender : "未知发送者")}</div>` +
            `<p>${this.esc(m ? m.text : "（消息内容已随时间线变化而不可读）")}</p>` +
            `</div>`
          ));
        });
      }
    } else if (tab === "seven") {
      // 07 面板：身份揭晓（sevenRevealed）前始终是故障线中性轮廓，不泄露身份（契约 §10.1）
      titleEl.textContent = "07 · 档案助手";
      const disputed = !!Game.state.flags.identityDisputed;
      const revealed = !!Game.state.flags.sevenRevealed;
      const moodRaw = Game.state.flags.sevenMood || "archive";
      const mood = SEVEN_MOODS.includes(moodRaw) ? moodRaw : "archive";
      let svg = "";
      try {
        const Art = (await import("./art.js")).Art;
        if (Art) svg = Art.portrait("sys07", { revealed });
      } catch { svg = ""; }
      bodyEl.appendChild(this.el(
        `<div class="seven-panel">` +
        `<div class="avatar07 mood-${mood}">${svg}<span class="avatar07-tag">07</span></div>` +
        `<div class="seven-status">${disputed ? "身份状态：争议" : "档案修复程序 · 运行中"}</div>` +
        `<p class="seven-note">${disputed
          ? "该程序的自我声明与系统分类存在冲突，相关记录已标记待核查。"
          : "负责遗物修复与档案检索。它只回答与调查有关的问题。"}</p>` +
        `</div>`
      ));
    } else {
      return;
    }

    this.overlayEl.appendChild(panel);
  },

  closeDock() {
    if (!hasDOM) return;
    const old = this.overlayEl.querySelector(".sheet");
    if (old) old.remove();
    this.dockSet(null);
  },

  // 全屏故障闪烁（intensity 1-3，契约：#fx.fx-on 的 calc(.35 * var(--fx-i, 1))）
  fxGlitch(intensity = 1) {
    if (!hasDOM) return;
    const fx = this.fxEl;
    if (!fx) return;
    fx.style.setProperty("--fx-i", String(intensity));
    fx.classList.remove("fx-on");
    void fx.offsetWidth; // 重启动画
    fx.classList.add("fx-on");
    setTimeout(() => fx.classList.remove("fx-on"), 450 + intensity * 150);
  },

  // 控制 07 头像状态："archive" | "glitch" | "wake" | "person"
  set07Mood(mood) {
    Game.state.flags.sevenMood = mood;
    Game.save();
    if (!hasDOM) return;
    const next = SEVEN_MOODS.includes(mood) ? mood : "archive";
    document.querySelectorAll(".avatar07").forEach((el) => {
      el.classList.remove(...SEVEN_MOODS.map((m) => "mood-" + m));
      el.classList.add("mood-" + next);
    });
  },
};
