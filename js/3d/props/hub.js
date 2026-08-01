// ============================================================
// props/hub.js — 记忆档案空间（枢纽）道具描述符
// 角色标签：场景道具设计师_A（枢纽/公寓/生日房）
// 纯数据文件：零 import，仅 export const PROPS。
//
// 设计呼应 assets/img/scene-archive.jpg：
//   环形地面光带 + 悬浮档案数据碑（发光棱边）+ 漂浮碎片
//   + 档案桌（暖光手稿）+ 悬浮全息面板，空灵紫色调。
// 坐标约定：地面 y=0；半径 2 内仅平躺光带（可穿行）；
//   热点弧带 z∈[-9,-2]、y∈[1.1,1.7] 内只放低矮数据碑（h≤0.85），
//   高大物体置于弧带两侧/后方；漂浮物均在 y≥2.2 高于视线。
// 人物 sys07 (2.9,1.5,-3.1)：xz 距离 1m 内无实体道具。
// 配色：系统紫 0x8b7fd4 / 未来玫红 0xe0497a / 人类琥珀 0xe8b96f。
// ============================================================

export const PROPS = [
  // ---- 中央平台：三层平躺地面光带（玩家可直接走过） ----
  { t: 'ring', r: 1.9, tube: 0.035, pos: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0], color: 0x2a2340, emissive: 0x8b7fd4, ei: 1.5, rough: 0.4 },
  { t: 'ring', r: 3.3, tube: 0.025, pos: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0], color: 0x241e38, emissive: 0x8b7fd4, ei: 1.0, rough: 0.4 },
  { t: 'ring', r: 4.8, tube: 0.02, pos: [0, 0.025, 0], rot: [Math.PI / 2, 0, 0], color: 0x201a32, emissive: 0xe0497a, ei: 0.6, rough: 0.4 },

  // ---- 悬浮档案数据碑（弧带两侧与后方，避开人物与视线） ----
  { t: 'box', size: [0.55, 3.0, 0.32], pos: [-6.2, 0, -4.2], rot: [0, 0.5, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.5, rough: 0.6 },
  { t: 'box', size: [0.5, 2.3, 0.3], pos: [-4.4, 0, -7.0], rot: [0, -0.35, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.5, rough: 0.6 },
  { t: 'box', size: [0.6, 3.4, 0.35], pos: [6.6, 0, -4.8], rot: [0, -0.5, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.55, rough: 0.6 },
  { t: 'box', size: [0.5, 2.6, 0.3], pos: [7.8, 0, -1.2], rot: [0, -1.1, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.5, rough: 0.6 },
  { t: 'box', size: [0.55, 3.1, 0.32], pos: [8.1, 0, 2.8], rot: [0, -1.4, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.45, rough: 0.6 },
  { t: 'box', size: [0.5, 2.8, 0.3], pos: [-6.9, 0, 1.2], rot: [0, 1.2, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.5, rough: 0.6 },
  { t: 'box', size: [0.6, 3.3, 0.35], pos: [-4.8, 0, 5.6], rot: [0, 0.7, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.55, rough: 0.6 },
  { t: 'box', size: [0.55, 2.9, 0.32], pos: [5.6, 0, 6.0], rot: [0, -0.7, 0], color: 0x1a1428, emissive: 0x8b7fd4, ei: 0.5, rough: 0.6 },

  // 数据碑发光棱边（additive 竖条）
  { t: 'glow', size: [0.06, 2.6], pos: [-6.0, 1.6, -4.0], rot: [0, 0.5, 0], color: 0xb9a8ff, opacity: 0.5 },

  // ---- 热点弧带内的低矮数据碑（顶面低于 y=1.1，不挡热点） ----
  { t: 'box', size: [1.1, 0.85, 0.25], pos: [-2.8, 0, -7.6], rot: [0, 0.15, 0], color: 0x181226, emissive: 0x8b7fd4, ei: 0.4, rough: 0.55 },
  { t: 'glow', size: [1.0, 0.2], pos: [-2.8, 0.88, -7.6], rot: [-Math.PI / 2, 0, 0], color: 0x8b7fd4, opacity: 0.55 },
  { t: 'box', size: [0.9, 0.7, 0.25], pos: [2.0, 0, -8.3], rot: [0, -0.2, 0], color: 0x1c1224, emissive: 0xe0497a, ei: 0.35, rough: 0.55 },
  { t: 'glow', size: [0.8, 0.18], pos: [2.0, 0.73, -8.3], rot: [-Math.PI / 2, 0, 0], color: 0xe0497a, opacity: 0.5 },

  // ---- 漂浮碎片（y≥2.2 高于视线的记忆残片） ----
  { t: 'box', size: [0.28, 0.4, 0.06], pos: [-3.4, 2.6, -5.2], rot: [0.4, 0.8, 0.2], color: 0x2a2242, emissive: 0x8b7fd4, ei: 0.9, rough: 0.4, opacity: 0.85 },
  { t: 'box', size: [0.22, 0.3, 0.05], pos: [4.0, 3.0, -5.8], rot: [-0.3, 0.5, 0.4], color: 0x33182a, emissive: 0xe0497a, ei: 0.8, rough: 0.4, opacity: 0.85 },
  { t: 'box', size: [0.35, 0.24, 0.06], pos: [1.8, 3.4, -6.8], rot: [0.2, 1.2, -0.3], color: 0x2a2242, emissive: 0x8b7fd4, ei: 0.9, rough: 0.4, opacity: 0.8 },

  // ---- 悬浮全息档案面板（高处，面向中心） ----
  { t: 'glow', size: [1.4, 0.9], pos: [-5.0, 2.5, -3.0], rot: [0, 0.9, 0], color: 0x8b7fd4, opacity: 0.35 },
  { t: 'glow', size: [1.2, 0.8], pos: [5.2, 2.7, -2.2], rot: [0, -1.0, 0], color: 0xe0497a, opacity: 0.28 },

  // ---- 档案桌（呼应画面左下暖光手稿箱） ----
  { t: 'box', size: [1.3, 0.5, 0.8], pos: [-5.2, 0, 3.2], rot: [0, 0.4, 0], color: 0x1c1628, rough: 0.7 },
  { t: 'glow', size: [1.1, 0.6], pos: [-5.2, 0.53, 3.2], rot: [-Math.PI / 2, 0, 0], color: 0xe8b96f, opacity: 0.4 },
  { t: 'cyl', rt: 0.06, rb: 0.09, h: 0.3, pos: [-5.5, 0.5, 3.0], color: 0x241c30, rough: 0.5, metal: 0.3 },

  // ---- 文献桌（呼应画面右下摊开文档） ----
  { t: 'box', size: [1.2, 0.45, 0.9], pos: [5.4, 0, 4.2], rot: [0, -0.3, 0], color: 0x1c1628, rough: 0.7 },
  { t: 'glow', size: [0.8, 0.6], pos: [5.4, 0.48, 4.2], rot: [-Math.PI / 2, 0, 0], color: 0xb9a8ff, opacity: 0.3 },

  // ---- 点缀光源 ----
  { t: 'light', color: 0x8b7fd4, intensity: 5, dist: 10, pos: [0, 3.2, -5.5] },
  { t: 'light', color: 0xe8b96f, intensity: 2.5, dist: 4.5, pos: [-5.2, 1.0, 3.2] },

  // ---- 叙事细节增补（记忆档案空间：07 的封闭档案节点） ----
  // 记忆种子荚（呼应 R-14：00:07:12 上传的压缩记忆种子，悬浮高处发光小柱）
  { t: 'cyl', rt: 0.08, rb: 0.11, h: 0.45, seg: 8, pos: [-1.5, 2.6, -5.6], color: 0x241f45, emissive: 0x8b7fd4, ei: 0.8, rough: 0.4 },
  { t: 'glow', size: [0.3, 0.6], pos: [-1.5, 2.85, -5.6], color: 0x8b7fd4, opacity: 0.2 },
  // "ARCHIVE 07" 标识牌（呼应 07 胸口标识，背面高处）
  { t: 'plane', size: [1.3, 0.45], pos: [0, 3.4, -9.0], color: 0x181226, rough: 0.7, double: true },
  { t: 'glow', size: [1.1, 0.12], pos: [0, 3.4, -8.98], color: 0x8b7fd4, opacity: 0.4 },
  // 空档案位（被删除者的留白：玫红虚框，传送门弧带外侧高处）
  { t: 'glow', size: [0.7, 1.0], pos: [3.8, 2.4, -7.2], rot: [0, -0.5, 0], color: 0xe0497a, opacity: 0.14 },
  // 扫描线竖条 ×2（07 的扫描断层母题，高处悬浮）
  { t: 'glow', size: [0.04, 1.4], pos: [-2.2, 2.8, -6.2], rot: [0, 0.3, 0], color: 0xb9a8ff, opacity: 0.2 },
  { t: 'glow', size: [0.04, 1.2], pos: [2.6, 3.0, -6.0], rot: [0, -0.3, 0], color: 0xb9a8ff, opacity: 0.18 },
  // 漂浮数据带（记忆残片的带状形态，弧带两侧高处）
  { t: 'box', size: [1.4, 0.06, 0.1], pos: [-5.5, 2.4, -6.8], rot: [0.3, 0.6, 0.15], color: 0x2a2242, emissive: 0x8b7fd4, ei: 0.5, rough: 0.5, opacity: 0.8 },
  { t: 'box', size: [1.2, 0.05, 0.1], pos: [5.8, 2.6, -6.4], rot: [-0.25, -0.5, -0.1], color: 0x2a2242, emissive: 0x8b7fd4, ei: 0.45, rough: 0.5, opacity: 0.8 },
  // "LY-0719" 编号小牌（林屿档案柜的权限编号，左侧数据碑正面低位）
  { t: 'glow', size: [0.3, 0.08], pos: [-5.98, 0.7, -3.95], rot: [0, 0.5, 0], color: 0xe8b96f, opacity: 0.4 },
  // 被降低优先级的文件碎片（呼应监察员秘密：07 调低 R-13 优先级，半暗残片）
  { t: 'box', size: [0.3, 0.22, 0.05], pos: [1.2, 2.5, -7.4], rot: [0.3, 0.9, -0.2], color: 0x201a30, emissive: 0x8b7fd4, ei: 0.2, rough: 0.5, opacity: 0.5 },
  // 数据流地纹（中央平台外侧两段贴地细纹）
  { t: 'glow', size: [1.6, 0.05], pos: [-4.2, 0.03, -1.0], rot: [-Math.PI / 2, 0, 0.5], color: 0x8b7fd4, opacity: 0.2 },
  { t: 'glow', size: [1.4, 0.05], pos: [4.4, 0.03, -1.4], rot: [-Math.PI / 2, 0, -0.4], color: 0x8b7fd4, opacity: 0.18 },
  // 备份节点柱（呼应秘密文件 HOME_BACKUP，右后侧低矮节点）
  { t: 'box', size: [0.4, 1.8, 0.3], pos: [7.4, 0, -6.6], rot: [0, -0.7, 0], color: 0x1a1428, emissive: 0xe8b96f, ei: 0.2, rough: 0.6 },
  // 悬浮问句便签（呼应 R-04："如果所有人都忘了一个人"，暖色小纸片）
  { t: 'plane', size: [0.3, 0.22], pos: [-3.8, 2.2, -2.6], rot: [0.1, 0.6, 0.08], color: 0xcfc3a8, emissive: 0xe8b96f, ei: 0.25, rough: 0.9, double: true },
  // 档案索引环（中央平台外侧细环，归档语法）
  { t: 'ring', r: 5.6, tube: 0.015, pos: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], color: 0x201a32, emissive: 0x8b7fd4, ei: 0.35, rough: 0.4 },
  // 后方档案塔剪影（玩家身后 z>0 两柱，空间纵深感）
  { t: 'box', size: [0.6, 3.4, 0.4], pos: [-2.5, 0, 7.5], rot: [0, 0.3, 0], color: 0x161020, emissive: 0x8b7fd4, ei: 0.25, rough: 0.7 },
  { t: 'box', size: [0.5, 2.9, 0.35], pos: [3.0, 0, 7.8], rot: [0, -0.4, 0], color: 0x161020, emissive: 0x8b7fd4, ei: 0.22, rough: 0.7 },
];
