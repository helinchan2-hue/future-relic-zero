// ============================================================
// props/birthday.js — 小满生日房道具描述符
// 角色标签：场景道具设计师_A（枢纽/公寓/生日房）
// 纯数据文件：零 import，仅 export const PROPS。
//
// 设计呼应 assets/img/scene-birthday.jpg：
//   餐桌 + 双层生日蛋糕（烛光 light + 火苗 glow）+ 生日帽
//   + 橙汁杯 + 发光平板 + 礼物盒 + 悬浮气球（球+绳）
//   + 墙面彩旗，暖琥珀烛光基调。
// 坐标约定：地面 y=0；半径 2 内无道具；
//   餐桌居中偏左 (-0.6,-5.6)，桌面物件低于 y≈1.35 且体量小，
//   气球/彩旗均在 y≥2.4 高于视线，热点弧带保持通透。
// 人物小满 (0.8,1.4,-3.2)：xz 距离 1m 内无实体道具（最近餐桌约 2.8m）。
// 配色：人类琥珀 0xe8b96f / 烛光 0xffb35c / 玫红 0xe0497a / 系统紫 0x8b7fd4。
// ============================================================

export const PROPS = [
  // ---- 餐桌（桌体 + 浅色桌布，呼应画面星星桌布） ----
  { t: 'box', size: [2.4, 0.72, 1.2], pos: [-0.6, 0, -5.6], color: 0x2a1e14, rough: 0.85 },
  { t: 'box', size: [2.5, 0.05, 1.3], pos: [-0.6, 0.72, -5.6], color: 0xcbb493, rough: 0.95 },

  // ---- 生日蛋糕：托盘 + 双层糕体 ----
  { t: 'cyl', rt: 0.36, rb: 0.36, h: 0.03, pos: [-0.9, 0.77, -5.6], color: 0xd9d2c4, rough: 0.3, metal: 0.6 },
  { t: 'cyl', rt: 0.27, rb: 0.3, h: 0.2, pos: [-0.9, 0.8, -5.6], color: 0xb87a94, rough: 0.6 },
  { t: 'cyl', rt: 0.17, rb: 0.19, h: 0.12, pos: [-0.9, 1.0, -5.6], color: 0xd9a8bd, rough: 0.6 },
  // 三根蜡烛
  { t: 'cyl', rt: 0.015, rb: 0.015, h: 0.1, pos: [-1.05, 1.12, -5.55], color: 0xe8b96f, emissive: 0xe8b96f, ei: 0.3, rough: 0.5 },
  { t: 'cyl', rt: 0.015, rb: 0.015, h: 0.1, pos: [-0.9, 1.12, -5.72], color: 0xe0497a, emissive: 0xe0497a, ei: 0.3, rough: 0.5 },
  { t: 'cyl', rt: 0.015, rb: 0.015, h: 0.1, pos: [-0.76, 1.12, -5.5], color: 0xe8b96f, emissive: 0xe8b96f, ei: 0.3, rough: 0.5 },
  // 烛火光晕 + 烛光点光源
  { t: 'glow', size: [0.34, 0.14], pos: [-0.9, 1.28, -5.6], color: 0xffc46b, opacity: 0.85 },
  { t: 'light', color: 0xffb35c, intensity: 2.5, dist: 3.5, pos: [-0.9, 1.35, -5.6] },

  // ---- 桌面小物：生日帽 / 橙汁杯 / 发光平板（呼应画面右侧平板） ----
  { t: 'cyl', rt: 0.02, rb: 0.2, h: 0.38, pos: [0.15, 0.77, -5.9], rot: [0, 0, 0.06], color: 0x8b7fd4, emissive: 0x8b7fd4, ei: 0.25, rough: 0.7 },
  { t: 'cyl', rt: 0.06, rb: 0.05, h: 0.14, pos: [-1.55, 0.77, -5.35], color: 0xe8a54b, rough: 0.2, opacity: 0.75 },
  { t: 'box', size: [0.34, 0.02, 0.24], pos: [0.3, 0.77, -5.2], rot: [0, 0.5, 0], color: 0x171008, rough: 0.4, metal: 0.4 },
  { t: 'glow', size: [0.3, 0.2], pos: [0.3, 0.785, -5.2], rot: [-Math.PI / 2, 0, 0], color: 0x8b7fd4, opacity: 0.6 },

  // ---- 礼物盒（玫红 + 琥珀缎带 / 紫 + 琥珀缎带 / 暗琥珀） ----
  { t: 'box', size: [0.45, 0.35, 0.45], pos: [2.8, 0, -4.7], color: 0xe0497a, rough: 0.6 },
  { t: 'box', size: [0.08, 0.36, 0.47], pos: [2.8, 0, -4.7], color: 0xe8b96f, emissive: 0xe8b96f, ei: 0.4, rough: 0.5 },
  { t: 'box', size: [0.4, 0.5, 0.4], pos: [3.5, 0, -5.4], color: 0x8b7fd4, rough: 0.6 },
  { t: 'box', size: [0.08, 0.52, 0.42], pos: [3.5, 0, -5.4], color: 0xe8b96f, emissive: 0xe8b96f, ei: 0.4, rough: 0.5 },
  { t: 'box', size: [0.55, 0.28, 0.55], pos: [-3.3, 0, -5.1], rot: [0, 0.3, 0], color: 0x3a2c1c, emissive: 0xe8b96f, ei: 0.25, rough: 0.7 },

  // ---- 悬浮气球（球体近似 + 细绳，均在视线之上） ----
  { t: 'cyl', rt: 0.16, rb: 0.2, h: 0.32, seg: 8, pos: [3.2, 2.6, -4.2], color: 0xe0497a, emissive: 0xe0497a, ei: 0.3, rough: 0.35, opacity: 0.95 },
  { t: 'box', size: [0.015, 1.2, 0.015], pos: [3.2, 1.4, -4.2], color: 0x6b5a44, rough: 0.9 },
  { t: 'cyl', rt: 0.17, rb: 0.21, h: 0.34, seg: 8, pos: [-3.6, 2.9, -3.8], color: 0xe8b96f, emissive: 0xe8b96f, ei: 0.3, rough: 0.35, opacity: 0.95 },
  { t: 'box', size: [0.015, 1.3, 0.015], pos: [-3.6, 1.6, -3.8], color: 0x6b5a44, rough: 0.9 },
  { t: 'cyl', rt: 0.15, rb: 0.19, h: 0.3, seg: 8, pos: [4.5, 2.4, -0.5], color: 0x8b7fd4, emissive: 0x8b7fd4, ei: 0.3, rough: 0.35, opacity: 0.95 },
  { t: 'box', size: [0.015, 1.1, 0.015], pos: [4.5, 1.3, -0.5], color: 0x6b5a44, rough: 0.9 },

  // ---- 墙面彩旗（横绳 + 三面旗，呼应画面星星挂饰墙） ----
  { t: 'box', size: [6.5, 0.02, 0.02], pos: [0, 2.85, -7.6], color: 0x6b5a44, rough: 0.9 },
  { t: 'plane', size: [0.3, 0.34], pos: [-2.0, 2.62, -7.55], rot: [0.12, 0, 0], color: 0xe0497a, emissive: 0xe0497a, ei: 0.3, rough: 0.8, double: true },
  { t: 'plane', size: [0.3, 0.34], pos: [-0.7, 2.6, -7.55], rot: [0.1, 0, 0], color: 0xe8b96f, emissive: 0xe8b96f, ei: 0.3, rough: 0.8, double: true },
  { t: 'plane', size: [0.3, 0.34], pos: [0.7, 2.63, -7.55], rot: [0.14, 0, 0], color: 0x8b7fd4, emissive: 0x8b7fd4, ei: 0.3, rough: 0.8, double: true },

  // ---- 右侧暖光落地灯（只放光源，剪影由背景承担） ----
  { t: 'light', color: 0xffb35c, intensity: 3.5, dist: 6, pos: [5.5, 1.2, -3.0] },

  // ---- 叙事细节增补（小满生日房：八岁的见证者） ----
  // 空椅子（桌子远侧，爸爸没有回来的位置，叙事核心）
  { t: 'box', size: [0.42, 0.4, 0.4], pos: [-1.7, 0, -6.7], color: 0x241a12, rough: 0.85 },
  { t: 'box', size: [0.4, 0.55, 0.07], pos: [-1.7, 0.4, -6.9], rot: [-0.08, 0, 0], color: 0x241a12, rough: 0.85 },
  // 小满的手绘城市地图两幅（人物设定：爱画不存在的城市地图，贴后墙彩旗下方）
  { t: 'plane', size: [0.6, 0.45], pos: [-2.6, 1.55, -7.58], rot: [0.05, 0, 0.03], color: 0xd8c8a0, emissive: 0xe8b96f, ei: 0.2, rough: 0.9, double: true },
  { t: 'plane', size: [0.5, 0.4], pos: [2.4, 1.5, -7.58], rot: [0.06, 0, -0.04], color: 0xd0c09a, emissive: 0xe8b96f, ei: 0.18, rough: 0.9, double: true },
  // 贴满纸质贴纸的城市地图册（人物母题：小满常抱的一册，放地毯上）
  { t: 'box', size: [0.32, 0.04, 0.24], pos: [0.9, 0, -4.3], rot: [0, 0.5, 0], color: 0x8a6a8a, rough: 0.9 },
  { t: 'glow', size: [0.05, 0.05], pos: [0.85, 0.045, -4.25], rot: [-Math.PI / 2, 0, 0], color: 0xe0497a, opacity: 0.5 },
  { t: 'glow', size: [0.04, 0.04], pos: [0.98, 0.045, -4.35], rot: [-Math.PI / 2, 0, 0], color: 0xe8b96f, opacity: 0.5 },
  // 分格餐盘：胡萝卜与米饭严格分开（呼应 R-15"不让胡萝卜碰到米饭"）
  { t: 'cyl', rt: 0.13, rb: 0.11, h: 0.025, pos: [0.35, 0.77, -5.75], color: 0xd9d2c4, rough: 0.5 },
  { t: 'box', size: [0.07, 0.02, 0.05], pos: [0.29, 0.795, -5.78], color: 0xc8783a, rough: 0.8 },
  { t: 'box', size: [0.06, 0.02, 0.05], pos: [0.42, 0.795, -5.72], color: 0xe8e0d0, rough: 0.9 },
  // 儿童记忆手环（人物设定：外观像普通织物腕带，桌面小环）
  { t: 'ring', r: 0.055, tube: 0.015, pos: [-0.2, 0.8, -5.15], rot: [Math.PI / 2, 0, 0], color: 0x9a7a5a, rough: 0.95 },
  // 星形纸夹（人物母题，桌沿暖光小点）
  { t: 'glow', size: [0.06, 0.06], pos: [-0.5, 0.79, -5.05], rot: [-Math.PI / 2, 0, 0.4], color: 0xe8b96f, opacity: 0.6 },
  // 未发送语音的手机（呼应 R-05：发送失败，玫红微光，右侧矮凳上）
  { t: 'box', size: [0.45, 0.42, 0.45], pos: [2.2, 0, -3.2], color: 0x2a1e14, rough: 0.85 },
  { t: 'box', size: [0.09, 0.015, 0.17], pos: [2.2, 0.42, -3.2], rot: [0, -0.4, 0], color: 0x171008, rough: 0.4, metal: 0.4 },
  { t: 'glow', size: [0.07, 0.13], pos: [2.2, 0.44, -3.2], rot: [-Math.PI / 2, 0, -0.4], color: 0xe0497a, opacity: 0.35 },
  // 拆开的礼物包装纸碎片（地面两片，生日散场痕迹）
  { t: 'plane', size: [0.3, 0.24], pos: [3.0, 0.02, -4.2], rot: [-Math.PI / 2, 0, 0.5], color: 0xa85a72, rough: 0.9, double: true },
  { t: 'plane', size: [0.26, 0.2], pos: [2.4, 0.02, -5.2], rot: [-Math.PI / 2, 0, -0.7], color: 0x7a68a8, rough: 0.9, double: true },
  // 蜡笔两支（画地图的工具，地毯边）
  { t: 'cyl', rt: 0.012, rb: 0.012, h: 0.09, pos: [1.35, 0.02, -4.0], rot: [0, 0, Math.PI / 2], color: 0xe0497a, rough: 0.8 },
  { t: 'cyl', rt: 0.012, rb: 0.012, h: 0.08, pos: [1.5, 0.02, -4.1], rot: [0, 0.4, Math.PI / 2], color: 0xe8b96f, rough: 0.8 },
  // 斜挂的第二绳拉花（高于视线，左侧斜角）
  { t: 'box', size: [3.0, 0.02, 0.02], pos: [-2.8, 2.5, -5.4], rot: [0, 0.35, 0.12], color: 0x6b5a44, rough: 0.9 },
  { t: 'plane', size: [0.26, 0.3], pos: [-3.4, 2.32, -5.1], rot: [0.12, 0.35, 0], color: 0xe8b96f, emissive: 0xe8b96f, ei: 0.25, rough: 0.8, double: true },
  { t: 'plane', size: [0.26, 0.3], pos: [-2.3, 2.38, -5.7], rot: [0.1, 0.35, 0], color: 0xe0497a, emissive: 0xe0497a, ei: 0.25, rough: 0.8, double: true },
  // 切过的蛋糕纸盘与叉子（呼应语音"蛋糕已经切了"）
  { t: 'cyl', rt: 0.09, rb: 0.075, h: 0.02, pos: [-1.35, 0.77, -5.3], color: 0xd9d2c4, rough: 0.6 },
  { t: 'box', size: [0.02, 0.01, 0.12], pos: [-1.3, 0.79, -5.28], rot: [0, 0.7, 0], color: 0xb8b0a0, rough: 0.4, metal: 0.5 },
];
