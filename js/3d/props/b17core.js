// b17core B17 核心机房道具集 — 冷青强光 + 系统紫全息 + 玫红警示点缀
// 纯数据文件，零 import。坐标约定：地面 y=0，玩家区半径 2 内空旷。
// 人物：林屿 @ (1.6, 1.5, -3.4)，周围 1m 内无实体道具。
// 中央服务器主柱置于 (0, -7.2)，避开人物与热点弧带视线。
export const PROPS = [
  // ── 中央平台与服务器主柱（多层）──
  { t: 'cyl', rt: 2.1, rb: 2.4, h: 0.18, seg: 16, pos: [0, 0, -7.2], color: 0x11181d, rough: 0.4, metal: 0.6 },
  { t: 'cyl', rt: 1.3, rb: 1.6, h: 0.6, seg: 12, pos: [0, 0.18, -7.2], color: 0x1a2329, rough: 0.45, metal: 0.6 },
  { t: 'cyl', rt: 0.95, rb: 0.95, h: 2.6, seg: 12, pos: [0, 0.78, -7.2], color: 0x232e34, rough: 0.35, metal: 0.7 },
  { t: 'cyl', rt: 0.6, rb: 0.8, h: 0.9, seg: 12, pos: [0, 3.38, -7.2], color: 0x1a2329, rough: 0.45, metal: 0.6 },

  // ── 主柱发光环（冷青 + 玫红警示）──
  { t: 'ring', r: 1.0, tube: 0.05, pos: [0, 1.4, -7.2], rot: [Math.PI / 2, 0, 0], color: 0x2a3a3e, emissive: 0x5fd4d8, ei: 2 },
  { t: 'ring', r: 0.8, tube: 0.045, pos: [0, 2.3, -7.2], rot: [Math.PI / 2, 0, 0], color: 0x3a2a32, emissive: 0xe0497a, ei: 1.5 },
  // ── 主柱正面能量光幕 ──
  { t: 'glow', size: [0.8, 2.2], pos: [0, 2.0, -6.4], color: 0x7fd8de, opacity: 0.25 },
  // ── 核心点光源（冷青强光）──
  { t: 'light', pos: [0, 2.6, -7.0], color: 0x7fd8de, intensity: 1.3, dist: 11 },

  // ── 悬浮全息屏（系统紫 / 冷青 glow）──
  { t: 'glow', size: [1.1, 0.65], pos: [-2.3, 1.9, -6.3], rot: [0, 0.5, 0], color: 0x8b7fd4, opacity: 0.45 },
  { t: 'glow', size: [0.9, 0.55], pos: [2.5, 2.1, -7.0], rot: [0, -0.5, 0], color: 0x8b7fd4, opacity: 0.45 },

  // ── 环绕机柜 ×4 ──
  { t: 'box', size: [0.9, 2.3, 0.7], pos: [-4.6, 0, -5.2], rot: [0, 0.4, 0], color: 0x151e24, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.9, 2.3, 0.7], pos: [4.6, 0, -5.4], rot: [0, -0.4, 0], color: 0x151e24, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.9, 2.3, 0.7], pos: [-5.4, 0, -8.2], rot: [0, 0.9, 0], color: 0x131c22, rough: 0.5, metal: 0.5 },
  { t: 'box', size: [0.9, 2.3, 0.7], pos: [5.4, 0, -8.4], rot: [0, -0.9, 0], color: 0x131c22, rough: 0.5, metal: 0.5 },

  // ── 机柜状态灯条（冷青）──
  { t: 'glow', size: [0.5, 0.07], pos: [-4.2, 1.3, -5.0], rot: [0, 0.4, 0], color: 0x5fd4d8, opacity: 0.75 },
  { t: 'glow', size: [0.5, 0.07], pos: [4.2, 1.3, -5.2], rot: [0, -0.4, 0], color: 0x5fd4d8, opacity: 0.75 },
  { t: 'glow', size: [0.5, 0.07], pos: [-5.0, 1.3, -7.9], rot: [0, 0.9, 0], color: 0x5fd4d8, opacity: 0.7 },
  { t: 'glow', size: [0.5, 0.07], pos: [5.0, 1.3, -8.1], rot: [0, -0.9, 0], color: 0x5fd4d8, opacity: 0.7 },

  // ── 地面电缆槽（缩短至 z≤-4.5，避开人物 1m 圈）──
  { t: 'box', size: [0.35, 0.07, 3.0], pos: [-1.9, 0, -6.0], color: 0x0c1216, rough: 0.7, metal: 0.3 },
  { t: 'box', size: [0.35, 0.07, 3.0], pos: [1.9, 0, -6.0], color: 0x0c1216, rough: 0.7, metal: 0.3 },
  // ── 电缆槽发光边线 ──
  { t: 'glow', size: [0.06, 3.0], pos: [-1.9, 0.05, -6.0], rot: [-Math.PI / 2, 0, 0], color: 0x5fd4d8, opacity: 0.35 },
  { t: 'glow', size: [0.06, 3.0], pos: [1.9, 0.05, -6.0], rot: [-Math.PI / 2, 0, 0], color: 0x5fd4d8, opacity: 0.35 },

  // ── 顶部垂落电缆 ──
  { t: 'cyl', rt: 0.06, rb: 0.06, h: 9, seg: 8, pos: [-1.2, 3.2, -10.0], rot: [Math.PI / 2, 0, 0], color: 0x161e24, rough: 0.6, metal: 0.4 },
  { t: 'cyl', rt: 0.06, rb: 0.06, h: 9, seg: 8, pos: [1.2, 3.2, -10.0], rot: [Math.PI / 2, 0, 0], color: 0x161e24, rough: 0.6, metal: 0.4 },

  // ── 右侧大型状态屏（共识修正模块）──
  { t: 'plane', size: [2.8, 1.7], pos: [6.05, 2.0, -6.45], rot: [0, -1.0, 0], color: 0x0b1216, rough: 0.9, metal: 0 },
  { t: 'glow', size: [2.6, 1.5], pos: [6.0, 2.0, -6.4], rot: [0, -1.0, 0], color: 0x5fd4d8, opacity: 0.28 },

  // ── 平台前警示栏杆 ──
  { t: 'cyl', rt: 0.04, rb: 0.04, h: 0.9, pos: [-1.6, 0, -5.0], color: 0x2a3438, rough: 0.4, metal: 0.7 },
  { t: 'cyl', rt: 0.04, rb: 0.04, h: 0.9, pos: [1.6, 0, -5.0], color: 0x2a3438, rough: 0.4, metal: 0.7 },
  { t: 'box', size: [3.2, 0.06, 0.06], pos: [0, 0.9, -5.0], color: 0x2a3438, rough: 0.4, metal: 0.7 },

  // ── 玫红地面警示段（平台前）──
  { t: 'glow', size: [1.4, 0.12], pos: [0, 0.02, -4.6], rot: [-Math.PI / 2, 0, 0], color: 0xe0497a, opacity: 0.4 },

  // ── 叙事细节增补（第三幕：谁删除了记忆）──
  // WHITE NOISE 全息标题板（呼应 R-11，主柱上方玫红投影）
  { t: 'glow', size: [1.9, 0.5], pos: [0, 4.6, -7.0], color: 0xe0497a, opacity: 0.35 },
  // 损坏的权限字段碎片（呼应 R-13：执行者字段乱码，三片玫红残块）
  { t: 'glow', size: [0.3, 0.12], pos: [-1.4, 2.4, -6.6], rot: [0, 0.4, 0.3], color: 0xe0497a, opacity: 0.4 },
  { t: 'glow', size: [0.2, 0.09], pos: [-1.1, 2.6, -6.7], rot: [0, 0.5, -0.4], color: 0xe0497a, opacity: 0.35 },
  { t: 'glow', size: [0.14, 0.14], pos: [-1.55, 2.15, -6.5], rot: [0, 0.3, 0], color: 0x8b7fd4, opacity: 0.3 },
  // 共识修正模块副屏（呼应 R-18 调用历史，左前机柜侧面紫屏）
  { t: 'glow', size: [0.55, 0.8], pos: [-4.12, 1.9, -5.35], rot: [0, 0.4, 0], color: 0x8b7fd4, opacity: 0.3 },
  // 冷却液泄漏（人物设定：林屿袖口被冷却液打湿；地面青绿水渍 + 机柜底湿痕）
  { t: 'glow', size: [1.2, 0.8], pos: [3.0, 0.02, -7.6], rot: [-Math.PI / 2, 0, 0.3], color: 0x5fd4d8, opacity: 0.16 },
  { t: 'glow', size: [0.5, 0.1], pos: [4.2, 0.06, -5.0], rot: [0, -0.4, 0], color: 0x5fd4d8, opacity: 0.3 },
  // 维护工作台（左侧）：台体 + 林屿的纸质笔记本与笔（人物设定：写重要决定用纸笔）
  { t: 'box', size: [1.0, 0.75, 0.5], pos: [-3.6, 0, -3.4], rot: [0, 0.3, 0], color: 0x141c20, rough: 0.6, metal: 0.4 },
  { t: 'box', size: [0.28, 0.02, 0.2], pos: [-3.6, 0.75, -3.4], rot: [0, 0.7, 0], color: 0xb8b0a0, rough: 0.9 },
  { t: 'cyl', rt: 0.008, rb: 0.008, h: 0.14, pos: [-3.35, 0.75, -3.3], rot: [0, 0, 1.4], color: 0x2a3438, rough: 0.5 },
  // 加密密钥柱（最高权限意象，小型发光柱，低于热点高度）
  { t: 'cyl', rt: 0.1, rb: 0.13, h: 0.8, pos: [-2.8, 0, -4.4], color: 0x1a2329, rough: 0.4, metal: 0.6 },
  { t: 'glow', size: [0.08, 0.5], pos: [-2.71, 0.45, -4.35], rot: [0, 0.45, 0], color: 0x5fd4d8, opacity: 0.5 },
  // 跌落的手持终端（呼应 B17 最后录像，地面暗屏微光）
  { t: 'box', size: [0.16, 0.02, 0.24], pos: [0.8, 0, -4.6], rot: [0, 0.6, 0], color: 0x0e1418, rough: 0.4, metal: 0.5 },
  { t: 'glow', size: [0.12, 0.18], pos: [0.8, 0.025, -4.6], rot: [-Math.PI / 2, 0, 0.6], color: 0x5fd4d8, opacity: 0.2 },
  // 玫红警示胶带（地面两段斜贴，封锁意象）
  { t: 'glow', size: [1.1, 0.08], pos: [2.6, 0.02, -5.6], rot: [-Math.PI / 2, 0, 0.4], color: 0xe0497a, opacity: 0.35 },
  { t: 'glow', size: [0.9, 0.08], pos: [-2.2, 0.02, -5.8], rot: [-Math.PI / 2, 0, -0.3], color: 0xe0497a, opacity: 0.3 },
  // 顶部玫红应急照明（真相揭露前的警示态点缀）
  { t: 'light', pos: [-3, 3.4, -6], color: 0xe0497a, intensity: 0.35, dist: 5 },
  // 右前机柜敞开的维护面板（外翻盒 + 内部冷青微光）
  { t: 'box', size: [0.5, 0.6, 0.04], pos: [4.0, 0.6, -4.95], rot: [0, -1.2, 0], color: 0x151e24, rough: 0.5, metal: 0.5 },
  { t: 'glow', size: [0.4, 0.5], pos: [4.28, 0.95, -5.1], rot: [0, -0.4, 0], color: 0x5fd4d8, opacity: 0.25 },
  // 机柜零星异常灯（玫红小点 ×2，呼应系统告警）
  { t: 'glow', size: [0.07, 0.07], pos: [-4.2, 1.7, -5.05], rot: [0, 0.4, 0], color: 0xe0497a, opacity: 0.85 },
  { t: 'glow', size: [0.07, 0.07], pos: [5.0, 1.05, -8.05], rot: [0, -0.9, 0], color: 0xe0497a, opacity: 0.8 },
  // 应急预案打印页（地面纸片，决策痕迹）
  { t: 'plane', size: [0.22, 0.3], pos: [-0.9, 0.02, -4.3], rot: [-Math.PI / 2, 0, 0.8], color: 0xa8b4b8, rough: 0.95, double: true },
];
