/* C 仓立体货位图（2026-12-18，Ted：跟 S 仓一样的 3D 图）。
   用跟 S 仓同一个 three.js（vendor/three-r128）。位置照 2026-12-18 盘点的手写原图（大冻库统计图.xlsx「整个仓库」、
   小冻库统计图.xlsx「小冻库」）排：一个框 = 一个 C 仓批次（C-大-01…）。
   13 箱一栋，多出的再起一栋；每箱一层，箱子颜色：纸箱色 = 在库，红 = 那天出库，绿 = 那天进库，橙 = 要处理。
   公斤 / 盒 / 片 / 散包这些不算箱数的货画成一块矮的灰色块，写原单位。
   用法：const v = CMap3D.create(文字层画布)；v.show(rows, room, {labels})；v.pickAt(x, y) → 批次号；v.select(批次号)；
         v.setView('default'|'top'|'front'|'side')；v.nudge('left'|'right'|'up'|'down'|'in'|'out')。 */
(function () {
const PER_STACK = 13, GAP = 0.18;
// 真实比例（Ted 2026-12-18：一两箱不能画成长条，冻库没那么宽）。图上 1 格 = 0.1 米。
// 手写原图每格多少米 mpu：用产品目录的箱子尺寸 / 每板摆法，跟原图上每个框能放几栋比出来（中位数）。
// 大冻库约 3.8 米宽 × 14 米长，小冻库约 3.7 × 4.9 米；小冻库货只占左边一半（Ted：不能平铺到另一边）。
const U = 10;   // 1 米 = 10 格
const ROOM = { '大': { grid: [0, 1383.2, 75.98, 5166.71], mpu: 0.00275 },
               '小': { grid: [0, 672, 79.98, 1866.2], mpu: 0.00275, fillX: 0.5 } };   // 小冻库样本太少（5 个），用大冻库同一个比例：约 3.7 × 4.9 米
for (const R of Object.values(ROOM)) { const G = R.grid; R.w = (G[1] - G[0]) * R.mpu * U / (R.fillX || 1); R.d = (G[3] - G[2]) * R.mpu * U; }
const DEF_BOX = [0.45, 0.30, 0.22];
// 一栋 13 箱的高度：1.8 米的人伸手刚好碰到，约 2.25 米（Ted 2026-12-18：冻库最高 2.3 米）。每层高度 = 2.25 ÷ 13，不按箱子尺寸的高。
const STACK_M = 2.25;   // 产品目录没写箱子尺寸、也没写每板摆法的：一般的箱子
// 冻库门（Ted 2026-12-18 指的）：两个冻库的门都在前墙正中间；门宽约 1.2 米
const DOOR = { '大': { x: ROOM['大'].w * 0.513, w: 12 }, '小': { x: ROOM['小'].w * 0.5, w: 9 } };
const CARTON = '#c98b4b', CARTON_EDGE = '#6e4520', C_OUT = '#ff1744', C_IN = '#2e9e5b', C_TODO = '#f39c12',
      C_EXTRA = '#a9b4c2', C_SEL = '#fde36a', FLOOR = '#0e2a52';
const VIEWS = { default: { az: -0.22, el: 0.98 }, front: { az: 0, el: 0.32 }, top: { az: 0, el: 1.5 }, side: { az: -1.25, el: 0.5 } };

function create(overlay) {
  const THREE = window.THREE, wrap = overlay.parentNode, octx = overlay.getContext('2d');
  if (!THREE || !THREE.OrbitControls) {
    octx.font = 'bold 15px "Microsoft YaHei",sans-serif'; octx.fillStyle = '#d62f4b';
    octx.fillText('立体图的工具文件（three.js）没加载上，请刷新网页', 16, 30); return null;
  }
  if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
  const gl = document.createElement('canvas');
  gl.style.cssText = 'position:absolute;left:0;display:block;border-radius:10px;' +
    'background:radial-gradient(ellipse at 50% 35%, #1b3d6e 0%, #0b2346 55%, #071a33 100%);';
  wrap.insertBefore(gl, overlay);
  overlay.style.position = 'relative'; overlay.style.zIndex = '1'; overlay.style.pointerEvents = 'none'; overlay.style.background = 'transparent';

  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1.6, 0.3, 5000);
  scene.add(new THREE.AmbientLight(0xffffff, 0.62));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6); sun.position.set(-14, 30, 26); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.22); fill.position.set(22, 12, -12); scene.add(fill);
  const controls = new THREE.OrbitControls(camera, gl);
  controls.enableDamping = true; controls.dampingFactor = 0.09; controls.screenSpacePanning = true;
  controls.minDistance = 3; controls.maxDistance = 600; controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.zoomSpeed = 2.2;   // 滚轮一格放大缩小约 11%（原来 5%，Ted 2026-12-18 觉得滚不动）

  const cartonTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d');
    x.fillStyle = '#d29a5f'; x.fillRect(0, 0, 128, 32);
    x.strokeStyle = 'rgba(90,52,18,0.55)'; x.lineWidth = 3; x.beginPath(); x.moveTo(64, 0); x.lineTo(64, 32); x.stroke();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  })();
  const cartonTex2 = (() => {   // 混放的另一样产品：浅一点的纸箱色，看得出分层
    const c = document.createElement('canvas'); c.width = 128; c.height = 32; const x = c.getContext('2d');
    x.fillStyle = '#f0cf9c'; x.fillRect(0, 0, 128, 32);
    x.strokeStyle = 'rgba(90,52,18,0.45)'; x.lineWidth = 3; x.beginPath(); x.moveTo(64, 0); x.lineTo(64, 32); x.stroke();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  })();
  const mats = {
    carton: new THREE.MeshLambertMaterial({ color: 0xffffff, map: cartonTex }),
    carton2: new THREE.MeshLambertMaterial({ color: 0xffffff, map: cartonTex2 }),
    out: new THREE.MeshLambertMaterial({ color: C_OUT }), in: new THREE.MeshLambertMaterial({ color: C_IN }),
    todo: new THREE.MeshLambertMaterial({ color: C_TODO }), extra: new THREE.MeshLambertMaterial({ color: C_EXTRA }),
    sel: new THREE.MeshLambertMaterial({ color: C_SEL }),
    // 预扣（2026-12-18）：开了单还没核对签回单的箱子，画成半透明带斜线（虚的）
    held: new THREE.MeshLambertMaterial({ color: 0xffffff, map: (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');
      x.fillStyle = '#c4b5fd'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#5b21b6'; x.lineWidth = 6;
      for (let k = -64; k < 128; k += 16) { x.beginPath(); x.moveTo(k, 64); x.lineTo(k + 64, 0); x.stroke(); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })(),
      transparent: true, opacity: 0.45, depthWrite: false }),
  };
  const edgeMats = {
    carton: new THREE.LineBasicMaterial({ color: CARTON_EDGE }), carton2: new THREE.LineBasicMaterial({ color: 0x2b1a08 }), out: new THREE.LineBasicMaterial({ color: 0x7a0010 }),
    in: new THREE.LineBasicMaterial({ color: 0x14532f }), todo: new THREE.LineBasicMaterial({ color: 0x7a4a00 }),
    extra: new THREE.LineBasicMaterial({ color: 0x4b5563 }), sel: new THREE.LineBasicMaterial({ color: 0x000000 }),
    held: new THREE.LineBasicMaterial({ color: 0x5b21b6, transparent: true, opacity: 0.8 }),
  };
  const dimCache = {}, dimEdge = new THREE.LineBasicMaterial({ color: 0x6b7f99, transparent: true, opacity: 0.25 });
  function dim(k) {   // 高亮别的产品时，其余箱子变淡
    if (!dimCache[k]) { const m = mats[k].clone(); m.transparent = true; m.opacity = 0.12; m.depthWrite = false; dimCache[k] = m; }
    return dimCache[k];
  }
  const boxGeo = new THREE.BoxGeometry(1, 1, 1), edgeGeo = new THREE.EdgesGeometry(boxGeo);
  let group = new THREE.Group(); scene.add(group);
  let pickables = [], locs = {}, roomKey = '大', rowsNow = [], labelsOn = true, selected = null, dirty = true, anim = null, W = 0, H = 0;
  let hl = null, gmap = { x0: 0, y0: 0, sx: 1, sz: 1 }, edit = false, drag = null, hover = null;
  let quiet = false;   // 只亮不写字（Ted 2026-12-19：没点到的不写名字，送货日没选客户时用）
  let tags = null;   // 送货日拣货：{位置: '③ 陈村粉 9箱'}，这些位置一定写（橙色），别的只在鼠标指着时写（2026-12-19）

  function clear() {
    scene.remove(group); group.traverse(o => { if (o.geometry && o.geometry !== boxGeo && o.geometry !== edgeGeo && !Object.values(layerGeo).includes(o.geometry)) o.geometry.dispose(); });
    group = new THREE.Group(); scene.add(group); pickables = []; locs = {}; markers = null;
  }
  const layerGeo = {};
  function layersGeo(n) {   // 单位方块分成 n 层：每层一圈线 + 四条竖边
    if (n <= 1) return edgeGeo;
    if (!layerGeo[n]) {
      const p = [], c = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]];
      for (let i = 0; i <= n; i++) { const y = i / n - .5; for (let k = 0; k < 4; k++) { const a = c[k], b = c[(k + 1) % 4]; p.push(a[0], y, a[1], b[0], y, b[1]); } }
      for (const a of c) p.push(a[0], -.5, a[1], a[0], .5, a[1]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); layerGeo[n] = g;
    }
    return layerGeo[n];
  }
  function slab(x, y, z, w, h, d, kind, batch, layers) {
    const m = new THREE.Mesh(boxGeo, mats[kind]); m.scale.set(w, h, d); m.position.set(x + w / 2, y + h / 2, z + d / 2);
    const e = new THREE.LineSegments(layersGeo(layers || 1), edgeMats[kind]); m.add(e);
    m.userData = { batch, kind, edge: e }; group.add(m); pickables.push(m); return m;
  }

  // 一个位置里的箱子：先把要画的箱子排成一串（每样产品：在库的 → 今天出的放最上面），再按 13 箱一栋切开
  // 不算箱数的货（公斤、片、包、盒、零头）画成几箱灰色：公斤按一箱 20 公斤换算（Ted 2026-12-21：一箱不超过 20 公斤），
  // 别的单位（片、包、盒、不满一箱）画 1 箱。只是画图用，记录照旧按原单位。
  function extraBoxes(e) {
    const q = Number(e.qty) || 0;
    if (/^(kg|公斤|千克)$/i.test(e.unit || '')) return Math.max(1, Math.ceil(q / 20 - 1e-9));
    return 1;
  }
  function boxesOf(r) {
    const seq = []; let k = 0;
    for (const e of r.extras || []) for (let i = 0; i < extraBoxes(e); i++) seq.push('extra');
    for (const it of r.items) {
      const todo = (it.tags || []).includes('要处理'), base = (k++ % 2) ? 'carton2' : 'carton';
      const keep = Math.round(it.boxes || 0), inT = Math.min(keep, Math.round(it.in_today || 0));
      const hd = Math.min(keep - inT, Math.round(it.held || 0));   // 预扣的放在上面（下一个要出的）
      for (let i = 0; i < keep - inT - hd; i++) seq.push(todo ? 'todo' : base);
      for (let i = 0; i < inT; i++) seq.push('in');
      for (let i = 0; i < hd; i++) seq.push('held');
      for (let i = 0; i < Math.round(it.out_today || 0); i++) seq.push('out');
    }
    return seq;
  }

  // room = '大' / '小' / 'both'（两个库并排画，大冻库在左、小冻库在右；Ted 2026-12-19：两个库都有的货要一起看到）
  let drawn = [];
  function show(rows, room, o) {
    o = o || {}; labelsOn = !!o.labels; roomKey = room; rowsNow = rows; clear(); drawn = [];
    const keys = room === 'both' ? ['大', '小'] : [ROOM[room] ? room : '大'];
    // o.stack（手机竖屏）：小冻库画在大冻库后面（上面），竖着排更大；电脑上并排
    let ox = 0, oz = 0, maxH = 1;
    for (const k of keys) {
      if (o.stack && k === '小' && keys.length > 1) { ox = 0; oz = -(ROOM['小'].d + 12); }
      const h = buildRoom(rows, k, ox, keys.length === 1, oz);
      if (h != null) { drawn.push({ key: k, ox, oz, R: ROOM[k] }); maxH = Math.max(maxH, h); }
      ox += ROOM[k].w + 8;
    }
    if (!drawn.length) { dirty = true; return; }
    const xa = Math.min(...drawn.map(d => d.ox)), xb = Math.max(...drawn.map(d => d.ox + d.R.w));
    const za = Math.min(...drawn.map(d => d.oz)), zb = Math.max(...drawn.map(d => d.oz + d.R.d));
    frame = { cx: (xa + xb) / 2, cz: (za + zb) / 2, cy: 0.6, sx: xb - xa + 2, sz: zb - za + 2, sy: maxH };
    select(selected && locs[selected] ? selected : null);
    goTo(curView, true);
  }
  function buildRoom(rows, room, ox, single, oz) {
    oz = oz || 0;
    const R = ROOM[room] || ROOM['大'];
    const mine = rows.filter(r => r.room === room && r.gw != null);
    if (!mine.length) return null;
    const G = R.grid || [Math.min(...mine.map(r => r.gx)), Math.max(...mine.map(r => r.gx + r.gw)),
                         Math.min(...mine.map(r => r.gy)), Math.max(...mine.map(r => r.gy + r.gh))];
    const x0 = G[0], x1 = G[1], y0 = G[2], y1 = G[3];
    const sx = R.mpu * U, sz = R.mpu * U;   // 两个方向同一个比例（原来左右拉宽了）
    if (single) gmap = { x0, y0, sx, sz };
    const pad = 1.2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(R.w + pad * 2, R.d + pad * 2), new THREE.MeshLambertMaterial({ color: FLOOR }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(ox + R.w / 2, 0, oz + R.d / 2); group.add(floor);
    const wall = []; const P = (a, b, c) => [a + ox, b, c + oz];
    const D0 = DOOR[room] || DOOR['大'], D = { x: D0.x + ox, w: D0.w }, dl = D0.x - D0.w / 2, dr = D0.x + D0.w / 2, zf = R.d + pad;
    for (const y of [0.02, 0.35]) wall.push(P(-pad, y, -pad), P(R.w + pad, y, -pad), P(R.w + pad, y, -pad), P(R.w + pad, y, zf),
      P(R.w + pad, y, zf), P(dr, y, zf), P(dl, y, zf), P(-pad, y, zf), P(-pad, y, zf), P(-pad, y, -pad));   // 前墙在门那里断开
    {   // 门：两根门柱 + 门楣 + 半透明门板，地上一块黄色
      const dm = new THREE.MeshLambertMaterial({ color: 0xffc83d }), H = 2.2;
      for (const x of [dl + ox, dr + ox - 0.25]) { const m = new THREE.Mesh(boxGeo, dm); m.scale.set(0.25, H, 0.25); m.position.set(x + 0.125, H / 2, zf + oz); group.add(m); }
      const top = new THREE.Mesh(boxGeo, dm); top.scale.set(D.w, 0.25, 0.25); top.position.set(D.x, H, zf + oz); group.add(top);
      const pan = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: 0xffe28a, transparent: true, opacity: 0.25, depthWrite: false }));
      pan.scale.set(D.w - 0.5, H - 0.1, 0.05); pan.position.set(D.x, H / 2, zf + oz); group.add(pan);
      const mat = new THREE.Mesh(new THREE.PlaneGeometry(D.w, pad * 1.6), new THREE.MeshLambertMaterial({ color: 0xffc83d, transparent: true, opacity: 0.35 }));
      mat.rotation.x = -Math.PI / 2; mat.position.set(D.x, 0.01, zf + oz); group.add(mat);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wall.flat(), 3));
    group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xc0d8ee, transparent: true, opacity: 0.8 })));
    let maxH = 1;
    for (const r of mine) {
      const fx = ox + (r.gx - x0) * sx + GAP / 2, fz = oz + (r.gy - y0) * sz + GAP / 2;
      const fw = Math.max(0.5, r.gw * sx - GAP), fd = Math.max(0.5, r.gh * sz - GAP);
      const seq = boxesOf(r), n = Math.ceil(seq.length / PER_STACK);
      const loc = locs[r.batch] = { r, x: fx, z: fz, w: fw, d: fd, top: 0, meshes: [] };
      // 每栋 = 一箱的真实底面大小，箱子竖着往上叠；几栋就在框里并排站（排不下再排第二行），整块放在框中间
      const main = r.items.slice().sort((a, b) => b.boxes - a.boxes)[0];
      const bx = (main && main.box) || DEF_BOX, BL = bx[0] * U, BW = bx[1] * U, BOX_H = STACK_M / PER_STACK * U;   // 高度统一：13 箱一栋 = 2.25 米
      const alongX = fw >= fd, fl = alongX ? fw : fd, fs = alongX ? fd : fw;
      const cols = Math.max(1, Math.min(n, Math.floor((fl + 0.01) / (BL + 0.3)))), rowsN = Math.ceil(n / cols);
      const bl0 = (fl - (cols * BL + (cols - 1) * 0.3)) / 2, bs0 = (fs - (rowsN * BW + (rowsN - 1) * 0.3)) / 2;
      loc.box = { BL, BW, BOX_H, alongX };
      if (n) {
        for (let s = 0; s < n; s++) {
          const part = seq.slice(s * PER_STACK, (s + 1) * PER_STACK);
          const ci = s % cols, ri = Math.floor(s / cols);
          const ol = bl0 + ci * (BL + 0.3), os = bs0 + ri * (BW + 0.3);
          const sx0 = alongX ? fx + ol : fx + os, sz0 = alongX ? fz + os : fz + ol;
          const sw = alongX ? BL : BW, sd = alongX ? BW : BL;
          for (let i = 0; i < part.length;) {   // 同一种颜色连着的几箱画成一块
            let j = i; while (j < part.length && part[j] === part[i]) j++;
            loc.meshes.push(slab(sx0, i * BOX_H, sz0, sw, (j - i) * BOX_H, sd, part[i], r.batch, j - i)); i = j;
          }
          loc.top = Math.max(loc.top, part.length * BOX_H);
        }
      }
      // 不算箱数的货已经在 boxesOf 里换算成灰色箱子一起叠了（2026-12-21）
      maxH = Math.max(maxH, loc.top);
    }
    return maxH;
  }

  // 亮出来的位置加一个半透明黄柱子 + 黄框（Ted 2026-12-19：公斤货只是一块矮灰块、1 箱太小，两个库一起时看不出亮了）
  let markers = null;
  const mkMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.55, depthWrite: false });
  const mkEdge = new THREE.LineBasicMaterial({ color: 0xffd23f });
  function drawMarkers(list) {
    if (markers) { group.remove(markers); markers = null; }
    if (!list.length) return;
    markers = new THREE.Group();
    const minH = STACK_M * U * 1.15;   // 至少比一整栋还高一点，远看也看得到
    for (const b of list) {
      const L = locs[b]; if (!L) continue;
      const h = Math.max(L.top + 0.6, minH), w = Math.max(L.w, 4), d = Math.max(L.d, 4);
      const m = new THREE.Mesh(boxGeo, mkMat); m.scale.set(w + 0.6, h, d + 0.6);
      m.position.set(L.x + L.w / 2, h / 2, L.z + L.d / 2); m.renderOrder = 5;
      m.add(new THREE.LineSegments(edgeGeo, mkEdge)); markers.add(m);
    }
    group.add(markers);
  }
  function paint() {
    drawMarkers(Object.keys(locs).filter(b => b === selected || (hl && hl.has(b))));
    for (const [b, L] of Object.entries(locs)) {
      const on = b === selected || (hl && hl.has(b)), faded = hl && !on;
      for (const m of L.meshes) {
        const k = m.userData.kind;
        if (on && k !== 'out' && k !== 'held') { m.material = mats.sel; m.userData.edge.material = edgeMats.sel; }
        else if (faded) { m.material = dim(k); m.userData.edge.material = dimEdge; }
        else { m.material = mats[k]; m.userData.edge.material = edgeMats[k]; }
      }
    }
    dirty = true;
  }
  function select(b) { selected = b && locs[b] ? b : null; paint(); }
  function setHover(b) { b = b && locs[b] ? b : null; if (b !== hover) { hover = b; dirty = true; } }
  function highlight(list) { hl = list && list.length ? new Set(list.filter(b => locs[b])) : null; if (hl && !hl.size) hl = null; paint(); }
  function fitTo(list) {   // 镜头移过去照着这几处
    const Ls = (list || []).map(b => locs[b]).filter(Boolean); if (!Ls.length) return;
    const xa = Math.min(...Ls.map(L => L.x)), xb = Math.max(...Ls.map(L => L.x + L.w));
    const za = Math.min(...Ls.map(L => L.z)), zb = Math.max(...Ls.map(L => L.z + L.d));
    const t = new THREE.Vector3((xa + xb) / 2, 8, (za + zb) / 2);
    const off = camera.position.clone().sub(controls.target).setLength(Math.max(85, Math.hypot(xb - xa, zb - za) * 1.5 + 30) * Math.max(1, Math.min(1.8, 0.4 / camera.aspect)));   // 手机竖屏画面窄，退远一点才装得下   // 不要贴太近：看得到这几栋和旁边一圈（Ted 2026-12-18，约 8.5 米外）
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: t.clone().add(off), t1: t, start: performance.now(), dur: 520 };
  }

  // ===== 调整摆放：俯视、拖动整个位置（2026-12-18）=====
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function floorAt(cx, cy) {
    const r = gl.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const p = new THREE.Vector3(); return ray.ray.intersectPlane(plane, p) ? p : null;
  }
  const toGrid = (x, z) => ({ gx: (x - GAP / 2) / gmap.sx + gmap.x0, gy: (z - GAP / 2) / gmap.sz + gmap.y0 });
  function gridAt(cx, cy) {   // 地上这一点（格子坐标），点在冻库外面返回 null
    const p = floorAt(cx, cy), R = ROOM[roomKey]; if (!p) return null;
    if (p.x < 0 || p.z < 0 || p.x > R.w * (R.fillX || 1) || p.z > R.d) return null;
    return toGrid(p.x, p.z);
  }
  function setEdit(on) { edit = !!on; controls.enableRotate = !edit; if (edit) goTo('top'); }
  function dragStart(cx, cy) {
    if (!edit) return null;
    const b = pickAt(cx, cy), p = floorAt(cx, cy); if (!b || !locs[b] || !p) return null;
    const L = locs[b];
    drag = { b, p0: p, ox: L.x, oz: L.z, pos: L.meshes.map(m => m.position.clone()) }; controls.enabled = false; return b;
  }
  function dragMove(cx, cy) {
    if (!drag) return; const p = floorAt(cx, cy); if (!p) return;
    const L = locs[drag.b], R = ROOM[roomKey], maxX = R.w * (R.fillX || 1);
    const dx = Math.max(-drag.ox, Math.min(maxX - L.w - drag.ox, p.x - drag.p0.x));
    const dz = Math.max(-drag.oz, Math.min(R.d - L.d - drag.oz, p.z - drag.p0.z));
    L.meshes.forEach((m, i) => m.position.set(drag.pos[i].x + dx, drag.pos[i].y, drag.pos[i].z + dz));
    L.x = drag.ox + dx; L.z = drag.oz + dz; dirty = true;
  }
  function dragEnd() {
    if (!drag) return null; controls.enabled = true;
    const L = locs[drag.b], moved = Math.hypot(L.x - drag.ox, L.z - drag.oz) > 0.05, b = drag.b; drag = null;
    if (!moved) return null; const g = toGrid(L.x, L.z); return { batch: b, gx: g.gx, gy: g.gy };
  }

  // ===== 镜头 =====
  let frame = { cx: 15, cz: 23, cy: 0.6, sx: 32, sz: 48, sy: 3 }, curView = 'default';
  function cameraFor(view) {
    const v = VIEWS[view] || VIEWS.default, f = frame;
    const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    const w = Math.abs(Math.cos(v.az)) * f.sx + Math.abs(Math.sin(v.az)) * f.sz;
    const h = Math.sin(v.el) * (Math.abs(Math.cos(v.az)) * f.sz + Math.abs(Math.sin(v.az)) * f.sx) + Math.cos(v.el) * f.sy;
    let dist = Math.max(w / 2 / Math.tan(hf / 2), h / 2 / Math.tan(vf / 2)) * 1.02;
    const t = new THREE.Vector3(f.cx, f.cy, f.cz);
    const at = d => new THREE.Vector3(f.cx + d * Math.sin(v.az) * Math.cos(v.el), f.cy + d * Math.sin(v.el), f.cz + d * Math.cos(v.az) * Math.cos(v.el));
    // 再按房间八个角实际投到画面上的位置收紧：整个冻库刚好铺满画面，不留一大块空
    const cam = camera.clone(), corners = []; cam.clearViewOffset();
    for (const x of [f.cx - f.sx / 2, f.cx + f.sx / 2]) for (const z of [f.cz - f.sz / 2, f.cz + f.sz / 2]) for (const y of [0, f.sy]) corners.push(new THREE.Vector3(x, y, z));
    const fits = d => {
      cam.position.copy(at(d)); cam.lookAt(t); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      return corners.every(c => { const q = c.clone().project(cam); return Math.abs(q.x) <= 0.96 && Math.abs(q.y) <= 0.93 && q.z < 1; });
    };
    let lo = dist * 0.25, hi = dist * 1.6;
    if (fits(hi)) { for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; } dist = hi; }
    return { p: at(dist), t };
  }
  function goTo(view, instant) {
    curView = view || curView; const { p, t } = cameraFor(curView);
    fitDist = p.distanceTo(t); controls.maxDistance = fitDist * 1.5;   // 最多缩到整个冻库的 2/3 大，不会缩到看不见（Ted 2026-12-19）
    if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); anim = null; dirty = true; return; }
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: p, t1: t, start: performance.now(), dur: 520 };
  }
  let fitDist = 120;
  function nudge(k) {
    if (k === 'reset') return goTo('default');
    const off = camera.position.clone().sub(controls.target), sph = new THREE.Spherical().setFromVector3(off);
    if (k === 'left') sph.theta -= 0.26; if (k === 'right') sph.theta += 0.26;
    if (k === 'up') sph.phi = Math.max(0.08, sph.phi - 0.15); if (k === 'down') sph.phi = Math.min(controls.maxPolarAngle, sph.phi + 0.15);
    if (k === 'in') sph.radius = Math.max(controls.minDistance, sph.radius / 1.25); if (k === 'out') sph.radius = Math.min(controls.maxDistance, sph.radius * 1.25);
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3().setFromSpherical(sph).add(controls.target), t1: controls.target.clone(), start: performance.now(), dur: 260 };
  }
  function focusOn(b) {
    const L = locs[b]; if (!L) return;
    const off = camera.position.clone().sub(controls.target).setLength(Math.max(75, fitDist * 0.6));   // 不要贴太近（Ted 2026-12-19：点了变太大看不到）
    const t = new THREE.Vector3(L.x + L.w / 2, L.top / 2, L.z + L.d / 2);
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: t.clone().add(off), t1: t, start: performance.now(), dur: 520 };
  }

  // ===== 点到哪个位置 =====
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pickAt(cx, cy) {
    const r = gl.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(pickables, false)[0];
    return h ? h.object.userData.batch : null;
  }

  // ===== 文字层 =====
  const v3 = new THREE.Vector3();
  function proj(x, y, z) { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z < 1 && v3.z > -1]; }
  function chip(p, t, bg, fg, size, border) {
    if (!p[2]) return null;
    octx.font = `bold ${size}px "Microsoft YaHei",sans-serif`; octx.textAlign = 'center'; octx.textBaseline = 'middle';
    const w = octx.measureText(t).width + 10, h = size + 7, bx = p[0] - w / 2, by = p[1] - h / 2;
    octx.fillStyle = bg; octx.beginPath();
    if (octx.roundRect) octx.roundRect(bx, by, w, h, 4); else octx.rect(bx, by, w, h);
    octx.fill(); if (border) { octx.strokeStyle = border; octx.lineWidth = 1.5; octx.stroke(); }
    octx.fillStyle = fg; octx.fillText(t, p[0], p[1]); return [bx, by, w, h];
  }
  const fmt = n => (Math.round(n * 10) / 10).toString();
  function labelOf(r) {
    const bits = r.items.filter(i => i.boxes > 0 || i.out_today > 0).map(i => `${i.short} ${fmt(i.boxes)}箱${i.held ? `（预扣${fmt(i.held)}）` : ''}${i.out_today ? `（出${fmt(i.out_today)}）` : ''}`);
    for (const e of r.extras || []) bits.push(e.unit === '箱' ? `+${fmt(e.qty)}箱` : `${e.short} ${fmt(e.qty)}${e.unit}`);
    let t = (r.items.filter(i => i.boxes > 0).length > 1 ? '混放：' : '') + bits.join('、');
    const n = Math.ceil(r.items.reduce((s, i) => s + Math.round(i.boxes) + Math.round(i.out_today || 0), 0) / PER_STACK);
    if (n > 1) t += ` ${n}栋`;
    return t;
  }
  function drawOverlay() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0); octx.clearRect(0, 0, W, H);
    const d0 = drawn[0] || { key: '大', ox: 0, R: ROOM['大'] }, R = d0.R;
    // 字体大小跟着放大缩小走
    const a = proj(d0.ox, 0, R.d / 2), b = proj(d0.ox + R.w, 0, R.d / 2), pxPerUnit = Math.hypot(a[0] - b[0], a[1] - b[1]) / R.w;
    const fs = Math.max(9, Math.min(14, Math.round(pxPerUnit * 0.62)));
    for (const dr of drawn) {   // 每个冻库写库名、门（两个库一起时各写各的）
      chip(proj(dr.ox + dr.R.w / 2, 0.05, (dr.oz || 0) - 4), dr.key === '大' ? (drawn.length > 1 ? '大冻库' : '大冻库（照手写原图排）') : (drawn.length > 1 ? '小冻库' : '小冻库（照手写原图排）'), 'rgba(18,48,92,0.95)', '#cfe3ff', 11);
      const D = DOOR[dr.key] || DOOR['大'];
      chip(proj(dr.ox + D.x, 0.05, (dr.oz || 0) + dr.R.d + 6), '↑ 冻库门', 'rgba(255,200,61,0.96)', '#3a2a00', 13);
    }
    {   // 名字（Ted 2026-12-18：字太多不好看）：平时只写找到的产品位置、鼠标指着的；点「显示名字」才全写
      const placed = [], list = Object.values(locs).sort((p, q) => (tags ? (tags[q.r.batch] ? 1 : 0) - (tags[p.r.batch] ? 1 : 0) : 0) || (q.z + q.d) - (p.z + p.d));
      for (const L of list) {
        const b = L.r.batch;
        if (b === selected) continue;   // 选中的有大框
        if (tags && tags[b]) {   // 要拿的：一定写；跟别的字叠住就往上挪开
          const p = proj(L.x + L.w / 2, L.top + 0.05, L.z + L.d / 2); octx.font = `bold ${fs + 1}px "Microsoft YaHei",sans-serif`;
          const w = octx.measureText(tags[b]).width + 10, h = fs + 8;
          for (let k = 0; k < 8; k++) { const bx = [p[0] - w / 2, p[1] - h / 2, w, h]; if (!placed.some(q => bx[0] < q[0] + q[2] && q[0] < bx[0] + bx[2] && bx[1] < q[1] + q[3] && q[1] < bx[1] + bx[3])) break; p[1] -= h + 3; }
          const c = chip(p, tags[b], 'rgba(214,72,0,0.96)', '#fff', fs + 1, '#fff'); if (c) placed.push(c); continue;
        }
        if (tags && b !== hover) continue;
        if (quiet && b !== hover) continue;
        if (!(labelsOn ? (!hl || hl.has(b)) : ((hl && hl.has(b)) || b === hover))) continue;
        const r = L.r, todo = r.items.some(i => (i.tags || []).includes('要处理')), out = r.items.some(i => i.out_today > 0), hold = r.items.some(i => i.held > 0);
        const p = proj(L.x + L.w / 2, L.top + 0.05, L.z + L.d / 2);
        const t = labelOf(r) + (todo ? ' 要处理' : '');
        octx.font = `bold ${fs}px "Microsoft YaHei",sans-serif`;
        const w = octx.measureText(t).width + 10, h = fs + 7, box = [p[0] - w / 2, p[1] - h / 2, w, h];
        const hit = placed.some(q => box[0] < q[0] + q[2] && q[0] < box[0] + box[2] && box[1] < q[1] + q[3] && q[1] < box[1] + box[3]);
        if (hit && !out && r.batch !== hover && !(hl && hl.has(r.batch))) continue;   // 字挤在一起就先不写（放大就有了；今天出的、选中的一定写）
        const c = chip(p, t, out ? 'rgba(160,0,20,0.92)' : hold ? 'rgba(91,33,182,0.92)' : todo ? 'rgba(150,80,0,0.92)' : 'rgba(7,26,51,0.86)', '#fff', fs);
        if (c) placed.push(c);
      }
    }
    if (selected && locs[selected]) {
      const L = locs[selected], tp = proj(L.x + L.w / 2, L.top, L.z + L.d / 2);
      if (tp[2]) {
        const lines = [selected + (tags && tags[selected] ? '　要拿：' + tags[selected] : ''), labelOf(L.r)];
        octx.font = 'bold 16px "Microsoft YaHei",sans-serif'; const w1 = octx.measureText(lines[0]).width;
        octx.font = '14px "Microsoft YaHei",sans-serif'; const bw = Math.min(W - 12, Math.max(w1, octx.measureText(lines[1]).width) + 24), bh = 52;
        const bx = Math.max(6, Math.min(W - bw - 6, tp[0] - bw / 2)), by = Math.max(6, tp[1] - 64 - bh);
        octx.strokeStyle = '#fff'; octx.lineWidth = 2.5; octx.beginPath(); octx.moveTo(bx + bw / 2, by + bh); octx.lineTo(tp[0], tp[1]); octx.stroke();
        octx.fillStyle = C_SEL; octx.fillRect(bx, by, bw, bh); octx.strokeStyle = '#000'; octx.lineWidth = 2; octx.strokeRect(bx, by, bw, bh);
        octx.textAlign = 'center'; octx.textBaseline = 'middle'; octx.fillStyle = '#1b1b1b';
        octx.font = 'bold 16px "Microsoft YaHei",sans-serif'; octx.fillText(lines[0], bx + bw / 2, by + 16);
        octx.font = '14px "Microsoft YaHei",sans-serif'; octx.fillText(lines[1], bx + bw / 2, by + 37, bw - 10);
      }
    }
  }

  function resize() {
    const w = overlay.clientWidth, h = overlay.clientHeight; if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = w; H = h; overlay.width = w * dpr; overlay.height = h * dpr;
    gl.style.top = overlay.offsetTop + 'px'; gl.style.width = w + 'px'; gl.style.height = h + 'px';
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); applyCam(); dirty = true;
  }
  // 手机上右边浮着列表（Ted 2026-12-19）：把冻库画在左边没挡住的那块，右边被挡的只是多看到的地方
  let shiftFrac = 0;
  function applyCam() {
    const wv = W * (1 - shiftFrac); camera.aspect = wv / H;
    if (shiftFrac) camera.setViewOffset(wv, H, 0, 0, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(overlay); else window.addEventListener('resize', resize);
  resize();
  controls.addEventListener('start', () => { anim = null; });
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  (function loop() {
    requestAnimationFrame(loop);
    let changed = controls.update();
    if (anim) {
      const t = Math.min(1, (performance.now() - anim.start) / anim.dur), e = ease(t);
      camera.position.lerpVectors(anim.p0, anim.p1, e); controls.target.lerpVectors(anim.t0, anim.t1, e);
      camera.lookAt(controls.target); if (t >= 1) { anim = null; controls.update(); } changed = true;
    }
    if (changed || dirty) { renderer.render(scene, camera); drawOverlay(); dirty = false; }
  })();
  return { show, select, pickAt, nudge, focusOn, setView: v => goTo(v), resize, render: () => { dirty = true; }, gl,
           highlight, fitTo, setEdit, setTags: t => { tags = t && Object.keys(t).length ? t : null; dirty = true; }, setQuiet: q => { quiet = !!q; dirty = true; }, setShift: s => { shiftFrac = Math.max(0, Math.min(0.7, s || 0)); applyCam(); dirty = true; }, dragStart, dragMove, dragEnd, gridAt, get dragging() { return !!drag; }, hover: setHover };
}
window.CMap3D = { create, ROOM, DOOR, U, PER_STACK, CARTON, C_OUT, C_IN, C_TODO, C_EXTRA, C_SEL };
})();
