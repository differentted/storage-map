/* S 仓立体货位图（2026-12-11：用 three.js 真 3D，跟 Newbee 一样顺滑，ted 要求）。
   库存软件 /s-map 和 GitHub 只读网页（storage-map）共用这一个文件：改这里两边一起变。
   主文件在 库存管理软件\app\static\smap3d.js；site_publish 上传网页时自动复制一份（连同 vendor\three-r128）到网站文件夹，不要只改网站那份。
   要先加载 vendor/three-r128/three.min.js 和 OrbitControls.js（three.js 官方 r128，MIT 许可，跟 Newbee 用的同一个版本）。
   布局数字照 Newbee 的 Freezer Room 3D：整个冷库 43.5 × 19.2 米，A～G 七排货架 + Holding 暂放区。我们用 A、B、G 三排。
   编号：排-层-位，1 层在地上；A～E 排 1 号在左边，从左往右数；G 排 1 号在右边（靠 A 排那头）；F 排沿左墙，1 号靠门口。
   用法：const v = SMap3D.create(画布)（画布是放文字的那张 2D canvas，3D 画面放在它下面），
         v.update({look, levelFilter, colFilter, selected, callout, extraDraw})；v.pickAt(x, y)；v.setView / focus / nudge。 */
(function () {
const BAY_W = 2.7, BAY_D = 1.1, LEVEL_H = 1.5, ROOM_L = 43.5, ROOM_W = 19.2;
const AD_X = 27.0, AD_BACK_Z = 1.95, E_X = 2.5, G_X = 10.2;
const ENTRANCES = [[6.0, 10.0], [21.2, 26.6]];                 // 前墙（门口那面）的两个口
const HOLD_BLOCKS = [{ x: 20.4, z: 0.6, cols: 2, n: 4 }, { x: 14.0, z: 8.4, cols: 3, n: 6 }];
const HOLD_GAP = 1.55;
const SP = (ROOM_W - BAY_D / 2 - 0.1 - AD_BACK_Z) / 3;
const FRONT_Z = ROOM_W - BAY_D / 2 - 0.1;
// z = 离后墙多远（后墙 0，门口那面墙 19.2）。face = 叉车从哪边取货（+1 朝门口，-1 朝后墙）
const RUNS = {
  A: { x: AD_X, z: FRONT_Z,            lv: 4, n: 6, face: -1 },
  B: { x: AD_X, z: AD_BACK_Z + 2 * SP, lv: 4, n: 6, face:  1 },
  C: { x: AD_X, z: AD_BACK_Z + SP,     lv: 4, n: 6, face:  1 },
  D: { x: AD_X, z: AD_BACK_Z,          lv: 4, n: 6, face:  1 },
  E: { x: E_X,  z: BAY_D / 2,          lv: 4, n: 6, face:  1 },
  F: { x: BAY_D / 2, z: ROOM_W - 0.8,  lv: 2, n: 6, face:  1, alongZ: true },
  G: { x: G_X,  z: FRONT_Z,            lv: 4, n: 4, face: -1, reverse: true },
};
const MY = ['A', 'B', 'G'];
// 颜色照 Newbee：深蓝房间、蓝色立柱、每排一个颜色的横梁和字母牌、牛皮纸箱色的货、黄色安全线
const AISLE_COL = { A:'#3986d8', B:'#159a9a', C:'#8663c7', D:'#c66b2d', E:'#b65383', F:'#1686a5', G:'#555ead', H:'#697586' };
const UPRIGHT = '#1685e8', SAFETY = '#f5c542', PATH = '#c0d8ee', FLOOR = '#0e2a52';
const CARTON = '#c98b4b', CARTON_EDGE = '#6e4520';
const C_IN = '#2e9e5b', C_OUT = '#ff1744', C_SEL = '#fde36a', C_FREE = '#b8c2cf';   // 今天进 = 绿、今天出 = 红（ted 2026-12-11）；空位（点「显示空位」才有）= 淡灰

function bay(r, p) {                       // 第 p 个位的地面范围
  if (r.alongZ) { const z1 = r.z - (p - 1) * BAY_W; return { x0: r.x - BAY_D / 2, x1: r.x + BAY_D / 2, z0: z1 - BAY_W, z1 }; }
  const i = r.reverse ? r.n - p : p - 1, x0 = r.x + i * BAY_W;
  return { x0, x1: x0 + BAY_W, z0: r.z - BAY_D / 2, z1: r.z + BAY_D / 2 };
}
function runBox(r) {
  const a = bay(r, 1), b = bay(r, r.n);
  return { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) };
}
const slots = [];
for (const col of MY) { const r = RUNS[col];
  for (let lv = 1; lv <= r.lv; lv++) for (let p = 1; p <= r.n; p++) {
    const b = bay(r, p);
    slots.push({ code: `${col}-${lv}-${p}`, col, lv, pos: p, x: b.x0 + 0.2, y: (lv - 1) * LEVEL_H + 0.08, z: b.z0 + 0.06,
                 w: BAY_W - 0.4, h: LEVEL_H * 0.74, d: BAY_D - 0.12 });
  } }
const byCode = Object.fromEntries(slots.map(s => [s.code, s]));

// 视角：az = 左右转（0 = 正对门口那面往里看，正数 = 从右边看），el = 抬头低头（0 平视，1.57 从正上方）
const VIEWS = { default: { az: -0.12, el: 0.62 }, front: { az: 0, el: 0.2 }, top: { az: 0, el: 1.45 }, side: { az: -1.2, el: 0.42 } };

function create(overlay, opts) {
  opts = opts || {};
  const THREE = window.THREE, wrap = overlay.parentNode;
  const octx = overlay.getContext('2d');
  if (!THREE || !THREE.OrbitControls) {
    octx.font = 'bold 15px "Microsoft YaHei",sans-serif'; octx.fillStyle = '#d62f4b';
    octx.fillText('立体图的工具文件（three.js）没加载上，请刷新网页', 16, 30);
    return null;
  }
  // 3D 画面放在文字层下面；文字层不挡鼠标
  if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
  const gl = document.createElement('canvas');
  gl.className = 'smap-gl';
  gl.style.cssText = 'position:absolute;left:0;display:block;border-radius:10px;' +
    'background:radial-gradient(ellipse at 50% 35%, #1b3d6e 0%, #0b2346 55%, #071a33 100%);';
  wrap.insertBefore(gl, overlay);
  overlay.style.position = 'relative'; overlay.style.zIndex = '1'; overlay.style.pointerEvents = 'none';
  overlay.style.background = 'transparent';

  const renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1.6, 0.3, 400);
  scene.add(new THREE.AmbientLight(0xffffff, 0.62));
  const sun = new THREE.DirectionalLight(0xffffff, 0.58); sun.position.set(-14, 30, 26); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.22); fill.position.set(22, 12, -12); scene.add(fill);

  const controls = new THREE.OrbitControls(camera, gl);
  controls.enableDamping = true; controls.dampingFactor = 0.09;
  controls.screenSpacePanning = true; controls.minDistance = 3; controls.maxDistance = 160;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  controls.zoomSpeed = 0.9; controls.rotateSpeed = 0.75;

  const col3 = c => new THREE.Color(c);
  const lineMat = (c, o) => new THREE.LineBasicMaterial({ color: col3(c), transparent: o < 1, opacity: o });
  function segs(pairs, mat) {
    const pos = []; for (const [a, b] of pairs) pos.push(...a, ...b);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const l = new THREE.LineSegments(g, mat); scene.add(l); return l;
  }
  const rect = (x0, z0, x1, z1, y) => [[[x0,y,z0],[x1,y,z0]],[[x1,y,z0],[x1,y,z1]],[[x1,y,z1],[x0,y,z1]],[[x0,y,z1],[x0,y,z0]]];

  // 地面、墙、门口、暂放区
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_L, ROOM_W), new THREE.MeshLambertMaterial({ color: col3(FLOOR) }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(ROOM_L / 2, 0, ROOM_W / 2); scene.add(floor);
  const wallPairs = [];
  for (const y of [0.02, 0.3]) {
    wallPairs.push([[0,y,0],[ROOM_L,y,0]], [[0,y,0],[0,y,ROOM_W]], [[ROOM_L,y,0],[ROOM_L,y,ROOM_W]]);
    let fx = 0; for (const [a, b] of ENTRANCES) { wallPairs.push([[fx,y,ROOM_W],[a,y,ROOM_W]]); fx = b; }
    wallPairs.push([[fx,y,ROOM_W],[ROOM_L,y,ROOM_W]]);
  }
  segs(wallPairs, lineMat(PATH, 0.8));
  const holdPairs = [];
  for (const hb of HOLD_BLOCKS) for (let i = 0; i < hb.n; i++) {
    const x = hb.x + (i % hb.cols) * HOLD_GAP, z = hb.z + Math.floor(i / hb.cols) * HOLD_GAP;
    holdPairs.push(...rect(x, z, x + 1.2, z + 1.2, 0.02));
  }
  segs(holdPairs, lineMat('#8fa3bf', 0.6));

  // 货架：黄色安全线、蓝色立柱、各排颜色的横梁（每排自己的材质，只看某一排时别的排变淡）
  const runMats = {};
  const upGeo = new THREE.BoxGeometry(1, 1, 1);
  for (const [k, r] of Object.entries(RUNS)) {
    const b = runBox(r), mine = MY.includes(k), top = r.lv * LEVEL_H;
    const base = mine ? 1 : 0.6;
    const m = runMats[k] = {
      base,
      safety: lineMat(SAFETY, 0.9),
      up: new THREE.MeshLambertMaterial({ color: col3(UPRIGHT), transparent: true, opacity: base }),
      beam: new THREE.MeshLambertMaterial({ color: col3(AISLE_COL[k]), transparent: true, opacity: base }),
    };
    segs(rect(b.x0 - 0.25, b.z0 - 0.25, b.x1 + 0.25, b.z1 + 0.25, 0.03), m.safety);
    const along = r.alongZ ? 'z' : 'x', len = r.alongZ ? b.z1 - b.z0 : b.x1 - b.x0;
    const cuts = []; for (let i = 0; i <= r.n; i++) cuts.push((r.alongZ ? b.z0 : b.x0) + i * BAY_W);
    const sides = r.alongZ ? [b.x0, b.x1] : [b.z0, b.z1];
    for (const sd of sides) {
      for (const c of cuts) {             // 立柱
        const u = new THREE.Mesh(upGeo, m.up); u.scale.set(0.09, top + 0.15, 0.09);
        if (along === 'x') u.position.set(c, (top + 0.15) / 2, sd); else u.position.set(sd, (top + 0.15) / 2, c);
        scene.add(u);
      }
      for (let lv = 2; lv <= r.lv + 1; lv++) {   // 横梁：每层下面一根（1 层在地上不用），最上面一根
        const bm = new THREE.Mesh(upGeo, m.beam), y = (lv - 1) * LEVEL_H;
        if (along === 'x') { bm.scale.set(len, 0.1, 0.07); bm.position.set((b.x0 + b.x1) / 2, y, sd); }
        else { bm.scale.set(0.07, 0.1, len); bm.position.set(sd, y, (b.z0 + b.z1) / 2); }
        scene.add(bm);
      }
    }
  }

  // 我们的板：每格一个箱子（空格子也有，只是不画，点得到）
  const cartonTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#d29a5f'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(90,52,18,0.55)'; x.lineWidth = 3;
    for (const y of [43, 86]) { x.beginPath(); x.moveTo(0, y); x.lineTo(128, y); x.stroke(); }
    x.beginPath(); x.moveTo(64, 0); x.lineTo(64, 128); x.stroke();
    x.strokeStyle = 'rgba(90,52,18,0.8)'; x.lineWidth = 4; x.strokeRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  })();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1), edgeGeo = new THREE.EdgesGeometry(boxGeo);
  // 预留的格子（S 仓给我们留着、还没放板）：虚影——半透明、白色虚线框、慢慢一明一暗（ted 2026-12-11）
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xdcecff, transparent: true, opacity: 0.16, depthWrite: false });
  const ghostEdgeMat = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.07, gapSize: 0.05, transparent: true, opacity: 0.9 });
  const meshes = {};
  for (const s of slots) {
    const plain = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true });
    const carton = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cartonTex, transparent: true });
    const mesh = new THREE.Mesh(boxGeo, plain);
    mesh.scale.set(s.w, s.h, s.d); mesh.position.set(s.x + s.w / 2, s.y + s.h / 2, s.z + s.d / 2);
    const edge = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x000000, transparent: true }));
    mesh.add(edge);
    const dash = new THREE.LineSegments(edgeGeo.clone(), ghostEdgeMat);
    dash.computeLineDistances(); dash.visible = false; mesh.add(dash);
    mesh.userData = { code: s.code, plain, carton, edge, dash, solid: false, shown: true };
    scene.add(mesh); meshes[s.code] = mesh;
  }
  const meshList = Object.values(meshes);

  // ===== 状态 =====
  let st = { look: () => null, levelFilter: 0, colFilter: 'ALL' }, dirty = true, anim = null, labelState = { hidden: false };
  const colOK = (c, f) => !f || f === 'ALL' || f === c;
  function update(next) {
    st = Object.assign(st, next || {});
    for (const s of slots) {
      const m = meshes[s.code], u = m.userData;
      u.shown = (!st.levelFilter || st.levelFilter === s.lv) && colOK(s.col, st.colFilter);
      const L = u.shown ? st.look(s) : null;
      u.look = L; u.solid = !!(L && L.fill);
      m.visible = u.shown && u.solid;
      u.ghost = !!(L && L.ghost);
      u.dash.visible = u.ghost; u.edge.visible = !u.ghost;
      if (!u.solid) continue;
      if (u.ghost) { m.material = ghostMat; continue; }
      const a = L.alpha == null ? 1 : L.alpha;
      const mat = L.carton ? u.carton : u.plain;
      if (!L.carton) mat.color.set(L.fill);
      mat.opacity = a; mat.depthWrite = a > 0.9;
      m.material = mat;
      u.edge.material.color.set(L.lw >= 3 ? '#000000' : L.carton ? CARTON_EDGE : new THREE.Color(L.fill).multiplyScalar(0.5));
      u.edge.material.opacity = Math.min(1, a + 0.2);
    }
    for (const [k, m] of Object.entries(runMats)) {
      const o = colOK(k, st.colFilter) ? m.base : 0.14;
      m.up.opacity = o; m.beam.opacity = o; m.safety.opacity = colOK(k, st.colFilter) ? 0.9 : 0.25;
    }
    dirty = true;
  }

  // ===== 镜头 =====
  function frameFor(col) {
    if (col && col !== 'ALL') {
      const r = RUNS[col], b = runBox(r);
      return { cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, cy: r.lv * LEVEL_H / 2, sx: b.x1 - b.x0 + 2.5, sz: b.z1 - b.z0 + 3, sy: r.lv * LEVEL_H + 1 };
    }
    return { cx: ROOM_L / 2, cz: ROOM_W / 2, cy: 1.2, sx: ROOM_L + 1, sz: ROOM_W + 1, sy: 4 * LEVEL_H };
  }
  function cameraFor(view, col) {
    const v = VIEWS[view] || VIEWS.default, f = frameFor(col);
    const vf = camera.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    // 看得见的宽、高（按视角大概算）：横着看宽度是 sx，竖着看是 sz 斜过来再加高度
    const w = Math.abs(Math.cos(v.az)) * f.sx + Math.abs(Math.sin(v.az)) * f.sz;
    const h = Math.sin(v.el) * (Math.abs(Math.cos(v.az)) * f.sz + Math.abs(Math.sin(v.az)) * f.sx) + Math.cos(v.el) * f.sy;
    const dist = Math.max(w / 2 / Math.tan(hf / 2), h / 2 / Math.tan(vf / 2)) * 1.06 + Math.min(f.sz, f.sx) * 0.3;
    const t = new THREE.Vector3(f.cx, f.cy, f.cz);
    const p = new THREE.Vector3(f.cx + dist * Math.sin(v.az) * Math.cos(v.el), f.cy + dist * Math.sin(v.el), f.cz + dist * Math.cos(v.az) * Math.cos(v.el));
    return { p, t };
  }
  let curView = 'default';
  function goTo(view, col, instant) {
    curView = view || curView;
    const { p, t } = cameraFor(curView, col);
    if (instant) { camera.position.copy(p); controls.target.copy(t); controls.update(); anim = null; dirty = true; return; }
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1: p, t1: t, start: performance.now(), dur: 520 };
  }
  const setView = (name, col) => goTo(name, col == null ? st.colFilter : col);
  const focus = col => goTo(curView, col);
  function nudge(k) {                    // 按钮：转一点、翻一点、放大缩小
    const off = camera.position.clone().sub(controls.target), sph = new THREE.Spherical().setFromVector3(off);
    if (k === 'left') sph.theta -= 0.26; if (k === 'right') sph.theta += 0.26;
    if (k === 'up') sph.phi = Math.max(0.08, sph.phi - 0.15); if (k === 'down') sph.phi = Math.min(controls.maxPolarAngle, sph.phi + 0.15);
    if (k === 'in') sph.radius = Math.max(controls.minDistance, sph.radius / 1.25); if (k === 'out') sph.radius = Math.min(controls.maxDistance, sph.radius * 1.25);
    const p1 = new THREE.Vector3().setFromSpherical(sph).add(controls.target);
    anim = { p0: camera.position.clone(), t0: controls.target.clone(), p1, t1: controls.target.clone(), start: performance.now(), dur: 260 };
  }

  // ===== 点到哪一格 =====
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pickAt(cx, cy, solidOnly) {
    const r = gl.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(meshList, false).filter(h => h.object.userData.shown);
    const solid = hits.find(h => h.object.userData.solid);
    if (solid) return solid.object.userData.code;
    return solidOnly || !hits.length ? null : hits[0].object.userData.code;
  }

  // ===== 文字层（编号、字母牌、层号、位号、门口、选中的黄牌子） =====
  let W = 0, H = 0;
  const v3 = new THREE.Vector3();
  function proj(x, y, z) { v3.set(x, y, z).project(camera); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z < 1 && v3.z > -1]; }
  function chip(p, t, bg, fg = '#fff', size = 11) {
    if (!p[2]) return;
    octx.font = `bold ${size}px "Microsoft YaHei",sans-serif`; octx.textAlign = 'center'; octx.textBaseline = 'middle';
    const w = octx.measureText(t).width + 10, h = size + 7;
    octx.fillStyle = bg; octx.beginPath();
    if (octx.roundRect) octx.roundRect(p[0] - w / 2, p[1] - h / 2, w, h, 4); else octx.rect(p[0] - w / 2, p[1] - h / 2, w, h);
    octx.fill(); octx.fillStyle = fg; octx.fillText(t, p[0], p[1]);
  }
  function visibleFromCamera(mesh) {     // 这一格前面没有别的板挡着，编号才写（不然后排的编号会写到前排的箱子上）
    v3.copy(mesh.position).sub(camera.position);
    const dist = v3.length(); ray.set(camera.position, v3.normalize());
    const h = ray.intersectObjects(meshList, false).find(x => x.object.visible);
    return !h || h.object === mesh || h.distance > dist;
  }
  function drawOverlay() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    octx.setTransform(dpr, 0, 0, dpr, 0, 0); octx.clearRect(0, 0, W, H);
    // 格子在屏幕上太小就不写编号（整个冷库一起看时），提示点 A / B / G 放大
    const s0 = slots[0], a = proj(s0.x, s0.y, s0.z + s0.d), b = proj(s0.x + s0.w, s0.y, s0.z + s0.d);
    const boxPx = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const fs = Math.max(9, Math.min(15, Math.round(boxPx * 0.2)));
    const labels = meshList.filter(m => m.visible && m.userData.look && m.userData.look.label);
    // 只看一排时一定写编号（手机上格子小也写）；整个冷库一起看、格子又小时才不写
    labelState.hidden = labels.length > 0 && (!st.colFilter || st.colFilter === 'ALL') && boxPx < 46;
    if (!labelState.hidden) for (const m of labels) {
      if (!visibleFromCamera(m)) continue;
      const s = byCode[m.userData.code];
      chip(proj(s.x + s.w / 2, s.y + s.h / 2, s.z + (camera.position.z > m.position.z ? s.d : 0)), m.userData.look.label, 'rgba(7,26,51,0.86)', '#fff', fs);
    }
    const overview = labelState.hidden;
    for (const [k, r] of Object.entries(RUNS)) {
      const bx = runBox(r), top = r.lv * LEVEL_H + 0.7, mine = MY.includes(k), focusOK = colOK(k, st.colFilter);
      const at = r.alongZ ? proj(r.x, top, bx.z1 + 0.3) : k === 'G' ? proj(bx.x0 - 0.5, top, r.z) : proj(bx.x1 + 0.5, top, r.z);
      octx.globalAlpha = focusOK ? 1 : 0.35; chip(at, k, AISLE_COL[k], '#fff', mine ? 14 : 12); octx.globalAlpha = 1;
      if (!mine || !focusOK) continue;
      const lx = k === 'G' ? bx.x1 + 0.6 : bx.x0 - 0.6;     // 层号在 1 号位那头
      if (!overview) for (let lv = 1; lv <= r.lv; lv++) if (!st.levelFilter || st.levelFilter === lv)
        chip(proj(lx, (lv - 1) * LEVEL_H + LEVEL_H * 0.4, r.z), `${lv}层`, 'rgba(20,32,52,0.9)', '#fff', 10);
      const ps = overview || opts.narrow ? [1, r.n] : [...Array(r.n)].map((_, i) => i + 1);
      for (const p of ps) { const bb = bay(r, p); chip(proj((bb.x0 + bb.x1) / 2, 0.05, r.z + r.face * (BAY_D / 2 + 0.6)), `${k}${p}`, AISLE_COL[k], '#fff', 10); }
    }
    for (const [x0, x1] of ENTRANCES) chip(proj((x0 + x1) / 2, 0.05, ROOM_W + 0.7), '门口 Entrance', 'rgba(18,48,92,0.95)', '#cfe3ff', 10);
    if (!st.colFilter || st.colFilter === 'ALL') chip(proj(15.5, 0.05, 6.8), '暂放区 Holding', 'rgba(105,117,134,0.9)', '#fff', 10);
    if (overview && !st.selected) {
      octx.font = 'bold 13px "Microsoft YaHei",sans-serif'; octx.textAlign = 'left'; octx.textBaseline = 'top';
      octx.fillStyle = '#fde36a';
      if (W < 560) { octx.fillText('点上面「只看排」的 A / B / G', 10, 10); octx.fillText('就能看到每一板的编号', 10, 28); }
      else octx.fillText('点上面「只看排」的 A / B / G（或用滚轮放大），就能看到每一板的编号', 10, 10);
    }
    if (st.selected && byCode[st.selected] && st.callout && meshes[st.selected].userData.shown) {
      const s = byCode[st.selected], tp = proj(s.x + s.w / 2, s.y + s.h, s.z + s.d / 2), lines = st.callout;
      if (tp[2]) {
        octx.font = 'bold 16px "Microsoft YaHei",sans-serif';
        const w1 = octx.measureText(lines[0]).width; octx.font = '14px "Microsoft YaHei",sans-serif';
        const bw = Math.max(w1, octx.measureText(lines[1] || '').width) + 24, bh = 52;
        const bx = Math.max(6, Math.min(W - bw - 6, tp[0] - bw / 2)), by = Math.max(6, tp[1] - 64 - bh);
        octx.strokeStyle = '#fff'; octx.lineWidth = 2.5; octx.beginPath(); octx.moveTo(bx + bw / 2, by + bh); octx.lineTo(tp[0], tp[1]); octx.stroke();
        octx.beginPath(); octx.arc(tp[0], tp[1], 5, 0, Math.PI * 2); octx.fillStyle = '#fff'; octx.fill();
        octx.fillStyle = C_SEL; octx.fillRect(bx, by, bw, bh); octx.strokeStyle = '#000'; octx.lineWidth = 2; octx.strokeRect(bx, by, bw, bh);
        octx.textAlign = 'center'; octx.textBaseline = 'middle'; octx.fillStyle = '#1b1b1b';
        octx.font = 'bold 16px "Microsoft YaHei",sans-serif'; octx.fillText(lines[0], bx + bw / 2, by + 16);
        octx.font = '14px "Microsoft YaHei",sans-serif'; octx.fillText(lines[1] || '', bx + bw / 2, by + 37);
      }
    }
    if (st.extraDraw) st.extraDraw(octx, W, H);
  }

  // ===== 大小、循环 =====
  function resize() {
    const w = overlay.clientWidth, h = overlay.clientHeight; if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = w; H = h; overlay.width = w * dpr; overlay.height = h * dpr;
    gl.style.top = overlay.offsetTop + 'px'; gl.style.width = w + 'px'; gl.style.height = h + 'px';
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(overlay); else window.addEventListener('resize', resize);
  resize(); goTo('default', 'ALL', true);
  controls.addEventListener('start', () => { anim = null; });
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  (function loop() {
    requestAnimationFrame(loop);
    let changed = controls.update();
    if (anim) {
      const t = Math.min(1, (performance.now() - anim.start) / anim.dur), e = ease(t);
      camera.position.lerpVectors(anim.p0, anim.p1, e); controls.target.lerpVectors(anim.t0, anim.t1, e);
      camera.lookAt(controls.target); if (t >= 1) { anim = null; controls.update(); }
      changed = true;
    }
    if (meshList.some(m => m.visible && m.userData.ghost)) {   // 虚影慢慢一明一暗
      const k = 0.5 + 0.5 * Math.sin(performance.now() / 650);
      ghostMat.opacity = 0.14 + 0.24 * k; ghostEdgeMat.opacity = 0.55 + 0.45 * k; changed = true;
    }
    if (changed || dirty) { renderer.render(scene, camera); drawOverlay(); dirty = false; }
  })();

  return { dom: gl, controls, update, render: () => { dirty = true; }, setView, focus, nudge, pickAt, resize,
           labelsHidden: () => labelState.hidden };
}

window.SMap3D = { RUNS, MY, AISLE_COL, slots, byCode, create, VIEWS,
                  CARTON, CARTON_EDGE, C_IN, C_OUT, C_SEL, C_FREE, FLOOR, C_RES: '#dcecff' };
})();
