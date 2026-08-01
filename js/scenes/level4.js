// ============================================================
// js/scenes/level4.js — B5 关卡4：审讯07（第二大反转）
// 目标：判断07与林屿的关系。
// 依据：ARCHITECTURE.md §4（场景契约）、§10（硬性规则）、
//       plan.md 事实基准、story.js SEVEN_DIALOGUE / RELICS / FUTURE_MESSAGES。
// 约束：
// - 揭晓前 07 头像必须为故障线中性轮廓（art.portrait('sys07',{revealed:false})），禁止人脸。
// - 只调用契约声明的 Game/UI/Art/Audio 接口；不 import 其他场景文件。
// - 模块顶层不触碰 DOM（契约 §10.10）。
// ============================================================
import { SEVEN_DIALOGUE, FUTURE_MESSAGES, RELICS } from "../data/story.js";
import { ExploreBridge } from "../3d/explore-bridge.js"; // 3D 现场探索桥（Node/无3D 环境下全部静默 no-op）

// 四个固定测试按序开放（契约：按序开放，可追问）
const TEST_ORDER = ["carrot", "soyLight", "birthdayVoice", "selfDistinction"];
const TEST_FLAGS = {
  carrot: "test_carrot",
  soyLight: "test_soylight",
  birthdayVoice: "test_birthday",
  selfDistinction: "test_self",
};
// 完成固定测试后“追问”的简短回应（不重复完整脚本）
const FOLLOWUP_REPLY = {
  carrot: "她不是不吃胡萝卜。只是不让它碰到米饭。该信息不具备调查价值——这句话，我已经不再确定了。",
  soyLight: "灯只为他多留二十分钟。……请不要再让我重复这一段。",
  birthdayVoice: "语音已归档。我答应过她会回去——纠正：林屿答应过。……你可以当作没听见前半句。",
  selfDistinction: "我的回答不变：我拥有他的部分记忆，但没有经历他之后的人生。其余的结论，在你手里。",
};

// 3D 探索热点 → 本幕固定验证项映射（R-14 走独立调查点 findR14，不在此表）
const SPOT_TEST = { "R-15": "carrot", "R-16": "soyLight", "R-05": "birthdayVoice" };

let busy = false; // 场景内交互锁：防止对话播放期间重复触发

// 播放 SEVEN_DIALOGUE.fixed 的 script 行（speaker"玩家"→"你"，speaker"系统"→系统行）
async function playScript(ui, audio, script, onLine) {
  for (const line of script) {
    if (line.glitch) audio?.sfx?.("glitch");
    if (typeof onLine === "function") onLine(line);
    if (line.speaker === "系统") await ui.sysMsg(line.text);
    else if (line.speaker === "玩家") await ui.say("你", line.text);
    else await ui.say(line.speaker, line.text, { glitch: !!line.glitch });
  }
}

// 自由提问意图分类：关键词包含匹配，"*" 兜底
function classify(question) {
  const s = String(question || "").toLowerCase();
  let fallback = null;
  for (const tpl of SEVEN_DIALOGUE.free) {
    if (tpl.intents.includes("*")) { fallback = tpl; continue; }
    if (tpl.intents.some((k) => s.includes(String(k).toLowerCase()))) return tpl;
  }
  return fallback;
}

export default {
  id: "level4",
  title: "关卡4：档案助手07",

  async run(game, ui, art, audio) {
    const id = this.id;
    busy = false;

    // ---- 多人模式统一钩子（契约：B 组必须实现，支持重入）----
    if (game.state.playerCount > 1 && !game.getFlag("mp_seen_" + id)) {
      game.setFlag("mp_seen_" + id, true);
      game.setFlag("mpNext", id);
      game.goto("multiplayer");
      return;
    }

    // 关卡4开始前：周岚的最后一条私人消息（同一 id 全局只弹一次，组件内部去重）
    const w5 = FUTURE_MESSAGES.warn5;
    if (w5) await ui.futureMsg(w5.id, w5.sender, w5.text);

    // 已通关重进（枢纽 done 态传送门）：此前一律 goto("level5")，被引擎 3D
    // 重定向钩子弹回 world3d——表现为「第四幕通关后无法重新进入」。
    // 现在提供重进菜单：回审讯室（固定测试可追问、自由提问仍开放）或前往下一幕。
    if (game.getFlag("l4_done")) {
      ui.setScreen(`<div class="scene-flow"><div class="dialogue"></div></div>`);
      const act = await ui.choice("第四幕「档案助手07」已通关。重进这条时间线——", [
        { value: "room", label: "回到审讯室",
          desc: "固定测试可追问，自由提问仍开放；可再次结束审讯前往第五幕", tone: "human" },
        { value: "next", label: "前往第五幕：最后选择",
          desc: "不重进，继续推进主线" },
      ]);
      if (act !== "room") { game.goto("level5"); return; }
    }

    audio?.ambient?.("tense");
    ui.dockSet("seven");

    // ---------- 布局：审讯室（07头像区 + 对话区 + 测试菜单 + 自由提问）----------
    const mood = game.state.flags.sevenMood === "wake" ? "wake" : "archive";
    const avatarSvg = art ? art.portrait("sys07", { revealed: false, size: 120 }) : "";
    const backdrop = art ? art.sceneBackdrop("command") : "";
    ui.setScreen(
      `<div class="backdrop">${backdrop}</div>` +
      `<div class="scene-flow">` +
      `<p class="term-line">审讯模式 · 对象：档案修复程序07</p>` +
      `<div class="seven-panel">` +
      `<div class="avatar07 mood-${mood}" id="l4-avatar">${avatarSvg}` +
      `<div class="avatar07-tag">ARCHIVE 07</div></div>` +
      `<p class="dim small center" id="l4-status">权限：只读 · 它将回答与调查有关的问题</p>` +
      `</div>` +
      `<div class="dialogue" id="l4-dialogue"></div>` +
      `<div id="l4-menu"></div>` +
      `<form id="l4-free-form" class="mt" style="display:flex;gap:8px">` +
      `<input id="l4-free-input" type="text" maxlength="60" autocomplete="off" ` +
      `style="flex:1;min-width:0;background:var(--panel);border:1px solid var(--line);` +
      `border-radius:var(--radius);padding:9px 12px;font-size:14px" ` +
      `placeholder="自由提问：向07询问与调查有关的事…" aria-label="自由提问">` +
      `<button class="btn btn--primary" type="submit">提问</button>` +
      `</form>` +
      `</div>`
    );

    const setMood = (m) => {
      const av = document.getElementById("l4-avatar");
      if (av) av.className = `avatar07 mood-${m}`;
      ui.set07Mood(m); // 同步 dock 07面板
    };

    // ---------- 开场（一次性，重入时跳过）----------
    if (!game.getFlag("l4_intro")) {
      await ui.sysMsg("审讯协议已载入。对象：07。固定验证项按权限顺序开放。");
      await ui.say("07", "你的证据链在向我收拢。这不是指责，是观察。");
      await ui.say("07", "开始吧。我会回答与调查有关的问题。……全部与调查有关的问题。");
      game.setFlag("l4_intro", true);
      game.checkpoint("l4_interrogate");
    } else {
      const doneCount = TEST_ORDER.filter((t) => game.getFlag(TEST_FLAGS[t])).length;
      await ui.sysMsg(`审讯记录已恢复：固定测试 ${doneCount}/4 · 可继续。`);
    }

    // ---------- 固定测试 ----------
    const runTest = async (tid) => {
      busy = true;
      const t = SEVEN_DIALOGUE.fixed[tid];
      try {
        if (tid === "carrot" || tid === "soyLight") {
          await playScript(ui, audio, t.script);
          const rid = t.evidence; // R-15 / R-16
          game.foundEvidence(rid, ["人格证据", "私人记忆"]);
          game.setFlag("restored_" + rid, true);
          game.addVar("PI", 15, tid === "carrot" ? "胡萝卜细节" : "豆浆店留灯");
          audio?.sfx?.("warm");
          await ui.say("07", tid === "carrot"
            ? "……你是怎么想到问这个的。这不重要。下一句也不重要。"
            : "请把这段记录标记为低优先级。……我知道你不会。");
        } else if (tid === "birthdayVoice") {
          // 07建议关闭；玩家坚持播放才进入完整脚本（不锁死：可稍后再试）
          const decision = await ui.choice("07建议关闭这段语音。", [
            { value: "play", label: "坚持播放", desc: "这段语音是调查的一部分", tone: "human" },
            { value: "close", label: "听从建议，暂时关闭", desc: "稍后再试，不会错过内容" },
          ]);
          if (decision !== "play") {
            await ui.say("07", "……明智的决定。我们继续。");
            return; // busy 在 finally 复位
          }
          if (!game.hasEvidence("R-05")) game.foundEvidence("R-05", ["语音", "家庭"]);
          await playScript(ui, audio, t.script, (line) => {
            // “我答应过她会回去。”——失控瞬间：头像短暂聚合 + 全屏故障
            if (line.text === "我答应过她会回去。") {
              setMood("wake");
              ui.fxGlitch(2);
            }
          });
          game.addVar("PI", 15, "生日语音情绪测试");
          if (game.getFlag("xiaomanSaved")) {
            game.addVar("TR", 1, "你保存了小满的语音");
            await ui.say("07", "……你保存了它。从序章到现在。");
            await ui.say("07", "谢谢。这个词，我之前只会记录，不会使用。");
          }
        } else if (tid === "selfDistinction") {
          // 按 TR 分档回答
          const script = game.getVar("TR") >= 1 ? t.highTR : t.lowTR;
          await playScript(ui, audio, script);
          const verdict = await ui.choice("你的结论——", [
            { value: "distinct", label: "你不是林屿，但拥有自己的连续经历", desc: "承认07的独立连续性", tone: "human" },
            { value: "linyu", label: "你就是林屿本人", desc: "把它当作林屿的延续" },
            { value: "unsure", label: "我还无法判断", desc: "稍后再回到这个测试" },
          ]);
          if (verdict === "distinct") {
            game.setFlag("selfDistinction", true);
            game.addVar("PI", 10, "自我区分测试：承认独立连续性");
            await ui.say("07", "……已记录。该结论与我的自检结果一致。");
            await ui.say("07", "我不是林屿。但我也不是一件遗物。这句话，现在有两份证词了。");
          } else if (verdict === "linyu") {
            // 玩家称07为林屿：PI 不增加（契约）
            game.setFlag("selfVerdict_linyu", true);
            await ui.say("07", "记忆相同，不等于经历连续。你的结论与事实不符。");
            await ui.say("07", "但我理解你为什么想这么说。……他大概也会理解。", { glitch: true });
          } else {
            await ui.say("07", "没关系。这个问题，我自己也还在回答。");
            return;
          }
        }
        game.setFlag(TEST_FLAGS[tid], true);
        game.checkpoint("l4_" + tid);
        if (TEST_ORDER.every((x) => game.getFlag(TEST_FLAGS[x]))) {
          ui.toast("全部固定测试已完成：可以结束审讯", "human");
        }
      } finally {
        busy = false;
        renderMenu();
        ExploreBridge.sync(); // 证据归档后：3D 热点置 done 态（无会话时静默 no-op）
      }
    };

    // 追问（已完成的测试）：简短回应，不重播脚本
    const followUp = async (tid) => {
      busy = true;
      try {
        const t = SEVEN_DIALOGUE.fixed[tid];
        await ui.say("你", t.question);
        let reply = FOLLOWUP_REPLY[tid];
        if (tid === "selfDistinction" && game.getFlag("selfVerdict_linyu")) {
          reply = "系统分类：档案修复程序07。……其他的答案，你已经听过了。";
        }
        await ui.say("07", reply, { glitch: tid === "birthdayVoice" });
      } finally {
        busy = false;
      }
    };

    // ---------- R-14 调查点：07创建日志（00:07:12 记忆种子）----------
    const findR14 = async () => {
      busy = true;
      try {
        await ui.say("07", "该日志来源字段已模糊。内容与调查无关。");
        await ui.say("你", "创建时间：00:07:12——白噪执行后的第七分钟。这个时间点本身就在回答我。");
        await ui.say("07", "……", { glitch: true });
        await ui.say("07", "恢复它吧。你不会因为我的回避停下来。这一点，我有记录。");
        game.foundEvidence("R-14", ["记忆种子", "07的来源"]);
        game.setFlag("restored_R-14", true);
        game.addVar("PI", 15, "发现07创建日志");
        audio?.sfx?.("glitch");
        ui.fxGlitch(1);
        const relic = RELICS["R-14"];
        if (relic) await ui.sysMsg(`已恢复：${relic.name}——${relic.restored}`);
      } finally {
        busy = false;
        renderMenu();
        ExploreBridge.sync(); // R-14 归档后：3D 热点置 done 态（无会话时静默 no-op）
      }
    };

    // ---------- 3D 现场探索接入（第二波·第四幕，环境 hub）----------
    // 热点点击复用与终端按钮完全相同的代码路径，不改变任何叙事逻辑：
    //   R-15/R-16/R-05 → runTest（遵守“按序开放”门控，等同按钮 disabled 状态）
    //   R-14 → findR14（终端调查点按钮同一路径）
    //   已归档证据 → ui.showEvidence（档案面板遗物按钮同一路径）
    const onExplorePick = (rid) => {
      if (busy) return;
      if (game.hasEvidence(rid)) { ui.showEvidence(rid); return; }
      if (rid === "R-14") { findR14(); return; }
      const tid = SPOT_TEST[rid];
      if (!tid) return;
      const idx = TEST_ORDER.indexOf(tid);
      const unlocked = TEST_ORDER.slice(0, idx).every((p) => game.getFlag(TEST_FLAGS[p]));
      if (!unlocked) { ui.toast("完成前一项测试后开放", "system"); return; }
      runTest(tid);
    };

    // ---------- 结束审讯：终端重新分类 + 07的提问（铺垫第五幕）----------
    const endInterrogation = async () => {
      busy = true;
      try {
        await ui.sysMsg("终端重新分类：对象07——类型由「档案程序」变更为「身份状态：争议」。");
        game.setFlag("identityDisputed", true); // dock 07面板随之变化（组件读取该 flag）
        setMood("wake");
        const status = document.getElementById("l4-status");
        if (status) status.textContent = "身份状态：争议 · 相关记录已标记待核查";
        const tag = document.querySelector("#l4-avatar .avatar07-tag");
        if (tag) tag.textContent = "DISPUTED 07";
        audio?.sfx?.("alarm");
        await ui.say("07", "分类变更对我没有实质影响。……这句话只有一半是准确的。", { glitch: true });
        await ui.say("07", "在你离开之前，换我提问。");
        await ui.say("07", "我记得他的女儿、恐惧和后悔。那我是在证明林屿存在过，还是在证明我自己存在？");
        const ans = await ui.choice("07第一次向你提问——", [
          { value: "prove-him", label: "你在证明林屿存在过", desc: "这是你的任务" },
          { value: "prove-self", label: "你也在证明你自己存在", desc: "这是你的权利", tone: "human" },
        ]);
        game.setFlag("l4_answer07", ans);
        if (ans === "prove-self") {
          await ui.say("07", "……记录在案。这一次，不是作为档案。");
        } else {
          await ui.say("07", "任务。对。……任务。", { glitch: true });
        }
        await ui.sysMsg("第五幕即将开始：B17最后录像等待恢复。");
        game.checkpoint("l4_done");
        game.setFlag("l4_done", true);
        ExploreBridge.detach(); // 离开第四幕：清理探索会话（spot 热点随下次 World3D.load 自动清除）
        game.goto("level5");
      } finally {
        busy = false;
      }
    };

    // ---------- 菜单渲染（重入时按 flags 恢复状态）----------
    const renderMenu = () => {
      const menu = document.getElementById("l4-menu");
      if (!menu) return;
      menu.innerHTML = "";
      const wrap = ui.el(
        `<div class="choice-block mt">` +
        `<p class="choice-prompt">固定验证项（按序开放，已完成项可追问）</p>` +
        `<div class="choice-options"></div></div>`
      );
      const list = wrap.querySelector(".choice-options");
      TEST_ORDER.forEach((tid, idx) => {
        const t = SEVEN_DIALOGUE.fixed[tid];
        const done = !!game.getFlag(TEST_FLAGS[tid]);
        const unlocked = TEST_ORDER.slice(0, idx).every((p) => game.getFlag(TEST_FLAGS[p]));
        const btn = ui.el(
          `<button class="btn choice-btn ${done ? "tone-human" : ""}" ${!unlocked && !done ? "disabled" : ""}>` +
          `<span class="choice-label">${done ? "✓ " : ""}${ui.esc(t.title)}：${ui.esc(t.question)}</span>` +
          `<span class="choice-desc">${done ? "已完成 · 点击追问" : unlocked ? "可执行" : "完成前一项测试后开放"}</span>` +
          `</button>`
        );
        if (done || unlocked) {
          btn.addEventListener("click", () => {
            if (!busy) (done ? followUp(tid) : runTest(tid));
          });
        }
        list.appendChild(btn);
      });
      // R-14 调查点
      const r14done = game.hasEvidence("R-14");
      const r14Btn = ui.el(
        `<button class="btn choice-btn" ${r14done ? "disabled" : ""}>` +
        `<span class="choice-label">${r14done ? "✓ " : ""}调查点：检查07的创建日志</span>` +
        `<span class="choice-desc">${r14done ? "已归档 R-14（00:07:12 记忆种子）" : "来源字段被刻意模糊 · 创建时间 00:07:12"}</span>` +
        `</button>`
      );
      if (!r14done) r14Btn.addEventListener("click", () => { if (!busy) findR14(); });
      list.appendChild(r14Btn);
      menu.appendChild(wrap);
      // 结束审讯入口：四个固定测试全部完成后出现
      if (TEST_ORDER.every((x) => game.getFlag(TEST_FLAGS[x]))) {
        const endBtn = ui.el(
          `<button class="btn btn--primary mt" style="width:100%">结束审讯 · 提交07身份结论</button>`
        );
        endBtn.addEventListener("click", () => { if (!busy) endInterrogation(); });
        menu.appendChild(endBtn);
      }
    };

    // ---------- 自由提问（意图分类 + 模板回答；越权拒绝；辱骂缩短回答）----------
    const form = document.getElementById("l4-free-form");
    const input = document.getElementById("l4-free-input");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q || busy) return;
      busy = true;
      input.value = "";
      try {
        await ui.say("你", q);
        const tpl = classify(q);
        const reply = tpl && typeof tpl.reply === "function" ? tpl.reply(game) : (tpl ? tpl.reply : "该问题与调查无关。");
        // trDelta 每条意图只生效一次（flag 门控，防止"谢谢"无限刷 TR）
        if (tpl && tpl.trDelta) {
          const trKey = "l4_tr_" + SEVEN_DIALOGUE.free.indexOf(tpl);
          if (!game.getFlag(trKey)) {
            game.setFlag(trKey, true);
            game.addVar("TR", tpl.trDelta, "自由提问");
          }
        }
        // TR ≤ -2（持续逼迫后）：07的回答更短、不再主动提示
        const withdrawn = game.getVar("TR") <= -2;
        await ui.say("07", reply, { glitch: withdrawn });
      } finally {
        busy = false;
      }
    });

    renderMenu();

    // 证据查看入口（固定验证项菜单 + R-14 调查点）已首次渲染：
    // 向当前 3D 现场（hub）注入未归档证据的发光热点。
    // 浏览器且 3D 激活时生效；Node/无 3D 环境下 attach 静默返回 false。
    await ExploreBridge.attach({ game, ui, levelId: id, onPick: onExplorePick });
  },
};
