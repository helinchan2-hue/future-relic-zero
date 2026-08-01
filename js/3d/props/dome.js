// 穹顶系统 DOME —— 低多边形道具描述符（纯数据，零 import）
// 色调：低饱和蓝紫（fog 0x0d0c16 / ambient 0x7a76b8 / key 0x9a94e0）
// 布局：中央全息投影台（z=-5，总高 ≤0.9，避开热点视线带 y1.1-1.7）+
//       四层悬浮巨环（y≥2.25）+ 两侧支撑柱/数据屏 + 高处星图光点。
// 原点半径 2 内保持空旷；所有物件半径 ≤13；热点弧带 z∈[-9,-2] 保持通透。

export const PROPS = [
  // ── 中央全息投影基座（低矮，不遮挡 y≥1.1 的热点）──
  { t: 'cyl', rt: 1.5, rb: 1.9, h: 0.32, seg: 24, pos: [0, 0, -5], color: 0x151224, rough: 0.55, metal: 0.45 },
  { t: 'cyl', rt: 1.15, rb: 1.5, h: 0.2, seg: 24, pos: [0, 0.32, -5], color: 0x1c1830, rough: 0.6, metal: 0.4, emissive: 0x8b7fd4, ei: 0.3 },
  { t: 'ring', r: 1.7, tube: 0.045, pos: [0, 0.42, -5], rot: [1.5708, 0, 0], color: 0x2a2450, emissive: 0x8b7fd4, ei: 0.9 },

  // ── 悬浮巨型环阵（穹顶环形结构，抬高至 y≥2.25 避开视线带）──
  { t: 'ring', r: 5.2, tube: 0.07, pos: [0, 2.25, -5], rot: [1.5708, 0, 0], color: 0x1b1730, rough: 0.6, metal: 0.5, emissive: 0x6a5fb8, ei: 0.5 },
  { t: 'ring', r: 4.2, tube: 0.055, pos: [0, 2.85, -5], rot: [1.5708, 0, 0], color: 0x1b1730, rough: 0.6, metal: 0.5, emissive: 0x8b7fd4, ei: 0.8 },
  { t: 'ring', r: 3.2, tube: 0.05, pos: [0, 3.45, -5], rot: [1.5708, 0, 0], color: 0x1b1730, rough: 0.6, metal: 0.5, emissive: 0x6a5fb8, ei: 0.5 },
  { t: 'ring', r: 2.3, tube: 0.04, pos: [0, 4.05, -5], rot: [1.5708, 0, 0], color: 0x1b1730, rough: 0.6, metal: 0.5, emissive: 0x9a94e0, ei: 0.9 },

  // ── 全息城市剪影（基座上的微缩楼群，发光蓝紫）──
  { t: 'box', size: [0.5, 0.7, 0.5], pos: [-0.6, 0.52, -5.2], color: 0x241f45, emissive: 0x8b7fd4, ei: 0.7 },
  { t: 'box', size: [0.4, 0.45, 0.4], pos: [0.1, 0.52, -4.7], color: 0x241f45, emissive: 0x6a8fd4, ei: 0.6 },
  { t: 'box', size: [0.35, 0.85, 0.35], pos: [0.5, 0.52, -5.3], color: 0x241f45, emissive: 0x8b7fd4, ei: 0.7 },
  { t: 'box', size: [0.45, 0.35, 0.45], pos: [-0.2, 0.52, -5.6], color: 0x241f45, emissive: 0x5a6fb8, ei: 0.5 },
  { t: 'box', size: [0.3, 0.55, 0.3], pos: [0.75, 0.52, -4.8], color: 0x241f45, emissive: 0x9a94e0, ei: 0.6 },

  // ── 支撑柱（两侧 + 后方，避开玩家活动区与热点弧带）──
  { t: 'cyl', rt: 0.16, rb: 0.24, h: 4.6, seg: 8, pos: [-7.2, 0, -5.5], color: 0x16121f, rough: 0.7, metal: 0.5 },
  { t: 'cyl', rt: 0.16, rb: 0.24, h: 4.6, seg: 8, pos: [7.2, 0, -5.5], color: 0x16121f, rough: 0.7, metal: 0.5 },
  { t: 'cyl', rt: 0.16, rb: 0.24, h: 5.0, seg: 8, pos: [0, 0, -10.5], color: 0x16121f, rough: 0.7, metal: 0.5 },
  { t: 'glow', size: [0.4, 0.4], pos: [-7.2, 4.7, -5.5], color: 0x8b7fd4, opacity: 0.4 },
  { t: 'glow', size: [0.4, 0.4], pos: [7.2, 4.7, -5.5], color: 0x8b7fd4, opacity: 0.4 },

  // ── 悬浮数据屏（两侧高处，朝向玩家，不压热点带）──
  { t: 'glow', size: [2.3, 1.35], pos: [-6.2, 2.7, -3.6], rot: [0, 0.5, 0], color: 0x8b7fd4, opacity: 0.3 },
  { t: 'glow', size: [2.0, 1.2], pos: [6.2, 2.5, -4.2], rot: [0, -0.5, 0], color: 0x7a86d4, opacity: 0.3 },
  { t: 'glow', size: [1.6, 0.95], pos: [-5.2, 3.4, -7.2], rot: [0, 0.35, 0], color: 0x9a94e0, opacity: 0.28 },
  { t: 'glow', size: [1.6, 0.95], pos: [5.4, 3.2, -7.0], rot: [0, -0.35, 0], color: 0xe0497a, opacity: 0.22 },

  // ── 星图光点阵（穹顶高处散布）──
  { t: 'glow', size: [0.14, 0.14], pos: [-3.5, 4.6, -8.5], color: 0xc8c4f0, opacity: 0.85 },
  { t: 'glow', size: [0.12, 0.12], pos: [2.8, 5.0, -9.0], color: 0xc8c4f0, opacity: 0.8 },
  { t: 'glow', size: [0.16, 0.16], pos: [0.5, 4.2, -9.8], color: 0xc8c4f0, opacity: 0.75 },
  { t: 'glow', size: [0.11, 0.11], pos: [-6.0, 5.2, -6.0], color: 0xc8c4f0, opacity: 0.8 },
  { t: 'glow', size: [0.13, 0.13], pos: [6.4, 4.8, -6.4], color: 0xc8c4f0, opacity: 0.8 },
  { t: 'glow', size: [0.12, 0.12], pos: [-1.8, 5.4, -7.6], color: 0xe8b96f, opacity: 0.6 },

  // ── 点光源（中央紫色主光 + 右侧玫红点缀）──
  { t: 'light', color: 0x8b7fd4, intensity: 14, dist: 15, pos: [0, 3.2, -5] },
  { t: 'light', color: 0xe0497a, intensity: 5, dist: 7, pos: [6.2, 2.6, -4.2] },

  // ── 叙事细节增补（穹顶系统：无人格的城市操作系统）──
  // 地面同心风险环（呼应穹顶界面语法：同心环风险层，基座外两圈贴地细环）
  { t: 'ring', r: 2.6, tube: 0.02, pos: [0, 0.05, -5], rot: [1.5708, 0, 0], color: 0x241f45, emissive: 0x8b7fd4, ei: 0.5, rough: 0.5 },
  { t: 'ring', r: 3.8, tube: 0.015, pos: [0, 0.04, -5], rot: [1.5708, 0, 0], color: 0x201b3a, emissive: 0x6a5fb8, ei: 0.35, rough: 0.5 },
  // "稳定性恢复中"留白面板（呼应文档：白噪后界面变成大面积留白，远端低亮大屏）
  { t: 'glow', size: [2.4, 1.3], pos: [0, 2.2, -9.6], color: 0xcfc8ee, opacity: 0.1 },
  { t: 'glow', size: [0.9, 0.08], pos: [0, 2.2, -9.58], color: 0xcfc8ee, opacity: 0.25 },
  // 概率与资源屏（穹顶语言方式："预计伤亡区间8,400—12,100"，左侧冷白小屏）
  { t: 'glow', size: [1.0, 0.5], pos: [-3.4, 2.1, -4.0], rot: [0, 0.55, 0], color: 0xd8d4f0, opacity: 0.25 },
  // 城市路径细线（穹顶路径图意象，基座向外三条贴地细 glow）
  { t: 'glow', size: [0.06, 2.2], pos: [0, 0.03, -3.2], rot: [-1.5708, 0, 0], color: 0x9a94e0, opacity: 0.18 },
  { t: 'glow', size: [0.05, 2.0], pos: [-1.8, 0.03, -3.6], rot: [-1.5708, 0, 0.5], color: 0x9a94e0, opacity: 0.15 },
  { t: 'glow', size: [0.05, 2.0], pos: [1.8, 0.03, -3.6], rot: [-1.5708, 0, -0.5], color: 0x9a94e0, opacity: 0.15 },
  // 环形标识徽记（穹顶统一小型环形标识，左支撑柱正面）
  { t: 'ring', r: 0.18, tube: 0.02, pos: [-7.05, 2.4, -5.3], rot: [0, 1.35, 0], color: 0x2a2450, emissive: 0x9a94e0, ei: 0.8, rough: 0.5 },
  // 悬浮扫描环（中层倾斜轨道环，星图投影的一部分）
  { t: 'ring', r: 2.8, tube: 0.025, pos: [0, 2.5, -5], rot: [1.2, 0, 0.3], color: 0x1b1730, emissive: 0x6a8fd4, ei: 0.5, rough: 0.6, metal: 0.5 },
  // 星图数据流点阵（穹顶高处新增四颗，含一颗暖色异常点）
  { t: 'glow', size: [0.1, 0.1], pos: [-4.5, 3.9, -7.8], color: 0xc8c4f0, opacity: 0.7 },
  { t: 'glow', size: [0.09, 0.09], pos: [4.0, 4.4, -8.4], color: 0xc8c4f0, opacity: 0.7 },
  { t: 'glow', size: [0.11, 0.11], pos: [1.5, 5.3, -6.8], color: 0xc8c4f0, opacity: 0.65 },
  { t: 'glow', size: [0.1, 0.1], pos: [-0.8, 4.7, -8.9], color: 0xe0497a, opacity: 0.5 },
  // 后方服务器光柱（左后细高柱 + 发光棱边）
  { t: 'box', size: [0.3, 3.2, 0.3], pos: [-2.8, 0, -9.6], color: 0x16121f, rough: 0.6, metal: 0.5 },
  { t: 'glow', size: [0.05, 2.8], pos: [-2.63, 1.7, -9.55], rot: [0, 0.3, 0], color: 0x8b7fd4, opacity: 0.3 },
  // 被封存的权限节点（共识修正隐藏模块意象，右后玫红微弱小柱）
  { t: 'cyl', rt: 0.14, rb: 0.18, h: 0.9, seg: 8, pos: [3.2, 0, -8.8], color: 0x1c1524, rough: 0.5, metal: 0.5 },
  { t: 'glow', size: [0.1, 0.5], pos: [3.2, 0.55, -8.68], color: 0xe0497a, opacity: 0.22 },
];
