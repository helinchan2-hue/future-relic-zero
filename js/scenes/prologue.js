// ============================================================
// js/scenes/prologue.js — B1 序章：异常启动
//
// 剧情流（分段，flags 驱动可重入）：
//   p_connected  黑屏故障启动 → 时间校验失败 → 点击"建立临时时间连接"
//   p_setup      存档检测（继续调查/新的开始）→ 同屏人数 1-5 → 多人钩子
//   p_calibrated 长按校准时间 → 冲突数据中选择"同时保留两个时间值"
//   p_task       07 首次发声（mood archive）→ countdown.start(2520)
//   p_voice      三件残缺遗物登场 → 小满生日语音 → 保存/不保存
//   p_confirmed  继续调查/查看风险 → 确认任务 TI+5 → goto("level1")
//
// 防御：art / audio 均可为 null（并行开发），全部可选链调用。
// 模块顶层不触碰 DOM（契约 §10.10）。
// ============================================================
import { RELICS } from "../data/story.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- 通用小工具 ----------

function dlgHost(ui) {
  return ui.screenEl.querySelector(".dialogue") || ui.screenEl;
}

// 舞台指示行（沉默、电流噪等），不是对话
function stageNote(ui, text) {
  const p = ui.el(
    `<p class="dim small center" style="margin:2px 0 14px;">（${ui.esc(text)}）</p>`
  );
  dlgHost(ui).appendChild(p);
  p.scrollIntoView({ block: "nearest" });
}

// 对话区布局：07 头像位 + .dialogue 容器（ui.say/sysMsg/choice 的挂载点）
function mountDialogueLayout(ui) {
  ui.setScreen(
    `<div class="scene-flow">` +
    `<div class="pro-07 mb"></div>` +
    `<div class="dialogue"></div>` +
    `</div>`
  );
}

// 07 故障线轮廓头像（揭晓前禁止人脸，art 缺席时静默降级）
function show07(ui, art) {
  const host = ui.screenEl.querySelector(".pro-07");
  if (!host || host.dataset.done) return;
  host.dataset.done = "1";
  const svg = art && art.portrait ? art.portrait("sys07", { revealed: false, size: 96 }) : "";
  if (!svg) return;
  host.appendChild(
    ui.el(
      `<div class="avatar07 mood-archive" style="width:96px;height:96px;margin:0 auto;">${svg}</div>`
    )
  );
}

// 长按按钮（场景内联版；依赖 main.css .lp-btn/.lp-fill/.lp-label/.is-holding）
function holdButton(btn, ms) {
  return new Promise((resolve) => {
    let timer = null;
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      btn.classList.remove("is-holding");
      resolve(ok);
    };
    const begin = (e) => {
      e.preventDefault();
      if (done || btn.classList.contains("is-holding")) return;
      btn.classList.add("is-holding");
      timer = setTimeout(() => finish(true), ms);
    };
    const cancel = () => {
      if (done) return;
      clearTimeout(timer);
      btn.classList.remove("is-holding");
    };
    btn.addEventListener("pointerdown", begin);
    btn.addEventListener("pointerup", cancel);
    btn.addEventListener("pointerleave", cancel);
    btn.addEventListener("pointercancel", cancel);
    // 键盘可操作：按住空格/回车等同长按
    btn.addEventListener("keydown", (e) => {
      if ((e.key === " " || e.key === "Enter") && !e.repeat) begin(e);
    });
    btn.addEventListener("keyup", (e) => {
      if (e.key === " " || e.key === "Enter") cancel();
    });
  });
}

// ---------- 段落一：黑屏故障启动 + 时间校验失败 + 建立连接 ----------
async function segBoot(game, ui, art, audio) {
  audio?.ambient?.("boot");
  ui.setScreen(
    `<div class="scene-flow">` +
    `<div class="boot" style="min-height:62vh;display:flex;flex-direction:column;justify-content:center;gap:14px;">` +
    `<pre class="boot-glitch mono dim" aria-hidden="true" style="margin:0;min-height:112px;` +
    `font-size:12px;line-height:1.7;white-space:pre-wrap;word-break:break-all;"></pre>` +
    `<div class="boot-log" style="max-width:340px;margin:0 auto;width:100%;"></div>` +
    `<div class="boot-action center" style="min-height:48px;"></div>` +
    `</div></div>`
  );
  const glitchEl = ui.screenEl.querySelector(".boot-glitch");
  const logEl = ui.screenEl.querySelector(".boot-log");
  const actEl = ui.screenEl.querySelector(".boot-action");

  // 故障字符涌动（克制：约 1.5 秒，随后静止）
  // 减弱动态：跳过逐帧涌动，直接呈现终态
  const reducedMotion = typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CHARS = "▓▒░█▚▞◧◨01#%&/";
  if (reducedMotion) {
    glitchEl.textContent = "▓▒░ 信 号 残 片 ░▒▓";
  } else {
    const burst = setInterval(() => {
      let out = "";
      for (let row = 0; row < 7; row++) {
        for (let i = 0; i < 30; i++) {
          out += Math.random() < 0.24 ? CHARS[(Math.random() * CHARS.length) | 0] : " ";
        }
        out += "\n";
      }
      glitchEl.textContent = out;
    }, 90);
    ui.fxGlitch(1);
    audio?.sfx?.("glitch");
    await sleep(1500);
    clearInterval(burst);
    glitchEl.textContent = "▓▒░ 信 号 残 片 ░▒▓";
  }

  // 短暂点击后才出现后续内容（无传统主菜单）
  const wake = ui.el(
    `<p class="dim small center flicker" style="margin:0;">▷ 轻触屏幕以唤醒设备</p>`
  );
  actEl.appendChild(wake);
  await new Promise((res) => {
    ui.screenEl.querySelector(".boot").addEventListener("click", res, { once: true });
  });
  audio?.initOnGesture?.();
  wake.remove();

  // 时间校验：生产日期 2049 / 当前 2026 → 失败
  const lines = [
    ["正在启动……", "dim", 550],
    ["时间校验……", "dim", 700],
    ["校验失败", "future", 500],
    ["生产日期：2049年", "dim", 420],
    ["当前日期：2026年", "dim", 420],
    ["时间偏差：约 -23 年 · 超出容差", "future", 620],
    ["信号来源：未登记频段 · 回声协议", "dim", 500],
  ];
  for (const [text, tone, delay] of lines) {
    const cls = tone === "future" ? "term-line" : "term-line";
    const style = tone === "future" ? ' style="color:var(--c-future);"' : "";
    logEl.appendChild(ui.el(`<div class="${cls}"${style}>${ui.esc(text)}</div>`));
    if (tone === "future") {
      ui.fxGlitch(1);
      audio?.sfx?.("glitch");
    }
    await sleep(delay);
  }

  // 首次点击："建立临时时间连接"
  const btn = ui.el(`<button class="btn btn--primary" type="button">建立临时时间连接</button>`);
  actEl.appendChild(btn);
  await new Promise((res) => btn.addEventListener("click", res, { once: true }));
  audio?.initOnGesture?.();
  audio?.sfx?.("connect");
  btn.disabled = true;
  logEl.appendChild(ui.el(`<div class="term-line">正在建立临时时间连接……</div>`));
  await sleep(750);
  logEl.appendChild(
    ui.el(`<div class="term-line" style="color:var(--c-system);">连接已建立（不稳定）。</div>`)
  );
  await sleep(500);

  game.setFlag("p_connected", true);
  game.checkpoint("boot");
}

// ---------- 段落二：存档检测 + 同屏人数 + 多人钩子 ----------
// 返回 true 表示已跳转到 multiplayer（调用方应立即 return）
async function segSetup(game, ui, art, audio) {
  // 既有调查进度（有证据或倒计时已启动）才提供"继续调查/新的开始"
  const progressed = game.evidenceCount() > 0 || game.state.countdownEverStarted;
  if (progressed) {
    const v = await ui.choice("检测到既有调查存档。", [
      { value: "continue", label: "继续调查", desc: "沿用当前存档、变量与已归档证据。" },
      { value: "fresh", label: "新的开始", desc: "清空全部进度，重新接收这台终端。", tone: "danger" },
    ]);
    if (v === "continue") {
      game.setFlag("p_setup", true);
      game.checkpoint("setup");
      return false;
    }
    game.clearSave();
  }

  // 新游戏：询问同屏人数（1-5）
  const count = await ui.choice("本次调查由几位调查员同屏进行？", [
    { value: 1, label: "1 人", desc: "独自完成调查。" },
    { value: 2, label: "2 人", desc: "启用 2 个秘密角色。", tone: "human" },
    { value: 3, label: "3 人", desc: "启用 3 个秘密角色。", tone: "human" },
    { value: 4, label: "4 人", desc: "启用 4 个秘密角色。", tone: "human" },
    { value: 5, label: "5 人", desc: "启用全部 5 个秘密角色。", tone: "human" },
  ]);
  game.newGame(count); // 重置状态并写入 playerCount
  game.setFlag("p_connected", true);
  game.setFlag("p_setup", true);
  game.checkpoint("setup");

  if (count > 1) {
    // 多人统一钩子：先分配秘密角色，再回本关继续
    game.setFlag("mp_seen_prologue", true);
    game.setFlag("mpNext", "prologue");
    game.checkpoint("mp");
    await game.goto("multiplayer");
    return true;
  }
  return false;
}

// ---------- 段落三：长按校准时间 → 保留两个时间值 ----------
async function segCalibrate(game, ui, art, audio) {
  await ui.sysMsg("临时时间连接需要一次手动校准。");

  const panel = ui.el(
    `<div class="calib" style="margin:6px 0 16px;padding:14px;background:var(--panel);` +
    `border:1px solid var(--line);border-radius:var(--radius);">` +
    `<div class="dim small mb">时间源冲突 · 等待校准</div>` +
    `<div class="mono" style="display:flex;justify-content:space-around;gap:10px;align-items:center;">` +
    `<div class="center"><div class="dim small">本机当前</div>` +
    `<div class="calib-a" style="font-size:26px;">2026</div></div>` +
    `<div class="center" style="color:var(--c-future);">⇄</div>` +
    `<div class="center"><div class="dim small">回传数据</div>` +
    `<div class="calib-b" style="font-size:26px;color:var(--c-system);">2049</div></div>` +
    `</div>` +
    `<button class="lp-btn mt" type="button" style="--lp-ms:1800ms;">` +
    `<div class="lp-fill"></div><span class="lp-label">长按校准时间</span></button>` +
    `</div>`
  );
  dlgHost(ui).appendChild(panel);
  panel.scrollIntoView({ block: "nearest" });

  // 防卡：20 秒无进展 → 数字轻微跳动；40 秒 → 提示"同时保留两个时间值"
  const t1 = setTimeout(() => {
    const a = panel.querySelector(".calib-a");
    const b = panel.querySelector(".calib-b");
    if (a) a.classList.add("flicker");
    if (b) b.classList.add("flicker");
  }, 20000);
  const t2 = setTimeout(() => {
    ui.hint("同时保留两个时间值。");
    game.setFlag("hintsUsed", (game.getFlag("hintsUsed") || 0) + 1);
  }, 40000);

  // 长按校准（1.8 秒）
  await holdButton(panel.querySelector(".lp-btn"), 1800);
  audio?.sfx?.("beep");
  await ui.sysMsg("校准完成。检测到两组互斥时间数据：本机 2026 / 回传 2049。");

  // 冲突抉择：单一时间源无法稳定连接，引导"同时保留两个时间值"
  let singleTries = 0;
  for (;;) {
    const v = await ui.choice("时间源冲突：选择校准策略。", [
      { value: "a2026", label: "以 2026 为准", desc: "丢弃回传数据中的 2049 年时间戳。" },
      { value: "b2049", label: "以 2049 为准", desc: "忽略本机当前时间。" },
      { value: "both", label: "同时保留两个时间值", desc: "承认两组数据都真实存在。", tone: "human" },
    ]);
    if (v === "both") break;
    singleTries += 1;
    ui.fxGlitch(1);
    audio?.sfx?.("glitch");
    await ui.sysMsg("校验失败：被丢弃的时间源仍在持续回传，连接无法稳定。");
    if (singleTries >= 2) {
      await ui.say("系统", "建议：同时保留两个时间值。它们并不矛盾——矛盾的只有日历。", {
        color: "system",
      });
    }
  }
  clearTimeout(t1);
  clearTimeout(t2);

  game.setFlag("yearFlux", true); // HUD 年份显示 2026 ⇄ 2049
  ui.refreshHud();
  await ui.sysMsg("校准策略已接受：2026 ⇄ 2049，双时间源并行。");
  game.setFlag("p_calibrated", true);
  game.checkpoint("calibrated");
}

// ---------- 段落四：07 首次发声 + 42 分钟倒计时 ----------
async function segTask(game, ui, art, audio) {
  show07(ui, art);
  ui.set07Mood("archive");
  audio?.ambient?.("terminal");
  await sleep(400);
  await ui.say("07", "这台设备将在42分钟后被未来系统定位。");
  await ui.say("07", "在此之前，请确认一件事：林屿是否真实存在过？");
  game.countdown.start(2520); // 幂等：重复调用不会重复创建计时器
  audio?.sfx?.("tick");
  await ui.sysMsg("未来追踪倒计时已启动。剩余：42分钟。");
  game.setFlag("p_task", true);
  game.checkpoint("task");
}

// ---------- 段落五：三件残缺遗物 + 小满生日语音 ----------
async function segRelics(game, ui, art, audio) {
  await ui.say(
    "07",
    "本机存储严重损坏。回声协议只能传输压缩残片——目前恢复出三件遗物，全部不完整。"
  );

  // 三件遗物登场：仅展示破损状态（R-01 照片 / R-02 豆浆 / R-05 生日语音）
  const grid = ui.el(`<div class="relic-grid" style="display:grid;gap:12px;margin:6px 0 16px;"></div>`);
  ["R-01", "R-02", "R-05"].forEach((rid) => {
    const r = RELICS[rid];
    const visual = art && art.relicVisual ? art.relicVisual(rid) : "";
    grid.appendChild(
      ui.el(
        `<div class="relic-card" style="background:var(--panel);border:1px solid var(--line);` +
        `border-radius:var(--radius);overflow:hidden;">` +
        (visual ? `<div style="padding:8px 8px 0;">${visual}</div>` : "") +
        `<div style="padding:10px 12px 12px;">` +
        `<div class="mono small" style="color:var(--c-system);">${ui.esc(rid)} · ${ui.esc(r.name)}</div>` +
        `<p class="small" style="margin:6px 0 8px;color:var(--ink-soft);">${ui.esc(r.broken)}</p>` +
        `<span class="chip chip--future">破损</span>` +
        (r.human ? `<span class="chip chip--human">私人记忆</span>` : "") +
        `</div></div>`
      )
    );
  });
  dlgHost(ui).appendChild(grid);
  grid.scrollIntoView({ block: "nearest" });

  await ui.say("07", "其中一份是语音文件。发送失败，从未被接收。");

  // 播放小满生日语音（文字呈现 + 字幕）
  const playBtn = ui.el(
    `<button class="btn btn--human" type="button" style="display:block;margin:0 auto 14px;">` +
    `▶ 播放 R-05 语音（含文字转写）</button>`
  );
  dlgHost(ui).appendChild(playBtn);
  playBtn.scrollIntoView({ block: "nearest" });
  await new Promise((res) => playBtn.addEventListener("click", res, { once: true }));
  playBtn.disabled = true;
  audio?.initOnGesture?.();
  audio?.sfx?.("warm");

  await ui.sysMsg("语音播放中 · 文字转写（字幕同步）：");
  stageNote(ui, "电流噪。一个孩子的声音，先凶。");
  await ui.say("未知儿童", "爸爸，你说今天会回来。蛋糕已经切了。", { color: "human" });
  stageNote(ui, "沉默，两秒。");
  await ui.say("未知儿童", "你要是真的忘了，我就不理你了。", { color: "human" });
  stageNote(ui, "更长的沉默。然后很快地补了一句。");
  await ui.say("未知儿童", "蛋糕还是给你留了。", { color: "human" });
  stageNote(ui, "语音结束。发送状态：失败。从未被接收。");

  // 系统自动标签
  const tags = ui.el(
    `<div class="mb" style="margin-top:4px;"><span class="dim small">系统自动标签：</span>` +
    `<span class="chip">未知儿童</span> <span class="chip">对象“爸爸”</span> ` +
    `<span class="chip chip--future">发送失败</span></div>`
  );
  dlgHost(ui).appendChild(tags);
  tags.scrollIntoView({ block: "nearest" });

  // 保存 / 不保存（不保存不锁死隐藏结局之外的内容）
  const v = await ui.choice("这段语音与本机任何现存档案都不匹配。如何处理？", [
    { value: "save", label: "保存这段语音", desc: "归档为受保护文件。", tone: "human" },
    { value: "drop", label: "不保存", desc: "留在缓存区，暂不归档。" },
  ]);
  if (v === "save") {
    game.foundEvidence("R-05", ["语音", "家庭", "未送达"]);
    game.setFlag("xiaomanSaved", true);
    game.addVar("PI", 5, "保存小满语音");
    await sleep(700); // 07 的短暂停顿
    await ui.say("07", "……已保存。");
  } else {
    await ui.say("07", "已保留在缓存区。归档与否，由你决定——调查不受影响。");
  }
  game.setFlag("p_voice", true);
  game.checkpoint("voice");
}

// ---------- 段落六：首次选择（继续调查/查看风险）→ 确认任务 ----------
async function segConfirm(game, ui, art, audio) {
  for (;;) {
    const v = await ui.choice("任务待确认：证明“林屿”是否真实存在过。", [
      { value: "go", label: "继续调查", desc: "接受任务，进入遗物修复工作台。" },
      { value: "risk", label: "查看风险", desc: "了解回声协议可能对未来造成的影响。", tone: "danger" },
    ]);
    if (v === "go") break;
    // 查看风险：展示说明后回到流程，不会退出
    await ui.sysMsg("回声协议：每次向过去回传数据，都会改写发送端的未来分支。传输不可逆。");
    await ui.say("07", "你在这里修复的每一份文件，都可能让某个未来失去一些东西。");
    await ui.say("07", "这不构成停止调查的理由。构成理由的是——你以为没有代价。");
  }

  game.addVar("TI", 5, "确认调查任务");
  await ui.say("07", "任务确认。三件遗物已转交修复工作台。");
  await ui.say("07", "调查开始。");
  game.setFlag("p_confirmed", true);
  game.checkpoint("done");
  await game.goto("level1");
}

// ---------- 场景入口 ----------
export default {
  id: "prologue",
  title: "序章：异常启动",

  async run(game, ui, art, audio) {
    // 已完成序章（刷新落在结尾）：直接进入关卡1
    if (game.getFlag("p_confirmed")) {
      await game.goto("level1");
      return;
    }

    // 多人统一钩子：人数>1 且本关未见过分配页 → 先去 multiplayer
    if (
      game.state.playerCount > 1 &&
      game.getFlag("p_setup") &&
      !game.getFlag("mp_seen_prologue")
    ) {
      game.setFlag("mp_seen_prologue", true);
      game.setFlag("mpNext", "prologue");
      game.checkpoint("mp");
      await game.goto("multiplayer");
      return;
    }

    // 段落一：异常启动（自带全屏布局）
    if (!game.getFlag("p_connected")) {
      await segBoot(game, ui, art, audio);
    }

    // 此后统一对话流布局（重入时跳过段落的画面不重建，属预期行为）
    mountDialogueLayout(ui);
    if (game.getFlag("p_connected")) {
      await ui.sysMsg("临时时间连接：已建立（不稳定）。");
    }

    // 段落二：存档 / 人数 / 多人分配
    if (!game.getFlag("p_setup")) {
      const jumped = await segSetup(game, ui, art, audio);
      if (jumped) return; // 已前往 multiplayer，回本关后由 flags 续走
    }

    // 段落三：长按校准 → 保留两个时间值
    if (!game.getFlag("p_calibrated")) {
      await segCalibrate(game, ui, art, audio);
    }

    // 段落四：07 首次发声 + 倒计时启动（HUD 即刻可见）
    if (!game.getFlag("p_task")) {
      await segTask(game, ui, art, audio);
    }

    // 段落五：三件残缺遗物 + 小满生日语音
    if (!game.getFlag("p_voice")) {
      await segRelics(game, ui, art, audio);
    }

    // 段落六：确认任务 → 关卡1
    await segConfirm(game, ui, art, audio);
  },
};
