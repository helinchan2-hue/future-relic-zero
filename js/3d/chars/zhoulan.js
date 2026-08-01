// ============================================================
// chars/zhoulan.js — 周岚立体人偶构建器（定制人物 builder: 'zhoulan'）
// 角色标签：角色美术_AgentB（chars/zhoulan.js）
//
// 契约（engine3d.js 冻结，勿改引擎；与 xiaoman.js / guqinghe.js 完全一致）：
//   export function buildChar(THREE, track, opts)   // opts = { ch }
//     → { group, pick, tick }（另附 default 别名指向同一实现）
//   - group：THREE.Group，原点 = 脚底中心；引擎负责摆放 pos [-0.9,0,0.7]
//     并设 rotation.y = 0.4（faceYaw：侧向门口与窗台之间，environments.js oldtown 段冻结）。
//   - pick：不可见拾取 Mesh（罩住站姿全身），引擎注册射线点击对话。
//   - tick(t, dt, camPos)：每帧动画（呼吸/视线序列/攥纸条/猛回头）。
//   - track(res)：所有 Geometry / Material / Texture 必须经 track() 注册，
//     场景切换时由引擎统一 dispose；复用的 Geometry 只 track 一次。
//
// 坐标约定（group 局部空间，与 xiaoman.js / guqinghe.js 一致）：
//   +z = 人偶正面；+x = 她的右手侧；y = 高度，地板 y=0；
//   站姿身高 1.68m（成年人比例，头略大做风格化）。
//
// 形象锚点（docs_src/03 人物设定 §05 周岚，34 岁独立调查记者）：
//   身高 168cm，利落有力量的体态；鹅蛋偏方脸、略高颧骨、自然直眉；
//   健康暖肤色 + 少量雀斑；黑色及肩短发被雨打湿并别到耳后（湿发成缕）；
//   深酒红防水短风衣 + 黑色简洁上衣；斜挎采访包（包在地面，身上只有背带）；
//   左耳小型录音耳扣；警觉直接的眼神。
//   专属色彩：深酒红、黑色、纸张米白（辅助色玫红只留给房间态，不放在人偶上）。
//   禁忌（03 §05「避免出现」）：皮衣女战士/紧身战斗服/霓虹墨镜/黑客兜帽/
//   浓妆/网红脸/高跟鞋/枪械/赛博义肢/动漫风。
//
// 场景锚点（docs/OLDTOWN_ROOM_REDESIGN.md §〇/§五 + docs_src/01 时间线）：
//   白噪次夜 01:04 前后，停电雨夜的旧城区楼梯间。她 23:41 发布内部文件后
//   发现通讯记录被改写——「23:58 与林屿的实时通话」其实是 23:32 的预录音。
//   此刻她正把证据装进防水袋离线保存（手持半折证据袋与纸条，正在整理）。
//   动画叙事：视线在门口（警觉）→ 窗台手机（预录音后遗症）→ 消防栓箱
//   （藏证据处）之间巡扫；间歇攥紧手中纸条；偶尔猛地回头望一眼楼梯上方
//   再缓缓转回——她还在确认没有人跟上来。
//   全部程序化低模 + canvas 卡通贴图，禁止照片贴图（同 xiaoman/guqinghe 路线）。
// ============================================================

/* --------------------------------------------------------------------------
 * 小工具：canvas 程序化纹理（一切在 build 函数内执行，模块顶层零 DOM）
 * ------------------------------------------------------------------------ */

/** 创建 canvas 纹理并 track；draw(ctx, w, h) 由调用方绘制内容 */
function makeCanvasTex(THREE, track, w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return track(tex);
}

/** 风格化卡通五官（256²）：鹅蛋偏方脸的底妆靠头球形变完成，贴图负责
 *  暖肤色 + 少量雀斑 + 自然直眉 + 警觉直接的眼神 + 抿直的嘴角。
 *  底色必须与 skinMat 同色，球弧面拼回头球才看不出接缝。 */
function makeFaceTex(THREE, track) {
  return makeCanvasTex(THREE, track, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eabb90';                       // 肤色底（= skinMat，健康暖调）
    ctx.fillRect(0, 0, w, h);

    // 确定性伪随机（雀斑分布每次构建一致，不随刷新跳动）
    let seed = 20130719;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    // 略高颧骨：颧弓下方两道极淡的暖棕阴影（低饱和，只给结构不给妆感）
    for (const s of [-1, 1]) {
      const cx = w * 0.5 + s * w * 0.21, cy = h * 0.52;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 22);
      g.addColorStop(0, 'rgba(178,124,88,0.20)');
      g.addColorStop(1, 'rgba(178,124,88,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 24, cy - 24, 48, 48);
    }

    // 少量雀斑：鼻梁到两颊零星散布的小点（她长期在户外跑采访的痕迹）
    ctx.fillStyle = 'rgba(146,98,66,0.5)';
    for (let i = 0; i < 16; i++) {
      const fx = w * 0.5 + (rnd() - 0.5) * w * 0.46;   // 集中在面中横带
      const fy = h * 0.47 + (rnd() - 0.5) * h * 0.075;
      const fr = 0.9 + rnd() * 1.1;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 鼻梁与鼻尖：极淡的结构线（克制的卡通鼻，同 xiaoman/guqinghe 路线）
    ctx.strokeStyle = 'rgba(156,110,80,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.47);
    ctx.lineTo(w * 0.5 - 2, h * 0.52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5 - 1, h * 0.53, 4, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    // 眉毛：自然直眉——近乎水平、只在外端极轻下收，不描形不挑高
    ctx.strokeStyle = 'rgba(44,31,23,0.88)';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    for (const ex of [w * 0.36, w * 0.64]) {
      ctx.beginPath();
      ctx.moveTo(ex - 15, h * 0.332);
      ctx.quadraticCurveTo(ex, h * 0.326, ex + 14, h * 0.334);
      ctx.stroke();
    }

    // 眼睛：警觉直接——上睑线比顾清禾更开，虹膜露出约八成且居中（直视）
    for (const ex of [w * 0.36, w * 0.64]) {
      const ey = h * 0.408;
      // 上睑线（弧度打开，是「盯着看」的眼型而非疲惫的平眼）
      ctx.strokeStyle = '#372a20';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(ex - 13, ey - 1);
      ctx.quadraticCurveTo(ex, ey - 8.5, ex + 12, ey - 1);
      ctx.stroke();
      // 虹膜（居中直视，上缘只被上睑轻盖一线 = 警觉而非瞪视）
      ctx.fillStyle = '#2b1e15';
      ctx.beginPath();
      ctx.arc(ex, ey + 1.5, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,252,245,0.9)';
      ctx.beginPath();
      ctx.arc(ex - 2.2, ey - 0.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
      // 下睑浅线（收住眼型，避免卡通大眼）
      ctx.strokeStyle = 'rgba(96,70,54,0.42)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 9, ey + 8.5);
      ctx.quadraticCurveTo(ex, ey + 10.5, ex + 9, ey + 8.5);
      ctx.stroke();
    }

    // 嘴：抿直的一条线（克制、正在做决定的表情；不画唇彩）
    ctx.strokeStyle = '#9a5a50';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 9.5, h * 0.632);
    ctx.quadraticCurveTo(w * 0.5, h * 0.636, w * 0.5 + 9.5, h * 0.632);
    ctx.stroke();
    // 嘴角两侧各一点极淡的抿紧阴影
    ctx.strokeStyle = 'rgba(154,90,80,0.3)';
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + s * 9.5, h * 0.63);
      ctx.lineTo(w * 0.5 + s * 11.5, h * 0.628);
      ctx.stroke();
    }
  });
}

/** 手中纸条（128×96）：她的习惯——重要采访后手写一行「我遗漏了什么」。
 *  其余是速记短画与一道红笔线；纸面有攥过的折痕。 */
function makeNoteTex(THREE, track) {
  return makeCanvasTex(THREE, track, 128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f2ecdb';                       // 纸张米白（周岚专属色之一）
    ctx.fillRect(0, 0, w, h);

    // 攥过的折痕：两道斜向浅灰压印
    ctx.strokeStyle = 'rgba(150,132,102,0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(52, h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(86, 0); ctx.lineTo(72, h); ctx.stroke();

    // 速记短画：蓝黑墨水的紧行距小字（快记者的顿笔）
    ctx.strokeStyle = 'rgba(50,64,82,0.72)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    let seed = 2332;                                 // 种子取 23:32 预录音时刻
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 3; i++) {
      const y = 14 + i * 9;
      const x0 = 10 + rnd() * 4;
      const len = 58 + rnd() * 30;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      let x = x0;
      while (x < x0 + len) {
        const seg = 7 + rnd() * 12;
        ctx.lineTo(Math.min(x + seg, x0 + len), y + (rnd() - 0.5) * 1.6);
        x += seg + rnd() * 4;
        ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    // 一道红笔线（她给自己划重点的方式）
    ctx.strokeStyle = 'rgba(178,58,48,0.75)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(12, 41); ctx.lineTo(66, 41); ctx.stroke();

    // 底部那行手写字：「我遗漏了什么」（她的固定习惯，docs_src/03 §05 生活习惯）
    ctx.fillStyle = 'rgba(50,64,82,0.85)';
    ctx.font = 'bold 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('我遗漏了什么', 14, 74);
    // 句尾一个重重的问号钩（笔压加粗的一点）
    ctx.beginPath();
    ctx.arc(96, 72, 1.8, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** 贴地假阴影：径向渐变椭圆，中心 rgba(0,0,0,0.3) → 透明 */
function makeShadowTex(THREE, track) {
  return makeCanvasTex(THREE, track, 128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.30)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.15)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/* --------------------------------------------------------------------------
 * 小工具：肢体摆放与缓动（与 xiaoman.js / guqinghe.js 同一套约定）
 * ------------------------------------------------------------------------ */

/** 用单位圆柱（r=1, h=1，沿 +Y）在 from→to 之间拉一根肢体 */
function limbBetween(THREE, parent, geo, mat, from, to, radius) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize(),
  );
  m.scale.set(radius, len, radius);
  parent.add(m);
  return m;
}

/** smootherstep 平滑插值（所有动作包络用，两端速度为零） */
function smoother(x) {
  const k = Math.max(0, Math.min(1, x));
  return k * k * k * (k * (k * 6 - 15) + 10);
}

/** 角度归一化到 [-π, π] */
function wrapAngle(a) {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/** 最短路径角度插值 */
function lerpAngle(from, to, k) {
  return from + wrapAngle(to - from) * k;
}

/* --------------------------------------------------------------------------
 * 主构建：buildChar(THREE, track, opts)
 * -------------------------------------------------------------------------- */
export function buildChar(THREE, track, opts) {
  const group = new THREE.Group();
  const ch = (opts && opts.ch) || {};

  /* ---------- 共享几何（各 track 一次，多处复用） ---------- */
  const unitCylGeo = track(new THREE.CylinderGeometry(1, 1, 1, 12));   // 肢体/脖子
  const ballGeo = track(new THREE.SphereGeometry(1, 14, 10));          // 手/鞋/骨盆等
  const smallGeo = track(new THREE.SphereGeometry(1, 10, 7));          // 发缕/耳朵/小件（省面数）

  /* ---------- 共享材质（周岚色板：深酒红 × 黑 × 纸张米白） ---------- */
  const skinMat = track(new THREE.MeshStandardMaterial({
    color: 0xeabb90, roughness: 0.82, metalness: 0.0,      // 健康暖肤色（= 脸部贴图底色）
  }));
  const hairMat = track(new THREE.MeshStandardMaterial({
    color: 0x1a140f, roughness: 0.45, metalness: 0.08,     // 湿发：低粗糙度出水光，提色防死黑
  }));
  const coatMat = track(new THREE.MeshStandardMaterial({
    color: 0x5f1d29, roughness: 0.42, metalness: 0.06,     // 深酒红防水短风衣（湿感高光）
    side: THREE.DoubleSide,
  }));
  const coatDarkMat = track(new THREE.MeshStandardMaterial({
    color: 0x471520, roughness: 0.5, metalness: 0.04,      // 风衣内衬/背片（同系深一度）
  }));
  const topMat = track(new THREE.MeshStandardMaterial({
    color: 0x1b1a1c, roughness: 0.88,                      // 黑色简洁上衣（内搭）
  }));
  const pantsMat = track(new THREE.MeshStandardMaterial({
    color: 0x1d1c20, roughness: 0.85,                      // 黑色修身长裤
  }));
  const bootMat = track(new THREE.MeshStandardMaterial({
    color: 0x26211e, roughness: 0.5, metalness: 0.05,      // 深色短靴（雨夜外勤，轻微湿反光）
  }));
  const strapMat = track(new THREE.MeshStandardMaterial({
    color: 0x3a2e24, roughness: 0.75,                      // 采访包织带背带（深棕织物质感）
  }));
  const bagMat = track(new THREE.MeshStandardMaterial({
    color: 0x9fb4bc, roughness: 0.25, metalness: 0.0,      // 防水证据袋：半透明雾面塑料
    transparent: true, opacity: 0.45, depthWrite: false,
  }));
  const paperEdgeMat = track(new THREE.MeshStandardMaterial({
    color: 0xe6dfc9, roughness: 0.92,                      // 纸条侧边/袋内复印件（米白纸）
  }));
  const earpieceMat = track(new THREE.MeshStandardMaterial({
    color: 0x14161a, roughness: 0.4, metalness: 0.3,       // 左耳录音耳扣（小金属件）
  }));

  /* ========================================================================
   * 下半身（站姿）：短靴 → 长裤 → 骨盆
   * 脚底 y=0，脚踝 ≈0.10，髋部 ≈0.86（1.68m 成年比例）
   * ====================================================================== */

  // 长裤：两条笔直的锥筒（利落有力量的站姿，双腿间距略开）
  const legGeo = track(new THREE.CylinderGeometry(0.06, 0.08, 0.76, 14));
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.set(side * 0.09, 0.48, 0.002);
    leg.rotation.z = side * -0.025;                        // 站姿略开（记者的稳固站法）
    group.add(leg);
  }

  // 短靴（压扁球，鞋头朝 +z，鞋跟略垫但不是高跟鞋——禁忌项明确禁高跟）
  for (const side of [-1, 1]) {
    const boot = new THREE.Mesh(ballGeo, bootMat);
    boot.scale.set(0.058, 0.04, 0.095);
    boot.position.set(side * 0.098, 0.042, 0.03);
    group.add(boot);
  }

  // 骨盆（裤腰内填充，避免风衣下摆看穿）
  const pelvis = new THREE.Mesh(ballGeo, pantsMat);
  pelvis.scale.set(0.145, 0.105, 0.115);
  pelvis.position.set(0, 0.87, 0.002);
  group.add(pelvis);

  /* ========================================================================
   * 上半身（torsoGroup，枢轴在髋部 y=0.86）：
   * 黑上衣 → 深酒红短风衣（壳 + 前襟 + 翻领 + 腰带）→ 斜挎背带 → 手臂 →
   * 防水证据袋与纸条 → 呼吸/攥纸条等动画都叠加在这个组的子层级上
   * ====================================================================== */
  const TORSO_BASE_Y = 0.86;
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, TORSO_BASE_Y, 0);
  group.add(torsoGroup);

  // 黑色简洁上衣（圆台：上收下宽，torso 局部 y 0.08→0.54）
  const topGeo = track(new THREE.CylinderGeometry(0.146, 0.164, 0.46, 16));
  const top = new THREE.Mesh(topGeo, topMat);
  top.position.set(0, 0.31, 0.004);
  torsoGroup.add(top);

  // 圆领：领口露出的一小截颈部肤色 + 窄圆领边
  const crewGeo = track(new THREE.CylinderGeometry(0.052, 0.058, 0.05, 12));
  const crew = new THREE.Mesh(crewGeo, skinMat);
  crew.position.set(0, 0.545, 0.008);
  torsoGroup.add(crew);
  const collarRingGeo = track(new THREE.TorusGeometry(0.055, 0.009, 6, 16));
  const collarRing = new THREE.Mesh(collarRingGeo, topMat);
  collarRing.position.set(0, 0.552, 0.008);
  collarRing.rotation.x = Math.PI / 2 - 0.12;
  torsoGroup.add(collarRing);

  // 脖子
  limbBetween(
    THREE, torsoGroup, unitCylGeo, skinMat,
    new THREE.Vector3(0, 0.52, 0.008),
    new THREE.Vector3(0, 0.635, 0.01),
    0.036,
  );

  /* ---------- 深酒红防水短风衣：开襟壳（前中留空）+ 两片前襟 + 翻领 + 腰带 ----------
   *  短款：下摆止于臀线（局部 y≈-0.02）；壳体下缘顶点正弦起伏 = 几何衣褶；
   *  防水布的湿感高光由 coatMat 低粗糙度承担，不做贴图。 */
  const coatGeo = track(new THREE.CylinderGeometry(
    0.172, 0.196, 0.56, 18, 3, true,
    0.58, Math.PI * 2 - 1.16,                            // 正前留空（襟口 ±0.58rad）
  ));
  {
    const pos = coatGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -0.16) {                                   // 只动下摆两排
        const a = Math.atan2(pos.getX(i), pos.getZ(i));
        pos.setY(i, y + Math.sin(a * 5) * 0.018);        // 五朵垂坠波（湿布略重，波幅比顾清禾外套大）
        const flare = 1 + (Math.sin(a * 5) * 0.5 + 0.5) * 0.035;
        pos.setX(i, pos.getX(i) * flare);
        pos.setZ(i, pos.getZ(i) * flare);
      }
    }
    pos.needsUpdate = true;
    coatGeo.computeVertexNormals();
  }
  const coat = new THREE.Mesh(coatGeo, coatMat);
  coat.position.set(0, 0.26, 0.002);
  torsoGroup.add(coat);

  // 前襟垂片 ×2（防水布平面，下缘外卷 + 纵向浅褶）
  const panelGeo = track(new THREE.PlaneGeometry(0.09, 0.5, 3, 6));
  {
    const pos = panelGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), x = pos.getX(i);
      pos.setZ(i, Math.sin(x * 38) * 0.006 + (y < -0.14 ? (-0.14 - y) * 0.15 : 0));
    }
    pos.needsUpdate = true;
    panelGeo.computeVertexNormals();
  }
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(panelGeo, coatMat);
    panel.position.set(side * 0.102, 0.25, 0.108);
    panel.rotation.y = side * -0.3;                      // 顺胸廓斜向垂下
    panel.rotation.x = 0.04;
    torsoGroup.add(panel);
  }

  // 翻领 ×2（风衣的小方翻领，立起来一点 = 雨夜戒备的穿法）
  const lapelGeo = track(new THREE.PlaneGeometry(0.055, 0.14));
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(lapelGeo, coatMat);
    lapel.position.set(side * 0.062, 0.475, 0.115);
    lapel.rotation.y = side * -0.5;
    lapel.rotation.x = 0.22;                             // 比顾清禾的平领更立
    lapel.rotation.z = side * 0.18;
    torsoGroup.add(lapel);
  }

  // 腰带（短风衣腰间一道束带：环带 + 前侧小方扣，束着但没系紧）
  const beltGeo = track(new THREE.CylinderGeometry(0.178, 0.184, 0.035, 18, 1, true));
  const belt = new THREE.Mesh(beltGeo, coatDarkMat);
  belt.position.set(0, 0.13, 0.002);
  torsoGroup.add(belt);
  const buckleGeo = track(new THREE.BoxGeometry(0.035, 0.026, 0.01));
  const buckle = new THREE.Mesh(buckleGeo, strapMat);
  buckle.position.set(-0.062, 0.13, 0.168);
  buckle.rotation.y = -0.35;
  torsoGroup.add(buckle);

  /* ---------- 斜挎采访包背带（包在地面台阶旁，由房间侧建模；身上只有背带） ----------
   *  走向：她的右肩 → 左髋（正面一道斜带）+ 背面同向一道。 */
  const strapGeo = track(new THREE.BoxGeometry(0.032, 0.62, 0.008));
  const strapFront = new THREE.Mesh(strapGeo, strapMat);
  strapFront.position.set(-0.045, 0.36, 0.145);
  strapFront.rotation.z = 0.42;                          // 右肩向左髋斜下
  strapFront.rotation.x = -0.06;
  torsoGroup.add(strapFront);
  const strapBack = new THREE.Mesh(strapGeo, strapMat);
  strapBack.position.set(-0.045, 0.36, -0.14);
  strapBack.rotation.z = 0.42;
  strapBack.rotation.x = 0.06;
  torsoGroup.add(strapBack);
  // 背带调节扣（正面胸下一个小方扣，采访包背带的金属件）
  const strapAdjGeo = track(new THREE.BoxGeometry(0.038, 0.03, 0.012));
  const strapAdj = new THREE.Mesh(strapAdjGeo, earpieceMat);
  strapAdj.position.set(-0.155, 0.2, 0.158);
  strapAdj.rotation.z = 0.42;
  torsoGroup.add(strapAdj);

  /* ========================================================================
   * 手臂（肩枢轴组）：风衣长袖（上臂 + 前臂）→ 袖口 → 腕枢轴 → 手
   * 静止姿态 = 双手在身前捧持半折证据袋与纸条；动画只叠加枢轴旋转
   * ====================================================================== */
  const SHOULDER_Y = 0.54;
  const shoulders = {};                                  // 供 tick 引用
  const hands = {};                                      // 腕枢轴（攥纸条时微收）

  for (const side of [-1, 1]) {
    const key = side < 0 ? 'L' : 'R';
    // 肩枢轴（风衣肩头小圆包也挂进来，随手臂动）
    const sh = new THREE.Group();
    sh.position.set(side * 0.163, SHOULDER_Y, 0.01);
    torsoGroup.add(sh);
    const cap = new THREE.Mesh(ballGeo, coatMat);
    cap.scale.set(0.058, 0.052, 0.056);
    sh.add(cap);
    // 上臂 = 风衣长袖（肘在肩局部 (±0.032, -0.235, 0.028)）
    limbBetween(
      THREE, sh, unitCylGeo, coatMat,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.032, -0.235, 0.028),
      0.048,
    );

    // 肘枢轴（腕在肘局部 (∓0.148, -0.01, 0.128)，双手向中线收拢捧袋）
    const el = new THREE.Group();
    el.position.set(side * 0.032, -0.235, 0.028);
    sh.add(el);
    limbBetween(
      THREE, el, unitCylGeo, coatMat,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * -0.148, -0.01, 0.128),
      0.038,
    );
    // 袖口（风衣袖口的宽边短筒，防水布的硬边）
    const cuff = new THREE.Mesh(unitCylGeo, coatDarkMat);
    cuff.scale.set(0.045, 0.028, 0.045);
    cuff.position.set(side * -0.132, -0.009, 0.114);
    cuff.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(side * -0.148, -0.01, 0.128).normalize(),
    );
    el.add(cuff);

    // 手腕/手：压扁手掌 + 手指枢轴（攥纸条时手指收拢）+ 拇指
    const wr = new THREE.Group();
    wr.position.set(side * -0.148, -0.01, 0.128);
    wr.rotation.x = -0.55;                               // 掌心朝内下，捧袋姿态
    el.add(wr);
    const palm = new THREE.Mesh(ballGeo, skinMat);
    palm.scale.set(0.035, 0.02, 0.046);
    palm.position.set(0, 0, 0.012);
    wr.add(palm);
    // 手指枢轴：四指并拢的一整块，攥紧时绕 x 收卷
    const fg = new THREE.Group();
    fg.position.set(0, -0.002, 0.04);
    wr.add(fg);
    const fingers = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.03, 0.013, 0.036)),
      skinMat,
    );
    fingers.position.set(0, -0.002, 0.014);
    fg.add(fingers);
    // 拇指（贴在袋侧，不动画）
    const thumb = new THREE.Mesh(unitCylGeo, skinMat);
    thumb.scale.set(0.011, 0.04, 0.011);
    thumb.position.set(side * -0.028, 0.004, 0.028);
    thumb.rotation.x = 1.05;
    thumb.rotation.z = side * 0.3;
    wr.add(thumb);

    shoulders[key] = { sh, el, wr, fg };
    hands[key] = wr;
  }

  /* ---------- 半折的防水证据袋 + 一张纸条（双手捧持于身前，正在整理） ----------
   *  袋：半透明雾面方袋，上半向后翻折（半折 = 袋口敞开一道）；
   *  袋内隐约一叠复印件；纸条压在最上面，双手就攥着这张纸。 */
  const holdGroup = new THREE.Group();
  holdGroup.position.set(0, 0.315, 0.175);
  holdGroup.rotation.x = -0.42;                          // 袋面向她倾斜（低头可整理）
  torsoGroup.add(holdGroup);

  const bagBodyGeo = track(new THREE.BoxGeometry(0.15, 0.11, 0.016));
  const bagBody = new THREE.Mesh(bagBodyGeo, bagMat);
  holdGroup.add(bagBody);
  // 袋内复印件（米白一叠，比袋体略小，透过半透明袋壁隐约可见）
  const copiesGeo = track(new THREE.BoxGeometry(0.132, 0.092, 0.012));
  const copies = new THREE.Mesh(copiesGeo, paperEdgeMat);
  copies.position.set(0, -0.006, 0);
  holdGroup.add(copies);
  // 半折的袋口：上沿向后翻的一道折片（这就是「半折」的形）
  const flapGeo = track(new THREE.PlaneGeometry(0.15, 0.045));
  const flap = new THREE.Mesh(flapGeo, bagMat);
  flap.position.set(0, 0.062, -0.014);
  flap.rotation.x = 0.95;                                // 向后翻开
  holdGroup.add(flap);

  // 纸条（压在袋面上，双手攥着的就是它；攥紧动画时随手指轻颤）
  const noteMat = track(new THREE.MeshStandardMaterial({
    map: makeNoteTex(THREE, track), roughness: 0.92,
  }));
  const noteGeo = track(new THREE.PlaneGeometry(0.096, 0.072));
  const note = new THREE.Mesh(noteGeo, noteMat);
  note.position.set(0.012, 0.018, 0.011);
  note.rotation.z = -0.08;                               // 随手塞上去的微斜
  holdGroup.add(note);

  /* ========================================================================
   * 头部（headGroup，枢轴在颈根）：鹅蛋偏方脸 + canvas 卡通五官 + 湿发
   * ====================================================================== */
  const HEAD_BASE_Y = 0.62;                              // torsoGroup 局部（世界 ≈1.48）
  const headGroup = new THREE.Group();
  headGroup.position.set(0, HEAD_BASE_Y, 0.012);
  torsoGroup.add(headGroup);

  // 头（鹅蛋偏方脸：上下略长、前后略收，下颌偏方靠 face 贴图收形）
  const headGeo = track(new THREE.SphereGeometry(0.115, 24, 18));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(0.98, 1.04, 0.95);
  head.position.set(0, 0.118, 0);
  headGroup.add(head);

  // 脸：与头球同曲率的球弧面（正前方一片），canvas 卡通五官
  // phi 以 +z 为中心 ±33°；theta 自头顶 47° → 122°（眉上到下巴）
  const faceGeo = track(new THREE.SphereGeometry(
    0.1176, 20, 14,
    Math.PI / 2 - 0.58, 1.16,
    0.82, 1.3,
  ));
  const faceMat = track(new THREE.MeshStandardMaterial({
    map: makeFaceTex(THREE, track),
    roughness: 0.82, metalness: 0.0,
    polygonOffset: true,                   // 与头球轻微叠合防 z-fight
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.set(0, 0.118, 0);
  face.scale.set(0.98, 1.04, 0.95);                      // 与头球同形变
  headGroup.add(face);

  /* ---------- 头发（湿发：头皮壳 + 侧后长壳 + 成缕湿发 + 别到耳后的收束） ---------- */

  // 头顶壳（发际线止于眉上，湿发紧贴头皮 = 壳比干发更贴）
  const hairCapGeo = track(new THREE.SphereGeometry(
    0.119, 20, 12, 0, Math.PI * 2, 0, 1.02,
  ));
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.scale.set(0.99, 1.03, 0.97);
  hairCap.position.set(0, 0.118, 0);
  headGroup.add(hairCap);

  // 侧后长壳：及肩长度（theta 收得更低），phi 避开正前脸部扇区
  const sideBackGeo = track(new THREE.SphereGeometry(
    0.121, 18, 10,
    Math.PI / 2 + 0.52, Math.PI * 2 - 1.04,  // 正前留空
    0.5, 1.62,                               // 比顾清禾的壳更长 = 及肩
  ));
  const sideBack = new THREE.Mesh(sideBackGeo, hairMat);
  sideBack.scale.set(0.99, 1.0, 0.97);
  sideBack.position.set(0, 0.118, 0);
  headGroup.add(sideBack);

  // 湿发成缕：后颈到肩头的 7 缕长条发（压扁拉长的球，长短不齐、各自微散）
  const strandSpecs = [
    // [x, y, z, 长度, 倾角z]（局部空间，y 自头顶向下）
    [-0.085, 0.02, -0.085, 0.14, 0.10],
    [-0.045, 0.005, -0.105, 0.17, 0.04],
    [0, -0.005, -0.11, 0.185, 0],
    [0.045, 0.005, -0.105, 0.165, -0.04],
    [0.085, 0.02, -0.085, 0.145, -0.10],
    [-0.105, 0.045, -0.03, 0.12, 0.16],
    [0.105, 0.045, -0.03, 0.12, -0.16],
  ];
  for (const [sx, sy, sz, len, rz] of strandSpecs) {
    const strand = new THREE.Mesh(smallGeo, hairMat);
    strand.scale.set(0.016, len / 2, 0.012);             // 湿发成缕：细而长、前后压扁
    strand.position.set(sx, 0.118 - len * 0.42 + sy * 0.2, sz);
    strand.rotation.z = rz;
    strand.rotation.x = 0.1;                             // 顺头壳向后垂
    headGroup.add(strand);
  }

  // 别到耳后：两侧各一簇从太阳穴向后收的发片（露出耳朵 = 「别到耳后」的形）
  for (const side of [-1, 1]) {
    const tuck = new THREE.Mesh(smallGeo, hairMat);
    tuck.scale.set(0.03, 0.055, 0.02);
    tuck.position.set(side * 0.1, 0.16, -0.015);
    tuck.rotation.z = side * 0.55;                       // 向耳后斜收
    tuck.rotation.y = side * -0.3;
    headGroup.add(tuck);
    // 耳前一缕没别牢的湿发（雨夜里散下来的一丝）
    const loose = new THREE.Mesh(smallGeo, hairMat);
    loose.scale.set(0.01, 0.05, 0.009);
    loose.position.set(side * 0.095, 0.1, 0.055);
    loose.rotation.z = side * 0.08;
    headGroup.add(loose);
  }

  // 耳朵 ×2（头发别到耳后所以耳朵露出；小扁球）
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(smallGeo, skinMat);
    ear.scale.set(0.016, 0.026, 0.02);
    ear.position.set(side * 0.108, 0.115, 0.012);
    headGroup.add(ear);
  }

  // 左耳小型录音耳扣（docs_src/03 §05 定妆提示词；她随时在留证）
  {
    const clip = new THREE.Mesh(smallGeo, earpieceMat);
    clip.scale.set(0.011, 0.016, 0.013);
    clip.position.set(-0.116, 0.112, 0.012);             // 左耳外侧（她的左 = -x）
    headGroup.add(clip);
    const dot = new THREE.Mesh(smallGeo, earpieceMat);
    dot.scale.set(0.006, 0.006, 0.006);
    dot.position.set(-0.112, 0.095, 0.02);               // 耳垂下一粒拾音头
    headGroup.add(dot);
  }

  /* ========================================================================
   * 贴地假阴影（站姿，脚下不能是空的）
   * ====================================================================== */
  const shadowGeo = track(new THREE.PlaneGeometry(0.62, 0.5));
  const shadowMat = track(new THREE.MeshBasicMaterial({
    map: makeShadowTex(THREE, track), transparent: true, depthWrite: false,
  }));
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.006, 0.02);
  group.add(shadow);

  /* ========================================================================
   * 拾取代理：不可见胶囊罩住站姿全身（引擎注册射线点击对话）
   * ====================================================================== */
  const pickHeight = (ch.height || 1.68) + 0.06;
  const pickGeo = track(new THREE.CapsuleGeometry(0.3, pickHeight - 0.6, 4, 10));
  const pickMat = track(new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false,
  }));
  const pick = new THREE.Mesh(pickGeo, pickMat);
  pick.position.set(0, pickHeight / 2, 0.02);
  group.add(pick);

  /* ========================================================================
   * tick(t, dt, camPos)：呼吸 / 视线序列 / 攥纸条 / 猛回头望楼梯上方
   * （不读取 camPos：她的注意力在自己的证据与三个方向上，不追随玩家镜头）
   * ====================================================================== */
  const BREATH_W = (Math.PI * 2) / 4.2;                // 呼吸周期 ≈4.2s（警觉状态略快于常人）

  // 视线序列（局部空间：yaw 负=她的左，pitch 正=低头）。
  // 世界方位换算（pos [-0.9,0,0.7]，faceYaw 0.4）：
  //   门口 (-1.4,~,2.7)      → 局部 yaw ≈ -0.64（她的左前方，最警觉的方向）
  //   窗台手机 (-2.05,~,0.2) → 局部 yaw ≈ -2.38，超出舒适转头范围，
  //                            取 -1.42 的「越过左肩尽力回望」
  //   消防栓箱 (0.4,~,-2.73) → 局部 yaw ≈ +2.38，取 +1.35 的「越过右肩回望」
  const GAZE_SEGS = [
    { yaw: -0.64, pitch: 0.05, dur: 3.2 },             // 门口（停留最久：随时可能有人进来）
    { yaw: -1.42, pitch: 0.02, dur: 2.6 },             // 窗台手机方向（23:58 那条假通话记录）
    { yaw: 1.35,  pitch: 0.14, dur: 3.0 },             // 消防栓箱方向（证据要藏进去）
    { yaw: -0.3,  pitch: 0.34, dur: 2.0 },             // 收回视线，低头看手里的证据袋
  ];
  const GAZE_TRANS = 0.8;                              // 段间平滑过渡时长（秒，警觉的记者转头偏快）
  const gazeStarts = [];
  let gazeCycle = 0;
  for (const s of GAZE_SEGS) { gazeStarts.push(gazeCycle); gazeCycle += s.dur; }

  /** 取 t 时刻的视线目标（段首 GAZE_TRANS 秒内从上一段平滑过渡） */
  function gazeAt(t) {
    const tau = ((t % gazeCycle) + gazeCycle) % gazeCycle;
    let i = GAZE_SEGS.length - 1;
    for (let k = 0; k < GAZE_SEGS.length; k++) {
      if (tau < gazeStarts[k] + GAZE_SEGS[k].dur) { i = k; break; }
    }
    const cur = GAZE_SEGS[i];
    const into = tau - gazeStarts[i];
    if (into < GAZE_TRANS) {
      const prev = GAZE_SEGS[(i - 1 + GAZE_SEGS.length) % GAZE_SEGS.length];
      const k = smoother(into / GAZE_TRANS);
      return {
        yaw: lerpAngle(prev.yaw, cur.yaw, k),
        pitch: prev.pitch + (cur.pitch - prev.pitch) * k,
      };
    }
    return cur;
  }

  // 攥紧纸条：每 4~8 秒一次，1.1s 完成「收紧 → 保持 → 松开」（整理证据的下意识动作）
  const CLENCH_DUR = 1.1;
  let nextClench = 3 + Math.random() * 2.5;            // 首次早一点，进场不久就能读到
  let clenchStart = -1;

  // 猛回头望楼梯上方：每 20~35 秒一次（预录音后遗症：总觉得上面有人）。
  // 2.4s「猛地转去（快）→ 定住 → 缓缓转回（慢）」，先快后慢。
  const BACK_DUR = 2.4;
  let nextBack = 14 + Math.random() * 6;               // 首次略提前，让玩家较早读到这个创伤动作
  let backStart = -1;
  const BACK_YAW = 1.5;                                // 楼梯上方在右后方，越肩快速回望
  const BACK_PITCH = -0.14;                            // 微微抬头（楼梯在她上方）

  function tick(t, dt) {
    const dtC = Math.min(dt || 0.016, 0.1);            // 切后台回来防跳变
    void dtC;                                          // 本人偶全部动画为 t 的连续函数，无需积分量

    /* ---- 呼吸：胸腔微扩 + 肩部/头同步微浮（幅度克制，防水布料的硬挺感） ---- */
    const breath = Math.sin(t * BREATH_W);
    top.scale.y = 1 + breath * 0.014;
    top.scale.x = 1 + breath * 0.006;
    torsoGroup.position.y = TORSO_BASE_Y + breath * 0.003;
    headGroup.position.y = HEAD_BASE_Y + breath * 0.0025;
    shoulders.L.sh.position.y = SHOULDER_Y + breath * 0.0035;
    shoulders.R.sh.position.y = SHOULDER_Y + breath * 0.0035;
    // 重心极缓横移（长时间站立的警戒站姿，只让剪影不死板）
    torsoGroup.rotation.z = Math.sin(t * 0.23) * 0.009;

    /* ---- 触发器：攥纸条与猛回头互斥（注意力一次只做一件事） ---- */
    if (clenchStart < 0 && backStart < 0 && t >= nextClench) clenchStart = t;
    if (backStart < 0 && clenchStart < 0 && t >= nextBack) backStart = t;

    /* ---- 猛回头（覆盖视线序列）：0.3s 猛地转去 → 定住 0.5s → 1.6s 缓缓转回 ---- */
    let backE = 0;       // 回头包络 0→1→0
    if (backStart >= 0) {
      const p = (t - backStart) / BACK_DUR;
      if (p >= 1) {
        backStart = -1;
        nextBack = t + 20 + Math.random() * 15;        // 20~35 秒一次
      } else if (p < 0.125) {                          // 猛地转去（快，0.3s）
        backE = smoother(p / 0.125);
      } else if (p < 0.33) {                           // 定住看（0.5s：确认没有人）
        backE = 1;
      } else {                                         // 缓缓转回（慢，1.6s）
        backE = 1 - smoother((p - 0.33) / 0.67);
      }
    }

    /* ---- 视线合成：日常巡扫序列 + 猛回头覆盖（均为缓动） ---- */
    const gaze = gazeAt(t);
    headGroup.rotation.y = lerpAngle(gaze.yaw, BACK_YAW, backE);
    headGroup.rotation.x = (gaze.pitch + breath * 0.01) * (1 - backE) + BACK_PITCH * backE;
    headGroup.rotation.z = Math.sin(t * 0.9) * 0.008 * (1 - backE); // 活人气侧摆（回头时锁住）

    /* ---- 攥纸条：双手手指收卷 + 腕部微收 + 纸条轻颤（1.1s 进出） ---- */
    let clenchE = 0;     // 攥紧包络 0→1→0
    if (clenchStart >= 0) {
      const p = (t - clenchStart) / CLENCH_DUR;
      if (p >= 1) {
        clenchStart = -1;
        nextClench = t + 4 + Math.random() * 4;        // 4~8 秒一次
      } else if (p < 0.3) {
        clenchE = smoother(p / 0.3);
      } else if (p < 0.7) {
        clenchE = 1;
      } else {
        clenchE = 1 - smoother((p - 0.7) / 0.3);
      }
    }
    const clenchTremor = clenchE * Math.sin(t * 21) * 0.012; // 攥紧时纸面极轻颤动
    shoulders.L.fg.rotation.x = clenchE * -0.85;       // 左手手指收卷
    shoulders.R.fg.rotation.x = clenchE * -0.85;       // 右手手指收卷
    shoulders.L.wr.rotation.x = -0.55 - clenchE * 0.1; // 双腕随攥紧微收
    shoulders.R.wr.rotation.x = -0.55 - clenchE * 0.1;
    note.rotation.z = -0.08 + clenchTremor;
    note.position.y = 0.018 + clenchE * -0.002;        // 被攥得微微下陷

    /* ---- 手臂基础微动（捧持姿态不死板；攥紧时肩膀极轻前收） ---- */
    const idleSway = Math.sin(t * 1.05) * 0.007;
    shoulders.R.sh.rotation.x = idleSway - clenchE * 0.06;
    shoulders.L.sh.rotation.x = -idleSway - clenchE * 0.06;
    shoulders.R.el.rotation.x = -clenchE * 0.08;
    shoulders.L.el.rotation.x = -clenchE * 0.08;

    /* ---- 捧持的证据袋随手部动作极轻起伏（与呼吸/攥紧同频，不单独动画） ---- */
    holdGroup.rotation.x = -0.42 + breath * 0.006 - clenchE * 0.02;
  }

  return { group, pick, tick };
}

// default 导出与具名导出同一实现（引擎以具名 buildChar 调用，双入口兼容）
export default buildChar;
