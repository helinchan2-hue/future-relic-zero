// ============================================================
// rooms/hospital.js — 儿童手术室 · 真实 3D 房间构建器
// 角色标签：场景美术_AgentA（rooms/hospital.js）
//
// 契约（engine3d.js 房间模式，与 rooms/birthday.js 完全一致，冻结勿改）：
//   buildRoom(THREE, world, track, { cfg, registerPick })
//     world：房间内容全部 add 进该 Group
//     track(res)：注册 Geometry / Material / Texture，统一 dispose
//     registerPick(mesh, id)：把某个 Mesh 注册为可点击的调查物件
//   返回 { tick(t, dt), setState(name), colliders, inspectables }
//     ※ 引擎实际以 tick(t, dt) 调用（t=累计秒）
//   ※ 另挂 default 导出指向同一函数（与具名导出同一实现，双入口兼容）
//
// 冻结坐标（docs/HOSPITAL_ROOM_REDESIGN.md §二，与 chars/guqinghe.js 共用）：
//   房间净 x∈[-2.25,2.25]（4.5m）、z∈[-2.75,2.75]（5.5m）、高 2.8m
//   门：前墙 z=+2.75 的 x≈1.6（走廊门，带小玻璃窗；返回热点由引擎放置）
//   手术台：中心 (-0.2, 台面≈0.85, -0.9)，1.9×0.7m，头端朝 -z（z≈-1.85）
//   无影灯：双铰接臂+圆盘灯头，中心 (-0.2, 2.1, -0.9)，备用电减光
//   麻醉机：(-1.25, 0, -1.7)，侧面小太阳贴纸 (-1.42,0.85,-1.55)
//   顾清禾站位 (-1.05,0,-1.15)（人偶由 chars/guqinghe.js 叠放，本文件不建）
//   监护仪推车：(0.85, 0, -1.15)，屏显波形
//   能源告警屏：后墙 (0.6, 1.7, -2.73)
//   储物柜：右墙 x≈+2.0，z∈[0.2,1.4]；手机在柜顶 (1.85,1.32,0.75)
//   器械车：(-1.35, 0, -0.35)；外间安抚角：(-1.55,~,1.55)
//   窗：左墙 x=-2.25，开洞 z∈[-0.9,1.1]、y∈[1.0,2.1]
//
// 叙事基调：白噪当夜 23:51，三家医院备用能源告急。一台刚结束的儿童手术，
//   患者已转运；她独自守在只剩十二分钟的手术室里。
//   克制、临床、深夜备用电源的脆弱感；禁用赛博朋克霓虹滥光。
// 预算：三角形 ≤80k；canvas 纹理 ≤512（窗外夜景 1024×512 例外）。
// 灯光：PointLight ≤6 + 引擎环境光；禁止 Bloom/后期；假阴影 AO。
// ============================================================

export function buildRoom(THREE, world, track, { cfg, registerPick }) {
  const anims = [];               // tick 动画回调集合
  const PI = Math.PI;
  const TT = 0.85;                // 手术台台面高度基准（冻结）

  // ----------------------------------------------------------
  // 基础工具
  // ----------------------------------------------------------

  // 确定性伪随机（夜景窗灯/纹理斑驳等，避免每次刷新布局跳动）
  let _seed = 20490727;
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

  // ----------------------------------------------------------
  // 程序化纹理绘制
  // ----------------------------------------------------------

  // 抗菌墙板：浅青灰底 + 细网格拼缝 + 极淡消毒水渍
  const texWall = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c3d6cf'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,150,140,0.5)'; g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, w - 1, h - 1);                       // 板缝
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.10)';                     // 板面高光一侧
    g.fillRect(2, 2, w - 4, 5);
    g.fillStyle = 'rgba(140,165,155,0.10)';                     // 淡淡水渍斑
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 6 + rnd() * 12, 0, PI * 2); g.fill(); }
  }, 6, 3);

  // PVC 地板：青灰卷材 + 焊缝线 + 细噪点（反光弱）
  const texFloor = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9fb3ab'; g.fillRect(0, 0, w, h);
    // 细噪点（卷材颗粒感）
    for (let i = 0; i < 900; i++) {
      const v = 150 + rnd() * 40;
      g.fillStyle = `rgba(${v},${v + 8},${v + 2},${0.06 + rnd() * 0.08})`;
      g.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
    // 焊缝线（横竖各两条，焊线两侧轻微色差）
    for (const p of [w * 0.33, w * 0.66]) {
      g.fillStyle = 'rgba(90,110,102,0.5)'; g.fillRect(0, p, w, 2);
      g.fillStyle = 'rgba(210,225,218,0.35)'; g.fillRect(0, p + 2, w, 1);
      g.fillStyle = 'rgba(90,110,102,0.5)'; g.fillRect(p, 0, 2, h);
      g.fillStyle = 'rgba(210,225,218,0.35)'; g.fillRect(p + 2, 0, 1, h);
    }
    // 推车滚轮淡痕
    g.strokeStyle = 'rgba(80,98,92,0.12)'; g.lineWidth = 5;
    g.beginPath(); g.arc(w * 0.4, h * 0.5, w * 0.28, 0.4, 2.2); g.stroke();
  }, 2, 2);

  // 天花板：方板拼缝 + 一块深色回风口
  const texCeil = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#cfd8d3'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(130,150,142,0.55)'; g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, w - 1, h - 1);
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
    g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  }, 4, 4);

  // 玻璃雨痕（透明底：竖向水痕 + 圆滴；医院夜雨，比生日房更密更冷）
  const texRain = canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const x0 = rnd() * w, y0 = rnd() * h * 0.35, len = 70 + rnd() * (h - y0 - 40);
      const grad = g.createLinearGradient(x0, y0, x0, y0 + len);
      grad.addColorStop(0, 'rgba(185,215,225,0)');
      grad.addColorStop(0.3, 'rgba(185,215,225,0.36)');
      grad.addColorStop(1, 'rgba(175,205,220,0.10)');
      g.strokeStyle = grad; g.lineWidth = 1 + rnd() * 1.8;
      g.beginPath(); g.moveTo(x0, y0);
      g.bezierCurveTo(x0 + (rnd() - 0.5) * 12, y0 + len * 0.4, x0 + (rnd() - 0.5) * 12, y0 + len * 0.7, x0 + (rnd() - 0.5) * 8, y0 + len);
      g.stroke();
    }
    for (let i = 0; i < 80; i++) {
      const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 2.4;
      g.fillStyle = 'rgba(200,225,235,0.5)';
      g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.6)';
      g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, PI * 2); g.fill();
    }
  });

  // 窗外远景：雨夜天空（1024×512 例外尺寸）：冷青黑 + 云底城市微光
  const texSky = canvasTex(1024, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#07121a');
    sky.addColorStop(0.55, '#0e1e28');
    sky.addColorStop(0.85, '#16303a');
    sky.addColorStop(1, '#1d3c44');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // 云底被城市备用灯染出的一线弱光（压得很低，无霓虹感）
    const glow = g.createLinearGradient(0, h * 0.55, 0, h);
    glow.addColorStop(0, 'rgba(120,160,170,0)');
    glow.addColorStop(1, 'rgba(130,165,165,0.20)');
    g.fillStyle = glow; g.fillRect(0, h * 0.55, w, h * 0.45);
    // 雨幕斜丝（极淡）
    g.strokeStyle = 'rgba(160,190,205,0.06)'; g.lineWidth = 1;
    for (let i = 0; i < 110; i++) {
      const x = rnd() * w, y = rnd() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5, y + 24); g.stroke();
    }
  });

  // 远楼剪影层（医院楼群：窗灯部分熄、部分应急琥珀、个别红闪位）
  const texFar = canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let x = 0;
    while (x < w) {
      const bw = 40 + rnd() * 52, bh = h * 0.34 + rnd() * h * 0.36, by = h - bh;
      g.fillStyle = '#0d1a20';
      g.fillRect(x, by, bw, bh);
      // 住院楼规整窗阵：备用电下大半熄，少量琥珀应急窗，个别红色警示窗
      const cols = Math.floor(bw / 13), rowsN = Math.floor(bh / 17);
      for (let cx = 0; cx < cols; cx++)
        for (let cy = 0; cy < rowsN; cy++) {
          const r = rnd();
          if (r < 0.10) {
            g.fillStyle = 'rgba(255,196,120,0.65)';
            g.fillRect(x + 3 + cx * 13, by + 5 + cy * 17, 4, 6);
          } else if (r < 0.135) {
            g.fillStyle = 'rgba(225,80,66,0.7)';
            g.fillRect(x + 3 + cx * 13, by + 5 + cy * 17, 4, 6);
          }
        }
      x += bw + 4 + rnd() * 10;
    }
    // 其中一栋楼顶：暗红医院十字（克制的小标识，不发光泛滥）
    g.fillStyle = 'rgba(200,60,50,0.75)';
    g.fillRect(w * 0.62, h * 0.22, 14, 5);
    g.fillRect(w * 0.62 + 4.5, h * 0.22 - 4.5, 5, 14);
  });

  // 近楼剪影层（更深色，急诊入口雨棚一线暖光）
  const texNear = canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let x = -6;
    while (x < w) {
      const bw = 56 + rnd() * 60, bh = h * 0.4 + rnd() * h * 0.38, by = h - bh;
      g.fillStyle = '#081218';
      g.fillRect(x, by, bw, bh);
      const cols = Math.floor(bw / 15), rowsN = Math.floor(bh / 18);
      for (let cx = 0; cx < cols; cx++)
        for (let cy = 0; cy < rowsN; cy++) {
          const r = rnd();
          if (r < 0.13) {
            g.fillStyle = 'rgba(255,200,125,0.8)';
            g.fillRect(x + 4 + cx * 15, by + 6 + cy * 18, 5, 7);
          } else if (r < 0.17) {
            g.fillStyle = 'rgba(230,85,70,0.85)';
            g.fillRect(x + 4 + cx * 15, by + 6 + cy * 18, 5, 7);
          }
        }
      // 底部雨棚暖光带（急诊入口）
      if (rnd() < 0.5) {
        g.fillStyle = 'rgba(255,205,140,0.28)';
        g.fillRect(x + 4, h - 8, bw - 8, 5);
      }
      x += bw + 8 + rnd() * 18;
    }
  });

  // 红色径向光晕（告警屏红晕贴片 / 门缝红光 / 楼群红闪点共用）
  const texRedGlow = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rg = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255,72,56,0.85)');
    rg.addColorStop(0.45, 'rgba(235,60,48,0.30)');
    rg.addColorStop(1, 'rgba(220,55,45,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });

  // 窗边地面冷色光斑（雨夜反光，贴地）
  const texColdSpot = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rg = g.createRadialGradient(128, 128, 8, 128, 128, 124);
    rg.addColorStop(0, 'rgba(120,160,190,0.42)');
    rg.addColorStop(0.55, 'rgba(115,155,185,0.18)');
    rg.addColorStop(1, 'rgba(110,150,180,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });

  // 小太阳贴纸：纸底 + 蜡笔太阳笑脸 + 拇指磨毛的边缘（儿童患者送的那枚）
  const texSun = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    // 圆角纸片底（微泛黄）
    g.fillStyle = '#f6efdc';
    g.beginPath(); g.arc(64, 64, 56, 0, PI * 2); g.fill();
    // 蜡笔太阳光芒（8 道，长短不齐的孩子手笔）
    g.strokeStyle = '#e8a94e'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + 0.12, r1 = 26, r2 = 34 + (i % 3) * 3;
      g.beginPath();
      g.moveTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1);
      g.lineTo(64 + Math.cos(a) * r2, 64 + Math.sin(a) * r2);
      g.stroke();
    }
    // 太阳脸（暖黄圆 + 笑眼笑嘴）
    g.fillStyle = '#f2c14a';
    g.beginPath(); g.arc(64, 64, 24, 0, PI * 2); g.fill();
    g.strokeStyle = '#a0642a'; g.lineWidth = 3;
    for (const ex of [55, 73]) {                       // 两只笑眼（小弧）
      g.beginPath(); g.arc(ex, 60, 4, PI * 1.15, PI * 1.85); g.stroke();
    }
    g.beginPath(); g.arc(64, 68, 9, PI * 0.2, PI * 0.8); g.stroke();   // 笑嘴
    // 边缘磨毛：纸边被拇指长期摩挲的毛糙感（沿圆周断续擦除 + 局部泛白）
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) {
      const a = rnd() * PI * 2, rr = 50 + rnd() * 7;
      g.beginPath(); g.arc(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, 2 + rnd() * 3.5, 0, PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    // 右下角重点磨白（她惯用拇指的位置）
    const rub = g.createRadialGradient(92, 94, 2, 92, 94, 22);
    rub.addColorStop(0, 'rgba(255,252,240,0.55)');
    rub.addColorStop(1, 'rgba(255,252,240,0)');
    g.fillStyle = rub; g.fillRect(70, 72, 44, 44);
  });

  // 麻醉机手写标签：美纹纸胶带底 + 手写「清禾」
  const texLabel = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#e8e2ce'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(190,180,150,0.5)'; g.fillRect(0, h - 6, w, 6);   // 下缘翘起阴影
    g.fillStyle = '#4a5560'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
    g.save(); g.translate(w / 2, 42); g.rotate(-0.03);
    g.fillText('清禾', 0, 0); g.restore();
    g.textAlign = 'left';
  });

  // 交接小册封面：写满备注 + 夹着写了一半的便签
  const texBook = canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = '#d8e2dc'; g.fillRect(0, 0, w, h);              // 浅青封面
    g.strokeStyle = 'rgba(90,110,100,0.6)'; g.lineWidth = 2;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#44554e'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center';
    g.fillText('交接记录', w / 2, 26);
    // 密密的横线备注（手写感抖线）
    g.strokeStyle = 'rgba(70,90,82,0.55)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(14, 42 + i * 10);
      g.lineTo(14 + (60 + ((i * 41) % 40)), 42 + i * 10 + (rnd() - 0.5) * 2); g.stroke();
    }
    g.textAlign = 'left';
  });
  // 夹在册子里的便签（写了一半）
  const texNoteHalf = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#f2df8a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6a5a3a'; g.font = 'bold 13px sans-serif';
    g.fillText('3床术后', 6, 20);
    g.fillText('记得问', 6, 38);
    g.strokeStyle = 'rgba(106,90,58,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(6, 50); g.lineTo(34, 51); g.stroke();  // 半行字戛然而止
  });

  // 儿童腕带：只有编号，没有姓名（患者已转运）
  const texBand = canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = '#eef0ee'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5a6a72'; g.font = 'bold 15px monospace'; g.textAlign = 'center';
    g.fillText('P-2049-0717', w / 2, 21);
    // 小条码（装饰性竖线组）
    g.fillStyle = '#3a444a';
    for (let i = 0; i < 9; i++) g.fillRect(8 + i * 3, 6, (i % 3 === 0 ? 2 : 1), 20);
    g.textAlign = 'left';
  });

  // 走廊门玻璃：走廊深处 + 顶部应急红灯光晕 + 地面红色反光亮带
  const texDoorGlass = canvasTex(128, 192, (g, w, h) => {
    g.fillStyle = '#0c0d10'; g.fillRect(0, 0, w, h);
    // 走廊纵深（尽头门框 + 侧墙透视线）
    g.strokeStyle = 'rgba(120,110,110,0.4)'; g.lineWidth = 2;
    g.strokeRect(w * 0.3, h * 0.28, w * 0.4, h * 0.5);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w * 0.3, h * 0.28);
    g.moveTo(w, 0); g.lineTo(w * 0.7, h * 0.28); g.stroke();
    // 顶部应急红灯（一团克制的红晕）
    const rg = g.createRadialGradient(w * 0.5, h * 0.16, 2, w * 0.5, h * 0.16, 40);
    rg.addColorStop(0, 'rgba(255,80,64,0.9)');
    rg.addColorStop(0.4, 'rgba(230,60,50,0.35)');
    rg.addColorStop(1, 'rgba(220,55,45,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h * 0.6);
    // 地面红色反光亮带
    const fg = g.createLinearGradient(0, h * 0.72, 0, h);
    fg.addColorStop(0, 'rgba(230,70,55,0.0)');
    fg.addColorStop(1, 'rgba(230,70,55,0.30)');
    g.fillStyle = fg; g.fillRect(w * 0.24, h * 0.72, w * 0.52, h * 0.28);
    // 尽头门上一粒绿色备用电源指示
    g.fillStyle = 'rgba(120,230,150,0.85)';
    g.beginPath(); g.arc(w * 0.62, h * 0.46, 2.5, 0, PI * 2); g.fill();
  });

  // 医疗气体面板（后墙麻醉机上方：氧/空/吸引三只插座 + 标签）
  const texGasPanel = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#b9c8c2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,110,102,0.7)'; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6);
    const cols = ['#3a7ac8', '#e8e4da', '#e8c94a'];
    const names = ['氧', '空', '吸'];
    for (let i = 0; i < 3; i++) {
      const cx = 28 + i * 36;
      g.fillStyle = '#6a7a72';
      g.beginPath(); g.arc(cx, 26, 11, 0, PI * 2); g.fill();
      g.fillStyle = cols[i];
      g.beginPath(); g.arc(cx, 26, 7, 0, PI * 2); g.fill();
      g.fillStyle = '#44554e'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center';
      g.fillText(names[i], cx, 52);
    }
    g.textAlign = 'left';
  });

  // 儿童贴纸墙两枚（星星 / 小鲸鱼，安抚角墙面）
  const texKidStar = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#f6efdc'; g.beginPath(); g.arc(32, 32, 26, 0, PI * 2); g.fill();
    g.fillStyle = '#e8a04a'; g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 15 : 6.5, a = (i / 10) * PI * 2 - PI / 2;
      const x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill();
  });
  const texKidWhale = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#e8f0f2'; g.beginPath(); g.arc(32, 32, 26, 0, PI * 2); g.fill();
    // 圆圆小鲸鱼（身体 + 尾鳍 + 水花）
    g.fillStyle = '#7fb2c9';
    g.beginPath(); g.ellipse(30, 36, 15, 10, 0, 0, PI * 2); g.fill();
    g.beginPath(); g.moveTo(43, 34); g.lineTo(52, 28); g.lineTo(50, 38); g.closePath(); g.fill();
    g.fillStyle = '#2a4a5a';
    g.beginPath(); g.arc(24, 34, 2, 0, PI * 2); g.fill();
    g.strokeStyle = '#7fb2c9'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(28, 24); g.quadraticCurveTo(26, 16, 20, 14);
    g.moveTo(30, 24); g.quadraticCurveTo(32, 15, 38, 14); g.stroke();
  });

  // 假阴影 AO：共享径向渐变纹理（中心深 → 边缘透明）
  const texAO = canvasTex(128, 128, (g, w, h) => {
    const rg = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    rg.addColorStop(0, 'rgba(0,0,0,0.36)');
    rg.addColorStop(0.55, 'rgba(0,0,0,0.18)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const matAO = basic({
    map: texAO, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1,   // 防与地板 z-fight
  });
  const geoAO = track(new THREE.PlaneGeometry(1, 1));
  // 在 (x,y,z) 放置 w×d 的椭圆假阴影
  function addAO(x, y, z, w, d) {
    const m = put(geoAO, matAO, x, y, z, -PI / 2, 0, 0);
    m.scale.set(w, d, 1);
    return m;
  }

  // ----------------------------------------------------------
  // 动态屏幕纹理：监护仪波形 / 能源告警屏 / 手机屏
  //   三张 canvas 在 tick 中按需重绘 + needsUpdate
  // ----------------------------------------------------------

  // ---- 监护仪屏幕（512×256）：ECG + SpO2 双曲线滚动，电池模式 ----
  const texMon = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#04100c'; g.fillRect(0, 0, w, h); });
  const monG = texMon.image.getContext('2d');

  // 单周期 ECG 波形（p∈[0,1)：P-QRS-T 简化形）
  function ecgWave(p) {
    if (p < 0.12) return Math.sin((p / 0.12) * PI) * 0.12;            // P 波
    if (p < 0.20) return 0;
    if (p < 0.24) return -((p - 0.20) / 0.04) * 0.18;                 // Q
    if (p < 0.30) return -0.18 + ((p - 0.24) / 0.06) * 1.18;          // R 升支
    if (p < 0.36) return 1.0 - ((p - 0.30) / 0.06) * 1.25;            // R 降支→S
    if (p < 0.42) return -0.25 + ((p - 0.36) / 0.06) * 0.25;
    if (p < 0.55) return 0;
    if (p < 0.75) return Math.sin(((p - 0.55) / 0.2) * PI) * 0.22;    // T 波
    return 0;
  }

  // 监护仪整屏重绘（t=累计秒；glitch 强度由状态机决定）
  function drawMonitor(t) {
    const g = monG, w = 512, h = 256;
    const stable = st.name === 'dawn';                                // dawn：市电稳定波形
    const lineP = st.lineGlitchAt >= 0 ? (t - st.lineGlitchAt) / 3.0 : -1;  // line：一次长 glitch（3s）
    const longGlitch = lineP >= 0 && lineP < 1 && !stable;
    const micro = !stable && !longGlitch && (t % 10) < 0.35;          // alert：每 ~10s 一次微不稳

    g.fillStyle = '#04100c'; g.fillRect(0, 0, w, h);
    // 淡网格
    g.strokeStyle = 'rgba(90,200,170,0.07)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

    // 顶栏：电池模式 + 电量 + 读数
    g.fillStyle = '#0a1c15'; g.fillRect(0, 0, w, 30);
    g.fillStyle = stable ? '#8fd8b0' : '#e8c94a';
    g.font = 'bold 15px sans-serif';
    g.fillText(stable ? '市电供电' : '电池模式', 10, 20);
    // 电池图标
    g.strokeStyle = stable ? '#8fd8b0' : '#e8c94a'; g.lineWidth = 2;
    g.strokeRect(86, 8, 26, 14); g.fillRect(113, 12, 3, 6);
    g.fillRect(89, 11, stable ? 20 : 9, 8);
    g.fillStyle = '#5fd4a0'; g.font = 'bold 20px monospace'; g.textAlign = 'right';
    g.fillText('HR 128', w - 160, 23);
    g.fillStyle = '#6fc8d8';
    g.fillText('SpO2 98', w - 12, 23);
    g.textAlign = 'left';

    // ECG 轨迹（绿色；滚动相位随 t 前进；长 glitch 时塌成噪声平线）
    const baseY = 105, amp = longGlitch ? 55 * Math.max(0, 1 - lineP * 1.6) : 55;
    g.strokeStyle = '#5fd4a0'; g.lineWidth = 2.5; g.lineJoin = 'round';
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const ph = (x / w * 3 + t * 0.9) % 1;
      let y = baseY - ecgWave(ph) * amp;
      if (longGlitch) y += (rnd() - 0.5) * 26 * lineP;                // 长 glitch：抖动噪声
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
    // SpO2 容积波（青色圆顶脉冲，跟随同一相位）
    const baseY2 = 195;
    g.strokeStyle = '#6fc8d8'; g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const ph = (x / w * 3 + t * 0.9) % 1;
      let v = ph < 0.3 ? Math.sin((ph / 0.3) * PI * 0.5) : Math.max(0, 1 - (ph - 0.3) / 0.5);
      if (longGlitch) v *= Math.max(0, 1 - lineP * 1.4);
      const y = baseY2 - v * 34 + (longGlitch ? (rnd() - 0.5) * 10 * lineP : 0);
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();

    // 微不稳 glitch：两条水平撕裂噪带（白噪冻结伏笔）
    if (micro) {
      for (let i = 0; i < 2; i++) {
        const y = 40 + rnd() * 180;
        g.fillStyle = 'rgba(200,240,220,0.30)';
        g.fillRect(rnd() * w * 0.5, y, 60 + rnd() * 120, 2 + rnd() * 3);
      }
      g.fillStyle = 'rgba(4,16,12,0.7)';
      g.fillRect(rnd() * w * 0.6, 40 + rnd() * 180, 80 + rnd() * 80, 3);
    }
    // 长 glitch：满屏雪花 + 红绿撕裂行 + 底部警告条
    if (longGlitch) {
      for (let i = 0; i < 320; i++) {
        const v = 60 + rnd() * 160;
        g.fillStyle = `rgba(${v * 0.6},${v},${v * 0.8},${0.25 + rnd() * 0.4})`;
        g.fillRect(rnd() * w, 32 + rnd() * (h - 32), 2 + rnd() * 5, 1 + rnd() * 3);
      }
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? 'rgba(95,212,160,0.35)' : 'rgba(224,73,90,0.3)';
        g.fillRect(0, 32 + rnd() * (h - 40), w, 1 + rnd() * 3);
      }
      g.fillStyle = 'rgba(224,73,90,0.85)'; g.font = 'bold 13px monospace';
      g.fillText('-- SIGNAL LOST --', w / 2 - 62, h - 12);
    }
  }

  // ---- 能源告警屏（512×256）：红色告警 / 卡住帧 / 市电恢复三态 ----
  const texAlert = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#180808'; g.fillRect(0, 0, w, h); });
  const alertG = texAlert.image.getContext('2d');

  // mode: 'alert'（倒计时 secs）/ 'line'（09:47 卡住）/ 'dawn'（市电恢复）
  function drawAlert(mode, secs) {
    const g = alertG, w = 512, h = 256;
    if (mode === 'dawn') {
      // 暖绿「00:25 市电恢复」
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0e1c12'); bg.addColorStop(1, '#162c1a');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#6fc88f'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#9fd8b0'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
      g.fillText('澜城儿童医学中心 · 能源状态', w / 2, 44);
      g.fillStyle = '#c8ecd2'; g.font = 'bold 64px monospace';
      g.fillText('00:25', w / 2, 128);
      g.fillStyle = '#bfe8c8'; g.font = 'bold 34px sans-serif';
      g.fillText('市电恢复', w / 2, 180);
      g.fillStyle = '#7fb892'; g.font = '18px sans-serif';
      g.fillText('备用电源已退出 · 手术部供电正常', w / 2, 222);
    } else {
      // 红色告警：23:51 备用电源切换 + 倒计时（line 态卡死在 09:47）
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#1c0808'); bg.addColorStop(1, '#2e0d0a');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#c8453a'; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#e86a5a'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
      g.fillText('澜城儿童医学中心 · 能源告警', w / 2, 44);
      g.fillStyle = '#ffd8d0'; g.font = 'bold 40px sans-serif';
      g.fillText('23:51 备用电源切换', w / 2, 96);
      // 倒计时大数字
      const mm = String(Math.floor(secs / 60)).padStart(2, '0');
      const ss = String(secs % 60).padStart(2, '0');
      g.fillStyle = mode === 'line' ? '#e88a7a' : '#ff9a88'; g.font = 'bold 72px monospace';
      g.fillText(mm + ':' + ss, w / 2, 178);
      g.fillStyle = '#c86a5a'; g.font = '18px sans-serif';
      g.fillText(mode === 'line' ? '手术部 3 号间 · 倒计时信号中断' : '手术部 3 号间 · 备用电源剩余', w / 2, 222);
      if (mode === 'line') {
        // 卡住帧：数字下方一道撕裂亮线 + 噪点（记忆层扰动的定格）
        g.fillStyle = 'rgba(255,150,130,0.5)'; g.fillRect(w * 0.3, 186, w * 0.4, 3);
        for (let i = 0; i < 60; i++) {
          const v = 120 + rnd() * 120;
          g.fillStyle = `rgba(${v},${v * 0.5},${v * 0.45},${0.3 + rnd() * 0.4})`;
          g.fillRect(w * 0.25 + rnd() * w * 0.5, 140 + rnd() * 60, 2 + rnd() * 4, 1 + rnd() * 2);
        }
      }
    }
    g.textAlign = 'left';
  }

  // ---- 手机屏（128×224）：黑屏 / 亮起（3 通未接 · 林屿）两张 ----
  const texPhoneDark = canvasTex(128, 224, (g, w, h) => {
    g.fillStyle = '#060708'; g.fillRect(0, 0, w, h);
    // 极淡的屏幕反光斜带（黑屏也能看出是玻璃）
    const rg = g.createLinearGradient(0, 0, w, h);
    rg.addColorStop(0.3, 'rgba(255,255,255,0)');
    rg.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    rg.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const texPhoneLit = canvasTex(128, 224, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1a2230'); bg.addColorStop(1, '#0c1018');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8d4e8'; g.font = 'bold 26px monospace'; g.textAlign = 'center';
    g.fillText('23:52', w / 2, 40);
    g.fillStyle = '#8a98b0'; g.font = '12px sans-serif';
    g.fillText('7月27日 周四', w / 2, 58);
    // 未接来电通知（3 通，拨给林屿）
    g.fillStyle = 'rgba(60,72,92,0.85)';
    g.beginPath();
    if (typeof g.roundRect === 'function') g.roundRect(8, 76, w - 16, 58, 8); else g.rect(8, 76, w - 16, 58);
    g.fill();
    g.fillStyle = '#e8a0a0'; g.font = 'bold 13px sans-serif';
    g.fillText('未接来电 ×3', w / 2, 96);
    g.fillStyle = '#c8d0dc'; g.font = '13px sans-serif';
    g.fillText('林屿 · 最近 23:49', w / 2, 118);
    // 未发送草稿提示
    g.fillStyle = 'rgba(60,72,92,0.6)';
    g.beginPath();
    if (typeof g.roundRect === 'function') g.roundRect(8, 144, w - 16, 34, 8); else g.rect(8, 144, w - 16, 34);
    g.fill();
    g.fillStyle = '#9aa8bc'; g.font = '11px sans-serif';
    g.fillText('语音草稿 · 未发送', w / 2, 165);
    g.textAlign = 'left';
  });

  // ----------------------------------------------------------
  // 房间壳体：地板 / 天花板 / 四面墙（左墙开窗洞，前墙留门洞）
  // ----------------------------------------------------------

  const matWall = std({ map: texWall, roughness: 0.82, metalness: 0.02 });
  const matCeil = std({ map: texCeil, roughness: 0.9 });
  const matFloor = std({ map: texFloor, roughness: 0.38, metalness: 0.1 });   // PVC 弱反光

  // 地板（顶面 y=0）与天花板（底面 y=2.8）
  put(geoBox(4.7, 0.1, 5.8), matFloor, 0, -0.05, 0);
  put(geoBox(4.7, 0.1, 5.8), matCeil, 0, 2.85, 0);
  // 天花板细节：回风口深色栅 + 两盏未点亮的平板灯壳（备用电下只有应急照明）
  const matVent = std({ color: 0x6a7a74, roughness: 0.8 });
  put(geoBox(0.5, 0.02, 0.3), matVent, 0.9, 2.795, -1.8);
  const matLampShell = std({ color: 0xe2e8e4, roughness: 0.5, emissive: 0x9fb8ac, emissiveIntensity: 0.06 });
  put(geoBox(0.9, 0.03, 0.28), matLampShell, -0.9, 2.79, 0.6);
  put(geoBox(0.9, 0.03, 0.28), matLampShell, 0.9, 2.79, 0.6);
  // 后墙 z=-2.75（告警屏载体）
  put(geoBox(4.7, 2.8, 0.1), matWall, 0, 1.4, -2.8);
  // 前墙 z=+2.75：门洞 x∈[1.15,2.05] 高 2.1，三段补齐
  put(geoBox(3.4, 2.8, 0.1), matWall, -0.55, 1.4, 2.8);      // 门左大段
  put(geoBox(0.2, 2.8, 0.1), matWall, 2.15, 1.4, 2.8);       // 门右小段
  put(geoBox(0.9, 0.7, 0.1), matWall, 1.6, 2.45, 2.8);       // 门楣
  // 右墙 x=+2.25
  put(geoBox(0.1, 2.8, 5.7), matWall, 2.3, 1.4, 0);
  // 左墙 x=-2.25：窗洞 z∈[-0.9,1.1] y∈[1.0,2.1]，四段补齐
  put(geoBox(0.1, 1.0, 2.0), matWall, -2.3, 0.5, 0.1);       // 窗下
  put(geoBox(0.1, 0.7, 2.0), matWall, -2.3, 2.45, 0.1);      // 窗上
  put(geoBox(0.1, 2.8, 1.85), matWall, -2.3, 1.4, -1.825);   // 窗后段 z∈[-2.75,-0.9]
  put(geoBox(0.1, 2.8, 1.65), matWall, -2.3, 1.4, 1.925);    // 窗前段 z∈[1.1,2.75]

  // 踢脚线：四面墙根部一圈青灰 PVC 上卷条（高 0.08，医院卷材上墙做法）
  const matBase = std({ color: 0x7a8f88, roughness: 0.6 });
  put(geoBox(4.5, 0.08, 0.02), matBase, 0, 0.04, -2.74);
  put(geoBox(3.35, 0.08, 0.02), matBase, -0.58, 0.04, 2.74); // 前墙（让开门洞）
  put(geoBox(0.02, 0.08, 5.5), matBase, 2.24, 0.04, 0);
  put(geoBox(0.02, 0.08, 5.5), matBase, -2.24, 0.04, 0);

  // ---- 走廊门：门框 + 关着的门板 + 玻璃窗（透走廊应急红光）+ 备用电源指示 ----
  const matDoorFrame = std({ color: 0x9fb2ac, roughness: 0.5, metalness: 0.3 });
  put(geoBox(0.07, 2.12, 0.14), matDoorFrame, 1.13, 1.06, 2.78);
  put(geoBox(0.07, 2.12, 0.14), matDoorFrame, 2.07, 1.06, 2.78);
  put(geoBox(1.0, 0.08, 0.14), matDoorFrame, 1.6, 2.14, 2.78);
  // 门板（浅青灰洁净门，带玻璃窗洞区域）
  const matDoor = std({ color: 0xb9cbc4, roughness: 0.55 });
  const doorMesh = put(geoBox(0.86, 2.06, 0.045), matDoor, 1.6, 1.05, 2.79);
  // 门把手（长条抗菌拉手）
  put(geoBox(0.03, 0.3, 0.03), std({ color: 0xb8c0c4, roughness: 0.3, metalness: 0.8 }), 1.26, 1.0, 2.755);
  // 门下踢板（金属防撞）
  put(geoBox(0.82, 0.18, 0.01), std({ color: 0x9aa8a4, roughness: 0.35, metalness: 0.7 }), 1.6, 0.12, 2.762);
  // 玻璃窗：金属压框 + 走廊红光玻璃（texDoorGlass）
  const matGlassFrame = std({ color: 0x8a9a94, roughness: 0.4, metalness: 0.5 });
  put(geoBox(0.34, 0.03, 0.02), matGlassFrame, 1.6, 1.72, 2.762);
  put(geoBox(0.34, 0.03, 0.02), matGlassFrame, 1.6, 1.28, 2.762);
  put(geoBox(0.03, 0.47, 0.02), matGlassFrame, 1.445, 1.5, 2.762);
  put(geoBox(0.03, 0.47, 0.02), matGlassFrame, 1.755, 1.5, 2.762);
  const matDoorGlass = basic({ map: texDoorGlass });
  put(track(new THREE.PlaneGeometry(0.28, 0.41)), matDoorGlass, 1.6, 1.5, 2.764, 0, PI, 0);
  // 门边墙上：备用电源指示灯（琥珀慢闪；dawn 转常绿）
  const matUPS = std({ color: 0x3a3f3c, roughness: 0.4, emissive: 0xe8a94a, emissiveIntensity: 1.0 });
  put(geoBox(0.1, 0.06, 0.02), std({ color: 0x6a7a74, roughness: 0.5 }), 2.14, 1.62, 2.745);
  put(geoBox(0.05, 0.025, 0.012), matUPS, 2.14, 1.62, 2.752);
  // 门缝红光：门前地面一片红色渐变贴片（走廊应急光从门底缝渗入）
  const matDoorRed = basic({
    map: texRedGlow, transparent: true, opacity: 0.4,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(1.1, 0.55)), matDoorRed, 1.6, 0.012, 2.45, -PI / 2, 0, 0);

  // ----------------------------------------------------------
  // 窗边区：窗框 / 雨痕玻璃 / 窗外医院楼群 / 红闪点 / 冷光斑
  // ----------------------------------------------------------

  const matFrame = std({ color: 0xaebdb7, roughness: 0.5, metalness: 0.2 });
  // 窗框四边 + 中梃（窗洞 z∈[-0.9,1.1] y∈[1.0,2.1]，中心 z=0.1）
  put(geoBox(0.14, 0.08, 2.16), matFrame, -2.25, 2.14, 0.1);
  put(geoBox(0.14, 0.08, 2.16), matFrame, -2.25, 0.96, 0.1);
  put(geoBox(0.14, 1.26, 0.08), matFrame, -2.25, 1.55, -0.94);
  put(geoBox(0.14, 1.26, 0.08), matFrame, -2.25, 1.55, 1.14);
  put(geoBox(0.05, 1.18, 0.04), matFrame, -2.25, 1.55, 0.1);      // 竖梃
  // 窗台（向房内伸出，台面放一杯凉掉的水）
  put(geoBox(0.22, 0.05, 2.24), matFrame, -2.15, 0.98, 0.1);
  const matCupGlass = std({ color: 0xd8e4e0, transparent: true, opacity: 0.35, roughness: 0.15, metalness: 0.1 });
  put(geoCyl(0.035, 0.03, 0.09, 14, true), matCupGlass, -2.12, 1.05, 0.62);
  put(geoCyl(0.032, 0.028, 0.045, 12), std({ color: 0xa8c4c8, roughness: 0.2, transparent: true, opacity: 0.75 }), -2.12, 1.035, 0.62);
  // 玻璃（微透冷色）
  const matGlass = std({
    color: 0x8aa8b8, transparent: true, opacity: 0.15,
    roughness: 0.85, metalness: 0.25, side: THREE.DoubleSide,
  });
  const glassMesh = put(track(new THREE.PlaneGeometry(2.0, 1.1)), matGlass, -2.28, 1.55, 0.1, 0, PI / 2, 0);
  // 玻璃内侧雨痕层（dawn 态雨势减弱 → 透明度下调）
  const matRain = basic({ map: texRain, transparent: true, opacity: 0.9, depthWrite: false });
  put(track(new THREE.PlaneGeometry(2.0, 1.1)), matRain, -2.235, 1.55, 0.1, 0, PI / 2, 0);

  // 窗外：雨夜天空 + 远/近两层医院楼群剪影
  const matSky = basic({ map: texSky });
  put(track(new THREE.PlaneGeometry(9, 4.5)), matSky, -4.3, 2.0, 0.1, 0, PI / 2, 0);
  const matFar = basic({ map: texFar, transparent: true });
  put(track(new THREE.PlaneGeometry(7, 3)), matFar, -3.7, 1.7, 0.1, 0, PI / 2, 0);
  const matNear = basic({ map: texNear, transparent: true });
  put(track(new THREE.PlaneGeometry(6.2, 2.6)), matNear, -3.0, 1.32, 0.15, 0, PI / 2, 0);
  // 楼群中的两处红闪点（ Sprite 叠加，tick 交替慢闪；dawn 趋于熄灭）
  const matBeacon1 = track(new THREE.SpriteMaterial({
    map: texRedGlow, color: 0xff5040, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const beacon1 = new THREE.Sprite(matBeacon1);
  beacon1.position.set(-2.95, 1.9, -0.5); beacon1.scale.set(0.12, 0.12, 1);
  world.add(beacon1);
  const matBeacon2 = track(new THREE.SpriteMaterial({
    map: texRedGlow, color: 0xff5040, transparent: true, opacity: 0.4,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const beacon2 = new THREE.Sprite(matBeacon2);
  beacon2.position.set(-2.95, 1.62, 0.85); beacon2.scale.set(0.09, 0.09, 1);
  world.add(beacon2);

  // 窗边地面冷色光斑（雨夜反光贴地；dawn 转暖）
  const matColdSpot = basic({
    map: texColdSpot, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(2.0, 1.8)), matColdSpot, -1.55, 0.012, 0.15, -PI / 2, 0, 0);

  // ----------------------------------------------------------
  // ① 手术台区：手术台（绿色无菌单垂坠）/ 双铰接臂无影灯 /
  //    患者腕带（只有编号）
  // ----------------------------------------------------------

  const matMetal = std({ color: 0xb8c0c4, roughness: 0.28, metalness: 0.85 });   // 金属器械高光
  const matTableBase = std({ color: 0x9faca7, roughness: 0.45, metalness: 0.5 });
  // 台座 + 升降柱 + 台面框 + 床垫
  put(geoBox(0.5, 0.08, 0.9), matTableBase, -0.2, 0.04, -0.9);
  put(geoBox(0.3, 0.62, 0.42), matTableBase, -0.2, 0.39, -0.9);
  put(geoBox(0.72, 0.08, 1.94), matMetal, -0.2, 0.72, -0.9);
  put(geoBox(0.66, 0.09, 1.86), std({ color: 0xdde4e0, roughness: 0.7 }), -0.2, 0.805, -0.9);
  addAO(-0.2, 0.008, -0.9, 1.3, 2.4);

  // 绿色无菌单：台面覆盖层（微垂坠起伏）+ 两侧垂布 + 足端垂布
  const matDrape = std({ color: 0x3e6b52, roughness: 0.95, side: THREE.DoubleSide });  // 布料哑光
  const drapeTop = put(track(new THREE.PlaneGeometry(0.8, 2.0, 10, 16)), matDrape, -0.2, 0.858, -0.9, -PI / 2, 0, 0);
  { // 布面起伏：中部轻微塌陷（患者已转运的空单）+ 边缘自然褶皱
    const pos = drapeTop.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);           // 平面局部：x 宽向、y 长向
      const sag = -0.018 * Math.cos((x / 0.8) * PI) * Math.cos((y / 2.0) * PI);  // 中央凹陷
      const edge = Math.abs(x) > 0.32 ? Math.sin(y * 18) * 0.006 : 0;            // 侧缘碎褶
      pos.setZ(i, sag + edge);
    }
    drapeTop.geometry.computeVertexNormals();
  }
  // 两侧垂布（长边）：下缘波浪 + 底角微外卷
  function drapeSide(signX) {
    const g = put(track(new THREE.PlaneGeometry(2.0, 0.52, 16, 4)), matDrape,
      -0.2 + signX * 0.4, 0.6, -0.9, 0, signX * PI / 2, 0);
    const pos = g.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      if (y < -0.1) {                                   // 下摆：波浪 + 外卷
        pos.setZ(i, Math.sin(x * 9) * 0.03 + (-y - 0.1) * 0.35);
        pos.setY(i, y + Math.sin(x * 7 + signX) * 0.02);
      }
    }
    g.geometry.computeVertexNormals();
    return g;
  }
  drapeSide(-1); drapeSide(1);
  // 足端垂布（+z 端）
  const drapeFoot = put(track(new THREE.PlaneGeometry(0.78, 0.5, 8, 4)), matDrape, -0.2, 0.6, 0.092, 0, 0, 0);
  {
    const pos = drapeFoot.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      if (y < -0.1) pos.setZ(i, Math.sin(x * 11) * 0.025 + (-y - 0.1) * 0.3);
    }
    drapeFoot.geometry.computeVertexNormals();
  }
  // 头端小枕（头端在 z≈-1.85）：无菌布卷垫
  const headRest = put(geoSph(0.12, 14, 10), matDrape, -0.2, 0.88, -1.7);
  headRest.scale.set(1.5, 0.42, 0.9);

  // 患者腕带（台面，只有编号）：细环 + 编号牌 + 拾取代理
  const bandMesh = put(track(new THREE.TorusGeometry(0.035, 0.006, 6, 20)),
    std({ color: 0xeef0ee, roughness: 0.55 }), -0.05, 0.875, -0.6, PI / 2, 0, 0.5);
  const matBandTag = std({ map: texBand, roughness: 0.7, side: THREE.DoubleSide });
  put(track(new THREE.PlaneGeometry(0.07, 0.018)), matBandTag, -0.028, 0.874, -0.585, -PI / 2, 0, 0.5);
  const bandPick = put(geoSph(0.09, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -0.05, 0.9, -0.6);

  // ---- 双铰接臂无影灯（悬于 (-0.2,2.1,-0.9)，备用电减光 + 红色待机点） ----
  const matArm = std({ color: 0xd4dbd7, roughness: 0.4, metalness: 0.4 });
  // 天花滑轨 + 吊管
  put(geoBox(0.5, 0.04, 0.1), matArm, -0.2, 2.77, -0.9);
  put(geoCyl(0.03, 0.03, 0.3, 12), matArm, -0.2, 2.62, -0.9);
  // 第一铰接臂（斜出）+ 关节球
  put(geoCyl(0.016, 0.016, 0.42, 10), matArm, -0.32, 2.44, -0.9, 0, 0, 0.5);
  put(geoSph(0.032, 10, 8), matArm, -0.42, 2.34, -0.9);
  // 第二铰接臂（回折下探）+ 灯头
  put(geoCyl(0.014, 0.014, 0.36, 10), matArm, -0.33, 2.22, -0.9, 0, 0, -0.55);
  const lampHead = new THREE.Group();
  lampHead.position.set(-0.2, 2.06, -0.9);
  world.add(lampHead);
  const matLampShell2 = std({ color: 0xe2e8e4, roughness: 0.35, metalness: 0.3 });
  put(geoCyl(0.26, 0.3, 0.07, 24), matLampShell2, 0, 0.035, 0, 0, 0, 0, lampHead);   // 圆盘灯壳
  // 发光盘（暖白减光；dawn 态转暖提亮）
  const matLampFace = std({
    color: 0xf5f0e4, roughness: 0.6,
    emissive: 0xfff2df, emissiveIntensity: 0.5,
  });
  put(geoCyl(0.24, 0.24, 0.012, 24), matLampFace, 0, -0.005, 0, 0, 0, 0, lampHead);
  // 中央手柄 + 灯头红色待机指示点（备用电源：待机呼吸微闪）
  put(geoCyl(0.02, 0.02, 0.09, 10), matLampShell2, 0, -0.05, 0, 0, 0, 0, lampHead);
  const matStandby = std({ color: 0x2a0f0c, roughness: 0.4, emissive: 0xff3a2a, emissiveIntensity: 1.2 });
  put(geoSph(0.011, 8, 6), matStandby, 0.19, -0.01, 0.13, 0, 0, 0, lampHead);

  // ----------------------------------------------------------
  // ② 麻醉监护区：麻醉机（挥发罐/呼吸回路/「清禾」标签/小太阳贴纸/
  //    机顶交接本）+ 监护仪推车（动态波形屏）+ 医疗气体面板
  // ----------------------------------------------------------

  const matAnesBody = std({ color: 0xa9bcb4, roughness: 0.5, metalness: 0.15 });   // 设备塑料壳
  const matAnesDark = std({ color: 0x5a6a64, roughness: 0.55 });
  // 麻醉机主体（-1.25,0,-1.7）：柜体 + 工作台沿 + 顶板
  const anesBody = put(geoBox(0.5, 0.78, 0.5), matAnesBody, -1.25, 0.39, -1.7);
  put(geoBox(0.54, 0.04, 0.54), matAnesDark, -1.25, 0.8, -1.7);
  put(geoBox(0.5, 0.26, 0.46), matAnesBody, -1.25, 0.95, -1.72);                   // 上部机头
  put(geoBox(0.52, 0.03, 0.48), matAnesDark, -1.25, 1.095, -1.72);                 // 顶板（交接本放置面）
  // 正面小屏（待机参数页，静态 canvas 贴片即可：此处用暗色微发光）
  put(geoBox(0.2, 0.12, 0.01), std({
    color: 0x0c1412, roughness: 0.3,
    emissive: 0x3a7a68, emissiveIntensity: 0.35,
  }), -1.16, 0.97, -1.485);
  // 流量管 ×2（玻璃细管 + 浮子）
  const matFlow = std({ color: 0xd8e4e0, transparent: true, opacity: 0.4, roughness: 0.1 });
  put(geoCyl(0.012, 0.012, 0.14, 10, true), matFlow, -1.38, 0.99, -1.487);
  put(geoCyl(0.012, 0.012, 0.14, 10, true), matFlow, -1.33, 0.99, -1.487);
  put(geoSph(0.006, 8, 6), std({ color: 0xc85a4a, roughness: 0.4 }), -1.38, 0.95, -1.487);
  put(geoSph(0.006, 8, 6), std({ color: 0x4a7ac8, roughness: 0.4 }), -1.33, 0.975, -1.487);
  // 挥发罐 ×2（罐体 + 刻度窗 + 旋钮，挂在机头背面）
  const matVapor = std({ color: 0xc9a86a, roughness: 0.35, metalness: 0.5 });
  const matVapor2 = std({ color: 0xc87a6a, roughness: 0.35, metalness: 0.5 });
  for (const [vx, vm] of [[-1.36, matVapor], [-1.14, matVapor2]]) {
    put(geoCyl(0.055, 0.055, 0.14, 16), std({ color: 0xd8e2dc, roughness: 0.4, metalness: 0.3 }), vx, 0.98, -1.93);
    put(geoCyl(0.058, 0.058, 0.03, 16), vm, vx, 1.065, -1.93);
    put(geoCyl(0.02, 0.02, 0.02, 10), matAnesDark, vx, 1.09, -1.93);
  }
  // 呼吸回路软管（两根波纹管：机侧 → 折叠垂落，TubeGeometry 自由曲线）
  const matHose = std({ color: 0xcfd8d2, roughness: 0.75 });
  function hose(pts, r) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const g = track(new THREE.TubeGeometry(curve, 22, r, 8));
    return put(g, matHose, 0, 0, 0);
  }
  hose([[-1.0, 0.9, -1.55], [-0.86, 0.72, -1.4], [-0.82, 0.45, -1.28], [-0.9, 0.22, -1.35]], 0.022);
  hose([[-1.02, 0.88, -1.6], [-0.9, 0.68, -1.48], [-0.86, 0.4, -1.34], [-0.94, 0.2, -1.42]], 0.018);
  // 呼吸囊（机侧小鼓囊）
  put(geoSph(0.05, 12, 9), std({ color: 0x7a9a8c, roughness: 0.8 }), -1.0, 0.62, -1.5);
  // 手写标签「清禾」（机头正面，美纹纸微斜）
  const matLabel = std({ map: texLabel, roughness: 0.9 });
  put(track(new THREE.PlaneGeometry(0.1, 0.05)), matLabel, -1.25, 0.9, -1.488, 0, 0, -0.04);
  // 小太阳贴纸（机身左侧面：纸贴纸 + 拾取代理；冻结点位 (-1.42,0.85,-1.55) 附近）
  const matSun = std({ map: texSun, transparent: true, roughness: 0.92 });
  const sunMesh = put(track(new THREE.PlaneGeometry(0.075, 0.075)), matSun, -1.505, 0.85, -1.55, 0, -PI / 2, 0.06);
  // 拾取球放大到 r=0.1（7.5cm 贴纸 + 手指容错；走查实测 r=0.06 几乎点不中，
  // 且与 inspectables pos 相差 8cm 导致投影瞄准必落空），pos 同步对准球心
  const sunPick = put(geoSph(0.1, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -1.5, 0.85, -1.55);
  // 机顶交接小册（写满备注 + 夹着写了一半的便签）+ 拾取代理
  const matBook = std({ map: texBook, roughness: 0.9 });
  const bookMesh = put(geoBox(0.14, 0.015, 0.1), std({ color: 0xc8d2cc, roughness: 0.9 }), -1.15, 1.118, -1.6, 0, 0.25, 0);
  put(track(new THREE.PlaneGeometry(0.135, 0.095)), matBook, -1.15, 1.127, -1.6, -PI / 2, 0, 0.25);
  const matNoteHalf = std({ map: texNoteHalf, roughness: 0.92, side: THREE.DoubleSide });
  put(track(new THREE.PlaneGeometry(0.05, 0.05)), matNoteHalf, -1.095, 1.13, -1.545, -PI / 2 + 0.18, 0, 0.5);
  const bookPick = put(geoSph(0.07, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -1.15, 1.13, -1.6);
  addAO(-1.25, 0.008, -1.7, 0.7, 0.7);

  // 医疗气体面板（后墙，麻醉机上方）
  const matGas = std({ map: texGasPanel, roughness: 0.5 });
  put(geoBox(0.36, 0.18, 0.03), matAnesBody, -0.85, 1.35, -2.735);
  put(track(new THREE.PlaneGeometry(0.32, 0.14)), matGas, -0.85, 1.35, -2.716);

  // ---- 监护仪推车（0.85,0,-1.15）：五爪底座 + 立杆 + 动态波形屏 ----
  const matCart = std({ color: 0xc2ccc7, roughness: 0.4, metalness: 0.5 });
  put(geoCyl(0.2, 0.24, 0.03, 18), matCart, 0.85, 0.015, -1.15);                  // 底盘
  const geoWheel = geoCyl(0.02, 0.02, 0.015, 8);
  for (let i = 0; i < 5; i++) {                                                   // 脚轮 ×5
    const a = (i / 5) * PI * 2;
    put(geoWheel, matAnesDark, 0.85 + Math.cos(a) * 0.22, 0.02, -1.15 + Math.sin(a) * 0.22, PI / 2, 0, a);
  }
  put(geoCyl(0.02, 0.02, 0.86, 10), matCart, 0.85, 0.45, -1.15);                  // 立杆
  put(geoBox(0.16, 0.05, 0.16), matCart, 0.85, 0.9, -1.15);                       // 托盘
  // 屏体（微俯角朝向房间/出生点）
  const monGroup = new THREE.Group();
  monGroup.position.set(0.85, 1.06, -1.15);
  monGroup.rotation.x = -0.1;
  world.add(monGroup);
  const monBody = put(geoBox(0.42, 0.3, 0.05), std({ color: 0x2a2f2e, roughness: 0.45, metalness: 0.3 }), 0, 0, 0, 0, 0, 0, monGroup);
  const matMon = basic({ map: texMon });
  put(track(new THREE.PlaneGeometry(0.38, 0.25)), matMon, 0, 0, 0.028, 0, 0, 0, monGroup);
  // 侧面电池仓 + 电源线垂落
  put(geoBox(0.1, 0.14, 0.08), matAnesDark, 0.72, 0.62, -1.18);
  hose([[0.78, 0.6, -1.2], [0.8, 0.3, -1.26], [0.86, 0.05, -1.3]], 0.008);
  addAO(0.85, 0.008, -1.15, 0.55, 0.55);

  // ----------------------------------------------------------
  // ③ 告警后墙区：壁挂能源告警屏（红色 canvas）+ 墙面红晕贴片
  // ----------------------------------------------------------

  const alertGroup = new THREE.Group();
  alertGroup.position.set(0.6, 1.7, -2.745);
  world.add(alertGroup);
  put(geoBox(0.72, 0.42, 0.04), std({ color: 0x2c2f2e, roughness: 0.4, metalness: 0.3 }), 0, 0, 0, 0, 0, 0, alertGroup);
  const matAlert = basic({ map: texAlert });
  const alertScreen = put(track(new THREE.PlaneGeometry(0.66, 0.36)), matAlert, 0, 0, 0.022, 0, 0, 0, alertGroup);
  // 红晕贴片：告警屏红光照亮后墙一小块（贴片渐变代替真实光源）
  const matAlertGlow = basic({
    map: texRedGlow, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const alertGlow = put(track(new THREE.PlaneGeometry(1.5, 1.1)), matAlertGlow, 0.6, 1.7, -2.742);
  // 屏下方墙面：手写的供电排查便签（工程部贴的）
  const matChkNote = std({ map: texNoteHalf, roughness: 0.92 });
  put(track(new THREE.PlaneGeometry(0.08, 0.08)), matChkNote, 0.18, 1.32, -2.742, 0, 0, -0.05);

  // ----------------------------------------------------------
  // ④ 储物个人物品区：右墙储物柜组（柜顶手机 / 半开抽屉分居
  //    私人物品）+ 器械车（金属托盘与器械，已清点归位）
  // ----------------------------------------------------------

  const matCab = std({ color: 0xb3c1ba, roughness: 0.55, metalness: 0.2 });      // 柜体层板
  const matCabDoor = std({ color: 0xc2cfc8, roughness: 0.5, metalness: 0.15 });
  // 两组柜（z∈[0.2,1.4]：柜A z=0.5 / 柜B z=1.15，柜顶 y≈1.3）
  for (const cz of [0.5, 1.15]) {
    put(geoBox(0.44, 1.28, 0.56), matCab, 2.0, 0.64, cz);
    put(geoBox(0.46, 0.03, 0.58), matCabDoor, 2.0, 1.295, cz);                    // 柜顶板
    // 柜门（朝 -x 开向房间）+ 小拉手
    put(geoBox(0.02, 1.2, 0.5), matCabDoor, 1.775, 0.64, cz);
    put(geoBox(0.015, 0.12, 0.03), matMetal, 1.762, 0.85, cz + 0.18);
  }
  addAO(2.0, 0.008, 0.82, 0.6, 1.5);
  // 柜A 半开抽屉（向 -x 拉出）：分居私人物品
  const drawer = new THREE.Group();
  drawer.position.set(1.86, 0.98, 0.5);                                            // 已拉出 0.16
  world.add(drawer);
  const matDrawer = std({ color: 0xaebcb4, roughness: 0.6 });
  put(geoBox(0.3, 0.02, 0.46), matDrawer, 0, 0, 0, 0, 0, 0, drawer);              // 抽屉底
  put(geoBox(0.02, 0.09, 0.46), matDrawer, -0.14, 0.055, 0, 0, 0, 0, drawer);     // 前板
  put(geoBox(0.02, 0.09, 0.46), matDrawer, 0.14, 0.055, 0, 0, 0, 0, drawer);      // 后板
  put(geoBox(0.3, 0.09, 0.02), matDrawer, 0, 0.055, -0.22, 0, 0, 0, drawer);      // 侧板 ×2
  put(geoBox(0.3, 0.09, 0.02), matDrawer, 0, 0.055, 0.22, 0, 0, 0, drawer);
  // 抽屉里的私人物品：叠好的针织外套 / 倒扣的小相框 / 密封小袋
  const sweater = put(geoSph(0.09, 12, 9), std({ color: 0xd8ccc0, roughness: 0.95 }), -0.02, 0.045, -0.1, 0, 0, 0, drawer);
  sweater.scale.set(1.2, 0.42, 0.9);
  put(geoBox(0.1, 0.02, 0.13), std({ color: 0x8a6a4a, roughness: 0.6 }), 0.02, 0.02, 0.12, 0, 0.3, 0, drawer);
  put(geoBox(0.08, 0.015, 0.1), std({ color: 0xd8e2ec, roughness: 0.4 }), -0.04, 0.018, 0.14, 0, -0.2, 0, drawer);
  // 柜顶：她的手机（黑屏，偶尔亮一下又熄）+ 一只保温杯
  const phoneBody = put(geoBox(0.075, 0.008, 0.15), std({ color: 0x1c1f22, roughness: 0.35, metalness: 0.5 }), 1.85, 1.315, 0.75, 0, -0.3, 0);
  const matPhone = basic({ map: texPhoneDark });
  put(track(new THREE.PlaneGeometry(0.066, 0.14)), matPhone, 1.85, 1.3195, 0.75, -PI / 2, 0, -0.3);
  const phonePick = put(geoSph(0.07, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), 1.85, 1.33, 0.75);
  put(geoCyl(0.035, 0.035, 0.16, 14), std({ color: 0x8fa89e, roughness: 0.35, metalness: 0.4 }), 1.95, 1.39, 1.28);

  // ---- 器械车（-1.35,0,-0.35）：双层金属托盘 + 器械已清点归位 ----
  const cartGroup = new THREE.Group();
  cartGroup.position.set(-1.35, 0, -0.35);
  world.add(cartGroup);
  // 立柱 ×4 + 双层托盘 + 脚轮
  const geoPole = geoCyl(0.012, 0.012, 0.72, 8);
  for (const [px, pz] of [[-0.24, -0.16], [0.24, -0.16], [-0.24, 0.16], [0.24, 0.16]])
    put(geoPole, matMetal, px, 0.42, pz, 0, 0, 0, cartGroup);
  put(geoBox(0.54, 0.02, 0.38), matMetal, 0, 0.78, 0, 0, 0, 0, cartGroup);        // 顶托盘
  put(geoBox(0.54, 0.02, 0.38), matMetal, 0, 0.36, 0, 0, 0, 0, cartGroup);        // 底托盘
  for (const [px, pz] of [[-0.22, -0.14], [0.22, -0.14], [-0.22, 0.14], [0.22, 0.14]])
    put(geoWheel, matAnesDark, px, 0.02, pz, PI / 2, 0, 0, cartGroup);
  // 托盘围边（前后两根细栏杆）
  put(geoCyl(0.006, 0.006, 0.54, 6), matMetal, 0, 0.85, -0.18, 0, 0, PI / 2, cartGroup);
  put(geoCyl(0.006, 0.006, 0.54, 6), matMetal, 0, 0.85, 0.18, 0, 0, PI / 2, cartGroup);
  // 器械（顶托盘，按清点顺序排列）：手术刀柄 / 镊子 ×2 / 剪 / 弯盘 / 纱布叠
  const instrTray = new THREE.Group();
  instrTray.position.set(-1.35, 0.795, -0.35);
  world.add(instrTray);
  put(geoBox(0.015, 0.006, 0.13), matMetal, -0.14, 0.004, -0.06, 0, 0.15, 0, instrTray);   // 刀柄
  put(geoBox(0.012, 0.005, 0.12), matMetal, -0.05, 0.004, -0.06, 0, -0.1, 0, instrTray);   // 镊 1
  put(geoBox(0.012, 0.005, 0.12), matMetal, 0.02, 0.004, -0.06, 0, 0.08, 0, instrTray);    // 镊 2
  // 剪（交叉双片 + 指环）
  put(geoBox(0.008, 0.004, 0.11), matMetal, 0.11, 0.004, -0.05, 0, 0.12, 0, instrTray);
  put(geoBox(0.008, 0.004, 0.11), matMetal, 0.11, 0.004, -0.05, 0, -0.12, 0, instrTray);
  // 弯盘（肾形浅盘，压扁圆柱）
  const kidney = put(geoCyl(0.09, 0.08, 0.03, 18), matMetal, 0.12, 0.016, 0.09, 0, 0, 0, instrTray);
  kidney.scale.set(1.2, 1, 0.75);
  // 纱布叠（白色两叠，棱角分明的方块）
  const matGauze = std({ color: 0xf0f2ee, roughness: 0.95 });
  put(geoBox(0.07, 0.025, 0.07), matGauze, -0.14, 0.014, 0.09, 0, 0.1, 0, instrTray);
  put(geoBox(0.065, 0.02, 0.065), matGauze, -0.05, 0.011, 0.09, 0, -0.15, 0, instrTray);
  // 底托盘：备用无菌包（蓝绿布包方块）
  put(geoBox(0.2, 0.08, 0.16), matDrape, -1.35, 0.41, -0.35, 0, 0.1, 0);
  put(geoBox(0.16, 0.06, 0.13), matDrape, -1.3, 0.4, -0.32, 0, -0.2, 0);
  addAO(-1.35, 0.008, -0.35, 0.7, 0.55);
  // 器械车拾取代理：整托盘隐形球（原注册 instrTray.children[0] 是 1.5cm 刀柄，走查实测点不中）
  const instrPick = put(geoSph(0.17, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -1.35, 0.8, -0.35);

  // ----------------------------------------------------------
  // ⑤ 外间安抚角（前部左区 (-1.55,~,1.55)）：儿童小椅 + 安抚玩偶
  //    + 儿童贴纸墙（术前等候的孩子待过的角落）
  // ----------------------------------------------------------

  const matKidChair = std({ color: 0x8fb8c9, roughness: 0.7 });                   // 浅蓝儿童椅
  const kidChair = new THREE.Group();
  kidChair.position.set(-1.55, 0, 1.55);
  kidChair.rotation.y = 0.7;                                                       // 斜放，不是规整归位
  world.add(kidChair);
  put(geoBox(0.3, 0.04, 0.3), matKidChair, 0, 0.28, 0, 0, 0, 0, kidChair);        // 座面
  const geoKLeg = geoCyl(0.015, 0.015, 0.28, 8);
  for (const [lx, lz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]])
    put(geoKLeg, matKidChair, lx, 0.14, lz, 0, 0, 0, kidChair);
  put(geoBox(0.3, 0.3, 0.03), matKidChair, 0, 0.47, 0.135, 0, 0, 0, kidChair);    // 靠背
  addAO(-1.55, 0.008, 1.55, 0.45, 0.45);

  // 安抚玩偶（被落下的：术前陪孩子的那只，坐在小椅上）
  const toyGroup = new THREE.Group();
  toyGroup.position.set(-1.55, 0.3, 1.55);
  toyGroup.rotation.y = 0.55;
  toyGroup.rotation.z = -0.1;                                                      // 歪着头坐
  world.add(toyGroup);
  const matToy = std({ color: 0xd8b8a0, roughness: 0.95 });                        // 浅棕绒布
  const matToyInner = std({ color: 0xf0dcc8, roughness: 0.95 });
  put(geoSph(0.085, 14, 10), matToy, 0, 0.09, 0, 0, 0, 0, toyGroup);              // 身体
  const toyHead = put(geoSph(0.075, 14, 10), matToy, 0, 0.22, 0.01, 0, 0, 0, toyGroup); // 头
  put(geoSph(0.035, 10, 7), matToyInner, 0, 0.2, 0.06, 0, 0, 0, toyGroup);        // 吻部
  for (const ex of [-0.028, 0.028])                                                // 眼睛（小黑珠）
    put(geoSph(0.007, 6, 5), std({ color: 0x2a2018, roughness: 0.3 }), ex, 0.24, 0.075, 0, 0, 0, toyGroup);
  for (const sx of [-1, 1]) {                                                      // 耳朵（圆扁双片）
    const ear = put(geoSph(0.032, 10, 7), matToy, sx * 0.05, 0.3, 0, 0, 0, sx * 0.4, toyGroup);
    ear.scale.set(1, 1.15, 0.5);
  }
  for (const sx of [-1, 1]) {                                                      // 手臂前伸（求抱姿势）
    const arm = put(geoSph(0.032, 10, 7), matToy, sx * 0.09, 0.1, 0.045, 0, 0, 0, toyGroup);
    arm.scale.set(0.75, 1.3, 0.75); arm.rotation.z = sx * 0.5;
  }
  for (const sx of [-1, 1]) {                                                      // 短腿（坐姿前伸）
    const leg = put(geoSph(0.035, 10, 7), matToy, sx * 0.05, 0.01, 0.09, 0, 0, 0, toyGroup);
    leg.scale.set(0.9, 0.7, 1.3);
  }
  const toyPick = put(geoSph(0.14, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -1.55, 0.45, 1.55);

  // 儿童贴纸墙（前墙左段 + 左墙前段，等候区孩子视线高度）
  const matKidStar = std({ map: texKidStar, transparent: true, roughness: 0.92 });
  const matKidWhale = std({ map: texKidWhale, transparent: true, roughness: 0.92 });
  put(track(new THREE.PlaneGeometry(0.1, 0.1)), matKidStar, -1.62, 1.18, 2.742, 0, PI, 0.08);
  put(track(new THREE.PlaneGeometry(0.11, 0.11)), matKidWhale, -1.4, 1.32, 2.742, 0, PI, -0.05);
  put(track(new THREE.PlaneGeometry(0.09, 0.09)), matKidStar, -2.242, 1.1, 1.62, 0, PI / 2, -0.1);
  // 小椅旁：一本合上的薄绘本（等候时翻过的）
  put(geoBox(0.16, 0.012, 0.12), std({ color: 0xc9855a, roughness: 0.85 }), -1.28, 0.012, 1.86, 0, 0.5, 0);

  // ----------------------------------------------------------
  // 灯光（PointLight ≤6 + 引擎环境光；冷青医光主调 + 局部暖红）
  // ----------------------------------------------------------

  // 1. 冷青医光主调（备用电下的整体基调，压暗压冷）
  const medLight = new THREE.PointLight(0x9fd8cf, 2.0, 6.5, 1.8);
  medLight.position.set(0, 2.45, 0.2);
  world.add(medLight);
  // 2. 无影灯暖白减光（手术台上方的局部暖池）
  const surgLightPt = new THREE.PointLight(0xfff2df, 1.1, 3.2, 1.8);
  surgLightPt.position.set(-0.2, 1.9, -0.9);
  world.add(surgLightPt);
  // 3. 门缝走廊红光（低强度，只染门边一角）
  const doorRed = new THREE.PointLight(0xff4030, 0.65, 2.6, 1.8);
  doorRed.position.set(1.6, 1.5, 2.35);
  world.add(doorRed);
  // 4. 窗外雨夜冷蓝补光（只从窗口方向染进来）
  const winLight = new THREE.PointLight(0x7f9fd8, 1.3, 5, 1.8);
  winLight.position.set(-1.9, 1.6, 0.1);
  world.add(winLight);
  // 5. 头端设备区冷青小补光（麻醉机/监护仪屏幕群的可读性）
  const eqLight = new THREE.PointLight(0x8fc8bd, 0.55, 3, 1.8);
  eqLight.position.set(-0.4, 1.5, -1.7);
  world.add(eqLight);

  // 备用灯待机呼吸：无影灯红点 + 门边 UPS 指示（慢闪）
  anims.push((t) => {
    if (st.name === 'dawn') return;                    // dawn 由状态机接管常量
    matStandby.emissiveIntensity = 1.0 + Math.sin(t * 2.2) * 0.5;
    matUPS.emissiveIntensity = 0.7 + (Math.sin(t * 1.4) > 0.4 ? 0.6 : 0);
  });

  // ----------------------------------------------------------
  // 可调查物件（12 项，id 冻结）：registerPick + inspectables
  //   focus.pos=相机初始方位、focus.look=注视点、radius=环绕半径
  // ----------------------------------------------------------

  registerPick(monBody, 'monitor');
  registerPick(alertScreen, 'alert-screen');
  registerPick(sunPick, 'sun-sticker');
  registerPick(phonePick, 'phone');
  registerPick(bookPick, 'handover-book');
  registerPick(anesBody, 'anesthesia');
  registerPick(lampHead.children[0], 'surglight');
  registerPick(instrPick, 'instrument');
  registerPick(bandPick, 'patient-band');
  registerPick(toyPick, 'toy');
  registerPick(doorMesh, 'ups-door');
  registerPick(glassMesh, 'window');

  const inspectables = [
    { id: 'monitor', prompt: '监护仪',
      pos: [0.85, 1.05, -1.15],
      focus: { pos: [0.85, 1.4, -0.3], look: [0.85, 1.05, -1.15], radius: 0.9 } },
    { id: 'alert-screen', prompt: '能源告警屏',
      pos: [0.6, 1.7, -2.73],
      focus: { pos: [0.6, 1.62, -1.45], look: [0.6, 1.7, -2.73], radius: 1.35 } },
    { id: 'sun-sticker', prompt: '小太阳贴纸',
      pos: [-1.5, 0.85, -1.55],
      focus: { pos: [-1.88, 1.05, -1.1], look: [-1.48, 0.85, -1.55], radius: 0.65 } },
    { id: 'phone', prompt: '她的手机',
      pos: [1.85, 1.32, 0.75],
      focus: { pos: [1.25, 1.55, 0.72], look: [1.85, 1.32, 0.75], radius: 0.7 } },
    { id: 'handover-book', prompt: '交接本',
      pos: [-1.15, 1.12, -1.6],
      focus: { pos: [-0.68, 1.45, -1.18], look: [-1.15, 1.12, -1.6], radius: 0.75 } },
    { id: 'anesthesia', prompt: '麻醉机',
      pos: [-1.25, 0.8, -1.7],
      focus: { pos: [-0.7, 1.25, -1.0], look: [-1.25, 0.8, -1.7], radius: 0.95 } },
    { id: 'surglight', prompt: '无影灯',
      pos: [-0.2, 2.05, -0.9],
      focus: { pos: [-0.2, 1.4, -0.15], look: [-0.2, 2.05, -0.9], radius: 0.95 } },
    { id: 'instrument', prompt: '器械车',
      pos: [-1.35, 0.75, -0.35],
      focus: { pos: [-0.95, 1.2, 0.35], look: [-1.35, 0.75, -0.35], radius: 0.8 } },
    { id: 'patient-band', prompt: '儿童腕带',
      pos: [-0.05, 0.88, -0.6],
      focus: { pos: [-0.05, 1.4, -0.02], look: [-0.05, 0.88, -0.6], radius: 0.62 } },
    { id: 'toy', prompt: '安抚玩偶',
      pos: [-1.55, 0.35, 1.55],
      focus: { pos: [-0.9, 0.95, 1.1], look: [-1.55, 0.42, 1.55], radius: 0.85 } },
    { id: 'ups-door', prompt: '走廊门',
      pos: [1.6, 1.4, 2.7],
      focus: { pos: [1.6, 1.42, 1.72], look: [1.6, 1.4, 2.7], radius: 1.05 } },
    { id: 'window', prompt: '雨夜窗',
      pos: [-2.22, 1.5, 0.1],
      focus: { pos: [-1.15, 1.5, 0.1], look: [-2.22, 1.5, 0.1], radius: 1.25 } },
  ];

  // ----------------------------------------------------------
  // 碰撞体（玩家半径 0.25，引擎负责推出；格式与 birthday.js 相同）
  // ----------------------------------------------------------

  const colliders = [
    { box: [-0.6, -1.9, 0.2, 0.1] },           // 手术台（含垂布外扩）
    { x: -1.25, z: -1.7, r: 0.36 },            // 麻醉机
    { x: 0.85, z: -1.15, r: 0.3 },             // 监护仪推车
    { box: [1.72, 0.15, 2.25, 1.48] },         // 储物柜组
    { x: -1.35, z: -0.35, r: 0.32 },           // 器械车
  ];

  // ----------------------------------------------------------
  // 状态机：alert（默认）→ line（语音留言后）→ dawn（调查完成）
  //   全部变化幂等：重复调用同一状态不重复触发；dawn 直达补齐 line 视觉
  // ----------------------------------------------------------

  const st = {
    name: 'alert',
    lineDone: false, dawnDone: false,
    alertStart: -1,          // 首次 tick 时刻（倒计时 12:00 起点）
    lastDrawnSec: -1,        // 告警屏上一帧已绘秒数（节流重绘）
    lineGlitchAt: -1,        // line 态监护仪长 glitch 起始时刻
    doorFlashAt: -1,         // line 态走廊红光闪一次的起始时刻
    phoneDead: false,        // line 后手机屏彻底熄灭
    nextPhoneLit: 4 + rnd() * 3,   // 手机下次亮起时刻
    phoneLitUntil: -1,
    warmK: 0, warmTarget: 0, // dawn 转暖系数（0→1 平滑）
    monLast: -1,             // 监护仪上一帧重绘时刻（~30fps 节流）
    lastT: 0,
  };

  // 手机屏强制黑屏（line/dawn 共用）
  function forcePhoneDark() {
    if (matPhone.map !== texPhoneDark) { matPhone.map = texPhoneDark; matPhone.needsUpdate = true; }
    matPhone.color.setScalar(0.55);              // 彻底熄灭：连反光都压暗
  }

  // dawn 态各对象的目标色（预建 Color，lerp 时零分配）
  const C = {
    surg0: new THREE.Color(0xfff2df), surg1: new THREE.Color(0xffdcae),
    win0: new THREE.Color(0x7f9fd8), win1: new THREE.Color(0xd8c0a0),
    med0: new THREE.Color(0x9fd8cf), med1: new THREE.Color(0xbfe0cc),
    sky0: new THREE.Color(1, 1, 1), sky1: new THREE.Color(1.45, 1.18, 0.9),
    bld0: new THREE.Color(1, 1, 1), bld1: new THREE.Color(1.2, 1.05, 0.9),
  };

  function setState(name) {
    if (name === 'alert') { st.name = 'alert'; return; }   // 默认态，无副作用
    if (name === 'line' && !st.lineDone) {
      st.lineDone = true; st.name = 'line';
      st.lineGlitchAt = st.lastT;                          // 监护仪一次长 glitch（3s）
      st.doorFlashAt = st.lastT;                           // 走廊红光闪一次
      st.phoneDead = true; forcePhoneDark();               // 手机屏彻底熄灭
      drawAlert('line', 9 * 60 + 47);                      // 倒计时跳到 09:47 卡住
      texAlert.needsUpdate = true;
    }
    if (name === 'dawn' && !st.dawnDone) {
      st.dawnDone = true; st.name = 'dawn';
      // dawn 直达时幂等补齐 line 的持久视觉结果（不补一次性动画）
      if (!st.lineDone) {
        st.lineDone = true;
        st.phoneDead = true; forcePhoneDark();
      }
      st.lineGlitchAt = -1;                                // 监护仪恢复稳定波形
      drawAlert('dawn', 0);                                // 「00:25 市电恢复」暖绿
      texAlert.needsUpdate = true;
      st.warmTarget = 1;                                   // 无影灯与备用灯转暖（平滑）
      doorRed.intensity = 0.32; doorRed.color.set(0xff7a58);   // 走廊红光退场
      matUPS.emissive.set(0x6fd88a);                       // 备用电源指示转常绿
      matStandby.emissiveIntensity = 0.35;                 // 待机红点安静
      drawMonitor(st.lastT); texMon.needsUpdate = true;    // 立即刷新一帧稳定波形
    }
  }

  // ----------------------------------------------------------
  // tick 汇总（引擎以 tick(t, dt) 调用）
  // ----------------------------------------------------------

  function tick(t, dt) {
    st.lastT = t;
    if (st.alertStart < 0) st.alertStart = t;
    for (const f of anims) f(t, dt);

    // 监护仪波形滚动（~30fps 节流重绘；glitch 由 drawMonitor 按状态生成）
    if (t - st.monLast > 0.033) {
      st.monLast = t;
      drawMonitor(t);
      texMon.needsUpdate = true;
    }

    // 告警屏倒计时（alert 态：12:00 起逐秒递减；line/dawn 已被 setState 定格）
    if (st.name === 'alert') {
      const secs = Math.max(0, 720 - Math.floor(t - st.alertStart));
      if (secs !== st.lastDrawnSec) {
        st.lastDrawnSec = secs;
        drawAlert('alert', secs);
        texAlert.needsUpdate = true;
      }
    }

    // 走廊红光闪一次（line 触发，1.1s 内急闪三次后恢复）
    if (st.doorFlashAt >= 0) {
      const p = (t - st.doorFlashAt) / 1.1;
      if (p >= 1) {
        st.doorFlashAt = -1;
        if (st.name !== 'dawn') { doorRed.intensity = 0.65; matDoorRed.opacity = 0.4; }
      } else {
        const f = Math.abs(Math.sin(p * PI * 3)) * (1 - p);
        doorRed.intensity = 0.65 + f * 1.8;
        matDoorRed.opacity = 0.4 + f * 0.45;
      }
    }

    // 手机屏：黑屏为主，每 8~12 秒亮起 1.5 秒又熄（line 后彻底熄灭）
    if (!st.phoneDead) {
      if (t >= st.nextPhoneLit) { st.phoneLitUntil = t + 1.5; st.nextPhoneLit = t + 8 + rnd() * 4; }
      const want = t < st.phoneLitUntil ? texPhoneLit : texPhoneDark;
      if (matPhone.map !== want) { matPhone.map = want; matPhone.needsUpdate = true; }
    }

    // 窗外楼群红闪点（交替慢闪；dawn 趋熄）
    const beaconK = 1 - st.warmK * 0.75;
    matBeacon1.opacity = (0.2 + 0.55 * Math.abs(Math.sin(t * 0.9))) * beaconK;
    matBeacon2.opacity = (0.15 + 0.5 * Math.abs(Math.sin(t * 0.9 + 2.1))) * beaconK;

    // dawn 转暖过渡（2s 左右平滑趋近）
    if (st.warmK !== st.warmTarget) {
      st.warmK += (st.warmTarget - st.warmK) * Math.min(1, dt * 1.4);
      if (Math.abs(st.warmK - st.warmTarget) < 0.004) st.warmK = st.warmTarget;
      const k = st.warmK;
      surgLightPt.intensity = 1.1 + k * 0.8;               // 无影灯转暖提亮
      surgLightPt.color.lerpColors(C.surg0, C.surg1, k);
      matLampFace.emissiveIntensity = 0.5 + k * 0.45;
      matLampFace.emissive.lerpColors(C.surg0, C.surg1, k);
      winLight.intensity = 1.3 + k * 0.6;                  // 窗外天色将明
      winLight.color.lerpColors(C.win0, C.win1, k);
      medLight.intensity = 2.0 + k * 0.4;                  // 备用灯整体转暖
      medLight.color.lerpColors(C.med0, C.med1, k);
      matSky.color.lerpColors(C.sky0, C.sky1, k);          // 天空转暖发亮
      matFar.color.lerpColors(C.bld0, C.bld1, k);
      matNear.color.lerpColors(C.bld0, C.bld1, k);
      matRain.opacity = 0.9 - k * 0.55;                    // 雨势减弱
      matAlertGlow.opacity = 0.5 - k * 0.4;                // 告警红晕退场
      matColdSpot.opacity = 0.55 + k * 0.1;
    }
  }

  setState('alert');   // 初始默认态

  return { tick, setState, colliders, inspectables };
}

// default 导出与具名导出同一实现（引擎以具名 buildRoom 调用，双入口兼容）
export default buildRoom;
