// ============================================================
// chars/guqinghe.js — 顾清禾立体人偶构建器（定制人物 builder: 'guqinghe'）
// 角色标签：角色美术_AgentB（chars/guqinghe.js）
//
// 契约（engine3d.js 冻结，勿改引擎）：
//   export function buildChar(THREE, track, opts)   // opts = { ch }
//     → { group, pick, tick }
//   - group：THREE.Group，原点 = 脚底中心；引擎负责摆放 pos [-1.05,0,-1.15]
//     并设 rotation.y = 3.6（faceYaw：3/4 背侧对入口，面朝手术台/麻醉机方向）。
//   - pick：不可见拾取 Mesh（罩住站姿全身），引擎注册射线点击对话。
//   - tick(t, dt, camPos)：每帧动画（呼吸/拇指摩挲贴纸/视线序列/洗手起手式）。
//   - track(res)：所有 Geometry / Material / Texture 必须经 track() 注册，
//     场景切换时由引擎统一 dispose；复用的 Geometry 只 track 一次。
//
// 坐标约定（group 局部空间，与 xiaoman.js 一致）：
//   +z = 人偶正面（引擎 rotation.y=3.6 后朝向世界麻醉机 (-1.25,0,-1.7) 方向）
//   +x = 她的右手侧（名义约定，同 xiaoman.js）
//   y  = 高度，地板 y=0；站姿身高 1.65m（成年人比例，头略大做风格化）
//
// 形象锚点（docs_src/03 人物设定 §8 顾清禾，37 岁儿童麻醉医生）：
//   身高约 165cm，体态挺直但有长期站立的疲惫；脸型偏圆，眼神稳定，
//   嘴角天然略向下显得严肃；黑色长发低盘，工作中少量碎发；
//   眼下疲惫（比林屿轻），鼻梁处有长期戴防护设备的浅压痕；
//   深青绿色轻量手术服 + 无菌薄外套；柔性生命体征腕带；
//   胸前儿童患者送的纸质小太阳贴纸（她把自己那枚别在胸前）；
//   随身带一支写满交接备注的纸质小册。
//   动作习惯：压力大时用拇指摩擦纸质小太阳贴纸边缘；
//   生活习惯「回家先洗手」→ 手术室肌肉记忆的搓手起手式（半途停下）。
//   专属色彩：深青绿、米白、柔和暖灰；避免未来战斗医生/夸张医疗 HUD。
//   场景锚点（HOSPITAL_ROOM_REDESIGN §〇/§六）：白噪当夜 23:51 备用电源
//   危机，她独自守在手术室；情感锚点 = 十二分钟 × 小太阳贴纸。
//   全部程序化低模 + canvas 卡通贴图，禁止照片贴图（同 xiaoman 路线）。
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

/** 风格化卡通五官（256²）：偏圆脸、稳定而疲惫的眼神、嘴角略向下、
 *  鼻梁浅压痕（长期戴口罩）、眼下轻疲惫。
 *  底色必须与 skinMat 同色，球弧面拼回头球才看不出接缝。 */
function makeFaceTex(THREE, track) {
  return makeCanvasTex(THREE, track, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ecc5a6';                       // 肤色底（= skinMat，略冷于小满）
    ctx.fillRect(0, 0, w, h);

    // 眼下轻疲惫：两团低饱和灰紫软弧（比林屿轻，只是没睡好）
    for (const ex of [w * 0.36, w * 0.64]) {
      const g = ctx.createRadialGradient(ex, h * 0.47, 0, ex, h * 0.47, 18);
      g.addColorStop(0, 'rgba(118,106,132,0.20)');
      g.addColorStop(1, 'rgba(118,106,132,0)');
      ctx.fillStyle = g;
      ctx.fillRect(ex - 20, h * 0.47 - 20, 40, 40);
    }

    // 鼻梁浅压痕：长期戴口罩/防护设备留下的一道浅红压印 + 两侧淡淡挂耳痕
    ctx.fillStyle = 'rgba(198,148,124,0.26)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.475, 19, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(198,148,124,0.16)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {                       // 挂耳痕：从压痕两端向颧骨淡开
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + s * 17, h * 0.472);
      ctx.quadraticCurveTo(w * 0.5 + s * 34, h * 0.455, w * 0.5 + s * 46, h * 0.43);
      ctx.stroke();
    }

    // 鼻梁与鼻尖：极淡的结构线（克制的卡通鼻）
    ctx.strokeStyle = 'rgba(150,108,84,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.47);
    ctx.lineTo(w * 0.5 - 2, h * 0.52);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w * 0.5 - 1, h * 0.53, 4, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    // 眉毛：自然偏平直（稳定、不轻易动容），比小满的软弧更有存在感
    ctx.strokeStyle = 'rgba(52,38,28,0.85)';
    ctx.lineWidth = 4;
    for (const ex of [w * 0.36, w * 0.64]) {
      ctx.beginPath();
      ctx.moveTo(ex - 14, h * 0.335);
      ctx.quadraticCurveTo(ex, h * 0.322, ex + 13, h * 0.332);
      ctx.stroke();
    }

    // 眼睛：睁开、稳定而疲惫——上睑线略平、外眼角微垂，虹膜深棕 + 一点高光
    for (const ex of [w * 0.36, w * 0.64]) {
      const ey = h * 0.405;
      // 上睑线（中间略平，外端向下收 = 疲惫的平直眼型）
      ctx.strokeStyle = '#3a2c22';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(ex - 13, ey - 2);
      ctx.quadraticCurveTo(ex, ey - 7, ex + 12, ey - 1);
      ctx.stroke();
      // 上睑褶（双眼皮浅痕，疲惫感）
      ctx.strokeStyle = 'rgba(120,90,70,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 11, ey - 7);
      ctx.quadraticCurveTo(ex, ey - 11, ex + 10, ey - 6);
      ctx.stroke();
      // 虹膜（露瞳约七成，上睑盖住上缘 = 不瞪眼的稳定眼神）
      ctx.fillStyle = '#2e2018';
      ctx.beginPath();
      ctx.arc(ex, ey + 2.5, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,252,245,0.85)';
      ctx.beginPath();
      ctx.arc(ex - 2, ey + 0.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
      // 下睑浅线
      ctx.strokeStyle = 'rgba(90,66,52,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 9, ey + 8);
      ctx.quadraticCurveTo(ex, ey + 10.5, ex + 9, ey + 8);
      ctx.stroke();
    }

    // 嘴：嘴角天然略向下的严肃感（浅 ∩ 短弧，颜色压暗不画唇彩）
    ctx.strokeStyle = '#96544c';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.648, 9, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    // 嘴角两侧各一点极淡的下撇阴影
    ctx.strokeStyle = 'rgba(150,84,76,0.35)';
    ctx.lineWidth = 2;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + s * 9, h * 0.622);
      ctx.lineTo(w * 0.5 + s * 11, h * 0.632);
      ctx.stroke();
    }
  });
}

/** 胸前纸质小太阳贴纸（128²）：儿童患者送的纸贴纸，透明底 + 磨毛边缘。
 *  与麻醉机侧面那枚同款（房间侧另有一枚，互为呼应）。
 *  右下缘颜色略暗、纸毛略重——那是她拇指常年摩挲的位置。 */
function makeStickerTex(THREE, track) {
  return makeCanvasTex(THREE, track, 128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 确定性伪随机（磨毛边缘每次构建一致，不随刷新跳动）
    let seed = 20490727;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    // 贴纸纸底：手撕毛边的圆（半径抖动 + 边缘纸毛小刺）
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#f4edd8';
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r = 52 + (rnd() - 0.5) * 7;              // 撕边不齐
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    // 纸毛小刺（沿边短促的浅色细线）
    ctx.strokeStyle = 'rgba(244,237,216,0.9)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 22; i++) {
      const a = rnd() * Math.PI * 2;
      const r0 = 50 + rnd() * 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (r0 + 3 + rnd() * 3), cy + Math.sin(a) * (r0 + 3 + rnd() * 3));
      ctx.stroke();
    }
    // 纸面做旧（儿童贴纸被摸久了的灰黄）
    ctx.fillStyle = 'rgba(180,160,120,0.10)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(cx + (rnd() - 0.5) * 70, cy + (rnd() - 0.5) * 70, 8 + rnd() * 14, 0, Math.PI * 2);
      ctx.fill();
    }

    // 蜡笔小太阳：黄圆脸 + 八根光芒 + 孩子的笑脸
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#e8a23c';
    ctx.lineWidth = 5;
    for (let i = 0; i < 8; i++) {                    // 光芒（长短不齐，孩子手笔）
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const r1 = 24, r2 = 33 + (i % 3) * 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.fillStyle = '#f2c14a';
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d89434';                     // 太阳描边
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8a5a20';                       // 笑脸：两点眼睛 + 一弯嘴
    ctx.beginPath(); ctx.arc(cx - 7, cy - 4, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 7, cy - 4, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a20';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 8, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();

    // 右下缘摩挲痕：拇指常年磨过的暗弧 + 起毛加重
    ctx.strokeStyle = 'rgba(150,124,86,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx + 6, cy + 6, 46, Math.PI * 0.15, Math.PI * 0.55);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,124,86,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + 6, cy + 6, 41, Math.PI * 0.2, Math.PI * 0.5);
    ctx.stroke();
  });
}

/** 纸质交接小册内页（128×96）：写满交接备注 + 夹着写了一半的便签 */
function makeBookTex(THREE, track) {
  return makeCanvasTex(THREE, track, 128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f1ead6';                       // 米白纸
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(150,130,100,0.35)';
    ctx.fillRect(0, 0, 5, h);                        // 装订边
    // 写满的交接备注：蓝黑墨水横线，行距紧密、长短不齐（医生的快字）
    ctx.strokeStyle = 'rgba(52,68,86,0.75)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    let seed = 2351;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 9; i++) {
      const y = 12 + i * 8.5;
      const x0 = 12 + rnd() * 4;
      const len = 62 + rnd() * 38;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      // 一行分两三截，模拟字迹的顿挫
      let x = x0;
      while (x < x0 + len) {
        const seg = 8 + rnd() * 14;
        ctx.lineTo(Math.min(x + seg, x0 + len), y + (rnd() - 0.5) * 1.6);
        x += seg + rnd() * 4;
        ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    // 一行红色重点备注（转运时间，红笔圈过）
    ctx.strokeStyle = 'rgba(178,58,48,0.8)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(14, 55); ctx.lineTo(76, 55); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(45, 53, 36, 7, -0.03, 0, Math.PI * 2);
    ctx.stroke();
    // 写了一半的便签：只写了三个字的高度就停笔
    ctx.strokeStyle = 'rgba(52,68,86,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(86, 80); ctx.lineTo(104, 79); ctx.stroke();
    ctx.fillStyle = 'rgba(178,58,48,0.7)';           // 停笔处一点墨
    ctx.beginPath(); ctx.arc(106, 79, 1.6, 0, Math.PI * 2); ctx.fill();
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
 * 小工具：肢体摆放与缓动（与 xiaoman.js 同一套约定）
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
  const smallGeo = track(new THREE.SphereGeometry(1, 10, 7));          // 碎发/小装饰（省面数）

  /* ---------- 共享材质（顾清禾色板：深青绿 × 米白 × 柔和暖灰） ---------- */
  const skinMat = track(new THREE.MeshStandardMaterial({
    color: 0xecc5a6, roughness: 0.85, metalness: 0.0,
  }));
  const hairMat = track(new THREE.MeshStandardMaterial({
    color: 0x201812, roughness: 0.92, metalness: 0.0,    // 哑光黑发：微提色防死黑
  }));
  const scrubMat = track(new THREE.MeshStandardMaterial({
    color: 0x2f6f66, roughness: 0.88,                    // 深青绿手术服上衣
  }));
  const scrubDarkMat = track(new THREE.MeshStandardMaterial({
    color: 0x285a52, roughness: 0.9,                     // 手术服长裤/V 领镶边（同系深一度）
  }));
  const coatMat = track(new THREE.MeshStandardMaterial({
    color: 0xdde7e5, roughness: 0.94,                    // 无菌薄外套（米白偏青，薄布料）
    side: THREE.DoubleSide,
  }));
  const shoeMat = track(new THREE.MeshStandardMaterial({
    color: 0xbfcac6, roughness: 0.65,                    // 手术室拖鞋（浅灰青）
  }));
  const bandMat = track(new THREE.MeshStandardMaterial({
    color: 0x7d9992, roughness: 0.8,                     // 柔性生命体征腕带（织物感）
  }));
  const bandScreenMat = track(new THREE.MeshStandardMaterial({
    color: 0x2a3d3a, roughness: 0.5,
    emissive: 0x9fd8cf, emissiveIntensity: 0.22,         // 腕带小屏：医青微光（克制，不霓虹）
  }));
  const bookCoverMat = track(new THREE.MeshStandardMaterial({
    color: 0x5f7a80, roughness: 0.85,                    // 交接小册封面（旧蓝灰布面）
  }));

  /* ========================================================================
   * 下半身（站姿）：拖鞋 → 长裤 → 骨盆
   * 脚底 y=0，脚踝 ≈0.09，髋部 ≈0.82（1.65m 成年比例）
   * ====================================================================== */

  // 长裤：两条微外开的锥筒（大腿 → 脚踝）
  const legGeo = track(new THREE.CylinderGeometry(0.062, 0.084, 0.72, 14));
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(legGeo, scrubDarkMat);
    leg.position.set(side * 0.092, 0.46, 0.004);
    leg.rotation.z = side * -0.02;                       // 站姿略开
    group.add(leg);
  }

  // 手术室拖鞋（压扁球，鞋头朝 +z）
  for (const side of [-1, 1]) {
    const shoe = new THREE.Mesh(ballGeo, shoeMat);
    shoe.scale.set(0.056, 0.032, 0.088);
    shoe.position.set(side * 0.098, 0.034, 0.028);
    group.add(shoe);
  }

  // 骨盆（裤腰内填充，避免外套下摆看穿）
  const pelvis = new THREE.Mesh(ballGeo, scrubDarkMat);
  pelvis.scale.set(0.148, 0.105, 0.118);
  pelvis.position.set(0, 0.83, 0.004);
  group.add(pelvis);

  /* ========================================================================
   * 上半身（torsoGroup，枢轴在髋部 y=0.82）：
   * 手术服上衣 → V 领 → 无菌薄外套（壳 + 前襟垂片）→ 手臂 → 交接小册 → 贴纸
   * 呼吸起伏、拇指摩挲、搓手起手式都在这个组的子层级上叠加
   * ====================================================================== */
  const TORSO_BASE_Y = 0.82;
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, TORSO_BASE_Y, 0);
  group.add(torsoGroup);

  // 手术服上衣（圆台：上收下宽， torso 局部 y 0.08→0.52）
  const scrubGeo = track(new THREE.CylinderGeometry(0.148, 0.168, 0.44, 16));
  const scrubTop = new THREE.Mesh(scrubGeo, scrubMat);
  scrubTop.position.set(0, 0.30, 0.005);
  torsoGroup.add(scrubTop);

  // V 领：肤色小三角（领口露出的一截锁骨区）+ 深色镶边两条
  const vShape = new THREE.Shape();
  vShape.moveTo(-0.048, 0.05);
  vShape.lineTo(0.048, 0.05);
  vShape.lineTo(0, -0.028);
  vShape.closePath();
  const vNeckGeo = track(new THREE.ShapeGeometry(vShape));
  const vNeck = new THREE.Mesh(vNeckGeo, skinMat);
  vNeck.position.set(0, 0.472, 0.147);
  vNeck.rotation.x = -0.1;
  torsoGroup.add(vNeck);
  const vTrimGeo = track(new THREE.BoxGeometry(0.012, 0.085, 0.008));
  for (const side of [-1, 1]) {
    const trim = new THREE.Mesh(vTrimGeo, scrubDarkMat);
    trim.position.set(side * 0.027, 0.478, 0.150);
    trim.rotation.z = side * 0.55;
    trim.rotation.x = -0.1;
    torsoGroup.add(trim);
  }

  // 脖子
  limbBetween(
    THREE, torsoGroup, unitCylGeo, skinMat,
    new THREE.Vector3(0, 0.50, 0.008),
    new THREE.Vector3(0, 0.615, 0.01),
    0.036,
  );

  /* ---------- 无菌薄外套：开襟壳（前中留空）+ 两片前襟垂片 + 翻领 ----------
   *  壳体下缘顶点正弦起伏 = 几何衣褶；垂片下缘外卷 = 薄布垂坠感 */
  const coatGeo = track(new THREE.CylinderGeometry(
    0.176, 0.206, 0.62, 18, 3, true,
    0.62, Math.PI * 2 - 1.24,                            // 正前留空（襟口 ±0.62rad）
  ));
  {
    const pos = coatGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < -0.18) {                                   // 只动下摆两排
        const a = Math.atan2(pos.getX(i), pos.getZ(i));
        pos.setY(i, y + Math.sin(a * 6) * 0.016);        // 六朵垂坠波
        const flare = 1 + (Math.sin(a * 6) * 0.5 + 0.5) * 0.03;
        pos.setX(i, pos.getX(i) * flare);
        pos.setZ(i, pos.getZ(i) * flare);
      }
    }
    pos.needsUpdate = true;
    coatGeo.computeVertexNormals();
  }
  const coat = new THREE.Mesh(coatGeo, coatMat);
  coat.position.set(0, 0.20, 0.002);
  torsoGroup.add(coat);

  // 前襟垂片 ×2（薄布平面，下缘外卷 + 纵向浅褶）
  const panelGeo = track(new THREE.PlaneGeometry(0.088, 0.52, 3, 6));
  {
    const pos = panelGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), x = pos.getX(i);
      pos.setZ(i, Math.sin(x * 40) * 0.006 + (y < -0.15 ? (-0.15 - y) * 0.16 : 0));
    }
    pos.needsUpdate = true;
    panelGeo.computeVertexNormals();
  }
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(panelGeo, coatMat);
    panel.position.set(side * 0.104, 0.19, 0.105);
    panel.rotation.y = side * -0.32;                     // 顺胸廓斜向垂下
    panel.rotation.x = 0.04;
    torsoGroup.add(panel);
  }

  // 翻领 ×2（小斜片）
  const lapelGeo = track(new THREE.PlaneGeometry(0.05, 0.15));
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(lapelGeo, coatMat);
    lapel.position.set(side * 0.062, 0.455, 0.118);
    lapel.rotation.y = side * -0.55;
    lapel.rotation.x = 0.12;
    lapel.rotation.z = side * 0.15;
    torsoGroup.add(lapel);
  }

  /* ========================================================================
   * 手臂（肩枢轴组）：外套袖（上臂）→ 肘枢轴 → 前臂（皮肤）→ 手
   * 静止姿态 = 双手在胸腹前持交接小册；动画只叠加枢轴旋转，全部缓动
   * ====================================================================== */
  const SHOULDER_Y = 0.52;
  const THUMB_BASE_X = 1.15;                             // 拇指基础前倾角
  const shoulders = {};                                  // 供 tick 引用
  const hands = {};

  for (const side of [-1, 1]) {
    const key = side < 0 ? 'L' : 'R';
    // 肩枢轴（外套肩头小圆包也挂进来，随手臂动）
    const sh = new THREE.Group();
    sh.position.set(side * 0.165, SHOULDER_Y, 0.01);
    torsoGroup.add(sh);
    const cap = new THREE.Mesh(ballGeo, coatMat);
    cap.scale.set(0.058, 0.052, 0.056);
    sh.add(cap);
    // 上臂 = 外套袖（肘在肩局部 (±0.035, -0.24, 0.02)）
    limbBetween(
      THREE, sh, unitCylGeo, coatMat,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.035, -0.24, 0.02),
      0.05,
    );
    // 袖口（外套袖口的宽边短筒）
    const cuff = new THREE.Mesh(unitCylGeo, coatMat);
    cuff.scale.set(0.055, 0.03, 0.055);
    cuff.position.set(side * 0.03, -0.2, 0.017);
    cuff.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(side * 0.035, -0.24, 0.02).normalize(),
    );
    sh.add(cuff);

    // 肘枢轴（腕在肘局部 (∓0.145, -0.015, 0.125)，双手收拢持册）
    const el = new THREE.Group();
    el.position.set(side * 0.035, -0.24, 0.02);
    sh.add(el);
    limbBetween(
      THREE, el, unitCylGeo, skinMat,
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * -0.145, -0.015, 0.125),
      0.032,
    );

    // 手腕/手：压扁手掌 + 并拢手指 + 拇指枢轴（拇指单独可动 = 摩挲贴纸）
    const wr = new THREE.Group();
    wr.position.set(side * -0.145, -0.015, 0.125);
    wr.rotation.x = -0.5;                                // 掌心朝内下，捧册姿态
    el.add(wr);
    const palm = new THREE.Mesh(ballGeo, skinMat);
    palm.scale.set(0.036, 0.02, 0.048);
    palm.position.set(0, 0, 0.012);
    wr.add(palm);
    const fingers = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.03, 0.014, 0.036)),
      skinMat,
    );
    fingers.position.set(0, -0.004, 0.052);
    wr.add(fingers);
    // 拇指枢轴：在手掌内侧（右手 -x / 左手 +x），摩挲动画只动它
    const th = new THREE.Group();
    th.position.set(side * -0.03, 0.006, 0.03);
    th.rotation.x = THUMB_BASE_X;
    th.rotation.z = side * 0.25;
    wr.add(th);
    const thumb = new THREE.Mesh(unitCylGeo, skinMat);
    thumb.scale.set(0.011, 0.042, 0.011);
    thumb.position.set(0, 0.021, 0);
    th.add(thumb);

    shoulders[key] = { sh, el, wr, th };
    hands[key] = wr;
  }

  // 左腕柔性生命体征腕带（贴近腕部，织物带 + 医青小屏，不发光玩具化）
  {
    const el = shoulders.L.el;
    const band = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.052, 0.018, 0.05)),
      bandMat,
    );
    band.position.set(0.112, -0.012, 0.096);             // 左前臂近腕处
    band.rotation.y = 0.86;                              // 顺前臂走向
    band.rotation.z = -0.08;
    el.add(band);
    const screen = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.02, 0.007, 0.015)),
      bandScreenMat,
    );
    screen.position.set(0.112, 0.001, 0.096);
    screen.rotation.y = 0.86;
    el.add(screen);
  }

  /* ---------- 纸质交接小册（双手持于身前，页面斜向她） ---------- */
  const bookGroup = new THREE.Group();
  bookGroup.position.set(0, 0.29, 0.15);
  bookGroup.rotation.x = -0.5;                           // 页面向她倾斜（低头可读）
  bookGroup.rotation.z = 0.03;                           // 拿得有点随意
  torsoGroup.add(bookGroup);
  const bookGeo = track(new THREE.BoxGeometry(0.148, 0.104, 0.013));
  const book = new THREE.Mesh(bookGeo, bookCoverMat);
  bookGroup.add(book);
  const bookPageGeo = track(new THREE.PlaneGeometry(0.134, 0.092));
  const bookPageMat = track(new THREE.MeshStandardMaterial({
    map: makeBookTex(THREE, track), roughness: 0.92,
  }));
  const bookPage = new THREE.Mesh(bookPageGeo, bookPageMat);
  bookPage.position.z = 0.0075;
  bookGroup.add(bookPage);

  /* ---------- 胸前纸质小太阳贴纸（她把自己那枚别在左胸） ---------- */
  const stickerMat = track(new THREE.MeshStandardMaterial({
    map: makeStickerTex(THREE, track),
    transparent: true, roughness: 0.9,
  }));
  const stickerGeo = track(new THREE.PlaneGeometry(0.042, 0.042));
  const sticker = new THREE.Mesh(stickerGeo, stickerMat);
  sticker.position.set(-0.058, 0.415, 0.148);            // 左胸（右手拇指抬手即达）
  sticker.rotation.y = -0.36;                            // 顺胸廓弧面
  sticker.rotation.x = -0.06;
  torsoGroup.add(sticker);

  /* ========================================================================
   * 头部（headGroup，枢轴在颈根）：圆头 + canvas 卡通五官 + 黑发低盘发髻
   * ====================================================================== */
  const HEAD_BASE_Y = 0.60;                              // torsoGroup 局部（世界 ≈1.42）
  const headGroup = new THREE.Group();
  headGroup.position.set(0, HEAD_BASE_Y, 0.012);
  torsoGroup.add(headGroup);

  // 头（偏圆脸：横向略宽、上下略短的球体）
  const headGeo = track(new THREE.SphereGeometry(0.115, 24, 18));
  const head = new THREE.Mesh(headGeo, skinMat);
  head.scale.set(1.04, 0.96, 0.98);
  head.position.set(0, 0.115, 0);
  headGroup.add(head);

  // 脸：与头球同曲率的球弧面（正前方一片），canvas 卡通五官
  // phi 以 +z 为中心 ±33°；theta 自头顶 47° → 122°（眉上到下巴）
  const faceGeo = track(new THREE.SphereGeometry(
    0.1178, 20, 14,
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
  face.position.set(0, 0.115, 0);
  face.scale.set(1.04, 0.96, 0.98);                      // 与头球同形变
  headGroup.add(face);

  /* ---------- 头发（哑光黑：头皮壳 + 侧后壳 + 低盘发髻 + 额前碎发） ---------- */

  // 头顶壳（发际线止于眉上，露出额头）
  const hairCapGeo = track(new THREE.SphereGeometry(
    0.121, 20, 12, 0, Math.PI * 2, 0, 1.05,
  ));
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.scale.set(1.04, 1.0, 1.0);
  hairCap.position.set(0, 0.115, 0);
  headGroup.add(hairCap);

  // 侧后发壳：phi 避开正前脸部扇区，收束到颈后（低盘发的收拢感）
  const sideBackGeo = track(new THREE.SphereGeometry(
    0.123, 18, 10,
    Math.PI / 2 + 0.55, Math.PI * 2 - 1.1,   // 正前留空
    0.5, 1.35,
  ));
  const sideBack = new THREE.Mesh(sideBackGeo, hairMat);
  sideBack.position.set(0, 0.115, 0);
  headGroup.add(sideBack);

  // 低盘发髻：颈后一个压扁发团 + 一圈束发环（工作状态的利落低盘）
  const bun = new THREE.Mesh(ballGeo, hairMat);
  bun.scale.set(0.06, 0.05, 0.052);
  bun.position.set(0, 0.045, -0.118);
  headGroup.add(bun);
  const bunTieGeo = track(new THREE.TorusGeometry(0.052, 0.012, 6, 14));
  const bunTie = new THREE.Mesh(bunTieGeo, hairMat);
  bunTie.position.set(0, 0.045, -0.112);
  bunTie.rotation.x = Math.PI / 2 - 0.25;
  headGroup.add(bunTie);

  // 额前碎发：4 缕小发片，长度不齐（夜班忙乱中散下来的碎发）
  const wispLens = [0.048, 0.06, 0.042, 0.055];
  const wispXs = [-0.072, -0.028, 0.02, 0.066];
  for (let i = 0; i < 4; i++) {
    const wisp = new THREE.Mesh(smallGeo, hairMat);
    wisp.scale.set(0.02, wispLens[i], 0.014);
    wisp.position.set(wispXs[i], 0.215 - wispLens[i] * 0.55, 0.082);  // 发根在眉上发际线
    wisp.rotation.set(0.42, 0, -wispXs[i] * 1.4);        // 向外扇开
    headGroup.add(wisp);
  }
  // 耳际碎发 ×2（细长发缕垂在耳前）
  for (const side of [-1, 1]) {
    const strand = new THREE.Mesh(smallGeo, hairMat);
    strand.scale.set(0.012, 0.062, 0.011);
    strand.position.set(side * 0.112, 0.135, 0.032);
    strand.rotation.z = side * 0.12;
    headGroup.add(strand);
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
  const pickHeight = (ch.height || 1.65) + 0.06;
  const pickGeo = track(new THREE.CapsuleGeometry(0.3, pickHeight - 0.6, 4, 10));
  const pickMat = track(new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false,
  }));
  const pick = new THREE.Mesh(pickGeo, pickMat);
  pick.position.set(0, pickHeight / 2, 0.02);
  group.add(pick);

  /* ========================================================================
   * tick(t, dt, camPos)：呼吸 / 拇指摩挲贴纸 / 视线序列 / 洗手起手式
   * （不读取 camPos：她守着自己的阵地，不追随玩家镜头）
   * ====================================================================== */
  const BREATH_W = (Math.PI * 2) / 4.6;                // 呼吸周期 ≈4.6s（成年人的深夜疲惫）

  // 视线序列（局部空间：yaw 负=她的左，pitch 正=低头）：
  // 抬头看告警屏方向（越过左肩回望后墙）→ 低头看交接小册 →
  // 侧头看储物柜顶手机方向（等待感）→ 回到麻醉机方向
  // （世界方位换算：告警屏 local yaw≈-1.27，手机 ≈-2.6 超出舒适转头范围，
  //   故手机段只做到 -1.5 的「尽力侧望」，等待感比重在停留时长上）
  const GAZE_SEGS = [
    { yaw: -1.18, pitch: -0.16, dur: 3.6 },            // 抬头回望告警屏
    { yaw: 0.06,  pitch: 0.42,  dur: 4.2 },            // 低头看交接小册（最久：她在核对）
    { yaw: -1.5,  pitch: 0.04,  dur: 3.0 },            // 侧头望手机方向（等林屿回电）
    { yaw: -0.18, pitch: 0.10,  dur: 2.4 },            // 回到麻醉机/手术台方向
  ];
  const GAZE_TRANS = 1.1;                              // 段间平滑过渡时长（秒，成人转头更稳）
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

  // 拇指摩挲贴纸：每 5~9 秒一次，2.6s 完成「抬手 → 摩挲 → 收回」
  const RUB_DUR = 2.6;
  let nextRub = 3 + Math.random() * 3;                 // 首次早一点，进场不久就能读到这个习惯
  let rubStart = -1;

  // 洗手搓手起手式：每 18~30 秒一次，3.4s「抬手 → 搓两下 → 半途停住 → 收回」
  const WASH_DUR = 3.4;
  let nextWash = 18 + Math.random() * 12;
  let washStart = -1;

  function tick(t, dt) {
    const dtC = Math.min(dt || 0.016, 0.1);            // 切后台回来防跳变
    void dtC;                                          // 本人偶全部动画为 t 的连续函数，无需积分量

    /* ---- 呼吸：胸腔微扩 + 肩部/头同步微浮（幅度克制，手术服布料感） ---- */
    const breath = Math.sin(t * BREATH_W);
    scrubTop.scale.y = 1 + breath * 0.015;
    scrubTop.scale.x = 1 + breath * 0.006;
    torsoGroup.position.y = TORSO_BASE_Y + breath * 0.003;
    headGroup.position.y = HEAD_BASE_Y + breath * 0.0025;
    shoulders.L.sh.position.y = SHOULDER_Y + breath * 0.0035;
    shoulders.R.sh.position.y = SHOULDER_Y + breath * 0.0035;
    // 长时间站立的重心极缓横移（几乎不可察，只让剪影不死板）
    torsoGroup.rotation.z = Math.sin(t * 0.21) * 0.008;

    /* ---- 视线序列：告警屏 → 交接小册 → 手机 → 麻醉机（缓动循环） ---- */
    const gaze = gazeAt(t);
    headGroup.rotation.y = gaze.yaw;
    headGroup.rotation.x = gaze.pitch + breath * 0.01; // 低头时随呼吸微动
    headGroup.rotation.z = Math.sin(t * 0.9) * 0.008;  // 头部极轻侧摆（活人气）

    /* ---- 触发器：两个手部动作互斥（一只手一次只做一件事） ---- */
    if (rubStart < 0 && washStart < 0 && t >= nextRub) rubStart = t;
    if (washStart < 0 && rubStart < 0 && t >= nextWash) washStart = t;

    /* ---- 拇指摩挲胸前贴纸边缘（压力手势：抬右手到左胸，拇指小圈摩挲） ---- */
    let rubE = 0;        // 抬手包络 0→1→0
    let rubAmp = 0;      // 摩挲振荡幅度（两端平滑，无跳变）
    if (rubStart >= 0) {
      const p = (t - rubStart) / RUB_DUR;
      if (p >= 1) {
        rubStart = -1;
        nextRub = t + 5 + Math.random() * 4;           // 5~9 秒一次
      } else if (p < 0.27) {                           // 抬手 0.7s
        rubE = smoother(p / 0.27);
      } else if (p < 0.73) {                           // 摩挲 1.2s（幅度渐入渐出）
        rubE = 1;
        rubAmp = smoother((p - 0.27) / 0.1) * (1 - smoother((p - 0.63) / 0.1));
      } else {                                         // 收回 0.7s
        rubE = 1 - smoother((p - 0.73) / 0.27);
      }
    }

    /* ---- 洗手搓手起手式（肌肉记忆：抬手搓两下，半途愣住停手，默默收回） ---- */
    let washE = 0;       // 抬手包络
    let washAmp = 0;     // 搓手振荡幅度（停手时先平滑归零，姿势再停留 = 愣住）
    if (washStart >= 0) {
      const p = (t - washStart) / WASH_DUR;
      if (p >= 1) {
        washStart = -1;
        nextWash = t + 18 + Math.random() * 12;        // 18~30 秒一次
      } else {
        if (p < 0.24) washE = smoother(p / 0.24);      // 抬手 0.8s
        else if (p < 0.76) washE = 1;                  // 保持（搓 + 停）
        else washE = 1 - smoother((p - 0.76) / 0.24);  // 收回 0.8s
        if (p > 0.24 && p < 0.59) {                    // 搓手 1.2s，振荡幅度平滑进出
          washAmp = smoother((p - 0.24) / 0.08) * (1 - smoother((p - 0.51) / 0.08));
        }
      }
    }
    const rubOsc = rubAmp * Math.sin(t * 17);          // 摩挲小圈（快而小的拇指动作）
    const washOsc = washAmp * Math.sin((t - (washStart < 0 ? 0 : washStart)) * Math.PI * 2 * 2.1);

    /* ---- 手臂合成：基础微动 + 摩挲姿态 + 搓手姿态（均为缓动叠加） ---- */
    const idleSway = Math.sin(t * 1.1) * 0.008;
    // 右手：摩挲时抬向左胸贴纸（肩前抬 + 内收过中线 + 屈肘），搓手时抬到胸前
    shoulders.R.sh.rotation.x = idleSway + rubE * -0.52 + washE * -0.42;
    shoulders.R.sh.rotation.y = rubE * -0.55 + washE * -0.32;
    shoulders.R.sh.rotation.z = washOsc * -0.09;       // 搓手：两手交替错动
    shoulders.R.el.rotation.x = rubE * -0.5 + washE * -0.55;
    // 左手：只参与搓手起手式（其余时间持册不动）
    shoulders.L.sh.rotation.x = -idleSway + washE * -0.42;
    shoulders.L.sh.rotation.y = washE * 0.32;
    shoulders.L.sh.rotation.z = washOsc * 0.09;
    shoulders.L.el.rotation.x = washE * -0.55;
    // 右拇指：摩挲时绕 sticker 边缘小圈（x/z 两轴错相位的圆轨迹）
    shoulders.R.th.rotation.x = THUMB_BASE_X + rubOsc * 0.3;
    shoulders.R.th.rotation.z = 0.25 + rubAmp * Math.sin(t * 17 + 1.1) * 0.18;
  }

  return { group, pick, tick };
}
