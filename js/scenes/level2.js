// ============================================================
// js/scenes/level2.js — B3 关卡2：消失的27分钟
// 目标：重建白噪事件时间线，发现"周岚23:58实时通话"为预录音。
// 阶段：A 初建时间线 → B 找冲突 → C 分离语音 → D 精确校准。
// 契约依据：ARCHITECTURE.md §4（场景模块契约）、§10（硬性规则）。
// 只 import 数据层 story.js；不 import 引擎、组件或其他场景文件。
// 模块顶层不触碰 DOM（契约 §10.10）；全部交互 DOM 限定在 #screen 内。
// ============================================================
import { TIMELINE_EVENTS, FUTURE_MESSAGES } from "../data/story.js";
// 3D 现场探索桥接（第二波）：模块顶层纯数据，Node 环境全方法静默 no-op
import { ExploreBridge } from "../3d/explore-bridge.js";

const ID = "level2";
const HINT_DELAY = 90000; // 90 秒无进展逐级提示（与 B2 统一规范）

// 粗略排序用事件卡（校准卡不参与排序，仅用于阶段 D 吸附刻度）
const EVENTS = TIMELINE_EVENTS.filter((e) => !e.calibration);
const WINDOW_CARD = TIMELINE_EVENTS.find((e) => e.calibration);

// 白噪窗口（契约 §10.2 红线，任何关卡不得改）
const WINDOW_START = "23:58:30";
const WINDOW_END = "00:25:30";

// 跨午夜时刻比较：00:xx 视为次日（+24h）
function toSec(t) {
  const [h, m, s] = String(t).split(":").map(Number);
  return (h < 12 ? h + 24 : h) * 3600 + (m || 0) * 60 + (s || 0);
}

// 顺序错误时的"自相矛盾推论"规则（before 应早于 after；倒置即矛盾）。
// 规则文案与 plan.md / docs_src 事实基准一致，不含"答错"式反馈。
const ORDER_RULES = [
  { before: "ev-news", after: "ev-panic",
    text: "推论生成：全城恐慌爆发之后，周岚才发布那份引发恐慌的文件。——恐慌不可能先于它的来源。" },
  { before: "ev-panic", after: "ev-hospital",
    text: "推论生成：医院备用能源在恐慌挤兑发生前就已告急。——但告警记录写明诱因是“突发调度负荷激增”。" },
  { before: "ev-hospital", after: "ev-proposal",
    text: "推论生成：穹顶在医院与海堤告急之前，就提出了应对方案。——方案不可能回应尚未发生的危机。" },
  { before: "ev-proposal", after: "ev-exec",
    text: "推论生成：白噪在方案被提出之前就已经执行。——系统不会执行一份不存在的方案。" },
  { before: "ev-b17", after: "ev-exec",
    text: "推论生成：白噪执行完成后，林屿才进入B17。——执行确认必须在B17核心区内完成，这条推论自相矛盾。" },
  { before: "ev-exec", after: "ev-isolation",
    text: "推论生成：穹顶在白噪执行之前，就删除了林屿的身份关联。——隔离是对结果的处置，不能先于结果本身。" },
];
const ORDER_FALLBACK =
  "推论生成：林屿在进入无网络区域后仍完成实时通话。——B17说明页指出：下去了，就是下去了。";

export default {
  id: ID,
  title: "关卡2：消失的27分钟",

  async run(game, ui, art, audio) {
    // ---------- 多人模式统一钩子（必须最先执行，B 组统一规范）----------
    if (game.state.playerCount > 1 && !game.getFlag("mp_seen_" + ID)) {
      game.setFlag("mp_seen_" + ID, true);
      game.setFlag("mpNext", ID);
      game.goto("multiplayer");
      return;
    }

    const sfx = (n) => audio?.sfx?.(n);
    audio?.ambient?.("tense");
    ui.set07Mood("archive");

    // 3D 探索桥接：离开本关场景时清理 attach 会话（一次性 scene 监听；Node 下 no-op）
    const onSceneLeave = (p) => {
      if (p && p.id === ID) return;
      game.off("scene", onSceneLeave);
      ExploreBridge.detach();
    };
    game.on("scene", onSceneLeave);

    // ---------- 通用工具 ----------
    const bumpHints = () =>
      game.setFlag("hintsUsed", (game.getFlag("hintsUsed") || 0) + 1);

    // 等待某个 flag 被置真（阶段出口信号；300ms 轮询）
    const waitFlag = (key) => new Promise((resolve) => {
      const t = setInterval(() => {
        if (game.getFlag(key)) { clearInterval(t); resolve(); }
      }, 300);
    });

    // 防卡提示系统：90s 一级 → 90s 二级 → 90s 自动兜底高亮。
    // 不扣分，只累计 flags.hintsUsed（结算统计用）。
    function armHints(texts, onAuto) {
      let level = 0, timer = null, disposed = false;
      const fire = () => {
        if (disposed) return;
        if (level < texts.length) {
          ui.hint(texts[level]);
          bumpHints();
          level += 1;
          timer = setTimeout(fire, HINT_DELAY);
        } else if (onAuto) {
          bumpHints();
          onAuto();
        }
      };
      timer = setTimeout(fire, HINT_DELAY);
      return {
        reset() {
          if (disposed) return;
          clearTimeout(timer);
          timer = setTimeout(fire, HINT_DELAY);
        },
        dispose() { disposed = true; clearTimeout(timer); },
      };
    }

    // 证据归档 + TI 加分（幂等：已发现则不重复加分）
    function archive(rid, tags, ti, reason) {
      if (game.hasEvidence(rid)) return false;
      game.foundEvidence(rid, tags);
      if (ti) game.addVar("TI", ti, reason);
      ExploreBridge.sync(); // 3D 热点置 done 态（无会话/Node 时静默 no-op）
      return true;
    }

    // 页面骨架：阶段工作区 + .dialogue 容器（ui.say/choice 挂载点）
    function shell(inner) {
      ui.setScreen(
        `<div class="l2">` +
        `<p class="term-line">关卡2 · 消失的27分钟 — 回声协议在线</p>` +
        `<div class="l2-board">${inner}</div>` +
        `<div class="dialogue"></div>` +
        `</div>`
      );
    }

    // ============================================================
    // 开场（仅首次进入）
    // ============================================================
    async function intro() {
      game.checkpoint("l2-intro");
      shell(
        `<div class="center mt mb">` +
        (art?.sceneBackdrop
          ? `<div class="backdrop" style="height:140px">${art.sceneBackdrop("B17")}</div>`
          : "") +
        `<p class="dim small mt">事件窗口：23:41 — 00:31 · 数据完整度 61%</p></div>`
      );
      await ui.say("07", "林屿存在——这一点已经成立。下一个问题是：他消失的那27分钟里，发生了什么。");
      await ui.say("07", "官方记录把那一夜写成“极端天气中的数据故障”。但我这里有七张事件卡，顺序被打乱了。");
      await ui.say("07", "把它们放回真实的时间轴。注意：顺序错误不会有人告诉你“答错”——系统会顺着错误生成一条推论，矛盾要你自己看出来。");
      await ui.choice("准备就绪？", [
        { value: "go", label: "开始重建时间线", tone: "normal" },
      ]);
    }

    // ============================================================
    // 阶段 A：初建时间线（粗略排序；顺序错误生成自相矛盾推论）
    // ============================================================
    async function phaseA() {
      game.checkpoint("l2-a");
      game.setFlag("l2_stage", "a");

      // 卡池顺序持久化：刷新后仍是同一副"打乱的牌"
      let pool = game.getFlag("l2a_pool");
      if (!Array.isArray(pool) || pool.length !== EVENTS.length) {
        pool = EVENTS.map((e) => e.id);
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        game.setFlag("l2a_pool", pool);
      }
      let slots = game.getFlag("l2a_slots");
      if (!Array.isArray(slots) || slots.length !== EVENTS.length) {
        slots = Array(EVENTS.length).fill(null);
      }
      const evById = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
      const correctOrder = [...EVENTS]
        .sort((a, b) => toSec(a.time) - toSec(b.time))
        .map((e) => e.id);
      let selected = null; // 点击替代方案：当前选中的卡

      const hints = armHints(
        [
          "试着找出“哪件事让其他事情发生”——恐慌不会先于它的来源。",
          "新闻发布是最早的锚点；林屿进入B17必须早于白噪执行。",
        ],
        () => {
          // 兜底高亮：短暂在每个空槽位显示正确候选事件（不扣分）
          ui.toast("系统已临时标出各槽位的候选事件。", "system");
          document.querySelectorAll(".tl-slot").forEach((slotEl, i) => {
            const ev = evById[correctOrder[i]];
            if (ev && !slotEl.querySelector(".tl-card")) {
              slotEl.textContent = "候选：" + ev.label;
              slotEl.style.borderColor = "var(--c-human)";
            }
          });
          setTimeout(() => { if (!game.getFlag("l2a_done")) render(); }, 8000);
        }
      );

      function cardHtml(id, placed) {
        const ev = evById[id];
        const showTime = !!game.getFlag("l2a_done"); // 排序确认后才揭示时刻
        return (
          `<div class="tl-card${placed ? " is-placed" : ""}${selected === id ? " is-selected" : ""}" ` +
          `draggable="true" data-card="${id}" role="button" tabindex="0">` +
          `<span class="tl-time">${showTime ? ui.esc(ev.time) : "时间未知"}</span>` +
          `${ui.esc(ev.label)}<div class="dim small">${ui.esc(ev.desc)}</div></div>`
        );
      }

      function render() {
        const placed = game.getFlag("l2a_done");
        const poolIds = pool.filter((id) => !slots.includes(id));
        shell(
          `<p class="dim small">把七张事件卡按发生的先后放入槽位（点选卡片再点槽位，或直接拖放；点已放置的卡可收回）。</p>` +
          `<div class="tl-board">` +
          `<div class="tl-scale"><span>23:41</span><span>…</span><span>00:31</span></div>` +
          `<div class="tl-track" id="l2-slots">` +
          slots.map((id, i) =>
            `<div class="tl-slot" data-slot="${i}">${id ? cardHtml(id, true) : `第${i + 1}顺位`}</div>`
          ).join("") +
          `</div></div>` +
          `<div class="tl-board"><p class="dim small">待放置</p>` +
          `<div class="tl-track" id="l2-pool">` +
          (poolIds.length
            ? poolIds.map((id) => cardHtml(id, false)).join("")
            : `<span class="dim small">全部已放置</span>`) +
          `</div></div>` +
          `<div id="l2-deduction"></div>` +
          (placed ? "" :
            `<div class="mt"><button class="btn btn--primary" id="l2a-confirm" ` +
            `${slots.every(Boolean) ? "" : "disabled"}>确认当前顺序</button></div>`)
        );
        bind();
      }

      function persist() { game.setFlag("l2a_slots", [...slots]); }

      function place(cardId, slotIdx) {
        if (game.getFlag("l2a_done")) return;
        const from = slots.indexOf(cardId);
        if (from >= 0) slots[from] = null;
        slots[slotIdx] = cardId; // 槽位已占用时，原卡自动回池
        selected = null;
        persist();
        hints.reset();
        sfx("connect");
        render();
      }

      function unplace(cardId) {
        if (game.getFlag("l2a_done")) return;
        const i = slots.indexOf(cardId);
        if (i >= 0) {
          slots[i] = null;
          persist();
          hints.reset();
          sfx("beep");
          render();
        }
      }

      function bind() {
        const root = ui.screenEl;
        root.querySelectorAll(".tl-card").forEach((el) => {
          const id = el.dataset.card;
          el.addEventListener("click", () => {
            if (game.getFlag("l2a_done")) return;
            if (slots.includes(id)) { unplace(id); return; }
            selected = selected === id ? null : id;
            sfx("beep");
            render();
          });
          el.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); }
          });
          el.addEventListener("dragstart", (e) => {
            e.dataTransfer.setData("text/plain", id);
          });
        });
        root.querySelectorAll(".tl-slot").forEach((slotEl) => {
          const i = Number(slotEl.dataset.slot);
          slotEl.addEventListener("click", () => { if (selected) place(selected, i); });
          slotEl.addEventListener("dragover", (e) => {
            e.preventDefault();
            slotEl.classList.add("is-over");
          });
          slotEl.addEventListener("dragleave", () => slotEl.classList.remove("is-over"));
          slotEl.addEventListener("drop", (e) => {
            e.preventDefault();
            slotEl.classList.remove("is-over");
            const id = e.dataTransfer.getData("text/plain");
            if (id) place(id, i);
          });
        });
        const poolEl = root.querySelector("#l2-pool");
        poolEl.addEventListener("dragover", (e) => e.preventDefault());
        poolEl.addEventListener("drop", (e) => {
          e.preventDefault();
          unplace(e.dataTransfer.getData("text/plain"));
        });
        const btn = root.querySelector("#l2a-confirm");
        if (btn) btn.addEventListener("click", evaluate);
      }

      function evaluate() {
        if (game.getFlag("l2a_done")) return;
        hints.reset();
        const idx = (id) => slots.indexOf(id);
        const isOk = slots.every((id, i) => id === correctOrder[i]);
        if (isOk) {
          hints.dispose();
          sfx("connect");
          game.setFlag("l2a_done", true); // 出口信号
          return;
        }
        // 顺序错误：不显示"答错"，生成一条自相矛盾的推论让玩家发现（契约 §5.3 错误设计）
        const rule = ORDER_RULES.find((r) => idx(r.before) > idx(r.after));
        sfx("glitch");
        ui.fxGlitch(1);
        const ded = ui.screenEl.querySelector("#l2-deduction");
        if (ded) {
          ded.innerHTML =
            `<div class="link-msg link-msg--bad">${ui.esc(rule ? rule.text : ORDER_FALLBACK)}</div>` +
            `<p class="dim small">系统按当前顺序推演了这条结论。找出它的矛盾，然后调整卡片。</p>`;
        }
      }

      async function afterSuccess() {
        render(); // 揭示每张卡的真实时刻
        await ui.say("07", "顺序成立。23:41的发布是引线——恐慌、能源告急、进入B17、方案、执行，每一步都踩在前一步上。");
        await ui.say("07", "但这只是粗略顺序。在钉上精确刻度之前，先处理一条对不上的证词。");
        await ui.choice("下一步", [
          { value: "go", label: "比对周岚的证词", tone: "normal" },
        ]);
      }

      render();
      if (!game.getFlag("l2a_done")) await waitFlag("l2a_done");
      hints.dispose();
      await afterSuccess();
    }

    // ============================================================
    // 阶段 B：找冲突（周岚证词 23:58 ⇄ R-03/R-10 的 23:55 物理隔离）
    // ============================================================
    // revisit=true：已通关重进的「回到阶段B」模式——不改写 l2_stage/checkpoint，
    // 出口改为「返回枢纽」按钮（l2_revisit_exit），R-06/R-07/R-08 芯片仍可点击
    // （archive 幂等，hasEvidence 防护，TI 不重复获得）。
    async function phaseB(opts = {}) {
      const revisit = !!opts.revisit;
      if (!revisit) {
        game.checkpoint("l2-b");
        game.setFlag("l2_stage", "b");
      }

      const RECORDS = [
        { key: "zhou", title: "周岚证词 · 23:58", cls: "chip--future",
          body: "“我还在和林屿通话。他说他在外面，信号不好，让我别挂。”" },
        { key: "r03", title: "R-03 · B17门禁磨损", cls: "chip--system",
          body: "LY-0719 于 23:55 开启B17核心区。机械锁磨损与离线维护记录一致。" },
        { key: "r10", title: "R-10 · B17设施说明残页", cls: "chip--system",
          body: "核心区物理隔离：进入后民用通讯链路中断，仅保留内部应急有线频道。" },
      ];
      const archived = () => game.hasEvidence("R-09") && game.hasEvidence("R-10");
      let picked = [];
      let conflictShown = false;

      const hints = armHints(
        [
          "对比“人说过什么”和“机器记录了什么”——找到时间上对不上的那一对。",
          "周岚的证词与B17的门禁记录，指向同一分钟的两侧。",
        ],
        () => {
          ui.toast("系统已高亮互相矛盾的两条记录。", "system");
          document.querySelectorAll(".l2-rec").forEach((el) => {
            if (["zhou", "r03"].includes(el.dataset.key)) {
              el.style.outline = "2px solid var(--c-future)";
              el.style.outlineOffset = "2px";
            }
          });
        }
      );

      function nextButton() {
        return `<button class="btn btn--primary" id="l2b-go">分离这段录音的音轨</button>`;
      }

      function render() {
        shell(
          `<p class="dim small">点选两条记录进行比对，找出互相矛盾的那一对。</p>` +
          `<div class="l2-records">` +
          RECORDS.map((r) =>
            `<div class="l2-rec tl-card${picked.includes(r.key) ? " is-selected" : ""}" data-key="${r.key}" role="button" tabindex="0">` +
            `<span class="chip ${r.cls}">${ui.esc(r.title)}</span>` +
            `<p class="small" style="margin:8px 0 0">${ui.esc(r.body)}</p></div>`
          ).join("") +
          `</div>` +
          `<div id="l2-conflict" class="mt">` +
          (archived()
            ? ""
            : conflictShown
              ? `<button class="tl-conflict" id="l2-conflict-btn">` +
                `23:55 进入无网络区 ⇄ 23:58 实时通话 — 时间冲突，点击查看</button>`
              : "") +
          `</div>` +
          `<hr class="hr"><p class="dim small">背景调查（可选）：R-07 归档后可在枢纽解锁支线空间「儿童手术室」。</p>` +
          `<div class="scan-channel">` +
          `<button class="chip" id="l2-r06">R-06 · 周岚新闻发布记录</button>` +
          // 未归档时呼吸脉冲高亮（复用 mt-pulse 关键帧）：R-07/R-08 非强制流程，
          // 玩家容易直接跳过导致支线空间永久锁死（实测无 R-07 时医院门永远 locked）
          `<button class="chip" id="l2-r07"` +
          (game.hasEvidence("R-07") ? "" : ` style="animation:mt-pulse 2s ease-in-out infinite"`) +
          `>R-07 · 医院能源告警</button>` +
          `<button class="chip" id="l2-r08"` +
          (game.hasEvidence("R-08") ? "" : ` style="animation:mt-pulse 2s ease-in-out infinite"`) +
          `>R-08 · 海堤维护日志</button>` +
          `</div>` +
          `<div class="mt" id="l2b-next">${archived() ? nextButton() : ""}</div>` +
          (revisit
            ? `<div class="mt"><button class="btn btn--ghost" id="l2-revisit-exit">离开本幕 · 返回枢纽</button></div>`
            : "")
        );
        bind();
        attachExplore(); // 重渲染后幂等 attach（引擎按热点 id 去重，toast 有 flag 门控）
      }

      // 3D 现场探索（第二波）：阶段 B 证据可发现阶段开始后，
      // 把本幕未归档证据（R-06~R-10）注入 command 环境的发光遗物热点。
      // onPick 复用与点击对应证据按钮完全相同的函数：
      //   R-06 → openR06（#l2-r06）；R-07/R-08 → openBackground（#l2-r07/#l2-r08）；
      //   R-09/R-10 → onConflictClick（#l2-conflict-btn，仅冲突揭示后按钮才存在，故同步门控）。
      function attachExplore() {
        return ExploreBridge.attach({
          game,
          ui,
          levelId: ID,
          onPick: (rid) => {
            if (rid === "R-06") return openR06();
            if (rid === "R-07") return openBackground("R-07", ["灾害压力", "医院", "时间锚点23:51"]);
            if (rid === "R-08") return openBackground("R-08", ["灾害压力", "海堤", "伤亡预估"]);
            if ((rid === "R-09" || rid === "R-10") && conflictShown && !archived()) {
              return onConflictClick();
            }
            return undefined;
          },
        });
      }

      async function openBackground(rid, tags) {
        hints.reset();
        if (archive(rid, tags, 3, "调查灾害压力背景")) {
          game.setFlag("restored_" + rid, true);
          sfx("paper");
        }
        await ui.showEvidence(rid);
      }

      // R-06 发现入口（幂等：archive 内部 hasEvidence 防护，TI+3 只加一次）
      async function openR06() {
        hints.reset();
        if (archive("R-06", ["时间锚点23:41", "周岚", "共识修正", "恐慌起点"], 3, "发现周岚新闻发布记录")) {
          game.setFlag("restored_R-06", true);
          sfx("paper");
        }
        await ui.showEvidence("R-06");
      }

      function bind() {
        const root = ui.screenEl;
        root.querySelectorAll(".l2-rec").forEach((el) => {
          el.addEventListener("click", async () => {
            if (archived() || conflictShown) return;
            hints.reset();
            const key = el.dataset.key;
            if (picked.includes(key)) picked = picked.filter((k) => k !== key);
            else { picked.push(key); if (picked.length > 2) picked.shift(); }
            sfx("beep");
            if (picked.length === 2) {
              const valid = picked.includes("zhou") &&
                (picked.includes("r03") || picked.includes("r10"));
              if (valid) {
                conflictShown = true;
                sfx("glitch");
                ui.fxGlitch(1);
              } else {
                picked = [];
                render();
                await ui.say("07", "这两条记录之间没有直接矛盾。矛盾一定跨过同一个时刻——再找。");
                return;
              }
            }
            render();
          });
          el.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el.click(); }
          });
        });
        const cbtn = root.querySelector("#l2-conflict-btn");
        if (cbtn) cbtn.addEventListener("click", onConflictClick);
        root.querySelector("#l2-r06").addEventListener("click", openR06);
        root.querySelector("#l2-r07").addEventListener("click", () =>
          openBackground("R-07", ["灾害压力", "医院", "时间锚点23:51"]));
        root.querySelector("#l2-r08").addEventListener("click", () =>
          openBackground("R-08", ["灾害压力", "海堤", "伤亡预估"]));
        const go = root.querySelector("#l2b-go");
        if (go) go.addEventListener("click", () => game.setFlag("l2b_done", true));
        const exitBtn = root.querySelector("#l2-revisit-exit");
        if (exitBtn) exitBtn.addEventListener("click", () =>
          game.setFlag("l2_revisit_exit", true));
      }

      async function onConflictClick() {
        hints.reset();
        hints.dispose();
        archive("R-09", ["语音", "证词冲突"], 5, "发现周岚证词冲突");
        archive("R-10", ["物理隔离", "交叉验证"], 5, "交叉验证B17无网络区");
        sfx("glitch");
        render();
        await ui.say("07", "23:55之后，B17核心区没有任何对外通讯链路。23:58的“实时通话”，在物理上不成立。");
        await ui.say("07", "但这段录音文件是真实的。那就只剩一个解释——它不是在23:58录的。");
        const next = ui.screenEl.querySelector("#l2b-next");
        if (next && !next.querySelector("button")) {
          next.innerHTML = nextButton();
          next.querySelector("#l2b-go").addEventListener("click", () =>
            game.setFlag("l2b_done", true));
        }
      }

      render();
      await attachExplore(); // 阶段 B UI 首次呈现后注入 3D 探索热点（3D 未激活时返回 false，自动回退经典流程）
      if (revisit) {
        await waitFlag("l2_revisit_exit"); // 重进补查：出口为「返回枢纽」按钮
      } else {
        if (!archived()) await waitFlag("l2b_done"); // 正常路径：点冲突→归档→点继续
        else if (!game.getFlag("l2b_done")) await waitFlag("l2b_done"); // 重入：直接点继续
      }
      hints.dispose();
    }

    // ============================================================
    // 阶段 C：分离语音（双轨滑杆 + 波形热点 → 预录音反转）
    // ============================================================
    async function phaseC() {
      game.checkpoint("l2-c");
      game.setFlag("l2_stage", "c");
      let bg = game.getFlag("l2c_bg") ?? 10;
      let marks = game.getFlag("l2c_marks") || [];
      let completing = false;

      // 波形：两段完全相同的高度序列（视觉呼应"报站重复"）
      const pat = [10, 22, 34, 18, 40, 26, 12, 30];
      const barH = (i) => {
        if (i >= 13 && i <= 20) return 14 + pat[i - 13];
        if (i >= 46 && i <= 53) return 14 + pat[i - 46];
        return 8 + ((i * 37) % 23);
      };
      const bars = Array.from({ length: 72 }, (_, i) =>
        `<rect x="${i * 5}" y="${56 - barH(i)}" width="3" height="${barH(i)}" rx="1" ` +
        `fill="${(i >= 13 && i <= 20) || (i >= 46 && i <= 53) ? "#8b7fd4" : "#4a3f6e"}"/>`).join("");
      // 热点与波形段位置对应（百分比）
      const HOTSPOTS = [
        { id: "hsA", left: (13 * 5) / 360 * 100, width: (8 * 5) / 360 * 100 },
        { id: "hsB", left: (46 * 5) / 360 * 100, width: (8 * 5) / 360 * 100 },
      ];

      const hints = armHints(
        [
          "两段背景是否完全相同？把背景声轨推大，再听环境。",
          "注意波形里两段形状一致的区域——大约在前四分之一与后三分之一处。",
        ],
        () => {
          // 兜底：系统自动叠加两处相似波形并标记（不扣分）
          bg = 70;
          game.setFlag("l2c_bg", bg);
          HOTSPOTS.forEach((h) => { if (!marks.includes(h.id)) marks.push(h.id); });
          game.setFlag("l2c_marks", [...marks]);
          ui.toast("系统已自动叠加两处相似波形。", "system");
          if (!completing) complete();
        }
      );

      function hotspotHtml(h) {
        const marked = marks.includes(h.id);
        const separated = bg >= 60;
        return (
          `<button class="wave-hotspot${marked ? " is-marked" : ""}" data-hs="${h.id}" ` +
          `data-tag="${marked ? "下一站，临江路" : "报站？"}" aria-label="波形可疑区" ` +
          `style="left:${h.left}%;width:${h.width}%;top:6px;bottom:6px;` +
          `opacity:${separated || marked ? 1 : 0.35}"></button>`
        );
      }

      function statusText() {
        const separated = bg >= 60;
        return (separated
          ? "背景声已分离：环境音轨可辨。点击波形中的可疑区域进行标记。"
          : "背景声太低，环境音埋在噪声里。") + ` 已标记 ${marks.length}/2`;
      }

      function render() {
        shell(
          `<p class="dim small">R-09 · 周岚“实时通话”录音。调节双轨比例，标记背景中完全相同的两处声音。</p>` +
          (art?.relicVisual ? `<div class="evi-visual">${art.relicVisual("R-09")}</div>` : "") +
          `<div class="fader"><div class="fader-label"><span>人声轨（周岚）</span>` +
          `<output id="l2-out-voice">${100 - bg}%</output></div>` +
          `<input type="range" id="l2-fvoice" min="0" max="100" value="${100 - bg}" aria-label="人声轨音量"></div>` +
          `<div class="fader fader--warm"><div class="fader-label"><span>背景声轨（环境）</span>` +
          `<output id="l2-out-bg">${bg}%</output></div>` +
          `<input type="range" id="l2-fbg" min="0" max="100" value="${bg}" aria-label="背景声轨音量"></div>` +
          `<div class="wave" id="l2-wave">` +
          `<svg viewBox="0 0 360 60" width="360" height="60" role="img" aria-label="录音波形">${bars}</svg>` +
          HOTSPOTS.map(hotspotHtml).join("") +
          `</div>` +
          `<p class="dim small" id="l2-cstatus">${statusText()}</p>` +
          `<div class="mt" id="l2c-next"></div>`
        );
        bind();
        if (game.getFlag("l2c_done")) showNextButton();
      }

      // 滑杆拖动中只做局部 DOM 更新，不重渲染（避免拖拽被重建元素打断）
      function syncFaders(fromVoice) {
        const root = ui.screenEl;
        const fbg = root.querySelector("#l2-fbg");
        const fvoice = root.querySelector("#l2-fvoice");
        if (fromVoice) fbg.value = String(bg);
        else fvoice.value = String(100 - bg);
        root.querySelector("#l2-out-bg").textContent = bg + "%";
        root.querySelector("#l2-out-voice").textContent = (100 - bg) + "%";
        const separated = bg >= 60;
        root.querySelectorAll(".wave-hotspot").forEach((el) => {
          if (!el.classList.contains("is-marked")) el.style.opacity = separated ? "1" : "0.35";
        });
        const st = root.querySelector("#l2-cstatus");
        if (st) st.textContent = statusText();
      }

      function bind() {
        const root = ui.screenEl;
        root.querySelector("#l2-fbg").addEventListener("input", (e) => {
          bg = Number(e.target.value);
          game.setFlag("l2c_bg", bg);
          hints.reset();
          syncFaders(false);
        });
        root.querySelector("#l2-fvoice").addEventListener("input", (e) => {
          bg = 100 - Number(e.target.value);
          game.setFlag("l2c_bg", bg);
          hints.reset();
          syncFaders(true);
        });
        root.querySelectorAll(".wave-hotspot").forEach((el) => {
          el.addEventListener("click", async () => {
            if (completing || marks.includes(el.dataset.hs)) return;
            hints.reset();
            if (bg < 60) {
              ui.toast("背景声太低——这段环境音听不清。先推大背景声轨。", "system");
              return;
            }
            marks.push(el.dataset.hs);
            game.setFlag("l2c_marks", [...marks]);
            el.classList.add("is-marked");
            el.dataset.tag = "下一站，临江路";
            sfx("connect");
            const st = ui.screenEl.querySelector("#l2-cstatus");
            if (st) st.textContent = statusText();
            if (marks.length >= 2) await complete();
          });
        });
      }

      function showNextButton() {
        const next = ui.screenEl.querySelector("#l2c-next");
        if (next && !next.querySelector("button")) {
          next.innerHTML = `<button class="btn btn--primary" id="l2c-go">把时间钉到刻度上</button>`;
          next.querySelector("#l2c-go").addEventListener("click", () =>
            game.setFlag("l2c_exit", true));
        }
      }

      async function complete() {
        if (completing) return;
        completing = true;
        hints.dispose();
        if (!game.getFlag("l2c_done")) {
          game.setFlag("l2c_done", true);
          game.setFlag("restored_R-09", true);
          // TI 一次性防护：通关后「从头重玩」不重复加分（l2_ti_c 不在重置清单内）
          if (!game.getFlag("l2_ti_c")) {
            game.setFlag("l2_ti_c", true);
            game.addVar("TI", 10, "证实周岚“通话”为预录音");
          }
        }
        sfx("warm");
        ui.set07Mood("glitch");
        await ui.say("07", "两处报站：间隔、杂音，甚至远处一声咳嗽——完全一致。");
        await ui.say("07", "实时环境不会精确重复自己。这段“通话”录制于23:32，是一段预录音。");
        await ui.say("07", "林屿早就预料到周岚会公开资料，也预料到自己可能回不来。");
        ui.set07Mood("archive");
        // 未来反馈：周岚消息从指责转为请求，发送者由「未知」变为「Z.L.」（story.js warn3）
        const m = FUTURE_MESSAGES.warn3;
        await ui.futureMsg(m.id, m.sender, m.text);
        await ui.sysMsg("通讯面板已更新：来信者身份由「未知发送者」转为「Z.L.」。");
        showNextButton();
      }

      render();
      await waitFlag("l2c_exit");
      hints.dispose();
    }

    // ============================================================
    // 阶段 D：精确校准（校准卡吸附刻度 → 白噪窗口确认，写入 state.timeline）
    // ============================================================
    async function phaseD() {
      game.checkpoint("l2-d");
      game.setFlag("l2_stage", "d");
      let picked = false;

      const SLOTS = [
        { t: "23:55:00", ok: false,
          why: "该位置是林屿进入B17的时刻。写入冻结发生在他进入核心区之后——冻结必须先生效，他才可能在内部完成确认。" },
        { t: WINDOW_START, ok: true, why: "" },
        { t: "00:00:10", ok: false,
          why: "该位置是执行确认的时刻。窗口必须在确认之前开始冻结，否则27分钟无法被完整回滚。" },
      ];
      const snapped = () => !!game.getFlag("l2d_snapped") || !!game.getFlag("l2d_done");

      const hints = armHints(
        [
          "校准卡需要一个“冻结开始”的时刻——晚于进入B17，早于执行确认。",
          "锚点：新闻23:41、医院23:51、门禁23:55。窗口在它们之后、00:00:10之前。",
        ],
        () => {
          ui.toast("系统已高亮窗口起点候选位。", "system");
          const el = document.querySelector(`[data-dslot="${WINDOW_START}"]`);
          if (el) {
            el.style.borderColor = "var(--c-human)";
            el.style.boxShadow = "0 0 0 1px var(--c-human)";
          }
        }
      );

      function render() {
        shell(
          `<p class="dim small">三个锚点已确认：</p>` +
          `<div class="scan-channel">` +
          `<span class="chip chip--system">新闻发布 23:41</span>` +
          `<span class="chip chip--system">医院告急 23:51</span>` +
          `<span class="chip chip--system">B17门禁 23:55</span>` +
          `</div>` +
          `<div class="tl-board"><div class="tl-scale">` +
          `<span>23:55</span><span>${WINDOW_START}</span><span>00:00:10</span><span>${WINDOW_END}</span></div>` +
          `<div class="tl-track">` +
          SLOTS.map((s) =>
            `<div class="tl-slot" data-dslot="${s.t}" style="flex-basis:130px">` +
            (snapped() && s.ok
              ? `<div class="tl-card is-placed"><span class="tl-time">${WINDOW_START}</span>${ui.esc(WINDOW_CARD.label)}</div>`
              : `<span class="mono">${s.t}</span>`) +
            `</div>`).join("") +
          `</div></div>` +
          (snapped() ? "" :
            `<div class="tl-board"><p class="dim small">校准卡（点选后点刻度槽位，或拖放）：</p>` +
            `<div class="tl-track"><div class="tl-card${picked ? " is-selected" : ""}" id="l2-wcard" ` +
            `role="button" tabindex="0" style="flex-basis:150px"><span class="tl-time">校准卡</span>` +
            `${ui.esc(WINDOW_CARD.label)}<div class="dim small">${ui.esc(WINDOW_CARD.desc)}</div></div></div></div>`) +
          `<div id="l2-dfb"></div><div class="mt" id="l2d-next"></div>`
        );
        bind();
        if (snapped() && !game.getFlag("l2d_done")) showConfirm();
      }

      function bind() {
        const root = ui.screenEl;
        const card = root.querySelector("#l2-wcard");
        if (card) {
          card.addEventListener("click", () => { picked = !picked; sfx("beep"); render(); });
          card.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); card.click(); }
          });
          card.addEventListener("dragstart", (e) =>
            e.dataTransfer.setData("text/plain", "window"));
        }
        root.querySelectorAll("[data-dslot]").forEach((slotEl) => {
          const t = slotEl.dataset.dslot;
          const choose = () => {
            if (snapped()) return;
            hints.reset();
            const slot = SLOTS.find((s) => s.t === t);
            const fb = root.querySelector("#l2-dfb");
            if (slot.ok) {
              hints.dispose();
              sfx("connect");
              game.setFlag("l2d_snapped", true);
              picked = false;
              render();
            } else {
              sfx("glitch");
              if (fb) fb.innerHTML =
                `<div class="link-msg link-msg--bad">${ui.esc(slot.why)}</div>`;
            }
          };
          slotEl.addEventListener("click", () => { if (picked) choose(); });
          slotEl.addEventListener("dragover", (e) => {
            e.preventDefault();
            slotEl.classList.add("is-over");
          });
          slotEl.addEventListener("dragleave", () => slotEl.classList.remove("is-over"));
          slotEl.addEventListener("drop", (e) => {
            e.preventDefault();
            slotEl.classList.remove("is-over");
            if (e.dataTransfer.getData("text/plain") === "window") choose();
          });
        });
      }

      function showConfirm() {
        const fb = ui.screenEl.querySelector("#l2-dfb");
        if (fb) fb.innerHTML =
          `<div class="link-msg link-msg--ok">窗口起点吸附：${WINDOW_START}。窗口长度 27 分钟 → 结束 ${WINDOW_END}。</div>`;
        const next = ui.screenEl.querySelector("#l2d-next");
        if (next && !next.querySelector("button")) {
          next.innerHTML =
            `<button class="btn btn--primary" id="l2d-confirm">确认白噪窗口：${WINDOW_START} — ${WINDOW_END}</button>`;
          const cfmBtn = next.querySelector("#l2d-confirm");
          cfmBtn.addEventListener("click", () => {
            cfmBtn.disabled = true; // 立即禁用，防双击重复 finalize
            finalize();
          });
        }
      }

      async function finalize() {
        if (!game.getFlag("l2d_done")) {
          // 写入玩家确认的时间线（dock「时间线」面板读取 state.timeline）
          const entries = TIMELINE_EVENTS.map((ev) => ({ id: ev.id, time: ev.time, label: ev.label }));
          entries.push({ id: "ev-window-end", time: WINDOW_END, label: "白噪窗口结束，记忆写入恢复" });
          entries.sort((a, b) => toSec(a.time) - toSec(b.time));
          game.state.timeline = entries;
          // TI 一次性防护：通关后「从头重玩」不重复加分（l2_ti_d 不在重置清单内）
          if (!game.getFlag("l2_ti_d")) {
            game.setFlag("l2_ti_d", true);
            game.addVar("TI", 5, "确认白噪窗口");
          }
          game.setFlag("l2d_done", true);
        }
        game.setFlag("l2_stage", "done");
        game.checkpoint("l2-done");
        sfx("warm");
        ui.dockSet("timeline");
        await ui.say("07", `${WINDOW_START}，全城记忆写入冻结。${WINDOW_END}，恢复。27分钟，620余万人。`);
        await ui.say("07", "时间线成立了。他知道自己可能回不来——所以他提前录好了那段话。");
        await ui.say("07", "下一个问题只有一个：是谁按下了执行。");
        await ui.choice("时间线已归档", [
          { value: "go", label: "前往关卡3：谁删除了记忆", tone: "normal" },
        ]);
        game.setFlag("l2_left", true); // 出口信号：由主流程统一 goto
      }

      render();
      await waitFlag("l2_left");
      hints.dispose();
    }

    // ============================================================
    // 主流程：按 flags/checkpoint 跳过已完成段落（支持刷新重入）
    // ============================================================
    // ---------- 已通关重进（枢纽 done 态传送门）----------
    // 修复前：l2_stage==="done" 时直接落入末尾 goto("level3")，被引擎 3D
    // 重定向钩子弹回 world3d——表现为「第二幕通关后无法重新进入」，
    // 错过 R-07 的玩家永远无法解锁支线「儿童手术室」。
    if (game.getFlag("l2_stage") === "done" && game.state.scene === ID) {
      shell(`<p class="dim small">第二幕时间线已归档：白噪窗口 23:58:30 — 00:25:30。</p>`);
      const act = await ui.choice("第二幕「消失的27分钟」已通关。重进这条时间线——", [
        { value: "b", label: "回到阶段 B · 背景调查",
          desc: "补查 R-06 / R-07 / R-08 芯片；R-07 归档后可在枢纽解锁支线「儿童手术室」", tone: "human" },
        { value: "replay", label: "从头重玩本幕",
          desc: "重置本幕进度，重走四个阶段；已归档证据与变量不重复获得" },
        { value: "next", label: "前往第三幕：谁删除了记忆",
          desc: "不重进，继续推进主线" },
      ]);
      if (act === "b") {
        await phaseB({ revisit: true });
        game.setFlag("l2_revisit_exit", false);
        await game.goto("world3d");
        return;
      }
      if (act === "next") {
        game.goto("level3");
        return;
      }
      // replay：清掉本幕进度旗标（保留证据与 l2_ti_c/l2_ti_d 一次性奖励旗标，
      // 重玩不重复加 TI；R-07 等背景证据已归档者由 archive 幂等防护）
      ["l2_stage", "l2a_pool", "l2a_slots", "l2a_done", "l2b_done",
       "l2c_bg", "l2c_marks", "l2c_done", "l2c_exit",
       "l2d_snapped", "l2d_done", "l2_left", "l2_revisit_exit",
      ].forEach((k) => { delete game.state.flags[k]; });
      game.save();
    }

    let stage = game.getFlag("l2_stage");
    if (!stage) {
      await intro();
      stage = "a";
    }

    if (stage === "a") await phaseA();
    if ((stage === "a" || stage === "b") && !game.getFlag("l2b_done")) await phaseB();
    if (game.getFlag("l2b_done") && !game.getFlag("l2c_done")) await phaseC();
    else if (stage === "c" && !game.getFlag("l2c_done")) await phaseC();
    if (game.getFlag("l2c_done") && game.getFlag("l2_stage") !== "done") await phaseD();
    else if (stage === "d" && game.getFlag("l2_stage") !== "done") await phaseD();

    // 全部完成：统一出口，只 goto 一次
    if (game.getFlag("l2_stage") === "done" && game.state.scene === ID) {
      game.goto("level3");
    }
  },
};
