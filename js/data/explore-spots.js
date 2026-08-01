// ============================================================
// js/data/explore-spots.js — 探索桥接工程师
// 各剧情关卡 3D 现场的可探索证据点位（纯数据，零 import）。
//
// 数据来源（禁止改动，仅读取）：
//   js/scenes/level1.js ~ level5.js —— 各关 foundEvidence(...) 实际可发现项
//   js/data/story.js RELICS —— human 字段决定 variant，name 字段决定 label
//
// 点位契约：
//   rid     遗物编号（与 RELICS 键一致）
//   pos     [x, y, z]，z ∈ [-8, -2]，y ∈ [1.0, 1.6]，半径 ≤13，
//           避开原点半径 2 的玩家活动区；同关点位水平间距 ≥1.5
//   variant RELICS[rid].human === true → 'relic'（人类琥珀）
//           否则 → 'relic-sys'（系统紫）
//   label   RELICS[rid].name（遗物中文名）
//
// 关卡 → 环境映射（与 environments.js 一致）：
//   level1 → apartment · level2 → command · level3 → b17core
//   level4 → hub · level5 → b17corridor
// ============================================================

export const EXPLORE_SPOTS = {
  // ---------- 关卡1：一个不存在的人（apartment）----------
  // level1.js：工作台四件遗物 R-01 ~ R-04 全部可由玩家发现
  level1: [
    { rid: "R-01", pos: [-2.6, 1.3, -4.5], variant: "relic",     label: "被修补的家庭照片" },
    { rid: "R-02", pos: [2.6, 1.2, -4.5],  variant: "relic-sys", label: "七年豆浆消费记录" },
    { rid: "R-03", pos: [-1.2, 1.5, -6.5], variant: "relic-sys", label: "B17机械门禁磨损" },
    { rid: "R-04", pos: [1.4, 1.1, -6.3],  variant: "relic",     label: "纸质便签" },
  ],

  // ---------- 关卡2：消失的27分钟（command）----------
  // level2.js：阶段B 背景调查 R-06/R-07/R-08，冲突归档 R-09/R-10
  level2: [
    { rid: "R-06", pos: [-3.4, 1.4, -4.2], variant: "relic-sys", label: "周岚新闻发布记录" },
    { rid: "R-07", pos: [-1.4, 1.2, -6.0], variant: "relic-sys", label: "医院能源告警" },
    { rid: "R-08", pos: [0.8, 1.5, -5.2],  variant: "relic-sys", label: "海堤维护日志" },
    { rid: "R-09", pos: [3.0, 1.3, -4.4],  variant: "relic-sys", label: "周岚“实时通话”录音" },
    { rid: "R-10", pos: [-6.0, 1.3, -4.5], variant: "relic-sys", label: "B17无网络区说明" },
  ],

  // ---------- 关卡3：谁删除了记忆（b17core）----------
  // level3.js：段落一 R-11 日志表层，段落二 R-12 罗峥应急录音
  // （R-13 由字段恢复流程产出，非现场拾取点，不列入）
  level3: [
    { rid: "R-11", pos: [-1.8, 1.4, -5.0], variant: "relic-sys", label: "WHITE NOISE方案" },
    { rid: "R-12", pos: [1.8, 1.3, -5.0],  variant: "relic-sys", label: "罗峥应急录音" },
  ],

  // ---------- 关卡4：档案助手07（hub）----------
  // level4.js：birthdayVoice 测试归档 R-05，调查点 R-14，
  //           carrot 测试 R-15，soyLight 测试 R-16
  // （hub 传送门弧带半径 6~8，点位收在半径 ≤5 内侧避免冲突）
  level4: [
    { rid: "R-05", pos: [-2.2, 1.2, -3.2], variant: "relic",     label: "小满生日语音" },
    { rid: "R-14", pos: [2.2, 1.4, -3.2],  variant: "relic-sys", label: "07创建日志" },
    { rid: "R-15", pos: [-1.1, 1.5, -4.8], variant: "relic",     label: "胡萝卜细节" },
    { rid: "R-16", pos: [1.1, 1.1, -4.8],  variant: "relic",     label: "豆浆店留灯记忆" },
  ],

  // ---------- 关卡5：最后选择（b17corridor）----------
  // level5.js：阶段1 录像恢复归档 R-17，隐藏调查点 R-18
  level5: [
    { rid: "R-17", pos: [-1.6, 1.4, -5.5], variant: "relic-sys", label: "B17最后录像" },
    { rid: "R-18", pos: [1.7, 1.2, -5.2],  variant: "relic-sys", label: "共识修正调用历史" },
  ],
};
