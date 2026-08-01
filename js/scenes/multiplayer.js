// ============================================================
// js/scenes/multiplayer.js — B8 同屏多人秘密角色（可选模式）
// 契约：ARCHITECTURE.md §4（场景模块签名）、§10（硬性规则）。
// 数据来源：story.js MULTIPLAYER_ROLES（5 角色，minPlayers 梯度 2/2/3/4/5）。
//
// 流程：
//   A. 首次进入（无 flags.mpAssigned）：
//      角色随机分配页（不与昵称绑定）→ 逐角色"交给××"过渡页
//      → 确认后才显示该角色秘密 → 关闭即清空屏幕 → 全部完成后
//      setFlag('mpAssigned', true)。
//   B. 后续关卡钩子进入（flags.mpNext 指向目标关卡）：
//      同样走"交给××"确认流程，展示各角色与本关相关的追加
//      秘密/提示；无相关秘密的角色显示"暂无新情报"。
//   完成后 goto(game.getFlag('mpNext') || 'prologue')。
//
// 支持重入：每个角色的"已展示"状态写入 flags，刷新后自动跳过。
// ============================================================
import { MULTIPLAYER_ROLES } from "../data/story.js";

// ------------------------------------------------------------
// 追加情报（按关卡取用）。
// 优先读数据自身的 act 字段（role.acts[sceneId]，向后兼容）；
// 数据未提供时使用下方 ACT_BRIEFS——内容全部派生自 story.js 已有
// 秘密文本（secret/ability/purpose），不引入任何新剧情事实。
// 两个来源都没有的角色显示"暂无新情报"。
// 泄密门控（story.js lockedUntil）：
//   监察员原秘密（R-13执行字段）并入 level3、技术员原秘密
//   （记忆种子94.2%）并入 level4——首次分配流程不再展示这两条。
// ------------------------------------------------------------
const ACT_BRIEFS = {
  prologue: {},
  level1: {
    archivist:
      "提示：你的独占能力从本关开始生效。若某份遗物的文件名显示为「已删除」，你可以向所有人声明，并恢复一条元数据。",
  },
  level2: {
    analyst:
      "提示：本关将核对周岚的证词。你已知她说「不知道林屿会怎么选」时压力指标显著上升——她在隐瞒什么，但隐瞒不等于撒谎。",
  },
  level3: {
    archivist:
      "提示：你已知07删除过一份名为 HOME_BACKUP 的文件。本关留意它建议跳过的内容——它的回避是有模式的。",
    // 监察员原秘密（首次分配时按 lockedUntil 隐藏）在本关钩子解锁
    inspector:
      "秘密解锁：" + MULTIPLAYER_ROLES.inspector.secret +
      " 本关将恢复白噪的最高权限执行字段——若它建议跳过，那不是中立行为。",
  },
  level4: {
    // 技术员原秘密（首次分配时按 lockedUntil 隐藏）在本关钩子解锁
    technician:
      "秘密解锁：" + MULTIPLAYER_ROLES.technician.secret +
      " 本关将检验07的人格——相似不等于同一，新增的部分才是关键。",
    analyst:
      "提示：情绪读数只给数据，不给结论。本关07的每一次异常停顿，都值得记下来。",
    inspector:
      "提示：你掌握的信息足以证明07并非中立工具。本关它怎么回答，比回答了什么更重要。",
  },
  level5: {
    liaison:
      "提示：最终选择前，系统会询问是否公开私人证据。你已知：如果07完成全量回传，你所在的分支将被覆盖。公开与否，由你决定。",
    inspector:
      "提示：你已知道07并非中立工具。是否公开这条信息，会影响其他人如何对待07——以及最终的选择。",
  },
};

// 按关卡取角色的追加情报：数据 act 字段优先，其次 ACT_BRIEFS
function actBrief(role, sceneId) {
  if (role && role.acts && typeof role.acts[sceneId] === "string") {
    return role.acts[sceneId];
  }
  const table = ACT_BRIEFS[sceneId];
  return (table && table[role.id]) || null;
}

// 本局启用的角色（按 minPlayers 梯度过滤）
function enabledRoles(game) {
  const n = game.state.playerCount || 1;
  return Object.values(MULTIPLAYER_ROLES).filter((r) => n >= r.minPlayers);
}

// 洗牌（不就地修改）
function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 清空 #screen 与 #overlay：秘密页关闭后不留任何信息残留
function clearAll(ui) {
  ui.setScreen("");
  const ov = ui.overlayEl;
  if (ov) ov.innerHTML = "";
}

function waitClick(btn) {
  return new Promise((resolve) => btn.addEventListener("click", resolve, { once: true }));
}

// 过渡页：必须先"交给××"，本人确认后才显示秘密
function renderHandoff(ui, role) {
  ui.setScreen(
    `<div class="secret-page">` +
      `<div class="secret-role">秘密情报 · 仅限本人查看</div>` +
      `<div class="secret-handoff">请将设备交给 ${ui.esc(role.name)}</div>` +
      `<p style="max-width:320px;color:var(--c-dim);font-size:14px;">` +
      `其他玩家请暂时移开视线。确认设备已在 ${ui.esc(role.name)} 手中后，由本人点击下方按钮。` +
      `</p>` +
      `<button class="btn btn--human secret-confirm">我是${ui.esc(role.name)}，确认查看</button>` +
      `</div>`
  );
  return ui.screenEl.querySelector(".secret-confirm");
}

// 秘密页：关闭按钮点击后立即清空屏幕
function renderSecret(ui, role, { heading, paragraphs }) {
  ui.setScreen(
    `<div class="secret-page">` +
      `<div class="secret-role">仅 ${ui.esc(role.name)} 可见 · ${ui.esc(heading)}</div>` +
      `<div class="secret-body">` +
      paragraphs.map((p) => `<p style="margin:0 0 10px;">${ui.esc(p)}</p>`).join("") +
      `</div>` +
      `<p style="max-width:320px;color:var(--c-dim);font-size:13px;">` +
      `记住内容后请立即关闭——关闭时屏幕会自动清空。是否向其他玩家公开，由你决定。` +
      `</p>` +
      `<button class="btn btn--primary secret-close">我已记住，关闭并清空</button>` +
      `</div>`
  );
  return ui.screenEl.querySelector(".secret-close");
}

// 完整的"单角色"流程：过渡 → 确认 → 秘密 → 关闭清空 → 写已展示 flag
async function handoffSecret(game, ui, audio, role, seenFlag, content) {
  if (game.getFlag(seenFlag)) return; // 重入跳过已完成角色
  clearAll(ui);
  audio?.sfx?.("paper");
  await waitClick(renderHandoff(ui, role));
  clearAll(ui); // 确认瞬间也先清一次，避免过渡页残留
  audio?.sfx?.("beep");
  await waitClick(renderSecret(ui, role, content));
  clearAll(ui); // 关闭即清空 #screen 与 #overlay
  game.setFlag(seenFlag, true);
}

export default {
  id: "multiplayer",
  title: "同屏多人：秘密角色",

  async run(game, ui, art, audio) {
    const roles = enabledRoles(game);
    const next = game.getFlag("mpNext") || "prologue";

    // 防御：人数不足或数据缺失时直接放行，绝不锁死流程（契约 §10.3）
    if (!roles.length) {
      game.goto(next);
      return;
    }

    // ---------- 流程 A：首次分配 ----------
    if (!game.getFlag("mpAssigned")) {
      // 随机分配：只打乱传递顺序，不与任何玩家昵称绑定；顺序持久化以便重入
      let order = game.getFlag("mpOrder");
      if (!Array.isArray(order) || !order.length) {
        order = shuffled(roles.map((r) => r.id));
        game.setFlag("mpOrder", order);
      }
      const ordered = order
        .map((id) => roles.find((r) => r.id === id))
        .filter(Boolean);

      // 分配总览页（公开信息：角色名 + 独占能力，不含任何秘密）
      if (!game.getFlag("mpIntroSeen")) {
        clearAll(ui);
        ui.setScreen(
          `<div class="secret-page">` +
            `<div class="secret-role">同屏多人 · 秘密角色</div>` +
            `<div class="secret-handoff">本局启用 ${roles.length} 个秘密角色</div>` +
            `<div class="secret-body">` +
            roles
              .map(
                (r) =>
                  `<p style="margin:0 0 10px;"><strong style="color:var(--c-human);">${ui.esc(r.name)}</strong>` +
                  `<br><span style="color:var(--c-dim);font-size:13px;">独占能力：${ui.esc(r.ability)}</span></p>`
              )
              .join("") +
            `</div>` +
            `<p style="max-width:340px;color:var(--c-dim);font-size:14px;">` +
            `角色顺序已随机打乱，不与任何玩家固定绑定。接下来请按提示传递设备，每人查看一条只属于自己的秘密。` +
            `</p>` +
            `<button class="btn btn--primary mp-begin">开始分发秘密</button>` +
            `</div>`
        );
        audio?.sfx?.("connect");
        await waitClick(ui.screenEl.querySelector(".mp-begin"));
        game.setFlag("mpIntroSeen", true);
        game.checkpoint("mp_intro");
      }

      // 逐角色秘密分发
      for (const role of ordered) {
        // 泄密门控：lockedUntil 角色（技术员/监察员）的原秘密涉及后续关卡
        // 反转，首次分配只显示安全占位文案，原秘密并入对应关卡的 ACT_BRIEFS
        const paragraphs = role.lockedUntil
          ? ["暂无新情报——该角色的情报将在相关调查阶段解锁。", `（独占能力：${role.ability}）`]
          : [role.secret, `（独占能力：${role.ability}）`];
        await handoffSecret(game, ui, audio, role, "mp_shown_assign_" + role.id, {
          heading: "你的秘密",
          paragraphs,
        });
        game.checkpoint("mp_role_" + role.id);
      }

      game.setFlag("mpAssigned", true);
      game.state.log.push({ t: new Date().toISOString(), text: "多人秘密角色分发完成" });
      game.save();

      clearAll(ui);
      ui.setScreen(
        `<div class="secret-page">` +
          `<div class="secret-role">同屏多人 · 秘密角色</div>` +
          `<div class="secret-handoff">秘密分发完毕</div>` +
          `<p style="max-width:340px;color:var(--c-dim);font-size:14px;">` +
          `请把设备放回公共位置。秘密可以帮助讨论，但没有人单独掌握完整答案。` +
          `</p>` +
          `<button class="btn btn--primary mp-done">回到调查</button>` +
          `</div>`
      );
      await waitClick(ui.screenEl.querySelector(".mp-done"));
      game.goto(next);
      return;
    }

    // ---------- 流程 B：后续关卡钩子进入（追加情报） ----------
    // 防御：本关情报已展示过则直接放行，避免与关卡钩子形成循环
    if (game.getFlag("mp_act_done_" + next)) {
      game.goto(next);
      return;
    }

    const order = Array.isArray(game.getFlag("mpOrder")) && game.getFlag("mpOrder").length
      ? game.getFlag("mpOrder")
      : roles.map((r) => r.id);
    const ordered = order.map((id) => roles.find((r) => r.id === id)).filter(Boolean);

    if (!game.getFlag("mp_act_intro_" + next)) {
      clearAll(ui);
      ui.setScreen(
        `<div class="secret-page">` +
          `<div class="secret-role">同屏多人 · 追加情报</div>` +
          `<div class="secret-handoff">进入下一阶段前</div>` +
          `<p style="max-width:340px;color:var(--c-dim);font-size:14px;">` +
          `请按顺序传递设备，各角色查看是否有与本阶段相关的新情报。没有新情报的角色会看到"暂无新情报"。` +
          `</p>` +
          `<button class="btn btn--primary mp-begin">开始查看</button>` +
          `</div>`
      );
      audio?.sfx?.("paper");
      await waitClick(ui.screenEl.querySelector(".mp-begin"));
      game.setFlag("mp_act_intro_" + next, true);
    }

    for (const role of ordered) {
      const brief = actBrief(role, next);
      await handoffSecret(game, ui, audio, role, "mp_shown_" + next + "_" + role.id, {
        heading: "追加情报",
        paragraphs: brief
          ? [brief]
          : ["暂无新情报。你已掌握的秘密仍然有效，是否公开由你决定。"],
      });
    }

    game.setFlag("mp_act_done_" + next, true);
    game.state.log.push({ t: new Date().toISOString(), text: `多人追加情报查看完成（${next}）` });
    game.save();
    game.goto(next);
  },
};
