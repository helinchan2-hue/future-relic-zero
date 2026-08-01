/* ==========================================================================
   《未来遗物调查局：零号失踪者》 3D 探索层 —— 世界管理器
   负责人：W2 3D引擎工程师
   依据：ARCH3D.md §engine3d 导出契约
   约束：
     - 唯一依赖 ./three.module.js（本地化 Three.js r166），禁止 CDN / 其他依赖
     - 模块顶层零 DOM 访问，一切副作用在 init() 内
     - init 幂等；WebGL 不可用 → ok=false 静默降级（try/catch，不抛错）
     - load() 全量 dispose 旧场景几何体/材质/纹理，防内存泄漏

   对接说明（给 W4）：
     - load(envId)            默认动态 import ./environments.js 取 ENVIRONMENTS[envId]
     - load(envId, cfg)       也可直接传入环境配置对象（world3d 注入传送门热点时用：
                              拷贝 hub 配置 → push 传送门/return 热点 → load('hub', cfg)）
     - addHotspot(hs)         追加单个动态热点（当前环境上叠加，随下次 load 清除）
     - on('hotspot', cb)      cb(hotspotId)；on('character', cb) cb(charId)
     - setHotspotState(id, 'active'|'locked'|'done')

   本轮升级（引擎升级工程师）：
     - load() 集成 props：动态 import ./props/index.js + ./props/builder.js，失败静默跳过
     - 人物全息投影：背后径向光晕 + 前置扫描线滚动 + 呼吸摆动/浮动 + 接近高亮（<3m）
     - 相机入场动画（1.4s ease-out，期间锁移动输入，reduced-motion 跳过）+ 场景切换淡入
     - 热点变体 hs.variant：'relic' 琥珀 / 'relic-sys' 紫，Icosahedron 核心 ×0.8
   ========================================================================== */

import * as THREE from './three.module.js';

/* --------------------------------------------------------------------------
   内部状态（模块私有，模块顶层不触碰 DOM）
   -------------------------------------------------------------------------- */
const S = {
  canvas: null,
  renderer: null,
  scene: null,
  camera: null,
  world: null,              // 当前环境根 Group，load 时整体重建
  clock: null,

  inited: false,
  rafId: 0,

  // 相机 / 玩家控制
  yaw: 0,                   // 偏航（不限）
  pitch: 0,                 // 俯仰（限制 ±60°）
  player: null,             // THREE.Vector3 玩家位置（y 固定视高）
  eyeHeight: 1.6,
  boundRadius: 9,           // 圆形移动边界半径
  moveSpeed: 3.2,           // m/s

  // 输入
  keys: Object.create(null),
  dragging: false,
  dragMoved: 0,
  pointerId: -1,
  lastX: 0,
  lastY: 0,
  joy: { active: false, id: -1, x: 0, y: 0 },   // 摇杆向量（-1..1）
  joyBase: null,
  joyKnob: null,
  isTouch: false,

  // 拾取
  raycaster: null,
  pickTargets: [],          // 可射线拾取的 Mesh（热点八面体 / 人物广告牌）

  // 房间模式（cfg.room）：rooms/<id>.js 自建墙体/地板/灯光，替代背景圆柱
  roomTick: null,           // 房间动画回调 tick(t, dt)
  roomSetState: null,       // 房间状态机回调 setState(name)（'waiting'|'voiced'|'done' 等）
  colliders: [],            // 家具碰撞体 [{ x, z, r }] 圆 / [{ box:[x1,z1,x2,z2] }] 矩形
  inspectables: [],         // 可调查物件 [{ id, prompt, pos:[x,y,z], focus:{ pos, look, radius } }]
  proxId: undefined,        // 当前就近提示的物件 id（undefined=未扫描，null=无）
  proxT: 0,                 // 就近扫描节流计时
  inspect: null,            // 调查模式 { look, radius, savedPlayer, savedYaw, savedPitch }
  customChars: [],          // 定制人偶 { group, label, labelBaseScale, tick, phase }
  boundsRect: null,         // 矩形行走边界 { x:[min,max], z:[min,max] }（cfg.bounds）
  spawnPos: null,           // 出生点（cfg.spawn），默认 (0,0,4)

  // 环境资源
  hotspots: new Map(),      // id -> { group, core, ring, label, baseY, state, phase, variant, baseScale }
  characters: [],           // { group, plane, halo, scan, disc, label, labelBaseScale, baseY, phase, haloOpacity, labelScale }
  particles: null,          // { points, kind, data }
  disposables: [],          // 本环境内创建的几何体/材质/纹理，load 时统一 dispose

  // 事件
  listeners: { hotspot: [], character: [], inspect: [], proximity: [] },

  reducedMotion: false,
  animT: 0,                 // 动画累计时间
  listenersBound: false,    // 输入监听只绑一次
  intro: null,              // 相机入场动画 { t, dur }，reduced-motion 时跳过
  fadedIn: true,            // load 时置 false，首次成功 render 后淡入
  contextProvider: null,    // 剧情上下文提供者（() => 游戏状态快照），resolveEnv 用
};

/* 常量 */
const PITCH_LIMIT = Math.PI / 3;          // ±60°
const BACKDROP_RADIUS = 14;
const BACKDROP_HEIGHT = 7;
const BACKDROP_ARC = Math.PI * (300 / 180); // 300° 开口圆柱
const AUTO_ORBIT_SPEED = 0.02;            // background 模式自动环绕 rad/s（契约值）

/* 热点状态色（与 CSS 令牌一致：紫=系统/玫红=未来/琥珀=人类，灰=锁定） */
const HOTSPOT_COLORS = {
  active: 0x8b7fd4,
  locked: 0x6b6580,
  done:   0xe8b96f,
};

/* --------------------------------------------------------------------------
   工具：资源登记（统一 dispose）
   -------------------------------------------------------------------------- */
function track(...res) {
  for (const r of res) if (r) S.disposables.push(r);
  return res[0];
}

function disposeWorld() {
  //  traverse 确保嵌套子节点材质也被处理；真正释放在 disposables 上统一做
  for (const r of S.disposables) {
    try {
      if (r && typeof r.dispose === 'function') r.dispose();
    } catch (_) { /* 静默 */ }
  }
  S.disposables.length = 0;
  if (S.world && S.scene) S.scene.remove(S.world);
  S.world = null;
  S.hotspots.clear();
  S.characters.length = 0;
  S.customChars.length = 0;
  S.pickTargets.length = 0;
  S.particles = null;
  S.roomTick = null;
  S.roomSetState = null;
  S.colliders.length = 0;
  S.inspectables.length = 0;
  S.proxId = undefined;
  S.proxT = 0;
  if (S.inspect) {          // 调查模式中切换环境：静默退出调查态
    S.inspect = null;
    if (World3D.mode === 'inspect') World3D.mode = 'explore';
  }
  S.boundsRect = null;
  S.spawnPos = null;
}

/* --------------------------------------------------------------------------
   工具：canvas 文字标签 → Sprite（中文标签，three 内渲染，不新增 DOM）
   -------------------------------------------------------------------------- */
function makeLabelSprite(text, color = '#d9d4e8', fontSize = 30) {
  const pad = 18;
  const cvs = document.createElement('canvas');
  const ctx = cvs.getContext('2d');
  const font = `${fontSize}px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  const h = fontSize + pad * 2;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  cvs.width = w * dpr;
  cvs.height = h * dpr;
  ctx.scale(dpr, dpr);
  // 半透明底
  ctx.fillStyle = 'rgba(13,10,20,0.62)';
  const r = 10;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(0, 0, w, h, r);
  else ctx.rect(0, 0, w, h);
  ctx.fill();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2 + 1);

  const tex = track(new THREE.CanvasTexture(cvs));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  const mat = track(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  }));
  const sprite = new THREE.Sprite(mat);
  const scale = 0.0058;             // 像素 → 世界单位
  sprite.scale.set(w * scale, h * scale, 1);
  return sprite;
}

/* --------------------------------------------------------------------------
   工具：canvas 径向渐变光晕纹理（中心主题色 → 透明）
   -------------------------------------------------------------------------- */
function makeRadialGlowTexture(colorHex) {
  const size = 256;
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const ctx = cvs.getContext('2d');
  const c = new THREE.Color(colorHex);
  const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${rgb},0.85)`);
  g.addColorStop(0.45, `rgba(${rgb},0.32)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* --------------------------------------------------------------------------
   工具：canvas 全息扫描线纹理（每 4px 一条 1px 亮线，RepeatWrapping 平铺滚动）
   -------------------------------------------------------------------------- */
function makeScanlineTexture() {
  const cvs = document.createElement('canvas');
  cvs.width = 4;
  cvs.height = 4;
  const ctx = cvs.getContext('2d');
  ctx.clearRect(0, 0, 4, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(0, 0, 4, 1);
  return new THREE.CanvasTexture(cvs);
}

/* --------------------------------------------------------------------------
   环境构建：背景圆柱 / 地面 / 雾 / 灯光
   -------------------------------------------------------------------------- */
function buildBackdrop(cfg) {
  // 开口圆柱：缺口朝后（+z，玩家初始朝向 -z，视野内无接缝）
  const thetaStart = (Math.PI - BACKDROP_ARC) / 2;   // 使弧面居中于 -z 后方对侧
  const geo = track(new THREE.CylinderGeometry(
    BACKDROP_RADIUS, BACKDROP_RADIUS, BACKDROP_HEIGHT,
    72, 1, true, thetaStart, BACKDROP_ARC,
  ));
  const mat = track(new THREE.MeshBasicMaterial({
    side: THREE.BackSide,
    color: 0xffffff,
    fog: true,
  }));
  if (cfg.backdrop) {
    const tex = track(new THREE.TextureLoader().load(cfg.backdrop, undefined, undefined, () => {
      /* 贴图加载失败：保留底色静默降级 */
      mat.map = null;
      mat.color.set(0x161122);
      mat.needsUpdate = true;
    }));
    tex.colorSpace = THREE.SRGBColorSpace;
    // 300° 弧面铺满整张图，水平翻转使视线方向构图正确
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.x = -1;
    mat.map = tex;
    mat.needsUpdate = true;
  } else {
    mat.color.set(0x161122);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = BACKDROP_HEIGHT / 2 - 0.4;
  S.world.add(mesh);
}

function buildFloor(cfg) {
  const geo = track(new THREE.CircleGeometry(BACKDROP_RADIUS + 0.5, 64));
  // 深色圆盘 + 轻微镜面高光（低粗糙度 + 一定金属度）
  const mat = track(new THREE.MeshStandardMaterial({
    color: (cfg.floor && cfg.floor.color) ?? 0x120e1c,
    roughness: 0.32,
    metalness: 0.55,
  }));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0;
  S.world.add(mesh);
}

function buildAtmosphere(cfg) {
  // 雾：遮蔽背景接缝与远处边缘
  const fog = cfg.fog || { color: 0x0d0a14, near: 6, far: 22 };
  S.scene.fog = new THREE.Fog(fog.color, fog.near, fog.far);
  S.scene.background = new THREE.Color(fog.color);

  const amb = cfg.ambient || { color: 0x8b7fd4, intensity: 0.5 };
  S.world.add(new THREE.AmbientLight(amb.color, amb.intensity));

  const key = cfg.key || { color: 0xb9a8ff, intensity: 0.9, pos: [3, 5, 2] };
  const keyLight = new THREE.DirectionalLight(key.color, key.intensity);
  keyLight.position.set(key.pos[0], key.pos[1], key.pos[2]);
  S.world.add(keyLight);

  // 低位补光，给广告牌与热点一点轮廓
  const fill = new THREE.PointLight(0x8b7fd4, 6, 14, 1.8);
  fill.position.set(0, 1.8, 3);
  S.world.add(fill);
}

/* --------------------------------------------------------------------------
   粒子系统（Points 实现）：dust 漂浮尘埃 / rain 下落雨丝 / screen 屏幕闪烁光点
   prefers-reduced-motion 时整体禁用
   -------------------------------------------------------------------------- */
function buildParticles(kind) {
  if (S.reducedMotion || !kind || kind === 'none') return;

  let count, color, size, opacity;
  if (kind === 'rain')      { count = 700; color = 0x7f9cc9; size = 0.035; opacity = 0.55; }
  else if (kind === 'screen') { count = 160; color = 0xb9a8ff; size = 0.06; opacity = 0.8; }
  else                      { count = 320; color = 0xa99adf; size = 0.05; opacity = 0.5; kind = 'dust'; }

  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);   // 每颗粒随机相位
  for (let i = 0; i < count; i++) {
    seed[i] = Math.random();
    if (kind === 'rain') {
      // 较宽的雨幕体积
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = Math.random() * 8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 22;
    } else if (kind === 'screen') {
      // 贴在背景弧面前方的闪烁光点
      const a = Math.PI + (Math.random() - 0.5) * Math.PI * 1.5; // 偏前方半弧
      const r = 10 + Math.random() * 3;
      pos[i * 3] = Math.sin(a) * r;
      pos[i * 3 + 1] = 0.6 + Math.random() * 5.4;
      pos[i * 3 + 2] = -Math.cos(a) * r * 0.9 - 2;
    } else {
      // dust：玩家周围缓慢漂浮
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = 0.2 + Math.random() * 4.6;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 16;
    }
  }
  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = track(new THREE.PointsMaterial({
    color, size, transparent: true, opacity,
    depthWrite: false, blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  }));
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  S.world.add(points);
  S.particles = { points, kind, seed, base: pos.slice() };
}

function updateParticles(dt, t) {
  const p = S.particles;
  if (!p) return;
  const attr = p.points.geometry.getAttribute('position');
  const arr = attr.array;
  const n = p.seed.length;
  if (p.kind === 'rain') {
    for (let i = 0; i < n; i++) {
      arr[i * 3 + 1] -= dt * (7 + p.seed[i] * 4);       // 下落
      if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 8;       // 回到顶部循环
    }
  } else if (p.kind === 'dust') {
    for (let i = 0; i < n; i++) {
      const ph = p.seed[i] * Math.PI * 2;
      arr[i * 3] = p.base[i * 3] + Math.sin(t * 0.25 + ph) * 0.6;
      arr[i * 3 + 1] = p.base[i * 3 + 1] + Math.sin(t * 0.18 + ph * 1.7) * 0.4;
      arr[i * 3 + 2] = p.base[i * 3 + 2] + Math.cos(t * 0.22 + ph) * 0.6;
    }
  } else if (p.kind === 'screen') {
    // 屏幕闪烁：整体透明度随噪声起伏 + 轻微抖动
    p.points.material.opacity = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1.7));
    for (let i = 0; i < n; i++) {
      arr[i * 3 + 1] = p.base[i * 3 + 1] + Math.sin(t * (2 + p.seed[i] * 3) + p.seed[i] * 9) * 0.05;
    }
  }
  attr.needsUpdate = true;
}

/* --------------------------------------------------------------------------
   人物「全息投影」：贴图平面 + 背后径向光晕 + 前置扫描线 + 微光圆盘 + 名字标签
   group 面向镜头；呼吸摆动 / 扫描线滚动 / 接近高亮在 updateFrame 中驱动
   -------------------------------------------------------------------------- */
function buildCharacter(ch) {
  const group = new THREE.Group();
  const height = ch.height || 2.5;
  const width = height * 0.75;                    // 约 3:4 竖幅
  const px = ch.pos[0], py = ch.pos[1], pz = ch.pos[2];
  group.position.set(px, py, pz);                 // group 原点即人物平面中心

  const theme = ch.id === 'sys07' ? 0x8b7fd4 : 0xe8b96f;   // 系统紫 / 人类琥珀

  // 人物贴图平面
  const geo = track(new THREE.PlaneGeometry(width, height));
  const mat = track(new THREE.MeshBasicMaterial({
    transparent: false,
    fog: true,
    side: THREE.DoubleSide,
  }));
  if (ch.img) {
    const tex = track(new THREE.TextureLoader().load(ch.img, undefined, undefined, () => {
      mat.map = null;
      mat.color.set(0x2a2140);                    // 贴图失败 → 面板色降级
      mat.needsUpdate = true;
    }));
    tex.colorSpace = THREE.SRGBColorSpace;
    mat.map = tex;
    mat.needsUpdate = true;
  } else {
    mat.color.set(0x2a2140);
  }
  const plane = new THREE.Mesh(geo, mat);
  plane.userData.pick = { kind: 'character', id: ch.id };
  group.add(plane);
  S.pickTargets.push(plane);

  // 背后光晕：1.35 倍尺寸径向渐变，位于平面后方 0.06
  const haloGeo = track(new THREE.PlaneGeometry(width * 1.35, height * 1.35));
  const haloMat = track(new THREE.MeshBasicMaterial({
    map: track(makeRadialGlowTexture(theme)),
    transparent: true, opacity: 0.35,
    blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const halo = new THREE.Mesh(haloGeo, haloMat);
  halo.position.z = -0.06;
  group.add(halo);

  // 全息扫描线：与人物同尺寸，前置 0.01，纹理随时间缓慢滚动
  const scanTex = track(makeScanlineTexture());
  scanTex.wrapT = THREE.RepeatWrapping;
  const scanGeo = track(new THREE.PlaneGeometry(width, height));
  const scanMat = track(new THREE.MeshBasicMaterial({
    map: scanTex, transparent: true, opacity: 0.1,
    blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide,
  }));
  const scan = new THREE.Mesh(scanGeo, scanMat);
  scan.position.z = 0.01;
  group.add(scan);

  // 微光圆盘底座（贴地：换算为 group 局部坐标，不随人物中心高度偏移）
  const discGeo = track(new THREE.CircleGeometry(width * 0.62, 32));
  const discMat = track(new THREE.MeshBasicMaterial({
    color: 0x8b7fd4, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(0, 0.03 - py, 0);
  group.add(disc);

  // 头顶名字标签
  let label = null;
  let labelBaseScale = null;
  if (ch.label) {
    label = makeLabelSprite(ch.label, '#d9d4e8');
    label.position.set(0, height / 2 + 0.32, 0);
    labelBaseScale = label.scale.clone();
    group.add(label);
  }

  S.world.add(group);
  S.characters.push({
    group, plane, halo, scan, disc, label, labelBaseScale,
    baseY: py,
    phase: Math.random() * Math.PI * 2,
    haloOpacity: 0.35,
    labelScale: 1,
  });
}

/* --------------------------------------------------------------------------
   定制人偶（ch.builder）：chars/<id>.js 导出 buildChar(THREE, track, opts)
   返回 { group, pick, tick }。group 原点=脚底；pick 为拾取 Mesh；
   tick(t, dt, camPos) 自主动画（呼吸/朝向）。与全息广告牌人物并存。
   -------------------------------------------------------------------------- */
async function buildCustomCharacter(ch) {
  const mod = await import(`./chars/${ch.builder}.js`);
  if (!mod || typeof mod.buildChar !== 'function') return;
  const res = mod.buildChar(THREE, (r) => track(r), { ch });
  if (!res || !res.group) return;
  const group = res.group;
  group.position.set(ch.pos[0], ch.pos[1], ch.pos[2]);
  if (typeof ch.faceYaw === 'number') group.rotation.y = ch.faceYaw;
  S.world.add(group);

  // 拾取：优先 res.pick（显式指定），否则收集组内全部 Mesh
  if (res.pick && res.pick.isMesh) {
    res.pick.userData.pick = { kind: 'character', id: ch.id };
    S.pickTargets.push(res.pick);
  } else {
    group.traverse((o) => {
      if (o.isMesh) {
        o.userData.pick = { kind: 'character', id: ch.id };
        S.pickTargets.push(o);
      }
    });
  }

  // 头顶名字标签（Sprite 自动面向镜头）
  let label = null, labelBaseScale = null;
  if (ch.label) {
    label = makeLabelSprite(ch.label, '#d9d4e8');
    label.position.set(0, (ch.height || 1.2) + 0.28, 0);
    labelBaseScale = label.scale.clone();
    group.add(label);
  }

  S.customChars.push({
    group, label, labelBaseScale,
    tick: typeof res.tick === 'function' ? res.tick : null,
    phase: Math.random() * Math.PI * 2,
    labelScale: 1,
  });
}

/* --------------------------------------------------------------------------
   热点：发光八面体 + 圆环 + 中文标签；呼吸浮动；状态色
   -------------------------------------------------------------------------- */
function buildHotspot(hs) {
  const state = HOTSPOT_COLORS[hs.state] ? hs.state : 'active';
  // 证据点位变体：'relic' 人类遗物（琥珀）/ 'relic-sys' 系统物（紫）
  const variant = (hs.variant === 'relic' || hs.variant === 'relic-sys') ? hs.variant : null;
  const color = variant && state === 'active'
    ? (variant === 'relic' ? 0xe8b96f : 0x8b7fd4)
    : HOTSPOT_COLORS[state];
  const px = hs.pos ? hs.pos[0] : 0;
  const py = hs.pos ? hs.pos[1] : 1.2;
  const pz = hs.pos ? hs.pos[2] : -3;

  const group = new THREE.Group();
  group.position.set(px, py, pz);

  const coreGeo = track(variant
    ? new THREE.IcosahedronGeometry(0.24, 0)
    : new THREE.OctahedronGeometry(0.3, 0));
  const coreMat = track(new THREE.MeshStandardMaterial({
    color: 0x16111f,
    emissive: color,
    emissiveIntensity: state === 'locked' ? 0.5 : 1.4,
    roughness: 0.4,
    metalness: 0.3,
  }));
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.userData.pick = { kind: 'hotspot', id: hs.id };
  group.add(core);
  S.pickTargets.push(core);

  // 不可见拾取代理：扩大热点可点击区域（移动端友好；octahedron 本体仅 0.6 宽）
  const proxyGeo = track(new THREE.SphereGeometry(0.85, 12, 10));
  const proxyMat = track(new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false, depthTest: false,
  }));
  const proxy = new THREE.Mesh(proxyGeo, proxyMat);
  proxy.userData.pick = { kind: 'hotspot', id: hs.id };
  group.add(proxy);
  S.pickTargets.push(proxy);

  const ringGeo = track(new THREE.TorusGeometry(0.55, 0.02, 10, 48));
  const ringMat = track(new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: state === 'locked' ? 0.3 : 0.75,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const ring = new THREE.Mesh(ringGeo, ringMat);
  group.add(ring);

  let label = null;
  if (hs.label) {
    const cssColor = '#' + new THREE.Color(color).getHexString();
    label = makeLabelSprite(hs.label, state === 'locked' ? '#8a83a3' : cssColor);
    label.position.set(0, 0.85, 0);
    group.add(label);
  }

  S.world.add(group);
  S.hotspots.set(hs.id, {
    group, core, ring, label, baseY: py, state,
    phase: Math.random() * Math.PI * 2,
    variant,
    baseScale: variant ? 0.8 : 1,          // 变体整体缩小（脉冲动画在此基础上叠加）
  });
}

function applyHotspotState(entry, state) {
  let color = HOTSPOT_COLORS[state] ?? HOTSPOT_COLORS.active;
  if (state === 'active' && entry.variant) {
    color = entry.variant === 'relic' ? 0xe8b96f : 0x8b7fd4;   // 变体 active 色；locked/done 逻辑不变
  }
  entry.state = state;
  entry.core.material.emissive.set(color);
  entry.core.material.emissiveIntensity = state === 'locked' ? 0.5 : 1.4;
  entry.ring.material.color.set(color);
  entry.ring.material.opacity = state === 'locked' ? 0.3 : 0.75;
  if (entry.label) {
    entry.label.material.color.set(state === 'locked' ? 0x8a83a3 : 0xffffff);
  }
}

/* --------------------------------------------------------------------------
   输入：拖拽环视 / 键盘 / 摇杆 / 射线拾取（explore 模式才响应）
   -------------------------------------------------------------------------- */
function onPointerDown(e) {
  if (World3D.mode !== 'explore' && World3D.mode !== 'inspect') return;
  if (e.target !== S.canvas) return;
  S.dragging = true;
  S.dragMoved = 0;
  S.pointerId = e.pointerId;
  S.lastX = e.clientX;
  S.lastY = e.clientY;
  try { S.canvas.setPointerCapture(e.pointerId); } catch (_) { /* 静默 */ }
}

function onPointerMove(e) {
  if (!S.dragging || e.pointerId !== S.pointerId) return;
  const dx = e.clientX - S.lastX;
  const dy = e.clientY - S.lastY;
  S.lastX = e.clientX;
  S.lastY = e.clientY;
  S.dragMoved += Math.abs(dx) + Math.abs(dy);
  S.yaw -= dx * 0.0045;
  S.pitch -= dy * 0.0045;
  S.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, S.pitch));
}

function onPointerUp(e) {
  if (!S.dragging || e.pointerId !== S.pointerId) return;
  S.dragging = false;
  S.pointerId = -1;
  // 位移很小视为点击 → 射线拾取（调查模式下不拾取，由调查面板接管）
  if (S.dragMoved < 8 && World3D.mode === 'explore') {
    pickAt(e.clientX, e.clientY);
  }
}

function pickAt(clientX, clientY) {
  const rect = S.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  // 射线前强制刷新世界矩阵：rAF 停顿（后台标签页/首帧前）时场景矩阵可能
  // 仍是单位阵，导致射线全部落空（浏览器走查发现；updateWorldMatrix 只刷新
  // 单个对象，这里统一刷新整棵树 + 相机，代价极小）
  try {
    S.scene.updateMatrixWorld();
    S.camera.updateMatrixWorld();
  } catch (_) { /* 静默 */ }
  S.raycaster.setFromCamera(ndc, S.camera);
  const hits = S.raycaster.intersectObjects(S.pickTargets, false);
  if (!hits.length) return;
  // 拾取仲裁：最近命中优先；但若最近命中是角色、其后 0.8m 内有可调查物件，
  // 则让位给物件（小满坐在桌前，她的拾取胶囊会挡住桌上的贺卡/发卡等近身道具）
  let chosen = hits[0];
  const p0 = chosen.object.userData.pick;
  if (p0 && p0.kind === 'character') {
    const alt = hits.find((h) => {
      const p = h.object.userData.pick;
      return p && p.kind === 'inspect' && h.distance - chosen.distance < 0.8;
    });
    if (alt) chosen = alt;
  }
  // 拾取仲裁（续）：遗物热点让位给传送门/返回点 —— hub/command 环境中部分遗物
  // 与门的方位角几乎重合（差 ~2°），而遗物代理球（r=0.85）离玩家更近
  // （遗物通常站在门前 ~2.2m），点门正中心会先命中遗物被截胡（走查确认：
  // hub spot-R-05/R-14 截胡 portal-l2/l4，command spot-R-08 截胡同向点位）。
  // 规则：最近命中是遗物热点（id 'spot-' 开头），且 hits 中第一个
  // portal-*/return 命中与其距离差 < 3.5m → 让位给该门。
  // 反向不可：玩家明确点遗物时门绝不让位。门与遗物的代理球同为 r=0.85 且
  // 几何上几乎前后重叠（点遗物正中心的射线也会蹭到门球），仅凭命中集合
  // 无法区分「瞄门」还是「瞄遗物」——故追加准星比较：仅当射线离门球中心
  // 比离遗物球中心更近（玩家实际瞄的是门）时才让位（走查实证：点门中心
  // 距门心 ~0m/距遗物心 ~0.2m；点遗物中心则反之）。
  const p1 = chosen.object.userData.pick;
  if (p1 && p1.kind === 'hotspot' && typeof p1.id === 'string' && p1.id.startsWith('spot-')) {
    const portal = hits.find((h) => {
      const p = h.object.userData.pick;
      return p && p.kind === 'hotspot' && typeof p.id === 'string'
        && (p.id.startsWith('portal-') || p.id === 'return');
    });
    if (portal && portal.distance - chosen.distance < 3.5) {
      const cSpot = chosen.object.getWorldPosition(new THREE.Vector3());
      const cPortal = portal.object.getWorldPosition(new THREE.Vector3());
      const ray = S.raycaster.ray;
      if (ray.distanceToPoint(cPortal) < ray.distanceToPoint(cSpot)) chosen = portal;
    }
  }
  const pick = chosen.object.userData.pick;
  if (!pick) return;
  emit(pick.kind, pick.id);
}

function onKey(e, down) {
  // 调查模式：ESC 退出，其余按键忽略
  if (World3D.mode === 'inspect') {
    if (down && e.key === 'Escape') World3D.exitInspect();
    return;
  }
  if (World3D.mode !== 'explore') return;
  // 焦点在输入框时不抢按键
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    S.keys[k] = down;
    if (down) e.preventDefault();
  }
}

/* 摇杆 DOM（engine3d 创建于 canvas 父容器；样式在 main.css，由 W4 追加） */
function buildJoystick() {
  const parent = S.canvas.parentElement;
  if (!parent) return;
  const base = document.createElement('div');
  base.className = 'joystick';
  const knob = document.createElement('div');
  knob.className = 'joystick-knob';
  base.appendChild(knob);
  parent.appendChild(base);
  S.joyBase = base;
  S.joyKnob = knob;

  const setKnob = (dx, dy) => {
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  };
  setKnob(0, 0);

  base.addEventListener('touchstart', (e) => {
    if (World3D.mode !== 'explore') return;
    e.preventDefault();
    const t = e.changedTouches[0];
    S.joy.active = true;
    S.joy.id = t.identifier;
  }, { passive: false });

  base.addEventListener('touchmove', (e) => {
    if (!S.joy.active || World3D.mode !== 'explore') return;
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== S.joy.id) continue;
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = t.clientX - cx;
      let dy = t.clientY - cy;
      const max = rect.width / 2;
      const len = Math.hypot(dx, dy) || 1;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      S.joy.x = dx / max;
      S.joy.y = dy / max;
      setKnob(dx, dy);
    }
  }, { passive: false });

  const end = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier !== S.joy.id) continue;
      S.joy.active = false;
      S.joy.id = -1;
      S.joy.x = 0;
      S.joy.y = 0;
      setKnob(0, 0);
    }
  };
  base.addEventListener('touchend', end);
  base.addEventListener('touchcancel', end);
}

function bindGlobalListeners() {
  if (S.listenersBound) return;
  S.listenersBound = true;
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));
  window.addEventListener('resize', () => World3D.resize());
}

function syncJoystickVisibility() {
  if (!S.joyBase) return;
  const show = World3D.mode === 'explore' && S.isTouch;
  S.joyBase.style.display = show ? '' : 'none';
}

/* --------------------------------------------------------------------------
   每帧更新：移动 / 相机 / 广告牌朝向 / 热点动画 / 粒子 / 自动环绕
   -------------------------------------------------------------------------- */
function updateFrame() {
  const dt = Math.min(S.clock.getDelta(), 0.1);   // 切后台回来防跳变
  S.animT += dt;
  const t = S.animT;

  if (World3D.mode === 'explore' && !S.intro) {   // 入场动画期间忽略移动输入
    // 键盘 + 摇杆输入向量
    let ix = 0, iz = 0;
    if (S.keys['w'] || S.keys['arrowup']) iz -= 1;
    if (S.keys['s'] || S.keys['arrowdown']) iz += 1;
    if (S.keys['a'] || S.keys['arrowleft']) ix -= 1;
    if (S.keys['d'] || S.keys['arrowright']) ix += 1;
    ix += S.joy.x;
    iz += S.joy.y;
    const len = Math.hypot(ix, iz);
    if (len > 1) { ix /= len; iz /= len; }
    if (len > 0.01) {
      // 相机坐标系内的水平移动（yaw 决定朝向）
      const sin = Math.sin(S.yaw), cos = Math.cos(S.yaw);
      const mx = (ix * cos - iz * sin) * S.moveSpeed * dt;
      const mz = (ix * sin + iz * cos) * S.moveSpeed * dt;
      S.player.x += mx;
      S.player.z += mz;
      // 家具碰撞：圆形/矩形障碍推出（玩家半径 0.25）
      const PR = 0.25;
      for (const c of S.colliders) {
        if (typeof c.r === 'number') {
          const dx = S.player.x - c.x, dz = S.player.z - c.z;
          const d = Math.hypot(dx, dz), min = c.r + PR;
          if (d < min && d > 1e-4) {
            S.player.x = c.x + (dx / d) * min;
            S.player.z = c.z + (dz / d) * min;
          }
        } else if (Array.isArray(c.box)) {
          const [x1, z1, x2, z2] = c.box;
          const nx = Math.max(x1, Math.min(x2, S.player.x));
          const nz = Math.max(z1, Math.min(z2, S.player.z));
          const dx = S.player.x - nx, dz = S.player.z - nz;
          const d2 = dx * dx + dz * dz;
          if (d2 < PR * PR) {
            if (d2 > 1e-8) {           // 盒外：沿最近面推出
              const d = Math.sqrt(d2);
              S.player.x = nx + (dx / d) * PR;
              S.player.z = nz + (dz / d) * PR;
            } else {                    // 盒内：沿最小穿透轴推出
              const pl = S.player.x - x1, pr = x2 - S.player.x;
              const pt = S.player.z - z1, pb = z2 - S.player.z;
              const m = Math.min(pl, pr, pt, pb);
              if (m === pl) S.player.x = x1 - PR;
              else if (m === pr) S.player.x = x2 + PR;
              else if (m === pt) S.player.z = z1 - PR;
              else S.player.z = z2 + PR;
            }
          }
        }
      }
      if (S.boundsRect) {
        // 矩形边界（房间模式）：四墙夹取
        S.player.x = Math.max(S.boundsRect.x[0], Math.min(S.boundsRect.x[1], S.player.x));
        S.player.z = Math.max(S.boundsRect.z[0], Math.min(S.boundsRect.z[1], S.player.z));
      } else {
        // 圆形边界约束
        const r = Math.hypot(S.player.x, S.player.z);
        if (r > S.boundRadius) {
          S.player.x *= S.boundRadius / r;
          S.player.z *= S.boundRadius / r;
        }
      }
    }
    // 就近提示扫描（10Hz 节流）：最近且面向的可调查物件
    S.proxT += dt;
    if (S.proxT >= 0.1) {
      S.proxT = 0;
      let best = null, bestD = 2.4;
      const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw); // 视线前向
      for (const it of S.inspectables) {
        if (!it || !Array.isArray(it.pos)) continue;
        const dx = it.pos[0] - S.player.x, dz = it.pos[2] - S.player.z;
        const d = Math.hypot(dx, dz);
        if (d >= bestD || d < 1e-4) continue;
        if ((dx / d) * fx + (dz / d) * fz < 0.35) continue;  // 大致面向
        best = it; bestD = d;
      }
      const id = best ? best.id : null;
      if (id !== S.proxId) { S.proxId = id; emit('proximity', id); }
    }
  } else if (World3D.mode === 'background' && !S.reducedMotion) {
    S.yaw += AUTO_ORBIT_SPEED * dt;               // 缓慢自动环绕
  }

  // 相机位姿（入场动画：从高位后方 ease-out 归位到视高）
  if (S.inspect) {
    // 调查模式：相机围绕观察点轨道式环绕（拖拽改变 yaw/pitch，半径固定）
    const ik = S.inspect;
    const cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
    S.camera.position.set(
      ik.look.x + ik.radius * cp * Math.sin(S.yaw),
      ik.look.y + ik.radius * sp,
      ik.look.z + ik.radius * cp * Math.cos(S.yaw),
    );
    S.camera.lookAt(ik.look);
  } else if (S.intro) {
    S.intro.t += dt;
    const k = Math.min(S.intro.t / S.intro.dur, 1);
    const e = 1 - Math.pow(1 - k, 3);             // ease-out cubic
    S.camera.position.set(
      S.player.x,
      2.8 + (S.eyeHeight - 2.8) * e,
      S.player.z + 4.5 * (1 - e),
    );
    if (k >= 1) S.intro = null;
    S.camera.quaternion.setFromEuler(new THREE.Euler(S.pitch, S.yaw, 0, 'YXZ'));
  } else {
    S.camera.position.set(S.player.x, S.eyeHeight, S.player.z);
    S.camera.quaternion.setFromEuler(new THREE.Euler(S.pitch, S.yaw, 0, 'YXZ'));
  }

  // 人物全息投影：面向镜头 + 呼吸摆动 + 扫描线滚动 + 接近高亮
  for (const c of S.characters) {
    const g = c.group;
    const dx = S.camera.position.x - g.position.x;
    const dz = S.camera.position.z - g.position.z;
    g.rotation.y = Math.atan2(dx, dz);            // 整组面向镜头
    if (!S.reducedMotion) {
      g.rotation.z = Math.sin(t * 0.7 + c.phase) * 0.02;           // 呼吸摆动
      g.position.y = c.baseY + Math.sin(t * 0.9 + c.phase) * 0.03; // 整体浮动
      if (c.scan && c.scan.material.map) {
        c.scan.material.map.offset.y = (t * 0.15 + c.phase) % 1;   // 扫描线 ≈0.15/s 滚动
      }
    }
    c.disc.material.opacity = 0.18 + 0.06 * Math.sin(t * 1.6 + g.position.x);
    // 接近高亮：水平距离 < 3 时光晕 0.35→0.6、标签放大 1.1 倍（平滑过渡）
    const near = (dx * dx + dz * dz) < 9;
    const lk = Math.min(1, dt * 6);
    c.haloOpacity += ((near ? 0.6 : 0.35) - c.haloOpacity) * lk;
    c.halo.material.opacity = c.haloOpacity;
    if (c.label && c.labelBaseScale) {
      c.labelScale += ((near ? 1.1 : 1) - c.labelScale) * lk;
      c.label.scale.set(
        c.labelBaseScale.x * c.labelScale,
        c.labelBaseScale.y * c.labelScale,
        1,
      );
    }
  }

  // 定制人偶：自主动画 tick + 接近时标签放大（朝向由 tick 自主控制）
  for (const cc of S.customChars) {
    if (cc.tick) {
      try { cc.tick(t, dt, S.camera.position); } catch (_) { /* 单帧异常静默 */ }
    }
    if (cc.label && cc.labelBaseScale) {
      const dx = S.camera.position.x - cc.group.position.x;
      const dz = S.camera.position.z - cc.group.position.z;
      const near = (dx * dx + dz * dz) < 9;
      const lk = Math.min(1, dt * 6);
      cc.labelScale += ((near ? 1.1 : 1) - cc.labelScale) * lk;
      cc.label.scale.set(
        cc.labelBaseScale.x * cc.labelScale,
        cc.labelBaseScale.y * cc.labelScale,
        1,
      );
    }
  }

  // 房间动画（烛光闪烁 / 窗帘摆动 / 屏幕内容等）
  if (S.roomTick) {
    try { S.roomTick(t, dt); } catch (_) { /* 单帧异常静默 */ }
  }

  // 热点：呼吸浮动 + 旋转
  const breath = S.reducedMotion ? 0.25 : 1;      // 减弱动效
  for (const entry of S.hotspots.values()) {
    entry.group.position.y = entry.baseY + Math.sin(t * 1.4 + entry.phase) * 0.08 * breath;
    entry.core.rotation.y = t * 0.9 + entry.phase;
    entry.core.rotation.x = Math.sin(t * 0.7 + entry.phase) * 0.2;
    entry.ring.rotation.y = t * 0.5 + entry.phase;
    entry.ring.rotation.x = Math.PI / 3 + Math.sin(t * 0.6 + entry.phase) * 0.15;
    const pulse = 1 + Math.sin(t * 2 + entry.phase) * 0.08 * breath;
    entry.core.scale.setScalar((entry.state === 'locked' ? 0.85 : pulse) * (entry.baseScale || 1));
  }

  updateParticles(dt, t);
}

function renderLoop() {
  S.rafId = requestAnimationFrame(renderLoop);
  if (World3D.mode === 'off') return;             // off：暂停渲染省电
  try {
    updateFrame();
    S.renderer.render(S.scene, S.camera);
    if (!S.fadedIn) {
      // 场景切换淡入：首次成功 render 后恢复不透明
      S.fadedIn = true;
      requestAnimationFrame(() => {
        try { S.canvas.style.opacity = '1'; } catch (_) { /* 静默 */ }
      });
    }
  } catch (_) { /* 单帧异常静默，保证循环不中断 */ }
}

/* --------------------------------------------------------------------------
   环境配置解析：默认动态 import environments.js（W3），可被 cfgOverride 覆盖
   -------------------------------------------------------------------------- */
async function resolveEnvConfig(envId, cfgOverride) {
  if (cfgOverride) return cfgOverride;
  const mod = await import('./environments.js');
  // 剧情上下文解析（第三波）：environments.js 可导出 resolveEnvVariant(envId, ctx)，
  // 按游戏状态（flags/证据/变量）返回阶段变体配置——灯光/雾/粒子氛围随剧情
  // 推进变化、人物按剧情条件出现。ctx 由 setContextProvider 注入；未注入或
  // 未导出时退化为静态 ENVIRONMENTS[envId]（Node 测试零影响）。
  // 注意：模块已有同名近似导出 resolveEnv(game)（场景→环境 id），勿混用。
  if (typeof mod.resolveEnvVariant === 'function') {
    try {
      const ctx = typeof S.contextProvider === 'function' ? S.contextProvider() : null;
      const cfg = mod.resolveEnvVariant(envId, ctx);
      if (cfg) return cfg;
    } catch (_) { /* 解析失败静默回退静态配置 */ }
  }
  const cfg = mod.ENVIRONMENTS && mod.ENVIRONMENTS[envId];
  if (!cfg) throw new Error(`未知环境: ${envId}`);
  return cfg;
}

/* --------------------------------------------------------------------------
   导出契约：World3D
   -------------------------------------------------------------------------- */
export const World3D = {
  ok: false,
  current: null,
  mode: 'off',
  loading: false,           // load() 进行标记：动态热点注入方需等待它清零

  /** 幂等初始化；WebGL 不可用时 ok=false 静默降级（不抛错） */
  init(canvas) {
    if (S.inited) return World3D.ok;
    S.inited = true;
    try {
      if (!canvas) throw new Error('缺少 canvas');
      S.canvas = canvas;
      S.reducedMotion = !!(window.matchMedia
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      S.isTouch = !!(window.matchMedia
        && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;

      S.renderer = new THREE.WebGLRenderer({
        canvas, antialias: true, alpha: false, powerPreference: 'default',
      });
      S.renderer.outputColorSpace = THREE.SRGBColorSpace;

      S.scene = new THREE.Scene();
      S.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 60);
      S.player = new THREE.Vector3(0, 0, 4);
      S.clock = new THREE.Clock();
      S.raycaster = new THREE.Raycaster();
      S.raycaster.far = 30;

      // 上下文丢失：静默停止渲染，等待系统恢复
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);

      buildJoystick();
      bindGlobalListeners();
      World3D.resize();
      World3D.mode = 'background';
      World3D.ok = true;
      renderLoop();
    } catch (err) {
      // 静默降级：经典模式与现状完全一致
      World3D.ok = false;
      World3D.mode = 'off';
      try { if (S.renderer) S.renderer.dispose(); } catch (_) { /* 静默 */ }
      S.renderer = null;
    }
    return World3D.ok;
  },

  /**
   * 重建世界（dispose 旧场景全部几何体/材质/纹理）
   * @param {string} envId      环境 id（写入 World3D.current）
   * @param {object} [cfgOverride] 可选：直接传入环境配置（world3d 动态注入热点用）
   */
  async load(envId, cfgOverride) {
    if (!World3D.ok) return false;
    // 加载进行标记：explore-bridge.attach 在注入动态热点前会等待它清零，
    // 否则热点会注进旧世界并被本次 load 的 dispose 抹掉（浏览器走查发现）
    World3D.loading = true;
    // 场景切换淡入：先压暗画布，首次成功 render 后恢复
    try {
      S.canvas.style.transition = 'opacity .6s ease';
      S.canvas.style.opacity = '0';
    } catch (_) { /* 静默 */ }
    S.fadedIn = false;
    try {
      const cfg = await resolveEnvConfig(envId, cfgOverride);
      disposeWorld();
      S.world = new THREE.Group();
      S.scene.add(S.world);

      // 出生点与行走边界（房间模式用矩形边界 + 房内出生点）
      if (Array.isArray(cfg.spawn)) S.spawnPos = [cfg.spawn[0] || 0, cfg.spawn[2] || 0];
      if (cfg.bounds && Array.isArray(cfg.bounds.x) && Array.isArray(cfg.bounds.z)) {
        S.boundsRect = { x: cfg.bounds.x.slice(), z: cfg.bounds.z.slice() };
      }

      if (cfg.room) {
        // 房间模式：rooms/<id>.js 自建墙体/地板/窗/灯光，替代背景圆柱+圆盘地
        try {
          const roomMod = await import(`./rooms/${cfg.room}.js`);
          if (roomMod && typeof roomMod.buildRoom === 'function') {
            // registerPick：房间注册可调查物件的拾取网格（kind='inspect'）
            const registerPick = (mesh, id) => {
              if (!mesh || !mesh.isMesh || !id) return;
              mesh.userData.pick = { kind: 'inspect', id };
              S.pickTargets.push(mesh);
            };
            const r = roomMod.buildRoom(THREE, S.world, (res) => track(res), { cfg, registerPick });
            if (r) {
              if (typeof r.tick === 'function') S.roomTick = r.tick;
              if (typeof r.setState === 'function') S.roomSetState = r.setState;
              if (Array.isArray(r.colliders)) S.colliders = r.colliders;
              if (Array.isArray(r.inspectables)) S.inspectables = r.inspectables;
            }
          }
        } catch (_) { /* 房间构建失败：保留基础氛围降级 */ }
        buildAtmosphere(cfg);
        buildParticles(cfg.particles);
      } else {
        buildBackdrop(cfg);
        buildFloor(cfg);
        buildAtmosphere(cfg);
        buildParticles(cfg.particles);

        // 低多边形道具几何体（props 描述符）：缺失或构建失败静默跳过
        try {
          const propsIdx = await import('./props/index.js');
          const desc = propsIdx.PROPS_BY_ENV && propsIdx.PROPS_BY_ENV[envId];
          if (Array.isArray(desc) && desc.length) {
            const builder = await import('./props/builder.js');
            if (typeof builder.buildProps === 'function') {
              builder.buildProps(S.world, desc, (r) => track(r));
            }
          }
        } catch (_) { /* props 静默降级 */ }
      }

      for (const ch of (cfg.characters || [])) {
        try {
          if (ch.builder) await buildCustomCharacter(ch);
          else buildCharacter(ch);
        } catch (_) { /* 单个人物失败不阻塞 */ }
      }
      for (const hs of (cfg.hotspots || [])) {
        try { buildHotspot(hs); } catch (_) { /* 单个热点失败不阻塞 */ }
      }

      // 回到出生点，朝向前方（-z）
      const sp = S.spawnPos || [0, 4];
      S.player.set(sp[0], 0, sp[1]);
      S.yaw = 0;
      S.pitch = 0;
      // 相机入场动画（prefers-reduced-motion 直接跳过）
      S.intro = S.reducedMotion ? null : { t: 0, dur: 1.4 };
      World3D.current = envId;
      World3D.loading = false;
      return true;
    } catch (err) {
      World3D.loading = false;
      return false;
    }
  },

  /** 'explore' 可操控 | 'background' 缓慢自动环绕 | 'off' 停渲染 */
  setMode(mode) {
    if (!['explore', 'background', 'off'].includes(mode)) return;
    // 进入探索模式时复位视角：background 的自动环绕会累积 yaw，
    // 不复位的话玩家切入探索可能面对墙壁/道具（浏览器走查发现）
    if (mode === 'explore' && S.player) {
      const sp = S.spawnPos || [0, 4];
      S.player.set(sp[0], 0, sp[1]);
      S.yaw = 0;
      S.pitch = 0;
      if (S.clock) S.clock.getDelta(); // 清掉模式切换期间的累计 dt
    }
    World3D.mode = mode;
    syncJoystickVisibility();
  },

  /** 事件订阅：'hotspot'(id) / 'character'(charId) */
  on(event, cb) {
    if (S.listeners[event] && typeof cb === 'function') {
      S.listeners[event].push(cb);
    }
  },

  /** 调试：输入/拾取链路状态快照（自动化验收用，只读） */
  debugState() {
    return {
      mode: World3D.mode,
      current: World3D.current,
      loading: World3D.loading,
      dragging: S.dragging,
      pointerId: S.pointerId,
      dragMoved: S.dragMoved,
      pickTargets: S.pickTargets.length,
      hotspots: S.hotspots.size,
      canvasInDom: !!(S.canvas && S.canvas.isConnected),
      intro: !!S.intro,
      player: S.player ? { x: +S.player.x.toFixed(2), z: +S.player.z.toFixed(2), yaw: +S.yaw.toFixed(2), pitch: +S.pitch.toFixed(2) } : null,
    };
  },

  /** 调试：返回可调查物件在屏幕上的 CSS 像素坐标（自动化验收用） */
  debugInspectables() {
    if (!World3D.ok || !S.camera) return [];
    const rect = S.canvas.getBoundingClientRect();
    const v = new THREE.Vector3();
    return S.inspectables.map((it) => {
      v.set(it.pos[0], it.pos[1], it.pos[2]).project(S.camera);
      return {
        id: it.id,
        x: Math.round(rect.left + (v.x * 0.5 + 0.5) * rect.width),
        y: Math.round(rect.top + (-v.y * 0.5 + 0.5) * rect.height),
        behind: v.z > 1,
      };
    });
  },

  /** 调试：返回热点在屏幕上的 CSS 像素坐标（自动化验收用） */
  debugHotspots() {
    if (!World3D.ok || !S.camera) return [];
    const rect = S.canvas.getBoundingClientRect();
    const v = new THREE.Vector3();
    const out = [];
    for (const [id, entry] of S.hotspots) {
      entry.group.getWorldPosition(v);
      v.project(S.camera);
      out.push({
        id,
        x: Math.round(rect.left + (v.x * 0.5 + 0.5) * rect.width),
        y: Math.round(rect.top + (-v.y * 0.5 + 0.5) * rect.height),
        behind: v.z > 1,
        state: entry.state,
      });
    }
    return out;
  },

  /** 注入剧情上下文提供者：() => 游戏状态快照（flags/evidence/vars/scene），
      供 environments.resolveEnv 解析阶段变体；传 null 清除（回退静态配置） */
  setContextProvider(fn) {
    S.contextProvider = typeof fn === 'function' ? fn : null;
  },

  /**
   * 进入调查模式：相机环绕观察点（拖拽旋转/ESC 或 exitInspect 退出）
   * @param {object} f { pos:[x,y,z] 相机大致方位, look:[x,y,z] 观察点, radius?:number }
   */
  inspectFocus(f) {
    if (!World3D.ok || !f || !Array.isArray(f.look)) return false;
    const look = new THREE.Vector3(f.look[0], f.look[1], f.look[2]);
    // 半径：优先显式给定，否则取 pos 与 look 的距离（夹取 0.35~2.2）
    let radius = typeof f.radius === 'number' ? f.radius : 0;
    if (!radius && Array.isArray(f.pos)) {
      radius = Math.hypot(f.pos[0] - look.x, f.pos[1] - look.y, f.pos[2] - look.z);
    }
    radius = Math.max(0.35, Math.min(2.2, radius || 0.9));
    // 初始轨道角：由 pos → look 方向反推
    if (Array.isArray(f.pos)) {
      const dx = f.pos[0] - look.x, dy = f.pos[1] - look.y, dz = f.pos[2] - look.z;
      const len = Math.hypot(dx, dy, dz) || 1;
      S.yaw = Math.atan2(dx, dz);
      S.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, Math.asin(dy / len)));
    }
    S.inspect = { look, radius, savedPlayer: S.player.clone() };
    S.proxId = null;
    World3D.mode = 'inspect';
    return true;
  },

  /** 退出调查模式：恢复 explore 与玩家位姿 */
  exitInspect() {
    if (!S.inspect) return;
    S.player.copy(S.inspect.savedPlayer);
    S.inspect = null;
    S.pitch = 0;
    World3D.mode = 'explore';
    S.proxId = undefined;                    // 触发一次就近重扫
  },

  /** 驱动房间状态机（rooms/<id>.js 返回的 setState）；无房间时静默 */
  roomSetState(name) {
    if (typeof S.roomSetState === 'function') {
      try { S.roomSetState(name); } catch (_) { /* 静默 */ }
    }
  },

  /** 当前就近提示的可调查物件 id（无则 null） */
  get proxTarget() { return S.proxId ?? null; },

  /** 房间注册的可调查物件清单（id/prompt/pos/focus），供调查 UI 对齐相机焦点 */
  getInspectables() { return S.inspectables.slice(); },

  /** 设置热点状态：'active' 紫 | 'locked' 灰 | 'done' 琥珀 */
  setHotspotState(id, state) {
    const entry = S.hotspots.get(id);
    if (entry) applyHotspotState(entry, state);
  },

  /** 追加动态热点（叠加在当前环境上，随下次 load 清除）—— 供 world3d 注入用 */
  addHotspot(hs) {
    if (!World3D.ok || !S.world || !hs || !hs.id) return;
    if (S.hotspots.has(hs.id)) return;
    try { buildHotspot(hs); } catch (_) { /* 静默 */ }
  },

  /** 窗口变化：处理 DPR（上限 2） */
  resize() {
    if (!S.renderer || !S.camera || !S.canvas) return;
    try {
      const w = S.canvas.clientWidth || window.innerWidth || 1;
      const h = S.canvas.clientHeight || window.innerHeight || 1;
      S.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      S.renderer.setSize(w, h, false);
      S.camera.aspect = w / h;
      S.camera.updateProjectionMatrix();
    } catch (_) { /* 静默 */ }
  },
};

/* 内部事件派发 */
function emit(event, id) {
  for (const cb of S.listeners[event] || []) {
    try { cb(id); } catch (_) { /* 监听器异常不影响引擎 */ }
  }
}
