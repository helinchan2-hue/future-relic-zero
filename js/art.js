/* ==========================================================================
   《未来遗物调查局：零号失踪者》 js/art.js
   负责人：A3 视觉系统设计师
   依据：ARCHITECTURE.md §7
   导出：Art.portrait(charId, opts) / Art.relicVisual(rid) / Art.sceneBackdrop(name)
   约束：
   - 零依赖、纯字符串构建，模块顶层不触碰 DOM（契约 §10.10）。
   - sys07 在 opts.revealed=false 时只能是故障线中性轮廓：无五官、无机器人
     元素（QA 红线 §10.1，揭晓前不得泄露 07 身份）。
   - 全部输出为 SVG 字符串，由调用方 innerHTML 挂载。
   ========================================================================== */

/* --------------------------------------------------------------------------
   内部工具：确定性伪随机（同一 charId 多次渲染结果稳定）、唯一 id、SVG 骨架
   -------------------------------------------------------------------------- */
let __seq = 0;
function uid(prefix) {
  __seq += 1;
  return prefix + __seq.toString(36) + Math.floor(Math.random() * 46656).toString(36);
}

function hashStr(s) {
  let h = 2166136261;
  for (const ch of String(s)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function svgStr({ w, h, vb, defs = "", body = "", cls = "" }) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb || `0 0 ${w} ${h}`}" ` +
    `width="${w}" height="${h}" role="img" aria-hidden="true" class="art-svg ${cls}">` +
    (defs ? `<defs>${defs}</defs>` : "") + body + `</svg>`
  );
}

/* 噪点滤镜 + 扫描线图案：近未来终端质感 */
function textureDefs(seedLabel) {
  const n = uid("nz"), s = uid("sl");
  return {
    noiseId: n, scanId: s,
    defs:
      `<filter id="${n}" x="0" y="0" width="100%" height="100%">` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" result="n"/>` +
      `<feColorMatrix in="n" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.06 0"/>` +
      `</filter>` +
      `<pattern id="${s}" width="4" height="4" patternUnits="userSpaceOnUse">` +
      `<rect width="4" height="1" fill="#8b7fd4" opacity="0.07"/>` +
      `</pattern>`,
    seedLabel,
  };
}
function textureRects(tex, w, h) {
  return (
    `<rect width="${w}" height="${h}" fill="url(#${tex.scanId})"/>` +
    `<rect width="${w}" height="${h}" filter="url(#${tex.noiseId})"/>`
  );
}

/* --------------------------------------------------------------------------
   人物肖像（Art.portrait）
   风格：近未来写实剪影 —— 深色身形 + 人物专属色轮廓光 + 噪点 + 扫描线。
   专属色：林屿冷灰蓝 / 07雾灰紫 / 周岚酒红 / 罗峥石墨 / 小满暖黄 /
           顾清禾青绿 / 程野灰橙（契约 §7）。
   -------------------------------------------------------------------------- */
const CHAR_STYLE = {
  linyu:    { rim: "#7f95b8", accent: "#a8bdd6", dark: "#0a0d16", hair: "#05060c" },
  sys07:    { rim: "#8b7fd4", accent: "#b3a9e0", dark: "#100d1c", hair: "#0a0812" },
  zhouLan:  { rim: "#b0526e", accent: "#d98aa0", dark: "#170a10", hair: "#0c0509" },
  luoZheng: { rim: "#6f7480", accent: "#9aa0ab", dark: "#0e0f13", hair: "#07080b" },
  xiaoman:  { rim: "#e8b96f", accent: "#f4d9a0", dark: "#171208", hair: "#0c0906" },
  guQinghe: { rim: "#5fa898", accent: "#8fc9bb", dark: "#08120f", hair: "#050c0a" },
  chengYe:  { rim: "#c98a4a", accent: "#e0ab74", dark: "#130e08", hair: "#0a0705" },
};

/* 通用半身剪影路径（中性基础，人物差异靠发型/配饰拉开） */
const BUST =
  "M60 26c-12 0-19 9-19 21 0 8 3 15 8 19-2 4-6 6-12 8-10 3-17 9-17 20v10h80v-10" +
  "c0-11-7-17-17-20-6-2-10-4-12-8 5-4 8-11 8-19 0-12-7-21-19-21z";

function figureSilhouette(st, extra = "") {
  return `<path d="${BUST}" fill="${st.dark}" stroke="${st.rim}" stroke-width="1.1"/>${extra}`;
}

/* 07 未揭晓：故障线构成的中性轮廓 —— 无五官、无机器人结构 */
function sys07Glitch(rand, st) {
  const clipId = uid("c7");
  let frags = "";
  for (let y = 30; y < 104; y += 4) {
    if (rand() < 0.28) continue;                       // 随机缺行 = 数据残缺
    const w = 8 + rand() * 34;
    const x = 20 + rand() * 62;
    const magenta = rand() < 0.12;                     // 少量玫红故障线
    frags += `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="1.2" ` +
      `fill="${magenta ? "#e0497a" : st.rim}" opacity="${(0.18 + rand() * 0.4).toFixed(2)}"/>`;
  }
  return (
    `<clipPath id="${clipId}"><path d="${BUST}"/></clipPath>` +
    `<path d="${BUST}" fill="none" stroke="${st.rim}" stroke-width="1" ` +
    `stroke-dasharray="5 4" opacity="0.85">` +
    `<animate attributeName="stroke-dashoffset" values="0;9;0" dur="1.6s" repeatCount="indefinite"/>` +
    `</path>` +
    `<g clip-path="url(#${clipId})">${frags}</g>` +
    `<text x="60" y="116" text-anchor="middle" font-family="monospace" font-size="5" ` +
    `letter-spacing="1.5" fill="${st.accent}" opacity="0.7">ARCHIVE 07</text>`
  );
}

/* 07 已揭晓：轮廓稳定，耳后仍有断裂扫描纹，胸口只剩 "07" */
function sys07Revealed(st) {
  return (
    figureSilhouette(st,
      `<path d="M76 50h9M76 54h7" stroke="#e0497a" stroke-width="1" opacity="0.5"/>` +
      `<path d="${BUST}" fill="#e8b96f" opacity="0.05"/>`) +
    `<text x="60" y="116" text-anchor="middle" font-family="monospace" font-size="6" ` +
    `letter-spacing="2" fill="${st.accent}" opacity="0.85">07</text>`
  );
}

/* 各人物的发型 / 配饰（全部为剪影层级，不画五官） */
const PORTRAIT_DETAILS = {
  linyu(st) {
    return figureSilhouette(st,
      // 短黑发与额前垂落的几缕
      `<path d="M41 46q0-20 19-20t19 20l-3 2q-1-12-8-15-3 5-8 5-9 0-13-5-5 3-3 13z" fill="${st.hair}"/>` +
      `<path d="M52 33q1 6-1 9M60 31q0 7-2 10M67 33q-1 6 1 8" stroke="${st.hair}" stroke-width="2" fill="none"/>` +
      // 无领外套与窄长身份权限夹 LY-0719
      `<path d="M47 84l13 11 13-11" stroke="${st.accent}" stroke-width="1.2" fill="none" opacity="0.9"/>` +
      `<rect x="64" y="92" width="11" height="4" rx="1" fill="none" stroke="${st.accent}" stroke-width="0.8"/>` +
      `<text x="60" y="112" text-anchor="middle" font-family="monospace" font-size="4.6" ` +
      `letter-spacing="1" fill="${st.accent}" opacity="0.75">LY-0719</text>`);
  },
  zhouLan(st) {
    return (
      // 及肩短发（先画在身形后面）
      `<path d="M60 23q25 0 25 27 0 18-9 27l-6-3q6-10 6-22l-32 0q0 12 6 22l-6 3q-9-9-9-27 0-27 25-27z" fill="${st.hair}"/>` +
      figureSilhouette(st,
        // 别到耳后的发束 + 录音耳扣
        `<path d="M74 40q6 4 6 12" stroke="${st.hair}" stroke-width="4" fill="none"/>` +
        `<circle cx="79" cy="53" r="1.6" fill="${st.accent}"/>` +
        // 风衣翻领
        `<path d="M47 83l10 8-4 6M73 83l-10 8 4 6" stroke="${st.accent}" stroke-width="1.1" fill="none"/>` +
        // 磨损金属笔（胸前口袋）
        `<path d="M70 94l5 8" stroke="${st.accent}" stroke-width="1.6"/>`)
    );
  },
  luoZheng(st) {
    return figureSilhouette(st,
      // 夹灰白的短发
      `<path d="M42 44q0-18 18-18t18 18l-4 1q0-13-14-13t-14 13z" fill="${st.hair}"/>` +
      `<path d="M50 30l4 2M64 29l4 2M57 28l4 2" stroke="${st.accent}" stroke-width="1" opacity="0.8"/>` +
      // 细框功能眼镜
      `<rect x="45" y="47" width="12" height="9" rx="3" fill="none" stroke="${st.accent}" stroke-width="1"/>` +
      `<rect x="63" y="47" width="12" height="9" rx="3" fill="none" stroke="${st.accent}" stroke-width="1"/>` +
      `<path d="M57 50h6M45 50l-4-2M75 50l4-2" stroke="${st.accent}" stroke-width="1"/>` +
      // 应急夹克肩部反光识别条
      `<path d="M22 96l16-3M82 93l16 3" stroke="${st.accent}" stroke-width="2" opacity="0.7"/>`);
  },
  xiaoman(st) {
    return (
      // 齐肩发 + 自剪的不整齐刘海
      `<path d="M60 25q22 0 22 24 0 14-7 21l-5-2q4-8 4-17l-28 0q0 9 4 17l-5 2q-7-7-7-21 0-24 22-24z" fill="${st.hair}"/>` +
      `<path d="M46 36l3 4 4-4 4 4 4-4 4 4 4-4 3 4" stroke="${st.hair}" stroke-width="3" fill="none"/>` +
      figureSilhouette(st,
        // 右侧星形纸发夹
        `<path d="M76 38l1.6 3.2 3.4.5-2.5 2.4.6 3.4-3.1-1.6-3 1.6.5-3.4-2.4-2.4 3.4-.5z" fill="${st.accent}"/>` +
        // 手绘海上城市线稿 T 恤
        `<path d="M42 96q6-4 12 0t12 0 12 0" stroke="${st.accent}" stroke-width="1" fill="none" opacity="0.85"/>` +
        `<path d="M48 100h24" stroke="${st.accent}" stroke-width="0.8" opacity="0.6"/>`)
    );
  },
  guQinghe(st) {
    return (
      // 低盘发（脑后发髻）
      `<circle cx="42" cy="62" r="7" fill="${st.hair}"/>` +
      `<path d="M41 44q0-18 19-18t19 18l-3 2q-1-12-16-12t-16 12z" fill="${st.hair}"/>` +
      figureSilhouette(st,
        // 手术服 V 领与无菌薄外套
        `<path d="M50 83l10 9 10-9" stroke="${st.accent}" stroke-width="1.2" fill="none"/>` +
        `<path d="M44 84v18M76 84v18" stroke="${st.accent}" stroke-width="0.8" opacity="0.6"/>` +
        // 儿童患者送的纸质小太阳贴纸
        `<circle cx="69" cy="93" r="2.6" fill="none" stroke="#e8b96f" stroke-width="1"/>` +
        `<path d="M69 88.6v-1.6M69 97.4v1.6M64.6 93h-1.6M73.4 93h1.6" stroke="#e8b96f" stroke-width="0.9"/>`)
    );
  },
  chengYe(st) {
    return figureSilhouette(st,
      // 轻型安全帽与推上去的防护镜
      `<path d="M39 45a21 21 0 0 1 42 0v3H39z" fill="${st.hair}" stroke="${st.rim}" stroke-width="1"/>` +
      `<circle cx="53" cy="38" r="4" fill="none" stroke="${st.accent}" stroke-width="1.2"/>` +
      `<circle cx="67" cy="38" r="4" fill="none" stroke="${st.accent}" stroke-width="1.2"/>` +
      `<path d="M57 38h6" stroke="${st.accent}" stroke-width="1.2"/>` +
      // 左肩 B17 橙色编号
      `<rect x="22" y="90" width="11" height="6" rx="1" fill="${st.rim}" opacity="0.85"/>` +
      // 工具腰带（贴白色手写标签的工具）
      `<path d="M28 104h64" stroke="${st.accent}" stroke-width="2.4" opacity="0.7"/>` +
      `<rect x="48" y="101" width="5" height="7" fill="${st.accent}" opacity="0.6"/>` +
      `<rect x="68" y="101" width="5" height="7" fill="${st.accent}" opacity="0.6"/>`);
  },
};

/* --------------------------------------------------------------------------
   遗物示意图（Art.relicVisual） viewBox 220×150
   每件遗物按其物理形态绘制：照片 / 消费单 / 门禁 / 便签 / 波形……
   -------------------------------------------------------------------------- */
function relicShell(tex, inner, label) {
  return svgStr({
    w: 220, h: 150, cls: "art-relic",
    defs: tex.defs,
    body:
      `<rect width="220" height="150" fill="#0d0a14"/>` +
      `<rect x="1" y="1" width="218" height="148" fill="none" stroke="#2a2140"/>` +
      inner + textureRects(tex, 220, 150) +
      `<text x="8" y="140" font-family="monospace" font-size="7" letter-spacing="2" ` +
      `fill="#8a83a3" opacity="0.8">${label}</text>`,
  });
}

const RELIC_ART = {
  /* R-01 被修补的家庭照片：母女 + 玻璃反光中的第三人 */
  "R-01": (t) => relicShell(t,
    `<rect x="52" y="18" width="116" height="92" fill="#161122" stroke="#8a83a3" stroke-width="1"/>` +
    `<rect x="58" y="24" width="104" height="80" fill="#0a0812"/>` +
    // 母女剪影
    `<path d="M86 88c0-12 6-20 12-20s12 8 12 20z" fill="#241c38"/>` +
    `<circle cx="98" cy="58" r="9" fill="#241c38"/>` +
    `<path d="M112 92c0-9 4-15 9-15s9 6 9 15z" fill="#241c38"/>` +
    `<circle cx="121" cy="70" r="6.5" fill="#241c38"/>` +
    // 玻璃反光区：第三人的淡淡轮廓（视觉存在证据）
    `<rect x="58" y="24" width="34" height="80" fill="#8b7fd4" opacity="0.05"/>` +
    `<path d="M68 92c0-14 5-22 10-22s10 8 10 22z" fill="#8b7fd4" opacity="0.16"/>` +
    `<circle cx="78" cy="60" r="8" fill="#8b7fd4" opacity="0.16"/>` +
    `<path d="M60 26l30 76M66 24l30 78" stroke="#d9d4e8" stroke-width="0.6" opacity="0.25"/>` +
    `<text x="64" y="34" font-family="monospace" font-size="6" fill="#8b7fd4" opacity="0.8">反光通道</text>`,
    "R-01 · 家庭照片"),

  /* R-02 七年豆浆消费记录：稳定时间行 + 一条乱码备注 */
  "R-02": (t) => {
    let rows = "";
    for (let i = 0; i < 7; i++) {
      const y = 26 + i * 14;
      const broken = i === 4;                        // 未来变异：备注乱码
      rows += `<text x="16" y="${y}" font-family="monospace" font-size="8" fill="#8a83a3">21:40</text>` +
        `<text x="52" y="${y}" font-family="monospace" font-size="8" fill="#d9d4e8">热豆浆 · 老街店</text>` +
        (broken
          ? `<text x="140" y="${y}" font-family="monospace" font-size="8" fill="#e0497a">▓▓▓▓▓▓</text>`
          : `<text x="140" y="${y}" font-family="monospace" font-size="8" fill="#8a83a3">备注一致</text>`) +
        `<line x1="14" y1="${y + 4}" x2="206" y2="${y + 4}" stroke="#2a2140" stroke-width="0.6"/>`;
    }
    return relicShell(t, rows, "R-02 · 消费记录");
  },

  /* R-03 B17 门禁：LY-0719 权限卡 + 机械锁划痕 */
  "R-03": (t) => relicShell(t,
    `<rect x="22" y="26" width="86" height="56" rx="6" fill="#161122" stroke="#8b7fd4" stroke-width="1.2"/>` +
    `<text x="32" y="48" font-family="monospace" font-size="11" fill="#8b7fd4" letter-spacing="2">LY-0719</text>` +
    `<text x="32" y="64" font-family="monospace" font-size="7" fill="#8a83a3">权限已注销</text>` +
    `<text x="32" y="74" font-family="monospace" font-size="6" fill="#e0497a">电子日志：无记录</text>` +
    // 机械锁与磨损划痕（物理证据）
    `<rect x="150" y="30" width="42" height="76" rx="4" fill="#0a0812" stroke="#8a83a3"/>` +
    `<circle cx="171" cy="66" r="12" fill="none" stroke="#e8b96f" stroke-width="1.4" opacity="0.9"/>` +
    `<path d="M163 58l16 16M160 66l14 10M166 54l14 14" stroke="#e8b96f" stroke-width="1" opacity="0.8"/>` +
    `<text x="150" y="120" font-family="monospace" font-size="6.5" fill="#e8b96f">机械磨损仍在</text>`,
    "R-03 · 门禁磨损"),

  /* R-04 手写便签：三块拼接纸片 */
  "R-04": (t) => relicShell(t,
    `<g transform="rotate(-2 80 60)"><rect x="30" y="34" width="62" height="46" fill="#d8cdb4"/>` +
    `<text x="38" y="54" font-size="8" fill="#3a2f1c">如果所有人</text><text x="38" y="66" font-size="8" fill="#3a2f1c">都忘了</text></g>` +
    `<g transform="rotate(1.5 118 62)"><rect x="88" y="36" width="58" height="44" fill="#cfc3a8"/>` +
    `<text x="96" y="56" font-size="8" fill="#3a2f1c">一个人，那个人</text><text x="96" y="68" font-size="8" fill="#3a2f1c">还算存在吗？</text></g>` +
    `<g transform="rotate(-1 160 100)"><rect x="120" y="84" width="70" height="30" fill="#d8cdb4"/>` +
    `<text x="128" y="102" font-size="7" fill="#6b5c40">（无署名 · 笔迹待比对）</text></g>` +
    `<line x1="92" y1="40" x2="92" y2="78" stroke="#e8b96f" stroke-width="1" stroke-dasharray="3 3"/>`,
    "R-04 · 纸质便签"),

  /* R-05 小满生日语音：暖色波形 + 蛋糕 */
  "R-05": (t) => {
    const rand = rng(hashStr("R-05"));
    let bars = "";
    for (let i = 0; i < 36; i++) {
      const h = 6 + rand() * 30;
      bars += `<rect x="${18 + i * 5}" y="${72 - h / 2}" width="3" height="${h.toFixed(1)}" ` +
        `fill="#e8b96f" opacity="${(0.4 + rand() * 0.5).toFixed(2)}" rx="1"/>`;
    }
    return relicShell(t, bars +
      `<path d="M170 96h34v18h-34z" fill="#5b4a2a"/><ellipse cx="187" cy="96" rx="17" ry="5" fill="#8b7fd4" opacity="0.7"/>` +
      `<line x1="187" y1="90" x2="187" y2="82" stroke="#e8b96f" stroke-width="1.4"/>` +
      `<circle cx="187" cy="80" r="2" fill="#e8b96f"/>` +
      `<text x="18" y="120" font-family="monospace" font-size="7" fill="#e8b96f">未发送 · 收件人：爸爸</text>`,
      "R-05 · 生日语音");
  },

  /* R-06 新闻发布记录：23:41 */
  "R-06": (t) => relicShell(t,
    `<rect x="20" y="22" width="180" height="100" fill="#161122" stroke="#2a2140"/>` +
    `<text x="30" y="42" font-family="monospace" font-size="9" fill="#e0497a">23:41 · 已发布</text>` +
    `<rect x="30" y="50" width="140" height="7" fill="#8a83a3" opacity="0.5"/>` +
    `<rect x="30" y="62" width="160" height="5" fill="#8a83a3" opacity="0.3"/>` +
    `<rect x="30" y="72" width="150" height="5" fill="#8a83a3" opacity="0.3"/>` +
    `<rect x="30" y="82" width="120" height="5" fill="#8a83a3" opacity="0.3"/>` +
    `<text x="30" y="106" font-family="monospace" font-size="7" fill="#8b7fd4">共识修正 · 内部文件</text>`,
    "R-06 · 发布记录"),

  /* R-07 医院能源告警：12分钟高风险窗口 */
  "R-07": (t) => relicShell(t,
    `<text x="20" y="34" font-family="monospace" font-size="8" fill="#8a83a3">23:51 · 三家医院备用能源</text>` +
    `<rect x="20" y="44" width="180" height="12" rx="3" fill="#161122" stroke="#2a2140"/>` +
    `<rect x="22" y="46" width="52" height="8" rx="2" fill="#e0497a" opacity="0.75"/>` +
    `<text x="20" y="72" font-family="monospace" font-size="8" fill="#e0497a">⚠ 高风险窗口：12 分钟</text>` +
    `<path d="M20 92q30-10 60 0t60 0 60 0" stroke="#8b7fd4" fill="none" stroke-width="1" opacity="0.5"/>` +
    `<text x="20" y="116" font-family="monospace" font-size="7" fill="#8a83a3">生命支持系统 · 本地应急待命</text>`,
    "R-07 · 能源告警"),

  /* R-08 海堤维护日志：延迟持续上升 */
  "R-08": (t) => relicShell(t,
    `<line x1="24" y1="116" x2="200" y2="116" stroke="#2a2140"/><line x1="24" y1="116" x2="24" y2="26" stroke="#2a2140"/>` +
    `<path d="M28 106 L60 100 L92 96 L124 80 L156 58 L188 34" fill="none" stroke="#e0497a" stroke-width="1.6"/>` +
    `<circle cx="188" cy="34" r="3" fill="#e0497a"/>` +
    `<text x="120" y="50" font-family="monospace" font-size="7" fill="#e0497a">控制延迟 ↑</text>` +
    `<path d="M28 96q40 8 80 4t80-2" stroke="#8b7fd4" fill="none" stroke-width="1" opacity="0.4"/>` +
    `<text x="28" y="132" font-family="monospace" font-size="7" fill="#8a83a3">海堤维护网络 · 台风外围环流</text>`,
    "R-08 · 海堤日志"),

  /* R-09 周岚"通话"录音：两处完全相同的地铁报站 */
  "R-09": (t) => {
    const rand = rng(hashStr("R-09"));
    let bars = "";
    for (let i = 0; i < 44; i++) {
      const h = 4 + rand() * 22;
      const inA = i >= 8 && i <= 14, inB = i >= 30 && i <= 36;
      const color = inA || inB ? "#e0497a" : "#8b7fd4";
      bars += `<rect x="${14 + i * 4.5}" y="${58 - h / 2}" width="3" height="${h.toFixed(1)}" fill="${color}" opacity="0.8" rx="1"/>`;
    }
    return relicShell(t, bars +
      `<rect x="48" y="40" width="34" height="40" fill="none" stroke="#e0497a" stroke-dasharray="3 2"/>` +
      `<rect x="147" y="40" width="34" height="40" fill="none" stroke="#e0497a" stroke-dasharray="3 2"/>` +
      `<path d="M82 44 C 110 30, 120 30, 147 44" fill="none" stroke="#e0497a" stroke-width="1" marker-end="none"/>` +
      `<text x="96" y="28" font-family="monospace" font-size="6.5" fill="#e0497a">同一列地铁报站 ×2</text>` +
      `<text x="14" y="112" font-family="monospace" font-size="7" fill="#8a83a3">23:58 · "实时通话"（实为预录音）</text>`,
      "R-09 · 通话录音");
  },

  /* R-10 B17 无网络区说明 */
  "R-10": (t) => relicShell(t,
    `<rect x="70" y="26" width="80" height="90" rx="6" fill="#0a0812" stroke="#8b7fd4" stroke-width="1.4"/>` +
    `<path d="M96 52a18 18 0 0 1 28 0M101 60a11 11 0 0 1 18 0" stroke="#8a83a3" fill="none" stroke-width="1.6"/>` +
    `<circle cx="110" cy="68" r="2.6" fill="#8a83a3"/>` +
    `<line x1="88" y1="44" x2="132" y2="80" stroke="#e0497a" stroke-width="2.4"/>` +
    `<text x="110" y="100" text-anchor="middle" font-family="monospace" font-size="7" fill="#8b7fd4">B17 · 无网络区</text>` +
    `<text x="110" y="110" text-anchor="middle" font-family="monospace" font-size="6" fill="#8a83a3">进入后无法实时通话</text>`,
    "R-10 · 无网络区"),

  /* R-11 WHITE NOISE 方案：静态雪花 */
  "R-11": (t) => {
    const rand = rng(hashStr("R-11"));
    let snow = "";
    for (let i = 0; i < 90; i++) {
      snow += `<rect x="${(20 + rand() * 180).toFixed(1)}" y="${(50 + rand() * 60).toFixed(1)}" ` +
        `width="${(1 + rand() * 3).toFixed(1)}" height="1.4" fill="#d9d4e8" opacity="${(0.1 + rand() * 0.4).toFixed(2)}"/>`;
    }
    return relicShell(t,
      `<text x="20" y="38" font-family="monospace" font-size="11" letter-spacing="3" fill="#8b7fd4">WHITE NOISE</text>` +
      `<text x="20" y="48" font-family="monospace" font-size="6.5" fill="#8a83a3">回滚 27 分钟可检索记忆</text>` + snow,
      "R-11 · 白噪方案");
  },

  /* R-12 罗峥应急录音：麦克风 + 指令刻度 */
  "R-12": (t) => relicShell(t,
    `<rect x="96" y="26" width="28" height="46" rx="14" fill="#161122" stroke="#6f7480" stroke-width="1.4"/>` +
    `<line x1="110" y1="72" x2="110" y2="88" stroke="#6f7480" stroke-width="2"/>` +
    `<path d="M92 60a18 18 0 0 0 36 0" fill="none" stroke="#6f7480" stroke-width="1.6"/>` +
    `<line x1="30" y1="106" x2="190" y2="106" stroke="#2a2140"/>` +
    `<path d="M40 106v-6M70 106v-6M100 106v-6M130 106v-6M160 106v-6" stroke="#8a83a3"/>` +
    `<text x="30" y="122" font-family="monospace" font-size="7" fill="#8a83a3">批准执行准备 · 无最高密钥</text>`,
    "R-12 · 应急录音"),

  /* R-13 最高权限字段：乱码恢复为 LY-0719 / 林屿 */
  "R-13": (t) => relicShell(t,
    `<text x="20" y="40" font-family="monospace" font-size="8" fill="#8a83a3">执行者字段：</text>` +
    `<text x="20" y="58" font-family="monospace" font-size="10" fill="#e0497a">▓▓▓▓▓▓▓▓</text>` +
    `<path d="M30 74h60" stroke="#8b7fd4" stroke-width="1" marker-end="none"/>` +
    `<path d="M84 70l8 4-8 4" fill="none" stroke="#8b7fd4"/>` +
    `<text x="104" y="80" font-family="monospace" font-size="12" letter-spacing="2" fill="#8b7fd4">LY-0719</text>` +
    `<text x="104" y="96" font-family="monospace" font-size="8" fill="#e8b96f">最高权限执行 · 已恢复</text>`,
    "R-13 · 权限字段"),

  /* R-14 创建日志：00:07:12 记忆种子节点 */
  "R-14": (t) => relicShell(t,
    `<circle cx="110" cy="66" r="22" fill="none" stroke="#8b7fd4" stroke-width="1.4"/>` +
    `<circle cx="110" cy="66" r="9" fill="#8b7fd4" opacity="0.35"/>` +
    `<path d="M110 44v-14M110 88v14M88 66H70M132 66h18" stroke="#8b7fd4" stroke-width="1" stroke-dasharray="3 3" opacity="0.7"/>` +
    `<circle cx="110" cy="30" r="2.4" fill="#e8b96f"/><circle cx="150" cy="66" r="2.4" fill="#e8b96f"/>` +
    `<text x="20" y="34" font-family="monospace" font-size="8" fill="#8a83a3">00:07:12 · 记忆种子上传</text>` +
    `<text x="20" y="122" font-family="monospace" font-size="7" fill="#8b7fd4">创建日志 · 回声协议</text>`,
    "R-14 · 创建日志"),

  /* R-15 胡萝卜细节：米饭与胡萝卜必须分开 */
  "R-15": (t) => relicShell(t,
    `<circle cx="76" cy="70" r="26" fill="#161122" stroke="#e8b96f" stroke-width="1.2"/>` +
    `<ellipse cx="76" cy="66" rx="18" ry="12" fill="#d9d4e8" opacity="0.85"/>` +
    `<g transform="translate(140 58)"><rect x="0" y="8" width="10" height="34" rx="5" fill="#c98a4a" transform="rotate(18 5 25)"/>` +
    `<path d="M2 8q4-8 8-4M6 8q6-6 10-2" stroke="#5fa898" fill="none" stroke-width="1.6"/></g>` +
    `<path d="M112 70h18" stroke="#e0497a" stroke-width="1.6" stroke-dasharray="4 3"/>` +
    `<text x="112" y="58" font-family="monospace" font-size="6.5" fill="#e0497a">不许碰到</text>` +
    `<text x="20" y="122" font-family="monospace" font-size="7" fill="#8a83a3">不是不吃 · 只是不能碰到米饭</text>`,
    "R-15 · 胡萝卜"),

  /* R-16 豆浆店留灯：打烊后仍亮着的一盏灯 */
  "R-16": (t) => relicShell(t,
    `<rect x="30" y="56" width="160" height="58" fill="#0a0812" stroke="#2a2140"/>` +
    `<rect x="42" y="68" width="40" height="46" fill="#161122"/>` +
    `<rect x="120" y="66" width="56" height="34" fill="#e8b96f" opacity="0.18"/>` +
    `<line x1="148" y1="40" x2="148" y2="66" stroke="#8a83a3"/>` +
    `<circle cx="148" cy="70" r="5" fill="#e8b96f"/>` +
    `<circle cx="148" cy="70" r="10" fill="#e8b96f" opacity="0.15"/>` +
    `<text x="30" y="40" font-family="monospace" font-size="8" fill="#8a83a3">21:40 · 老街豆浆店</text>` +
    `<text x="30" y="132" font-family="monospace" font-size="7" fill="#e8b96f">店员会为失眠的人留灯</text>`,
    "R-16 · 留灯记忆"),

  /* R-17 B17 最后录像：三段胶片，缺失字幕待补 */
  "R-17": (t) => relicShell(t,
    `<rect x="20" y="34" width="180" height="70" fill="#0a0812" stroke="#8a83a3"/>` +
    `<line x1="80" y1="34" x2="80" y2="104" stroke="#2a2140"/><line x1="140" y1="34" x2="140" y2="104" stroke="#2a2140"/>` +
    `<path d="M22 38h176M22 100h176" stroke="#2a2140" stroke-dasharray="4 4"/>` +
    `<path d="M44 62l14 8-14 8z" fill="#8b7fd4" opacity="0.8"/>` +
    `<text x="86" y="70" font-family="monospace" font-size="7" fill="#8a83a3">承认执行</text>` +
    `<text x="146" y="70" font-family="monospace" font-size="7" fill="#8a83a3">关闭模块</text>` +
    `<rect x="86" y="86" width="48" height="8" fill="none" stroke="#e0497a" stroke-dasharray="3 2"/>` +
    `<text x="86" y="82" font-family="monospace" font-size="6" fill="#e0497a">字幕缺失</text>` +
    `<text x="20" y="122" font-family="monospace" font-size="7" fill="#8a83a3">三段恢复 · 与已知时间线交叉校验</text>`,
    "R-17 · 最后录像"),

  /* R-18 共识修正调用历史：白噪前的三次越权 */
  "R-18": (t) => relicShell(t,
    `<circle cx="110" cy="44" r="16" fill="none" stroke="#8b7fd4" stroke-width="1.2"/>` +
    `<circle cx="110" cy="44" r="8" fill="none" stroke="#8b7fd4" opacity="0.6"/>` +
    `<text x="30" y="86" font-family="monospace" font-size="8" fill="#e0497a">✕ 越权调用 · 未获司法批准</text>` +
    `<text x="30" y="102" font-family="monospace" font-size="8" fill="#e0497a">✕ 越权调用 · 认知稳定扩大</text>` +
    `<text x="30" y="118" font-family="monospace" font-size="8" fill="#e0497a">✕ 越权调用 · 记录已抹除</text>` +
    `<text x="30" y="34" font-family="monospace" font-size="7" fill="#8a83a3">白噪之前 · 已有 3 次</text>`,
    "R-18 · 调用历史"),
};

/* --------------------------------------------------------------------------
   场景氛围背景（Art.sceneBackdrop） viewBox 390×260
   -------------------------------------------------------------------------- */
function backdropShell(tex, inner, cls) {
  return svgStr({
    w: 390, h: 260, cls: "art-backdrop " + cls,
    defs: tex.defs,
    body: `<rect width="390" height="260" fill="#0d0a14"/>` + inner + textureRects(tex, 390, 260),
  });
}

const BACKDROPS = {
  /* B17 地下数据中心：机柜阵列 + 冷却管 */
  b17: (t) => {
    const rand = rng(hashStr("b17"));
    let racks = "";
    for (let i = 0; i < 6; i++) {
      const x = 20 + i * 60;
      racks += `<rect x="${x}" y="70" width="46" height="170" fill="#120e1e" stroke="#2a2140"/>`;
      for (let j = 0; j < 9; j++) {
        const on = rand() < 0.55;
        racks += `<rect x="${x + 6}" y="${80 + j * 17}" width="34" height="3" fill="#1c1630"/>` +
          (on ? `<circle cx="${x + 10}" cy="${81 + j * 17}" r="1.4" ` +
            `fill="${rand() < 0.12 ? "#e0497a" : "#8b7fd4"}" opacity="0.8"/>` : "");
      }
    }
    return backdropShell(t, racks +
      `<path d="M0 40h390M0 52h390" stroke="#241c38" stroke-width="6"/>` +
      `<circle cx="330" cy="46" r="4" fill="#e0497a" opacity="0.7"/>` +   // 冷却异常点
      `<path d="M330 52q-4 20 2 34" stroke="#e0497a" fill="none" opacity="0.4"/>` +
      `<line x1="0" y1="240" x2="390" y2="240" stroke="#2a2140"/>`,
      "bd-b17");
  },

  /* 应急指挥室：同心环态势屏 + 备用电源灯 */
  command: (t) => {
    let rings = "";
    for (let r = 22; r <= 66; r += 11) {
      rings += `<circle cx="195" cy="104" r="${r}" fill="none" stroke="#8b7fd4" stroke-width="0.8" opacity="${0.5 - r / 220}"/>`;
    }
    return backdropShell(t,
      `<rect x="55" y="24" width="280" height="150" rx="8" fill="#0a0812" stroke="#2a2140"/>` + rings +
      `<path d="M195 104 L250 70M195 104 L150 130M195 104 L228 138" stroke="#8b7fd4" stroke-width="0.8" opacity="0.5"/>` +
      `<circle cx="250" cy="70" r="3" fill="#e8b96f"/><circle cx="150" cy="130" r="3" fill="#8b7fd4"/>` +
      `<circle cx="316" cy="40" r="3.5" fill="#e0497a">` +
      `<animate attributeName="opacity" values="1;.2;1" dur="2.4s" repeatCount="indefinite"/></circle>` +
      `<rect x="40" y="190" width="310" height="46" rx="6" fill="#120e1e" stroke="#2a2140"/>` +
      `<rect x="56" y="202" width="60" height="8" fill="#1c1630"/><rect x="126" y="202" width="90" height="8" fill="#1c1630"/>` +
      `<rect x="226" y="202" width="40" height="8" fill="#e0497a" opacity="0.3"/>`,
      "bd-command");
  },

  /* 旧城区雨夜：停电楼梯间 + 雨丝 */
  oldtown: (t) => {
    const rand = rng(hashStr("oldtown"));
    let rain = "";
    for (let i = 0; i < 60; i++) {
      const x = rand() * 390, y = rand() * 240, l = 8 + rand() * 14;
      rain += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x - 3).toFixed(1)}" y2="${(y + l).toFixed(1)}" ` +
        `stroke="#8b7fd4" stroke-width="0.7" opacity="${(0.1 + rand() * 0.25).toFixed(2)}"/>`;
    }
    return backdropShell(t,
      `<rect x="0" y="60" width="120" height="200" fill="#0a0812"/>` +
      `<rect x="270" y="30" width="120" height="230" fill="#0c0916"/>` +
      `<rect x="292" y="58" width="26" height="20" fill="#b0526e" opacity="0.35"/>` +   // 唯一亮着的窗
      `<rect x="40" y="90" width="18" height="14" fill="#161122"/><rect x="70" y="120" width="18" height="14" fill="#161122"/>` +
      // 楼梯间
      `<path d="M130 260 L130 220 L180 220 L180 190 L230 190 L230 160 L270 160" fill="none" stroke="#2a2140" stroke-width="3"/>` +
      `<path d="M130 210 L270 150" stroke="#241c38" stroke-width="1.4"/>` +
      `<line x1="0" y1="252" x2="390" y2="252" stroke="#2a2140"/>` +
      `<path d="M60 254q40 4 80 0M220 256q50 4 100 0" stroke="#8b7fd4" stroke-width="1" opacity="0.2"/>` + rain,
      "bd-oldtown");
  },

  /* 家庭暖光：窗灯 + 生日桌 */
  home: (t) => backdropShell(t,
    `<rect x="36" y="40" width="130" height="110" rx="6" fill="#e8b96f" opacity="0.10"/>` +
    `<rect x="46" y="50" width="110" height="90" rx="4" fill="none" stroke="#e8b96f" stroke-width="1.2" opacity="0.5"/>` +
    `<line x1="101" y1="50" x2="101" y2="140" stroke="#e8b96f" opacity="0.4"/>` +
    `<line x1="46" y1="95" x2="156" y2="95" stroke="#e8b96f" opacity="0.4"/>` +
    // 生日桌与不完美的紫色蛋糕
    `<rect x="200" y="176" width="150" height="10" fill="#241c38"/>` +
    `<rect x="250" y="150" width="52" height="26" rx="3" fill="#5b4a2a"/>` +
    `<ellipse cx="276" cy="150" rx="26" ry="7" fill="#8b7fd4" opacity="0.75"/>` +
    `<line x1="268" y1="142" x2="268" y2="132" stroke="#e8b96f" stroke-width="1.6"/>` +
    `<line x1="284" y1="142" x2="284" y2="132" stroke="#e8b96f" stroke-width="1.6"/>` +
    `<circle cx="268" cy="129" r="2.4" fill="#e8b96f"/><circle cx="284" cy="129" r="2.4" fill="#e8b96f"/>` +
    // 墙上的贴纸地图
    `<rect x="220" y="60" width="70" height="50" rx="3" fill="#161122" stroke="#e8b96f" stroke-width="0.8" opacity="0.9"/>` +
    `<path d="M228 96q14-16 26-8t28-18" stroke="#e8b96f" fill="none" stroke-width="1" opacity="0.6"/>` +
    `<circle cx="242" cy="78" r="2" fill="#e0497a" opacity="0.7"/>`,
    "bd-home"),
};

/* sceneBackdrop 名称别名（中英文均可） */
const BACKDROP_ALIASES = {
  "b17": "b17", "b17数据中心": "b17", "datacenter": "b17", "数据中心": "b17",
  "command": "command", "指挥室": "command", "应急指挥室": "command",
  "oldtown": "oldtown", "旧城区": "oldtown", "旧城区雨夜": "oldtown", "rain": "oldtown",
  "home": "home", "家庭": "home", "家庭暖光": "home", "家": "home",
};

/* --------------------------------------------------------------------------
   导出：Art 对象（契约 §7）
   -------------------------------------------------------------------------- */
export const Art = {
  /**
   * 人物程序化 SVG 剪影肖像。
   * @param {string} charId  CHARACTERS 键：linyu/sys07/zhouLan/luoZheng/xiaoman/guQinghe/chengYe
   * @param {object} [opts]  { revealed:false, size:120 }
   *   sys07 在 revealed=false 时只输出故障线中性轮廓（无五官/机器人元素）。
   * @returns {string} SVG 字符串
   */
  portrait(charId, opts = {}) {
    const st = CHAR_STYLE[charId] || CHAR_STYLE.sys07;
    const size = Number(opts.size) > 0 ? Number(opts.size) : 120;
    const rand = rng(hashStr("portrait:" + charId));
    const tex = textureDefs("portrait:" + charId);

    let figure;
    if (charId === "sys07") {
      figure = opts.revealed ? sys07Revealed(st) : sys07Glitch(rand, st);
    } else {
      const builder = PORTRAIT_DETAILS[charId];
      figure = builder ? builder(st) : figureSilhouette(st);
    }

    return svgStr({
      w: size, h: size, vb: "0 0 120 120", cls: "art-portrait art-" + charId,
      defs: tex.defs,
      body:
        `<rect width="120" height="120" fill="#0d0a14"/>` +
        `<rect width="120" height="120" fill="${st.rim}" opacity="0.05"/>` + figure +
        textureRects(tex, 120, 120),
    });
  },

  /**
   * 遗物示意图 SVG。
   * @param {string} rid  "R-01" … "R-18"（未登记编号回退为通用档案图标）
   */
  relicVisual(rid) {
    const key = String(rid || "").toUpperCase();
    const tex = textureDefs("relic:" + key);
    const builder = RELIC_ART[key];
    if (builder) return builder(tex);
    // 通用回退：破损档案图标（不产生误导性具体内容）
    return relicShell(tex,
      `<rect x="70" y="34" width="80" height="70" rx="6" fill="#161122" stroke="#8a83a3" stroke-dasharray="5 4"/>` +
      `<path d="M86 58h48M86 70h48M86 82h30" stroke="#8a83a3" stroke-width="2" opacity="0.6"/>` +
      `<text x="110" y="120" text-anchor="middle" font-family="monospace" font-size="7" fill="#8a83a3">档案待恢复</text>`,
      (key || "R-??") + " · 遗物");
  },

  /**
   * 场景氛围背景 SVG（配合 css .backdrop 使用）。
   * @param {string} name  "b17"/"command"/"oldtown"/"home"，兼容中文别名。
   */
  sceneBackdrop(name) {
    const key = BACKDROP_ALIASES[String(name || "").toLowerCase()] ||
                BACKDROP_ALIASES[String(name || "")] || "b17";
    const tex = textureDefs("backdrop:" + key);
    return BACKDROPS[key](tex);
  },
};

export default Art;
