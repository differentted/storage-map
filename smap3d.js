/* S 仓立体货位图的画法（2026-12-11 改成跟 Newbee 一样的样子，ted 要求）。
   库存软件 /s-map 和 GitHub 只读网页（storage-map）共用这一个文件：改这里两边一起变。
   主文件在 库存管理软件\app\static\smap3d.js；site_publish 上传网页时自动复制一份到网站文件夹，不要只改网站那份。
   布局数字照 Newbee 的 Freezer Room 3D（app.newbeeau.com）：整个冷库 43.5 × 19.2 米，A～G 七排货架 + Holding 暂放区。
   我们用 A、B、G 三排（myAisles），别的排只画货架框。
   编号：列-层-位，1 层在地上；A～E 排 1 号在左边，从左往右数；G 排 1 号在右边（靠 A 排那头）；F 排沿左墙，1 号靠门口。 */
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
const C_IN = '#8e44ad', C_OUT = '#ff1744', C_SEL = '#fde36a', C_FREE = '#20a477';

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
    slots.push({ code: `${col}-${lv}-${p}`, col, lv, pos: p, x: b.x0 + 0.2, y: (lv - 1) * LEVEL_H + 0.06, z: b.z0 + 0.06,
                 w: BAY_W - 0.4, h: LEVEL_H * 0.74, d: BAY_D - 0.12 });
  } }
const byCode = Object.fromEntries(slots.map(s => [s.code, s]));

// ===== 投影：x 往右，y 往上，z 离后墙（画的时候换成离门口多远，越大越远） =====
let VIEW = { yaw: 0, pitch: 0.6 };
const CEN = { x: ROOM_L / 2, y: 3, z: ROOM_W / 2 };
function rawProject(x, y, zb) {
  let z = (ROOM_W - zb) - (ROOM_W - CEN.z); x -= CEN.x; y -= CEN.y;
  const c1 = Math.cos(VIEW.yaw), s1 = Math.sin(VIEW.yaw), x1 = x * c1 - z * s1, z1 = x * s1 + z * c1;
  const cp = Math.cos(VIEW.pitch), sp = Math.sin(VIEW.pitch);
  return [x1, -(y * cp + z1 * sp), z1 * cp - y * sp];
}
function fitPoints(opt) {
  const pts = [], add = (b, h) => { for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) for (const y of [0, h]) pts.push([x, y, z]); };
  if (opt.colFilter && opt.colFilter !== 'ALL') {
    const r = RUNS[opt.colFilter], b = runBox(r);
    add({ x0: b.x0 - 1.2, x1: b.x1 + 1.2, z0: b.z0 - 1.6, z1: b.z1 + 1.0 }, r.lv * LEVEL_H + 0.8);
  } else add({ x0: 0, x1: ROOM_L, z0: 0, z1: ROOM_W }, 4 * LEVEL_H);
  return pts;
}
function makeProjector(W, H, opt) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y, z] of fitPoints(opt)) { const p = rawProject(x, y, z); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const m = 18, sc = Math.min((W - 2 * m) / (x1 - x0), (H - 2 * m) / (y1 - y0)) * (opt.zoom || 1);
  const ox = W / 2 - (x0 + x1) / 2 * sc, oy = H / 2 - (y0 + y1) / 2 * sc;
  return { sc, pr: (x, y, z) => { const p = rawProject(x, y, z); return [ox + p[0] * sc, oy + p[1] * sc, p[2]]; } };
}

function toRgb(c) { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function rgba(c, k = 1, a = 1) { const [r, g, b] = toRgb(c).map(v => Math.max(0, Math.min(255, Math.round(v * k)))); return `rgba(${r},${g},${b},${a})`; }
const FACE_SHADE = [1.0, 0.86, 0.55, 1.15, 0.78, 0.78];   // 前、后、底、顶、左、右
const FACES = [[0,1,2,3],[4,5,6,7],[0,1,5,4],[3,2,6,7],[0,3,7,4],[1,2,6,5]];
const VERT = { 0: [[0,3],[1,2]], 1: [[4,7],[5,6]], 4: [[0,3],[4,7]], 5: [[1,2],[5,6]] };   // 竖着的面：两条竖边（画纸箱的缝）
const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const area = pts => Math.abs(pts.reduce((a, p, k) => { const q = pts[(k + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

function pointIn(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside; }
  return inside;
}
// 点到哪一格：先找画出来的（看得见的）板，再找没画的空格子
function hit(hits, x, y) {
  for (const solid of [true, false])
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i].solid === solid && pointIn(hits[i].pts, x, y)) return hits[i].code;
  return null;
}

/* 画一张图。opt：
   yaw, pitch, zoom, levelFilter(0=全部), colFilter('ALL'/'A'/'B'/'G')
   look(slot) → null（不画，只能点）或 {fill, alpha, edge, lw, label, carton}
   selected（选中的货位）, callout（选中时上面的黄色牌子，两行字）, narrow（手机） */
function render(ctx, W, H, opt) {
  VIEW = { yaw: opt.yaw, pitch: opt.pitch };
  const { sc, pr } = makeProjector(W, H, opt);
  ctx.clearRect(0, 0, W, H);
  const lvOK = lv => !opt.levelFilter || opt.levelFilter === lv;
  const colOK = c => !opt.colFilter || opt.colFilter === 'ALL' || opt.colFilter === c;
  const poly = pts => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };
  const seg = (a, b) => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };

  // 地面、墙、门口
  ctx.fillStyle = FLOOR; poly([[0,0,0],[ROOM_L,0,0],[ROOM_L,0,ROOM_W],[0,0,ROOM_W]].map(p => pr(...p))); ctx.fill();
  ctx.strokeStyle = rgba(PATH, 1, 0.75); ctx.lineWidth = 2.5;
  seg(pr(0,0,0), pr(ROOM_L,0,0)); seg(pr(0,0,0), pr(0,0,ROOM_W)); seg(pr(ROOM_L,0,0), pr(ROOM_L,0,ROOM_W));
  let fx = 0; for (const [a, b] of ENTRANCES) { seg(pr(fx,0,ROOM_W), pr(a,0,ROOM_W)); fx = b; } seg(pr(fx,0,ROOM_W), pr(ROOM_L,0,ROOM_W));
  const chip = (p, t, bg, fg = '#fff', size = 11) => {
    ctx.font = `bold ${size}px "Microsoft YaHei",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(t).width + 10, h = size + 7;
    ctx.fillStyle = bg; ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(p[0] - w / 2, p[1] - h / 2, w, h, 4); else ctx.rect(p[0] - w / 2, p[1] - h / 2, w, h);
    ctx.fill(); ctx.fillStyle = fg; ctx.fillText(t, p[0], p[1]);
  };
  // Holding 暂放区（别人的，只画地上的格子）
  ctx.strokeStyle = rgba('#8fa3bf', 1, 0.6); ctx.lineWidth = 1;
  for (const hb of HOLD_BLOCKS) for (let i = 0; i < hb.n; i++) {
    const x = hb.x + (i % hb.cols) * HOLD_GAP, z = hb.z + Math.floor(i / hb.cols) * HOLD_GAP;
    poly([[x,0,z],[x+1.2,0,z],[x+1.2,0,z+1.2],[x,0,z+1.2]].map(p => pr(...p))); ctx.stroke();
  }
  // 黄色安全线（每排货架地上一圈）
  ctx.strokeStyle = rgba(SAFETY, 1, 0.85); ctx.lineWidth = 1.5;
  for (const [k, r] of Object.entries(RUNS)) { const b = runBox(r), e = 0.25;
    ctx.globalAlpha = colOK(k) || !MY.includes(opt.colFilter) ? 1 : 0.3;
    poly([[b.x0-e,0,b.z0-e],[b.x1+e,0,b.z0-e],[b.x1+e,0,b.z1+e],[b.x0-e,0,b.z1+e]].map(p => pr(...p))); ctx.stroke(); }
  ctx.globalAlpha = 1;

  // 要画的东西：货架的立柱、横梁（线），和我们的板（箱子）。远的先画、近的后画
  const items = [];
  for (const [k, r] of Object.entries(RUNS)) {
    const mine = MY.includes(k), focus = colOK(k);
    const a = !focus ? 0.18 : mine ? 0.95 : 0.55, top = r.lv * LEVEL_H;
    for (let p = 1; p <= r.n; p++) {
      const b = bay(r, p);
      const edges = r.alongZ ? [[[b.x0, b.z0], [b.x0, b.z1]], [[b.x1, b.z0], [b.x1, b.z1]]] : [[[b.x0, b.z0], [b.x1, b.z0]], [[b.x0, b.z1], [b.x1, b.z1]]];
      for (const [[ax, az], [bx, bz]] of edges) {
        // 立柱：每个位的两头
        for (const [ux, uz] of [[ax, az], [bx, bz]]) {
          const p0 = pr(ux, 0, uz), p1 = pr(ux, top + 0.15, uz);
          items.push({ depth: (p0[2] + p1[2]) / 2 - 0.01, draw: () => { ctx.strokeStyle = rgba(UPRIGHT, 1, a); ctx.lineWidth = 1.6; seg(p0, p1); } });
        }
        // 横梁：每层下面一根（1 层在地上不用），最上面再一根
        for (let lv = 2; lv <= r.lv + 1; lv++) {
          const y = (lv - 1) * LEVEL_H, p0 = pr(ax, y, az), p1 = pr(bx, y, bz);
          items.push({ depth: (p0[2] + p1[2]) / 2 - 0.02, draw: () => { ctx.strokeStyle = rgba(AISLE_COL[k], 1.15, a); ctx.lineWidth = 2.2; seg(p0, p1); } });
        }
      }
    }
  }
  const hits = [], labels = [];
  for (const s of slots) {
    if (!lvOK(s.lv) || !colOK(s.col)) continue;
    const P = [[s.x,s.y,s.z],[s.x+s.w,s.y,s.z],[s.x+s.w,s.y+s.h,s.z],[s.x,s.y+s.h,s.z],
               [s.x,s.y,s.z+s.d],[s.x+s.w,s.y,s.z+s.d],[s.x+s.w,s.y+s.h,s.z+s.d],[s.x,s.y+s.h,s.z+s.d]].map(p => pr(...p));
    const faces = FACES.map((f, i) => { const pts = f.map(j => P[j]); return { i, pts, depth: pts.reduce((a, p) => a + p[2], 0) / 4 }; })
                       .sort((a, b) => b.depth - a.depth);
    const L = opt.look(s), solid = !!(L && L.fill);
    for (const f of faces) hits.push({ code: s.code, pts: f.pts, solid });
    if (!solid) continue;
    const depth = P.reduce((a, p) => a + p[2], 0) / 8;
    items.push({ depth, draw: () => {
      for (const f of faces) {
        ctx.fillStyle = rgba(L.fill, FACE_SHADE[f.i], L.alpha == null ? 1 : L.alpha);
        ctx.strokeStyle = L.edge || 'rgba(0,0,0,0.5)'; ctx.lineWidth = L.lw || 1;
        poly(f.pts); ctx.fill(); ctx.stroke();
        if (L.carton && VERT[f.i]) {          // 纸箱：横着两道缝、竖着一道缝，像一摞箱子
          const [[a0, a1], [b0, b1]] = VERT[f.i].map(([u, v]) => [P[u], P[v]]);
          ctx.strokeStyle = 'rgba(70,40,15,0.45)'; ctx.lineWidth = 0.8;
          for (const t of [1/3, 2/3]) seg(mid(a0, a1, t), mid(b0, b1, t));
          seg(mid(a0, b0, 0.5), mid(a1, b1, 0.5));
        }
      }
    } });
    if (L.label) {
      const front = faces.slice(-3).reduce((b, f) => area(f.pts) > area(b.pts) ? f : b);
      labels.push({ t: L.label, c: front.pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]) });
    }
  }
  items.sort((a, b) => b.depth - a.depth).forEach(it => it.draw());

  // 编号最后写，不会被挡住。整个冷库都显示时格子太小，就不写，提示点 A / B / G 放大
  const fs = Math.max(0, Math.min(15, sc * 0.5));
  const overview = (!opt.colFilter || opt.colFilter === 'ALL') && !opt.levelFilter && (opt.zoom || 1) < 1.6;
  const labelsHidden = labels.length > 0 && (fs < 9 || overview);
  if (!labelsHidden) for (const { t, c } of labels) chip(c, t, 'rgba(7,26,51,0.86)', '#fff', Math.round(fs));
  // 每排的字母牌、层号、位号
  for (const [k, r] of Object.entries(RUNS)) {
    const b = runBox(r), top = r.lv * LEVEL_H + 0.7, mine = MY.includes(k);
    const at = r.alongZ ? pr(r.x, top, b.z1 + 0.3) : k === 'G' ? pr(b.x0 - 0.5, top, r.z) : pr(b.x1 + 0.5, top, r.z);
    ctx.globalAlpha = colOK(k) ? 1 : 0.35;
    chip(at, k, AISLE_COL[k], '#fff', mine ? 14 : 12);
    ctx.globalAlpha = 1;
    if (!mine || !colOK(k)) continue;
    // 层号：在 1 号位那头（A、B 在左头，G 在右头）；整个冷库一起看时太挤，只在放大一排时写
    const lx = k === 'G' ? b.x1 + 0.55 : b.x0 - 0.55;
    if (!overview) for (let lv = 1; lv <= r.lv; lv++) if (lvOK(lv)) chip(pr(lx, (lv - 1) * LEVEL_H + LEVEL_H * 0.37, r.z), `${lv}层`, 'rgba(20,32,52,0.9)', '#fff', 10);
    // 位号：地上，叉车取货那一边（整个冷库一起看时只写头尾）
    const ps = overview || opt.narrow ? [1, r.n] : [...Array(r.n)].map((_, i) => i + 1);
    for (const p of ps) { const bb = bay(r, p); chip(pr((bb.x0 + bb.x1) / 2, 0, r.z + r.face * (BAY_D / 2 + 0.6)), `${k}${p}`, AISLE_COL[k], '#fff', 10); }
  }
  // 门口
  for (const [a, b] of ENTRANCES) chip(pr((a + b) / 2, 0, ROOM_W + 0.6), '门口 Entrance', 'rgba(18,48,92,0.95)', '#cfe3ff', 10);
  if (!opt.colFilter || opt.colFilter === 'ALL') chip(pr(15.5, 0, 6.8), '暂放区 Holding', 'rgba(105,117,134,0.9)', '#fff', 10);
  if (labelsHidden && !opt.selected) {
    ctx.font = 'bold 13px "Microsoft YaHei",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#fde36a'; ctx.fillText('点上面「只看排」的 A / B / G（或放大），就能看到每一板的编号', 10, 10);
  }
  // 选中的那一板：上面一个黄牌子
  if (opt.selected && byCode[opt.selected] && opt.callout) {
    const s = byCode[opt.selected], tp = pr(s.x + s.w / 2, s.y + s.h, s.z + s.d / 2), lines = opt.callout;
    ctx.font = 'bold 16px "Microsoft YaHei",sans-serif';
    const w1 = ctx.measureText(lines[0]).width; ctx.font = '14px "Microsoft YaHei",sans-serif';
    const bw = Math.max(w1, ctx.measureText(lines[1] || '').width) + 24, bh = 52;
    const bx = Math.max(6, Math.min(W - bw - 6, tp[0] - bw / 2)), by = Math.max(6, tp[1] - 64 - bh);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; seg([bx + bw / 2, by + bh], tp);
    ctx.beginPath(); ctx.arc(tp[0], tp[1], 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.fillStyle = C_SEL; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1b1b1b';
    ctx.font = 'bold 16px "Microsoft YaHei",sans-serif'; ctx.fillText(lines[0], bx + bw / 2, by + 16);
    ctx.font = '14px "Microsoft YaHei",sans-serif'; ctx.fillText(lines[1] || '', bx + bw / 2, by + 37);
  }
  ctx.lineWidth = 1;
  return { hits, labelsHidden, sc };
}

window.SMap3D = { RUNS, MY, AISLE_COL, slots, byCode, render, hit,
                  CARTON, CARTON_EDGE, C_IN, C_OUT, C_SEL, C_FREE, FLOOR };
})();
