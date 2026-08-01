// ============================================================
// rooms/oldtown.js — 旧城区楼梯间 · 真实 3D 房间构建器
// 角色标签：场景美术_AgentA（rooms/oldtown.js）
//
// 契约（engine3d.js 房间模式，与 rooms/birthday.js / rooms/hospital.js
// 完全一致，冻结勿改）：
//   buildRoom(THREE, world, track, { cfg, registerPick })
//     world：房间内容全部 add 进该 Group
//     track(res)：注册 Geometry / Material / Texture，统一 dispose
//     registerPick(mesh, id)：把某个 Mesh 注册为可点击的调查物件
//   返回 { tick(t, dt), setState(name), colliders, inspectables }
//     ※ 引擎实际以 tick(t, dt) 调用（t=累计秒）
//   ※ 另挂 default 导出指向同一函数（与具名导出同一实现，双入口兼容）
//
// 冻结坐标（docs/OLDTOWN_ROOM_REDESIGN.md §二/§三，与 chars/zhoulan.js 共用）：
//   房间净 x∈[-2.25,2.25]（4.5m）、z∈[-2.75,2.75]（5.5m）、高 2.8m
//   门：前墙 z=+2.75 的 x≈-1.4（左开，与前两房错开；返回热点由引擎
//     放置，本文件只留门洞与门面）；门上方应急灯 (-1.4,2.5,2.7)
//   上行楼梯：右区 x∈[0.9,2.25]，自 z=2.2 向 z=-2.75 抬升 9 级（视觉のみ，
//     底部 AABB 碰撞封锁）；顶部 z=-2.6 防火门封闭 +「安全出口」绿牌微光；
//     雨水细流顺台阶下淌（细流贴片 + 滴答动画）
//   高窗：左墙 x=-2.25 开洞 z∈[-1.0,0.6]、y∈[1.5,2.4]；雨痕 + 停电楼群
//     （零星备用灯、部分玫红闪）
//   电箱：后墙 (-1.2,1.5,-2.73)，箱门半开、开关跳下
//   消防栓箱：后墙 (0.4,1.0,-2.73)，玻璃门半开，内有防水证据袋
//   通风井：后墙低处 (-0.5,0.35,-2.73)，格栅传声
//   管道：后墙顶角沿墙走管 + 滴水（接水桶）
//   台阶一层 (1.35,0.45,1.6)：录音笔 + 折叠充电片（玫红充电指示点）
//   采访包：(-0.55,0.22,0.95) 敞开，露出草稿与便签
//   窗台：(-2.05,1.55,0.2) 手机（屏朝下）+ (-2.0,1.55,0.55) 无糖冰咖啡
//   周岚站位 (-0.9,0,0.7)（人偶由 chars/zhoulan.js 叠放，本文件不建）
//
// 叙事基调：白噪次夜 01:04 前后。周岚发布内部文件（23:41）后发现自己的
//   通讯记录被改写——「23:58 与林屿的实时通话」其实是他 23:32 预录的告别。
//   停电的旧城区楼梯间里，她把证据装进防水袋离线保存，从此成为「未来向
//   玩家发送警告的人」（fm_warn3：「不要让07恢复全部记忆，它不是林屿。」）。
//   停电雨夜、潮湿、警觉、克制的近未来现实主义；禁赛博朋克霓虹滥光。
// 预算：三角形 ≤80k；canvas 纹理 ≤512（窗外夜景 1024×512 例外）。
// 灯光：PointLight ≤6 + 引擎环境光；禁止 Bloom/后期；假阴影 AO。
// ============================================================

export function buildRoom(THREE, world, track, { cfg, registerPick }) {
  const anims = [];               // tick 动画回调集合
  const PI = Math.PI;

  // ----------------------------------------------------------
  // 基础工具
  // ----------------------------------------------------------

  // 确定性伪随机（夜景楼灯/纹理斑驳等，避免每次刷新布局跳动）
  let _seed = 20490728;           // 白噪次夜
  function rnd() {
    _seed = (_seed * 16807) % 2147483647;
    return (_seed - 1) / 2147483646;
  }

  // canvas 程序化纹理（≤512，夜景 1024×512 例外），统一 track + sRGB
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

  // 水泥墙：灰底 + 顶部渗水竖渍 + 底部潮气上泛 + 模板拼缝（rep 6×3）
  const texWall = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#6b6f6c'; g.fillRect(0, 0, w, h);
    // 细噪点（老水泥的颗粒感）
    for (let i = 0; i < 160; i++) {
      const v = 92 + rnd() * 42;
      g.fillStyle = `rgba(${v},${v + 3},${v},${0.05 + rnd() * 0.07})`;
      g.fillRect(rnd() * w, rnd() * h, 2, 2);
    }
    // 顶部渗水留下的竖向水渍（上深下淡，停电雨夜刚洇下来）
    for (let i = 0; i < 5; i++) {
      const x0 = rnd() * w, len = 30 + rnd() * 70, sw = 3 + rnd() * 6;
      const grad = g.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, 'rgba(48,52,50,0.34)');
      grad.addColorStop(1, 'rgba(48,52,50,0)');
      g.fillStyle = grad;
      g.fillRect(x0, 0, sw, len);
    }
    // 底部潮气上泛（下深上淡）
    const dg = g.createLinearGradient(0, h, 0, h * 0.5);
    dg.addColorStop(0, 'rgba(40,44,42,0.42)');
    dg.addColorStop(1, 'rgba(40,44,42,0)');
    g.fillStyle = dg; g.fillRect(0, h * 0.5, w, h * 0.5);
    // 模板拼缝
    g.strokeStyle = 'rgba(70,75,72,0.5)'; g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, w - 1, h - 1);
  }, 6, 3);

  // 水磨石地板：灰底 + 多色碎石颗粒 + 拼缝 + 局部潮湿暗斑（弱反光）
  const texFloor = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#585d60'; g.fillRect(0, 0, w, h);
    // 水磨石碎石颗粒（灰白/深灰/少量米黄与暗蓝）
    const chipCols = ['#767b7e', '#4a4e52', '#8a857a', '#5d6a72', '#6e7478'];
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = chipCols[(rnd() * chipCols.length) | 0];
      g.globalAlpha = 0.25 + rnd() * 0.4;
      const s = 1 + rnd() * 3;
      g.fillRect(rnd() * w, rnd() * h, s, s * (0.6 + rnd() * 0.8));
    }
    g.globalAlpha = 1;
    // 拼缝（每块 256px → 实际约 1.2m 见方）
    g.strokeStyle = 'rgba(52,56,58,0.8)'; g.lineWidth = 2;
    g.beginPath();
    g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
    g.moveTo(0, h / 2); g.lineTo(w, h / 2);
    g.stroke();
    g.strokeStyle = 'rgba(120,126,128,0.3)'; g.lineWidth = 1;
    g.strokeRect(1, 1, w - 2, h - 2);
    // 局部潮湿暗斑（雨水被鞋底带进来的大片湿地）
    for (let i = 0; i < 5; i++) {
      const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 60;
      const rg = g.createRadialGradient(x, y, 4, x, y, r);
      rg.addColorStop(0, 'rgba(38,44,48,0.32)');
      rg.addColorStop(1, 'rgba(38,44,48,0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill();
    }
    // 擦不净的旧鞋印（两道淡弧）
    g.strokeStyle = 'rgba(40,44,46,0.18)'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.arc(w * 0.3, h * 0.7, w * 0.2, 0.3, 1.9); g.stroke();
    g.beginPath(); g.arc(w * 0.75, h * 0.3, w * 0.16, 3.4, 5.1); g.stroke();
  }, 2, 2);

  // 天花板：水泥板 + 拼缝 + 楼梯上方渗水晕圈
  const texCeil = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#5c605e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(72,76,74,0.6)'; g.lineWidth = 1;
    g.strokeRect(0.5, 0.5, w - 1, h - 1);
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    // 渗水晕圈（同心淡环，老楼的雨夜常态）
    for (let i = 0; i < 2; i++) {
      const x = w * (0.3 + rnd() * 0.4), y = h * (0.3 + rnd() * 0.4);
      for (let r = 8; r < 34; r += 8) {
        g.strokeStyle = `rgba(44,48,46,${0.28 - r * 0.006})`;
        g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, r + rnd() * 2, 0, PI * 2); g.stroke();
      }
    }
  }, 4, 4);

  // 玻璃雨痕（透明底：竖向水痕 + 圆滴；停电雨夜，密而冷）
  const texRain = canvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x0 = rnd() * w, y0 = rnd() * h * 0.3, len = 80 + rnd() * (h - y0 - 40);
      const grad = g.createLinearGradient(x0, y0, x0, y0 + len);
      grad.addColorStop(0, 'rgba(175,200,215,0)');
      grad.addColorStop(0.3, 'rgba(175,200,215,0.4)');
      grad.addColorStop(1, 'rgba(165,195,210,0.12)');
      g.strokeStyle = grad; g.lineWidth = 1 + rnd() * 2;
      g.beginPath(); g.moveTo(x0, y0);
      g.bezierCurveTo(x0 + (rnd() - 0.5) * 14, y0 + len * 0.4, x0 + (rnd() - 0.5) * 14, y0 + len * 0.7, x0 + (rnd() - 0.5) * 9, y0 + len);
      g.stroke();
    }
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 2.6;
      g.fillStyle = 'rgba(195,220,230,0.5)';
      g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, PI * 2); g.fill();
    }
  });

  // 窗外雨夜天空（1024×512 例外尺寸）：停电的旧城区，几乎没有城市光
  const texSky = canvasTex(1024, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#04080e');
    sky.addColorStop(0.55, '#081018');
    sky.addColorStop(0.85, '#0c1620');
    sky.addColorStop(1, '#101c26');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    // 地平线一线极淡的环境光（远处未停电的城区，压到最低）
    const glow = g.createLinearGradient(0, h * 0.7, 0, h);
    glow.addColorStop(0, 'rgba(90,115,130,0)');
    glow.addColorStop(1, 'rgba(95,120,130,0.10)');
    g.fillStyle = glow; g.fillRect(0, h * 0.7, w, h * 0.3);
    // 雨幕斜丝（极淡）
    g.strokeStyle = 'rgba(150,180,195,0.07)'; g.lineWidth = 1;
    for (let i = 0; i < 130; i++) {
      const x = rnd() * w, y = rnd() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5, y + 26); g.stroke();
    }
  });

  // 远楼剪影层（停电楼群：大半熄窗，零星琥珀备用灯，个别玫红闪位）
  const texFar = canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let x = 0;
    while (x < w) {
      const bw = 40 + rnd() * 54, bh = h * 0.36 + rnd() * h * 0.38, by = h - bh;
      g.fillStyle = '#0a0f15';
      g.fillRect(x, by, bw, bh);
      const cols = Math.floor(bw / 13), rowsN = Math.floor(bh / 17);
      for (let cx = 0; cx < cols; cx++)
        for (let cy = 0; cy < rowsN; cy++) {
          const r = rnd();
          if (r < 0.06) {                          // 零星备用灯（琥珀，压暗）
            g.fillStyle = 'rgba(255,190,110,0.5)';
            g.fillRect(x + 3 + cx * 13, by + 5 + cy * 17, 4, 6);
          } else if (r < 0.085) {                  // 个别玫红窗（白噪后的异常色）
            g.fillStyle = 'rgba(224,73,122,0.55)';
            g.fillRect(x + 3 + cx * 13, by + 5 + cy * 17, 4, 6);
          }
        }
      // 楼顶航空障碍灯位（暗红小点，不发光泛滥）
      if (rnd() < 0.4) {
        g.fillStyle = 'rgba(200,70,60,0.6)';
        g.fillRect(x + bw * 0.5, by - 3, 3, 3);
      }
      x += bw + 4 + rnd() * 12;
    }
  });

  // 近楼剪影层（更深色，老居民楼：几乎全黑，偶尔一扇备用灯的窗）
  const texNear = canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    let x = -6;
    while (x < w) {
      const bw = 56 + rnd() * 62, bh = h * 0.42 + rnd() * h * 0.4, by = h - bh;
      g.fillStyle = '#060a10';
      g.fillRect(x, by, bw, bh);
      const cols = Math.floor(bw / 15), rowsN = Math.floor(bh / 18);
      for (let cx = 0; cx < cols; cx++)
        for (let cy = 0; cy < rowsN; cy++) {
          const r = rnd();
          if (r < 0.075) {
            g.fillStyle = 'rgba(255,196,118,0.65)';
            g.fillRect(x + 4 + cx * 15, by + 6 + cy * 18, 5, 7);
          } else if (r < 0.1) {
            g.fillStyle = 'rgba(230,80,128,0.6)';
            g.fillRect(x + 4 + cx * 15, by + 6 + cy * 18, 5, 7);
          }
        }
      // 楼顶水箱/天线剪影（旧城区天际线特征）
      if (rnd() < 0.6) {
        g.fillStyle = '#060a10';
        g.fillRect(x + bw * 0.2, by - 10, 14, 10);
        g.fillRect(x + bw * 0.7, by - 16, 2, 16);
      }
      x += bw + 8 + rnd() * 20;
    }
  });

  // 玫红径向光晕（证据袋警告光 / 手机警告光 / 楼群玫红闪点共用）
  const texRoseGlow = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rg = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(238,84,130,0.85)');
    rg.addColorStop(0.45, 'rgba(224,73,122,0.30)');
    rg.addColorStop(1, 'rgba(214,66,114,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });

  // 窗边地面冷色光斑（雨夜反光，贴地）
  const texColdSpot = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const rg = g.createRadialGradient(128, 128, 8, 128, 128, 124);
    rg.addColorStop(0, 'rgba(110,145,180,0.4)');
    rg.addColorStop(0.55, 'rgba(105,140,175,0.16)');
    rg.addColorStop(1, 'rgba(100,135,170,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });

  // 「安全出口」绿牌：绿底白字 + 左向箭头（楼顶防火门上方，微光）
  const texExitSign = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#0d4a2e'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#cfe8d8'; g.lineWidth = 3;
    g.strokeRect(4, 4, w - 8, h - 8);
    // 左向箭头（指向楼梯下行方向）
    g.fillStyle = '#e8f4ec';
    g.beginPath();
    g.moveTo(22, 32); g.lineTo(42, 16); g.lineTo(42, 26);
    g.lineTo(66, 26); g.lineTo(66, 38); g.lineTo(42, 38); g.lineTo(42, 48);
    g.closePath(); g.fill();
    g.font = 'bold 30px sans-serif'; g.textAlign = 'left';
    g.fillText('安全出口', 80, 43);
  });

  // 防火门告示：「防火门 保持关闭」
  const texDoorSign = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#d8d4c8'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8a2620'; g.lineWidth = 4;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#8a2620'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center';
    g.fillText('防火门', w / 2, 27);
    g.fillText('保持关闭', w / 2, 50);
    g.textAlign = 'left';
  });

  // 消火栓箱标牌：红底白字
  const texHydrant = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#9a2a22'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e8d8d0'; g.lineWidth = 3;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#f0e4dc'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    g.fillText('消火栓', w / 2, 42);
    g.textAlign = 'left';
  });

  // 通风井格栅（深色底 + 横向百叶缝）
  const texVent = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#0a0d10'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const y = 8 + i * 9;
      g.fillStyle = '#20262c';                             // 百叶片上缘
      g.fillRect(6, y, w - 12, 3);
      g.fillStyle = '#04060a';                             // 片下阴影缝
      g.fillRect(6, y + 3, w - 12, 4);
    }
    g.strokeStyle = '#3a424a'; g.lineWidth = 3;
    g.strokeRect(2, 2, w - 4, h - 4);
  });

  // 台阶雨水细流（透明底：一条扭曲的水线 + 沿途碎滴）
  const texStream = canvasTex(64, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let s = 0; s < 2; s++) {
      const x0 = 18 + s * 24 + (rnd() - 0.5) * 6;
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(170,200,220,0.05)');
      grad.addColorStop(0.25, 'rgba(170,200,220,0.4)');
      grad.addColorStop(1, 'rgba(160,190,215,0.15)');
      g.strokeStyle = grad; g.lineWidth = 2.5 - s;
      g.beginPath(); g.moveTo(x0, 0);
      let x = x0;
      for (let y = 0; y < h; y += 32) {
        x += (rnd() - 0.5) * 8;
        g.lineTo(x, y + 32);
      }
      g.stroke();
    }
    for (let i = 0; i < 16; i++) {
      g.fillStyle = 'rgba(190,215,230,0.4)';
      g.beginPath(); g.arc(rnd() * w, rnd() * h, 1 + rnd() * 1.6, 0, PI * 2); g.fill();
    }
  });

  // 未发送的报道草稿（纸底 + 密行 + 红笔批注「未经完整验证」）
  const texDraft = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e8e2d0'; g.fillRect(0, 0, w, h);
    // 标题两行（较粗的深灰行）
    g.fillStyle = '#4a4640';
    g.fillRect(20, 18, 150, 7);
    g.fillRect(20, 32, 110, 5);
    // 正文密行（手写感长短不一）
    g.strokeStyle = 'rgba(80,78,70,0.6)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const y = 52 + i * 13, len = 150 + ((i * 37) % 60);
      g.beginPath(); g.moveTo(20, y);
      g.lineTo(20 + Math.min(len, w - 36), y + (rnd() - 0.5) * 1.5); g.stroke();
    }
    // 中部折痕（塞在包里压出的横折）
    g.strokeStyle = 'rgba(120,114,100,0.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, h * 0.52); g.lineTo(w, h * 0.5); g.stroke();
    // 红笔批注「未经完整验证」（她自己的笔迹，斜写在页边）
    g.fillStyle = '#a03428'; g.font = 'bold 19px sans-serif';
    g.save(); g.translate(150, 210); g.rotate(-0.09);
    g.fillText('未经完整验证', 0, 0); g.restore();
    g.strokeStyle = 'rgba(160,52,40,0.7)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(148, 218); g.lineTo(244, 210); g.stroke();
    // 页脚时间戳：23:41（按下发送的那一分钟）
    g.fillStyle = '#6a6458'; g.font = 'bold 13px monospace';
    g.fillText('7.27  23:41', 20, 240);
  });

  // 折过很多次的记者证（纸底 + 照片位 + 发白的折痕）
  const texPressCard = canvasTex(128, 192, (g, w, h) => {
    g.fillStyle = '#e2dac4'; g.fillRect(0, 0, w, h);
    // 顶部红头「记者证」
    g.fillStyle = '#9a2a22'; g.fillRect(0, 0, w, 26);
    g.fillStyle = '#f0e4d8'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center';
    g.fillText('记者证', w / 2, 19);
    // 照片位（更年轻时的她：简单剪影 + 比现在亮的眼神两点）
    g.fillStyle = '#c8c0ac'; g.fillRect(12, 36, 44, 56);
    g.fillStyle = '#8a7f6a';
    g.beginPath(); g.arc(34, 58, 12, 0, PI * 2); g.fill();          // 头
    g.beginPath(); g.ellipse(34, 86, 16, 12, 0, PI, 0); g.fill();   // 肩
    g.fillStyle = 'rgba(240,236,224,0.9)';
    g.fillRect(28, 54, 3, 2); g.fillRect(37, 54, 3, 2);             // 亮眼神
    // 姓名与编号（印刷行）
    g.fillStyle = '#4a4438'; g.font = 'bold 15px sans-serif'; g.textAlign = 'left';
    g.fillText('周岚', 64, 52);
    g.fillStyle = '#7a7260'; g.font = '10px monospace';
    g.fillText('ZL-2015-041', 64, 68);
    g.fillText('澜城晚报 · 调查部', 12, 116);
    g.fillText('2048 年检', 12, 132);
    // 折痕发白（一横两斜：被折过很多次的纸证）
    g.strokeStyle = 'rgba(250,246,236,0.85)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, h * 0.48); g.lineTo(w, h * 0.52); g.stroke();
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(w * 0.2, h); g.lineTo(w * 0.65, 0); g.stroke();
    g.beginPath(); g.moveTo(w * 0.85, h); g.lineTo(w * 0.4, h * 0.3); g.stroke();
    // 边缘磨旧（四角淡擦白）
    g.fillStyle = 'rgba(250,246,236,0.4)';
    for (const [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      g.beginPath(); g.arc(cx, cy, 14, 0, PI * 2); g.fill();
    }
  });

  // 「我遗漏了什么」便签（她的习惯：重要采访后手写一行）
  const texNotebook = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#f0e6c8'; g.fillRect(0, 0, w, h);
    // 便签顶部的黄色胶边
    g.fillStyle = '#d8cc9e'; g.fillRect(0, 0, w, 12);
    // 手写字行（蓝黑墨水）
    g.fillStyle = '#2e3a52'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center';
    g.fillText('我遗漏了什么', w / 2, 58);
    // 下面一道用力的下划线 + 一个没写完的问号
    g.strokeStyle = '#2e3a52'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(18, 70); g.lineTo(w - 18, 72); g.stroke();
    g.font = 'bold 20px sans-serif';
    g.fillText('?', w - 24, 96);
    g.textAlign = 'left';
  });

  // 证据袋里的纸条（手写警告：不要让07恢复全部记忆）
  const texNote = canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#efe8d4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#33302c'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center';
    g.fillText('不要让07恢复全部记忆', w / 2, 26);
    g.fillStyle = '#5a3028';
    g.fillText('它不是林屿', w / 2, 48);
    g.textAlign = 'left';
  });

  // 手机屏（128×224）：黑屏 / 亮起（23:58 通话记录界面）两张
  const texPhoneDark = canvasTex(128, 224, (g, w, h) => {
    g.fillStyle = '#050607'; g.fillRect(0, 0, w, h);
    // 极淡的屏幕反光斜带（黑屏也能看出是玻璃）
    const rg = g.createLinearGradient(0, 0, w, h);
    rg.addColorStop(0.3, 'rgba(255,255,255,0)');
    rg.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    rg.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  });
  const texPhoneLit = canvasTex(128, 224, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#161e2a'); bg.addColorStop(1, '#0a0e14');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8d4e8'; g.font = 'bold 24px monospace'; g.textAlign = 'center';
    g.fillText('01:04', w / 2, 34);
    g.fillStyle = '#7f8ea4'; g.font = '11px sans-serif';
    g.fillText('7月28日 周五', w / 2, 50);
    // 通话记录卡片：23:58「与林屿的实时通话」（实为预录音）
    g.fillStyle = 'rgba(54,66,86,0.9)';
    g.beginPath();
    if (typeof g.roundRect === 'function') g.roundRect(8, 64, w - 16, 62, 8); else g.rect(8, 64, w - 16, 62);
    g.fill();
    g.fillStyle = '#9fb0c8'; g.font = '11px sans-serif';
    g.fillText('通话记录', w / 2, 80);
    g.fillStyle = '#e8ecf4'; g.font = 'bold 15px sans-serif';
    g.fillText('林屿', w / 2, 100);
    g.fillStyle = '#8fd0a8'; g.font = '11px monospace';
    g.fillText('23:58 · 已接通 26:41', w / 2, 118);
    // 更早一条：23:32 呼出（他预录告别的时间点）
    g.fillStyle = 'rgba(54,66,86,0.55)';
    g.beginPath();
    if (typeof g.roundRect === 'function') g.roundRect(8, 136, w - 16, 40, 8); else g.rect(8, 136, w - 16, 40);
    g.fill();
    g.fillStyle = '#9aa8bc'; g.font = '11px sans-serif';
    g.fillText('林屿', w / 2, 152);
    g.fillStyle = '#8a94a6'; g.font = '10px monospace';
    g.fillText('23:32 · 呼出 0:07', w / 2, 168);
    // 底部一行被改写的提示（01:04 她发现记录对不上）
    g.fillStyle = 'rgba(224,73,122,0.16)';
    g.fillRect(8, 186, w - 16, 26);
    g.fillStyle = '#e07a9e'; g.font = '10px sans-serif';
    g.fillText('记录已同步更新', w / 2, 203);
    g.textAlign = 'left';
  });

  // 咖啡杯冷凝水珠（透明底：杯壁挂的碎水滴）
  const texCondense = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 46; i++) {
      const x = rnd() * w, y = rnd() * h, r = 1 + rnd() * 2.6;
      g.fillStyle = 'rgba(215,232,240,0.5)';
      g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, PI * 2); g.fill();
    }
    // 两道汇成的水痕（大滴滑落的路径）
    g.strokeStyle = 'rgba(215,232,240,0.4)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(30, 20); g.quadraticCurveTo(34, 70, 28, 118); g.stroke();
    g.beginPath(); g.moveTo(88, 8); g.quadraticCurveTo(84, 60, 92, 110); g.stroke();
  });

  // 假阴影 AO：共享径向渐变纹理（中心深 → 边缘透明）
  const texAO = canvasTex(128, 128, (g, w, h) => {
    const rg = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    rg.addColorStop(0, 'rgba(0,0,0,0.38)');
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
  // 房间壳体：地板 / 天花板 / 四面墙（左墙开高窗洞，前墙留门洞）
  // ----------------------------------------------------------

  const matWall = std({ map: texWall, roughness: 0.85, metalness: 0.02 });
  const matCeil = std({ map: texCeil, roughness: 0.9 });
  const matFloor = std({ map: texFloor, roughness: 0.32, metalness: 0.14 });  // 水磨石湿反光

  // 地板（顶面 y=0）与天花板（底面 y=2.8）
  put(geoBox(4.7, 0.1, 5.8), matFloor, 0, -0.05, 0);
  put(geoBox(4.7, 0.1, 5.8), matCeil, 0, 2.85, 0);
  // 后墙 z=-2.75（电箱/消防栓箱/通风井/走管载体）
  put(geoBox(4.7, 2.8, 0.1), matWall, 0, 1.4, -2.8);
  // 前墙 z=+2.75：门洞 x∈[-1.85,-0.95] 高 2.1（左开门，x≈-1.4），三段补齐
  put(geoBox(0.4, 2.8, 0.1), matWall, -2.1, 1.4, 2.8);       // 门左小段
  put(geoBox(3.3, 2.8, 0.1), matWall, 0.7, 1.4, 2.8);        // 门右大段
  put(geoBox(0.9, 0.7, 0.1), matWall, -1.4, 2.45, 2.8);      // 门楣
  // 右墙 x=+2.25（楼梯靠墙）
  put(geoBox(0.1, 2.8, 5.7), matWall, 2.3, 1.4, 0);
  // 左墙 x=-2.25：高窗洞 z∈[-1.0,0.6]、y∈[1.5,2.4]，四段补齐
  put(geoBox(0.1, 1.5, 1.6), matWall, -2.3, 0.75, -0.2);     // 窗下
  put(geoBox(0.1, 0.4, 1.6), matWall, -2.3, 2.6, -0.2);      // 窗上
  put(geoBox(0.1, 2.8, 1.75), matWall, -2.3, 1.4, -1.875);   // 窗后段 z∈[-2.75,-1.0]
  put(geoBox(0.1, 2.8, 2.15), matWall, -2.3, 1.4, 1.675);    // 窗前段 z∈[0.6,2.75]

  // 踢脚线：四面墙根部一圈水泥踢脚（高 0.08，旧楼做法）
  const matBase = std({ color: 0x52565a, roughness: 0.7 });
  put(geoBox(4.5, 0.08, 0.02), matBase, 0, 0.04, -2.74);
  put(geoBox(0.02, 0.08, 5.5), matBase, 2.24, 0.04, 0);
  put(geoBox(0.02, 0.08, 3.55), matBase, -2.24, 0.04, -0.975);  // 左墙（让开窗下沿）
  put(geoBox(0.02, 0.08, 1.95), matBase, -2.24, 0.04, 1.775);

  // ---- 楼门（前墙 x≈-1.4，左开）：门框 + 关着的门板 + 旧门牌 ----
  const matDoorFrame = std({ color: 0x5a605e, roughness: 0.5, metalness: 0.4 });
  put(geoBox(0.07, 2.12, 0.14), matDoorFrame, -1.87, 1.06, 2.78);
  put(geoBox(0.07, 2.12, 0.14), matDoorFrame, -0.93, 1.06, 2.78);
  put(geoBox(1.0, 0.08, 0.14), matDoorFrame, -1.4, 2.14, 2.78);
  // 门板（深灰绿老铁门，雨夜反着一点应急灯的琥珀）
  const matDoor = std({ color: 0x4c5650, roughness: 0.55, metalness: 0.35 });
  const doorMesh = put(geoBox(0.86, 2.06, 0.045), matDoor, -1.4, 1.05, 2.79);
  // 门把手 + 左开铰链（铰链在 x=-1.85 一侧）
  put(geoBox(0.03, 0.22, 0.03), std({ color: 0x9aa2a0, roughness: 0.3, metalness: 0.8 }), -1.04, 1.0, 2.76);
  const matHinge = std({ color: 0x6a706e, roughness: 0.4, metalness: 0.7 });
  put(geoBox(0.04, 0.1, 0.03), matHinge, -1.82, 0.5, 2.765);
  put(geoBox(0.04, 0.1, 0.03), matHinge, -1.82, 1.6, 2.765);
  // 门下缝：楼道黑暗从门底渗入（无灯，纯暗缝）
  put(geoBox(0.86, 0.02, 0.01), std({ color: 0x14181a, roughness: 0.9 }), -1.4, 0.02, 2.762);
  // 旧门牌「B2」（蓝底搪瓷牌，老楼楼层牌）
  const texDoorPlate = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#2a4a6a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c8d4dc'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#e4ecf0'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
    g.fillText('B2', w / 2, 42);
    g.textAlign = 'left';
  });
  put(track(new THREE.PlaneGeometry(0.12, 0.12)),
    std({ map: texDoorPlate, roughness: 0.6 }), -1.4, 1.72, 2.766, 0, PI, 0);

  // ---- 应急灯（门上方 (-1.4,2.5,2.7)，停电后唯一听话的灯）----
  const matELightBase = std({ color: 0x3a3f3c, roughness: 0.5, metalness: 0.3 });
  put(geoBox(0.24, 0.07, 0.06), matELightBase, -1.4, 2.52, 2.72);
  // 双灯头（琥珀发光面，向两侧斜照）
  const matELamp = std({
    color: 0xf5e2c0, roughness: 0.4,
    emissive: 0xffb35c, emissiveIntensity: 1.4,
  });
  const matELampShell = std({ color: 0x50564f, roughness: 0.5, metalness: 0.3 });
  for (const sx of [-1, 1]) {
    put(geoCyl(0.032, 0.038, 0.05, 12), matELampShell, -1.4 + sx * 0.1, 2.5, 2.7, 0.5, 0, sx * 0.5);
    put(geoCyl(0.028, 0.028, 0.012, 12), matELamp, -1.4 + sx * 0.105, 2.493, 2.685, 0.5, 0, sx * 0.5);
  }
  // 拾取代理：隐形球 r=0.10 对准冻结 pos（小物件拾取契约，勿用 6cm 小球）
  const eLightPick = put(geoSph(0.1, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -1.4, 2.5, 2.7);

  // ----------------------------------------------------------
  // ① 上行楼梯区（右区 x∈[0.9,2.25]，9 级自 z=2.2 向 z=-2.75 抬升；
  //    顶部防火门封闭 + 安全出口绿牌；雨水细流顺台阶下淌）
  // ----------------------------------------------------------

  const STEP_N = 9, STEP_RUN = 0.55, STEP_RISE = 0.17;     // 顶部平台 y≈1.53
  const matStep = std({ color: 0x606468, roughness: 0.6 });        // 水泥台阶
  const matNosing = std({ color: 0x3f4448, roughness: 0.4, metalness: 0.5 }); // 防滑金属包边
  const stepMeshes = [];
  for (let i = 0; i < STEP_N; i++) {
    const topY = (i + 1) * STEP_RISE;
    const zC = 2.2 - i * STEP_RUN - STEP_RUN / 2;
    const step = put(geoBox(1.35, topY, STEP_RUN), matStep, 1.575, topY / 2, zC);
    stepMeshes.push(step);
    // 踏步前沿防滑金属包边（被踩得发亮的一道）
    put(geoBox(1.35, 0.016, 0.032), matNosing, 1.575, topY - 0.006, zC + STEP_RUN / 2 - 0.018);
  }

  // 金属扶手（左缘 x≈0.95：四根立管 + 一根顺坡扶手管）
  const matRail = std({ color: 0x9aa2a6, roughness: 0.28, metalness: 0.85 });
  const railPosts = [[2.0, 0.17], [0.4, 0.68], [-1.2, 1.19], [-2.5, 1.53]];  // [z, 踏步面 y]
  for (const [pz, py] of railPosts)
    put(geoCyl(0.014, 0.014, 0.85, 8), matRail, 0.95, py + 0.425, pz);
  // 顺坡扶手管（y 轴向圆柱旋转对齐坡向 (0, 0.281, -0.96)）
  put(geoCyl(0.02, 0.02, 4.85, 10), matRail, 0.95, 1.7, -0.225, -1.287, 0, 0);
  // 扶手与墙面的固定片（上下两处）
  put(geoBox(0.06, 0.06, 0.02), matRail, 0.95, 1.0, 2.14);
  put(geoBox(0.06, 0.06, 0.02), matRail, 0.95, 2.36, -2.55);

  // 顶部防火门（z=-2.6 封闭，压把门锁死）+ 告示 + 门缝楼道玫红
  const matFireDoor = std({ color: 0x707a7c, roughness: 0.5, metalness: 0.4 });
  put(geoBox(1.2, 1.1, 0.05), matFireDoor, 1.575, 2.08, -2.625);
  put(geoBox(1.24, 0.06, 0.07), matDoorFrame, 1.575, 2.66, -2.62);      // 门楣
  put(geoBox(0.06, 1.14, 0.07), matDoorFrame, 0.945, 2.09, -2.62);      // 左框
  put(geoBox(0.06, 1.14, 0.07), matDoorFrame, 2.205, 2.09, -2.62);      // 右框
  // 压把式逃生锁（横杆，从内侧锁死）
  put(geoBox(1.0, 0.05, 0.03), matNosing, 1.575, 1.95, -2.585);
  put(track(new THREE.PlaneGeometry(0.26, 0.13)),
    std({ map: texDoorSign, roughness: 0.7 }), 1.575, 2.25, -2.598);
  // 「安全出口」绿牌（门楣上方，微光；warning 态转亮）
  const matExitSign = std({
    map: texExitSign, roughness: 0.6,
    emissive: 0xffffff, emissiveMap: texExitSign, emissiveIntensity: 0.55,
  });
  put(track(new THREE.PlaneGeometry(0.56, 0.14)), matExitSign, 1.575, 2.72, -2.58);
  // 门底缝楼道玫红弱光（贴片代灯；warning 态楼道尽头微亮 → 提亮）
  const matDoorGap = basic({
    map: texRoseGlow, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(1.2, 0.05)), matDoorGap, 1.575, 1.55, -2.596);

  // 雨水细流：两条水线顺台阶下淌（踏面贴片 + 踢面贴片，tick 里闪烁）
  const matStream = basic({
    map: texStream, transparent: true, opacity: 0.55, depthWrite: false,
  });
  const geoTreadStream = track(new THREE.PlaneGeometry(0.07, 0.5));
  const geoRiserStream = track(new THREE.PlaneGeometry(0.07, 0.17));
  const streamMeshes = [];
  for (let i = 1; i < STEP_N; i++) {
    const topY = (i + 1) * STEP_RISE;
    const zFront = 2.2 - i * STEP_RUN;                       // 本级踏步前缘（+z 侧）
    for (const sx of [1.15, 1.75]) {                         // 两条蜿蜒水线
      const t1 = put(geoTreadStream, matStream, sx, topY + 0.003, zFront - 0.24, -PI / 2, 0, 0);
      const r1 = put(geoRiserStream, matStream, sx, topY - STEP_RISE / 2, zFront + 0.002);
      streamMeshes.push(t1, r1);
    }
  }
  // 梯脚汇水洼（细流在入口平台积成的一小片）
  const matPuddle = std({
    color: 0x1c2226, roughness: 0.08, metalness: 0.5,
    transparent: true, opacity: 0.85,
  });
  const puddleStair = put(geoCyl(0.34, 0.34, 0.006, 24), matPuddle, 1.45, 0.006, 2.3);
  puddleStair.scale.set(1.4, 1, 0.75);

  // ----------------------------------------------------------
  // ② 高窗区（左墙 x=-2.25，洞 z∈[-1.0,0.6]、y∈[1.5,2.4]）：
  //    窗框 / 雨痕玻璃 / 窗外停电楼群 / 玫红闪点 / 冷光斑 / 窗台
  // ----------------------------------------------------------

  const matFrame = std({ color: 0x4e565a, roughness: 0.5, metalness: 0.5 });
  // 窗框四边（洞中心 z=-0.2，宽 1.6、高 0.9）
  put(geoBox(0.14, 0.07, 1.74), matFrame, -2.25, 2.435, -0.2);
  put(geoBox(0.14, 0.07, 1.74), matFrame, -2.25, 1.465, -0.2);
  put(geoBox(0.14, 1.04, 0.07), matFrame, -2.25, 1.95, -1.035);
  put(geoBox(0.14, 1.04, 0.07), matFrame, -2.25, 1.95, 0.635);
  put(geoBox(0.05, 0.9, 0.04), matFrame, -2.25, 1.95, -0.2);       // 竖梃
  // 窗台（向房内伸出 0.3：手机与冰咖啡的放置面，台面 y≈1.52）
  const matSill = std({ color: 0x5c6266, roughness: 0.45 });
  put(geoBox(0.32, 0.04, 1.72), matSill, -2.09, 1.5, -0.2);
  // 玻璃（微透冷色）
  const matGlass = std({
    color: 0x7f9cb0, transparent: true, opacity: 0.16,
    roughness: 0.85, metalness: 0.25, side: THREE.DoubleSide,
  });
  const glassMesh = put(track(new THREE.PlaneGeometry(1.6, 0.9)), matGlass, -2.28, 1.95, -0.2, 0, PI / 2, 0);
  // 玻璃内侧雨痕层（warning 态雨势减弱 → 透明度下调）
  const matRain = basic({ map: texRain, transparent: true, opacity: 0.9, depthWrite: false });
  put(track(new THREE.PlaneGeometry(1.6, 0.9)), matRain, -2.235, 1.95, -0.2, 0, PI / 2, 0);

  // 窗外：雨夜天空 + 远/近两层停电楼群剪影
  const matSky = basic({ map: texSky });
  put(track(new THREE.PlaneGeometry(9, 4.5)), matSky, -4.3, 2.0, -0.2, 0, PI / 2, 0);
  const matFar = basic({ map: texFar, transparent: true });
  put(track(new THREE.PlaneGeometry(7, 3)), matFar, -3.7, 1.7, -0.2, 0, PI / 2, 0);
  const matNear = basic({ map: texNear, transparent: true });
  put(track(new THREE.PlaneGeometry(6.2, 2.6)), matNear, -3.0, 1.32, -0.15, 0, PI / 2, 0);
  // 楼群中的两处玫红闪点（Sprite 叠加，tick 交替慢闪；白噪后的异常色）
  const matBeacon1 = track(new THREE.SpriteMaterial({
    map: texRoseGlow, color: 0xe8497a, transparent: true, opacity: 0.4,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const beacon1 = new THREE.Sprite(matBeacon1);
  beacon1.position.set(-2.95, 1.85, -0.75); beacon1.scale.set(0.12, 0.12, 1);
  world.add(beacon1);
  const matBeacon2 = track(new THREE.SpriteMaterial({
    map: texRoseGlow, color: 0xe8497a, transparent: true, opacity: 0.35,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const beacon2 = new THREE.Sprite(matBeacon2);
  beacon2.position.set(-2.95, 1.55, 0.5); beacon2.scale.set(0.09, 0.09, 1);
  world.add(beacon2);

  // 窗边地面冷色光斑（雨夜反光贴地）
  const matColdSpot = basic({
    map: texColdSpot, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(1.8, 1.6)), matColdSpot, -1.6, 0.012, -0.2, -PI / 2, 0, 0);

  // ---- 窗台物件：手机（屏朝下）+ 无糖冰咖啡 ----
  // 手机：黑机身屏朝下放在窗台上，一角垫着充电线头（微斜，屏光能从边缘渗出）
  const matPhoneBody = std({ color: 0x1c1f22, roughness: 0.35, metalness: 0.5 });
  const phoneBody = put(geoBox(0.075, 0.008, 0.15), matPhoneBody, -2.05, 1.527, 0.2, 0.03, 0.25, 0);
  const matPhoneScr = basic({ map: texPhoneDark });
  put(track(new THREE.PlaneGeometry(0.066, 0.14)), matPhoneScr, -2.05, 1.5225, 0.2, PI / 2 + 0.03, 0, -0.25);
  // 垫在手机一角的充电线头（一小段白色线头从窗台垂下）
  put(geoCyl(0.004, 0.004, 0.1, 6), std({ color: 0xd8d8d2, roughness: 0.6 }), -2.09, 1.48, 0.28, 0.4, 0, 0.2);
  // 屏光渗出贴片（signal 态手机屏幕亮起：冷白从机身下沿漏出；warning 态转玫红）
  const matPhoneGlow = basic({
    color: 0x9fc8ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(0.15, 0.23)), matPhoneGlow, -2.05, 1.5215, 0.2, -PI / 2, 0, 0.25);
  // 屏光在玻璃上的反光斑（signal 后出现）
  const matPhoneReflect = basic({
    map: texColdSpot, color: 0x9fc8ff, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(0.3, 0.22)), matPhoneReflect, -2.232, 1.8, 0.2, 0, PI / 2, 0);
  // 拾取代理：隐形球 r=0.09 对准冻结 pos
  const phonePick = put(geoSph(0.09, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -2.05, 1.55, 0.2);

  // 无糖冰咖啡（冰早化完了：均质深褐液体 + 杯壁冷凝 + 杯盖弯吸管）
  const matCup = std({
    color: 0xdfe8ea, transparent: true, opacity: 0.32,
    roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide,
  });
  put(geoCyl(0.033, 0.027, 0.13, 16, true), matCup, -2.0, 1.585, 0.55);
  // 杯壁冷凝水珠层（贴杯外侧）
  const matCondense = basic({
    map: texCondense, transparent: true, opacity: 0.75, depthWrite: false,
    side: THREE.DoubleSide,
  });
  put(geoCyl(0.0335, 0.0275, 0.12, 16, true), matCondense, -2.0, 1.585, 0.55);
  // 化完冰的咖啡液（深褐，液面平静）
  put(geoCyl(0.029, 0.024, 0.1, 14), std({ color: 0x2e1d12, roughness: 0.25, transparent: true, opacity: 0.92 }), -2.0, 1.575, 0.55);
  // 杯盖 + 弯折吸管
  put(geoCyl(0.034, 0.034, 0.012, 16), std({ color: 0xcfd6d4, transparent: true, opacity: 0.5, roughness: 0.3 }), -2.0, 1.656, 0.55);
  put(geoCyl(0.004, 0.004, 0.07, 6), std({ color: 0xd8d2c4, roughness: 0.5 }), -1.99, 1.685, 0.55, 0, 0, 0.5);
  // 杯底在窗台上洇开的一圈水印
  const matWaterRing = basic({
    color: 0x8fb4c8, transparent: true, opacity: 0.25, depthWrite: false,
  });
  put(track(new THREE.RingGeometry(0.036, 0.046, 20)), matWaterRing, -2.0, 1.522, 0.55, -PI / 2, 0, 0);
  // 拾取代理：隐形球 r=0.09 对准冻结 pos
  const coffeePick = put(geoSph(0.09, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -2.0, 1.55, 0.55);

  // ----------------------------------------------------------
  // ③ 后墙设施区：跳闸电箱 / 消防栓箱（内有防水证据袋）/
  //    通风井格栅 / 顶角走管 + 滴水 / 电箱下方纸箱堆
  // ----------------------------------------------------------

  // ---- 跳闸电箱（(-1.2,1.5,-2.73)，箱门半开、开关跳下：不是故障，是限电）----
  const matPowerBox = std({ color: 0x6a7276, roughness: 0.45, metalness: 0.55 });
  const powerBoxBody = put(geoBox(0.45, 0.55, 0.12), matPowerBox, -1.2, 1.5, -2.69);
  // 箱内背板 + 三只支路开关（横向闭合位）+ 总开关（跳下位）
  put(geoBox(0.4, 0.5, 0.01), std({ color: 0x2c3236, roughness: 0.6 }), -1.2, 1.5, -2.745);
  const matBreaker = std({ color: 0xc8ccd0, roughness: 0.5 });
  for (let i = 0; i < 3; i++)
    put(geoBox(0.05, 0.03, 0.025), matBreaker, -1.32 + i * 0.09, 1.6, -2.725);
  // 总开关扳把：跳下（向斜下方打，整楼停电的位置）
  put(geoBox(0.025, 0.07, 0.025), std({ color: 0xa03428, roughness: 0.5 }), -1.2, 1.38, -2.72, 0.7, 0, 0);
  // 「限电」手写纸条（物业贴的，解释写在最直白的两个字里）
  const texLimit = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#e8e2ce'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a4438'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
    g.fillText('限电', w / 2, 30);
    g.font = '11px sans-serif';
    g.fillText('另行通知', w / 2, 50);
    g.textAlign = 'left';
  });
  put(track(new THREE.PlaneGeometry(0.09, 0.09)),
    std({ map: texLimit, roughness: 0.9 }), -1.02, 1.62, -2.738, 0, 0, 0.06);
  // 箱门（左铰链，半开 52°：她刚才拉开确认过开关位置）
  const pboxDoor = new THREE.Group();
  pboxDoor.position.set(-1.425, 1.5, -2.63);
  pboxDoor.rotation.y = -0.9;
  world.add(pboxDoor);
  put(geoBox(0.43, 0.53, 0.015), matPowerBox, 0.215, 0, 0, 0, 0, 0, pboxDoor);
  put(geoBox(0.03, 0.05, 0.02), matNosing, 0.4, 0, 0.015, 0, 0, 0, pboxDoor);   // 门扣

  // 电箱下方纸箱堆（落地杂物：两只周转纸箱 + 一只压扁的，雨水洇软了角）
  const matCard = std({ color: 0x8a7458, roughness: 0.9 });
  const matCardDark = std({ color: 0x6e5c44, roughness: 0.95 });
  put(geoBox(0.5, 0.34, 0.4), matCard, -1.2, 0.17, -2.5);
  put(geoBox(0.4, 0.28, 0.34), matCardDark, -1.24, 0.48, -2.52, 0, 0.14, 0);
  const flatBox = put(geoBox(0.46, 0.02, 0.36), matCard, -0.92, 0.16, -2.45, 0, 0.3, 0.28);
  flatBox.rotation.x = 0.12;
  // 纸箱上的胶带十字
  put(geoBox(0.06, 0.005, 0.4), matCardDark, -1.2, 0.345, -2.5);
  addAO(-1.15, 0.008, -2.5, 0.85, 0.6);

  // ---- 消防栓箱（(0.4,1.0,-2.73)，玻璃门半开，内有防水证据袋）----
  const matHyd = std({ color: 0x8a2a24, roughness: 0.5, metalness: 0.25 });
  put(geoBox(0.55, 0.7, 0.16), matHyd, 0.4, 1.0, -2.67);
  // 箱内：栓阀（红圆轮）+ 卷盘水带 + 防水证据袋
  put(geoCyl(0.05, 0.05, 0.04, 14), matHyd, 0.3, 0.88, -2.7, PI / 2, 0, 0);
  put(track(new THREE.TorusGeometry(0.09, 0.025, 8, 20)),
    std({ color: 0x9a9284, roughness: 0.8 }), 0.52, 0.85, -2.71);
  // 防水证据袋（半透明封口袋：里面是复印件 + 那张纸条）
  const matPouch = std({
    color: 0xc8d8dc, transparent: true, opacity: 0.3,
    roughness: 0.2, side: THREE.DoubleSide,
  });
  put(geoBox(0.24, 0.32, 0.02), matPouch, 0.4, 1.06, -2.68, 0, 0, -0.06);
  // 袋内复印件（两页白纸的轮廓）
  put(geoBox(0.2, 0.27, 0.006), std({ color: 0xe4e0d2, roughness: 0.9 }), 0.4, 1.05, -2.685, 0, 0, -0.06);
  // 袋面纸条「不要让07恢复全部记忆」（warning 态泛玫红光）
  const matNote = std({
    map: texNote, roughness: 0.9,
    emissive: 0xe8497a, emissiveMap: texNote, emissiveIntensity: 0,
  });
  put(track(new THREE.PlaneGeometry(0.15, 0.075)), matNote, 0.4, 1.08, -2.668, 0, 0, -0.06);
  // 袋口压条（自封条的一道蓝）
  put(geoBox(0.24, 0.015, 0.022), std({ color: 0x3a6a9a, roughness: 0.5 }), 0.4, 1.215, -2.68, 0, 0, -0.06);
  // 证据袋玫红警告光（Sprite，warning 态淡入）
  const matBagGlow = track(new THREE.SpriteMaterial({
    map: texRoseGlow, color: 0xe8497a, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  const bagGlow = new THREE.Sprite(matBagGlow);
  bagGlow.position.set(0.4, 1.05, -2.56); bagGlow.scale.set(0.42, 0.42, 1);
  world.add(bagGlow);
  // 拾取代理：隐形球 r=0.10 对准冻结 pos（藏在箱内，射线只打拾取目标，无遮挡问题）
  const bagPick = put(geoSph(0.1, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), 0.4, 1.0, -2.73);
  // 消火栓标牌（箱顶）
  put(track(new THREE.PlaneGeometry(0.2, 0.1)),
    std({ map: texHydrant, roughness: 0.6 }), 0.4, 1.42, -2.745);
  // 玻璃门（左铰链，半开 43°：玻璃 + 金属框）
  const hydDoor = new THREE.Group();
  hydDoor.position.set(0.125, 1.0, -2.585);
  hydDoor.rotation.y = -0.75;
  world.add(hydDoor);
  const matHydGlass = std({
    color: 0xc8d8dc, transparent: true, opacity: 0.18,
    roughness: 0.15, side: THREE.DoubleSide,
  });
  put(track(new THREE.PlaneGeometry(0.48, 0.62)), matHydGlass, 0.255, 0, 0, 0, 0, 0, hydDoor);
  put(geoBox(0.51, 0.03, 0.015), matHyd, 0.255, 0.31, 0, 0, 0, 0, hydDoor);
  put(geoBox(0.51, 0.03, 0.015), matHyd, 0.255, -0.31, 0, 0, 0, 0, hydDoor);
  put(geoBox(0.03, 0.62, 0.015), matHyd, 0.495, 0, 0, 0, 0, 0, hydDoor);
  // 「消防 玻璃 击破」小圆贴（玻璃上的击破点标识）
  put(geoCyl(0.02, 0.02, 0.004, 12), std({ color: 0xd8b84a, roughness: 0.5 }), 0.42, 0.18, 0.005, PI / 2, 0, 0, hydDoor);

  // ---- 通风井格栅（(-0.5,0.35,-2.73)，传声：同一列地铁的第二遍报站从这里来）----
  put(geoBox(0.52, 0.32, 0.05), std({ color: 0x14181c, roughness: 0.8 }), -0.5, 0.35, -2.72);
  const ventMesh = put(track(new THREE.PlaneGeometry(0.48, 0.28)),
    std({ map: texVent, roughness: 0.7 }), -0.5, 0.35, -2.692);
  // 格栅前冷光微晕（signal 态：第二遍报站传来时的视觉提示底光）
  const matVentGlow = basic({
    color: 0x8fb8d8, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  put(track(new THREE.PlaneGeometry(0.6, 0.4)), matVentGlow, -0.5, 0.35, -2.688);
  // 声波涟漪环 ×2（signal 态依次荡出两圈 = 一字不差的第二遍）
  const matRipple1 = basic({
    color: 0x9fc8e8, transparent: true, opacity: 0, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const ripple1 = put(track(new THREE.RingGeometry(0.08, 0.095, 24)), matRipple1, -0.5, 0.35, -2.68);
  const matRipple2 = matRipple1.clone(); track(matRipple2);
  const ripple2 = put(track(new THREE.RingGeometry(0.08, 0.095, 24)), matRipple2, -0.5, 0.35, -2.68);

  // ---- 后墙顶角走管 + 滴水（沿墙两根镀锌管，一处接头往水桶里滴）----
  const matPipe = std({ color: 0x7a8288, roughness: 0.4, metalness: 0.7 });
  put(geoCyl(0.035, 0.035, 4.5, 12), matPipe, 0, 2.58, -2.66, 0, 0, PI / 2);
  put(geoCyl(0.022, 0.022, 4.5, 10), matPipe, 0, 2.46, -2.7, 0, 0, PI / 2);
  // 管卡 ×3
  for (const bx of [-1.5, 0.2, 1.7])
    put(geoBox(0.04, 0.12, 0.06), matNosing, bx, 2.58, -2.7);
  // 右端下折立管（接去楼下雨水管）
  put(geoCyl(0.035, 0.035, 0.6, 12), matPipe, 2.16, 2.3, -2.66);
  // 滴水接头（x=-0.3 处的阀门小盒，老管漏水的源头）
  put(geoBox(0.08, 0.1, 0.08), matPipe, -0.3, 2.52, -2.66);
  // 接水桶（红色塑料桶，桶里半桶雨水）
  const matBucket = std({ color: 0x8a3a30, roughness: 0.6 });
  put(geoCyl(0.14, 0.11, 0.24, 16, true), matBucket, -0.3, 0.12, -2.5);
  put(geoCyl(0.125, 0.125, 0.01, 16), matPuddle, -0.3, 0.2, -2.5);
  put(track(new THREE.TorusGeometry(0.13, 0.008, 6, 20)), matBucket, -0.3, 0.245, -2.5, PI / 2, 0, 0);
  addAO(-0.3, 0.008, -2.5, 0.4, 0.4);

  // 滴水动画两件套（滴答：坠落水珠 + 落点涟漪）
  const matDrop = std({ color: 0x9fc4d8, transparent: true, opacity: 0.75, roughness: 0.1 });
  const geoDrop = geoSph(0.008, 6, 5);
  const geoRing = track(new THREE.RingGeometry(0.03, 0.04, 20));
  const matRing1 = basic({
    color: 0x9fc8e8, transparent: true, opacity: 0, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const matRing2 = matRing1.clone(); track(matRing2);
  // 滴 1：管道接头 → 水桶水面
  const drop1 = put(geoDrop, matDrop, -0.3, 2.45, -2.62);
  drop1.scale.y = 1.8;
  const ring1 = put(geoRing, matRing1, -0.3, 0.212, -2.5, -PI / 2, 0, 0);
  // 滴 2：楼梯上方天花渗水 → 顶部踏步（顺台阶汇入细流）
  const drop2 = put(geoDrop, matDrop, 2.0, 2.75, -2.35);
  drop2.scale.y = 1.8;
  const ring2 = put(geoRing, matRing2, 2.0, 1.538, -2.35, -PI / 2, 0, 0);
  // 天花渗水痕（滴 2 上方的湿斑贴片）
  put(track(new THREE.PlaneGeometry(0.5, 0.4)), basic({
    map: texAO, transparent: true, opacity: 0.7, depthWrite: false,
  }), 2.0, 2.795, -2.35, PI / 2, 0, 0);

  // ----------------------------------------------------------
  // ④ 台阶一层物件（(1.35,0.45,1.6)）：录音笔 + 折叠充电片 + 折痕记者证
  // ----------------------------------------------------------

  // 折叠充电片（两片薄板摊平在第二级踏步上，玫红充电指示点）
  const matPad = std({ color: 0x2c3034, roughness: 0.4, metalness: 0.3 });
  put(geoBox(0.09, 0.006, 0.12), matPad, 1.33, 0.345, 1.62, 0, 0.12, 0);
  put(geoBox(0.09, 0.006, 0.12), matPad, 1.42, 0.345, 1.58, 0, -0.35, 0.04);
  // 玫红充电指示点（呼吸微闪：离线设备仍在慢慢回电）
  const matChargeDot = std({ color: 0x2a0f14, roughness: 0.4, emissive: 0xe8497a, emissiveIntensity: 1.2 });
  put(geoSph(0.006, 8, 6), matChargeDot, 1.37, 0.352, 1.66);
  // 录音笔（磨损金属机身斜搁在充电片上：23:32 那段录音就在里面）
  const matRecorder = std({ color: 0x8a8f94, roughness: 0.35, metalness: 0.8 });
  const recorderMesh = put(geoBox(0.11, 0.022, 0.034), matRecorder, 1.35, 0.362, 1.6, 0.04, 0.5, 0);
  // 机身顶部拾音网罩 + 红色录音键（磨掉漆的一角）
  put(geoBox(0.03, 0.006, 0.03), std({ color: 0x3a3e42, roughness: 0.6 }), 1.315, 0.376, 1.585, 0.04, 0.5, 0);
  put(geoCyl(0.006, 0.006, 0.005, 10), std({ color: 0xa03428, roughness: 0.4 }), 1.385, 0.376, 1.615, 0.04, 0, 0);
  // 连接充电片的细线（一小段盘在踏步上）
  const wireCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.38, 0.352, 1.62),
    new THREE.Vector3(1.44, 0.346, 1.68),
    new THREE.Vector3(1.36, 0.346, 1.72),
  ]);
  put(track(new THREE.TubeGeometry(wireCurve, 12, 0.003, 6)), matPad, 0, 0, 0);
  // 拾取代理：隐形球 r=0.10 对准冻结 pos（含机身与充电片；医院走查教训：pos 必须对准球心）
  const recPick = put(geoSph(0.1, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), 1.35, 0.45, 1.6);

  // 折过很多次的记者证（斜靠在第三级踢面上：纸质，折痕发白）
  const matPressCard = std({ map: texPressCard, roughness: 0.88, side: THREE.DoubleSide });
  put(track(new THREE.PlaneGeometry(0.09, 0.135)), matPressCard, 0.95, 0.4, 1.125, -0.35, 0.15, 0);
  // 证卡挂绳（半截蓝色织带垂在踏步上）
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.95, 0.42, 1.12),
    new THREE.Vector3(0.88, 0.36, 1.2),
    new THREE.Vector3(0.86, 0.345, 1.3),
  ]);
  put(track(new THREE.TubeGeometry(strapCurve, 10, 0.004, 6)),
    std({ color: 0x3a5a8a, roughness: 0.8 }), 0, 0, 0);
  // 拾取代理：隐形球 r=0.09 对准冻结 pos
  const cardPick = put(geoSph(0.09, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), 0.95, 0.5, 1.2);

  // ----------------------------------------------------------
  // ⑤ 采访包区（(-0.55,0.22,0.95) 敞开露草稿与便签）
  // ----------------------------------------------------------

  const matBag = std({ color: 0x5a4632, roughness: 0.92 });          // 帆布深棕
  const matBagInner = std({ color: 0x2e261c, roughness: 0.95 });
  // 包体（无盖敞口：前片/后片/两侧/底）
  put(geoBox(0.38, 0.32, 0.02), matBag, -0.55, 0.2, 0.81);           // 前片（z=0.80 面）
  put(geoBox(0.38, 0.36, 0.02), matBag, -0.55, 0.22, 1.09);          // 后片略高
  put(geoBox(0.02, 0.32, 0.3), matBag, -0.74, 0.2, 0.95);            // 左片
  put(geoBox(0.02, 0.32, 0.3), matBag, -0.36, 0.2, 0.95);            // 右片
  put(geoBox(0.38, 0.03, 0.3), matBag, -0.55, 0.045, 0.95);          // 底
  put(geoBox(0.34, 0.02, 0.26), matBagInner, -0.55, 0.1, 0.95);      // 内衬暗底
  // 包口露出的草稿（两页探出包口：红笔批注朝上那页是 23:41 按下发送的那篇）
  const matDraft = std({ map: texDraft, roughness: 0.9, side: THREE.DoubleSide });
  const draft1 = put(track(new THREE.PlaneGeometry(0.17, 0.23)), matDraft, -0.57, 0.42, 0.93, -0.18, 0.2, 0.06);
  put(track(new THREE.PlaneGeometry(0.16, 0.22)), matDraft, -0.5, 0.4, 1.0, -0.3, -0.25, -0.08);
  // 第三页草稿滑出包口，半搭在前片上
  put(track(new THREE.PlaneGeometry(0.16, 0.21)), matDraft, -0.62, 0.32, 0.83, -0.9, 0.3, 0.1);
  // 「我遗漏了什么」便签（贴在包前片上：她的习惯，重要采访后手写一行）
  const matNotePad = std({ map: texNotebook, roughness: 0.9 });
  put(track(new THREE.PlaneGeometry(0.09, 0.09)), matNotePad, -0.5, 0.28, 0.801, 0, 0, -0.05);
  // 斜挎带（包在地上，带子解下来盘在旁边）
  const bagStrapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.72, 0.3, 0.9),
    new THREE.Vector3(-0.95, 0.06, 0.75),
    new THREE.Vector3(-0.85, 0.02, 0.5),
    new THREE.Vector3(-0.62, 0.02, 0.45),
  ]);
  put(track(new THREE.TubeGeometry(bagStrapCurve, 16, 0.012, 6)), matBag, 0, 0, 0);
  addAO(-0.55, 0.008, 0.9, 0.65, 0.6);
  // 拾取代理：草稿 r=0.09 / 便签 r=0.09，均对准冻结 pos
  const draftPick = put(geoSph(0.09, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -0.55, 0.3, 0.9);
  const notePick = put(geoSph(0.09, 8, 6), basic({ transparent: true, opacity: 0, depthWrite: false }), -0.5, 0.28, 0.72);

  // ----------------------------------------------------------
  // 灯光（PointLight ≤6 + 引擎环境光；应急灯琥珀主调 + 楼道玫红弱光
  //   + 窗外冷蓝 + 安全出口绿，停电雨夜的克制布光）
  // ----------------------------------------------------------

  // 1. 应急灯琥珀（门上方双灯头，停电后唯一听话的灯）
  const elightPt = new THREE.PointLight(0xffb35c, 1.3, 4.5, 1.8);
  elightPt.position.set(-1.4, 2.42, 2.45);
  world.add(elightPt);
  // 2. 楼道玫红弱光（防火门缝渗入，白噪后的异常色，压得很低）
  const corridorRose = new THREE.PointLight(0xd84a78, 0.35, 3.0, 1.8);
  corridorRose.position.set(1.6, 2.2, -2.25);
  world.add(corridorRose);
  // 3. 窗外雨夜冷蓝补光（只从窗口方向染进来）
  const winLight = new THREE.PointLight(0x7f9fd8, 1.1, 5, 1.8);
  winLight.position.set(-1.85, 1.8, -0.2);
  world.add(winLight);
  // 4. 安全出口绿牌小补光（warning 态转亮）
  const exitGreen = new THREE.PointLight(0x4fe89a, 0.3, 2.4, 1.8);
  exitGreen.position.set(1.575, 2.55, -2.3);
  world.add(exitGreen);
  // 5. 整体冷灰垫底光（楼梯间暗部可读性，强度压到最低）
  const fillLight = new THREE.PointLight(0x8fa8c8, 0.45, 6, 1.8);
  fillLight.position.set(0, 2.3, 0.3);
  world.add(fillLight);

  // 呼吸/闪烁类常驻动画（tick 内统一遍历）
  anims.push((t) => {
    // 玫红充电指示点呼吸
    matChargeDot.emissiveIntensity = 1.0 + Math.sin(t * 2.4) * 0.5;
    // 窗外楼群玫红闪点交替慢闪
    matBeacon1.opacity = 0.15 + 0.5 * Math.abs(Math.sin(t * 0.8));
    matBeacon2.opacity = 0.12 + 0.45 * Math.abs(Math.sin(t * 0.8 + 2.3));
    // 台阶细流微闪（水线被应急灯扫过的湿反光）
    matStream.opacity = (st.warnK > 0 ? 0.55 - st.warnK * 0.28 : 0.55) + Math.sin(t * 3.1) * 0.05;
  });

  // ----------------------------------------------------------
  // 可调查物件（12 项，id 冻结）：registerPick + inspectables
  //   focus.pos=相机初始方位、focus.look=注视点、radius=环绕半径
  //   ※ 小物件一律隐形球代理 r≥0.09，且 pos 必须对准代理球心
  // ----------------------------------------------------------

  registerPick(recPick, 'recorder');
  registerPick(cardPick, 'press-card');
  registerPick(draftPick, 'draft');
  registerPick(phonePick, 'phone');
  registerPick(ventMesh, 'metro');
  registerPick(bagPick, 'evidence-bag');
  registerPick(coffeePick, 'coffee');
  registerPick(notePick, 'notebook');
  registerPick(eLightPick, 'e-light');
  registerPick(glassMesh, 'window');
  registerPick(powerBoxBody, 'power-box');
  registerPick(stepMeshes[5], 'stairs');

  const inspectables = [
    { id: 'recorder', prompt: '充电中的录音笔',
      pos: [1.35, 0.45, 1.6],
      focus: { pos: [0.8, 0.95, 1.9], look: [1.35, 0.45, 1.6], radius: 0.75 } },
    { id: 'press-card', prompt: '折痕记者证',
      pos: [0.95, 0.5, 1.2],
      focus: { pos: [0.45, 0.9, 1.5], look: [0.95, 0.5, 1.2], radius: 0.62 } },
    { id: 'draft', prompt: '未发送的报道草稿',
      pos: [-0.55, 0.3, 0.9],
      focus: { pos: [-0.1, 0.8, 0.5], look: [-0.55, 0.3, 0.9], radius: 0.62 } },
    { id: 'phone', prompt: '窗台上的手机',
      pos: [-2.05, 1.55, 0.2],
      focus: { pos: [-1.35, 1.65, 0.2], look: [-2.05, 1.55, 0.2], radius: 0.68 } },
    { id: 'metro', prompt: '通风井报站声',
      pos: [-0.5, 0.35, -2.73],
      focus: { pos: [-0.5, 0.75, -1.6], look: [-0.5, 0.35, -2.73], radius: 1.0 } },
    { id: 'evidence-bag', prompt: '防水证据袋',
      pos: [0.4, 1.0, -2.73],
      focus: { pos: [0.4, 1.25, -1.55], look: [0.4, 1.0, -2.73], radius: 1.15 } },
    { id: 'coffee', prompt: '无糖冰咖啡',
      pos: [-2.0, 1.55, 0.55],
      focus: { pos: [-1.3, 1.65, 0.6], look: [-2.0, 1.55, 0.55], radius: 0.65 } },
    { id: 'notebook', prompt: '「我遗漏了什么」便签',
      pos: [-0.5, 0.28, 0.72],
      focus: { pos: [-0.1, 0.75, 0.35], look: [-0.5, 0.28, 0.72], radius: 0.6 } },
    { id: 'e-light', prompt: '应急灯',
      pos: [-1.4, 2.5, 2.7],
      focus: { pos: [-1.4, 2.15, 1.6], look: [-1.4, 2.5, 2.7], radius: 1.1 } },
    { id: 'window', prompt: '停电的高窗',
      pos: [-2.2, 1.9, -0.2],
      focus: { pos: [-1.05, 1.85, -0.2], look: [-2.2, 1.9, -0.2], radius: 1.3 } },
    { id: 'power-box', prompt: '跳闸的电箱',
      pos: [-1.2, 1.5, -2.73],
      focus: { pos: [-1.2, 1.5, -1.5], look: [-1.2, 1.5, -2.73], radius: 1.2 } },
    { id: 'stairs', prompt: '上行楼梯',
      pos: [1.6, 1.0, -1.0],
      focus: { pos: [0.9, 1.35, 0.3], look: [1.6, 1.0, -1.0], radius: 1.5 } },
  ];

  // ----------------------------------------------------------
  // 碰撞体（玩家半径 0.25，引擎负责推出；格式与 hospital.js 相同）
  // ----------------------------------------------------------

  const colliders = [
    { box: [0.85, -2.75, 2.25, 2.05] },      // 楼梯区底部封锁（视觉のみ，不可上行）
    { box: [0.1, -2.75, 0.7, -2.45] },       // 消防栓箱（凸出墙面的占地）
    { x: -0.55, z: 0.95, r: 0.32 },          // 采访包（小）
    { box: [-1.5, -2.75, -0.9, -2.25] },     // 电箱下方纸箱堆（落地杂物）
  ];

  // ----------------------------------------------------------
  // 状态机：blackout（默认）→ signal（播放周岚语音后）→ warning（6 关键件齐备）
  //   全部变化幂等：重复调用同一状态不重复触发；warning 直达补齐 signal 持久视觉
  // ----------------------------------------------------------

  const st = {
    name: 'blackout',
    signalDone: false, warningDone: false,
    eFlashAt: -1,            // signal 态应急灯急闪一次的起始时刻
    vPulseAt: -1,            // signal 态通风井声纹提示的起始时刻
    phoneOn: false,          // signal 后手机屏幕常亮（23:58 通话记录界面）
    warnK: 0, warnTarget: 0, // warning 渐变系数（0→1 平滑）
    lastT: 0,
  };

  // 手机屏强制点亮为 23:58 通话记录界面（signal/warning 共用的持久视觉）
  function applyPhoneLit() {
    if (matPhoneScr.map !== texPhoneLit) { matPhoneScr.map = texPhoneLit; matPhoneScr.needsUpdate = true; }
  }

  // warning 渐变色（预建 Color，逐帧 lerp 零分配）
  const C = {
    glow0: new THREE.Color(0x9fc8ff), glow1: new THREE.Color(0xe8497a),
    refl0: new THREE.Color(0x9fc8ff), refl1: new THREE.Color(0xe8497a),
  };

  function setState(name) {
    if (name === 'blackout') { st.name = 'blackout'; return; }   // 默认态，无副作用
    if (name === 'signal' && !st.signalDone) {
      st.signalDone = true; st.name = 'signal';
      st.eFlashAt = st.lastT;                    // 应急灯急闪一次（0.9s）
      st.vPulseAt = st.lastT;                    // 通风井第二遍报站的视觉提示（2.4s）
      st.phoneOn = true; applyPhoneLit();        // 窗台手机屏幕亮起（常亮）
    }
    if (name === 'warning' && !st.warningDone) {
      st.warningDone = true; st.name = 'warning';
      // warning 直达时幂等补齐 signal 的持久视觉结果（不补一次性动画）
      if (!st.signalDone) {
        st.signalDone = true;
        st.phoneOn = true; applyPhoneLit();
      }
      st.warnTarget = 1;                         // 玫红警告整体淡入（平滑）
    }
  }

  // ----------------------------------------------------------
  // tick 汇总（引擎以 tick(t, dt) 调用）
  // ----------------------------------------------------------

  function tick(t, dt) {
    st.lastT = t;
    for (const f of anims) f(t, dt);

    // 应急灯：默认琥珀微颤（老旧镇流器）；signal 触发急闪一次后复位
    if (st.eFlashAt >= 0) {
      const p = (t - st.eFlashAt) / 0.9;
      if (p >= 1) {
        st.eFlashAt = -1;
        elightPt.intensity = 1.3; matELamp.emissiveIntensity = 1.4;
      } else {
        const f = Math.abs(Math.sin(p * PI * 3)) * (1 - p);
        elightPt.intensity = 1.3 + f * 2.4;
        matELamp.emissiveIntensity = 1.4 + f * 2.2;
      }
    } else {
      let flick = 0.96 + 0.04 * Math.sin(t * 6.3);
      if ((t % 11) < 0.22) flick *= 0.55;                    // 偶发压暗一瞬（电压不稳）
      elightPt.intensity = 1.3 * flick;
      matELamp.emissiveIntensity = 1.4 * flick;
    }

    // 通风井第二遍报站的视觉提示：冷光微晕 + 两圈声纹涟漪依次荡出（2.4s）
    if (st.vPulseAt >= 0) {
      const p = (t - st.vPulseAt) / 2.4;
      if (p >= 1) {
        st.vPulseAt = -1;
        matVentGlow.opacity = 0;
        matRipple1.opacity = 0; matRipple2.opacity = 0;
      } else {
        matVentGlow.opacity = 0.3 * Math.max(0, Math.sin(p * PI));
        for (const [rm, ph] of [[ripple1, 0], [ripple2, 0.45]]) {
          const lp = p * 1.5 - ph;                           // 第二圈延迟 = 一字不差的第二遍
          if (lp > 0 && lp < 0.6) {
            const k = lp / 0.6;
            rm.scale.setScalar(1 + k * 6);
            rm.material.opacity = 0.55 * (1 - k);
          } else {
            rm.material.opacity = 0;
          }
        }
      }
    }

    // 滴答动画：两路滴水（管道接头→水桶；天花渗水→顶部踏步）
    //   每周期：前 72% 水珠加速坠落，后 28% 落点涟漪扩散
    for (const [drop, ring, y0, y1, rate, phase] of [
      [drop1, ring1, 2.45, 0.22, 0.625, 0],
      [drop2, ring2, 2.75, 1.54, 0.435, 0.55],
    ]) {
      const u = (t * rate + phase) % 1;
      if (u < 0.72) {
        drop.visible = true;
        const k = u / 0.72;
        drop.position.y = y0 + (y1 - y0) * k * k;
        ring.material.opacity = 0;
      } else {
        drop.visible = false;
        const v = (u - 0.72) / 0.28;
        ring.scale.setScalar(0.4 + v * 3);
        ring.material.opacity = 0.55 * (1 - v);
      }
    }

    // warning 渐变（2s 左右平滑趋近）：玫红警告淡入 / 雨势减弱 / 楼道尽头微亮 / 绿牌转亮
    if (st.warnK !== st.warnTarget) {
      st.warnK += (st.warnTarget - st.warnK) * Math.min(1, dt * 1.4);
      if (Math.abs(st.warnK - st.warnTarget) < 0.004) st.warnK = st.warnTarget;
    }
    const k = st.warnK;
    if (k > 0 || st.warnTarget > 0) {
      matNote.emissiveIntensity = k * 1.5;                   // 证据袋纸条泛玫红光
      matBagGlow.opacity = k * 0.7;
      matExitSign.emissiveIntensity = 0.55 + k * 1.25;       // 安全出口绿牌转亮
      exitGreen.intensity = 0.3 + k * 0.55;
      matDoorGap.opacity = 0.32 + k * 0.5;                   // 楼道尽头微亮
      matRain.opacity = 0.9 - k * 0.45;                      // 雨势减弱
    }
    // 楼道玫红弱光：微弱呼吸（warning 后整体抬高）
    corridorRose.intensity = (0.35 + k * 0.65) * (1 + 0.08 * Math.sin(t * 1.7));
    // 手机屏光（signal 后常亮；warning 态由冷白转玫红）
    if (st.phoneOn) {
      matPhoneGlow.opacity = 0.5 + k * 0.25;
      matPhoneGlow.color.lerpColors(C.glow0, C.glow1, k);
      matPhoneReflect.opacity = 0.28 + k * 0.1;
      matPhoneReflect.color.lerpColors(C.refl0, C.refl1, k);
    }
  }

  setState('blackout');   // 初始默认态

  return { tick, setState, colliders, inspectables };
}

// default 导出与具名导出同一实现（引擎以具名 buildRoom 调用，双入口兼容）
export default buildRoom;
