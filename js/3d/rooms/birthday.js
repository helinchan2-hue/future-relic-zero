// ============================================================
// rooms/birthday.js — 小满生日房 · 真实 3D 房间构建器（重构版）
// 角色标签：3D环境美术_生日房
//
// 契约（engine3d.js 房间模式，冻结勿改）：
//   buildRoom(THREE, world, track, { cfg, registerPick })
//     world：房间内容全部 add 进该 Group
//     track(res)：注册 Geometry / Material / Texture，统一 dispose
//     registerPick(mesh, id)：把某个 Mesh 注册为可点击的调查物件
//   返回 { tick(t, dt), setState(name), colliders, inspectables }
//     ※ 引擎实际以 tick(t, dt) 调用（t=累计秒），本文件以此为
//
// 冻结坐标（XIAOMAN_ROOM_REDESIGN.md，与 chars/xiaoman.js 共用）：
//   房间净 x∈[-2.25,2.25]（4.5m）、z∈[-2.75,2.75]（5.5m）、高 2.8m
//   门：前墙 z=+2.75 的 x≈1.6；玩家出生 (0.9,0,2.2) 朝 -z
//   生日桌：中心 (-0.15, 桌面≈0.78, -0.95)，1.9×0.95m
//   小满椅 (-0.6,0,-0.05) 面朝 -z；爸爸空椅 (-0.15,0,-1.85) 微斜
//   窗：左墙 x=-2.25，开洞 z∈[-1.5,0.5]、y∈[0.85,2.2]
//   书架：右墙 x≈+2.0、z∈[-1.6,-0.2]；墙面记忆区：后墙 z=-2.75
//   地面床边区：前部入口附近 z∈[1.2,2.4] 左半区
//
// 叙事基调：八岁生日当晚，爸爸说会回来，没有回来。
//   暖琥珀生活层 × 窗外雨夜冷紫层；一根快燃尽的蜡烛；空椅子。
// 预算：三角形 ≤80k；canvas 纹理 ≤512（窗外夜景 1024×512 例外）。
// 灯光：PointLight ≤6 + 引擎环境光；禁止 Bloom/后期；假阴影 AO。
// ============================================================

export function buildRoom(THREE, world, track, { cfg, registerPick }) {
  const anims = [];               // tick 动画回调集合
  const PI = Math.PI;
  const T = 0.78;                 // 生日桌桌面高度基准（冻结）

  // ----------------------------------------------------------
  // 基础工具
  // ----------------------------------------------------------

  // 确定性伪随机（夜景窗灯/木纹等，避免每次刷新布局跳动）
  let _seed = 20260729;
  function rnd() {
    _seed = (_seed * 16807) % 2147483647;
    return (_seed - 1) / 2147483646;
  }

  // canvas 程序化纹理（≤512，夜景 1024×512），统一 track + sRGB
  function canvasTex(w, h, draw, repX, repY) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const tex = track(new THREE.CanvasTexture(c));
    tex.colorSpace = THREE.SRGBColorSpace;
    if (repX || repY) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repX || 1, repY || 1);
    }
    return tex;
  }

  // 材质 / 几何快捷构建（全部经 track）
  function std(p) { return track(new THREE.MeshStandardMaterial(p)); }
  function basic(p) { return track(new THREE.MeshBasicMaterial(p)); }
  function geoBox(w, h, d) { return track(new THREE.BoxGeometry(w, h, d)); }
  function geoCyl(rt, rb, h, seg, open) {
    return track(new THREE.CylinderGeometry(rt, rb, h, seg || 20, 1, !!open));
  }
  function geoSph(r, ws, hs) { return track(new THREE.SphereGeometry(r, ws || 14, hs || 10)); }

  // 放置 Mesh 快捷函数
  function put(geo, mat, x, y, z, rx, ry, rz, parent) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    (parent || world).add(m);
    return m;
  }

  // 五角星 Shape（挤出小厚度），多尺寸复用同一几何 + 缩放
  function starGeo() {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 1 : 0.45;
      const a = (i / 10) * PI * 2 - PI / 2;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
    }
    s.closePath();
    return track(new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false }));
  }
  const GEO_STAR = starGeo();   // 单位五角星（半径 1，厚 0.25），用 scale 控制尺寸

  // canvas 上画五角星的辅助（儿童画/贴纸/地毯共用）
  function drawStar2D(g, cx, cy, r, col) {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45, a = (i / 10) * PI * 2 - PI / 2;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill();
  }

  // 儿童画（蜡笔质感）绘制工具：纸底 + 抖线 + 抖字
  function crayonPaper(g, w, h, tint) {
    g.fillStyle = tint || '#f5edd6'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(180,160,120,0.4)'; g.lineWidth = 1;
    g.strokeRect(3, 3, w - 6, h - 6);
  }
  function crayonLine(g, pts, col, lw) {
    g.strokeStyle = col; g.lineWidth = lw || 5; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++)
      g.lineTo(pts[i][0] + (rnd() - 0.5) * 3, pts[i][1] + (rnd() - 0.5) * 3);
    g.stroke();
  }
  function crayonText(g, txt, x, y, size, col) {
    g.fillStyle = col; g.font = `bold ${size}px sans-serif`;
    g.save(); g.translate(x, y); g.rotate((rnd() - 0.5) * 0.08); g.fillText(txt, 0, 0); g.restore();
  }

  // ----------------------------------------------------------
  // 程序化纹理绘制
  // ----------------------------------------------------------

  // 墙纸：浅暖灰底 + 小圆点图案（重复平铺）
  const texWall = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#d9d2c4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9c0ac';
    for (let y = 8; y < h; y += 16)
      for (let x = (y % 32 === 8 ? 8 : 16); x < w; x += 16)
        { g.beginPath(); g.arc(x, y, 1.7, 0, PI * 2); g.fill(); }
    // 细微做旧斑
    g.fillStyle = 'rgba(160,148,128,0.10)';
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 8 + rnd() * 14, 0, PI * 2); g.fill(); }
  }, 5, 3);

  // 木地板：拼缝 + 板与板色差 + 木纹丝
  const texWood = canvasTex(512, 512, (g, w, h) => {
    const rows = 6, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const base = 92 + rnd() * 28;                    // 每块板明度微差
      g.fillStyle = `rgb(${base + 40},${base - 6},${base - 40})`;
      g.fillRect(0, r * rh, w, rh);
      g.strokeStyle = 'rgba(58,36,18,0.25)'; g.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        g.beginPath();
        const yy = r * rh + rnd() * rh;
        g.moveTo(0, yy);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, yy + Math.sin(x * 0.02 + r) * 2.5);
        g.stroke();
      }
      g.fillStyle = 'rgba(38,22,10,0.55)';             // 板缝 + 错缝竖线
      g.fillRect(0, r * rh, w, 2);
      g.fillRect(((r * 197) % w), r * rh, 2, rh);
    }
  }, 2, 3);

  // 桌面木纹：顺纹 + 拼缝 + 使用痕迹（圆杯印 / 浅划痕）
  const texTable = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#7a5636'; g.fillRect(0, 0, w, h);
    for (let p = 0; p < 3; p++) {                       // 三块拼板（横向拼缝）
      const py = (h / 3) * p;
      const base = 108 + rnd() * 18;
      g.fillStyle = `rgb(${base + 18},${base - 18},${base - 52})`;
      g.fillRect(0, py, w, h / 3);
      g.strokeStyle = 'rgba(50,30,14,0.3)'; g.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        g.beginPath();
        const yy = py + rnd() * (h / 3);
        g.moveTo(0, yy);
        for (let x = 0; x <= w; x += 40) g.lineTo(x, yy + Math.sin(x * 0.03 + p * 2) * 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,24,10,0.6)';
      g.fillRect(0, py, w, 2);
    }
    // 使用痕迹：两个淡淡杯印 + 几条细划痕
    g.strokeStyle = 'rgba(45,26,12,0.28)'; g.lineWidth = 3;
    g.beginPath(); g.arc(w * 0.3, h * 0.35, 22, 0, PI * 2); g.stroke();
    g.beginPath(); g.arc(w * 0.72, h * 0.62, 18, 0, PI * 2); g.stroke();
    g.strokeStyle = 'rgba(35,20,9,0.22)'; g.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const x0 = rnd() * w, y0 = rnd() * h;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 30 + rnd() * 60, y0 + (rnd() - 0.5) * 10); g.stroke();
    }
  });

  // 桌布一角：奶油底 + 小星星（用于桌角垂下的那块布）
  const texCloth = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#efe2c6'; g.fillRect(0, 0, w, h);
    for (let y = 24; y < h; y += 52)
      for (let x = (y % 104 === 24 ? 24 : 50); x < w; x += 52)
        drawStar2D(g, x, y, 7, '#cfa04c');
    g.fillStyle = '#c4ad80';
    for (let y = 12; y < h; y += 26)
      for (let x = 12; x < w; x += 26) { g.beginPath(); g.arc(x, y, 1.4, 0, PI * 2); g.fill(); }
    // 布边缝线
    g.strokeStyle = 'rgba(150,120,70,0.6)'; g.lineWidth = 2;
    g.setLineDash([6, 4]); g.strokeRect(8, 8, w - 16, h - 16); g.setLineDash([]);
  });

  // 玻璃雨滴流痕（透明底：竖向水痕 + 圆滴）
  const texRain = canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // 竖向水痕（上细下粗，微弯）
    for (let i = 0; i < 46; i++) {
      const x0 = rnd() * w, y0 = rnd() * h * 0.4, len = 60 + rnd() * (h - y0 - 40);
      const grad = g.createLinearGradient(x0, y0, x0, y0 + len);
      grad.addColorStop(0, 'rgba(200,220,245,0)');
      grad.addColorStop(0.3, 'rgba(200,220,245,0.34)');
      grad.addColorStop(1, 'rgba(190,210,240,0.10)');
      g.strokeStyle = grad; g.lineWidth = 1 + rnd() * 1.8;
      g.beginPath(); g.moveTo(x0, y0);
      g.bezierCurveTo(x0 + (rnd() - 0.5) * 14, y0 + len * 0.4, x0 + (rnd() - 0.5) * 14, y0 + len * 0.7, x0 + (rnd() - 0.5) * 8, y0 + len);
      g.stroke();
    }
    // 圆滴（亮点 + 下拖小尾）
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 2.6;
      g.fillStyle = 'rgba(215,232,250,0.5)';
      g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.65)';
      g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, PI * 2); g.fill();
      if (rnd() < 0.4) {
        g.strokeStyle = 'rgba(200,220,245,0.3)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y + r); g.lineTo(x + (rnd() - 0.5) * 3, y + r + 8 + rnd() * 16); g.stroke();
      }
    }
  });

  // 窗外远景：澜城雨夜天空（1024×512 例外尺寸）：深蓝紫 + 云底城市辉光 + 疏星
  const texSky = canvasTex(1024, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0d0a1e');
    sky.addColorStop(0.55, '#1d1438');
    sky.addColorStop(0.85, '#33245c');
    sky.addColorStop(1, '#4a3372');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // 疏星（被云滤过，暗淡）
    g.fillStyle = 'rgba(225,218,250,0.7)';
    for (let i = 0; i < 60; i++) {
      g.globalAlpha = 0.2 + rnd() * 0.6;
      g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.4, rnd() * 1.2 + 0.3, 0, PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    // 雨云底被城市灯火染亮的暖紫辉光
    const glow = g.createLinearGradient(0, h * 0.5, 0, h);
    glow.addColorStop(0, 'rgba(150,100,190,0)');
    glow.addColorStop(1, 'rgba(170,110,180,0.28)');
    g.fillStyle = glow; g.fillRect(0, h * 0.5, w, h * 0.5);
    // 雨幕斜丝（极淡）
    g.strokeStyle = 'rgba(170,190,230,0.05)'; g.lineWidth = 1;
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = rnd() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 26); g.stroke();
    }
  });

  // 远楼剪影层（透明底，浅紫灰楼群 + 疏窗灯）
  const texFar = canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let x = 0;
    while (x < w) {
      const bw = 30 + rnd() * 46, bh = h * 0.3 + rnd() * h * 0.34, by = h - bh;
      g.fillStyle = '#2b2148';
      g.fillRect(x, by, bw, bh);
      // 顶部小天线/水箱
      if (rnd() < 0.4) { g.fillRect(x + bw * 0.4, by - 8, 3, 8); }
      // 疏窗灯
      const cols = Math.floor(bw / 12), rowsN = Math.floor(bh / 16);
      for (let cx = 0; cx < cols; cx++)
        for (let cy = 0; cy < rowsN; cy++)
          if (rnd() < 0.16) {
            g.fillStyle = rnd() < 0.7 ? 'rgba(255,205,130,0.75)' : 'rgba(160,150,225,0.7)';
            g.fillRect(x + 3 + cx * 12, by + 5 + cy * 16, 4, 6);
          }
      x += bw + 3 + rnd() * 10;
    }
  });

  // 那栋会消失的楼（独立平面：较高塔楼，窗灯较密，顶部一盏红灯）
  const texBld = canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#1c1533';
    g.fillRect(10, 8, w - 20, h - 8);
    g.fillRect(w / 2 - 2, 0, 4, 10);                     // 天线
    g.fillStyle = '#e05050';                             // 顶部航空障碍灯
    g.beginPath(); g.arc(w / 2, 4, 3, 0, PI * 2); g.fill();
    const cols = 6, rowsN = 13;
    for (let cx = 0; cx < cols; cx++)
      for (let cy = 0; cy < rowsN; cy++)
        if (rnd() < 0.42) {
          g.fillStyle = rnd() < 0.75 ? 'rgba(255,205,120,0.9)' : 'rgba(170,160,235,0.85)';
          g.fillRect(16 + cx * 17, 16 + cy * 18, 8, 10);
        }
  });

  // 近楼剪影层（透明底，更深色 + 稍密窗灯）
  const texNear = canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let x = -8;
    while (x < w) {
      const bw = 48 + rnd() * 66, bh = h * 0.36 + rnd() * h * 0.4, by = h - bh;
      g.fillStyle = '#120d24';
      g.fillRect(x, by, bw, bh);
      const cols = Math.floor(bw / 14), rowsN = Math.floor(bh / 17);
      for (let cx = 0; cx < cols; cx++)
        for (let cy = 0; cy < rowsN; cy++)
          if (rnd() < 0.3) {
            g.fillStyle = rnd() < 0.72 ? 'rgba(255,200,115,0.95)' : 'rgba(165,155,230,0.9)';
            g.fillRect(x + 4 + cx * 14, by + 6 + cy * 17, 5, 7);
          }
      x += bw + 8 + rnd() * 20;
    }
  });

  // 交通灯光带（暖色横向渐变条，两端透明，扫过窗面用）
  const texBand = canvasTex(256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(255,170,80,0)');
    grad.addColorStop(0.35, 'rgba(255,180,90,0.55)');
    grad.addColorStop(0.5, 'rgba(255,215,150,0.8)');
    grad.addColorStop(0.65, 'rgba(255,150,70,0.5)');
    grad.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    // 带内几粒车灯亮点
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(255,235,200,0.9)';
      g.beginPath(); g.arc(w * (0.3 + rnd() * 0.4), h * (0.3 + rnd() * 0.4), 2 + rnd() * 2, 0, PI * 2); g.fill();
    }
  });

  // 玻璃内侧暖光反射（微弱暖渐变叠加面）
  const texGlassGlow = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, 'rgba(255,190,120,0.5)');
    grad.addColorStop(0.5, 'rgba(255,180,110,0.14)');
    grad.addColorStop(1, 'rgba(255,180,110,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });

  // 窗边地面冷色光斑（径向蓝紫渐变，贴地）
  const texColdSpot = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rg = g.createRadialGradient(128, 128, 8, 128, 128, 124);
    rg.addColorStop(0, 'rgba(130,150,215,0.5)');
    rg.addColorStop(0.55, 'rgba(120,140,205,0.22)');
    rg.addColorStop(1, 'rgba(110,130,200,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });

  // 蛋糕插牌：「小满生日快乐」
  const texCakeCard = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#f7efdc'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c98a5a'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#b05a70'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center';
    g.fillText('小满生日快乐', w / 2, h / 2 + 4);
    g.font = '18px sans-serif'; g.fillStyle = '#8a6a8a';
    g.fillText('· 8 岁 ·', w / 2, h / 2 + 34);
    drawStar2D(g, 26, 26, 9, '#d8a24a'); drawStar2D(g, w - 26, 26, 9, '#d8a24a');
    g.textAlign = 'left';
  });

  // 平板屏幕 · 待机：未接通视频通话「正在呼叫 爸爸…」
  const texCall = canvasTex(512, 384, (g, w, h) => {
    g.fillStyle = '#141020'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1e1830'; g.fillRect(0, 0, w, 36);
    g.fillStyle = '#cfc4e8'; g.font = '17px sans-serif';
    g.fillText('视频通话', 18, 24);
    g.fillStyle = '#8f84b8'; g.textAlign = 'right'; g.fillText('信号弱', w - 16, 24); g.textAlign = 'left';
    // 中央头像占位轮廓（未接通：只有虚线圈 + 人形剪影）
    g.strokeStyle = 'rgba(180,170,215,0.5)'; g.lineWidth = 3; g.setLineDash([10, 8]);
    g.beginPath(); g.arc(w / 2, 150, 62, 0, PI * 2); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#2c2344';
    g.beginPath(); g.arc(w / 2, 138, 26, 0, PI * 2); g.fill();               // 头
    g.beginPath(); g.arc(w / 2, 196, 34, PI, 0); g.fill();                   // 肩
    // 呼叫文案 + 三个等待点
    g.fillStyle = '#d8cfee'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    g.fillText('正在呼叫 爸爸…', w / 2, 258);
    g.fillStyle = '#8f84b8'; g.font = '16px sans-serif';
    g.fillText('对方暂时无人接听', w / 2, 286);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = 'rgba(200,190,230,0.8)';
      g.beginPath(); g.arc(w / 2 - 18 + i * 18, 312, 4, 0, PI * 2); g.fill();
    }
    g.textAlign = 'left';
    // 底部按钮栏
    g.fillStyle = '#1e1830'; g.fillRect(0, h - 44, w, 44);
    const btns = ['#4a3f6b', '#4a3f6b', '#e0497a', '#4a3f6b'];
    for (let i = 0; i < 4; i++) {
      g.fillStyle = btns[i];
      g.beginPath(); g.arc(w * (0.25 + i * 0.17), h - 22, 13, 0, PI * 2); g.fill();
    }
  });

  // 平板屏幕 · 信号干扰雪花 ×3 帧（voiced 态循环播放）
  function drawSnow(g, w, h) {
    g.fillStyle = '#0c0a12'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = Math.floor(rnd() * 200) + 30;
      g.fillStyle = `rgba(${v},${v},${v + 12},${0.5 + rnd() * 0.5})`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 4, 2 + rnd() * 3);
    }
    // 水平撕裂亮带
    for (let i = 0; i < 3; i++) {
      const y = rnd() * h;
      g.fillStyle = 'rgba(200,200,220,0.25)';
      g.fillRect(0, y, w, 2 + rnd() * 4);
    }
  }
  const texSnow1 = canvasTex(256, 192, drawSnow);
  const texSnow2 = canvasTex(256, 192, drawSnow);
  const texSnow3 = canvasTex(256, 192, drawSnow);
  // 闪断黑帧（voiced 切换瞬间用）
  const texDark = canvasTex(64, 48, (g, w, h) => {
    g.fillStyle = '#050408'; g.fillRect(0, 0, w, h);
  });

  // 相框照片 · 正常：一家三口剪影（暖黄傍晚背景）
  function drawPhotoBase(g, w, h) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#e8cf9a'); sky.addColorStop(1, '#d8b878');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,90,50,0.35)'; g.fillRect(0, h - 14, w, 14);   // 地面
    g.fillStyle = '#7a5a3a';
    g.beginPath(); g.arc(66, 46, 9, 0, PI * 2); g.fill(); g.fillRect(59, 53, 14, 28);   // 妈妈
    g.beginPath(); g.arc(92, 56, 7, 0, PI * 2); g.fill(); g.fillRect(86, 61, 11, 20);   // 小满
  }
  const texPhotoOK = canvasTex(128, 96, (g, w, h) => {
    drawPhotoBase(g, w, h);
    g.fillStyle = '#7a5a3a';
    g.beginPath(); g.arc(36, 40, 11, 0, PI * 2); g.fill(); g.fillRect(28, 48, 17, 33);  // 爸爸
  });
  // 相框照片 · voiced：爸爸位置变为数据缺失噪点块
  const texPhotoNoise = canvasTex(128, 96, (g, w, h) => {
    drawPhotoBase(g, w, h);
    // 人形区域被撕成噪点方块 + 扫描线
    for (let i = 0; i < 120; i++) {
      const v = Math.floor(rnd() * 120) + 60;
      g.fillStyle = `rgba(${v},${v - 8},${v + 20},${0.6 + rnd() * 0.4})`;
      g.fillRect(22 + rnd() * 30, 26 + rnd() * 56, 2 + rnd() * 6, 2 + rnd() * 4);
    }
    g.fillStyle = 'rgba(40,30,60,0.5)';
    for (let y = 26; y < 84; y += 6) g.fillRect(20, y, 34, 1);
    g.strokeStyle = 'rgba(224,73,122,0.7)'; g.lineWidth = 1;             // 缺失标记框
    g.setLineDash([4, 3]); g.strokeRect(20, 25, 35, 60); g.setLineDash([]);
  });

  // 手绘大地图：儿童画风大陆 + 红星标注「爸爸工作的地方」
  const texMap = canvasTex(512, 384, (g, w, h) => {
    // 海（蜡笔蓝底 + 波浪）
    g.fillStyle = '#bcd4e8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,140,190,0.5)'; g.lineWidth = 3;
    for (let y = 30; y < h; y += 42)
      for (let x = 10; x < w; x += 60) {
        g.beginPath(); g.arc(x, y, 12, PI * 0.15, PI * 0.85); g.stroke();
      }
    // 大陆块（蜡笔色自由形）
    const land = (cx, cy, r, col) => {
      g.fillStyle = col; g.beginPath();
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * PI * 2, rr = r * (0.75 + rnd() * 0.4);
        const x = cx + Math.cos(a) * rr * 1.5, y = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fill();
    };
    land(140, 130, 62, '#a8c890');
    land(340, 220, 70, '#d8c088');
    land(210, 290, 44, '#a8c890');
    // 城市道路网（抖线）
    crayonLine(g, [[60, 200], [160, 210], [260, 195], [420, 230]], '#8a6a4a', 4);
    crayonLine(g, [[300, 130], [330, 220], [310, 300]], '#8a6a4a', 4);
    // 小红房子 = 家
    g.fillStyle = '#c05a3a'; g.fillRect(116, 176, 26, 20);
    g.beginPath(); g.moveTo(112, 176); g.lineTo(129, 162); g.lineTo(146, 176); g.closePath(); g.fill();
    crayonText(g, '家', 118, 214, 18, '#8a4a3a');
    // 红星 = 爸爸工作的地方（城市另一角，过海）
    drawStar2D(g, 392, 168, 17, '#d43a3a');
    crayonText(g, '爸爸工作的地方', 296, 132, 19, '#a03a3a');
    // 虚线路线：家 → 红星
    g.strokeStyle = 'rgba(160,60,60,0.75)'; g.lineWidth = 3; g.setLineDash([8, 7]);
    g.beginPath(); g.moveTo(146, 186);
    g.bezierCurveTo(220, 160, 300, 200, 376, 176); g.stroke(); g.setLineDash([]);
    // 标题与边角涂鸦
    crayonText(g, '澜城地图 · 小满画', 130, 42, 24, '#5a6a8a');
    drawStar2D(g, 46, 336, 10, '#d8a24a');
    g.fillStyle = '#e8a04a'; g.beginPath(); g.arc(462, 48, 16, 0, PI * 2); g.fill();
  });

  // 彩虹画
  const texRainbow = canvasTex(256, 192, (g, w, h) => {
    crayonPaper(g, w, h, '#f2ead2');
    const cols = ['#e05a5a', '#e8a04a', '#e8d35a', '#6ab87a', '#5a8fd4', '#9a7fd4'];
    g.lineWidth = 7;
    cols.forEach((col, i) => {
      g.strokeStyle = col;
      g.beginPath(); g.arc(w / 2, h - 26, 84 - i * 8, PI, PI * 2); g.stroke();
    });
    // 两朵云
    g.fillStyle = '#fdf8ec';
    for (const [cx, cy] of [[w / 2 - 84, h - 30], [w / 2 + 84, h - 30]]) {
      g.beginPath(); g.arc(cx, cy, 14, 0, PI * 2); g.arc(cx + 12, cy + 3, 10, 0, PI * 2); g.arc(cx - 12, cy + 3, 10, 0, PI * 2); g.fill();
    }
    g.fillStyle = '#f2c14a'; g.beginPath(); g.arc(214, 32, 15, 0, PI * 2); g.fill();
    crayonText(g, '雨停之后', 84, 178, 17, '#8a6a4a');
  });

  // 一家三口画 · 底版（妈妈 + 小满 + 场景；爸爸在独立叠加层，done 态淡出）
  const texFamily = canvasTex(256, 192, (g, w, h) => {
    crayonPaper(g, w, h);
    g.fillStyle = '#f2c14a'; g.beginPath(); g.arc(222, 28, 14, 0, PI * 2); g.fill();
    // 草地
    g.strokeStyle = '#6aa85a'; g.lineWidth = 3;
    for (let x = 14; x < w - 10; x += 16) {
      g.beginPath(); g.moveTo(x, h - 18); g.lineTo(x + 3, h - 30); g.stroke();
    }
    const person = (x, hs, col) => {                 // 火柴人
      g.fillStyle = '#f0c8a8'; g.beginPath(); g.arc(x, hs, 10, 0, PI * 2); g.fill();
      crayonLine(g, [[x, hs + 10], [x, hs + 42]], col, 6);
      crayonLine(g, [[x, hs + 42], [x - 9, hs + 62]], col, 5);
      crayonLine(g, [[x, hs + 42], [x + 9, hs + 62]], col, 5);
    };
    person(122, 70, '#d46a8a');                       // 妈妈（中）
    person(182, 92, '#e8a04a');                       // 小满（矮，右）
    crayonLine(g, [[122, 88], [182, 106]], '#8a6a4a', 4);   // 牵手线（妈→小满）
    crayonText(g, '爸爸 妈妈 我', 58, 180, 18, '#c05a3a');
  });
  // 一家三口画 · 爸爸叠加层（透明底；虚线/抖动线——他的轮廓从一开始就不太对）
  const texDad = canvasTex(256, 192, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const x = 62, hs = 62;                            // 爸爸（高，左）
    g.strokeStyle = '#5a7ab8'; g.lineCap = 'round';
    // 虚线头轮廓
    g.setLineDash([5, 4]); g.lineWidth = 4;
    g.beginPath(); g.arc(x, hs, 11, 0, PI * 2); g.stroke();
    // 抖动身体线（分段 + 随机偏移，像被干扰的信号）
    g.setLineDash([7, 5]); g.lineWidth = 6;
    g.beginPath(); g.moveTo(x, hs + 12);
    g.lineTo(x + (rnd() - 0.5) * 5, hs + 26);
    g.lineTo(x + (rnd() - 0.5) * 5, hs + 44); g.stroke();
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(x, hs + 44); g.lineTo(x - 9 + (rnd() - 0.5) * 4, hs + 66); g.stroke();
    g.beginPath(); g.moveTo(x, hs + 44); g.lineTo(x + 9 + (rnd() - 0.5) * 4, hs + 66); g.stroke();
    // 虚线牵手（爸爸→妈妈）
    g.lineWidth = 4; g.setLineDash([6, 6]);
    g.beginPath(); g.moveTo(x + 8, hs + 18); g.lineTo(112, 88); g.stroke();
    g.setLineDash([]);
  });

  // 学校日历（2049年7月，27 日红圈 = 生日）
  const texCalendar = canvasTex(256, 320, (g, w, h) => {
    g.fillStyle = '#f2eee2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9855a'; g.fillRect(0, 0, w, 44);
    g.fillStyle = '#fdf6e8'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    g.fillText('2049 年 7 月', w / 2, 30);
    // 星期头
    g.fillStyle = '#9a8a72'; g.font = '13px sans-serif';
    const wd = ['一', '二', '三', '四', '五', '六', '日'];
    wd.forEach((s, i) => g.fillText(s, 22 + i * 31, 62));
    // 日期格（7月1日=周四 → 索引 3）
    g.fillStyle = '#5a5148'; g.font = '14px sans-serif';
    for (let d = 1; d <= 31; d++) {
      const idx = d - 1 + 3;
      const cx = 22 + (idx % 7) * 31, cy = 88 + Math.floor(idx / 7) * 38;
      g.fillText(String(d), cx, cy);
    }
    // 27 日红圈 + 手写「生日」
    const idx27 = 26 + 3;
    const cx = 22 + (idx27 % 7) * 31, cy = 88 + Math.floor(idx27 / 7) * 38 - 5;
    g.strokeStyle = '#d43a3a'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(cx, cy, 15, 12, 0.1, 0, PI * 2); g.stroke();
    g.fillStyle = '#d43a3a'; g.font = 'bold 15px sans-serif';
    g.fillText('生日!', cx + 2, cy + 26);
    g.textAlign = 'left';
    // 页脚涂鸦勾叉
    g.strokeStyle = '#7a8a9a'; g.lineWidth = 2;
    g.strokeRect(16, 286, 10, 10);
    g.beginPath(); g.moveTo(18, 290); g.lineTo(21, 294); g.lineTo(26, 286); g.stroke();
    crayonText(g, '家长会 √', 34, 296, 13, '#7a8a9a');
  });

  // 身高刻线条（墙边刻度 + 日期字迹）
  const texHeight = canvasTex(128, 512, (g, w, h) => {
    g.fillStyle = '#ddd6c6'; g.fillRect(0, 0, w, h);
    const marks = [
      [0.86, '2046.5  102'], [0.68, '2047.5  110'],
      [0.48, '2048.5  118'], [0.28, '2049.5  126'],
    ];
    g.strokeStyle = '#6a5a48'; g.fillStyle = '#6a5a48';
    g.font = 'bold 17px sans-serif';
    // 竖基准线
    g.lineWidth = 2; g.beginPath(); g.moveTo(20, 16); g.lineTo(20, h - 16); g.stroke();
    for (const [fy, txt] of marks) {
      const y = h * fy;
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(20, y); g.lineTo(52, y); g.stroke();
      g.save(); g.translate(58, y + 5); g.rotate((rnd() - 0.5) * 0.1);   // 手写歪斜
      g.fillText(txt, 0, 0); g.restore();
    }
    // 最新一条旁的小星星（长高了）
    drawStar2D(g, 96, h * 0.28 - 12, 8, '#d8a24a');
  });

  // 黄色便签：「爸爸说今天会回来」
  const texNote = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#f2df8a'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(200,170,80,0.5)'; g.fillRect(0, h - 12, w, 12);   // 下缘折影
    g.fillStyle = '#6a5a3a'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center';
    g.save(); g.translate(w / 2, 46); g.rotate(-0.04);
    g.fillText('爸爸说', 0, 0); g.fillText('今天会回来', 0, 26); g.restore();
    // 角落一个小小感叹号涂鸦
    g.fillStyle = '#c05a3a'; g.font = 'bold 20px sans-serif';
    g.fillText('!', w - 22, h - 20);
    g.textAlign = 'left';
  });

  // 折过的照片（有明显折痕的旧照片一角）
  const texFolded = canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = '#e2d2ae'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9b490'; g.fillRect(8, 8, w - 16, h - 16);
    // 模糊人影两个（看不清的旧合影）
    g.fillStyle = 'rgba(110,88,60,0.6)';
    g.beginPath(); g.arc(48, 42, 10, 0, PI * 2); g.fill(); g.fillRect(40, 50, 15, 24);
    g.beginPath(); g.arc(76, 48, 8, 0, PI * 2); g.fill(); g.fillRect(70, 54, 12, 20);
    // 折痕（对角亮线 + 暗线）
    g.strokeStyle = 'rgba(255,250,235,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, h); g.lineTo(w, 10); g.stroke();
    g.strokeStyle = 'rgba(90,70,45,0.5)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, h - 3); g.lineTo(w, 7); g.stroke();
  });

  // 圆形星空地毯（深蓝底 + 星星 + 轨道环）
  const texRug = canvasTex(512, 512, (g, w, h) => {
    const c = w / 2;
    g.fillStyle = '#2c3460'; g.beginPath(); g.arc(c, c, c, 0, PI * 2); g.fill();
    g.fillStyle = '#3a4472'; g.beginPath(); g.arc(c, c, c * 0.82, 0, PI * 2); g.fill();
    // 轨道环
    g.strokeStyle = 'rgba(200,190,240,0.5)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(c, c, c * 0.6, c * 0.3, 0.5, 0, PI * 2); g.stroke();
    // 大小星星
    for (let i = 0; i < 26; i++) {
      const a = rnd() * PI * 2, rr = rnd() * c * 0.72;
      drawStar2D(g, c + Math.cos(a) * rr, c + Math.sin(a) * rr, 4 + rnd() * 8,
        rnd() < 0.6 ? '#e8e0f5' : '#e8c88a');
    }
    // 中央小行星
    g.fillStyle = '#c9855a'; g.beginPath(); g.arc(c, c, 18, 0, PI * 2); g.fill();
    g.fillStyle = 'rgba(140,90,55,0.6)'; g.beginPath(); g.arc(c - 5, c - 4, 5, 0, PI * 2); g.fill();
  });

  // 摊开的故事书内页（左文右图：画了一座海边的塔）
  const texBook = canvasTex(256, 192, (g, w, h) => {
    g.fillStyle = '#f2ead6'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(150,130,100,0.4)'; g.fillRect(w / 2 - 2, 6, 4, h - 12);   // 书脊缝
    // 左页：横线代文字
    g.strokeStyle = 'rgba(120,105,80,0.55)'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      g.beginPath(); g.moveTo(18, 30 + i * 20);
      g.lineTo(18 + (70 + ((i * 37) % 30)), 30 + i * 20); g.stroke();
    }
    // 右页：插图（塔 + 海 + 星星）
    g.fillStyle = '#bcd4e8'; g.fillRect(w / 2 + 12, 16, w / 2 - 26, h - 44);
    g.fillStyle = '#8a7a9a'; g.fillRect(w / 2 + 52, 44, 20, 92);
    g.beginPath(); g.moveTo(w / 2 + 48, 44); g.lineTo(w / 2 + 62, 26); g.lineTo(w / 2 + 76, 44); g.closePath(); g.fill();
    g.strokeStyle = '#5a8fb8'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(w / 2 + 14, 140); g.bezierCurveTo(w / 2 + 50, 132, w / 2 + 90, 148, w - 16, 138); g.stroke();
    drawStar2D(g, w - 42, 34, 7, '#f2e4b8');
  });

  // 旧门禁卡面（编号 LY-0719）
  const texKeycard = canvasTex(128, 80, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#4a5568'); grad.addColorStop(1, '#37404f');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9b98a'; g.fillRect(10, 10, 26, 20);                    // 芯片
    g.strokeStyle = '#8a7a52'; g.lineWidth = 1;
    g.strokeRect(10, 10, 26, 20); g.beginPath(); g.moveTo(23, 10); g.lineTo(23, 30); g.stroke();
    g.fillStyle = '#d8d2c0'; g.font = 'bold 15px monospace';
    g.fillText('LY-0719', 46, 26);
    g.fillStyle = 'rgba(216,210,192,0.6)'; g.font = '10px sans-serif';
    g.fillText('澜城 · 数据中心', 12, 52);
    g.fillText('B17 ACCESS', 12, 66);
    // 磨损白边
    g.strokeStyle = 'rgba(240,238,228,0.35)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
  });

  // 旧通讯器小屏（绿色断码屏：未接来电）
  const texCalllog = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#0e1a12'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7fd49a'; g.font = 'bold 14px monospace';
    g.fillText('未接来电 ×7', 8, 24);
    g.font = '11px monospace'; g.fillStyle = 'rgba(127,212,154,0.75)';
    g.fillText('最后: 爸爸 23:41', 8, 42);
    g.fillStyle = 'rgba(127,212,154,0.4)';
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);                  // 扫描线
  });

  // 火焰光晕（Sprite 径向渐变，蜡烛沿用旧版思路）
  const texGlow = canvasTex(64, 64, (g, w, h) => {
    const rg = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    rg.addColorStop(0, 'rgba(255,220,150,1)');
    rg.addColorStop(0.4, 'rgba(255,170,80,0.55)');
    rg.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });

  // 假阴影 AO：共享径向渐变纹理（中心深 → 边缘透明）
  const texAO = canvasTex(128, 128, (g, w, h) => {
    const rg = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    rg.addColorStop(0, 'rgba(0,0,0,0.38)');
    rg.addColorStop(0.55, 'rgba(0,0,0,0.2)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const matAO = basic({
    map: texAO, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1,   // 防与地板 z-fight
  });
  const geoAO = track(new THREE.PlaneGeometry(1, 1));
  // 在 (x,y,z) 放置 w×d 的椭圆假阴影（y：地板 0.008 / 隔板面按板顶微调）
  function addAO(x, y, z, w, d) {
    const m = put(geoAO, matAO, x, y, z, -PI / 2, 0, 0);
    m.scale.set(w, d, 1);
    return m;
  }

  // 纸片上墙通用：轻微卷边（倾斜贴片）+ 胶带（顶部小条）
  const matTape = std({ color: 0xe8e4d4, transparent: true, opacity: 0.55, roughness: 0.4 });
  function wallPaper(tex, w, h, x, y, z, rz, opts) {
    const o = opts || {};
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.set(o.rx || (rnd() - 0.5) * 0.05, o.ry || 0, rz || 0);
    const mat = std({ map: tex, roughness: 0.92 });
    const m = put(track(new THREE.PlaneGeometry(w, h)), mat, 0, 0, 0, 0, 0, 0, g);
    // 胶带：顶端一条（半透明米白）
    put(geoBox(w * 0.22, 0.022, 0.004), matTape, 0, h / 2 - 0.012, 0.004, 0, 0, (rnd() - 0.5) * 0.2, g);
    if (o.tapeBottom) put(geoBox(w * 0.18, 0.02, 0.004), matTape, 0, -h / 2 + 0.01, 0.004, 0, 0, (rnd() - 0.5) * 0.2, g);
    world.add(g);
    return { group: g, mesh: m, mat };
  }

  // ----------------------------------------------------------
  // 房间壳体：地板 / 天花板 / 四面墙（左墙开窗洞，前墙留门洞）
  // ----------------------------------------------------------

  const matWall = std({ map: texWall, roughness: 0.95, metalness: 0 });
  const matCeil = std({ color: 0xdcd2be, roughness: 0.96 });
  const matFloor = std({ map: texWood, roughness: 0.75, metalness: 0.04 });

  // 地板（顶面 y=0）与天花板（底面 y=2.8）
  put(geoBox(4.7, 0.1, 5.8), matFloor, 0, -0.05, 0);
  put(geoBox(4.7, 0.1, 5.8), matCeil, 0, 2.85, 0);
  // 后墙 z=-2.75（墙面记忆区载体）
  put(geoBox(4.7, 2.8, 0.1), matWall, 0, 1.4, -2.8);
  // 前墙 z=+2.75：门洞 x∈[1.15,2.05] 高 2.1，三段补齐
  put(geoBox(3.4, 2.8, 0.1), matWall, -0.55, 1.4, 2.8);      // 门左大段
  put(geoBox(0.2, 2.8, 0.1), matWall, 2.15, 1.4, 2.8);       // 门右小段
  put(geoBox(0.9, 0.7, 0.1), matWall, 1.6, 2.45, 2.8);       // 门楣
  // 右墙 x=+2.25
  put(geoBox(0.1, 2.8, 5.7), matWall, 2.3, 1.4, 0);
  // 左墙 x=-2.25：窗洞 z∈[-1.5,0.5] y∈[0.85,2.2]，四段补齐
  put(geoBox(0.1, 0.85, 2.0), matWall, -2.3, 0.425, -0.5);   // 窗下
  put(geoBox(0.1, 0.6, 2.0), matWall, -2.3, 2.5, -0.5);      // 窗上
  put(geoBox(0.1, 2.8, 1.25), matWall, -2.3, 1.4, -2.125);   // 窗后段 z∈[-2.75,-1.5]
  put(geoBox(0.1, 2.8, 2.25), matWall, -2.3, 1.4, 1.625);    // 窗前段 z∈[0.5,2.75]

  // 踢脚线：四面墙根部一圈深色木条（高 0.08）
  const matBase = std({ color: 0x4a3a28, roughness: 0.72 });
  put(geoBox(4.5, 0.08, 0.02), matBase, 0, 0.04, -2.74);
  put(geoBox(3.35, 0.08, 0.02), matBase, -0.58, 0.04, 2.74); // 前墙（让开门洞）
  put(geoBox(0.02, 0.08, 5.5), matBase, 2.24, 0.04, 0);
  put(geoBox(0.02, 0.08, 5.5), matBase, -2.24, 0.04, 0);

  // 门：门框 + 关着的门板 + 圆把手（返回热点在引擎侧）
  const matDoor = std({ color: 0x8a6a48, roughness: 0.65 });
  const matDoorFrame = std({ color: 0xd8cbb0, roughness: 0.6 });
  put(geoBox(0.07, 2.12, 0.14), matDoorFrame, 1.13, 1.06, 2.78);
  put(geoBox(0.07, 2.12, 0.14), matDoorFrame, 2.07, 1.06, 2.78);
  put(geoBox(1.0, 0.08, 0.14), matDoorFrame, 1.6, 2.14, 2.78);
  put(geoBox(0.86, 2.06, 0.045), matDoor, 1.6, 1.05, 2.79);
  put(geoSph(0.028, 10, 8), std({ color: 0xb8a888, roughness: 0.35, metalness: 0.6 }), 1.28, 1.02, 2.75);

  // ----------------------------------------------------------
  // 窗边区：窗框 / 雨痕玻璃 / 窗外多层楼影 / 交通光带 / 冷光斑
  // ----------------------------------------------------------

  const matFrame = std({ color: 0xd0c3a8, roughness: 0.62 });
  // 窗框四边 + 十字梃（带厚度）
  put(geoBox(0.14, 0.08, 2.16), matFrame, -2.25, 2.24, -0.5);
  put(geoBox(0.14, 0.08, 2.16), matFrame, -2.25, 0.81, -0.5);
  put(geoBox(0.14, 1.47, 0.08), matFrame, -2.25, 1.525, -1.54);
  put(geoBox(0.14, 1.47, 0.08), matFrame, -2.25, 1.525, 0.54);
  put(geoBox(0.05, 1.35, 0.04), matFrame, -2.25, 1.525, -0.5);     // 竖梃
  put(geoBox(0.05, 0.04, 2.0), matFrame, -2.25, 1.525, -0.5);      // 横梃
  // 窗台（向房内伸出）
  put(geoBox(0.22, 0.05, 2.24), matFrame, -2.15, 0.83, -0.5);
  // 玻璃（微透冷色；高 roughness 金属度模拟微弱 envMap 感）
  const matGlass = std({
    color: 0x8ea3c8, transparent: true, opacity: 0.15,
    roughness: 0.85, metalness: 0.25, side: THREE.DoubleSide,
  });
  const glassMesh = put(track(new THREE.PlaneGeometry(2.0, 1.35)), matGlass, -2.28, 1.525, -0.5, 0, PI / 2, 0);
  // 玻璃上的雨滴流痕层（房内侧）
  const matRain = basic({ map: texRain, transparent: true, depthWrite: false });
  put(track(new THREE.PlaneGeometry(2.0, 1.35)), matRain, -2.235, 1.525, -0.5, 0, PI / 2, 0);
  // 玻璃反射室内暖光（微弱暖渐变叠加面）
  const matGlassGlow = basic({
    map: texGlassGlow, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(2.0, 1.35)), matGlassGlow, -2.225, 1.525, -0.5, 0, PI / 2, 0);

  // 窗外多层楼影（远 → 近三层 + 独立「会消失的楼」）
  const matSky = basic({ map: texSky });
  put(track(new THREE.PlaneGeometry(9, 4.5)), matSky, -4.3, 2.0, -0.5, 0, PI / 2, 0);
  const matFar = basic({ map: texFar, transparent: true });
  put(track(new THREE.PlaneGeometry(7, 3)), matFar, -3.7, 1.7, -0.5, 0, PI / 2, 0);
  const matBld = basic({ map: texBld, transparent: true, opacity: 1 });
  const bldMesh = put(track(new THREE.PlaneGeometry(1.1, 2.2)), matBld, -3.4, 1.42, -0.15, 0, PI / 2, 0);
  const matNear = basic({ map: texNear, transparent: true });
  put(track(new THREE.PlaneGeometry(6.2, 2.6)), matNear, -3.0, 1.32, -0.4, 0, PI / 2, 0);
  // 交通灯光带（tick 里偶发横向扫过）
  const matBand = basic({
    map: texBand, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const bandMesh = put(track(new THREE.PlaneGeometry(0.85, 0.26)), matBand, -2.6, 1.05, -1.9, 0, PI / 2, 0);

  // 窗边地面冷色光斑（月光/城市光贴地模拟）
  const matColdSpot = basic({
    map: texColdSpot, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const coldSpot = put(track(new THREE.PlaneGeometry(2.0, 1.8)), matColdSpot, -1.55, 0.012, -0.4, -PI / 2, 0, 0);
  // 桌沿也染一条窄冷光（窗方向来的边缘光）
  const coldEdge = put(track(new THREE.PlaneGeometry(1.2, 0.35)), matColdSpot, -0.95, T + 0.004, -0.95, -PI / 2, 0, 0);
  coldEdge.material = matColdSpot;

  // ----------------------------------------------------------
  // 生日桌区「等待中」：桌 / 蛋糕 / 蜡烛 / 餐具 / 相框 / 平板 /
  // 台灯 / 串灯 / 腕带 / 贺卡 / 双椅
  // ----------------------------------------------------------

  const matTableWood = std({ color: 0x6b4a2e, roughness: 0.72 });
  const matTableTop = std({ map: texTable, roughness: 0.78 });
  // 桌腿 ×4 + 桌面（桌面顶 y=0.78）
  const geoLeg = geoBox(0.06, 0.72, 0.06);
  for (const [lx, lz] of [[-1.02, -1.345], [0.72, -1.345], [-1.02, -0.555], [0.72, -0.555]])
    put(geoLeg, matTableWood, lx, 0.36, lz);
  put(geoBox(1.9, 0.05, 0.95), matTableTop, -0.15, 0.755, -0.95);
  addAO(-0.15, 0.008, -0.95, 2.3, 1.3);                    // 桌体贴地假阴影

  // 桌布一角（前右角：桌面一块 + 垂下一块，布纹 canvas）
  const matCloth = std({ map: texCloth, roughness: 0.94, side: THREE.DoubleSide });
  put(track(new THREE.PlaneGeometry(0.46, 0.4)), matCloth, 0.5, T + 0.004, -0.66, -PI / 2, 0, 0.06);
  const clothHang = put(track(new THREE.PlaneGeometry(0.46, 0.3, 6, 3)), matCloth, 0.5, T - 0.148, -0.468, 0.1, 0, 0.06);
  { // 垂布下缘微微外卷
    const pos = clothHang.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++)
      if (pos.getY(i) < -0.1) pos.setZ(i, pos.getZ(i) + 0.02);
    clothHang.geometry.computeVertexNormals();
  }

  // ---- 蛋糕（柔软奶油质感：双层 + 裱花环 + 球簇 + 被碰过的缺口） ----
  const cakeX = -0.35, cakeZ = -1.05;
  const matPlate = std({ color: 0xd9d2c4, roughness: 0.32, metalness: 0.45 });
  const matCake1 = std({ color: 0xc9a4c4, roughness: 0.62 });   // 淡紫奶油（小满的紫色蛋糕）
  const matCake2 = std({ color: 0xdcc0d8, roughness: 0.6 });
  const matCream = std({ color: 0xf5e8ee, roughness: 0.55 });
  put(geoCyl(0.24, 0.24, 0.018, 28), matPlate, cakeX, T + 0.009, cakeZ);
  const cakeTier1 = put(geoCyl(0.19, 0.2, 0.13, 28), matCake1, cakeX, T + 0.083, cakeZ);
  put(geoCyl(0.2, 0.2, 0.022, 28), matCream, cakeX, T + 0.152, cakeZ);      // 夹层奶油
  put(geoCyl(0.13, 0.14, 0.11, 24), matCake2, cakeX, T + 0.214, cakeZ);
  // 裱花环（两圈 torus 奶油边）
  put(track(new THREE.TorusGeometry(0.185, 0.016, 8, 28)), matCream, cakeX, T + 0.15, cakeZ, PI / 2, 0, 0);
  put(track(new THREE.TorusGeometry(0.125, 0.014, 8, 24)), matCream, cakeX, T + 0.268, cakeZ, PI / 2, 0, 0);
  // 顶部奶油球簇（朝近侧缺两颗 = 被碰过的缺口 + 一抹蹭痕）
  const geoBall = geoSph(1, 10, 7);
  const balls = new THREE.InstancedMesh(geoBall, matCream, 7);
  {
    const M = new THREE.Matrix4();
    let bi = 0;
    for (let i = 0; i < 9; i++) {
      if (i === 4 || i === 5) continue;                       // 近侧缺口
      const a = (i / 9) * PI * 2;
      M.makeScale(0.02, 0.016, 0.02);
      M.setPosition(cakeX + Math.cos(a) * 0.095, T + 0.278, cakeZ + Math.sin(a) * 0.095);
      balls.setMatrixAt(bi++, M);
    }
    balls.instanceMatrix.needsUpdate = true;
  }
  world.add(balls);
  const smear = put(geoSph(0.02, 8, 6), matCream, cakeX + 0.005, T + 0.27, cakeZ + 0.096);
  smear.scale.set(1.4, 0.5, 1);                               // 蹭扁的奶油
  // 插牌：「小满生日快乐」
  const matPick = std({ color: 0xd8cbb0, roughness: 0.6 });
  put(geoCyl(0.004, 0.004, 0.11, 6), matPick, cakeX - 0.06, T + 0.3, cakeZ - 0.04);
  const matCakeCard = std({ map: texCakeCard, roughness: 0.85, side: THREE.DoubleSide });
  put(track(new THREE.PlaneGeometry(0.15, 0.075)), matCakeCard, cakeX - 0.06, T + 0.37, cakeZ - 0.04, 0, 0.35, 0.04);

  // ---- 快燃尽的蜡烛（短烛体 + 双层火焰 + 光晕 Sprite + 闪烁点光） ----
  const matCandle = std({ color: 0xf2e0c0, roughness: 0.5 });
  put(geoCyl(0.011, 0.011, 0.045, 10), matCandle, cakeX + 0.05, T + 0.29, cakeZ + 0.02);
  const flameGroup = new THREE.Group();
  flameGroup.position.set(cakeX + 0.05, T + 0.33, cakeZ + 0.02);
  const matFlameOut = basic({ color: 0xff9a3c, transparent: true, opacity: 0.9 });
  const matFlameIn = basic({ color: 0xffe9a8 });
  put(track(new THREE.ConeGeometry(0.017, 0.06, 10)), matFlameOut, 0, 0.008, 0, 0, 0, 0, flameGroup);
  put(track(new THREE.ConeGeometry(0.008, 0.038, 8)), matFlameIn, 0, 0.004, 0, 0, 0, 0, flameGroup);
  const matGlow = track(new THREE.SpriteMaterial({
    map: texGlow, color: 0xffc46b, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const glowSprite = new THREE.Sprite(matGlow);
  glowSprite.scale.set(0.14, 0.14, 1);
  flameGroup.add(glowSprite);
  world.add(flameGroup);
  const candleLight = new THREE.PointLight(0xffb36b, 1.6, 2.6, 1.8);
  candleLight.position.set(cakeX + 0.05, T + 0.38, cakeZ + 0.02);
  world.add(candleLight);
  anims.push((t) => {   // 烛光闪烁：火焰伸缩摆动 + 光晕 + 光强同步
    const f = Math.sin(t * 11.3) * 0.5 + Math.sin(t * 23.7 + 1.3) * 0.3 + Math.sin(t * 5.1) * 0.2;
    flameGroup.scale.set(1 - f * 0.06, 1 + f * 0.16, 1 - f * 0.06);
    flameGroup.rotation.z = Math.sin(t * 7.3) * 0.07;
    flameGroup.rotation.x = Math.sin(t * 6.1 + 0.8) * 0.05;
    matGlow.opacity = 0.7 + f * 0.2;
    candleLight.intensity = 1.6 + f * 0.45;
  });

  // ---- 小满的位置：用过的餐具 + 半杯果汁 ----
  const matDish = std({ color: 0xe8e2d4, roughness: 0.42 });
  const matSteel = std({ color: 0xb8b8bc, roughness: 0.3, metalness: 0.8 });
  put(geoCyl(0.085, 0.07, 0.016, 22), matDish, -0.62, T + 0.008, -0.6);
  put(geoCyl(0.05, 0.05, 0.004, 16), std({ color: 0xd8b8c8, roughness: 0.6 }), -0.62, T + 0.017, -0.6); // 盘里一点奶油渍
  put(geoBox(0.012, 0.006, 0.09), matSteel, -0.73, T + 0.004, -0.6, 0, 0.15, 0);   // 叉
  put(geoBox(0.014, 0.006, 0.09), matSteel, -0.51, T + 0.004, -0.61, 0, -0.2, 0);  // 勺
  const matCup = std({ color: 0xf5ead8, transparent: true, opacity: 0.3, roughness: 0.15, metalness: 0.1 });
  const matJuice = std({ color: 0xe8923c, roughness: 0.3, emissive: 0xe8923c, emissiveIntensity: 0.1, transparent: true, opacity: 0.9 });
  put(geoCyl(0.042, 0.035, 0.1, 16, true), matCup, -0.88, T + 0.05, -0.68);
  put(geoCyl(0.038, 0.032, 0.042, 14), matJuice, -0.88, T + 0.026, -0.68);        // 只剩半杯
  put(geoCyl(0.042, 0.042, 0.004, 16), matCup, -0.88, T + 0.002, -0.68);

  // ---- 爸爸的位置：一份干净餐具（没人动过） ----
  put(geoCyl(0.085, 0.07, 0.016, 22), matDish, -0.15, T + 0.008, -1.34);
  put(geoBox(0.012, 0.006, 0.09), matSteel, -0.26, T + 0.004, -1.34, 0, 0, 0);     // 叉（摆得笔直）
  put(geoBox(0.014, 0.006, 0.09), matSteel, -0.04, T + 0.004, -1.34, 0, 0, 0);     // 勺
  put(geoBox(0.07, 0.012, 0.05), std({ color: 0xefe6d2, roughness: 0.95 }), 0.02, T + 0.007, -1.36, 0, 0.2, 0); // 折好的餐巾

  // ---- 相框（一家三口照片；voiced 态爸爸位置变噪点） ----
  const frameGroup = new THREE.Group();
  frameGroup.position.set(0.02, T, -1.3);
  frameGroup.rotation.x = -0.13;                       // 略向后仰
  frameGroup.rotation.y = 0.12;
  const matPhotoFrame = std({ color: 0x8a6a4a, roughness: 0.6 });
  put(geoBox(0.16, 0.13, 0.012), matPhotoFrame, 0, 0.075, 0, 0, 0, 0, frameGroup);
  const matPhoto = basic({ map: texPhotoOK });
  const photoMesh = put(track(new THREE.PlaneGeometry(0.135, 0.105)), matPhoto, 0, 0.075, 0.008, 0, 0, 0, frameGroup);
  // 相框背撑
  put(geoBox(0.02, 0.09, 0.01), matPhotoFrame, 0, 0.045, -0.035, 0.5, 0, 0, frameGroup);
  world.add(frameGroup);

  // ---- 平板终端（斜立；待机呼叫画面 → voiced 态信号干扰雪花） ----
  const tabGroup = new THREE.Group();
  tabGroup.position.set(0.48, T + 0.098, -0.72);
  tabGroup.rotation.x = -0.3;
  tabGroup.rotation.y = -0.5;                          // 屏幕朝向门口/出生点
  const matTabBody = std({ color: 0x1a1410, roughness: 0.4, metalness: 0.5 });
  put(geoBox(0.26, 0.19, 0.012), matTabBody, 0, 0, 0, 0, 0, 0, tabGroup);
  const matScreen = basic({ map: texCall });
  const screenMesh = put(track(new THREE.PlaneGeometry(0.232, 0.168)), matScreen, 0, 0, 0.0075, 0, 0, 0, tabGroup);
  world.add(tabGroup);
  put(geoBox(0.05, 0.09, 0.05), matTabBody, 0.55, T + 0.045, -0.79, 0, -0.5, 0);   // 支架楔块
  anims.push((t) => {   // 待机屏亮度轻微波动（像信号在尝试）
    if (st.termMode !== 'call') return;
    const b = 0.86 + Math.sin(t * 1.7) * 0.09 + Math.sin(t * 5.3) * 0.05;
    matScreen.color.setScalar(b);
  });

  // ---- 桌上台灯（铰接臂；2700-3400K 暖主光源） ----
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.62, T, -1.32);
  const matLampMetal = std({ color: 0x5a4632, roughness: 0.45, metalness: 0.45 });
  put(geoCyl(0.055, 0.065, 0.02, 16), matLampMetal, 0, 0.01, 0, 0, 0, 0, lampGroup);      // 底座
  // 下臂（斜伸向桌心）
  const arm1 = put(geoCyl(0.008, 0.008, 0.3, 8), matLampMetal, -0.06, 0.17, 0.03, 0.32, 0, 0.42, lampGroup);
  put(geoSph(0.014, 8, 6), matLampMetal, -0.12, 0.31, 0.08, 0, 0, 0, lampGroup);          // 关节球
  // 上臂（继续探向蛋糕上方）
  put(geoCyl(0.007, 0.007, 0.26, 8), matLampMetal, -0.2, 0.38, 0.12, 0.5, 0, 1.05, lampGroup);
  const matShade = std({
    color: 0xd9b98a, roughness: 0.85, side: THREE.DoubleSide,
    emissive: 0xffbf78, emissiveIntensity: 0.8,
  });
  const shade = put(geoCyl(0.045, 0.075, 0.09, 16, true), matShade, -0.28, 0.42, 0.16, 0.9, 0, 1.2, lampGroup);
  const matLampBulb = basic({ color: 0xffe2b0 });
  put(geoSph(0.022, 10, 8), matLampBulb, -0.29, 0.4, 0.17, 0, 0, 0, lampGroup);
  world.add(lampGroup);
  const deskLight = new THREE.PointLight(0xffd9a0, 3.4, 5.5, 1.8);   // 房间主暖光
  deskLight.position.set(0.34, 1.22, -1.16);
  world.add(deskLight);

  // ---- 串灯（沿桌后沿一排小灯泡；一个真实光源代表整串） ----
  const matWire = std({ color: 0x5a4a38, roughness: 0.9 });
  put(geoCyl(0.003, 0.003, 1.7, 6), matWire, -0.15, T + 0.1, -1.42, 0, 0, PI / 2);
  const matBulbStr = std({
    color: 0x6a5238, roughness: 0.4,
    emissive: 0xffca7a, emissiveIntensity: 1.2,
  });
  const strBalls = new THREE.InstancedMesh(geoBall, matBulbStr, 11);
  {
    const M = new THREE.Matrix4();
    for (let i = 0; i < 11; i++) {
      const bx = -1.0 + i * 0.17;
      const drop = 0.025 + (i % 3) * 0.012;
      M.makeScale(0.011, 0.013, 0.011);
      M.setPosition(bx, T + 0.1 - drop, -1.42);
      strBalls.setMatrixAt(i, M);
    }
    strBalls.instanceMatrix.needsUpdate = true;
  }
  world.add(strBalls);
  const stringLight = new THREE.PointLight(0xffc27a, 0.9, 2.4, 1.8);
  stringLight.position.set(-0.15, T + 0.12, -1.35);
  world.add(stringLight);

  // ---- 记忆腕带（蛋糕旁；细环 + 小方块，voiced 态呼吸式微闪） ----
  const matBrace = std({
    color: 0x8a8a96, roughness: 0.4,
    emissive: 0x7fd4c4, emissiveIntensity: 0.12,
  });
  const braceMesh = put(track(new THREE.TorusGeometry(0.042, 0.007, 8, 24)), matBrace, -0.02, T + 0.009, -0.82, PI / 2, 0, 0.4);
  put(geoBox(0.018, 0.01, 0.014), matBrace, 0.025, T + 0.008, -0.79, 0, 0.4, 0);
  // 拾取代理（透明小球，补偿细环过小的命中面积）
  const bracePick = put(geoSph(0.055, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -0.02, T + 0.02, -0.82);

  // ---- 小满手边：画到一半的贺卡 ----
  const texCard = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#f5eeda'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(150,130,100,0.4)'; g.fillRect(w / 2 - 1, 4, 2, h - 4);
    // 左页：画了一半的蛋糕（只勾了线，没涂完色）
    g.strokeStyle = '#8a6a8a'; g.lineWidth = 3; g.lineCap = 'round';
    g.strokeRect(26, 46, 56, 40);
    g.strokeRect(38, 26, 32, 22);
    g.beginPath(); g.moveTo(54, 26); g.lineTo(54, 14); g.stroke();       // 蜡烛
    drawStar2D(g, 54, 10, 5, '#d8a24a');
    g.fillStyle = 'rgba(201,164,196,0.7)'; g.fillRect(28, 66, 24, 18);   // 涂了一半的颜色
    // 右页：写到一半的「爸爸：」
    crayonText(g, '爸爸：', 140, 50, 20, '#5a6a8a');
    crayonLine(g, [[140, 72], [214, 74]], '#8a9ab0', 3);
    crayonLine(g, [[140, 94], [186, 95]], '#8a9ab0', 3);                 // 第二行只写了一截
  });
  const matCard = std({ map: texCard, roughness: 0.92, side: THREE.DoubleSide });
  const cardMesh = put(track(new THREE.PlaneGeometry(0.2, 0.1)), matCard, -0.55, T + 0.004, -0.52, -PI / 2, 0, 0.15);
  // 贺卡旁一支放下的蜡笔
  put(geoCyl(0.005, 0.005, 0.08, 6), std({ color: 0x9a7fd4, roughness: 0.6 }), -0.38, T + 0.006, -0.55, PI / 2, 0, 0.4);

  // ---- 椅子 ×2：小满椅（近侧拉开，面朝 -z）/ 爸爸空椅（远侧微斜 15°） ----
  const matChair = std({ color: 0x7a5636, roughness: 0.75 });
  function makeChair(x, z, ry) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;                                   // ry=0 → 面朝 -z（靠背在 +z）
    put(geoBox(0.34, 0.045, 0.34), matChair, 0, 0.43, 0, 0, 0, 0, g);       // 座面
    const geoCLeg = geoCyl(0.018, 0.018, 0.43, 8);
    for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]])
      put(geoCLeg, matChair, lx, 0.215, lz, 0, 0, 0, g);                    // 腿
    put(geoBox(0.34, 0.4, 0.035), matChair, 0, 0.66, 0.155, 0, 0, 0, g);    // 靠背
    put(geoBox(0.3, 0.03, 0.03), matChair, 0, 0.52, 0.155, 0, 0, 0, g);     // 靠背横档
    world.add(g);
    return g;
  }
  makeChair(-0.6, -0.05, 0);                             // 小满椅（人偶由 chars/xiaoman.js 叠放）
  addAO(-0.6, 0.008, -0.05, 0.55, 0.55);
  makeChair(-0.15, -1.85, PI - 0.26);                    // 爸爸空椅（面朝桌，微斜 15°）
  addAO(-0.15, 0.008, -1.85, 0.55, 0.55);

  // 小满椅上的发卡（粉色小蝴蝶结：双翅 + 中心结）
  const matPin = std({ color: 0xe08ab0, roughness: 0.5 });
  const pinGroup = new THREE.Group();
  pinGroup.position.set(-0.75, 0.458, -0.02);
  pinGroup.rotation.y = 0.5;
  const wing1 = put(geoSph(0.016, 8, 6), matPin, -0.014, 0, 0, 0, 0, 0, pinGroup);
  wing1.scale.set(1, 0.45, 0.7);
  const wing2 = put(geoSph(0.016, 8, 6), matPin, 0.014, 0, 0, 0, 0, 0, pinGroup);
  wing2.scale.set(1, 0.45, 0.7);
  put(geoSph(0.007, 6, 5), matPin, 0, 0.002, 0, 0, 0, 0, pinGroup);
  world.add(pinGroup);
  const pinPick = put(geoSph(0.05, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -0.75, 0.48, -0.02);

  // ----------------------------------------------------------
  // 墙面记忆区（后墙 z=-2.75）：大地图 / 儿童画 / 日历 / 身高线 /
  // 便签 / 折过的照片 / 星星贴纸 / 纸星星串
  // ----------------------------------------------------------

  // 手绘大地图（红星 = 爸爸工作的地方；done 态红星异常闪烁）
  const mapArt = wallPaper(texMap, 0.95, 0.7, -0.75, 1.52, -2.72, 0.02);
  // 红星闪烁光点（叠加在地图上星标位置，初始不可见）
  const matStarGlow = track(new THREE.SpriteMaterial({
    map: texGlow, color: 0xff5040, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const starGlow = new THREE.Sprite(matStarGlow);
  starGlow.position.set(-0.5, 1.56, -2.66);
  starGlow.scale.set(0.14, 0.14, 1);
  world.add(starGlow);

  // 彩虹画 / 一家三口画（爸爸为独立叠加层）/ 学校日历 / 身高刻线 / 黄便签
  wallPaper(texRainbow, 0.42, 0.32, -1.78, 1.16, -2.72, -0.03);
  const famArt = wallPaper(texFamily, 0.55, 0.42, 0.45, 1.45, -2.72, 0.025, { tapeBottom: true });
  const matDad = basic({ map: texDad, transparent: true, opacity: 1 });
  put(track(new THREE.PlaneGeometry(0.55, 0.42)), matDad, 0, 0, 0.006, 0, 0, 0, famArt.group);
  wallPaper(texCalendar, 0.36, 0.45, 1.28, 1.5, -2.72, -0.02);
  const heightArt = wallPaper(texHeight, 0.24, 1.35, 1.95, 0.9, -2.72, 0.01, { tapeBottom: true });
  heightArt.group.rotation.x = 0;                        // 身高条贴直，不卷边
  const noteArt = wallPaper(texNote, 0.15, 0.15, -0.28, 1.06, -2.72, 0.09);
  // 便签用红色图钉（不用胶带）
  put(geoSph(0.008, 8, 6), std({ color: 0xc03a3a, roughness: 0.35 }), -0.28, 1.13, -2.708);

  // 折过的照片（双段折面，立在墙根斜靠）
  const matFolded = std({ map: texFolded, roughness: 0.9, side: THREE.DoubleSide });
  const foldGeo = track(new THREE.PlaneGeometry(0.1, 0.075, 2, 1));
  {
    const pos = foldGeo.attributes.position;
    for (let i = 0; i < pos.count; i++)
      if (Math.abs(pos.getX(i)) < 0.001) pos.setZ(i, 0.012);   // 中缝拱起 = 折痕
    foldGeo.computeVertexNormals();
  }
  put(foldGeo, matFolded, -1.52, 0.045, -2.66, -0.35, 0.3, 0);

  // 散落星星贴纸（墙面点缀，金/粉两色）
  const matStarGold = std({ color: 0xf2c14a, roughness: 0.45, metalness: 0.25, emissive: 0xf2c14a, emissiveIntensity: 0.2 });
  const matStarPink = std({ color: 0xe08aa8, roughness: 0.5, emissive: 0xe08aa8, emissiveIntensity: 0.12 });
  const starSpots = [
    [-2.05, 1.72, matStarGold], [-1.35, 2.05, matStarPink], [-0.28, 1.86, matStarGold],
    [0.95, 1.06, matStarPink], [1.62, 1.98, matStarGold], [0.02, 2.18, matStarPink],
    [-1.28, 0.62, matStarGold],
  ];
  for (const [sx, sy, sm] of starSpots) {
    const st2 = put(GEO_STAR, sm, sx, sy, -2.735);
    st2.scale.setScalar(0.032);
  }

  // 手工纸星星串（横线 + 垂挂纸星，tick 轻摆）
  const garland = new THREE.Group();
  garland.position.set(-0.1, 2.32, -2.68);
  put(geoCyl(0.003, 0.003, 3.4, 6), matWire, 0, 0, 0, 0, 0, PI / 2, garland);
  const paperMats = [matStarGold, matStarPink, std({ color: 0x9ab8c9, roughness: 0.85 })];
  for (let i = 0; i < 6; i++) {
    const gx = -1.55 + i * 0.62;
    const drop = 0.08 + (i % 3) * 0.05;
    put(geoCyl(0.002, 0.002, drop, 5), matWire, gx, -drop / 2, 0, 0, 0, 0, garland);
    const st3 = put(GEO_STAR, paperMats[i % 3], gx, -drop - 0.04, 0, 0, 0, (rnd() - 0.5) * 0.4, garland);
    st3.scale.setScalar(0.042);
  }
  world.add(garland);
  anims.push((t) => {   // 纸星串轻摆（空调风一样的微晃）
    garland.rotation.x = Math.sin(t * 0.85) * 0.03;
    garland.rotation.z = Math.sin(t * 0.6 + 1.2) * 0.01;
  });

  // ----------------------------------------------------------
  // 书架储物区（右墙 x≈2.0，z∈[-1.6,-0.2]）：层板 / 书 / 信封 /
  // 门禁卡 / 月球灯 / 收纳盒 / 旧通讯器
  // ----------------------------------------------------------

  const matShelf = std({ color: 0x6b4a2e, roughness: 0.78 });
  const SX = 2.02, SZ = -0.9;
  put(geoBox(0.24, 1.5, 0.03), matShelf, SX, 0.75, SZ - 0.68);      // 侧板 ×2
  put(geoBox(0.24, 1.5, 0.03), matShelf, SX, 0.75, SZ + 0.68);
  put(geoBox(0.03, 1.5, 1.36), matShelf, 2.125, 0.75, SZ);          // 背板
  const geoBoard = geoBox(0.24, 0.035, 1.33);
  for (const by of [0.06, 0.52, 0.98, 1.44]) put(geoBoard, matShelf, SX, by, SZ);
  addAO(SX, 0.008, SZ, 0.5, 1.5);                                   // 书架贴地假阴影

  // 书脊阵列（InstancedMesh + instanceColor：有斜有正、留空隙）
  const bookPalette = [0x8b4a4a, 0x4a6b8b, 0x6b8b4a, 0xa87f4a, 0x7a5a8b, 0x9a6a5a, 0x5a7a8b, 0xc98a6a];
  const geoBook = geoBox(1, 1, 1);
  const matBook = std({ roughness: 0.85 });
  const NBOOK = 30;
  const books = new THREE.InstancedMesh(geoBook, matBook, NBOOK);
  {
    const M = new THREE.Matrix4();
    const Q = new THREE.Quaternion();
    const E = new THREE.Euler();
    const V = new THREE.Vector3();
    const SC = new THREE.Vector3();
    let bi = 0;
    for (const [shelfY, zStart, zEnd] of [[0.5375, SZ - 0.62, SZ + 0.28], [0.9975, SZ - 0.62, SZ + 0.18], [0.0775, SZ - 0.55, SZ + 0.4]]) {
      let z = zStart;
      while (z < zEnd && bi < NBOOK) {
        if (rnd() < 0.14) { z += 0.05 + rnd() * 0.06; continue; }   // 留空隙
        const bw = 0.026 + rnd() * 0.024, bh = 0.19 + rnd() * 0.09;
        const lean = rnd() < 0.16 ? (rnd() - 0.5) * 0.4 : 0;        // 偶尔斜靠
        E.set(lean, 0, 0); Q.setFromEuler(E);
        V.set(SX - 0.01, shelfY + bh / 2, z + bw / 2);
        SC.set(0.16, bh, bw);
        M.compose(V, Q, SC);
        books.setMatrixAt(bi, M);
        books.setColorAt(bi, new THREE.Color(bookPalette[Math.floor(rnd() * bookPalette.length)]));
        z += bw + 0.005;
        bi++;
      }
    }
    books.count = bi;
    books.instanceMatrix.needsUpdate = true;
    if (books.instanceColor) books.instanceColor.needsUpdate = true;
  }
  world.add(books);

  // 横放书堆（中层）+ 被压住的信封一角
  const matBookB = std({ color: 0x5a6a8a, roughness: 0.85 });
  const matBookC = std({ color: 0x9a6a5a, roughness: 0.85 });
  put(geoBox(0.17, 0.03, 0.24), matBookB, SX - 0.01, 0.555, SZ + 0.42, 0, 0.06, 0);
  put(geoBox(0.16, 0.028, 0.22), matBookC, SX - 0.005, 0.585, SZ + 0.425, 0, -0.04, 0);
  put(geoBox(0.15, 0.026, 0.2), matBookB, SX - 0.015, 0.612, SZ + 0.42, 0, 0.1, 0);
  const matEnvelope = std({ color: 0xe2d8c2, roughness: 0.9 });
  put(geoBox(0.14, 0.004, 0.1), matEnvelope, SX - 0.06, 0.545, SZ + 0.56, 0, 0.35, 0);  // 信封角露出
  // 顶层凌乱：两本平放 + 一本斜靠月球灯
  put(geoBox(0.16, 0.03, 0.22), matBookC, SX - 0.02, 1.475, SZ + 0.3, 0, 0.3, 0);
  put(geoBox(0.15, 0.028, 0.2), matBookB, SX, 1.503, SZ + 0.32, 0, 0.1, 0);
  put(geoBox(0.03, 0.24, 0.17), matBookC, SX - 0.03, 1.56, SZ - 0.18, 0.22, 0, 0);

  // 旧门禁卡（插在底层板边，半截露出微翘）
  const matKeycard = std({ map: texKeycard, roughness: 0.5 });
  const keycardMesh = put(geoBox(0.055, 0.085, 0.003), matKeycard, 1.895, 0.472, SZ + 0.62, 0.16, 0, 0.05);

  // 月球灯（书架顶层，球形暖光 emissive）
  const matMoon = std({
    color: 0xf2e2c8, roughness: 0.7,
    emissive: 0xffd9a8, emissiveIntensity: 0.75,
  });
  put(geoSph(0.07, 18, 12), matMoon, SX - 0.02, 1.545, SZ - 0.45);
  put(geoCyl(0.045, 0.055, 0.015, 12), matLampMetal, SX - 0.02, 1.465, SZ - 0.45);
  const moonLight = new THREE.PointLight(0xffd0a0, 0.8, 2.6, 1.8);
  moonLight.position.set(SX - 0.1, 1.62, SZ - 0.45);
  world.add(moonLight);
  anims.push((t) => {   // 月球灯极轻呼吸
    const p = 0.75 + Math.sin(t * 0.8) * 0.08;
    matMoon.emissiveIntensity = p;
    moonLight.intensity = 0.8 + Math.sin(t * 0.8) * 0.08;
  });

  // 小收纳盒（中层，带盖）
  const matBox = std({ color: 0x9ab8a8, roughness: 0.8 });
  put(geoBox(0.17, 0.1, 0.24), matBox, SX - 0.01, 1.048, SZ + 0.5);
  put(geoBox(0.18, 0.02, 0.25), std({ color: 0x8aa898, roughness: 0.8 }), SX - 0.01, 1.108, SZ + 0.5);

  // 旧通讯器/电话座机（底层；未接来电记录小绿屏）
  const callGroup = new THREE.Group();
  callGroup.position.set(SX - 0.02, 0.5575, SZ - 0.45);
  callGroup.rotation.y = PI / 2;                                    // 正面朝房内（-x）
  const matPhone = std({ color: 0x3a3f46, roughness: 0.5, metalness: 0.2 });
  const callBase = put(geoBox(0.17, 0.05, 0.13), matPhone, 0, 0.025, 0, 0, 0, 0, callGroup);
  put(geoBox(0.15, 0.028, 0.045), matPhone, 0, 0.062, -0.028, 0, 0, 0, callGroup);       // 听筒
  const matCalllog = basic({ map: texCalllog });
  put(track(new THREE.PlaneGeometry(0.1, 0.05)), matCalllog, 0, 0.032, 0.0665, -0.18, 0, 0, callGroup);
  world.add(callGroup);
  anims.push((t) => {   // 小绿屏待机微闪
    const b = 0.82 + (Math.sin(t * 2.6) > 0.92 ? 0.18 : 0) + Math.sin(t * 0.9) * 0.04;
    matCalllog.color.setScalar(b);
  });

  // ----------------------------------------------------------
  // 地面床边区（前部左半区）：星空地毯 / 靠垫 / 故事书 /
  // 紫色书包+小熊挂件 / 瘪气球 / 掉落彩笔
  // ----------------------------------------------------------

  const matRug = std({ map: texRug, roughness: 0.97 });
  put(track(new THREE.CircleGeometry(0.72, 36)), matRug, -0.95, 0.006, 1.75, -PI / 2, 0, 0);

  // 靠垫 ×2（压扁球，圆润布感）
  const matCush1 = std({ color: 0xc9a0a8, roughness: 0.95 });
  const matCush2 = std({ color: 0xa8b0c9, roughness: 0.95 });
  const cush1 = put(geoSph(0.16, 14, 10), matCush1, -1.58, 0.075, 1.42);
  cush1.scale.set(1, 0.48, 0.85); cush1.rotation.y = 0.5;
  const cush2 = put(geoSph(0.14, 14, 10), matCush2, -0.42, 0.065, 2.18);
  cush2.scale.set(1, 0.46, 0.9); cush2.rotation.y = -0.3;
  addAO(-1.58, 0.008, 1.42, 0.4, 0.34);
  addAO(-0.42, 0.008, 2.18, 0.36, 0.32);

  // 摊开的故事书（中缝微拱的双段面）
  const matStory = std({ map: texBook, roughness: 0.92, side: THREE.DoubleSide });
  const storyGeo = track(new THREE.PlaneGeometry(0.26, 0.18, 4, 1));
  {
    const pos = storyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, Math.max(0, 0.012 - Math.abs(x) * 0.09));      // 书脊拱起
    }
    storyGeo.computeVertexNormals();
  }
  put(storyGeo, matStory, -0.85, 0.025, 1.62, -PI / 2, 0, 0.45);

  // 紫色书包（圆角感盒体 + 翻盖 + 提带 + 前袋）+ 小熊挂件
  const bagGroup = new THREE.Group();
  bagGroup.position.set(-1.78, 0, 2.02);
  bagGroup.rotation.y = 0.55;
  bagGroup.rotation.z = -0.06;                              // 歪倒在地上
  const matBag = std({ color: 0x8a6aa8, roughness: 0.85 });
  const matBagDark = std({ color: 0x6a4f88, roughness: 0.85 });
  const bagBody = put(geoBox(0.26, 0.3, 0.14), matBag, 0, 0.16, 0, 0, 0, 0, bagGroup);
  put(geoBox(0.24, 0.13, 0.025), matBagDark, 0, 0.245, 0.078, -0.12, 0, 0, bagGroup);   // 翻盖
  put(geoBox(0.15, 0.13, 0.035), matBagDark, 0, 0.12, 0.085, 0, 0, 0, bagGroup);        // 前袋
  put(track(new THREE.TorusGeometry(0.05, 0.008, 6, 14, PI)), matBagDark, 0, 0.31, 0, 0, 0, 0, bagGroup); // 提带
  world.add(bagGroup);
  addAO(-1.78, 0.008, 2.02, 0.42, 0.36);
  // 小熊挂件（球头 + 圆柱身 + 小耳，细绳挂在翻盖边）
  const matBear = std({ color: 0xb08a5a, roughness: 0.9 });
  const bearGroup = new THREE.Group();
  bearGroup.position.set(-1.62, 0.1, 2.12);
  put(geoCyl(0.002, 0.002, 0.04, 4), matWire, 0, 0.1, 0, 0, 0, 0.3, bearGroup);   // 挂绳
  put(geoSph(0.02, 10, 8), matBear, 0, 0.06, 0, 0, 0, 0, bearGroup);              // 头
  put(geoSph(0.007, 6, 5), matBear, -0.016, 0.076, 0, 0, 0, 0, bearGroup);        // 耳 ×2
  put(geoSph(0.007, 6, 5), matBear, 0.016, 0.076, 0, 0, 0, 0, bearGroup);
  put(geoCyl(0.015, 0.017, 0.035, 10), matBear, 0, 0.02, 0, 0, 0, 0, bearGroup);  // 身
  world.add(bearGroup);

  // 角落瘪气球 ×2（压扁球 + 细绳两段折线）
  const matBalloon1 = std({ color: 0xc98a96, roughness: 0.6 });
  const matBalloon2 = std({ color: 0xd8cba8, roughness: 0.6 });
  const bl1 = put(geoSph(0.07, 12, 8), matBalloon1, -2.02, 0.02, 2.35);
  bl1.scale.set(1, 0.22, 0.8); bl1.rotation.y = 0.7;
  const bl2 = put(geoSph(0.06, 12, 8), matBalloon2, -1.76, 0.018, 2.5);
  bl2.scale.set(1, 0.2, 0.85); bl2.rotation.y = -0.4;
  // 气球细绳（两段细圆柱折线拖在地上）
  put(geoCyl(0.0015, 0.0015, 0.16, 4), matWire, -1.94, 0.006, 2.42, PI / 2, 0, 0.9);
  put(geoCyl(0.0015, 0.0015, 0.12, 4), matWire, -1.87, 0.005, 2.5, PI / 2, 0, 0.3);
  put(geoCyl(0.0015, 0.0015, 0.14, 4), matWire, -1.7, 0.005, 2.44, PI / 2, 0, -0.8);

  // 掉落彩笔 ×3（细圆柱散在地毯边）
  const crayonCols = [0xd45a5a, 0x5a7fd4, 0xd4b85a];
  const crayonSpots = [[-0.55, 1.35, 0.4], [-1.15, 2.3, 1.2], [-0.72, 2.0, -0.5]];
  for (let i = 0; i < 3; i++) {
    const [cx, cz, ra] = crayonSpots[i];
    put(geoCyl(0.005, 0.005, 0.09, 6), std({ color: crayonCols[i], roughness: 0.55 }), cx, 0.006, cz, PI / 2, 0, ra);
  }

  // ----------------------------------------------------------
  // 入口角落小氛围灯（门边小蘑菇灯，低亮度暖光）
  // ----------------------------------------------------------

  put(geoCyl(0.05, 0.06, 0.02, 12), matLampMetal, 1.98, 0.01, 2.45);
  put(geoCyl(0.012, 0.012, 0.09, 8), matLampMetal, 1.98, 0.065, 2.45);
  const matMush = std({
    color: 0xf2dfc0, roughness: 0.7,
    emissive: 0xffc9a0, emissiveIntensity: 0.7,
  });
  put(geoSph(0.055, 14, 10), matMush, 1.98, 0.125, 2.45);
  addAO(1.98, 0.008, 2.45, 0.2, 0.2);
  const entryLight = new THREE.PointLight(0xffc9a0, 0.65, 2.2, 1.8);
  entryLight.position.set(1.98, 0.22, 2.45);
  world.add(entryLight);

  // ----------------------------------------------------------
  // 窗外冷紫补光（雨夜城市反光，只从窗口方向染进来）
  // ----------------------------------------------------------

  const winLight = new THREE.PointLight(0x8a9fd4, 1.6, 5, 1.8);
  winLight.position.set(-1.9, 1.6, -0.5);
  world.add(winLight);

  // ----------------------------------------------------------
  // 金色尘埃（柔和暖尘，低透明加色混合；引擎 particles 已为 none）
  // ----------------------------------------------------------

  const DUST_N = 90;
  const dustGeo = track(new THREE.BufferGeometry());
  const dustPos = new Float32Array(DUST_N * 3);
  const dustBase = new Float32Array(DUST_N * 3);
  const dustPhase = new Float32Array(DUST_N * 2);
  for (let i = 0; i < DUST_N; i++) {
    dustBase[i * 3] = -2.0 + rnd() * 4.0;            // x∈[-2,2]
    dustBase[i * 3 + 1] = 0.25 + rnd() * 1.9;        // y∈[0.25,2.15]
    dustBase[i * 3 + 2] = -2.4 + rnd() * 4.6;        // z∈[-2.4,2.2]
    dustPhase[i * 2] = rnd() * PI * 2;
    dustPhase[i * 2 + 1] = 0.3 + rnd() * 0.5;
  }
  dustPos.set(dustBase);
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = track(new THREE.PointsMaterial({
    color: 0xffd9a0, size: 0.02, sizeAttenuation: true,
    transparent: true, opacity: 0.2,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  world.add(dust);
  anims.push((t) => {
    for (let i = 0; i < DUST_N; i++) {
      const ph = dustPhase[i * 2], sp = dustPhase[i * 2 + 1];
      dustPos[i * 3] = dustBase[i * 3] + Math.sin(t * sp * 0.6 + ph * 1.7) * 0.08;
      dustPos[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(t * sp + ph) * 0.12;
      dustPos[i * 3 + 2] = dustBase[i * 3 + 2] + Math.cos(t * sp * 0.5 + ph) * 0.08;
    }
    dustGeo.attributes.position.needsUpdate = true;
  });

  // ----------------------------------------------------------
  // 可调查物件（12 项）：registerPick + inspectables
  //   focus.pos=相机初始方位、focus.look=注视点、radius=环绕半径
  // ----------------------------------------------------------

  registerPick(cakeTier1, 'cake');
  registerPick(mapArt.mesh, 'map');
  registerPick(photoMesh, 'photo');
  registerPick(bracePick, 'bracelet');
  registerPick(pinPick, 'hairpin');
  registerPick(screenMesh, 'terminal');
  registerPick(callBase, 'calllog');
  registerPick(bagBody, 'backpack');
  registerPick(keycardMesh, 'keycard');
  registerPick(famArt.mesh, 'family-drawing');
  registerPick(cardMesh, 'card');
  registerPick(glassMesh, 'window');

  const inspectables = [
    { id: 'cake', prompt: '蛋糕',
      pos: [cakeX, 0.86, cakeZ],
      focus: { pos: [cakeX, 1.28, -0.32], look: [cakeX, 0.88, cakeZ], radius: 0.72 } },
    { id: 'map', prompt: '爸爸工作的地方',
      pos: [-0.75, 1.52, -2.72],
      focus: { pos: [-0.75, 1.46, -1.58], look: [-0.75, 1.52, -2.72], radius: 1.2 } },
    { id: 'photo', prompt: '相框照片',
      pos: [0.02, 0.86, -1.3],
      focus: { pos: [0.06, 1.12, -0.72], look: [0.02, 0.86, -1.3], radius: 0.62 } },
    { id: 'bracelet', prompt: '记忆腕带',
      pos: [-0.02, 0.8, -0.82],
      focus: { pos: [-0.02, 1.14, -0.4], look: [-0.02, 0.79, -0.82], radius: 0.5 } },
    { id: 'hairpin', prompt: '发卡',
      pos: [-0.75, 0.47, -0.02],
      focus: { pos: [-1.32, 0.82, -0.18], look: [-0.75, 0.47, -0.02], radius: 0.62 } },
    { id: 'terminal', prompt: '平板终端',
      pos: [0.48, 0.9, -0.72],
      focus: { pos: [0.6, 1.26, -0.12], look: [0.48, 0.88, -0.72], radius: 0.68 } },
    { id: 'calllog', prompt: '旧通讯器',
      pos: [1.98, 0.59, -1.35],
      focus: { pos: [1.38, 0.92, -1.3], look: [1.98, 0.59, -1.35], radius: 0.9 } },
    { id: 'backpack', prompt: '紫色书包',
      pos: [-1.78, 0.24, 2.02],
      focus: { pos: [-1.22, 0.86, 1.55], look: [-1.78, 0.22, 2.02], radius: 0.85 } },
    { id: 'keycard', prompt: '旧门禁卡',
      pos: [1.895, 0.47, -0.28],
      focus: { pos: [1.34, 0.82, -0.28], look: [1.895, 0.47, -0.28], radius: 0.72 } },
    { id: 'family-drawing', prompt: '一家三口',
      pos: [0.45, 1.45, -2.72],
      focus: { pos: [0.45, 1.4, -1.66], look: [0.45, 1.45, -2.72], radius: 1.1 } },
    { id: 'card', prompt: '画到一半的贺卡',
      pos: [-0.55, 0.79, -0.52],
      focus: { pos: [0.08, 1.32, -0.18], look: [-0.55, 0.79, -0.52], radius: 0.72 } },
    { id: 'window', prompt: '雨夜窗',
      pos: [-2.24, 1.5, -0.5],
      focus: { pos: [-1.15, 1.5, -0.5], look: [-2.24, 1.5, -0.5], radius: 1.45 } },
  ];

  // ----------------------------------------------------------
  // 碰撞体（玩家半径 0.25，引擎负责推出）
  // ----------------------------------------------------------

  const colliders = [
    { box: [-1.1, -1.43, 0.8, -0.48] },        // 生日桌
    { x: -0.15, z: -1.85, r: 0.28 },           // 爸爸空椅
    { x: -0.6, z: -0.05, r: 0.28 },            // 小满椅
    { box: [1.75, -1.65, 2.25, -0.15] },       // 书架
    { x: 0.62, z: -1.32, r: 0.12 },            // 台灯底座（桌面上，保险用）
    { x: 1.98, z: 2.45, r: 0.1 },              // 入口小氛围灯
  ];

  // ----------------------------------------------------------
  // 状态机：waiting（默认）→ voiced（生日语音后）→ done（调查完成）
  //   全部变化幂等：重复调用同一状态不重复动画
  // ----------------------------------------------------------

  const st = {
    name: 'waiting',
    voiced: false, done: false,
    termMode: 'call',        // 平板屏：call=待机呼叫 / flash=闪断 / snow=稳定雪花
    termT: 0, snowT: 0, snowI: 0,
    strFlashAt: -1,          // 串灯整体闪一次的起始时刻
    braceletOn: false,       // 腕带呼吸微闪开关
    bldFade: -1,             // 窗外楼淡出进度（0→1，-1=未开始）
    dadFade: -1,             // 一家三口画上爸爸淡出进度
    starOn: false,           // 地图红星异常闪烁开关
    lampK: 1, lampTarget: 1, // 台灯亮度系数（done 态轻微变暗）
    bandT: -1,               // 交通光带扫过进度计时
    nextBand: 3.5 + rnd() * 5,
    lastT: 0,
  };
  const snowFrames = [texSnow1, texSnow2, texSnow3];

  function setState(name) {
    if (name === 'waiting') { st.name = 'waiting'; return; }   // 默认态，无副作用
    if (name === 'voiced' && !st.voiced) {
      st.voiced = true; st.name = 'voiced';
      matPhoto.map = texPhotoNoise; matPhoto.needsUpdate = true;   // 照片爸爸位置变噪点
      st.termMode = 'flash'; st.termT = 0;                         // 平板闪断后转雪花
      st.strFlashAt = st.lastT;                                    // 串灯整体闪一次
      st.braceletOn = true;                                        // 腕带开始呼吸微闪
    }
    if (name === 'done' && !st.done) {
      st.done = true; st.name = 'done';
      st.voiced = true;
      st.bldFade = 0;                                              // 窗外一栋楼缓缓消失
      st.dadFade = 0;                                              // 一家三口画上爸爸淡出
      st.starOn = true;                                            // 地图红星异常闪烁
      st.lampTarget = 0.72;                                        // 台灯轻微变暗
      // done 直达时也保证 voiced 的视觉结果（幂等补齐）
      if (matPhoto.map !== texPhotoNoise) { matPhoto.map = texPhotoNoise; matPhoto.needsUpdate = true; }
      if (st.termMode === 'call') { st.termMode = 'snow'; }
      st.braceletOn = true;
    }
  }

  // ----------------------------------------------------------
  // tick 汇总（引擎以 tick(t, dt) 调用）
  // ----------------------------------------------------------

  function tick(t, dt) {
    st.lastT = t;
    for (const f of anims) f(t, dt);

    // 平板：闪断 2-3 次 → 稳定雪花（voiced）
    if (st.termMode === 'flash') {
      st.termT += dt;
      const ph = Math.floor(st.termT / 0.13);
      matScreen.map = (ph % 2 === 0) ? texSnow1 : texDark;
      matScreen.needsUpdate = true;
      matScreen.color.setScalar(1);
      if (st.termT > 0.85) { st.termMode = 'snow'; st.snowT = 0; }
    } else if (st.termMode === 'snow') {
      st.snowT += dt;
      if (st.snowT > 0.12) {                 // 三帧雪花循环 = 信号干扰抖动
        st.snowT = 0;
        st.snowI = (st.snowI + 1) % 3;
        matScreen.map = snowFrames[st.snowI];
        matScreen.needsUpdate = true;
      }
      matScreen.color.setScalar(0.92 + Math.sin(t * 9.7) * 0.08);
    }

    // 串灯整体闪一次（voiced 触发，0.7s 内闪两次后恢复）
    if (st.strFlashAt >= 0) {
      const p = (t - st.strFlashAt) / 0.7;
      if (p >= 1) { matBulbStr.emissiveIntensity = 1.2; st.strFlashAt = -1; }
      else matBulbStr.emissiveIntensity = 1.2 + Math.abs(Math.sin(p * PI * 2)) * 2.2 * (1 - p);
    }

    // 腕带呼吸式微闪（voiced 起）
    if (st.braceletOn)
      matBrace.emissiveIntensity = 0.3 + 0.28 * (0.5 + 0.5 * Math.sin(t * 2.4));

    // 窗外一栋楼缓缓淡出消失（done，2s）
    if (st.bldFade >= 0 && st.bldFade < 1) {
      st.bldFade = Math.min(1, st.bldFade + dt / 2);
      matBld.opacity = 1 - st.bldFade;
      if (st.bldFade >= 1) bldMesh.visible = false;
    }

    // 一家三口画上爸爸淡出消失（done，1.5s）
    if (st.dadFade >= 0 && st.dadFade < 1) {
      st.dadFade = Math.min(1, st.dadFade + dt / 1.5);
      matDad.opacity = 1 - st.dadFade;
    }

    // 大地图红星变异常闪烁光点（done 起，不规则抖闪）
    if (st.starOn)
      matStarGlow.opacity = Math.min(0.9,
        0.25 + 0.5 * Math.abs(Math.sin(t * 6.3)) + 0.3 * Math.abs(Math.sin(t * 17.7)));

    // 台灯轻微变暗（done；平滑趋近）
    if (st.lampK !== st.lampTarget) {
      st.lampK += (st.lampTarget - st.lampK) * Math.min(1, dt * 1.5);
      if (Math.abs(st.lampK - st.lampTarget) < 0.005) st.lampK = st.lampTarget;
      deskLight.intensity = 3.4 * st.lampK;
      matShade.emissiveIntensity = 0.8 * st.lampK;
    }

    // 交通灯光带：每 7-13 秒随机一道，0.8s 横向扫过窗面
    if (st.bandT < 0 && t >= st.nextBand) st.bandT = 0;
    if (st.bandT >= 0) {
      st.bandT += dt;
      const p = st.bandT / 0.8;
      if (p >= 1) {
        st.bandT = -1;
        matBand.opacity = 0;
        st.nextBand = t + 7 + rnd() * 6;
      } else {
        bandMesh.position.z = -1.9 + p * 2.8;      // 沿窗面横扫
        matBand.opacity = Math.sin(p * PI) * 0.8;
      }
    }
  }

  setState('waiting');   // 初始默认态

  return { tick, setState, colliders, inspectables };
}
