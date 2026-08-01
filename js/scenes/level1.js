// ============================================================
// js/scenes/level1.js — 关卡1：一个不存在的人（存在链）
// 负责人：B2_关卡1存在链开发
// 依据：ARCHITECTURE.md §4（场景契约）/ plan.md 事实基准 / 策划文档 §5.2
//
// 本关目标：用 ≥3 份独立证据（必含影像 R-01 + 系统外证据 R-03/R-04）
// 建立"存在链"，创建"林屿"档案，随后触发未来警告 warn1 与 R-02 文件变异。
//
// 只使用契约接口：Game / UI / Art / Audio / story.js 数据。
// 不 import 其他场景文件；模块顶层不触碰 DOM。
// ============================================================
import { RELICS, FUTURE_MESSAGES } from "../data/story.js";
import { ExploreBridge } from "../3d/explore-bridge.js";

const RELIC_IDS = ["R-01", "R-02", "R-03", "R-04"];

// 通关条件所需标签（契约：foundEvidence(rid, tags)）
const RELIC_TAGS = {
  "R-01": ["人物", "影像"],
  "R-02": ["习惯", "记录"],
  "R-03": ["物理", "权限"],
  "R-04": ["笔迹", "疑问"],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: "level1",
  title: "关卡1：一个不存在的人",

  async run(game, ui, art, audio) {
    // ---------- 多人模式统一钩子（必须最先执行）----------
    if (game.state.playerCount > 1 && !game.getFlag("mp_seen_level1")) {
      game.setFlag("mp_seen_level1", true);
      game.setFlag("mpNext", "level1");
      game.goto("multiplayer");
      return;
    }

    ui.set07Mood("archive");
    audio?.ambient?.("terminal");

    // ---------- 3D 探索桥接：离开本场景时清理 session（一次性监听）----------
    const onSceneLeave = ({ id } = {}) => {
      if (id === "level1") return;
      game.off("scene", onSceneLeave);
      ExploreBridge.detach();
    };
    game.on("scene", onSceneLeave);

    const esc = ui.esc.bind(ui);

    // ---------- 提示系统（90秒无进展→一级→二级→自动兜底高亮；不扣分，仅计数）----------
    let hintCtx = null; // { hints: string[], auto: () => void }
    let lastProgress = Date.now();
    let hintStage = 0;
    const poke = () => { lastProgress = Date.now(); hintStage = 0; };
    const hintTimer = setInterval(() => {
      if (Date.now() - lastProgress < 90000) return;
      if (!hintCtx) { lastProgress = Date.now(); return; }
      game.setFlag("hintsUsed", (game.getFlag("hintsUsed") || 0) + 1);
      if (hintStage < hintCtx.hints.length) {
        ui.hint(hintCtx.hints[hintStage]);
        hintStage += 1;
      } else {
        ui.hint("已为你标出下一步。");
        if (hintCtx.auto) hintCtx.auto();
        poke();
      }
    }, 5000);

    const flicker = (sel) => {
      const el = ui.screenEl.querySelector(sel);
      if (el) el.classList.add("flicker");
    };

    // ---------- 证据归档（幂等，首次 TI+5）----------
    const found = (rid) => {
      if (game.hasEvidence(rid)) return false;
      game.foundEvidence(rid, RELIC_TAGS[rid]);
      game.setFlag("restored_" + rid, true); // 档案卡展示修复后内容
      game.addVar("TI", 5, `${rid} 归档`);
      poke();
      ExploreBridge.sync(); // 3D 现场对应热点置为 done 态
      return true;
    };

    // ---------- 通关条件判定 ----------
    const foundIds = () => RELIC_IDS.filter((r) => game.hasEvidence(r));
    const conditionMet = () =>
      foundIds().length >= 3 &&
      game.hasEvidence("R-01") &&
      (game.hasEvidence("R-03") || game.hasEvidence("R-04"));

    // ---------- 3D 探索入口：onPick 与工作台按钮走完全相同的查看函数 ----------
    const onExplorePick = (rid) => {
      if (game.hasEvidence(rid)) return; // 已归档证据不再重开（同工作台 disabled 行为）
      poke();
      if (rid === "R-01") viewR01();
      else if (rid === "R-02") viewR02();
      else if (rid === "R-03") viewR03();
      else if (rid === "R-04") viewR04();
    };
    const attachExplore = () =>
      ExploreBridge.attach({ game, ui, levelId: "level1", onPick: onExplorePick });

    // ============================================================
    // 工作台（自选顺序，四件遗物同时开放）
    // ============================================================
    const renderWorkbench = () => {
      const card = (rid) => {
        const r = RELICS[rid];
        const done = game.hasEvidence(rid);
        return (
          `<button class="arch-item${r.human ? " arch-item--human" : ""}" data-relic="${rid}" ${done ? "disabled" : ""}>` +
          `<span class="arch-id">${rid}${done ? " ✓" : ""}</span>` +
          `<span class="archive-name">${esc(r.name)}</span>` +
          `<span class="small dim">${done ? "已归档" : esc(r.broken.slice(0, 34) + "…")}</span>` +
          `</button>`
        );
      };

      const met = conditionMet();
      ui.setScreen(
        `<div class="evi-card">` +
        `<div class="evi-head"><span class="evi-id">ACT 1</span>` +
        `<h3 class="evi-name">存在链 · 遗物工作台</h3><span class="evi-type">${foundIds().length}/4 已归档</span></div>` +
        `<div class="evi-section"><p class="small dim">系统记录声称这个人从未存在。用至少三份独立来源反驳它——必须包含一份影像证据（R-01），和一份系统之外的证据（R-03 或 R-04）。顺序由你决定。</p></div>` +
        `<div class="arch-grid">${RELIC_IDS.map(card).join("")}</div>` +
        (met
          ? `<hr class="hr"><p class="small">07：独立来源已足够，且包含影像与系统外证据。存在链可以闭合了。</p>` +
            `<button class="btn btn--primary" id="l1-chain">建立存在链 →</button>`
          : `<p class="small dim mt">条件：≥3 份证据，含 R-01（影像）与 R-03/R-04（系统外）。</p>`) +
        `</div>`
      );

      ui.screenEl.querySelectorAll("[data-relic]").forEach((btn) => {
        btn.addEventListener("click", () => {
          poke();
          const rid = btn.dataset.relic;
          if (rid === "R-01") viewR01();
          else if (rid === "R-02") viewR02();
          else if (rid === "R-03") viewR03();
          else if (rid === "R-04") viewR04();
        });
      });
      const chainBtn = ui.screenEl.querySelector("#l1-chain");
      if (chainBtn) chainBtn.addEventListener("click", () => { poke(); linkPhase(); });

      // 工作台提示上下文：指向第一件未完成遗物
      const todo = RELIC_IDS.find((r) => !game.hasEvidence(r));
      const workHints = {
        "R-01": { hints: ["被删除的对象未必在画面中央。", "打开 R-01，试着切换扫描通道——玻璃区域也许藏着信息。"], auto: () => flicker('[data-relic="R-01"]') },
        "R-02": { hints: ["寻找稳定重复，而非金额异常。", "打开 R-02，先把消费记录按时间排序。"], auto: () => flicker('[data-relic="R-02"]') },
        "R-03": { hints: ["电子日志是空的——但物理世界记得。", "打开 R-03，把电子日志与机械锁磨损叠加比对。"], auto: () => flicker('[data-relic="R-03"]') },
        "R-04": { hints: ["纸片不会自己拼好。", "打开 R-04，按内容顺序点选三块纸片。"], auto: () => flicker('[data-relic="R-04"]') },
      };
      hintCtx = met
        ? { hints: ["证据已经足够——点击「建立存在链」。"], auto: () => flicker("#l1-chain") }
        : workHints[todo] || null;

      // 3D 探索点位注入（幂等）：重渲染/刷新恢复后重新 attach，确保点位仍在
      void attachExplore();
    };

    // ---------- 详情页骨架 ----------
    const detailShell = (rid, inner) => {
      const r = RELICS[rid];
      ui.setScreen(
        `<div class="evi-card">` +
        `<div class="evi-head"><span class="evi-id">${rid}</span>` +
        `<h3 class="evi-name">${esc(r.name)}</h3><span class="evi-type">${esc(r.type)}</span></div>` +
        inner +
        `<div class="mt"><button class="btn btn--ghost" id="l1-back">← 返回工作台</button></div>` +
        `</div>`
      );
      ui.screenEl.querySelector("#l1-back").addEventListener("click", () => { poke(); renderWorkbench(); });
    };

    // ============================================================
    // R-01 家庭照片：三通道扫描（主体/反光/阴影）
    // ============================================================
    const viewR01 = () => {
      detailShell("R-01",
        `<div class="scanband-wrap">` +
        (art ? art.relicVisual("R-01") : "") +
        `<div class="scanband scanband--human"></div>` +
        `</div>` +
        `<div class="scan-channel" role="group" aria-label="扫描通道">` +
        `<button class="chip is-on" data-ch="main">主体</button>` +
        `<button class="chip" data-ch="reflect">反光</button>` +
        `<button class="chip" data-ch="shadow">阴影</button>` +
        `</div>` +
        `<p class="small" id="r01-readout">主体识别：两人（成人女性 ×1，儿童 ×1）。系统结论：画面内无其他对象。</p>` +
        `<div id="r01-actions" class="mt"></div>`
      );

      const readout = ui.screenEl.querySelector("#r01-readout");
      const actions = ui.screenEl.querySelector("#r01-actions");
      const chips = [...ui.screenEl.querySelectorAll(".scan-channel .chip")];

      hintCtx = {
        hints: ["主体识别只会给你系统想让你看到的结果。", "切到「反光」通道，扫描餐桌的玻璃区域。"],
        auto: () => flicker('[data-ch="reflect"]'),
      };

      const finish = async () => {
        audio?.sfx?.("warm");
        readout.innerHTML =
          `反光扫描完成：<span style="color:var(--c-human)">玻璃中浮现第三名成年男性轮廓——手持相机，身体微微蹲低，那是拍摄者自己的姿势。</span>` +
          `<br><span class="dim">照片原始人数：三人。算法抹掉了主体，抹不掉反光。</span>`;
        actions.innerHTML = `<button class="btn btn--human" id="r01-file">归档：拍摄者存在</button>`;
        ui.screenEl.querySelector("#r01-file").addEventListener("click", () => {
          if (found("R-01")) {
            ui.toast("存在链 +1：影像证据", "human");
            audio?.sfx?.("beep");
          }
          renderWorkbench();
        });
        hintCtx = null;
      };

      chips.forEach((chip) => {
        chip.addEventListener("click", async () => {
          poke();
          chips.forEach((c) => c.classList.toggle("is-on", c === chip));
          const ch = chip.dataset.ch;
          actions.innerHTML = "";
          if (ch === "main") {
            readout.textContent = "主体识别：两人（成人女性 ×1，儿童 ×1）。系统结论：画面内无其他对象。";
            hintCtx = { hints: ["主体通道被修补过——换一条通道。", "「反光」通道不受主体识别结论约束。"], auto: () => flicker('[data-ch="reflect"]') };
          } else if (ch === "shadow") {
            readout.textContent = "阴影通道：蛋糕旁的椅子上多出一截被裁掉的肩膀轮廓。信息量不足，无法单独归档。";
            audio?.sfx?.("tick");
            hintCtx = { hints: ["阴影只有轮廓残片。反光通道的信号更强。"], auto: () => flicker('[data-ch="reflect"]') };
          } else {
            readout.textContent = "反光通道已就绪：餐桌玻璃区域存在未识别的弱信号。";
            actions.innerHTML = `<button class="btn btn--primary" id="r01-scan">开始扫描玻璃反光</button>`;
            ui.screenEl.querySelector("#r01-scan").addEventListener("click", async () => {
              poke();
              actions.innerHTML = "";
              audio?.sfx?.("glitch");
              const band = ui.screenEl.querySelector(".scanband");
              // 减弱动态：跳过逐帧扫描动画，直接呈现终态
              const reduced = typeof matchMedia === "function" &&
                matchMedia("(prefers-reduced-motion: reduce)").matches;
              if (reduced) {
                band.style.setProperty("--scan-y", "100%");
              } else {
                for (let p = 0; p <= 100; p += 5) {
                  band.style.setProperty("--scan-y", p + "%");
                  await sleep(45);
                }
              }
              await finish();
            });
            hintCtx = { hints: ["信号就在玻璃里——开始扫描。"], auto: () => flicker("#r01-scan") };
          }
        });
      });
    };

    // ============================================================
    // R-02 豆浆消费记录：排序 + 聚类
    // ============================================================
    const R02_ROWS = [
      { t: "22:10", item: "热豆浆", note: "—" },
      { t: "21:38", item: "热豆浆", note: "无糖，烫一点" },
      { t: "09:15", item: "油条", note: "—" },
      { t: "21:41", item: "热豆浆", note: "无糖，烫一点" },
      { t: "21:36", item: "热豆浆", note: "无糖，烫一点" },
      { t: "14:02", item: "包子", note: "—" },
      { t: "21:44", item: "热豆浆", note: "无糖，烫一点" },
      { t: "21:39", item: "热豆浆", note: "无糖，烫一点" },
      { t: "07:55", item: "热豆浆", note: "—" },
      { t: "21:35", item: "热豆浆", note: "无糖，烫一点" },
      { t: "23:20", item: "关东煮", note: "—" },
      { t: "21:42", item: "热豆浆", note: "▓▓▓▓" },
    ];
    const inCluster = (t) => t >= "21:35" && t <= "21:45";

    const viewR02 = () => {
      let sorted = false, clustered = false;

      const render = () => {
        const rows = sorted ? [...R02_ROWS].sort((a, b) => a.t.localeCompare(b.t)) : R02_ROWS;
        detailShell("R-02",
          `<p class="small dim">商户：巷口豆浆 · 账号字段：已注销 · 导出残片（部分样本）</p>` +
          `<div class="evi-section">` +
          rows.map((r) =>
            `<div class="timeline-item"${clustered && inCluster(r.t) ? ' style="border-left:2px solid var(--c-human);padding-left:8px"' : ""}>` +
            `<span class="timeline-time mono">${r.t}</span>` +
            `<span class="timeline-label">${esc(r.item)} · ${esc(r.note)}</span></div>`
          ).join("") +
          `</div>` +
          `<div class="mt" id="r02-actions"></div>` +
          `<div id="r02-result"></div>`
        );
        ui.screenEl.querySelector("#l1-back").addEventListener("click", () => { poke(); renderWorkbench(); });

        const actions = ui.screenEl.querySelector("#r02-actions");
        const result = ui.screenEl.querySelector("#r02-result");

        if (!sorted) {
          actions.innerHTML = `<button class="btn" id="r02-sort">按时间排序</button>`;
          ui.screenEl.querySelector("#r02-sort").addEventListener("click", () => {
            poke(); audio?.sfx?.("tick"); sorted = true; render();
          });
          hintCtx = { hints: ["记录很散。先按时间排序。", "寻找稳定重复，而非金额异常。"], auto: () => flicker("#r02-sort") };
        } else if (!clustered) {
          actions.innerHTML = `<button class="btn btn--primary" id="r02-cluster">聚类：排除偶然消费</button>`;
          ui.screenEl.querySelector("#r02-cluster").addEventListener("click", () => {
            poke(); audio?.sfx?.("connect"); clustered = true; render();
          });
          hintCtx = { hints: ["注意 21:35—21:45 之间的记录密度。", "执行聚类，排除时间离散的单次消费。"], auto: () => flicker("#r02-cluster") };
        } else {
          result.innerHTML =
            `<hr class="hr">` +
            `<p class="small">聚类结果：<span style="color:var(--c-human)">同一匿名账号 · 连续 7 年 · 每周 3—4 次 · 21:35—21:45 固定购买热豆浆</span>。备注稳定得近乎固执：「无糖，烫一点」。中断仅出现在台风天，与每年 7 月 19 日前后。</p>` +
            `<p class="small dim">07：随机消费无法解释这种稳定性。一个被注销的账号背后，是一段长期生活。</p>`;
          actions.innerHTML = `<button class="btn btn--human" id="r02-file">归档：长期生活习惯</button>`;
          ui.screenEl.querySelector("#r02-file").addEventListener("click", () => {
            if (found("R-02")) { ui.toast("存在链 +1：习惯证据", "human"); audio?.sfx?.("beep"); }
            renderWorkbench();
          });
          hintCtx = null;
        }
      };
      render();
    };

    // ============================================================
    // R-03 门禁磨损：电子日志 × 机械锁划痕叠加比对
    // ============================================================
    const viewR03 = () => {
      detailShell("R-03",
        `<div class="evi-section evi-section--broken">` +
        `<h4>电子日志 · 7月夜间开启记录</h4>` +
        `<p class="mono small">07-19 22:00—24:00 …… 无记录<br>07-20 22:00—24:00 …… 无记录<br>07-21 22:00—24:00 …… 无记录</p>` +
        `<p class="small dim">空白得不像真实世界。</p></div>` +
        `<div class="evi-visual">${art ? art.relicVisual("R-03") : ""}</div>` +
        `<p class="small dim">程野留下的离线维护记录：机械锁芯磨损照片。</p>` +
        `<div class="mt" id="r03-actions"></div>` +
        `<div id="r03-result"></div>`
      );

      const actions = ui.screenEl.querySelector("#r03-actions");
      const result = ui.screenEl.querySelector("#r03-result");
      actions.innerHTML = `<button class="btn btn--primary" id="r03-overlay">叠加比对：电子日志 × 机械磨损</button>`;
      hintCtx = {
        hints: ["电子空白与机械磨损，叠在一起看。", "点击「叠加比对」。"],
        auto: () => flicker("#r03-overlay"),
      };

      ui.screenEl.querySelector("#r03-overlay").addEventListener("click", () => {
        poke(); audio?.sfx?.("connect");
        actions.innerHTML = "";
        result.innerHTML =
          `<hr class="hr">` +
          `<p class="small">叠加结果：<span style="color:var(--c-human)">同一方向的权限夹划痕日复一日加深，频率对应「每日一次」；磨损轨迹与已注销权限 LY-0719 的历史使用时段完全重合。</span></p>` +
          `<p class="small">结论：LY-0719 每日开启 B17。电子日志说没人来过，机械锁说同一个人每天都来。</p>` +
          `<p class="small dim">07：磨损也可能来自例行维护。……但电子日志的空白过于整齐。两个独立来源指向同一结论时，建议采信。</p>`;
        actions.innerHTML = `<button class="btn btn--human" id="r03-file">归档：LY-0719 每日开启 B17</button>`;
        ui.screenEl.querySelector("#r03-file").addEventListener("click", () => {
          if (found("R-03")) { ui.toast("存在链 +1：系统外物理证据", "human"); audio?.sfx?.("beep"); }
          renderWorkbench();
        });
        hintCtx = null;
      });
    };

    // ============================================================
    // R-04 手写便签：三块纸片拼接 + 笔迹比对（点击替代方案）
    // ============================================================
    const viewR04 = () => {
      const PIECES = [
        { id: "p2", text: "一个人，那个人", x: "46%", y: "12%" },
        { id: "p3", text: "还算存在吗？", x: "58%", y: "56%" },
        { id: "p1", text: "如果所有人都忘了", x: "6%", y: "34%" },
      ];
      const ORDER = ["p1", "p2", "p3"];
      let placed = [];

      const render = (msg = "") => {
        detailShell("R-04",
          `<p class="small dim">三块纸片 · 手写 · 被撕过。按内容顺序依次点选纸片完成拼接。</p>` +
          `<div class="paper-board">` +
          PIECES.filter((p) => !placed.includes(p.id)).map((p) =>
            `<button class="paper-piece" data-piece="${p.id}" style="left:${p.x};top:${p.y}">${esc(p.text)}</button>`
          ).join("") +
          `</div>` +
          `<p class="small" id="r04-seq">已拼合：${placed.length
            ? placed.map((id) => esc(PIECES.find((p) => p.id === id).text)).join(" → ")
            : "（尚未开始）"}</p>` +
          (msg ? `<p class="small" style="color:var(--c-future)">${esc(msg)}</p>` : "") +
          `<div id="r04-result"></div>`
        );
        ui.screenEl.querySelector("#l1-back").addEventListener("click", () => { poke(); renderWorkbench(); });

        ui.screenEl.querySelectorAll(".paper-piece").forEach((btn) => {
          btn.addEventListener("click", () => {
            poke();
            const id = btn.dataset.piece;
            if (id === ORDER[placed.length]) {
              audio?.sfx?.("paper");
              placed.push(id);
              if (placed.length === ORDER.length) return assemble();
              render();
            } else {
              placed = [];
              audio?.sfx?.("glitch");
              render("拼缝对不上——这个顺序读不通。纸片已散开，请重新拼。");
            }
          });
        });

        hintCtx = {
          hints: ["按内容顺序点选三块纸片。", "开头是「如果所有人都忘了」。"],
          auto: () => flicker('[data-piece="p1"]'),
        };
      };

      const assemble = () => {
        audio?.sfx?.("connect");
        detailShell("R-04",
          `<div class="paper-board" style="display:flex;align-items:center;justify-content:center;min-height:120px">` +
          `<div class="paper-piece is-snapped" style="position:static;max-width:86%">如果所有人都忘了一个人，那个人还算存在吗？</div>` +
          `</div>` +
          `<p class="small">便签没有署名。笔迹比对：<span style="color:var(--c-human)">「算」字最后一勾——先顿，再挑起——与旧工程手册上「林屿」签名的收笔方式完全一致。</span></p>` +
          `<p class="small dim">写下这句话的人，已经在预演自己的消失。</p>` +
          `<div class="mt" id="r04-actions"></div>`
        );
        ui.screenEl.querySelector("#l1-back").addEventListener("click", () => { poke(); renderWorkbench(); });
        ui.screenEl.querySelector("#r04-actions").innerHTML =
          `<button class="btn btn--human" id="r04-file">归档：笔迹与存在的问题</button>`;
        ui.screenEl.querySelector("#r04-file").addEventListener("click", () => {
          if (found("R-04")) { ui.toast("存在链 +1：笔迹证据", "human"); audio?.sfx?.("beep"); }
          renderWorkbench();
        });
        hintCtx = null;
      };

      render();
    };

    // ============================================================
    // 证据连接界面：把证据连到"同一个人"
    // ============================================================
    const linkPhase = () => {
      game.checkpoint("level1-link");
      const ids = foundIds();
      let linked = (game.getFlag("l1_links") || []).filter((r) => ids.includes(r));

      const CONTRADICTION = {
        "R-01": "矛盾：反光中的拍摄者与母女同处一室，手持相机——他不是路人。",
        "R-02": "矛盾：连续七年的固定时间消费，无法被解释为无关对象的随机行为。",
        "R-03": "矛盾：LY-0719 的磨损轨迹与消费时段、照片时段互相咬合，拆不开。",
        "R-04": "矛盾：写下这句话的人笔迹与工程手册签名一致——它们属于同一个人。",
      };

      const render = () => {
        ui.setScreen(
          `<div class="evi-card">` +
          `<div class="evi-head"><span class="evi-id">存在链</span>` +
          `<h3 class="evi-name">证据连接</h3><span class="evi-type">${linked.length}/${ids.length}</span></div>` +
          `<div class="evi-section"><p class="small dim">点选一份证据，再点选目标节点，把它们连接起来。所有证据必须指向同一个对象，存在链才能闭合。</p></div>` +
          `<div class="link-board" id="l1-board">` +
          `<svg class="link-svg" id="l1-svg"></svg>` +
          `<div class="link-nodes">` +
          ids.map((r) =>
            `<div class="link-node${linked.includes(r) ? " is-linked" : ""}" data-rid="${r}">` +
            `<span class="link-id">${r}</span>${esc(RELICS[r].name)}</div>`
          ).join("") +
          `</div>` +
          `<div class="link-nodes mt" style="justify-content:center;gap:18px">` +
          `<div class="link-node" data-target="same"><span class="link-id">目标</span>同一个人</div>` +
          `<div class="link-node" data-target="diff"><span class="link-id">目标</span>无关对象</div>` +
          `</div>` +
          `<p class="link-msg" id="l1-msg"></p>` +
          `</div>` +
          `<div class="mt" id="l1-actions">` +
          (ids.length < 4 ? `<button class="btn btn--ghost" id="l1-back2">← 返回工作台继续调查</button> ` : "") +
          (linked.length === ids.length ? `<button class="btn btn--primary" id="l1-profile">创建「林屿」档案 →</button>` : "") +
          `</div>` +
          `</div>`
        );

        const board = ui.screenEl.querySelector("#l1-board");
        const svg = ui.screenEl.querySelector("#l1-svg");
        const msg = ui.screenEl.querySelector("#l1-msg");
        let selected = null;

        const drawLine = (fromEl, toEl, bad) => {
          const b = board.getBoundingClientRect();
          const a = fromEl.getBoundingClientRect();
          const c = toEl.getBoundingClientRect();
          const x1 = a.left + a.width / 2 - b.left, y1 = a.top + a.height / 2 - b.top;
          const x2 = c.left + c.width / 2 - b.left, y2 = c.top + c.height / 2 - b.top;
          const mx = (x1 + x2) / 2;
          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", `M${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
          path.setAttribute("class", "link-line" + (bad ? " is-bad" : ""));
          svg.appendChild(path);
          return path;
        };

        // 恢复已完成的连线（重入/刷新后重绘）
        requestAnimationFrame(() => {
          linked.forEach((rid) => {
            const fromEl = board.querySelector(`[data-rid="${rid}"]`);
            const toEl = board.querySelector('[data-target="same"]');
            if (fromEl && toEl) drawLine(fromEl, toEl, false);
          });
        });

        board.querySelectorAll("[data-rid]").forEach((node) => {
          node.addEventListener("click", () => {
            if (linked.includes(node.dataset.rid)) return;
            poke();
            board.querySelectorAll("[data-rid]").forEach((n) => n.classList.remove("is-selected"));
            node.classList.add("is-selected");
            selected = node.dataset.rid;
            msg.className = "link-msg";
            msg.textContent = `已选中 ${selected} —— 请点选目标节点。`;
          });
        });

        board.querySelectorAll("[data-target]").forEach((node) => {
          node.addEventListener("click", () => {
            if (!selected) {
              msg.className = "link-msg";
              msg.textContent = "请先点选一份证据。";
              return;
            }
            poke();
            const fromEl = board.querySelector(`[data-rid="${selected}"]`);
            if (node.dataset.target === "same") {
              audio?.sfx?.("connect");
              drawLine(fromEl, node, false);
              fromEl.classList.remove("is-selected");
              fromEl.classList.add("is-linked");
              linked.push(selected);
              game.setFlag("l1_links", linked);
              msg.className = "link-msg link-msg--ok";
              msg.textContent = `已连接：${selected} → 同一个人。`;
              selected = null;
              if (linked.length === ids.length) {
                msg.textContent = "存在链闭合：所有证据指向同一未知对象。";
                audio?.sfx?.("warm");
                render();
              }
            } else {
              audio?.sfx?.("glitch");
              const bad = drawLine(fromEl, node, true);
              setTimeout(() => bad.remove(), 1600);
              msg.className = "link-msg link-msg--bad";
              msg.textContent = CONTRADICTION[selected]; // 矛盾提示，不扣分
              fromEl.classList.remove("is-selected");
              selected = null;
            }
          });
        });

        const back = ui.screenEl.querySelector("#l1-back2");
        if (back) back.addEventListener("click", () => { poke(); game.checkpoint("level1-work"); renderWorkbench(); });
        const prof = ui.screenEl.querySelector("#l1-profile");
        if (prof) prof.addEventListener("click", () => { poke(); profilePhase(); });

        hintCtx = {
          hints: ["先点选一份证据，再点选中央目标「同一个人」。", "所有已归档证据都需要连接到同一目标。"],
          auto: () => { const n = board.querySelector("[data-rid]:not(.is-linked)"); if (n) n.classList.add("flicker"); },
        };
      };
      render();
    };

    // ============================================================
    // 创建"林屿"档案 → warn1 未来警告 → R-02 文件变异 → 进入关卡2
    // ============================================================
    const profilePhase = async () => {
      game.checkpoint("level1-profile");
      hintCtx = null;
      ui.setScreen(
        `<div class="evi-card center">` +
        `<div class="evi-head" style="justify-content:center"><span class="evi-id">人物档案</span></div>` +
        `<div id="l1-avatar" style="max-width:170px;margin:10px auto">` +
        `<svg viewBox="0 0 120 120" width="170" height="170" role="img" aria-label="空白人物档案头像">` +
        `<rect width="120" height="120" fill="#0d0a14"/>` +
        `<path d="M60 26c-12 0-19 9-19 21 0 8 3 15 8 19-2 4-6 6-12 8-10 3-17 9-17 20v10h80v-10c0-11-7-17-17-20-6-2-10-4-12-8 5-4 8-11 8-19 0-12-7-21-19-21z" ` +
        `fill="none" stroke="#8a83a3" stroke-width="1.2" stroke-dasharray="5 4"/>` +
        `<text id="l1-name" x="60" y="112" text-anchor="middle" font-family="monospace" font-size="10" ` +
        `letter-spacing="4" fill="#e8b96f" opacity="0">林 屿</text>` +
        `</svg></div>` +
        `<p class="mono" id="l1-prob" style="opacity:0">林屿：存在概率 <span style="color:var(--c-human)">93%</span></p>` +
        `<p class="small dim" id="l1-status">正在汇总证据链……</p>` +
        `<div class="dialogue"></div>` +
        `</div>`
      );

      await sleep(900);
      audio?.sfx?.("connect");
      const nameEl = ui.screenEl.querySelector("#l1-name");
      const probEl = ui.screenEl.querySelector("#l1-prob");
      const statusEl = ui.screenEl.querySelector("#l1-status");
      nameEl.style.transition = "opacity 1.2s";
      nameEl.style.opacity = "1";
      await sleep(900);
      probEl.style.transition = "opacity .8s";
      probEl.style.opacity = "1";
      statusEl.textContent = "空白头像已被命名。终端第一次承认这个对象存在。";
      ui.fxGlitch(1);

      if (!game.getFlag("linyuProfile")) {
        game.setFlag("linyuProfile", true);
        game.addVar("TI", 5, "创建林屿档案");
      }

      await ui.say("07", "存在链闭合。三份以上独立来源，指向同一个被系统声称不存在的人。档案已创建：林屿。");
      await sleep(3000); // 档案创建后 3 秒，未来警告抵达

      // ---------- warn1：不要相信07（同一 id 全局只弹一次，刷新不重复）----------
      const w = FUTURE_MESSAGES.warn1;
      audio?.sfx?.("alarm");
      await ui.futureMsg(w.id, w.sender, w.text);

      // ---------- 文件变异：R-02 一条备注变为乱码（state 标记 + 档案卡标签可见）----------
      if (!game.getFlag("r02Mutated")) {
        game.setFlag("r02Mutated", true);
        const rec = game.state.evidence["R-02"];
        if (rec) {
          rec.note = "变异记录：一条备注已由「无糖，烫一点」变为不可读乱码。发生在 warn1 接收之后。";
          if (!rec.tags.includes("备注已变异")) rec.tags.push("备注已变异");
        }
        game.save();
        audio?.sfx?.("glitch");
        ui.fxGlitch(2);
        await ui.modal({
          title: "文件变异",
          body:
            `<p>R-02 七年豆浆消费记录：一条备注刚刚由可读变为乱码 <span class="mono" style="color:var(--c-future)">▓▓▓▓</span>。</p>` +
            `<p class="small dim">五分钟前它还是完整的。你的调查正在改写未来——未来也在改写你手里的文件。</p>`,
          actions: [{ label: "记录该变化", value: true, tone: "danger" }],
        });
        await ui.say("07", "……我没有删除它。请相信这一点。");
      }

      // ---------- warn2：首次文件变异发生后（组件内 fm_ 去重，刷新/重入不重复）----------
      const w2 = FUTURE_MESSAGES.warn2;
      await ui.futureMsg(w2.id, w2.sender, w2.text);

      game.checkpoint("level1-done");
      await ui.say("07", "有人在阻止我们证明他存在。下一步：重建那一晚的 27 分钟。");
      clearInterval(hintTimer);
      game.goto("level2");
    };

    // ============================================================
    // 入口：按检查点恢复（场景必须支持重入）
    // ============================================================
    const cp = game.state.checkpoint || "";
    if (cp === "level1-done") {
      clearInterval(hintTimer);
      game.goto("level2");
      return;
    }
    if (cp === "level1-profile") {
      await profilePhase();
      return;
    }
    if (cp === "level1-link") {
      linkPhase();
      return;
    }

    // 序章式开场（仅首次）
    if (!game.getFlag("l1_intro")) {
      game.setFlag("l1_intro", true);
      ui.setScreen(`<div class="dialogue"></div>`);
      await ui.say("07", "工作台已开放四件遗物：照片、消费记录、门禁、便签。");
      await ui.say("07", "系统记录声称这个人从未存在。用至少三份独立来源反驳它——其中必须包含一份影像证据，和一份系统之外的证据。");
    }
    renderWorkbench();
    await attachExplore(); // 首次渲染后注入 3D 探索点位（Node 环境静默 no-op）
  },
};
