// ============================================================
// js/scenes/world3d.js — W4 3D 枢纽场景「记忆档案空间」（ARCH3D §world3d）
//
// 职责：explore 模式下的 3D 枢纽。主线传送门 portal-l1…l5、支线空间
// portal-birthday/oldtown/hospital/dome/city、return 热点。
// 人物点击统一走 ExploreBridge.registerDialogCtx → showCharacterDialog
// （sys07 的 dock 仍可从底部导航打开）。
// 解锁：flags.world_unlock（默认 1）；进入时若 flags.world_lastDone 更大，
// 则 world_unlock = world_lastDone + 1（封顶 5）。
//
// 防御：World3D / ENVIRONMENTS 由 W2/W3 并行开发（可能尚不存在），
// 采用惰性动态导入；缺失或 World3D.ok=false → ui.toast 并 goto('level1')
// 回退经典流程（硬性规则 1）。模块顶层不触碰 DOM（契约 §10.10）。
//
// 热点注入机制：World3D 契约无 addHotspot 接口，传送门通过改写
// ENVIRONMENTS[env].hotspots 后 World3D.load(env) 注入（契约：
// 「hub 的传送门由 world3d 动态注入」），随后 setHotspotState 着色。
// 热点对象字段：{ id, label, pos:[x,y,z] }（W2 需容忍额外字段）。
// ============================================================
import { EPILOGUES } from "../data/story.js";

// ---------- 传送门与支线空间定义（纯数据） ----------
const MAIN_PORTALS = [
  { id: "portal-l1", n: 1, label: "第一幕 一个不存在的人" },
  { id: "portal-l2", n: 2, label: "第二幕 消失的27分钟" },
  { id: "portal-l3", n: 3, label: "第三幕 谁删除了记忆" },
  { id: "portal-l4", n: 4, label: "第四幕 档案助手07" },
  { id: "portal-l5", n: 5, label: "第五幕 最后选择" },
];

const SIDE_SPACES = [
  {
    id: "portal-birthday", env: "birthday", label: "小满生日房",
    locked: "这段记忆尚未归档（需要证据 R-05）。",
    mood: "暖黄的烛光还停在那一天。蛋糕，还是给你留了。",
    need: (game) => game.hasEvidence("R-05"),
    returnPos: [1.62, 1.4, 2.66],    // 紧贴前墙门面：避免挡在出生点与书架/门禁卡的射线上（走查发现误触返回）
  },
  {
    id: "portal-oldtown", env: "oldtown", label: "旧城区楼梯间",
    locked: "旧城区的时间线尚未显影。",
    mood: "雨顺着楼梯间往下淌。有人在这里等过一句没有说出口的话。",
    need: (game) => !!game.getFlag("fm_warn3"),
    returnPos: [-1.42, 1.4, 2.66],   // 贴前墙门面（左开位）；与应急灯垂直距 1.1m，不挡采访包/窗台射线
  },
  {
    id: "portal-hospital", env: "hospital", label: "儿童手术室",
    // 写明获取路径：R-07 可错过（阶段B背景芯片非强制），此前玩家只见
    // 「需要证据 R-07」无从得知去哪找，导致医院门看似「任何环节都打不开」
    locked: "这段记忆尚未归档（需要证据 R-07）。R-07 在第二幕「消失的27分钟」的"
      + "背景调查里——重进第二幕，点扫描频道中的「R-07 · 医院能源告警」芯片。",

    mood: "手术灯还亮着，备用电源在走廊尽头低鸣。",
    need: (game) => game.hasEvidence("R-07"),
    // 返回热点放后墙右角：默认位 [0,1.2,-3] 的代理球（r=0.85）会吞掉后墙
    // 告警屏（0.6,1.7,-2.73）的点击（走查实测两次被弹回枢纽）；门面区域
    // 又让给 ups-door 调查点，右角与各物件射线均 ≥1.3m 净距
    returnPos: [2.2, 1.4, -1.8],
  },
  {
    id: "portal-dome", env: "dome", label: "穹顶系统",
    locked: "这段记忆尚未归档（需要证据 R-11）。",
    mood: "穹顶之上，数据像星图一样缓慢旋转。",
    moodTone: "system",
    need: (game) => game.hasEvidence("R-11"),
  },
  {
    id: "portal-city", env: "city", label: "澜城全景",
    locked: "终点尚未抵达。",
    mood: "澜城在夜色里展开。所有的故事都发生在这里。",
    need: (game) => !!game.getFlag("ending"),
  },
];

// 弧形布点：以正前方（z 负方向）为中轴展开，半径均在移动边界（≈9）内
function arcPos(i, count, radius, y, spreadDeg) {
  const spread = (spreadDeg * Math.PI) / 180;
  const a = count === 1 ? 0 : -spread / 2 + (spread * i) / (count - 1);
  return [
    +(radius * Math.sin(a)).toFixed(2),
    y,
    +(-radius * Math.cos(a)).toFixed(2),
  ];
}

// ---------- 惰性加载 3D 层（W2/W3 并行开发，缺失时静默降级） ----------
let _world = null; // { World3D, ENVIRONMENTS }，仅缓存成功结果
async function loadWorld() {
  if (_world) return _world;
  try {
    const e = await import("../3d/engine3d.js");
    const v = await import("../3d/environments.js");
    if (e && e.World3D && v && v.ENVIRONMENTS) {
      _world = { World3D: e.World3D, ENVIRONMENTS: v.ENVIRONMENTS, resolveEnv: v.resolveEnv };
    }
  } catch { /* 文件缺失 / 解析失败：静默降级 */ }
  return _world;
}

// ---------- 会话与回调绑定（World3D 契约无 off()，处理器只绑一次） ----------
let _session = null; // 当前活跃会话
let _bound = false;

function bindWorld3D(World3D) {
  if (_bound) return;
  _bound = true;
  World3D.on("hotspot", (id) => {
    const s = _session;
    if (!s) return;
    handleHotspot(s, id).catch(() => { /* 热点流程异常不冒泡 */ });
  });
  // 'character' 监听不在此绑定：所有人物点击统一走
  // ExploreBridge.registerDialogCtx → showCharacterDialog（见 run()）。
}

// 枢纽横幅：操作提示 + 下一步目标（结局记录另附）
function bannerHub(s) {
  if (!s.banner) return;
  const ending = !!s.game.getFlag("ending");
  const epi = ending ? EPILOGUES[s.game.getFlag("ending")] : null;
  const next = ending
    ? "所有时间线已稳定，可前往澜城全景"
    : "下一步：进入" + MAIN_PORTALS[s.unlock - 1].label;
  s.banner.innerHTML =
    `记忆档案空间 · 拖拽环视，点击发光传送门 · ${s.ui.esc(next)}` +
    (epi ? `<span class="ending">结局已记录：${s.ui.esc(epi.title)}</span>` : "");
}

// 把传送门写进 hub 配置并重建世界
// 注意：World3D.load 是异步的（动态 import + props 构建），必须 await 后
// 热点才存在于引擎 Map 中，否则 setHotspotState 落空、传送门全部停留在
// 默认 active 色（浏览器走查发现的竞态）。
async function enterHub(s) {
  const { game, World3D, ENVIRONMENTS } = s;
  const ending = !!game.getFlag("ending");
  bannerHub(s);
  const hubs = [];
  MAIN_PORTALS.forEach((p, i) => {
    hubs.push({
      id: p.id,
      label: ending && p.n === 5 ? "重新面对最后选择" : p.label,
      pos: arcPos(i, MAIN_PORTALS.length, 6, 1.2, 100),
      kind: "main",
    });
  });
  SIDE_SPACES.forEach((sp, i) => {
    hubs.push({
      id: sp.id,
      label: sp.label,
      // 支线门抬高到 2.4m：与主线门（1.2m）形成 >0.85m 的垂直间隔——
      // 否则医院门（弧线 0°）正好藏在第三幕门（同为 0°）背后，两者的拾取
      // 代理球（r=0.85）从出生点视角完全重叠，医院门永远无法点中（走查实测）
      pos: arcPos(i, SIDE_SPACES.length, 8, 2.4, 130),
      kind: "side",
    });
  });
  ENVIRONMENTS.hub.hotspots = hubs;
  await World3D.load("hub");
  // 状态色：active 紫 / locked 灰 / done 琥珀（await 后热点已建出，着色必定生效）
  MAIN_PORTALS.forEach((p) => {
    let st = p.n < s.unlock ? "done" : p.n === s.unlock ? "active" : "locked";
    if (ending && p.n === 5) st = "active"; // 结局后 l5 永远可重入
    World3D.setHotspotState(p.id, st);
  });
  SIDE_SPACES.forEach((sp) => {
    World3D.setHotspotState(sp.id, sp.need(game) ? "active" : "locked");
  });
}

// 进入支线空间：注入 return 热点 + 氛围文案 + 横幅同步空间名
async function enterSide(s, sp) {
  const { ui, World3D, ENVIRONMENTS } = s;
  ENVIRONMENTS[sp.env].hotspots = [
    { id: "return", label: "返回枢纽", pos: sp.returnPos || [0, 1.2, -3] },
  ];
  await World3D.load(sp.env);
  World3D.setHotspotState("return", "active");
  if (s.banner) {
    s.banner.innerHTML =
      `${ui.esc(sp.label)} · 支线空间 · 点击「返回枢纽」回到记忆档案空间`;
  }
  ui.toast(sp.mood, sp.moodTone || "human");
  // 房间调查控制器（inspect.js）：就近提示/调查面板/状态机；缺失静默降级
  try {
    const im = await import("../3d/inspect.js");
    if (im && im.Inspect && typeof im.Inspect.enter === "function") {
      im.Inspect.enter({ game: s.game, ui, World3D, envId: sp.env });
    }
  } catch { /* 调查控制器缺失：房间仍可自由走动 */ }
}

// 进入澜城全景（结局环境，纯 backdrop）：注入 return 热点 + 横幅 + 氛围文案。
// 参照 enterSide 的 return 热点模式；city 无房间调查点，不接 inspect 控制器。
// return 热点放左前方 [-1.6,1.4,-2.8]：避开 ack07 结局的 07 广告牌（[1.8,1.5,-3.6]）
// 与正前方天际线视野。
async function enterCity(s) {
  const { ui, World3D, ENVIRONMENTS } = s;
  ENVIRONMENTS.city.hotspots = [
    { id: "return", label: "返回枢纽", pos: [-1.6, 1.4, -2.8] },
  ];
  await World3D.load("city");
  World3D.setHotspotState("return", "active");
  if (s.banner) {
    s.banner.innerHTML =
      `${ui.esc(ENVIRONMENTS.city.name)} · 结局后的城市 · 点击「返回枢纽」回到记忆档案空间`;
  }
  ui.toast("澜城在夜色里展开。所有的故事都发生在这里。", "human");
}

async function handleHotspot(s, id) {
  const { game, ui } = s;

  // 支线空间 → 返回枢纽
  if (id === "return") {
    try {
      const im = await import("../3d/inspect.js");
      if (im && im.Inspect && typeof im.Inspect.exit === "function") im.Inspect.exit();
    } catch { /* 静默 */ }
    await enterHub(s);
    ui.toast("已返回枢纽。", "system");
    return;
  }

  // 主线传送门
  const main = MAIN_PORTALS.find((p) => p.id === id);
  if (main) {
    const special = !!game.getFlag("ending") && main.n === 5; // 「重新面对最后选择」
    if (main.n > s.unlock && !special) {
      ui.toast("时间线尚未稳定。", "future");
      return;
    }
    // 注：UI 组件无 confirm 方法，以等价的 modal 确认代替（契约语义一致）
    const ok = await ui.modal({
      title: special ? "重新面对最后选择" : main.label,
      body:
        `<p class="small dim">` +
        (special ? "回到那一刻，重新做出选择。已有的结局记录不会消失。"
                 : "进入这条时间线？调查进度会自动保存。") +
        `</p>`,
      actions: [
        { label: special ? "重新面对" : "进入", value: true },
        { label: "再想想", value: false },
      ],
    });
    if (ok !== true) return;
    const leave = s.leave;
    _session = null;
    leave(); // 放行 run() 内等待的 Promise
    // 从 world3d 直达 levelN：引擎重定向钩子对 world3d 来源不生效
    await game.goto("level" + main.n);
    return;
  }

  // 支线空间
  const side = SIDE_SPACES.find((sp) => sp.id === id);
  if (side) {
    if (!side.need(game)) {
      ui.toast(side.locked, "future");
      return;
    }
    await enterSide(s, side);
  }
}

// ---------- 场景入口 ----------
export default {
  id: "world3d",
  title: "调查空间",

  async run(game, ui, art, audio) {
    const w = await loadWorld();
    const hasDOM = typeof document !== "undefined";
    // 刷新恢复竞态：index.html 的 3D 引导脚本与 Game.init 并行执行，
    // World3D.init 可能尚未完成——先等待就绪（最多约 2.5s）再判定降级
    if (w && hasDOM && !w.World3D.ok) {
      for (let i = 0; i < 50 && !w.World3D.ok; i++) {
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    if (!w || !w.World3D.ok || !hasDOM) {
      // 3D 不可用：回退经典流程（契约 §world3d / 硬性规则 1）
      ui.toast("3D 调查空间不可用，回到经典终端流程。", "system");
      await game.goto("level1");
      return;
    }
    const { World3D, ENVIRONMENTS } = w;

    // 重入安全：上一个会话若仍挂起，先放行其 run()
    if (_session) {
      try { _session.leave(); } catch { /* 已离场 */ }
      _session = null;
    }

    // 解锁数推进：world_lastDone + 1（封顶 5）
    let unlock = game.getFlag("world_unlock") || 1;
    const lastDone = game.getFlag("world_lastDone") || 0;
    if (lastDone + 1 > unlock) unlock = lastDone + 1;
    unlock = Math.max(1, Math.min(5, unlock));
    if (unlock !== (game.getFlag("world_unlock") || 1)) {
      game.setFlag("world_unlock", unlock);
    }

    // 进入 explore 模式（终端面板由 body.world-explore 收起）
    document.body.classList.add("world-explore");
    World3D.setMode("explore");

    const session = { game, ui, World3D, ENVIRONMENTS, unlock, leave: null, banner: null };
    session.enterHub = () => enterHub(session);

    // 顶部横幅（pointer-events:none，不挡交互）：内容由 bannerHub 填充——
    // 操作提示 + 下一步目标（结局后改为「可前往澜城全景」）+ 结局记录
    const banner = ui.el(`<div class="world3d-banner"></div>`);
    document.getElementById("app")?.appendChild(banner);
    session.banner = banner;

    // 入口分流（resolveEnv 接入）：结局已记录时 resolveEnv 解析为 'city'——
    // 尾声「去看看澜城」置的 l5_toCity，或结局后首次进入（尚无 citySeen），
    // 直达澜城全景而非枢纽；此后常规进枢纽，portal-city 仍可再次前往。
    const directCity =
      !!game.getFlag("ending") &&
      (!!game.getFlag("l5_toCity") || !game.getFlag("citySeen"));
    if (directCity && typeof w.resolveEnv === "function" && w.resolveEnv(game) === "city") {
      if (game.getFlag("l5_toCity")) game.setFlag("l5_toCity", false); // 一次性消费
      game.setFlag("citySeen", true);
      await enterCity(session);
    } else {
      await session.enterHub();
      ui.toast("已进入调查空间。", "system");
    }

    // 人物点击统一走桥接对话（07 的 dock 仍可从底部导航打开）；
    // 动态 import 容错风格同 loadWorld：桥接缺失时静默降级
    try {
      const b = await import("../3d/explore-bridge.js");
      if (b && b.ExploreBridge) b.ExploreBridge.registerDialogCtx(game, ui);
    } catch { /* 桥接文件缺失 / 解析失败：静默降级 */ }

    // 离开 world3d 时清理（探索 class / 横幅 / 调查控制器），一次性监听
    const onScene = ({ id }) => {
      if (id === "world3d") return;
      game.off("scene", onScene);
      document.body.classList.remove("world-explore");
      banner.remove();
      import("../3d/inspect.js").then((im) => {
        try { im.Inspect && im.Inspect.exit && im.Inspect.exit(); } catch { /* 静默 */ }
      }).catch(() => { /* 静默 */ });
    };
    game.on("scene", onScene);

    // 契约：run() 内 await 一个由热点回调 resolve 的 Promise
    bindWorld3D(World3D);
    await new Promise((resolve) => {
      session.leave = resolve;
      _session = session;
    });
    if (_session === session) _session = null;
  },
};
