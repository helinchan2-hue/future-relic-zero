// b17corridor B17 走廊道具集 — 冷青基调 + 玫红警示点缀
// 纯数据文件，零 import。坐标约定：地面 y=0，玩家区半径 2 内空旷。
// 人物：程野 @ (-1.5, 1.5, -4.0)，周围 1m 内无实体道具。
// 走廊沿 -z 纵深展开，两侧机柜阵列，热点弧带 (z∈[-9,-2]) 保持通透。
export const PROPS = [
  // ── 左侧服务器机柜 ×3 ──
  { t: 'box', size: [0.9, 2.2, 0.7], pos: [-3.4, 0, -3.2], color: 0x141c20, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.9, 2.2, 0.7], pos: [-3.4, 0, -5.4], color: 0x141c20, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.9, 2.2, 0.7], pos: [-3.4, 0, -7.6], color: 0x121a1e, rough: 0.5, metal: 0.5 },
  // ── 右侧服务器机柜 ×3 ──
  { t: 'box', size: [0.9, 2.2, 0.7], pos: [3.4, 0, -3.2], color: 0x141c20, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.9, 2.2, 0.7], pos: [3.4, 0, -5.4], color: 0x141c20, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.9, 2.2, 0.7], pos: [3.4, 0, -7.6], color: 0x121a1e, rough: 0.5, metal: 0.5 },

  // ── 机柜指示灯条（内侧面，冷青 glow）──
  { t: 'glow', size: [0.06, 0.5], pos: [-2.93, 1.4, -3.2], rot: [0, Math.PI / 2, 0], color: 0x5fd4d8, opacity: 0.8 },
  { t: 'glow', size: [0.06, 0.5], pos: [-2.93, 1.4, -5.4], rot: [0, Math.PI / 2, 0], color: 0x5fd4d8, opacity: 0.8 },
  { t: 'glow', size: [0.06, 0.5], pos: [-2.93, 1.4, -7.6], rot: [0, Math.PI / 2, 0], color: 0x5fd4d8, opacity: 0.7 },
  { t: 'glow', size: [0.06, 0.5], pos: [2.93, 1.4, -3.2], rot: [0, -Math.PI / 2, 0], color: 0x5fd4d8, opacity: 0.8 },
  { t: 'glow', size: [0.06, 0.5], pos: [2.93, 1.4, -5.4], rot: [0, -Math.PI / 2, 0], color: 0x5fd4d8, opacity: 0.8 },
  { t: 'glow', size: [0.06, 0.5], pos: [2.93, 1.4, -7.6], rot: [0, -Math.PI / 2, 0], color: 0x5fd4d8, opacity: 0.7 },

  // ── 异常状态指示灯（玫红/琥珀小点）──
  { t: 'glow', size: [0.07, 0.07], pos: [-2.93, 1.75, -5.4], rot: [0, Math.PI / 2, 0], color: 0xe0497a, opacity: 0.9 },
  { t: 'glow', size: [0.07, 0.07], pos: [2.93, 1.1, -3.2], rot: [0, -Math.PI / 2, 0], color: 0xe8b96f, opacity: 0.85 },

  // ── 顶部管线（沿 -z 纵贯走廊）──
  { t: 'cyl', rt: 0.12, rb: 0.12, h: 8, seg: 10, pos: [2.7, 2.85, -9.0], rot: [Math.PI / 2, 0, 0], color: 0x232c30, rough: 0.45, metal: 0.6 },
  { t: 'cyl', rt: 0.12, rb: 0.12, h: 8, seg: 10, pos: [-2.7, 2.85, -9.0], rot: [Math.PI / 2, 0, 0], color: 0x232c30, rough: 0.45, metal: 0.6 },
  // ── 冷却液主管（右墙低位粗管）──
  { t: 'cyl', rt: 0.28, rb: 0.28, h: 8, seg: 12, pos: [3.6, 1.1, -9.0], rot: [Math.PI / 2, 0, 0], color: 0x2a3438, rough: 0.35, metal: 0.7 },
  // ── 左墙电缆束 ──
  { t: 'cyl', rt: 0.05, rb: 0.05, h: 8, seg: 8, pos: [-3.2, 2.5, -9.0], rot: [Math.PI / 2, 0, 0], color: 0x1a2226, rough: 0.6, metal: 0.4 },

  // ── 玫红警示灯带 ──
  { t: 'glow', size: [2.6, 0.09], pos: [0, 2.55, -8.9], color: 0xe0497a, opacity: 0.55 },
  { t: 'glow', size: [0.09, 1.9], pos: [-3.05, 1.3, -2.1], rot: [0, Math.PI / 2, 0], color: 0xe0497a, opacity: 0.5 },

  // ── 地面应急导光条（平铺，冷青）──
  { t: 'glow', size: [0.12, 2.6], pos: [-1.1, 0.02, -5.2], rot: [-Math.PI / 2, 0, 0], color: 0x5fd4d8, opacity: 0.5 },
  { t: 'glow', size: [0.12, 2.6], pos: [1.1, 0.02, -5.2], rot: [-Math.PI / 2, 0, 0], color: 0x5fd4d8, opacity: 0.5 },
  // ── 门前玫红地面警示段 ──
  { t: 'glow', size: [1.6, 0.12], pos: [0, 0.02, -8.2], rot: [-Math.PI / 2, 0, 0], color: 0xe0497a, opacity: 0.45 },

  // ── B17 标识牌（左墙）──
  { t: 'box', size: [1.3, 0.9, 0.1], pos: [-3.2, 1.5, -2.0], rot: [0, 0.35, 0], color: 0x1c262a, rough: 0.6, metal: 0.4 },
  { t: 'glow', size: [1.0, 0.12], pos: [-3.15, 1.7, -1.95], rot: [0, 0.35, 0], color: 0x5fd4d8, opacity: 0.6 },

  // ── 尽头门框（B17-2 区域入口）──
  { t: 'box', size: [0.3, 2.6, 0.4], pos: [-1.5, 0, -9.2], color: 0x1a2428, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.3, 2.6, 0.4], pos: [1.5, 0, -9.2], color: 0x1a2428, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [3.3, 0.35, 0.4], pos: [0, 2.6, -9.2], color: 0x1a2428, rough: 0.5, metal: 0.5 },
  { t: 'glow', size: [2.6, 0.06], pos: [0, 2.42, -9.0], color: 0x5fd4d8, opacity: 0.5 },

  // ── 氛围点光源（冷青主光 + 玫红警示光）──
  { t: 'light', pos: [0, 2.6, -6.0], color: 0x5fd4d8, intensity: 0.5, dist: 5 },
  { t: 'light', pos: [0, 2.5, -8.8], color: 0xe0497a, intensity: 0.4, dist: 4 },

  // ── 叙事细节增补（第五幕：最后选择）──
  // B17 最后录像投影屏（呼应 R-17，右侧半透投影）
  { t: 'glow', size: [1.2, 0.7], pos: [2.4, 1.95, -6.8], rot: [0, -0.5, 0], color: 0xe0497a, opacity: 0.28 },
  // 冷却管裂口与滴水（呼应 00:18 冷却管破裂：管身亮点 + 地面水渍）
  { t: 'glow', size: [0.12, 0.2], pos: [3.45, 1.15, -6.8], rot: [0, -Math.PI / 2, 0], color: 0x8fe0e6, opacity: 0.7 },
  { t: 'glow', size: [0.9, 0.6], pos: [3.1, 0.02, -6.6], rot: [-Math.PI / 2, 0, 0.2], color: 0x5fd4d8, opacity: 0.15 },
  // 坍塌碎石堆（呼应 00:18 局部坍塌，尽头门前低盒组，避开玫红警示段）
  { t: 'box', size: [0.5, 0.28, 0.4], pos: [-0.8, 0, -8.6], rot: [0, 0.4, 0], color: 0x161e24, rough: 0.9 },
  { t: 'box', size: [0.4, 0.2, 0.35], pos: [-0.25, 0, -8.75], rot: [0, -0.3, 0], color: 0x131a1e, rough: 0.9 },
  { t: 'box', size: [0.35, 0.32, 0.3], pos: [-0.55, 0.2, -8.65], rot: [0, 0.8, 0.1], color: 0x1a2226, rough: 0.9 },
  // 程野的扳手（人物母题：紧张时用扳手轻敲管道，靠在冷却管边）
  { t: 'box', size: [0.05, 0.02, 0.32], pos: [3.3, 0, -5.8], rot: [0, 0.7, 0], color: 0x5a6468, rough: 0.35, metal: 0.8 },
  // 工具腰带 + 手写白标签（人物设定：工具全部贴白色手写标签，挂左机柜侧面）
  { t: 'box', size: [0.5, 0.3, 0.1], pos: [-2.9, 0.85, -6.9], color: 0x2a2e26, rough: 0.8 },
  { t: 'box', size: [0.12, 0.06, 0.02], pos: [-2.84, 0.9, -6.88], color: 0xd8d4c8, rough: 0.9 },
  // 轻型安全帽（人物母题，左前机柜顶）
  { t: 'cyl', rt: 0.17, rb: 0.19, h: 0.13, seg: 10, pos: [-3.4, 2.2, -3.2], color: 0x8a8f92, rough: 0.5 },
  // 离线维护本（人物母题：转身留下离线记录，右机柜脚边）
  { t: 'box', size: [0.24, 0.03, 0.18], pos: [2.8, 0, -2.6], rot: [0, -0.4, 0], color: 0x3a3428, rough: 0.9 },
  { t: 'glow', size: [0.18, 0.12], pos: [2.8, 0.035, -2.6], rot: [-Math.PI / 2, 0, -0.4], color: 0xd8d0b8, opacity: 0.25 },
  // 门禁机械锁划痕（呼应 R-03：电子记录可删、物理磨损仍在，门柱右侧）
  { t: 'box', size: [0.12, 0.2, 0.06], pos: [1.72, 1.0, -9.05], color: 0x2a3438, rough: 0.4, metal: 0.7 },
  { t: 'glow', size: [0.02, 0.12], pos: [1.66, 1.05, -9.0], rot: [0, 0.3, 0.2], color: 0xe8b96f, opacity: 0.5 },
  { t: 'glow', size: [0.02, 0.09], pos: [1.68, 0.95, -9.02], rot: [0, 0.3, -0.3], color: 0xe8b96f, opacity: 0.4 },
  // 应急照明棒（地面琥珀微光，事故照明）
  { t: 'glow', size: [0.3, 0.06], pos: [-2.2, 0.02, -7.9], rot: [-Math.PI / 2, 0, 0.5], color: 0xe8b96f, opacity: 0.5 },
  // 断口电缆火花（左侧顶部管线断口，玫红小点）
  { t: 'glow', size: [0.1, 0.1], pos: [-2.7, 2.7, -7.6], color: 0xe0497a, opacity: 0.75 },
  // 手写编号纸牌（程野口语备注习惯，门框右上）
  { t: 'plane', size: [0.3, 0.2], pos: [1.9, 2.1, -9.1], color: 0xcfc8b0, rough: 0.9, double: true },
  // 地面积水反光（冷却液漫延，贴地冷青）
  { t: 'glow', size: [1.0, 0.7], pos: [0.8, 0.02, -6.4], rot: [-Math.PI / 2, 0, -0.2], color: 0x5fd4d8, opacity: 0.12 },
  // 管道压力表（冷却主管表盘，事故前异响的见证）
  { t: 'cyl', rt: 0.09, rb: 0.09, h: 0.04, pos: [3.55, 1.42, -5.5], rot: [0, 0, Math.PI / 2], color: 0x3a4448, rough: 0.4, metal: 0.7 },
  { t: 'glow', size: [0.1, 0.1], pos: [3.52, 1.44, -5.5], rot: [0, -Math.PI / 2, 0], color: 0x8fe0e6, opacity: 0.45 },
  // 机柜上的玩笑便条（呼应程野录音："电子日志说今天没人来"）
  { t: 'plane', size: [0.2, 0.26], pos: [-2.92, 1.68, -3.2], rot: [0, Math.PI / 2, 0.06], color: 0xd0c8b0, rough: 0.95, double: true },
];
