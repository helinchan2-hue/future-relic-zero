// ============================================================
// js/scenes/level3.js — B4 关卡3执行者开发
// 关卡3：谁删除了记忆（第一大反转：执行者是林屿本人）
// 流程：R-11 日志表层 → R-12 罗峥应急录音 → 恢复执行者权限字段（R-13）
//       → 责任判断 → level4
// 契约：只操作 #screen；弹层用 ui.*；分段 checkpoint 保证重入；
//       audio 可选链防御；多人模式统一钩子。
// ============================================================
import { RELICS, FUTURE_MESSAGES } from "../data/story.js";
import { ExploreBridge } from "../3d/explore-bridge.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 变量只奖一次：刷新/重入不会重复加变量（addVar 非幂等，用 flag 防护）
function awardOnce(game, key, name, delta, reason) {
  if (game.getFlag(key)) return;
  game.setFlag(key, true);
  game.addVar(name, delta, reason);
}

// 乱码逐位稳定为最终文本（权限字段恢复动画）
function stabilizeText(el, finalText, stepMs = 80) {
  return new Promise((resolve) => {
    // 减弱动态：跳过逐帧稳定动画，直接呈现终态
    if (typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.textContent = finalText;
      resolve();
      return;
    }
    const chars = Array.from(finalText);
    const pool = "▓▒░█";
    let shown = 0;
    const t = setInterval(() => {
      shown += 1;
      let tail = "";
      for (let i = shown; i < chars.length; i++) {
        tail += pool[(Math.random() * pool.length) | 0];
      }
      el.textContent = chars.slice(0, shown).join("") + tail;
      if (shown >= chars.length) {
        clearInterval(t);
        el.textContent = finalText;
        resolve();
      }
    }, stepMs);
  });
}

export default {
  id: "level3",
  title: "关卡3：谁删除了记忆",

  async run(game, ui, art, audio) {
    // ---------- 多人模式统一钩子（契约：B2/B3/B4/B5/B6 必须实现）----------
    if (game.state.playerCount > 1 && !game.getFlag("mp_seen_" + this.id)) {
      game.setFlag("mp_seen_" + this.id, true);
      game.setFlag("mpNext", this.id);
      game.goto("multiplayer");
      return;
    }

    audio?.ambient?.("tense");

    // ---------- 挂载场景骨架（重入时重建空工作区）----------
    const backdrop = art
      ? `<div class="backdrop">${art.sceneBackdrop("command")}</div>`
      : "";
    ui.setScreen(backdrop + `<div class="scene-flow"><div class="dialogue"></div></div>`);

    // 已完成全部段落：直接放行下一关
    if (game.state.checkpoint === "l3_done" && game.getFlag("l3_judge_done")) {
      game.goto("level4");
      return;
    }
    // 已通关重进（枢纽 done 态传送门进入时 checkpoint 已被引擎清空）：
    // 此前直接播收尾并 goto("level4")，被 3D 重定向钩子弹回 world3d——
    // 表现为「第三幕通关后无法重新进入」。现在提供重进菜单：
    // 重播本幕（awardOnce/foundEvidence 幂等，变量与证据不重复获得）或前往下一幕。
    if (
      !game.state.checkpoint &&
      ["l3_r11_done", "l3_r12_done", "l3_field_done", "l3_judge_done"]
        .every((f) => game.getFlag(f))
    ) {
      const act = await ui.choice("第三幕「谁删除了记忆」已通关。重进这条时间线——", [
        { value: "replay", label: "从头重播本幕",
          desc: "重走日志表层、应急录音、字段恢复与责任判断；变量不重复获得", tone: "human" },
        { value: "next", label: "前往第四幕：档案助手07",
          desc: "不重进，继续推进主线" },
      ]);
      if (act === "next") {
        game.goto("level4");
        return;
      }
      ["l3_r11_done", "l3_r12_done", "l3_field_done", "l3_judge_done"]
        .forEach((k) => { delete game.state.flags[k]; });
      game.save();
      ui.setScreen(backdrop + `<div class="scene-flow"><div class="dialogue"></div></div>`);
    }
    if (game.state.checkpoint) {
      ui.sysMsg("——调查记录已恢复，继续未完成段落——");
    }

    // ---------- 3D 现场探索接入（第二波：b17core，R-11 / R-12）----------
    // 场景骨架挂载、档案查看入口可用后，注入未归档证据的现场热点。
    // onPick 复用与终端档案按钮完全相同的查看函数 ui.showEvidence：
    // 3D 热点只是新增的证据查看入口，不触碰 foundEvidence / 变量 / 通关条件。
    // Node 环境（无 window）下 attach 静默返回 false，经典流程不受影响。
    await ExploreBridge.attach({
      game,
      ui,
      levelId: "level3",
      onPick: (rid) => { ui.showEvidence(rid).catch(() => {}); },
    });

    try {
      // ---------- 段落一：R-11 日志表层 ----------
      if (!game.getFlag("l3_r11_done")) {
        await this._stageSurface(game, ui, art, audio);
        ExploreBridge.sync(); // R-11 归档后热点置 done 态
      }
      // ---------- 段落二：R-12 罗峥应急录音 ----------
      if (!game.getFlag("l3_r12_done")) {
        await this._stageRecording(game, ui, art, audio);
        ExploreBridge.sync(); // R-12 归档后热点置 done 态
      }
      // ---------- 段落三：恢复执行者权限字段（R-13 反转）----------
      if (!game.getFlag("l3_field_done")) {
        await this._stageField(game, ui, art, audio);
      }
      // ---------- 段落四：责任判断 ----------
      if (!game.getFlag("l3_judge_done")) {
        await this._stageJudgement(game, ui, audio);
      }

      // ---------- 收尾 ----------
      await ui.sysMsg("白噪执行链已完整：穹顶提案 → 罗峥批准准备 → LY-0719 执行。");
      await ui.say("07", "执行者查明。真相的方向变了——但证据链没有断。");
      game.checkpoint("l3_done");
      game.goto("level4");
    } finally {
      ExploreBridge.detach(); // 离开本幕：清理探索会话（热点随下次 World3D.load 自动清除）
    }
  },

  // ============================================================
  // 段落一：R-11 WHITE NOISE 日志表层
  // ============================================================
  async _stageSurface(game, ui, art, audio) {
    const r = RELICS["R-11"];
    await ui.sysMsg("档案检索：白噪方案残片（R-11）");
    const host = ui.screenEl.querySelector(".dialogue") || ui.screenEl;
    host.appendChild(ui.el(
      `<div style="border:1px solid var(--line);border-radius:var(--radius);` +
      `background:var(--panel);padding:14px;margin:10px 0;">` +
      (art ? `<div style="max-width:240px;margin:0 auto 10px;">${art.relicVisual("R-11")}</div>` : "") +
      `<div class="mono" style="font-size:13px;line-height:2;">` +
      `<div>方案代号：<span style="color:var(--c-system)">WHITE NOISE</span></div>` +
      `<div>提案者：<span style="color:var(--c-text)">穹顶</span></div>` +
      `<div>批准进入执行准备：<span style="color:var(--c-text)">罗峥</span></div>` +
      `<div>执行者：<span style="color:var(--c-future)">▓▓▓▓▓▓</span>` +
      `<span class="dim small">（字段损坏，正在自我改写）</span></div>` +
      `</div>` +
      `<p class="dim small" style="margin:10px 0 0;">${ui.esc(r.broken)}</p>` +
      `</div>`
    ));
    await ui.say("07", "方案内容：回滚所有记忆云接入者最近27分钟的可检索记忆。不可逆。");
    await ui.say("07", "提案字段完整。批准字段完整。执行者字段……无法读取。");

    game.foundEvidence("R-11", ["方案", "白噪"]);
    game.setFlag("restored_R-11", true); // 表层字段已可读，证据卡显示完整内容
    awardOnce(game, "l3_ti_r11", "TI", 5, "查明白噪方案");

    const pick = await ui.choice("表层的名字只有三个。执行者一栏是乱码。你现在可以——", [
      { value: "mark", label: "标记：罗峥为主要责任人", desc: "他批准了执行准备（临时假设）", tone: "danger" },
      { value: "hold", label: "暂不下结论", desc: "执行者字段未恢复，证据不足" },
    ]);

    if (pick === "mark") {
      game.setFlag("l3_markedLuozheng", true);
      game.setFlag("l3_luozhengLocked", true);
      await ui.sysMsg("已建立临时责任假设：罗峥。罗峥相关材料暂时锁定。");
      audio?.sfx?.("beep");
      // 周岚信任上升的叙事反馈（来自 2049 的监测，非对话）
      await ui.sysMsg("通讯监测：周岚的在线状态由「观望」变为「配合」。她开始离线整理自己的材料。");
      await ui.say("07", "备注：该标记基于不完整字段。建议在执行者字段恢复后复核。");
    } else {
      await ui.say("07", "同意。批准准备，不等于执行。这两个事实之间的距离，就是本案。");
    }

    game.setFlag("l3_r11_done", true);
    game.checkpoint("l3_surface");
  },

  // ============================================================
  // 段落二：R-12 罗峥应急录音
  // ============================================================
  async _stageRecording(game, ui, art, audio) {
    const r = RELICS["R-12"];
    await ui.sysMsg("音频修复：应急指挥录音（R-12）");
    const host = ui.screenEl.querySelector(".dialogue") || ui.screenEl;
    if (art) {
      host.appendChild(ui.el(
        `<div style="max-width:240px;margin:10px auto;">${art.relicVisual("R-12")}</div>`
      ));
    }
    audio?.sfx?.("paper");
    await ui.say("罗峥", "三家医院备用能源还剩十二到十七分钟。海堤延迟六秒，还在涨。给我剩余分钟。");
    await ui.say("罗峥", "批准白噪进入执行准备。");
    await ui.say("罗峥", "我没有最高密钥。密钥在穹顶，和……架构师手里。先保住仍然能保住的人。");
    await ui.say("07", "录音完整。他批准了准备，但当夜的指挥链里，他没有能力亲手按下执行。");

    game.foundEvidence("R-12", ["批准", "无最高密钥"]);
    game.setFlag("restored_R-12", true);
    awardOnce(game, "l3_ti_r12", "TI", 5, "恢复罗峥应急录音");

    const stance = await ui.choice("录音里的紧急状态是真实的：医院、海堤、预计伤亡过万。你的判断——", [
      { value: "accept", label: "认可当时的紧急状态", desc: "换作任何指挥者，都可能批准准备", tone: "human" },
      { value: "doubt", label: "质疑紧急状态作为理由", desc: "再紧急，也不能删除六百二十万人的记忆" },
    ]);
    game.setFlag("l3_r12_stance", stance);
    if (stance === "accept") {
      awardOnce(game, "l3_fs_stance", "FS", 5, "认可紧急状态，与未来叙事兼容");
      await ui.say("07", "记录：你承认了紧急状态。这不影响真相，只影响未来如何复述这一夜。");
    } else {
      awardOnce(game, "l3_fs_stance", "FS", -5, "质疑紧急状态，与未来叙事冲突");
      await ui.say("07", "记录：你拒绝了紧急状态作为理由。这条时间线会出现更多反驳你的声音。");
    }

    game.setFlag("l3_r12_done", true);
    game.checkpoint("l3_recording");
  },

  // ============================================================
  // 段落三：恢复执行者权限字段（LY-0719 反转）
  // ============================================================
  async _stageField(game, ui, art, audio) {
    await ui.sysMsg("字段恢复作业：白噪执行者（最高权限）");
    await ui.say("07", "执行者字段仍在自我改写。常规修复无效——它在拒绝被读取。");

    // ---------- 证据校准板：点选 R-03 → 点击损坏字段（拖拽的点击替代）----------
    const host = ui.screenEl.querySelector(".dialogue") || ui.screenEl;
    const board = ui.el(
      `<div style="border:1px dashed var(--line);border-radius:var(--radius);` +
      `background:var(--panel);padding:14px;margin:12px 0;">` +
      `<div class="term-line">终端备注：执行权限通常与门禁身份共用编号。</div>` +
      `<div id="l3-field" role="button" tabindex="0" aria-label="损坏的执行者字段" ` +
      `style="margin:12px 0;padding:14px;border:1px solid var(--c-future);` +
      `border-radius:var(--radius);background:var(--bg);cursor:pointer;">` +
      `<span class="dim small">执行者字段（点击以套用已选证据）</span>` +
      `<div class="mono" id="l3-field-text" style="font-size:17px;color:var(--c-future);` +
      `letter-spacing:.1em;margin-top:6px;">▓▓▓▓▓▓▓▓▓▓</div>` +
      `</div>` +
      `<div class="dim small" style="margin-bottom:6px;">已归档证据（点选一份）：</div>` +
      `<div style="display:flex;flex-wrap:wrap;gap:8px;">` +
      `<button class="chip chip--system" data-rid="R-03" style="cursor:pointer;">R-03 · LY-0719 门禁磨损</button>` +
      `<button class="chip" data-rid="R-11" style="cursor:pointer;">R-11 · 白噪方案</button>` +
      `<button class="chip" data-rid="R-12" style="cursor:pointer;">R-12 · 应急录音</button>` +
      `</div></div>`
    );
    host.appendChild(board);
    board.scrollIntoView({ block: "nearest" });

    const fieldBox = board.querySelector("#l3-field");
    const fieldText = board.querySelector("#l3-field-text");
    const chips = [...board.querySelectorAll("[data-rid]")];

    // 提示系统：90s 一级 / 180s 二级 / 270s 自动兜底高亮（不扣分，只记 hintsUsed）
    const bumpHints = () => game.setFlag("hintsUsed", (game.getFlag("hintsUsed") || 0) + 1);
    const hintTimers = [
      setTimeout(() => { bumpHints(); ui.hint("执行权限通常与门禁身份共用编号——试试 R-03 的门禁记录。"); }, 90000),
      setTimeout(() => { bumpHints(); ui.hint("先点选下方的 R-03 证据，再点击上方损坏的执行者字段。"); }, 180000),
      setTimeout(() => {
        bumpHints();
        chips[0].style.outline = "2px solid var(--c-system)";
        fieldBox.style.outline = "2px solid var(--c-human)";
        ui.hint("已高亮关键证据与损坏字段。");
      }, 270000),
    ];
    const clearHints = () => hintTimers.forEach(clearTimeout);

    await new Promise((resolve) => {
      let selected = null;
      chips.forEach((chip) => {
        chip.addEventListener("click", () => {
          selected = chip.dataset.rid;
          chips.forEach((c) => { c.style.outline = ""; });
          chip.style.outline = "2px solid var(--c-human)";
          audio?.sfx?.("beep");
        });
      });
      const apply = () => {
        if (!selected) {
          ui.toast("先点选一份证据，再点击损坏字段。", "system");
          return;
        }
        if (selected === "R-03") {
          chips.forEach((c) => { c.disabled = true; c.style.cursor = "default"; });
          fieldBox.style.cursor = "default";
          clearHints();
          resolve();
        } else {
          // 矛盾提示，不扣分
          ui.sysMsg("比对失败：该证据不包含可校准执行字段的权限编号。");
          audio?.sfx?.("glitch");
        }
      };
      fieldBox.addEventListener("click", apply);
      fieldBox.addEventListener("keydown", (e) => {
        if (e.key === " " || e.key === "Enter") { e.preventDefault(); apply(); }
      });
    });

    await ui.sysMsg("R-03 已套用：LY-0719 的使用时段与执行窗口开始比对……");
    await wait(1200); // 07 的短暂延迟

    // ---------- 07 的延迟与「跳过建议」----------
    await ui.say("07", "……", { glitch: true });
    audio?.sfx?.("glitch");
    await ui.say("07", "这个字段不会改变林屿存在过的事实。");
    await ui.say("07", "建议：跳过该字段。你已经证明了存在。恢复它，只会增加一个你必须面对的名字。");

    const force = await ui.choice("07 的修复进度停在原地。它在等你决定——", [
      { value: "skip", label: "接受跳过建议", desc: "相信 07：字段可以稍后再说", tone: "human" },
      { value: "force", label: "强制恢复字段", desc: "现在就要看到那个名字", tone: "danger" },
    ]);

    if (force === "skip") {
      game.setFlag("l3_field_mode", "skip");
      awardOnce(game, "l3_tr_field", "TR", 1, "接受了 07 的跳过建议");
      await ui.say("07", "……已记录你的选择。谢谢。", { glitch: false });
      // 稍后由系统以「缓存碎片」形式自动恢复——不锁死真相
      await ui.choice("", [{ value: "go", label: "继续整理其他材料" }]);
      await ui.sysMsg("系统缓存监测：检测到残留碎片……来源未知。执行者字段正在自动拼合。");
      audio?.sfx?.("connect");
      await ui.say("07", "这不是我恢复的。缓存碎片绕过了我的优先级队列。", { glitch: true });
    } else {
      game.setFlag("l3_field_mode", "force");
      awardOnce(game, "l3_tr_field", "TR", -1, "无视 07 的建议强制恢复");
      awardOnce(game, "l3_ti_force", "TI", 10, "强制恢复执行者字段");
      await ui.say("07", "……指令确认。", { glitch: true });
      await ui.say("07", "你确定要看。那就看。");
    }

    // ---------- 乱码逐位稳定：LY-0719 / 林屿 ----------
    await stabilizeText(fieldText, "最高权限执行：LY-0719 / 林屿");
    fieldText.style.color = "var(--c-text)";
    fieldBox.style.borderColor = "var(--c-system)";
    ui.fxGlitch(3);
    audio?.sfx?.("glitch");

    game.foundEvidence("R-13", ["执行者", "LY-0719"]);
    game.setFlag("restored_R-13", true);
    awardOnce(game, "l3_ti_r13", "TI", 10, "查明白噪执行者");

    await ui.say("07", "执行确认：00:00:10。最高权限：LY-0719。权限所有人——林屿。");
    await ui.say("07", "不是穹顶自动执行。不是罗峥。输入最高权限、亲手删除六百二十万人二十七分钟记忆的人，是林屿本人。");

    // ---------- 若曾标记罗峥：解除锁定并叙事回收 ----------
    if (game.getFlag("l3_luozhengLocked")) {
      game.setFlag("l3_luozhengLocked", false);
      await ui.sysMsg("临时责任假设已被新证据推翻：罗峥相关材料解除锁定。");
      await ui.sysMsg("通讯监测：周岚沉默了十一秒，然后发来两个字——「继续」。");
    }

    // ---------- 未来反馈：一份豆浆记录被未来删除 ----------
    game.setFlag("r02Deleted", true);
    if (game.state.evidence["R-02"]) {
      game.state.evidence["R-02"].note = "该记录的一条备注已被未来回写删除，残留乱码。";
    }
    game.state.log.push({ t: new Date().toISOString(), text: "未来回写：R-02 一条备注被删除（乱码）" });
    game.save();
    await ui.sysMsg("回声协议警告：未来时间线发生回写。一份豆浆记录正在从你手中消失。");
    ui.toast("R-02 七年豆浆消费记录：一条备注变为乱码（档案面板可见）", "future");
    audio?.sfx?.("alarm");

    // 未来消息 warn4（同一 id 全局只弹一次，刷新不重复）
    const m = FUTURE_MESSAGES.warn4;
    await ui.futureMsg(m.id, m.sender, m.text);

    game.setFlag("l3_field_done", true);
    game.checkpoint("l3_field");
  },

  // ============================================================
  // 段落四：责任判断（多选 + 一句理由，存入 flags.responsibility）
  // ============================================================
  async _stageJudgement(game, ui, audio) {
    await ui.say("07", "结论已经成立。剩下一个问题，系统无法替你回答。");
    await ui.say("07", "提案的是系统，批准的是人，执行的也是人。责任——怎么分？");

    const host = ui.screenEl.querySelector(".dialogue") || ui.screenEl;
    const roles = [
      { id: "executor", label: "执行者 · 林屿", desc: "亲手输入最高权限的人" },
      { id: "approver", label: "批准者 · 罗峥", desc: "批准白噪进入执行准备" },
      { id: "proposer", label: "系统提案者 · 穹顶", desc: "提出方案并保留删除能力" },
    ];

    const result = await new Promise((resolve) => {
      const panel = ui.el(
        `<div style="border:1px solid var(--line);border-radius:var(--radius);` +
        `background:var(--panel);padding:14px;margin:12px 0;">` +
        `<div class="dim small" style="margin-bottom:8px;">选择你认为应承担责任的一方或多方（多选）：</div>` +
        `<div style="display:flex;flex-direction:column;gap:8px;"></div>` +
        `<label class="dim small" style="display:block;margin:12px 0 6px;">写一句你的理由：</label>` +
        `<textarea aria-label="责任判断理由" style="width:100%;min-height:72px;resize:vertical;` +
        `background:var(--bg);color:var(--c-text);border:1px solid var(--line);` +
        `border-radius:var(--radius);padding:10px;font-size:14px;line-height:1.6;" ` +
        `placeholder="例如：能力的设计者、批准的人、按下按钮的人，都不能单独承担全部。"></textarea>` +
        `<div style="margin-top:12px;text-align:right;">` +
        `<button class="btn btn--primary">提交责任判断</button>` +
        `</div></div>`
      );
      const list = panel.querySelector("div[style*='flex-direction']");
      const chosen = new Set();
      roles.forEach((r) => {
        const btn = ui.el(
          `<button class="btn btn--ghost" style="text-align:left;" aria-pressed="false">` +
          `<span class="choice-label">${ui.esc(r.label)}</span>` +
          `<span class="choice-desc">${ui.esc(r.desc)}</span></button>`
        );
        btn.addEventListener("click", () => {
          if (chosen.has(r.id)) {
            chosen.delete(r.id);
            btn.style.borderColor = "";
            btn.setAttribute("aria-pressed", "false");
          } else {
            chosen.add(r.id);
            btn.style.borderColor = "var(--c-human)";
            btn.setAttribute("aria-pressed", "true");
          }
          audio?.sfx?.("beep");
        });
        list.appendChild(btn);
      });
      panel.querySelector(".btn--primary").addEventListener("click", () => {
        const reason = panel.querySelector("textarea").value.trim();
        if (!chosen.size) { ui.toast("请至少选择一方。", "system"); return; }
        if (!reason) { ui.toast("请写一句理由——它会留在档案里。", "system"); return; }
        const picked = roles.filter((r) => chosen.has(r.id)).map((r) => r.label);
        panel.querySelectorAll("button, textarea").forEach((n) => { n.disabled = true; });
        resolve({ roles: picked, reason });
      });
      host.appendChild(panel);
      panel.scrollIntoView({ block: "nearest" });
    });

    // 存入 state.flags.responsibility，结尾结算展示
    game.setFlag("responsibility", result);
    game.state.log.push({
      t: new Date().toISOString(),
      text: `责任判断：${result.roles.join("、")} —— ${result.reason}`,
    });
    game.save();

    await ui.say("07", "记录完毕。你的判断会留在档案里——包括它将来被你自己推翻的可能。");

    game.setFlag("l3_judge_done", true);
  },
};
