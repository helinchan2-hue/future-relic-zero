// hospital 儿童手术室道具集 — 青绿无菌冷调 + 琥珀暖色备用灯
// 纯数据文件，零 import。坐标约定：地面 y=0，玩家区半径 2 内空旷。
// 人物：顾清禾 @ (-1.0, 1.5, -3.8)，周围 1m 内无实体道具。
export const PROPS = [
  // ── 手术台（右侧，避开人物与热点视线）──
  { t: 'cyl', rt: 0.35, rb: 0.5, h: 0.7, pos: [2.3, 0, -5.6], color: 0x3d4a48, rough: 0.4, metal: 0.6 },
  { t: 'box', size: [1.0, 0.22, 2.1], pos: [2.3, 0.7, -5.6], color: 0x2e4f47, rough: 0.7, metal: 0.05 },
  { t: 'box', size: [0.5, 0.12, 0.35], pos: [2.3, 0.92, -6.35], color: 0x9fb8b0, rough: 0.9, metal: 0 },
  { t: 'glow', size: [0.9, 0.06], pos: [2.3, 0.35, -4.62], color: 0x7fd4c8, opacity: 0.35 },

  // ── 无影灯（ring + 点光源 + 吊杆）──
  { t: 'ring', r: 0.55, tube: 0.09, pos: [2.3, 2.9, -5.6], color: 0x555f5c, emissive: 0xd8f2ea, ei: 1.6 },
  { t: 'light', pos: [2.3, 2.7, -5.6], color: 0xd8f2ea, intensity: 0.9, dist: 6 },
  { t: 'cyl', rt: 0.05, rb: 0.05, h: 1.6, pos: [2.3, 2.98, -5.6], color: 0x46524f, rough: 0.5, metal: 0.5 },

  // ── 监护仪推车（青绿 glow 屏幕）──
  { t: 'box', size: [0.55, 0.95, 0.45], pos: [-2.7, 0, -5.2], color: 0x37434f, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.66, 0.5, 0.06], pos: [-2.7, 1.28, -5.08], rot: [0, 0.15, 0], color: 0x141c1a, rough: 0.6, metal: 0.3 },
  { t: 'glow', size: [0.6, 0.42], pos: [-2.7, 1.5, -5.04], rot: [0, 0.15, 0], color: 0x7fd4c8, opacity: 0.75 },

  // ── 输液架 ──
  { t: 'cyl', rt: 0.03, rb: 0.03, h: 1.8, pos: [3.4, 0, -4.4], color: 0x8a9490, rough: 0.35, metal: 0.7 },
  { t: 'cyl', rt: 0.22, rb: 0.28, h: 0.06, pos: [3.4, 0, -4.4], color: 0x6a7470, rough: 0.5, metal: 0.6 },
  { t: 'glow', size: [0.16, 0.24], pos: [3.34, 1.55, -4.4], color: 0xbfe8dc, opacity: 0.6 },

  // ── 器械柜（左后墙）──
  { t: 'box', size: [1.8, 2.0, 0.55], pos: [-4.6, 0, -6.8], rot: [0, 0.5, 0], color: 0x2c3a38, rough: 0.6, metal: 0.4 },
  { t: 'glow', size: [1.5, 0.1], pos: [-4.35, 1.2, -6.5], rot: [0, 0.5, 0], color: 0x6fc4b8, opacity: 0.35 },

  // ── 暖色备用灯（琥珀，左侧矮柜上）──
  { t: 'box', size: [0.9, 0.72, 0.55], pos: [-4.3, 0, -2.4], color: 0x3a3228, rough: 0.8, metal: 0.1 },
  { t: 'glow', size: [0.22, 0.28], pos: [-4.3, 0.95, -2.4], color: 0xe8b96f, opacity: 0.85 },
  { t: 'light', pos: [-4.3, 1.15, -2.4], color: 0xe8b96f, intensity: 0.55, dist: 4.5 },

  // ── 儿童玩具熊剪影（矮柜上，剧情点）──
  { t: 'box', size: [0.26, 0.3, 0.18], pos: [-4.0, 0.72, -2.5], color: 0x7a5a3c, rough: 0.95, metal: 0 },
  { t: 'box', size: [0.16, 0.16, 0.14], pos: [-4.0, 1.02, -2.5], color: 0x8a6a48, rough: 0.95, metal: 0 },

  // ── 备用电源大屏（后墙，青绿全息）──
  { t: 'plane', size: [2.4, 1.3], pos: [-3.4, 1.9, -8.6], rot: [0, 0.25, 0], color: 0x0e1a18, rough: 0.9, metal: 0 },
  { t: 'glow', size: [2.2, 1.1], pos: [-3.4, 1.9, -8.55], rot: [0, 0.25, 0], color: 0x6fc4b8, opacity: 0.3 },

  // ── 器械托盘车 ──
  { t: 'box', size: [0.95, 0.05, 0.6], pos: [0.3, 0.85, -7.0], color: 0x9aa8a4, rough: 0.3, metal: 0.8 },
  { t: 'cyl', rt: 0.03, rb: 0.03, h: 0.85, pos: [0.0, 0, -7.0], color: 0x6a7470, rough: 0.4, metal: 0.7 },
  { t: 'cyl', rt: 0.03, rb: 0.03, h: 0.85, pos: [0.6, 0, -7.0], color: 0x6a7470, rough: 0.4, metal: 0.7 },
  { t: 'box', size: [0.2, 0.03, 0.05], pos: [0.3, 0.9, -7.0], color: 0xc8d4d0, rough: 0.25, metal: 0.9 },

  // ── 圆凳 ──
  { t: 'cyl', rt: 0.24, rb: 0.26, h: 0.5, pos: [3.6, 0, -6.9], color: 0x4a5a55, rough: 0.7, metal: 0.3 },

  // ── 儿童贴纸（左墙，玫红/琥珀小光片）──
  { t: 'glow', size: [0.18, 0.18], pos: [-5.3, 1.5, -4.2], rot: [0, 1.35, 0], color: 0xe0497a, opacity: 0.5 },
  { t: 'glow', size: [0.15, 0.15], pos: [-5.35, 1.9, -4.6], rot: [0, 1.35, 0], color: 0xe8b96f, opacity: 0.5 },

  // ── 右侧门缝光 ──
  { t: 'glow', size: [0.1, 1.7], pos: [5.6, 1.05, -6.6], rot: [0, -0.6, 0], color: 0x9fe0d4, opacity: 0.5 },

  // ── 叙事细节增补（白噪之夜的医院：23:51 备用能源告急）──
  // 备用电源告警灯（呼应 R-07 医院能源告警，后墙顶玫红小灯 + 微弱警示光）
  { t: 'box', size: [0.18, 0.12, 0.1], pos: [2.5, 3.05, -8.5], color: 0x2c3a38, rough: 0.6, metal: 0.4 },
  { t: 'glow', size: [0.14, 0.09], pos: [2.5, 3.2, -8.45], color: 0xe0497a, opacity: 0.65 },
  { t: 'light', pos: [2.5, 3.0, -8.2], color: 0xe0497a, intensity: 0.3, dist: 4 },
  // 顾清禾的纸质交接本与笔（人物母题：写满交接备注的纸质小册，矮柜上）
  { t: 'box', size: [0.2, 0.025, 0.15], pos: [-4.6, 0.72, -2.2], rot: [0, -0.3, 0], color: 0xd8d2c2, rough: 0.9 },
  { t: 'cyl', rt: 0.007, rb: 0.007, h: 0.12, pos: [-4.45, 0.72, -2.1], rot: [0, 0, 1.35], color: 0x3a4448, rough: 0.5 },
  // 纸质小太阳贴纸（人物母题：儿童患者送的，贴在监护仪边框）
  { t: 'glow', size: [0.07, 0.07], pos: [-2.43, 1.42, -5.0], rot: [0, 0.15, 0], color: 0xe8b96f, opacity: 0.7 },
  // 麻醉机（右侧手术台旁：主机 + 螺纹管 + 小屏微光）
  { t: 'box', size: [0.55, 1.15, 0.5], pos: [4.3, 0, -6.0], color: 0x37434f, rough: 0.5, metal: 0.5 },
  { t: 'cyl', rt: 0.035, rb: 0.035, h: 1.2, seg: 8, pos: [3.9, 0.75, -5.8], rot: [0, 0, 1.1], color: 0x5a6a64, rough: 0.6 },
  { t: 'glow', size: [0.3, 0.2], pos: [4.3, 0.95, -5.74], color: 0x7fd4c8, opacity: 0.5 },
  // 监护波形副屏（青绿细条，生命体征意象）
  { t: 'glow', size: [0.5, 0.06], pos: [-2.7, 1.3, -5.06], rot: [0, 0.15, 0], color: 0xbfe8dc, opacity: 0.55 },
  // 儿童感谢卡（左墙贴纸下方，稚嫩画痕的暖色卡片）
  { t: 'plane', size: [0.26, 0.2], pos: [-5.38, 1.15, -3.9], rot: [0, 1.35, 0.05], color: 0xd8c8a0, emissive: 0xe8b96f, ei: 0.2, rough: 0.9, double: true },
  // 输液袋第二组（支架另一侧小袋）
  { t: 'glow', size: [0.12, 0.18], pos: [3.47, 1.32, -4.42], color: 0xbfe8dc, opacity: 0.5 },
  // 应急手电（器械柜顶，停电备用的叙事呼应）
  { t: 'cyl', rt: 0.035, rb: 0.045, h: 0.16, pos: [-4.3, 2.0, -6.55], rot: [0, 0, Math.PI / 2], color: 0x3a4448, rough: 0.4, metal: 0.6 },
  // 手术器械包（托盘车上：布包 + 金属件）
  { t: 'box', size: [0.34, 0.06, 0.22], pos: [0.28, 0.9, -7.15], rot: [0, 0.2, 0], color: 0x5a7a70, rough: 0.9 },
  { t: 'box', size: [0.16, 0.02, 0.04], pos: [0.42, 0.96, -7.1], rot: [0, -0.3, 0], color: 0xc8d4d0, rough: 0.25, metal: 0.9 },
  // 洁净区地面警示线（琥珀贴地条，无菌边界）
  { t: 'glow', size: [2.0, 0.07], pos: [-1.5, 0.02, -4.6], rot: [-Math.PI / 2, 0, 0.1], color: 0xe8b96f, opacity: 0.22 },
  // 转运担架（右墙边，紧急转运意象）
  { t: 'box', size: [0.7, 0.07, 1.9], pos: [5.1, 0.42, -3.2], rot: [0, -0.15, 0], color: 0x46524f, rough: 0.5, metal: 0.5 },
  { t: 'cyl', rt: 0.025, rb: 0.025, h: 0.42, pos: [4.9, 0, -2.6], color: 0x3a4448, rough: 0.4, metal: 0.7 },
  { t: 'cyl', rt: 0.025, rb: 0.025, h: 0.42, pos: [5.3, 0, -3.8], color: 0x3a4448, rough: 0.4, metal: 0.7 },
  // 壁挂钟（后墙，白噪窗口 23:51 的时间意象）
  { t: 'cyl', rt: 0.18, rb: 0.18, h: 0.04, seg: 16, pos: [0.5, 2.6, -8.68], rot: [Math.PI / 2, 0, 0], color: 0x37434f, rough: 0.5, metal: 0.4 },
  { t: 'glow', size: [0.24, 0.24], pos: [0.5, 2.6, -8.65], color: 0xd8f2ea, opacity: 0.3 },
  // 消毒洗手液瓶（器械柜边，医护日常）
  { t: 'cyl', rt: 0.035, rb: 0.04, h: 0.14, pos: [-3.9, 2.0, -6.9], color: 0x9fb8b0, rough: 0.4, opacity: 0.85 },
  // 儿童拖鞋（手术台脚边，小患者的温度）
  { t: 'box', size: [0.09, 0.03, 0.2], pos: [1.7, 0, -4.7], rot: [0, 0.4, 0], color: 0xa88a6a, rough: 0.9 },
  { t: 'box', size: [0.09, 0.03, 0.2], pos: [1.85, 0, -4.85], rot: [0, 0.2, 0], color: 0xa88a6a, rough: 0.9 },
];
