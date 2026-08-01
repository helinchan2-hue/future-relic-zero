// ============================================================
// chars/xiaoman.js — 小满立体人偶构建器（定制人物 builder: 'xiaoman'）
// 角色标签：chars/xiaoman.js 小满立体人偶构建器
//
// 契约（engine3d.js 冻结，勿改引擎）：
//   export function buildChar(THREE, track, opts)   // opts = { ch }
//     → { group, pick, tick }
//   - group：THREE.Group，原点 = 脚底中心；引擎负责摆放 pos [-0.6,0,-0.02]
//     并设 rotation.y = 3.14（面朝 -z：背对入口、面向房间深处生日桌）。
//   - pick：不可见拾取 Mesh（罩住坐姿全身），引擎注册射线点击对话。
//   - tick(t, dt, camPos)：每帧动画（呼吸/脚晃/视线/失落/双马尾惯性）。
//   - track(res)：所有 Geometry / Material / Texture 必须经 track() 注册，
//     场景切换时由引擎统一 dispose；复用的 Geometry 只 track 一次。
//
// 坐标约定（group 局部空间）：
//   +z = 人偶正面（引擎 rotation.y≈π 后朝向世界 -z，即生日桌方向）
//   +x = 她的右手侧
//   y  = 高度，地板 y=0；坐姿：臀部≈0.46（椅面 0.42 由房间侧建模），
//        头顶≈1.06，纸冠顶≈1.12（站立身高 1.08m 的 Q 版压缩）
//
// 形象锚点（docs_src/03 人物设定 · 林小满，8 岁）：
//   黑色齐肩发 + 自己剪的不整齐刘海、双马尾粉皮筋、粉色生日连衣裙、
//   白袜粉鞋、纸质生日冠（与椅子上的星形发夹道具区分）、
//   右手蜡笔 + 画到一半的贺卡、左手织物记忆手环（不发光）。
//   全部程序化低模 + canvas 卡通贴图，禁止照片贴图（旧版恐怖谷教训）。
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

/** 风格化卡通五官（256²）：安静垂眼、小嘴、淡淡腮红。
 *  底色必须与 skinMat 同色，球弧面拼回头球才看不出接缝。 */
function makeFaceTex(THREE, track) {
  return makeCanvasTex(THREE, track, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f0cba8';                       // 肤色底（= skinMat）
    ctx.fillRect(0, 0, w, h);

    // 淡淡腮红（两团径向渐变，低饱和粉）
    for (const bx of [w * 0.28, w * 0.72]) {
      const g = ctx.createRadialGradient(bx, h * 0.52, 0, bx, h * 0.52, 20);
      g.addColorStop(0, 'rgba(226,138,120,0.38)');
      g.addColorStop(1, 'rgba(226,138,120,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx - 22, h * 0.52 - 22, 44, 44);
    }

    // 短软眉毛（几乎看不见的弧）
    ctx.strokeStyle = 'rgba(90,70,54,0.55)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const ex of [w * 0.36, w * 0.64]) {
      ctx.beginPath();
      ctx.arc(ex, h * 0.335, 13, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    // 垂眼/闭眼：两条向下弯的安静弧线（∪ 形睫线）
    ctx.strokeStyle = '#3a2c22';
    ctx.lineWidth = 4;
    for (const ex of [w * 0.36, w * 0.64]) {
      ctx.beginPath();
      ctx.arc(ex, h * 0.395, 14, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }

    // 小嘴：微微抿着的安静小弧（生日等不到人，笑不太出来）
    ctx.strokeStyle = '#a35a52';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.60, 7, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  });
}

/** 画到一半的贺卡（256×192）：左半蜡笔完成，右半只剩铅笔稿 */
function makeCardTex(THREE, track) {
  return makeCanvasTex(THREE, track, 256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f3ecdd';                       // 米白纸
    ctx.fillRect(0, 0, w, h);
    // 纸纹
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = '#a8946f';
    for (let i = 0; i < 18; i++) {
      ctx.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 5, 1);
    }
    ctx.globalAlpha = 1;

    const crayon = '#d96a5a';                        // 蜡笔珊瑚红
    ctx.lineCap = 'round';

    // ---- 左半（已完成）：三层生日蛋糕 + 蜡烛 ----
    ctx.strokeStyle = crayon;
    ctx.lineWidth = 4;
    ctx.strokeRect(w * 0.10, h * 0.62, w * 0.26, h * 0.20);   // 底层
    ctx.strokeRect(w * 0.14, h * 0.44, w * 0.18, h * 0.18);   // 中层
    ctx.strokeRect(w * 0.18, h * 0.30, w * 0.10, h * 0.14);   // 顶层
    for (let i = 0; i < 3; i++) {                            // 三根蜡烛
      const cx = w * (0.20 + i * 0.05);
      ctx.beginPath();
      ctx.moveTo(cx, h * 0.30);
      ctx.lineTo(cx, h * 0.22);
      ctx.stroke();
      ctx.fillStyle = '#e8a94e';                             // 火苗
      ctx.beginPath();
      ctx.arc(cx, h * 0.20, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // ---- 左下（已完成）：三个火柴人——爸爸 / 妈妈 / 扎双马尾的小满 ----
    const people = [
      { x: w * 0.52, s: 1.25, tails: false },        // 爸爸（高）
      { x: w * 0.64, s: 1.05, tails: false },        // 妈妈
      { x: w * 0.76, s: 0.72, tails: true  },        // 小满（双马尾）
    ];
    ctx.lineWidth = 3.5;
    for (const p of people) {
      const s = p.s, gy = h * 0.86;
      ctx.strokeStyle = crayon;
      ctx.beginPath();                               // 头
      ctx.arc(p.x, gy - 26 * s, 7 * s, 0, Math.PI * 2);
      ctx.moveTo(p.x, gy - 19 * s);                  // 身体
      ctx.lineTo(p.x, gy - 6 * s);
      ctx.moveTo(p.x - 7 * s, gy - 14 * s);          // 手臂
      ctx.lineTo(p.x + 7 * s, gy - 14 * s);
      ctx.moveTo(p.x, gy - 6 * s);                   // 腿
      ctx.lineTo(p.x - 5 * s, gy);
      ctx.moveTo(p.x, gy - 6 * s);
      ctx.lineTo(p.x + 5 * s, gy);
      ctx.stroke();
      if (p.tails) {                                 // 两笔小马尾
        ctx.beginPath();
        ctx.moveTo(p.x - 6 * s, gy - 30 * s);
        ctx.lineTo(p.x - 11 * s, gy - 24 * s);
        ctx.moveTo(p.x + 6 * s, gy - 30 * s);
        ctx.lineTo(p.x + 11 * s, gy - 24 * s);
        ctx.stroke();
      }
    }

    // ---- 右半（未完成）：淡淡铅笔稿——第四个人的位置空着 ----
    ctx.strokeStyle = 'rgba(120,112,100,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.90, h * 0.60, 6, 0, Math.PI * 2);  // 铅笔稿头
    ctx.moveTo(w * 0.90, h * 0.66);
    ctx.lineTo(w * 0.90, h * 0.76);
    ctx.stroke();
    // 半颗心没画完
    ctx.beginPath();
    ctx.arc(w * 0.87, h * 0.16, 6, Math.PI * 0.5, Math.PI * 1.4);
    ctx.stroke();

    // 角落蜡笔太阳（孩子的画永远有太阳）
    ctx.strokeStyle = '#e8a94e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w * 0.07, h * 0.14, 8, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.07 + Math.cos(a) * 11, h * 0.14 + Math.sin(a) * 11);
      ctx.lineTo(w * 0.07 + Math.cos(a) * 16, h * 0.14 + Math.sin(a) * 16);
      ctx.stroke();
    }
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
 * 小工具：肢体摆放与曲线
 * ------------------------------------------------------------------------ */

/**
 * 用单位圆柱（r=1, h=1，沿 +Y）在 from→to 之间拉一根肢体。
 * geo 复用只 track 一次；radius 控制粗细。
 */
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

/** smootherstep 平滑插值（视线过渡用，两端速度为零） */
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

/** 最短路径角度插值（回头望门口不会出现反转绕远路） */
function lerpAngle(from, to, k) {
  return from + wrapAngle(to - from) * k;
}

/* --------------------------------------------------------------------------
 * 主构建：buildChar(THREE, track, opts)
 * ------------------------------------------------------------------------ */
export function buildChar(THREE, track, opts) {
  const group = new THREE.Group();
  const ch = (opts && opts.ch) || {};

  /* ---------- 共享几何（各 track 一次，多处复用） ---------- */
  const unitCylGeo = track(new THREE.CylinderGeometry(1, 1, 1, 12));   // 肢体/脖子/蜡笔
  const ballGeo = track(new THREE.SphereGeometry(1, 14, 10));          // 手/鞋/臀部等
  const smallGeo = track(new THREE.SphereGeometry(1, 10, 7));          // 刘海/马尾/小装饰（省面数）

  /* ---------- 共享材质（低饱和暖色板，roughness≈0.85 统一布料感） ---------- */
  const skinMat = track(new THREE.MeshStandardMaterial({
    color: 0xf0cba8, roughness: 0.85, metalness: 0.0,
  }));
  const hairMat = track(new THREE.MeshStandardMaterial({
    color: 0x241a13, roughness: 0.92, metalness: 0.0,    // 哑光黑发：微提色防死黑
  }));
  const dressMat = track(new THREE.MeshStandardMaterial({
    color: 0xdba0a4, roughness: 0.85,                    // 低饱和生日粉
  }));
  const creamMat = track(new THREE.MeshStandardMaterial({
    color: 0xf0e4d0, roughness: 0.9,                     // 米白：领口/腰褶/袜子
  }));
  const shoeMat = track(new THREE.MeshStandardMaterial({
    color: 0xc98a90, roughness: 0.6,                     // 粉色小鞋（微亮，暖光下可辨）
  }));
  const tieMat = track(new THREE.MeshStandardMaterial({
    color: 0xdf9aa4, roughness: 0.7,                     // 马尾粉皮筋
  }));
  const crownMat = track(new THREE.MeshStandardMaterial({
    color: 0xd9b06a, roughness: 0.75, side: THREE.DoubleSide,   // 纸质生日冠（做旧纸金）
  }));
  const bandMat = track(new THREE.MeshStandardMaterial({
    color: 0x9a8f72, roughness: 0.95,                    // 织物记忆手环（不发光，像普通腕带）
  }));
  const crayonMat = track(new THREE.MeshStandardMaterial({
    color: 0xd96a5a, roughness: 0.55,                    // 珊瑚红蜡笔
  }));

  /* ========================================================================
   * 下半身（坐姿）：大腿水平前伸 → 膝盖 → 小腿垂下 → 脚悬空
   * 臀部 y≈0.46（椅面 0.42 由房间侧建模），鞋底 ≈0.09（离地晃动）
   * ====================================================================== */

  // 臀部（裙摆内填充，避免裙底看穿）
  const pelvis = new THREE.Mesh(ballGeo, dressMat);
  pelvis.scale.set(0.105, 0.068, 0.098);
  pelvis.position.set(0, 0.455, 0.015);
  group.add(pelvis);

  // 裙摆：10 段圆锥台 + 波浪边（顶点正弦起伏），z 向拉长垂盖住大腿
  const skirtGeo = track(new THREE.CylinderGeometry(0.125, 0.215, 0.17, 10, 1, true));
  {
    const pos = skirtGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -0.06) {                                 // 只动下摆一圈
        const a = Math.atan2(pos.getZ(i), pos.getX(i));
        pos.setY(i, y + Math.sin(a * 5) * 0.02);       // 10 段 → 5 朵波浪
      }
    }
    pos.needsUpdate = true;
    skirtGeo.computeVertexNormals();
  }
  const skirt = new THREE.Mesh(skirtGeo, dressMat);
  skirt.position.set(0, 0.415, 0.035);
  skirt.scale.set(1, 1, 1.3);                          // 前垂盖住大腿
  group.add(skirt);

  // 腰部褶皱隆起：米白束腰圈 + 8 颗小褶包
  const ruffleGeo = track(new THREE.TorusGeometry(0.122, 0.018, 6, 14));
  const ruffle = new THREE.Mesh(ruffleGeo, creamMat);
  ruffle.rotation.x = Math.PI / 2;
  ruffle.position.set(0, 0.5, 0.012);
  group.add(ruffle);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bump = new THREE.Mesh(smallGeo, dressMat);
    bump.scale.set(0.02, 0.016, 0.02);
    bump.position.set(Math.cos(a) * 0.126, 0.497, 0.012 + Math.sin(a) * 0.126);
    group.add(bump);
  }

  // 双腿：大腿（裙下露出一段）+ 膝盖枢轴组（小腿/袜/鞋，tick 里轻晃）
  const kneeGroups = [];
  for (const side of [-1, 1]) {
    // 大腿：臀 → 膝（水平前伸）
    limbBetween(
      THREE, group, unitCylGeo, skinMat,
      new THREE.Vector3(side * 0.055, 0.455, 0.01),
      new THREE.Vector3(side * 0.052, 0.45, 0.165),
      0.04,
    );
    // 膝盖枢轴：小腿垂下，脚悬空
    const knee = new THREE.Group();
    knee.position.set(side * 0.052, 0.45, 0.165);
    group.add(knee);
    kneeGroups.push(knee);
    // 小腿
    limbBetween(
      THREE, knee, unitCylGeo, skinMat,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * -0.004, -0.27, 0.02),
      0.032,
    );
    // 白色小袜子
    const sock = new THREE.Mesh(unitCylGeo, creamMat);
    sock.scale.set(0.037, 0.075, 0.037);
    sock.position.set(side * -0.004, -0.225, 0.017);
    knee.add(sock);
    // 粉色小鞋（压扁球，悬空时脚尖自然下垂）
    const shoe = new THREE.Mesh(ballGeo, shoeMat);
    shoe.scale.set(0.046, 0.034, 0.072);
    shoe.position.set(side * -0.004, -0.325, 0.045);
    shoe.rotation.x = 0.4;
    knee.add(shoe);
  }

  /* ========================================================================
   * 上半身（torsoGroup，枢轴在臀部）：连衣裙上身 → 手臂 → 贺卡/蜡笔
   * 整体微微前倾（看桌上的蛋糕），呼吸与失落都在这个组上叠加
   * ====================================================================== */
  const TORSO_BASE_Y = 0.48;
  const TORSO_LEAN = 0.055;                            // 基础前倾（看蛋糕）
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, TORSO_BASE_Y, 0);
  torsoGroup.rotation.x = TORSO_LEAN;
  group.add(torsoGroup);

  // 裙上身（圆台：上收下宽接裙摆）
  const bodiceGeo = track(new THREE.CylinderGeometry(0.095, 0.125, 0.24, 14));
  const bodice = new THREE.Mesh(bodiceGeo, dressMat);
  bodice.position.set(0, 0.135, 0.008);
  bodice.rotation.x = 0.03;
  torsoGroup.add(bodice);

  // 米白小圆领
  const collarGeo = track(new THREE.TorusGeometry(0.052, 0.011, 6, 12));
  const collar = new THREE.Mesh(collarGeo, creamMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.25, 0.012);
  torsoGroup.add(collar);

  // 脖子
  limbBetween(
    THREE, torsoGroup, unitCylGeo, skinMat,
    new THREE.Vector3(0, 0.25, 0.01),
    new THREE.Vector3(0, 0.33, 0.012),
    0.034,
  );

  // 泡泡袖（肩部小圆包）
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(ballGeo, dressMat);
    sleeve.scale.set(0.052, 0.045, 0.05);
    sleeve.position.set(side * 0.108, 0.215, 0.008);
    torsoGroup.add(sleeve);
  }

  // 手臂：肩 → 肘 → 手（右手持蜡笔够向贺卡，左手搭在裙子上）
  const armSpec = [
    { side: -1, shoulder: [-0.108, 0.21, 0.008], elbow: [-0.148, 0.06, 0.055], hand: [-0.118, -0.03, 0.16] },
    { side: 1,  shoulder: [0.108, 0.21, 0.008],  elbow: [0.148, 0.06, 0.055],  hand: [0.105, -0.035, 0.215] },
  ];
  for (const a of armSpec) {
    limbBetween(
      THREE, torsoGroup, unitCylGeo, skinMat,
      new THREE.Vector3(...a.shoulder),
      new THREE.Vector3(...a.elbow),
      0.027,
    );
    limbBetween(
      THREE, torsoGroup, unitCylGeo, skinMat,
      new THREE.Vector3(...a.elbow),
      new THREE.Vector3(...a.hand),
      0.024,
    );
  }

  // 手：简化手掌（压扁球）+ 并拢手指（小方片）
  // 左手掌心向下平放裙摆；右手半握蜡笔
  const handSpec = [
    { pos: [-0.118, -0.03, 0.16],  rotX: -0.15, fingers: [-0.118, -0.042, 0.195] },  // 左手搭裙
    { pos: [0.105, -0.035, 0.215], rotX: -0.55, fingers: [0.102, -0.052, 0.25]  },   // 右手持笔
  ];
  for (const hs of handSpec) {
    const palm = new THREE.Mesh(ballGeo, skinMat);
    palm.scale.set(0.034, 0.02, 0.042);
    palm.position.set(...hs.pos);
    palm.rotation.x = hs.rotX;
    torsoGroup.add(palm);
    const fingers = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.028, 0.013, 0.034)),
      skinMat,
    );
    fingers.position.set(...hs.fingers);
    fingers.rotation.x = hs.rotX;
    torsoGroup.add(fingers);
  }

  // 左腕织物记忆手环（设定：外观像普通腕带，不做发光科技玩具）
  const wristband = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.042, 0.016, 0.042)),
    bandMat,
  );
  wristband.position.set(-0.127, -0.003, 0.128);       // 左前臂近腕处
  wristband.rotation.x = -0.35;
  torsoGroup.add(wristband);

  // 右手蜡笔（珊瑚红小圆柱，笔尖朝贺卡）
  const crayon = new THREE.Mesh(unitCylGeo, crayonMat);
  crayon.scale.set(0.006, 0.05, 0.006);
  crayon.position.set(0.1, -0.05, 0.242);
  crayon.rotation.set(1.1, 0, 0.35);
  torsoGroup.add(crayon);

  /* ---------- 画到一半的贺卡（斜靠腿上，画面朝上朝她） ---------- */
  const cardGroup = new THREE.Group();
  cardGroup.position.set(0.015, -0.065, 0.195);
  cardGroup.rotation.x = -1.02;                        // 后仰斜靠
  torsoGroup.add(cardGroup);
  const cardEdgeMat = track(new THREE.MeshStandardMaterial({
    color: 0xe2d7c2, roughness: 0.9,
  }));
  const cardGeo = track(new THREE.BoxGeometry(0.13, 0.095, 0.006));
  const card = new THREE.Mesh(cardGeo, cardEdgeMat);
  cardGroup.add(card);
  const cardTex = makeCardTex(THREE, track);
  const cardFaceMat = track(new THREE.MeshStandardMaterial({
    map: cardTex, roughness: 0.85,
  }));
  const cardFaceGeo = track(new THREE.PlaneGeometry(0.126, 0.091));
  const cardFace = new THREE.Mesh(cardFaceGeo, cardFaceMat);
  cardFace.position.z = 0.0035;
  cardGroup.add(cardFace);

  /* ========================================================================
   * 头部（headGroup，枢轴在颈根）：圆头 + canvas 卡通五官 + 黑发 + 纸冠
   * ====================================================================== */
  const HEAD_BASE_Y = 0.40;                            // torsoGroup 局部
  const headGroup = new THREE.Group();
  headGroup.position.set(0, HEAD_BASE_Y, 0.012);
  torsoGroup.add(headGroup);

  // 头（圆润球体略压扁，肉色）
  const headGeo = track(new THREE.SphereGeometry(0.19, 24, 18));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(1, 0.95, 0.97);
  headGroup.add(head);

  // 脸：与头球同曲率的球弧面（正前方一片），canvas 卡通五官
  // phi 以 +z 为中心 ±33°；theta 自头顶 47° → 122°（眉上到下巴）
  const faceGeo = track(new THREE.SphereGeometry(
    0.1928, 20, 14,
    Math.PI / 2 - 0.58, 1.16,
    0.82, 1.3,
  ));
  const faceMat = track(new THREE.MeshStandardMaterial({
    map: makeFaceTex(THREE, track),
    roughness: 0.85, metalness: 0.0,
    polygonOffset: true,                   // 与头球轻微叠合防 z-fight
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }));
  const face = new THREE.Mesh(faceGeo, faceMat);
  headGroup.add(face);

  /* ---------- 头发（哑光黑，有体积：头皮壳 + 分簇刘海 + 双马尾） ---------- */

  // 头顶壳（发际线止于眉上，露出额头）
  const hairCapGeo = track(new THREE.SphereGeometry(
    0.2, 20, 12, 0, Math.PI * 2, 0, 1.02,
  ));
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.scale.set(1.03, 1.0, 1.0);
  headGroup.add(hairCap);

  // 侧后发壳：phi 避开正前脸部扇区，包裹侧后并垂过耳际（齐肩发量）
  const sideBackGeo = track(new THREE.SphereGeometry(
    0.203, 18, 10,
    Math.PI / 2 + 0.55, Math.PI * 2 - 1.1,   // 正前留空
    0.5, 1.45,                               // 自头顶延展到耳下
  ));
  const sideBack = new THREE.Mesh(sideBackGeo, hairMat);
  headGroup.add(sideBack);

  // 后脑发体量（垂到颈后）
  const backHair = new THREE.Mesh(ballGeo, hairMat);
  backHair.scale.set(0.165, 0.21, 0.135);
  backHair.position.set(0, -0.07, -0.075);
  headGroup.add(backHair);

  // 分簇刘海：5 小缕，长度故意不齐（设定：她自己剪过一小段刘海）
  const bangLens = [0.055, 0.07, 0.05, 0.068, 0.058];
  const bangXs = [-0.105, -0.055, 0, 0.05, 0.1];
  for (let i = 0; i < 5; i++) {
    const bang = new THREE.Mesh(smallGeo, hairMat);
    bang.scale.set(0.034, bangLens[i], 0.022);
    bang.position.set(bangXs[i], 0.115, 0.15);
    bang.rotation.set(0.5, 0, -bangXs[i] * 1.2);       // 向外扇开
    headGroup.add(bang);
  }

  // 双马尾（每侧：发根球 + 两节渐细马尾 + 末梢球，根部与末端系粉皮筋）
  // pigtailGroup 原点在发根，tick 里做惯性延迟摆动
  const pigtails = [];
  const tieGeo = track(new THREE.TorusGeometry(0.03, 0.009, 6, 10));
  const tipTieGeo = track(new THREE.TorusGeometry(0.018, 0.006, 6, 10));
  for (const side of [-1, 1]) {
    const pg = new THREE.Group();
    pg.position.set(side * 0.155, 0.05, -0.045);       // 头侧偏后（背影可见）
    headGroup.add(pg);
    const base = new THREE.Mesh(smallGeo, hairMat);
    base.scale.set(0.052, 0.06, 0.048);
    pg.add(base);
    const seg1 = new THREE.Mesh(smallGeo, hairMat);
    seg1.scale.set(0.048, 0.085, 0.042);
    seg1.position.set(side * 0.03, -0.07, 0.005);
    seg1.rotation.z = side * 0.25;                     // 向外下方垂
    pg.add(seg1);
    const seg2 = new THREE.Mesh(smallGeo, hairMat);
    seg2.scale.set(0.038, 0.07, 0.034);
    seg2.position.set(side * 0.055, -0.145, 0.01);
    seg2.rotation.z = side * 0.35;
    pg.add(seg2);
    const tip = new THREE.Mesh(smallGeo, hairMat);
    tip.scale.set(0.026, 0.032, 0.024);
    tip.position.set(side * 0.07, -0.2, 0.012);
    pg.add(tip);
    // 根部皮筋 + 末端小皮筋
    const tie = new THREE.Mesh(tieGeo, tieMat);
    tie.position.set(side * 0.008, -0.022, 0);
    tie.rotation.x = Math.PI / 2;
    pg.add(tie);
    const tipTie = new THREE.Mesh(tipTieGeo, tieMat);
    tipTie.position.set(side * 0.062, -0.172, 0.011);
    tipTie.rotation.x = Math.PI / 2;
    pg.add(tipTie);
    pigtails.push(pg);
  }

  /* ---------- 纸质生日冠（微歪，孩子自己戴的；与椅子上发夹道具区分） ---------- */
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0.01, 0.16, -0.015);
  crownGroup.rotation.set(-0.08, 0.1, 0.09);           // 戴得有点歪
  headGroup.add(crownGroup);
  const crownBandGeo = track(new THREE.CylinderGeometry(0.102, 0.102, 0.034, 12, 1, true));
  const crownBand = new THREE.Mesh(crownBandGeo, crownMat);
  crownGroup.add(crownBand);
  // 锯齿尖：6 个压扁四棱锥，高低不齐（手工剪纸感）
  const spikeGeo = track(new THREE.ConeGeometry(0.026, 0.05, 4));
  const spikeHs = [1, 0.75, 1, 0.8, 1.05, 0.7];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(spikeGeo, crownMat);
    spike.scale.set(1, spikeHs[i], 0.35);
    spike.position.set(Math.cos(a) * 0.1, 0.038, Math.sin(a) * 0.1);
    spike.rotation.y = -a + Math.PI / 4;               // 平面向外
    crownGroup.add(spike);
  }
  // 正面三颗低饱和装饰豆
  const dotMats = [
    track(new THREE.MeshStandardMaterial({ color: 0xc4746f, roughness: 0.7 })),
    track(new THREE.MeshStandardMaterial({ color: 0x7f95a8, roughness: 0.7 })),
    track(new THREE.MeshStandardMaterial({ color: 0xc4746f, roughness: 0.7 })),
  ];
  const dotAngles = [-0.45, 0, 0.45];
  for (let i = 0; i < 3; i++) {
    const dot = new THREE.Mesh(smallGeo, dotMats[i]);
    dot.scale.set(0.009, 0.009, 0.009);
    dot.position.set(Math.sin(dotAngles[i]) * 0.104, 0, Math.cos(dotAngles[i]) * 0.104);
    crownGroup.add(dot);
  }

  /* ========================================================================
   * 贴地假阴影（她坐在椅子上，脚下不能是空的）
   * ====================================================================== */
  const shadowGeo = track(new THREE.PlaneGeometry(0.85, 0.6));
  const shadowMat = track(new THREE.MeshBasicMaterial({
    map: makeShadowTex(THREE, track), transparent: true, depthWrite: false,
  }));
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.006, 0.06);
  group.add(shadow);

  /* ========================================================================
   * 拾取代理：不可见胶囊罩住坐姿全身（引擎注册射线点击对话）
   * ====================================================================== */
  const pickHeight = (ch.height || 1.08) + 0.08;
  const pickGeo = track(new THREE.CapsuleGeometry(0.3, pickHeight - 0.6, 4, 10));
  const pickMat = track(new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false,
  }));
  const pick = new THREE.Mesh(pickGeo, pickMat);
  pick.position.set(0, pickHeight / 2, 0.03);
  group.add(pick);

  /* ========================================================================
   * tick(t, dt, camPos)：呼吸 / 小脚轻晃 / 视线序列 / 偶尔失落 / 马尾惯性
   * （不读取 camPos：她背对入口等待，不追随玩家镜头）
   * ====================================================================== */
  const BREATH_W = (Math.PI * 2) / 3.5;                // 呼吸周期 ≈3.5s

  // 视线序列（局部空间：yaw 负=她的左，pitch 正=低头）：
  // 看蛋糕（桌前偏左下）→ 回头望门口（停留更久，等待感）→ 看桌上相框 → 回蛋糕
  const GAZE_SEGS = [
    { yaw: -0.42, pitch: 0.22, dur: 3.2 },             // 低头看蛋糕
    { yaw: -1.9,  pitch: -0.04, dur: 4.2 },            // 越过左肩望门口（久等）
    { yaw: 0.35,  pitch: 0.16, dur: 2.6 },             // 转向桌上相框
    { yaw: -0.42, pitch: 0.22, dur: 2.2 },             // 回到蛋糕
  ];
  const GAZE_TRANS = 0.9;                              // 段间平滑过渡时长（秒）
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

  // 偶尔失落：每 15-25 秒一次塌肩低头，1.5 秒内完成并恢复
  let nextSlump = 15 + Math.random() * 10;
  let slumpStart = -1;

  // 双马尾惯性：各自慢速跟随头部 yaw，差值即摆动量
  let pigLagL = 0;
  let pigLagR = 0;

  function tick(t, dt) {
    const dtC = Math.min(dt || 0.016, 0.1);            // 切后台回来防跳变

    /* ---- 呼吸：胸口微起伏，头同步微浮（周期≈3.5s，幅度克制） ---- */
    const breath = Math.sin(t * BREATH_W);
    bodice.scale.y = 1 + breath * 0.02;
    bodice.scale.x = 1 + breath * 0.008;
    torsoGroup.position.y = TORSO_BASE_Y + breath * 0.004;
    headGroup.position.y = HEAD_BASE_Y + breath * 0.003;

    /* ---- 偶尔失落：塌肩 + 额外低头，1.5s 包络 ---- */
    if (slumpStart < 0 && t >= nextSlump) slumpStart = t;
    let slump = 0;
    if (slumpStart >= 0) {
      const p = (t - slumpStart) / 1.5;
      if (p >= 1) {
        slumpStart = -1;
        nextSlump = t + 15 + Math.random() * 10;
      } else {
        slump = Math.sin(p * Math.PI);                 // 起-落平滑包络
      }
    }
    torsoGroup.rotation.x = TORSO_LEAN + slump * 0.1;  // 塌肩（上身再垮一点）

    /* ---- 视线序列：头部缓慢转动循环（蛋糕 → 门口 → 相框 → 蛋糕） ---- */
    const gaze = gazeAt(t);
    const headYaw = gaze.yaw;
    const headPitch = gaze.pitch + slump * 0.28;       // 失落时头更低
    headGroup.rotation.y = headYaw;
    headGroup.rotation.x = headPitch;

    /* ---- 双马尾惯性：慢速跟随头部转向，滞后就甩一下 ---- */
    const kLag = Math.min(1, dtC * 5.5);
    pigLagL += (headYaw - pigLagL) * kLag;
    pigLagR += (headYaw - pigLagR) * kLag;
    const lagL = pigLagL - headYaw;
    const lagR = pigLagR - headYaw;
    pigtails[0].rotation.z = lagL * 0.3 + Math.sin(t * 1.35) * 0.03;
    pigtails[1].rotation.z = lagR * 0.3 + Math.sin(t * 1.35 + 1.2) * 0.03;

    /* ---- 小脚轻晃：悬空的双脚前后小摆，左右不同相位（坐不住的小孩） ---- */
    kneeGroups[0].rotation.x = -(0.03 + Math.sin(t * 2.2) * 0.075);
    kneeGroups[1].rotation.x = -(0.03 + Math.sin(t * 2.2 + 1.5) * 0.075);
  }

  return { group, pick, tick };
}
