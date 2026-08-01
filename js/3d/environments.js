// ============================================================
// environments.js — 3D 探索层环境配置（纯数据 + resolveEnv + resolveEnvVariant）
// 所有权：W3_环境配置设计师（ARCH3D.md §environments）
// 零依赖：不得 import three 或任何模块；字段结构对所有环境一致。
//
// 通用字段：
//   id/name        环境 id 与中文名
//   backdrop       圆柱全景背景贴图（W1 输出，路径与契约§素材文件名逐一对应）
//   fog            { color, near, far }   雾遮圆柱接缝
//   ambient        { color, intensity }   环境光
//   key            { color, intensity, pos:[x,y,z] }  主光
//   floor          { color }              深色圆形地面
//   particles      'dust' | 'rain' | 'screen' | 'none'
//   characters     [{ id, img, pos:[x,y,z], height, label, when? }]（0-2 个，广告牌投影）
//   hotspots       静态热点数组；hub 传送门由 world3d 动态注入，此处统一为空数组
//   stages         剧情阶段变体（可选）：[{ id, when:(ctx)=>bool, patch:{...} }]
//                  仅覆盖氛围字段（fog/ambient/key/floor/particles/backdrop），
//                  不碰 hotspots/characters/props；由 resolveEnvVariant 解析。
//
// 剧情阶段变体机制（任务A）：
//   engine3d.load 时调用 resolveEnvVariant(envId, ctx)，ctx 为游戏状态快照
//   { scene, flags, evidence, vars }（对象引用，只读）；ctx 为 null（Node
//   测试）时返回 null，引擎回退静态 ENVIRONMENTS[envId]，行为与之前完全一致。
//   所有 when 函数必须是纯函数：只读 ctx，不碰 DOM/外部状态。
//   阶段/人物条件均以策划文档与关卡实际 flag/证据 id 为准（见各条注释）。
//
// 配色令牌（与 css/main.css 一致）：
//   系统紫 #8b7fd4 / 未来玫红 #e0497a / 人类琥珀 #e8b96f
// 坐标约定：pos=[x,y,z]，y≈1.4-1.7 视线高度，z 负值为玩家前方。
// ============================================================

// ---------- when 纯函数辅助（只读 ctx 快照，防御式取值） ----------
const _flag = (ctx, k) => !!(ctx && ctx.flags && ctx.flags[k]);
const _flagEq = (ctx, k, v) => !!(ctx && ctx.flags && ctx.flags[k] === v);
const _hasEv = (ctx, rid) => !!(ctx && ctx.evidence && ctx.evidence[rid]);
const _evCount = (ctx, rids) =>
  rids.reduce((n, r) => n + (_hasEv(ctx, r) ? 1 : 0), 0);

// 关卡1 工作台四件遗物（存在链证据，见 level1.js / explore-spots.js）
const L1_RELICS = ["R-01", "R-02", "R-03", "R-04"];

export const ENVIRONMENTS = {
  // 记忆档案空间（枢纽）— 雾灰紫，漂浮尘埃
  hub: {
    id: 'hub',
    name: '记忆档案空间',
    backdrop: 'assets/img/scene-archive.jpg',
    fog:     { color: 0x0d0a14, near: 6, far: 22 },
    ambient: { color: 0x8b7fd4, intensity: 0.5 },
    key:     { color: 0xb9a8ff, intensity: 0.9, pos: [3, 5, 2] },
    floor:   { color: 0x120e1c },
    particles: 'dust',
    characters: [
      // 07：右前方近出生点一侧。原 [2.9,1.5,-3.1] 方位角 +22.2°（半径7.66），
      // 投影宽 ±7.3° 正好压住 portal-l4（+15.1°）与 R-14（+17.0°）并截胡点击。
      // 现位方位角 +60.9°（半径7.20），投影 [53.2°,68.7°]：距最近支线门
      // portal-city（+44.5°，y=2.4 弧）边缘间距 8.8°≈1.6m，主线五门与
      // level4 遗物热点（-17°~+17°）全部无重叠。
      { id: 'sys07', img: 'assets/img/char-sys07.jpg', pos: [6.3, 1.5, 0.5], height: 2.6, label: '档案助手07' },
    ],
    hotspots: [], // hub 的传送门由 world3d 场景动态注入
    stages: [
      // 结局已记录（flags.ending，level5 最终选择）：档案空间整体琥珀化，
      // 冷紫档案光沉淀为人类记忆的暖调——"把什么留给未来"已作答
      { id: 'amber', when: (ctx) => _flag(ctx, 'ending'), patch: {
        fog:     { color: 0x15100a },
        ambient: { color: 0xe8b96f, intensity: 0.45 },
        key:     { color: 0xf0cf9a, intensity: 0.85 },
        floor:   { color: 0x161009 },
      } },
      // 07 身份状态转为「争议」（flags.identityDisputed，关卡4结束）：
      // 紫调加深、雾墙收近——档案空间开始不再中立
      { id: 'disputed', when: (ctx) => _flag(ctx, 'identityDisputed'), patch: {
        fog:     { near: 5, far: 18 },
        ambient: { color: 0x9a86d8, intensity: 0.55 },
        key:     { color: 0xc4b4f4, intensity: 1.0 },
      } },
    ],
  },

  // 林屿公寓 — 深夜居所，暖琥珀台灯光晕 + 微弱紫调环境
  apartment: {
    id: 'apartment',
    name: '林屿公寓',
    backdrop: 'assets/img/scene-apartment.jpg',
    fog:     { color: 0x141009, near: 5, far: 20 },
    ambient: { color: 0x8b7fd4, intensity: 0.28 },
    key:     { color: 0xffd9a0, intensity: 0.85, pos: [-2, 4, 2] },
    floor:   { color: 0x161009 },
    particles: 'dust',
    characters: [
      // 林屿：存在链闭合、档案创建（flags.linyuProfile，关卡1）后，
      // 「不存在的人」的全息影像才在自己的公寓里显影
      // 林屿：左舷避让。原 [-1.2,1.5,-3.6] 方位角 -9.0°（半径7.69），投影
      // [-16.0°,-2.0°] 覆盖 R-03（-6.5°）并截胡点击。现位方位角 -31.9°
      // （半径8.13），投影 [-38.5°,-25.4°]：距最近热点 R-01（-17.0°）边缘
      // 间距 8.4°≈1.3m，R-01~R-04 全部无重叠。
      { id: 'linyu', img: 'assets/img/char-linyu.jpg', pos: [-4.3, 1.5, -2.9], height: 2.5, label: '林屿',
        when: (ctx) => _flag(ctx, 'linyuProfile') },
    ],
    hotspots: [],
    stages: [
      // 档案创建：房间被回忆的暖光点亮——终端第一次承认「林屿：存在」
      { id: 'profile', when: (ctx) => _flag(ctx, 'linyuProfile'), patch: {
        fog:     { color: 0x1a130a },
        ambient: { color: 0xd8a86a, intensity: 0.4 },
        key:     { color: 0xffc98a, intensity: 1.15 },
        floor:   { color: 0x1a1209 },
      } },
      // 证据过半（R-01~R-04 任意 ≥2 件归档）：台灯更亮，细节逐一显影
      { id: 'gathering', when: (ctx) => _evCount(ctx, L1_RELICS) >= 2, patch: {
        ambient: { color: 0x9a8fb8, intensity: 0.34 },
        key:     { intensity: 1.0 },
        floor:   { color: 0x181108 },
      } },
    ],
  },

  // 小满生日房 — 真实 3D 房间模式（rooms/birthday.js 自建墙体/地板/窗/
  // 家具/实战灯光），可走动探索；小满为定制立体人偶（chars/xiaoman.js）。
  // 房间净尺寸 5.5(z) × 4.5(x) × 2.8(y)：x∈[-2.25,2.25] z∈[-2.75,2.75]
  // 左墙(x=-2.25) 大窗看澜城雨夜；门在前墙(z=+2.75) x≈1.6；
  // 生日桌中心 (-0.15,~0.78,-0.95)；小满坐在近侧拉开的椅子 (-0.6,0,-0.05)。
  birthday: {
    id: 'birthday',
    name: '小满生日房',
    room: 'birthday',                       // 房间构建器（替代背景圆柱/圆盘地/props）
    spawn: [0.9, 0, 2.2],                   // 出生点：门口，面向生日桌（-z）
    bounds: { x: [-1.95, 1.95], z: [-2.45, 2.45] },  // 矩形行走边界（四墙内缩）
    fog:     { color: 0x141010, near: 10, far: 32 },
    ambient: { color: 0xffd2a0, intensity: 0.22 },
    key:     { color: 0xffdcb0, intensity: 0.25, pos: [1.5, 3.5, 1] },
    particles: 'none',                      // 尘埃由房间自建（柔和金色）
    characters: [
      // 小满：坐姿立体人偶，背对入口（面朝桌子/-z），无悬浮名字标签
      { id: 'xiaoman', builder: 'xiaoman', pos: [-0.6, 0, -0.02], faceYaw: 3.14, height: 1.08 },
    ],
    hotspots: [],
    stages: [
      // 小满语音被妥善保存（flags.xiaomanSaved，关卡4情绪反应测试）：
      // 烛光更暖——这段语音有人守护
      { id: 'kept', when: (ctx) => _flag(ctx, 'xiaomanSaved'), patch: {
        ambient: { intensity: 0.3 },
        key:     { color: 0xffc988, intensity: 0.32 },
      } },
    ],
  },

  // 旧城区楼梯间 — 白噪次夜 01:04 停电雨夜（房间模式，方案见 docs/OLDTOWN_ROOM_REDESIGN.md）
  // 周岚离线保存证据的那夜；门在前墙 x≈-1.4（左开），上行楼梯在右区（视觉のみ）
  oldtown: {
    id: 'oldtown',
    name: '旧城区楼梯间',
    room: 'oldtown',                        // 房间构建器（替代背景圆柱/圆盘地/props）
    spawn: [0.9, 0, 2.2],                   // 出生点：门口，面向楼梯间深处（-z）
    bounds: { x: [-1.95, 1.95], z: [-2.45, 2.45] },  // 矩形行走边界（四墙内缩）
    fog:     { color: 0x0a0f16, near: 8, far: 26 },
    ambient: { color: 0x5a6f95, intensity: 0.18 },
    key:     { color: 0x7fa0d8, intensity: 0.16, pos: [-3, 5, 1] },
    particles: 'none',
    characters: [
      { id: 'zhoulan', builder: 'zhoulan', pos: [-0.9, 0, 0.7], faceYaw: 0.4, height: 1.68 },
    ],
    hotspots: [],
    stages: [
      // 结局已记录：雨停了，楼梯间天光微亮——等待过一句话的地方终于放晴
      { id: 'afterRain', when: (ctx) => _flag(ctx, 'ending'), patch: {
        fog:     { color: 0x0e131b },
        ambient: { color: 0x7f90a8, intensity: 0.28 },
        key:     { color: 0xa8c0dc, intensity: 0.3, pos: [-3, 5, 1] },
      } },
    ],
  },

  // 应急指挥中心 — 冷白主调 + 小面积应急橙（橙调由热点状态色与玫红警示点缀承担）
  command: {
    id: 'command',
    name: '应急指挥中心',
    backdrop: 'assets/img/scene-command.jpg',
    fog:     { color: 0x0b0d10, near: 6, far: 22 },
    ambient: { color: 0xb8c4d4, intensity: 0.45 },
    key:     { color: 0xe8eef8, intensity: 0.85, pos: [0, 5, 3] },
    floor:   { color: 0x0d1014 },
    particles: 'screen',
    characters: [
      // 罗峥：右舷避让。原 [1.4,1.5,-4.2] 方位角 +9.7°（半径8.32），投影
      // [+2.8°,+16.6°] 覆盖 level2 注入的 R-08（+5.0°）与 R-10 旧位（+8.1°）
      // 并截胡点击。现位方位角 +35.9°（半径8.02），投影 [28.7°,43.1°]：距最近
      // 热点 R-09（+19.7°）边缘间距 9.0°≈1.4m，R-06~R-10 全部无重叠。
      // 注：第九波 R-10 已挪至左舷 [-6.0,1.3,-4.5]（-35.2°）；本广告牌投影
      // 与 R-09 之间仅余 ~9° 窗口，右侧新增点位须先核该窗口。
      { id: 'luozheng', img: 'assets/img/char-luozheng.jpg', pos: [4.7, 1.5, -2.5], height: 2.7, label: '罗峥' },
    ],
    hotspots: [],
    stages: [
      // 预录音真相归档（R-09，关卡2C）：周岚证词不成立、有人伪造时间线——
      // 指挥中心进入告警态，冷白里压进低饱和玫红
      { id: 'alert', when: (ctx) => _hasEv(ctx, 'R-09'), patch: {
        fog:     { color: 0x110b0e },
        ambient: { color: 0xb08a96, intensity: 0.5 },
        key:     { color: 0xf0d0c8, intensity: 0.8 },
        floor:   { color: 0x120d10 },
      } },
      // 灾害压力汇聚（R-06/R-07/R-08 任意 ≥2 件归档）：
      // 新闻/医院/海堤三方告警同屏，冷白主调透进应急暖调
      { id: 'pressure', when: (ctx) => _evCount(ctx, ['R-06', 'R-07', 'R-08']) >= 2, patch: {
        ambient: { color: 0xb8b4ac, intensity: 0.5 },
        key:     { color: 0xf0e4cc, intensity: 0.9 },
      } },
    ],
  },

  // 儿童手术室 — 青绿无菌冷调 + 暖色备用灯
  // 儿童手术室 — 白噪当夜 23:51 备用电源危机（房间模式，方案见 docs/HOSPITAL_ROOM_REDESIGN.md）
  // 手术台中心 (-0.2,~0.85,-0.9)；顾清禾站立麻醉机旁 (-1.05,0,-1.15)；门在前墙 x≈1.6
  hospital: {
    id: 'hospital',
    name: '儿童手术室',
    room: 'hospital',                       // 房间构建器（替代背景圆柱/圆盘地/props）
    spawn: [0.9, 0, 2.2],                   // 出生点：门口，面向手术台（-z）
    bounds: { x: [-1.95, 1.95], z: [-2.45, 2.45] },  // 矩形行走边界（四墙内缩）
    fog:     { color: 0x0c1211, near: 8, far: 26 },
    ambient: { color: 0x7fb5a8, intensity: 0.2 },
    key:     { color: 0xbfe8dd, intensity: 0.18, pos: [1.5, 3.5, 1] },
    particles: 'none',
    characters: [
      // 顾清禾：站姿立体人偶，麻醉机旁 3/4 背侧对入口，无悬浮名字标签
      { id: 'guqinghe', builder: 'guqinghe', pos: [-1.05, 0, -1.15], faceYaw: 3.6, height: 1.65 },
    ],
    hotspots: [],
    stages: [
      // 罗峥应急录音归档（R-12，关卡3）：医院当夜的十二分钟被理解，
      // 备用灯转暖——危机过去后的手术室（与状态机 dawn 态语义一致）
      { id: 'warm', when: (ctx) => _hasEv(ctx, 'R-12'), patch: {
        ambient: { color: 0x8fb8a6, intensity: 0.26 },
        key:     { intensity: 0.24 },
      } },
    ],
  },

  // B17 走廊 — 冷青基调 + 玫红警示点缀（玫红由热点状态色承担）
  b17corridor: {
    id: 'b17corridor',
    name: 'B17走廊',
    backdrop: 'assets/img/scene-b17corridor.jpg',
    fog:     { color: 0x070d10, near: 5, far: 20 },
    ambient: { color: 0x5fb3b8, intensity: 0.4 },
    key:     { color: 0x8fe0e6, intensity: 0.7, pos: [0, 4.5, 2] },
    floor:   { color: 0x080d10 },
    particles: 'screen',
    characters: [
      // 程野：左舷避让。原 [-1.5,1.5,-4.0] 方位角 -10.6°（半径8.14），投影
      // [-17.4°,-3.8°] 覆盖 level5 注入的 R-17（-9.6°）并截胡点击。
      // 现位方位角 -25.3°（半径7.97），投影 [-32.3°,-18.3°]：距 R-17 边缘
      // 间距 8.7°≈1.7m，R-17/R-18 均无重叠。
      { id: 'chengye', img: 'assets/img/char-chengye.jpg', pos: [-3.4, 1.5, -3.2], height: 2.6, label: '程野' },
    ],
    hotspots: [],
    stages: [
      // B17 最后录像恢复（R-17，关卡5）：林屿自述全部听完，
      // 警示冷青沉淀为真相后的灰蓝，屏幕噪点落定
      { id: 'video', when: (ctx) => _hasEv(ctx, 'R-17'), patch: {
        fog:     { color: 0x0a0d12 },
        ambient: { color: 0x7a8ea0, intensity: 0.45 },
        key:     { color: 0xd8dce0, intensity: 0.75 },
        particles: 'dust',
      } },
    ],
  },

  // B17 核心机房 — 冷青强光 + 玫红警示点缀（玫红由热点状态色承担）
  b17core: {
    id: 'b17core',
    name: 'B17核心机房',
    backdrop: 'assets/img/scene-b17core.jpg',
    fog:     { color: 0x060c10, near: 6, far: 22 },
    ambient: { color: 0x4fa8b0, intensity: 0.45 },
    key:     { color: 0xa8e8ee, intensity: 0.8, pos: [-2, 5, 2] },
    floor:   { color: 0x070c10 },
    particles: 'screen',
    characters: [
      // 林屿：最高权限字段恢复（R-13，关卡3，第一大反转）后，
      // 执行者的全息影像才在核心机房显影
      // 林屿：右舷避让。原 [1.6,1.5,-3.4] 方位角 +12.2°（半径7.57），投影
      // [+5.1°,+19.3°] 覆盖 level3 注入的 R-12 罗峥应急录音（+11.3°）并截胡
      // 点击。现位方位角 +27.6°（半径7.78），投影 [20.7°,34.4°]：距 R-12
      // 边缘间距 9.4°≈1.5m，R-11/R-12 均无重叠。
      { id: 'linyu', img: 'assets/img/char-linyu.jpg', pos: [3.6, 1.5, -2.9], height: 2.5, label: '林屿',
        when: (ctx) => _hasEv(ctx, 'R-13') },
    ],
    hotspots: [],
    stages: [
      // 执行者揭晓（R-13）：冷青机房转入玫红警示态——
      // 输入最高权限的人不是穹顶，不是罗峥，是林屿本人
      { id: 'truth', when: (ctx) => _hasEv(ctx, 'R-13'), patch: {
        fog:     { color: 0x13060c },
        ambient: { color: 0xa85a72, intensity: 0.5 },
        key:     { color: 0xe0497a, intensity: 0.65 },
        floor:   { color: 0x0e070c },
      } },
    ],
  },

  // 穹顶系统 — 低饱和蓝紫，屏幕光点闪烁
  dome: {
    id: 'dome',
    name: '穹顶系统',
    backdrop: 'assets/img/scene-dome.jpg',
    fog:     { color: 0x0d0c16, near: 6, far: 24 },
    ambient: { color: 0x7a76b8, intensity: 0.4 },
    key:     { color: 0x9a94e0, intensity: 0.7, pos: [2, 5, 1] },
    floor:   { color: 0x100e1a },
    particles: 'screen',
    characters: [],
    hotspots: [],
    stages: [
      // 白噪方案归档（R-11，关卡3）：穹顶界面进入「稳定性恢复中」态——
      // 清晰路径变成大面积留白，屏幕光点熄灭
      { id: 'whitenoise', when: (ctx) => _hasEv(ctx, 'R-11'), patch: {
        fog:     { color: 0x13131c },
        ambient: { color: 0xb0b4c4, intensity: 0.55 },
        key:     { color: 0xd4d8e4, intensity: 0.6 },
        floor:   { color: 0x12111c },
        particles: 'none',
      } },
    ],
  },

  // 澜城全景 — 冷蓝雨夜（结局环境）
  city: {
    id: 'city',
    name: '澜城全景',
    backdrop: 'assets/img/scene-city.jpg',
    fog:     { color: 0x090d14, near: 7, far: 26 },
    ambient: { color: 0x5a6f95, intensity: 0.45 },
    key:     { color: 0x88a8e0, intensity: 0.75, pos: [3, 5, 2] },
    floor:   { color: 0x0a0d13 },
    particles: 'rain',
    characters: [
      // 隐藏结局「承认07」（flags.ending === 'ack07'）：07 以独立身份留下，
      // 不再使用林屿的名字——澜城夜色里只剩编号 07
      { id: 'sys07', img: 'assets/img/char-sys07.jpg', pos: [1.8, 1.5, -3.6], height: 2.6, label: '07',
        when: (ctx) => _flagEq(ctx, 'ending', 'ack07') },
    ],
    hotspots: [],
    stages: [
      // 承认07结局：雨夜城市透出暖紫微光——意识获得了证词
      { id: 'ack07', when: (ctx) => _flagEq(ctx, 'ending', 'ack07'), patch: {
        fog:     { color: 0x0e0c16 },
        ambient: { color: 0x9a86c8, intensity: 0.5 },
        key:     { color: 0xc8b0e0, intensity: 0.8 },
        particles: 'dust',
      } },
    ],
  },
};

// 叙事场景 → 3D 环境映射（契约固定值，勿随意改动）
export const ACT_ENV = {
  prologue: 'hub',
  level1: 'apartment',
  level2: 'command',
  level3: 'b17core',
  level4: 'hub',
  level5: 'b17corridor',
  world3d: 'hub',
};

// 根据游戏状态解析当前应呈现的 3D 环境：
// 结局已记录（flags.ending）→ 'city'；否则按 ACT_ENV 映射，缺省回退 'hub'。
// 防御式读取：兼容 Game 实例（flags 在 state.flags）与裸状态对象两种形态，
// game/state/flags 任一缺失均不抛错。
export function resolveEnv(game) {
  const flags = (game && game.flags) || (game && game.state && game.state.flags) || {};
  if (flags.ending) return 'city';
  const scene = game && game.state && game.state.scene;
  return ACT_ENV[scene] || 'hub';
}

// ============================================================
// resolveEnvVariant(envId, ctx) — 剧情阶段变体解析（任务A）
//
// 契约（engine3d.resolveEnvConfig 调用方）：
//   · ctx 为游戏状态快照 { scene, flags, evidence, vars }（对象引用，只读），
//     由 index.html 经 World3D.setContextProvider 注入；Node 测试为 null。
//   · ctx 为 null → 返回 null：保持静态行为，Node 测试零影响。
//   · 返回 truthy 配置对象 → 引擎直接使用；抛错/返回空 → 回退静态配置。
//
// 行为：
//   1. 基于当前「活」的 ENVIRONMENTS[envId] 浅拷贝（world3d 会动态改写
//      hub.hotspots 后再 load——绝不可从冻结副本重建，否则动态注入丢失）；
//   2. stages 有序数组取第一个 when(ctx) 命中的阶段，patch 浅合并进拷贝
//      （只覆盖氛围字段 fog/ambient/key/floor/particles/backdrop，
//      不碰 hotspots/characters/props）；
//   3. characters 按 when(ctx) 过滤（无 when 恒出现；when 异常视为不出现）；
//   4. 返回对象挂 __stage（命中阶段 id 或 'base'，不可枚举），
//      供 explore-bridge 热刷新比对；engine3d 原样使用 cfg，多余字段无害。
// ============================================================
export function resolveEnvVariant(envId, ctx) {
  if (!ctx) return null; // Node / 无上下文：静态回退
  const base = ENVIRONMENTS[envId];
  if (!base) return null; // 未知环境：交回引擎静态回退路径

  const cfg = { ...base };

  // ---------- 阶段变体：第一个命中的 stage ----------
  let stageId = 'base';
  const stages = Array.isArray(base.stages) ? base.stages : [];
  for (const st of stages) {
    if (!st || typeof st.when !== 'function' || !st.patch) continue;
    let hit = false;
    try { hit = !!st.when(ctx); } catch (_) { hit = false; } // when 必须为纯函数；异常视为未命中
    if (!hit) continue;
    stageId = st.id || 'stage';
    const p = st.patch;
    // 子对象类氛围字段做一层合并（patch 可只写要改的键，如 key.intensity）
    for (const k of ['fog', 'ambient', 'key', 'floor']) {
      if (p[k] && typeof p[k] === 'object') {
        cfg[k] = { ...(base[k] || {}), ...p[k] };
      }
    }
    if (p.backdrop !== undefined) cfg.backdrop = p.backdrop;
    if (p.particles !== undefined) cfg.particles = p.particles;
    break; // 只取第一个命中
  }

  // ---------- 人物按剧情条件出现 ----------
  if (Array.isArray(base.characters)) {
    cfg.characters = base.characters.filter((ch) => {
      if (!ch || typeof ch.when !== 'function') return true; // 无 when 恒出现
      try { return !!ch.when(ctx); } catch (_) { return false; }
    });
  }

  // 命中阶段标记（不可枚举，供热刷新比对）
  Object.defineProperty(cfg, '__stage', {
    value: stageId, enumerable: false, configurable: true,
  });
  return cfg;
}
