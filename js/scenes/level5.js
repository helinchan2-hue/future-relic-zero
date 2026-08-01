// ============================================================
// js/scenes/level5.js — B6：关卡5「最后选择」+ 结局系统
// 依据：ARCHITECTURE.md §4（场景契约）、plan.md 事实基准、story.js 数据。
// 流程：
//   1. R-17 B17最后录像三段字幕补全（错误字幕标注与已知时间线的冲突，不扣分）
//      隐藏调查点 R-18（共识修正调用历史，TI+5，影响 prevent 尾声）
//   2. 证据复盘（读 state.evidence，自动列出已确认/存疑/未发现，不可返回重做）
//   3. 多人公开环节（仅 playerCount>1：公开 TI+5 / 隐瞒 FS+5）
//   4. 未来预演（三选项各约10秒，刻意不展示全部代价）
//   5. checkpoint('final-choice') 独立存档点 → 三主选项 + 隐藏第四项「承认07」
//      长按3秒确认（ui.confirmLongPress），倒计时归零只触发叙事事件并 add(300)，
//      绝不替玩家选择（契约 §10.4）
//   6. 结局判定与动态尾声（EPILOGUES 按 TR 分档拼接）→ 结算记录 → 重新开始
// 重入：用 flags 门控各阶段（engine 切场景时会清空 checkpoint），幂等变量变更。
// ============================================================
import { EPILOGUES, FUTURE_MESSAGES, RELICS, MULTIPLAYER_ROLES } from "../data/story.js";
import { ExploreBridge } from "../3d/explore-bridge.js";

// ---------- R-17 三段字幕数据（正确项与 RELICS['R-17'].restored 一致）----------
const VIDEO_SEGS = [
  {
    ctx: "第一段 · 冷却管噪音淹没人声，画面被水渍状条纹切开。镜头里的人直视着你。",
    correct: "白噪是我执行的。别急着下结论——先看时间。",
    wrong: [
      { t: "白噪是穹顶自动执行的，与任何个人无关。",
        clash: "与 R-13 冲突：执行确认需要最高权限 LY-0719，系统无法自行完成。" },
      { t: "白噪由罗峥在应急指挥室远程执行。",
        clash: "与 R-12 冲突：罗峥明确说过——他没有最高密钥。" },
    ],
  },
  {
    ctx: "第二段 · 他的语速变慢。背景里有一次很轻的、被掐断的警报声。",
    correct: "医院还有十二分钟，海堤六秒。我删除了所有人的记忆，因为当时我没有找到更好的办法。",
    wrong: [
      { t: "当时医院能源充足，删除记忆只是预防措施。",
        clash: "与 R-07 冲突：三家医院备用能源只剩 12—17 分钟。" },
      { t: "我执行白噪，是为了掩盖自己的研究失误。",
        clash: "没有任何已确认证据支持“研究失误”；与录像上下文不符。" },
    ],
  },
  {
    ctx: "第三段 · 他没有看镜头，像在对某个不在场的人说话。",
    correct: "但一个系统一旦拥有让人遗忘的能力，它就永远会找到下一次使用它的理由。",
    wrong: [
      { t: "共识修正此前从未被启用，这是第一次，也是最后一次。",
        clash: "审计层页码跳号——“从未启用”与调用历史存在冲突。" },
      { t: "这个系统足够安全，它不会再被用于遗忘。",
        clash: "与录像语气矛盾：他在解释风险，而不是保证安全。" },
    ],
  },
];

// ---------- 未来预演片段（刻意不完整，不展示全部代价）----------
const PREVIEWS = [
  {
    id: "truth",
    title: "预演 · 公开全部证据",
    img: "assets/img/pv-truth.jpg",
    lines: [
      "一份标注“2049年”的文件包在2026年的网络上扩散。监管机构仓促开会，“认知干预审查”四个字出现在第一份草案里。",
      "画面最后闪过一行小字，快得几乎看不清：“LY-0719：无对应未来。”——预演到此中断，代价未完整显示。",
    ],
  },
  {
    id: "destroy",
    title: "预演 · 销毁终端",
    img: "assets/img/pv-destroy.jpg",
    lines: [
      "终端屏幕碎成雪花。2049年的新闻档案保持原样：白噪仍是“极端天气中的数据故障”。",
      "某个清晨，一个戴细框眼镜的人对空气说了一句话。声音没有传回来。——预演到此中断，代价未完整显示。",
    ],
  },
  {
    id: "prevent",
    title: "预演 · 阻止记忆云",
    img: "assets/img/pv-prevent.jpg",
    lines: [
      "记忆云项目页面变成灰色，状态栏写着“永久搁置”。共识修正从未被写出来。",
      "二十年后，一份台风伤亡通报只露出标题，正文被噪点覆盖。——预演到此中断，代价未完整显示。",
    ],
  },
];

// ---------- 预演视觉容器（A3·视觉设计师C：电影感画面 + 信号噪点）----------
// 挂在对话记录流中（与 ui.say 同宿主），图片加载失败静默降级为纯文字。
function previewFigure(ui, pv) {
  if (!pv.img) return null;
  const fig = ui.el(
    `<figure class="pv-frame pv-${pv.id}">` +
    `<div class="pv-media">` +
    `<img class="pv-img" src="${pv.img}" alt="${ui.esc(pv.title)}">` +
    `<span class="pv-noise" aria-hidden="true"></span>` +
    `<span class="pv-scan" aria-hidden="true"></span>` +
    `</div>` +
    `<figcaption class="pv-caption">回声协议 · 未来预演（信号不完整）</figcaption>` +
    `</figure>`
  );
  fig.querySelector(".pv-img").addEventListener("error", () => fig.remove(), { once: true });
  return fig;
}

// 「预演到此中断」瞬间：短暂闪白噪 / 切黑（300ms，动画结束自动摘除 class）
function previewCut(fig) {
  if (!fig || !fig.isConnected) return;
  fig.classList.remove("pv-cut");
  void fig.offsetWidth; // 重置动画
  fig.classList.add("pv-cut");
  fig.addEventListener("animationend", () => fig.classList.remove("pv-cut"), { once: true });
}

// ---------- 最终选择 ----------
const FINAL_OPTIONS = [
  {
    id: "truth",
    label: "公开全部证据",
    desc: "把全部调查文件经回声协议发回2026。未来会被提前警告，但那个人会被彻底遗忘。",
    tone: "normal",
    line: { speaker: "周岚", text: "证据先留下，解释可以以后再说。" },
  },
  {
    id: "destroy",
    label: "销毁终端",
    desc: "什么都不发送。2049保持原样，真相只有你知道。",
    tone: "normal",
    line: { speaker: "07", text: "……我明白了。窗口关闭前，你仍然可以反悔。" },
  },
  {
    id: "prevent",
    label: "阻止记忆云",
    desc: "只发送核心漏洞，让记忆云在2026年被搁置。没有白噪，也没有它救下的人。",
    tone: "danger",
    line: { speaker: "林屿", text: "如果它从未被写出来……那些人，算谁的。" },
  },
];

const ACK07_SENTENCE = "你不是林屿，但你也不是遗物";

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ---------- 倒计时归零：叙事压力事件 + 缓冲，绝不自动选择（契约 §10.4）----------
// 注册门控用 game flag（l5_zeroBound）而非模块级变量：
// 「重新开始」会经 newGame 清空 flags 与 countdown.zeroCbs，
// 二周目进入本关时可正常重新注册归零回调；同周目重入不重复注册。
function bindZero(game, ui, audio) {
  if (game.getFlag("l5_zeroBound")) return;
  game.setFlag("l5_zeroBound", true);
  game.countdown.onZero(() => {
    try {
      audio?.sfx?.("alarm");
      ui.fxGlitch(2);
      ui.modal({
        title: "未来系统锁定",
        body:
          "<p>追踪定位已完成。未来系统锁定了这台终端，回声协议的窗口正在收缩。</p>" +
          "<p>但它没有替你按下任何按钮。窗口又被撑开了一条缝——五分钟。决定仍然只属于你。</p>",
        actions: [{ label: "继续", value: "ok", tone: "danger" }],
      }).then(() => {
        game.countdown.add(300);
        ui.toast("追踪倒计时 +5:00（系统缓冲）", "future");
      });
    } catch { /* 归零事件失败不阻断游戏 */ }
  });
}

export default {
  id: "level5",
  title: "关卡5：最后选择",

  async run(game, ui, art, audio) {
    // ---------- 多人模式统一钩子（契约：B组必须实现）----------
    if (game.state.playerCount > 1 && !game.getFlag("mp_seen_level5")) {
      game.setFlag("mp_seen_level5", true);
      game.setFlag("mpNext", "level5");
      ExploreBridge.detach(); // 离开本场景：清空 3D 探索会话（无会话时静默）
      game.goto("multiplayer");
      return;
    }

    bindZero(game, ui, audio);
    audio?.ambient?.("tense");

    // ---------- 场景骨架：B17 氛围背景 + 对话流 ----------
    ui.setScreen(
      `<div class="backdrop">${art ? art.sceneBackdrop("b17") : ""}</div>` +
      `<div class="scene-flow"><div class="dialogue"></div></div>`
    );

    // 结局后重进（枢纽「重新面对最后选择」，modal 语义：重新做出选择）：
    // 回退最终选择与尾声两个出口旗标，让 stageFinalChoice 重跑——
    // 前置阶段（录像/复盘/预演）旗标保持，不重播；新选择覆盖 ending 旗标，
    // 尾声按新结局重新呈现。l5_epiDone 删除后 stageEnding 以完整节奏重播。
    if (game.getFlag("ending") && game.getFlag("l5_choiceDone")) {
      delete game.state.flags.l5_choiceDone;
      delete game.state.flags.l5_epiDone;
      game.save();
    }

    if (!game.getFlag("l5_videoDone")) await stageVideo(game, ui, art, audio);
    if (!game.getFlag("l5_recapDone")) await stageRecap(game, ui, audio);
    if (!game.getFlag("l5_secretsDone")) await stageSecrets(game, ui, audio);
    if (!game.getFlag("l5_previewDone")) await stagePreview(game, ui, audio);
    if (!game.getFlag("l5_choiceDone")) await stageFinalChoice(game, ui, audio);
    await stageEnding(game, ui, art, audio);
  },
};

// ============================================================
// 阶段1：R-17 录像恢复（三段字幕补全 + 隐藏调查点 R-18）
// ============================================================
async function stageVideo(game, ui, art, audio) {
  game.checkpoint("l5-video");
  audio?.sfx?.("glitch");
  ui.set07Mood("archive");
  await ui.say("07", "B17核心区的最后一段录像已列入修复队列。画面三段，字幕轨全部丢失。");
  await ui.say("07", "每一段都需要你用已确认的证据补全。与已知时间线冲突的字幕，我会标注——由你来排除。");

  // 隐藏调查点入口（R-18）：贯穿本阶段，可发现可放弃
  renderR18Entry(game, ui, audio);

  // 3D 现场探索接入（b17corridor：R-17 / R-18 发光遗物热点）。
  // onPick 复用本幕既有证据查看函数，与审计层按钮走完全相同的代码路径；
  // ExploreBridge 在 Node / 3D 未激活环境下静默 no-op，不影响经典流程。
  await ExploreBridge.attach({
    game, ui, levelId: "level5",
    onPick: (rid) => onExplorePick(game, ui, audio, rid),
  });

  for (let i = 0; i < VIDEO_SEGS.length; i++) {
    const flag = "l5_r17_seg" + (i + 1);
    if (game.getFlag(flag)) continue; // 重入跳过已完成段
    const seg = VIDEO_SEGS[i];
    await ui.sysMsg(`—— 录像第${["一", "二", "三"][i]}段 ——`);
    await ui.say("系统", seg.ctx, { color: "system" });
    // 选项洗牌展示（正确项位置不固定），错误则标注冲突并允许重选，不扣分
    let solved = false;
    while (!solved) {
      const opts = shuffle(
        [{ t: seg.correct, ok: true }, ...seg.wrong.map((w) => ({ t: w.t, ok: false, clash: w.clash }))]
      );
      const pick = await ui.choice("为这一段选择补全字幕：", opts.map((o) => ({ value: o, label: o.t })));
      if (pick.ok) {
        solved = true;
        audio?.sfx?.("connect");
        await ui.sysMsg("字幕已校准。与已确认证据一致。");
      } else {
        audio?.sfx?.("beep");
        await ui.sysMsg("冲突标注：" + pick.clash + "（未扣除任何进度，请重新选择）");
      }
    }
    game.setFlag(flag, true);
  }

  // 三段完成 → 归档 R-17，TI+10（幂等）
  game.foundEvidence("R-17", ["林屿自述", "承认执行", "解释动机", "记忆种子启动"]);
  ExploreBridge.sync(); // 3D 热点置为 done 态（无会话时静默）
  if (!game.getFlag("l5_r17ti")) {
    game.setFlag("l5_r17ti", true);
    game.addVar("TI", 10, "恢复B17最后录像");
  }
  ui.fxGlitch(1);
  await ui.say("07", "录像恢复完毕。最后，他对着镜头外停顿了很久：“她会不会记得我？”随后，是回声协议启动的提示音。");
  await ui.say("07", "你现在已经看到了全部关键事实。接下来，我会把证据链整理成最终报告——这一步之后，不能再回头重做。");

  const go = await ui.choice("确认进入证据复盘？", [
    { value: "go", label: "进入证据复盘", desc: "已确认 / 存疑 / 未发现的事实将被整理锁定。" },
    { value: "stay", label: "再检查一下录像与审计层", desc: "留在本阶段，可继续调查隐藏记录。" },
  ]);
  if (go === "stay") {
    // 给玩家补查 R-18 的机会；再次询问时可直接继续
    await ui.sysMsg("你可以继续查看录像与审计层。准备好后，再次选择进入复盘。");
    if (!game.getFlag("l5_r18Done")) renderR18Entry(game, ui, audio, true);
    await ui.choice("准备好后进入证据复盘：", [{ value: "go", label: "进入证据复盘" }]);
  }

  game.setFlag("l5_videoDone", true);
  game.checkpoint("l5-recap");
}

// R-18 隐藏调查点：渲染一个可点击的审计层入口；发现后归档并 TI+5（幂等）
function renderR18Entry(game, ui, audio, force = false) {
  if (game.getFlag("l5_r18Done") && !force) return;
  const host = ui.screenEl.querySelector(".dialogue");
  if (!host) return;
  if (host.querySelector(".l5-r18-entry")) return; // 防重复渲染
  const btn = ui.el(
    `<button class="btn btn--ghost l5-r18-entry">▓ 审计层页码跳号：查看隐藏的调用历史</button>`
  );
  btn.addEventListener("click", () => viewR18(game, ui, audio, btn));
  host.appendChild(btn);
}

// R-18 查看/归档：按钮点击与 3D 热点 onPick 共用的唯一代码路径。
// btn 为审计层入口按钮（热点触发时按 DOM 现状补齐按钮态，可为 null）。
async function viewR18(game, ui, audio, btn) {
  if (game.getFlag("l5_r18Done")) {
    ui.toast("该记录已归档：R-18", "system");
    return;
  }
  game.setFlag("l5_r18Done", true);
  audio?.sfx?.("glitch");
  const relic = RELICS["R-18"];
  await ui.modal({
    title: "R-18 · 共识修正调用历史",
    body: `<p>${ui.esc(relic.restored)}</p>`,
    actions: [{ label: "归档", value: "ok" }],
  });
  game.foundEvidence("R-18", ["三次越权调用", "无司法批准", "林屿的动机", "隐藏证据"]);
  if (!game.getFlag("l5_r18ti")) {
    game.setFlag("l5_r18ti", true);
    game.addVar("TI", 5, "发现共识修正调用历史");
  }
  if (btn) {
    btn.textContent = "✓ R-18 已归档：白噪之前，共识修正已被调用三次";
    btn.disabled = true;
  }
  ExploreBridge.sync(); // 3D 热点置为 done 态（无会话时静默）
}

// 3D 探索热点点击路由：复用本幕既有查看函数，不新增任何叙事分支。
// R-17 只能经录像恢复流程归档（无按钮入口），热点点击只给方向提示，不改状态。
function onExplorePick(game, ui, audio, rid) {
  if (rid === "R-18") {
    const btn = ui.screenEl ? ui.screenEl.querySelector(".l5-r18-entry") : null;
    viewR18(game, ui, audio, btn);
  } else if (rid === "R-17") {
    ui.toast(
      game.hasEvidence("R-17")
        ? "该记录已归档：R-17"
        : "录像修复进行中——完成三段字幕补全后归档 R-17。",
      "system"
    );
  }
}

// ============================================================
// 阶段2：证据复盘（已确认 / 存疑 / 未发现；只读，不可返回重做）
// ============================================================
async function stageRecap(game, ui, audio) {
  game.checkpoint("l5-recap");
  audio?.ambient?.("terminal");
  await ui.say("07", "证据复盘开始。以下分类由系统根据你的调查记录自动生成，不可修改。");

  const host = ui.screenEl.querySelector(".dialogue");
  const board = ui.el(`<div class="sheet l5-recap-board" style="position:static"></div>`);
  const body = ui.el(`<div class="sheet-body"></div>`);
  board.appendChild(body);

  const groups = { ok: [], doubt: [], missing: [] };
  Object.keys(RELICS).sort().forEach((rid) => {
    const rec = game.state.evidence[rid];
    const relic = RELICS[rid];
    if (rec && rec.found) {
      // 存疑：已发现但被未来改写/标记受损（兼容各关卡可能写入的变异标记）
      const mutated =
        game.getFlag("mutated_" + rid) || game.getFlag("r02Mutated") && rid === "R-02" ||
        (rec.note && /乱码|变异|破损/.test(rec.note));
      (mutated ? groups.doubt : groups.ok).push({ rid, relic });
    } else {
      groups.missing.push({ rid, relic });
    }
  });

  const renderGroup = (title, list, cls, emptyText) => {
    const sec = ui.el(`<div style="margin-bottom:14px"></div>`);
    sec.appendChild(ui.el(`<div class="sys-line">${ui.esc(title)}（${list.length}）</div>`));
    if (!list.length) {
      sec.appendChild(ui.el(`<p style="color:var(--c-dim);font-size:13px">${ui.esc(emptyText)}</p>`));
    }
    list.forEach(({ rid, relic }) => {
      sec.appendChild(ui.el(
        `<div style="margin:6px 0">` +
        `<span class="chip ${cls}">${ui.esc(rid)}</span> ` +
        `<span style="font-size:14px">${ui.esc(relic.name)}</span>` +
        `<span style="color:var(--c-dim);font-size:12.5px"> · ${ui.esc(relic.type)}</span>` +
        `</div>`
      ));
    });
    body.appendChild(sec);
  };

  renderGroup("已确认事实", groups.ok, "chip--system", "无。");
  renderGroup("存疑事实", groups.doubt, "chip--future", "无。已确认的记录未被未来改写。");
  renderGroup("未发现事实", groups.missing, "", "无。你的调查覆盖了全部遗物。");
  host.appendChild(board);
  board.scrollIntoView({ block: "nearest" });

  if (groups.missing.length) {
    await ui.say("07", `有 ${groups.missing.length} 件遗物未被恢复。它们不会改变你已确认的事实——但会改变你能看见的尾声。`);
  } else {
    await ui.say("07", "调查覆盖了全部遗物。这条证据链，完整得少见。");
  }
  await ui.choice("复盘已锁定，继续。", [{ value: "go", label: "继续" }]);
  game.setFlag("l5_recapDone", true);
  game.checkpoint("l5-secrets");
}

// ============================================================
// 阶段3：多人公开环节（仅 playerCount>1）
// 公开：TI+5/人，写 state.secretsRevealed；隐瞒：FS+5/人
// ============================================================
async function stageSecrets(game, ui, audio) {
  game.checkpoint("l5-secrets");
  if (game.state.playerCount <= 1) {
    game.setFlag("l5_secretsDone", true);
    game.checkpoint("l5-preview");
    return;
  }
  await ui.say("系统", "最终选择前，每位持密者需要做出决定：是否公开你的私人证据。", { color: "system" });

  const roles = Object.values(MULTIPLAYER_ROLES)
    .filter((r) => r.minPlayers <= game.state.playerCount);

  for (const role of roles) {
    const flag = "l5_sec_" + role.id;
    if (game.getFlag(flag)) continue; // 重入跳过已决定的角色
    // “请将设备交给××”过渡页（写 #overlay，关闭即清空，防信息残留）
    await handoff(ui, `请将设备交给${role.name}`);
    const reveal = await secretChoice(game, ui, audio, role);
    clearOverlay(ui);
    game.setFlag(flag, true);
    if (reveal) {
      game.state.secretsRevealed[role.id] = true;
      game.save();
      game.addVar("TI", 5, `${role.name}公开私人证据`);
    } else {
      game.addVar("FS", 5, `${role.name}选择隐瞒`);
    }
  }

  const revealed = Object.keys(game.state.secretsRevealed).length;
  await ui.say("07", revealed
    ? `${revealed} 份私人证据被公开。隐瞒的部分，我会当作不存在处理。`
    : "没有人公开私人证据。证据链将以你一个人看见的样子进入尾声。");
  game.setFlag("l5_secretsDone", true);
  game.checkpoint("l5-preview");
}

function clearOverlay(ui) {
  const ov = ui.overlayEl;
  if (ov) ov.innerHTML = "";
}

// 过渡页：确认后才允许查看
function handoff(ui, text) {
  const ov = ui.overlayEl;
  const page = ui.el(
    `<div class="secret-page">` +
    `<div class="secret-handoff">${ui.esc(text)}</div>` +
    `<button class="btn btn--human">我已拿到设备</button>` +
    `</div>`
  );
  ov.appendChild(page);
  return new Promise((resolve) => {
    page.querySelector("button").addEventListener("click", () => {
      page.remove();
      resolve();
    });
  });
}

// 秘密页：展示该角色秘密 + 公开/隐瞒决定 → resolve bool
function secretChoice(game, ui, audio, role) {
  const ov = ui.overlayEl;
  audio?.sfx?.("paper");
  const page = ui.el(
    `<div class="secret-page">` +
    `<div class="secret-role">${ui.esc(role.name)} · 私人证据</div>` +
    `<div class="secret-body"><p>${ui.esc(role.secret)}</p></div>` +
    `<div class="choice-options" style="display:flex;gap:10px">` +
    `<button class="btn btn--primary" data-v="reveal">公开给所有人</button>` +
    `<button class="btn btn--ghost" data-v="hide">隐瞒</button>` +
    `</div>` +
    `<p style="color:var(--c-dim);font-size:12.5px">公开：真相完整度上升 · 隐瞒：未来稳定度上升</p>` +
    `</div>`
  );
  ov.appendChild(page);
  return new Promise((resolve) => {
    page.querySelector('[data-v="reveal"]').addEventListener("click", () => resolve(true));
    page.querySelector('[data-v="hide"]').addEventListener("click", () => resolve(false));
  });
}

// ============================================================
// 阶段4：未来预演（三选项各约10秒，可跳过；刻意不完整）
// ============================================================
async function stagePreview(game, ui, audio) {
  game.checkpoint("l5-preview");
  await ui.say("07", "在你决定之前，回声协议可以对每个选项做一次约十秒的未来预演。");
  await ui.say("07", "注意：预演刻意不完整。它给你方向，不给你全部代价。没有人能在按下按钮前看见全部后果。");

  for (const pv of PREVIEWS) {
    const flag = "l5_pv_" + pv.id;
    if (game.getFlag(flag)) continue;
    audio?.sfx?.("tick");
    await ui.sysMsg(`—— ${pv.title}（约10秒 · 代价未完整显示）——`);
    // 视觉容器：全宽电影感画面，随预演段落留在记录流中
    const dlgHost = ui.screenEl.querySelector(".dialogue") || ui.screenEl;
    const fig = previewFigure(ui, pv);
    if (fig) {
      dlgHost.appendChild(fig);
      fig.scrollIntoView({ block: "nearest" });
    }
    for (const line of pv.lines) {
      await ui.say("未知", line, { color: "future" });
      if (line.includes("预演到此中断")) previewCut(fig); // 中断瞬间：闪白噪/切黑
    }
    // 约10秒停留，可点击跳过
    const host = ui.screenEl.querySelector(".dialogue");
    const skip = ui.el(`<button class="btn btn--ghost">跳过剩余预演 ▸</button>`);
    host.appendChild(skip);
    skip.scrollIntoView({ block: "nearest" });
    await Promise.race([
      sleep(10000),
      new Promise((r) => skip.addEventListener("click", r, { once: true })),
    ]);
    skip.remove();
    game.setFlag(flag, true);
  }

  await ui.say("07", "预演结束。三条路都看过了——或者说，都看过它们愿意被看见的部分。");
  game.setFlag("l5_previewDone", true);
  game.checkpoint("final-choice");
}

// ============================================================
// 阶段5：最终选择（独立存档点 + 隐藏第四项 + 长按3秒确认）
// ============================================================
async function stageFinalChoice(game, ui, audio) {
  // 契约 §10.7：最终选择前的独立存档点
  game.checkpoint("final-choice");
  await ui.sysMsg("—— 独立存档点已建立：最终选择 ——");

  // 未来压力消息（去重由 ui.futureMsg 内部保证）
  const w6 = FUTURE_MESSAGES.warn6;
  ui.futureMsg(w6.id, w6.sender, w6.text); // 不阻塞选择流程

  // 隐藏结局资格判定（plan.md 事实基准）
  const canAck07 =
    game.getVar("TI") >= 80 &&
    game.getVar("PI") >= 70 &&
    ["R-14", "R-15", "R-16", "R-05"].every((r) => game.hasEvidence(r)) &&
    !!game.getFlag("selfDistinction") &&
    !!game.getFlag("xiaomanSaved");

  const options = FINAL_OPTIONS.map((o) => ({ value: o.id, label: o.label, desc: o.desc, tone: o.tone }));
  if (canAck07) {
    options.push({
      value: "ack07",
      label: "承认07",
      desc: "不证明人，不摧毁系统——为一个新生的意识留下证词。",
      tone: "human",
    });
  }

  await ui.say("07", "倒计时剩下的时间不多了。三个选项——" + (canAck07 ? "或者，四个。" : "没有第四个。"));

  let chosen = null;
  while (!chosen) {
    const pick = await ui.choice("你的决定（此选择不可逆）：", options);
    // 第四项：须先输入/点选关键句
    if (pick === "ack07") {
      const pass = await ackSentenceGate(game, ui, audio);
      if (!pass) continue; // 未通过，回到选择（不锁死）
    }
    const meta = FINAL_OPTIONS.find((o) => o.id === pick) || {
      id: "ack07",
      label: "承认07",
      line: { speaker: "07", text: "我不是林屿。但我也不是一件遗物。" },
    };
    // 长按过程中播放对应人物短句
    audio?.sfx?.("warm");
    await ui.say(meta.line.speaker, meta.line.text, { color: meta.id === "ack07" ? "system" : "auto" });
    const ok = await ui.confirmLongPress(`此选择不可逆：${meta.label}`, 3000);
    if (ok) chosen = meta.id;
    else await ui.sysMsg("已取消。窗口还开着——重新选择。");
  }

  game.setFlag("ending", chosen);
  game.setFlag("l5_choiceDone", true);
  game.state.log.push({ t: new Date().toISOString(), text: `最终选择：${chosen}` });
  game.save();
  game.checkpoint("l5-ending");
}

// 「承认07」关键句门槛：输入或点选 “你不是林屿，但你也不是遗物”
function ackSentenceGate(game, ui, audio) {
  const body = ui.el(
    `<div>` +
    `<p style="margin:0 0 10px">07在等你说出那句话。输入，或点选：</p>` +
    `<input type="text" class="l5-ack-input" placeholder="输入那句话……" ` +
    `style="width:100%;padding:10px;background:var(--panel-2);border:1px solid var(--line);border-radius:var(--radius);margin-bottom:10px">` +
    `<div class="choice-options" style="display:flex;flex-direction:column;gap:8px">` +
    `<button class="btn btn--ghost" data-s="wrong1">“你就是林屿，回来吧。”</button>` +
    `<button class="btn btn--human" data-s="right">${ui.esc("“" + ACK07_SENTENCE + "。”")}</button>` +
    `<button class="btn btn--ghost" data-s="wrong2">“你是一段有价值的证据。”</button>` +
    `</div></div>`
  );
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      if (!ok) {
        audio?.sfx?.("beep");
        ui.toast("07没有回应这句话。", "future");
      }
      resolve(ok);
    };
    // modal 关闭即判定结果；用自定义按钮驱动
    const p = ui.modal({ title: "承认07", body, actions: [{ label: "取消", value: "cancel" }] });
    body.querySelectorAll("[data-s]").forEach((b) => {
      b.addEventListener("click", () => {
        const right = b.dataset.s === "right";
        // 手动关闭 modal 覆盖层
        const backdrop = ui.overlayEl.querySelector(".overlay-backdrop");
        if (backdrop) backdrop.remove();
        finish(right);
      });
    });
    const input = body.querySelector(".l5-ack-input");
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const v = input.value.replace(/[“”。"""'']/g, "").trim();
        const backdrop = ui.overlayEl.querySelector(".overlay-backdrop");
        if (backdrop) backdrop.remove();
        finish(v === ACK07_SENTENCE);
      }
    });
    p.then((v) => { if (v === "cancel") finish(false); });
  });
}

// ============================================================
// 阶段6：结局判定与动态尾声
// ============================================================
async function stageEnding(game, ui, art, audio) {
  const endingId = game.getFlag("ending") || "destroy"; // 理论上有值；兜底不崩
  const epi = EPILOGUES[endingId] || EPILOGUES.destroy;
  const resumed = !!game.getFlag("l5_epiDone"); // 重入：快速呈现，不再逐段延迟
  game.checkpoint("l5-ending");
  audio?.ambient?.("memory");
  audio?.sfx?.("connect");

  // ack07：07 放弃冒充林屿，主动移除 LY-0719，以“07”身份留下
  if (endingId === "ack07") {
    game.setFlag("sevenRevealed", true);
    ui.set07Mood("person");
  }

  const host = ui.screenEl.querySelector(".dialogue");
  const wrap = ui.el(`<div class="epilogue"></div>`);
  host.appendChild(wrap);

  // 结局标题（ack07 展示揭晓后的 07 肖像）
  // ui.el() 只取首元素——肖像容器与 h2.epi-title 必须分两次 append，
  // 否则 ack07 尾声标题会被丢弃
  if (endingId === "ack07" && art) {
    wrap.appendChild(ui.el(
      `<div style="width:120px;margin:0 auto 12px">${art.portrait("sys07", { revealed: true })}</div>`
    ));
  }
  wrap.appendChild(ui.el(`<h2 class="epi-title">${ui.esc(epi.title)}</h2>`));
  wrap.scrollIntoView({ block: "nearest" });

  const tr = game.getVar("TR");
  const sevenSegs = tr >= 1 ? epi.segments.seven.high : epi.segments.seven.low;
  const groups = [
    { kind: "公开记录", cls: "epi-news", items: epi.segments.news },
    { kind: "私人尾声", cls: "epi-personal", items: epi.segments.personal },
    { kind: "07", cls: "epi-seven", items: sevenSegs },
  ];
  for (const g of groups) {
    for (const text of g.items) {
      const seg = ui.el(
        `<div class="epi-segment ${g.cls}"><span class="epi-kind">${ui.esc(g.kind)}</span>${ui.esc(text)}</div>`
      );
      wrap.appendChild(seg);
      seg.scrollIntoView({ block: "nearest" });
      if (!resumed) await sleep(650);
    }
  }

  // prevent 结局：R-18 影响尾声（替代性隐私技术项目）
  if (endingId === "prevent" && game.hasEvidence("R-18")) {
    const extra = ui.el(
      `<div class="epi-segment epi-news"><span class="epi-kind">追加记录</span>` +
      `${ui.esc("记忆云被搁置的第二年，一个以“本人授权才可检索”为底线的替代性隐私技术项目立项。项目备忘的第一页，引用了三次越权调用的完整记录——有人把 R-18 附在了发送文件的最后。")}</div>`
    );
    wrap.appendChild(extra);
  }

  // ---------- 结算记录：责任判断 / 提示使用 / 多人公开 ----------
  const resp = game.getFlag("responsibility");
  const hints = Number(game.getFlag("hintsUsed") || 0);
  const secrets = game.state.secretsRevealed || {};
  const roleNames = Object.fromEntries(Object.values(MULTIPLAYER_ROLES).map((r) => [r.id, r.name]));
  const revealedNames = Object.keys(secrets).filter((k) => secrets[k]).map((k) => roleNames[k] || k);

  let respText = "（未记录）";
  if (typeof resp === "string" && resp) respText = resp;
  else if (resp && typeof resp === "object") {
    const reason = resp.reason || resp.text || "";
    const assign = resp.assignments || resp.roles || "";
    respText = (typeof assign === "string" ? assign : JSON.stringify(assign)) +
      (reason ? ` —— ${reason}` : "");
  }

  const stats = ui.el(
    `<div class="epi-segment epi-news"><span class="epi-kind">调查结算</span>` +
    `<p style="margin:0 0 6px">责任判断记录：${ui.esc(respText)}</p>` +
    `<p style="margin:0 0 6px">防卡提示使用：${hints} 次（不影响结局资格）</p>` +
    (game.state.playerCount > 1
      ? `<p style="margin:0">公开私人证据：${revealedNames.length ? ui.esc(revealedNames.join("、")) : "无人公开"}</p>`
      : "") +
    `</div>`
  );
  wrap.appendChild(stats);

  game.setFlag("l5_epiDone", true);

  // 回声协议接收回执（去重由 futureMsg 保证）
  const w7 = FUTURE_MESSAGES.warn7;
  if (!resumed) {
    await sleep(800);
    await ui.futureMsg(w7.id, w7.sender, w7.text);
  }

  // ---------- 重新开始 / 去看看澜城 ----------
  // 结局已记录：额外提供「去看看澜城」——进入 world3d 直达澜城全景（city）。
  // 与「重新开始」不同：不清档、不 detach 3D 会话，world3d 会重新登记对话上下文。
  const goCity = async () => {
    game.setFlag("l5_toCity", true); // world3d 入口消费此旗标：直达 city 而非枢纽
    game.save();
    await game.goto("world3d");
  };
  const endOpts = [
    { value: "restart", label: "重新开始", desc: "清除存档，回到终端启动的那一刻。", tone: "human" },
    { value: "stay", label: "留在这个尾声里", desc: "关闭选项，继续回看记录。" },
  ];
  if (game.getFlag("ending")) {
    endOpts.splice(1, 0, {
      value: "city", label: "去看看澜城",
      desc: "结局已写下。城市仍在夜色里展开。", tone: "system",
    });
  }
  const again = await ui.choice("调查结束。", endOpts);
  if (again === "restart") {
    audio?.ambient?.("off");
    ExploreBridge.detach(); // 离开本场景：清空 3D 探索会话
    game.clearSave();
    game.newGame(1);
    game.goto("prologue");
    return;
  }
  if (again === "city") { await goCity(); return; }
  await ui.sysMsg("终端保持待机。你可以随时通过“重新开始”回到起点。");
  const endOpts2 = [
    { value: "restart", label: "重新开始", tone: "human" },
    { value: "end", label: "就到这里" },
  ];
  if (game.getFlag("ending")) {
    endOpts2.splice(1, 0, { value: "city", label: "去看看澜城", tone: "system" });
  }
  const again2 = await ui.choice("", endOpts2);
  if (again2 === "restart") {
    audio?.ambient?.("off");
    ExploreBridge.detach(); // 离开本场景：清空 3D 探索会话
    game.clearSave();
    game.newGame(1);
    game.goto("prologue");
    return;
  }
  if (again2 === "city") { await goCity(); }
}

// ---------- 小工具：洗牌（正确字幕位置不固定）----------
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
