// 澜城全景 CITY —— 低多边形道具描述符（纯数据，零 import）
// 色调：冷蓝雨夜（fog 0x090d14 / ambient 0x5a6f95 / key 0x88a8e0），
//       点缀人类琥珀 0xe8b96f（路灯/暖窗）与未来玫红 0xe0497a（航空灯/霓虹）。
// 布局：前景天台护栏（z≈-9.6，h=0.85 低于热点 y≥1.1）+ 中景建筑剪影盒群
//       （z∈[-12.4,-11]，高低错落）+ 窗户灯光点阵 + 两侧雨夜路灯。
// 原点半径 2 内空旷；所有物件半径 ≤13；热点弧带 z∈[-9,-2] 上方视线通透。

export const PROPS = [
  // ── 前景天台护栏（三段，低矮不挡热点，中央段退至 z=-10.3）──
  { t: 'box', size: [4.6, 0.85, 0.25], pos: [-5.6, 0, -9.6], color: 0x0d1522, rough: 0.8, metal: 0.3 },
  { t: 'box', size: [4.6, 0.85, 0.25], pos: [5.6, 0, -9.6], color: 0x0d1522, rough: 0.8, metal: 0.3 },
  { t: 'box', size: [3.4, 0.85, 0.25], pos: [0, 0, -10.3], color: 0x0d1522, rough: 0.8, metal: 0.3 },
  { t: 'glow', size: [4.6, 0.07], pos: [-5.6, 0.72, -9.45], color: 0x88a8e0, opacity: 0.35 },
  { t: 'glow', size: [4.6, 0.07], pos: [5.6, 0.72, -9.45], color: 0x88a8e0, opacity: 0.35 },

  // ── 中景建筑剪影盒群（深色冷蓝，高低错落）──
  { t: 'box', size: [1.8, 4.2, 1.6], pos: [-6.2, 0, -11.0], color: 0x0b1220, rough: 0.95, metal: 0.05 },
  { t: 'box', size: [1.4, 5.8, 1.4], pos: [-4.2, 0, -11.8], color: 0x0c1322, rough: 0.95, metal: 0.05 },
  { t: 'box', size: [2.0, 3.4, 1.8], pos: [-2.0, 0, -11.2], color: 0x0b1220, rough: 0.95, metal: 0.05 },
  { t: 'box', size: [1.5, 6.6, 1.5], pos: [0.2, 0, -12.4], color: 0x0d1526, rough: 0.9, metal: 0.1 },
  { t: 'box', size: [1.7, 4.6, 1.6], pos: [2.4, 0, -11.5], color: 0x0b1220, rough: 0.95, metal: 0.05 },
  { t: 'box', size: [1.3, 3.6, 1.3], pos: [4.4, 0, -11.9], color: 0x0c1322, rough: 0.95, metal: 0.05 },
  { t: 'box', size: [2.2, 5.0, 1.8], pos: [6.4, 0, -11.0], color: 0x0b1220, rough: 0.95, metal: 0.05 },

  // ── 窗户灯光点阵（贴楼面的发光小片，冷白为主、一扇暖窗）──
  { t: 'glow', size: [0.9, 0.5], pos: [-6.2, 2.6, -10.17], color: 0xaac8e8, opacity: 0.5 },
  { t: 'glow', size: [0.7, 0.9], pos: [-4.2, 3.4, -11.07], color: 0x88a8e0, opacity: 0.45 },
  { t: 'glow', size: [1.0, 0.4], pos: [-2.0, 1.8, -10.27], color: 0xe8b96f, opacity: 0.4 },
  { t: 'glow', size: [0.8, 1.2], pos: [0.2, 4.0, -11.62], color: 0xaac8e8, opacity: 0.5 },
  { t: 'glow', size: [0.9, 0.6], pos: [2.4, 2.2, -10.67], color: 0x88a8e0, opacity: 0.45 },
  { t: 'glow', size: [1.1, 0.7], pos: [6.4, 3.0, -10.07], color: 0xaac8e8, opacity: 0.5 },

  // ── 主塔航空障碍灯 + 霓虹招牌（玫红/紫点缀）──
  { t: 'glow', size: [0.18, 0.18], pos: [0.2, 6.75, -12.4], color: 0xe0497a, opacity: 0.9 },
  { t: 'glow', size: [1.5, 0.45], pos: [-5.2, 2.2, -10.1], color: 0xe0497a, opacity: 0.4 },
  { t: 'glow', size: [1.3, 0.4], pos: [5.4, 1.6, -10.2], color: 0x8b7fd4, opacity: 0.4 },

  // ── 雨夜路灯（左右各一：灯杆 + 光晕 + 琥珀点光）──
  { t: 'cyl', rt: 0.05, rb: 0.08, h: 2.7, seg: 6, pos: [-8.2, 0, -6.8], color: 0x10151f, rough: 0.5, metal: 0.6 },
  { t: 'glow', size: [0.55, 0.55], pos: [-8.2, 2.75, -6.8], color: 0xe8b96f, opacity: 0.3 },
  { t: 'light', color: 0xe8b96f, intensity: 7, dist: 8, pos: [-8.2, 2.6, -6.8] },
  { t: 'cyl', rt: 0.05, rb: 0.08, h: 2.7, seg: 6, pos: [8.2, 0, -6.2], color: 0x10151f, rough: 0.5, metal: 0.6 },
  { t: 'glow', size: [0.55, 0.55], pos: [8.2, 2.75, -6.2], color: 0xe8b96f, opacity: 0.3 },
  { t: 'light', color: 0xe8b96f, intensity: 7, dist: 8, pos: [8.2, 2.6, -6.2] },

  // ── 地面积水反光（水平贴地的冷蓝微光）──
  { t: 'glow', size: [3.0, 0.7], pos: [0, 0.02, -8.6], rot: [-1.5708, 0, 0], color: 0x5a7fb8, opacity: 0.12 },

  // ── 叙事细节增补（澜城全景：白噪事件之夜的沿海超级城市）──
  // 海堤剪影（呼应 R-08 海堤维护危机，远景两侧低长堤线，半径 ≤13）
  { t: 'box', size: [4.6, 1.1, 0.8], pos: [6.2, 0, -11.0], rot: [0, -0.3, 0], color: 0x0a1118, rough: 0.9 },
  { t: 'box', size: [4.0, 0.9, 0.7], pos: [-6.2, 0, -11.1], rot: [0, 0.35, 0], color: 0x0a1118, rough: 0.9 },
  // 海面反光（堤外冷蓝微光，贴地）
  { t: 'glow', size: [4.0, 1.0], pos: [7.0, 0.02, -10.6], rot: [-1.5708, 0, 0.2], color: 0x4a6a9a, opacity: 0.08 },
  // 记忆云广告屏（呼应文档：72% 市民持续使用记忆云，主楼侧面紫屏）
  { t: 'glow', size: [1.2, 1.6], pos: [1.32, 3.2, -11.55], rot: [0, -0.15, 0], color: 0x8b7fd4, opacity: 0.3 },
  // 穹顶环形标识（公共设施统一小型环形标识，主塔腰）
  { t: 'ring', r: 0.28, tube: 0.025, pos: [0.2, 5.2, -11.55], color: 0x1a2233, emissive: 0x88a8e0, ei: 0.7, rough: 0.5 },
  // 自动化轨道光带（中景横向细光，呼应自动化轨道）
  { t: 'glow', size: [7.0, 0.07], pos: [-2.0, 1.55, -10.9], color: 0x88a8e0, opacity: 0.15 },
  // 白噪之夜的应急车光点（街道层琥珀/玫红小点 ×3）
  { t: 'glow', size: [0.16, 0.1], pos: [-3.0, 0.5, -10.5], color: 0xe8b96f, opacity: 0.6 },
  { t: 'glow', size: [0.14, 0.1], pos: [-1.5, 0.45, -10.8], color: 0xe0497a, opacity: 0.55 },
  { t: 'glow', size: [0.16, 0.1], pos: [4.8, 0.5, -10.3], color: 0xe8b96f, opacity: 0.6 },
  // 天台水箱与通风管（近景天台剪影，生活质感）
  { t: 'cyl', rt: 0.5, rb: 0.5, h: 1.1, seg: 10, pos: [-7.8, 0.85, -9.0], color: 0x0d1522, rough: 0.7, metal: 0.3 },
  { t: 'box', size: [0.6, 0.5, 0.5], pos: [-6.5, 0, -8.8], rot: [0, 0.3, 0], color: 0x0c1420, rough: 0.8 },
  // 近景天线杆 + 航空警示灯（右侧天台边缘）
  { t: 'cyl', rt: 0.03, rb: 0.05, h: 2.4, seg: 6, pos: [7.6, 0, -8.6], color: 0x10151f, rough: 0.5, metal: 0.6 },
  { t: 'glow', size: [0.12, 0.12], pos: [7.6, 2.45, -8.6], color: 0xe0497a, opacity: 0.8 },
  // 霓虹积水倒影（玫红贴地，雨夜质感）
  { t: 'glow', size: [1.8, 0.6], pos: [5.0, 0.02, -8.0], rot: [-1.5708, 0, -0.2], color: 0xe0497a, opacity: 0.1 },
  // 跨海方向的光点串（远处桥灯，右侧弧线三颗，半径 ≤13）
  { t: 'glow', size: [0.08, 0.08], pos: [9.0, 0.9, -9.0], color: 0xe8b96f, opacity: 0.5 },
  { t: 'glow', size: [0.08, 0.08], pos: [9.8, 0.85, -7.6], color: 0xe8b96f, opacity: 0.45 },
  { t: 'glow', size: [0.08, 0.08], pos: [10.4, 0.8, -6.4], color: 0xe8b96f, opacity: 0.4 },
  // 低空无人机警示灯（空中玫红小点，城市监控意象）
  { t: 'glow', size: [0.1, 0.1], pos: [-5.0, 4.5, -9.0], color: 0xe0497a, opacity: 0.6 },
  // 天台望远镜（见证者意象，中央护栏上）
  { t: 'cyl', rt: 0.06, rb: 0.08, h: 0.35, seg: 8, pos: [0.9, 0.85, -10.25], rot: [-0.9, 0, 0], color: 0x141c28, rough: 0.4, metal: 0.7 },
  { t: 'cyl', rt: 0.025, rb: 0.025, h: 0.5, seg: 6, pos: [0.9, 0.35, -10.25], color: 0x10151f, rough: 0.5, metal: 0.6 },
];
