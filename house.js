// 津田の宿 C棟 — 建物と家具の形。単位はメートル。寸法は写真からの推定。
// x: 海から見て右が＋ / y: 高さ / z: 海側が＋（山側の軒先が 0、海側の軒先が 11.9）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const F1 = 0.65, C1 = 3.2, F2 = 3.55, C2 = 6.0;

/* ---------- 手続きテクスチャ ---------- */
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
function tex(size, metres, draw, { srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size, rng(size + Math.round(metres * 977) + 11));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / metres, 1 / metres); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function speckle(g, s, r, n, light, dark, max = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = r() > .5 ? light : dark; const w = .5 + r() * max; g.fillRect(r() * s, r() * s, w, w); }
}
function planks(rows, cols, tones, gap, grain) {
  return (g, s, r) => {
    const h = s / rows;
    for (let i = 0; i < rows; i++) {
      const off = r() * s; const w = s / cols;
      for (let j = 0; j < cols; j++) for (const wrap of [-s, 0]) {
        const x = (off + j * w) % s + wrap;
        const rr = rng(1 + i * 131 + j * 17);
        g.fillStyle = tones[Math.floor(rr() * tones.length)]; g.fillRect(x, i * h, w, h);
        for (let k = 0; k < grain; k++) {
          g.strokeStyle = `rgba(80,45,15,${.03 + rr() * .09})`; g.lineWidth = .6 + rr();
          const y = i * h + rr() * h; g.beginPath(); g.moveTo(x, y);
          g.bezierCurveTo(x + w * .3, y + (rr() - .5) * 5, x + w * .6, y + (rr() - .5) * 5, x + w, y); g.stroke();
        }
        g.fillStyle = gap; g.fillRect(x, i * h, 1.2, h);
      }
      g.fillStyle = gap; g.fillRect(0, i * h, s, Math.max(1.2, s / 420));
    }
  };
}
function waterNormal() {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), im = g.createImageData(s, s), r = rng(77), w = [];
  for (let i = 0; i < 26; i++) w.push([Math.round((r() - .5) * 18), Math.round((r() - .5) * 18), r() * 6.28, 1 / (1 + i * .16)]);
  const H = (x, y) => w.reduce((a, [kx, ky, p, k]) => a + k * Math.sin((kx * x + ky * y) * 6.28318 / s + p), 0);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), i = (y * s + x) * 4;
    im.data[i] = 128 - dx * 38; im.data[i + 1] = 128 - dy * 38; im.data[i + 2] = 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* ---------- 材質。occ は空の明るさがどれだけ届くか（室内ほど小さい） ---------- */
export function makeMaterials() {
  const M = {};
  const std = (name, color, rough = .8, o = {}) => {
    const { occ = 1, ...rest } = o;
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, ...rest });
    m.name = name; m.userData.occ = occ; return (M[name] = m);
  };
  const ribs = tex(256, .3, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); for (let i = 0; i < 8; i++) { const y = i * s / 8; const q = g.createLinearGradient(0, y, 0, y + s / 8); q.addColorStop(0, '#d9dadb'); q.addColorStop(.25, '#fff'); q.addColorStop(1, '#f5f5f5'); g.fillStyle = q; g.fillRect(0, y, s, s / 8); } });
  const vert = tex(512, 1.1, (g, s, r) => { for (let i = 0; i < 10; i++) { const x = i * s / 10, v = 178 + r() * 14; g.fillStyle = `rgb(${v},${v - 4},${v - 11})`; g.fillRect(x, 0, s / 10, s); for (let k = 0; k < 22; k++) { g.fillStyle = `rgba(90,80,70,${r() * .09})`; g.fillRect(x + r() * s / 10, r() * s, 1, 30 + r() * 160); } g.fillStyle = '#827d76'; g.fillRect(x, 0, 3, s); } });
  const conc = (metres, panel) => tex(1024, metres, (g, s, r) => {
    g.fillStyle = '#c6c6c2'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) for (const [ox, oy] of [[0, 0], [s, 0], [0, s], [s, s]]) { const rr = rng(900 + i); const x = rr() * s - ox + s * .0, y = rr() * s - oy, R = 50 + rr() * 170, q = g.createRadialGradient(x, y, 0, x, y, R), c = rr() > .5 ? '255,255,255' : '120,122,120'; q.addColorStop(0, `rgba(${c},.10)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
    speckle(g, s, r, 5000, 'rgba(255,255,255,.12)', 'rgba(70,70,70,.09)');
    if (panel) { g.fillStyle = 'rgba(90,90,88,.5)'; for (let i = 0; i < 2; i++) { g.fillRect(i * s / 2, 0, 2.5, s); } g.fillStyle = 'rgba(80,80,78,.55)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc((i + .5) * s / 4, (j + .5) * s / 4, 6, 0, 7); g.fill(); } }
  });
  const pebbles = tex(1024, 1.6, (g, s, r) => { g.fillStyle = '#8f8f8d'; g.fillRect(0, 0, s, s); for (let i = 0; i < 5200; i++) { const v = 130 + r() * 105; g.fillStyle = `rgb(${v},${v},${v - 3})`; g.beginPath(); g.ellipse(r() * s, r() * s, 5 + r() * 9, 4 + r() * 6, r() * 3, 0, 7); g.fill(); } });
  const noiseTex = (metres, base, l, d, n = 9000, max = 3) => tex(512, metres, (g, s, r) => { g.fillStyle = base; g.fillRect(0, 0, s, s); speckle(g, s, r, n, l, d, max); });
  const mosaic = tex(512, .8, (g, s, r) => { g.fillStyle = '#8fa9d6'; g.fillRect(0, 0, s, s); const n = 16, w = s / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = r(); g.fillStyle = `rgb(${12 + v * 22},${44 + v * 38},${142 + v * 50})`; g.fillRect(i * w + 1.5, j * w + 1.5, w - 3, w - 3); } });
  const marble = tex(512, 1.4, (g, s, r) => { g.fillStyle = '#f1efec'; g.fillRect(0, 0, s, s); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(130,122,118,${.08 + r() * .25})`; g.lineWidth = .6 + r() * 2.5; const y = r() * s; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(s * .3, y + (r() - .5) * 90, s * .6, y + (r() - .5) * 90, s, y + (r() - .5) * 40); g.stroke(); } });
  const slate = tex(512, 1.2, (g, s, r) => { g.fillStyle = '#74736f'; g.fillRect(0, 0, s, s); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() > .5 ? '205,203,196' : '60,60,58'},${.03 + r() * .06})`; g.beginPath(); g.ellipse(r() * s, r() * s, 12 + r() * 50, 8 + r() * 30, r() * 3, 0, 7); g.fill(); } speckle(g, s, r, 5000, 'rgba(220,220,214,.13)', 'rgba(30,30,30,.13)'); });

  // 外装
  std('siding', 0xf7f7f5, .62, { map: ribs });
  std('greySiding', 0xffffff, .85, { map: vert, occ: .8 });
  std('trim', 0xf4f5f5, .45);
  std('roof', 0xe8ebec, .38, { metalness: .15 });
  std('soffit', 0xefedea, .85, { occ: .85 });
  std('terraceWall', 0xf4f3f0, .7, { map: ribs, occ: .85 });
  std('foundation', 0xa9a69f, .9, { map: conc(3) });
  std('concrete', 0xcfd2d3, .86, { map: conc(4.6) });
  std('panel', 0xc9cdcf, .86, { map: conc(3.6, true) });
  std('slab', 0xd3d2ce, .85, { map: conc(4.1) });
  std('deck', 0xffffff, .78, { map: tex(1024, 1.74, planks(12, 1, ['#a39080', '#998676', '#ab9888', '#9f8c7b'], '#41362e', 16)), occ: .92 });
  std('gravel', 0xdededd, .95, { map: pebbles });
  std('glass', 0x6f8794, .04, { transparent: true, opacity: .2, metalness: .1, depthWrite: false });
  std('glassSide', 0x8fa9ad, .25, { transparent: true, opacity: .5 });
  std('doorOut', 0xd2c2ae, .7, { map: tex(512, 1.2, planks(9, 1, ['#e9ded0', '#e1d4c5', '#efe5d9'], '#a08f7e', 14)) });
  std('column', 0xb99772, .62);
  // 内装
  std('plaster', 0xf6f4f0, .93, { occ: .95 });
  std('greige', 0xd3ccc3, .93, { occ: .95 });
  std('ceiling', 0xf4f2ee, .95, { occ: .95 });
  std('oak', 0xffffff, .5, { map: tex(1024, 2.4, planks(16, 2, ['#c29a6c', '#b58b5e', '#cfa97b', '#ad8357', '#c79f72', '#d9b88c'], '#a27a50', 30)), occ: .95 });
  std('stair', 0xffffff, .5, { map: tex(512, 1, planks(10, 2, ['#b98246', '#ad763d', '#c48d50'], '#9a6733', 16)), occ: .92 });
  std('wood', 0xc99f6e, .55, { occ: .92 });
  std('woodPale', 0xdcbb8f, .55, { occ: .92 });
  std('slat', 0xcba589, .7, { occ: .92 });
  std('slatGap', 0x6e5546, .9, { occ: .85 });
  std('carpet', 0xffffff, 1, { map: noiseTex(.6, '#807f7e', 'rgba(190,190,188,.55)', 'rgba(40,40,42,.5)', 9000, 5), occ: .92 });
  std('sofa', 0x2f3238, .95, { occ: .92 });
  std('black', 0x1b1c1e, .5, { occ: .8 });
  std('screen', 0x08090b, .1, { occ: .8 });
  std('steel', 0xb9b7b2, .28, { metalness: .85, occ: .92 });
  std('counter', 0x77736e, .5, { occ: .92 });
  std('cabinet', 0xeeeeec, .45, { occ: .92 });
  std('white', 0xfafafa, .35, { occ: .92 });
  std('linen', 0xfbfbfb, .95, { occ: .92 });
  std('curtain', 0x9a8f86, .95, { occ: .92 });
  std('rattan', 0xc9a267, .8, { occ: .92 });
  std('chair', 0xb98148, .5, { occ: .92 });
  std('slate', 0xffffff, .7, { map: slate, occ: .92 });
  std('bathWall', 0xd2ccc6, .5, { map: slate, occ: .85 });
  std('marble', 0xffffff, .25, { map: marble, occ: .92 });
  std('tile', 0xdad8d3, .7, { map: noiseTex(.9, '#e4e2dd', 'rgba(255,255,255,.4)', 'rgba(130,128,122,.3)', 3000), occ: .92 });
  std('mirror', 0xdfe6e8, .03, { metalness: 1, occ: .9 });
  std('frost', 0x8fa7bb, .35, { occ: .92 });
  std('green', 0x7d8c7c, .7, { occ: .92 });
  // 庭の家具
  std('terrazzo', 0xffffff, .6, { map: noiseTex(.5, '#f1efea', 'rgba(190,170,150,.8)', 'rgba(70,66,62,.8)', 420, 7), occ: .8 });
  std('teak', 0xffffff, .5, { map: tex(512, 1, planks(8, 2, ['#865a3d', '#795035', '#936749'], '#4a2f1e', 18)), occ: .8 });
  std('rust', 0x5a4238, .75, { metalness: .4, flatShading: true });
  std('log', 0xb98e5f, .9);
  std('mosaic', 0xffffff, .3, { map: mosaic });
  std('gold', 0xb8933f, .35, { metalness: .8 });
  std('chrome', 0xd8dadb, .18, { metalness: .95 });
  std('ember', 0x1a0d08, .9, { emissive: 0xff5a14, emissiveIntensity: .4 });
  // 光るもの（夜に明るくする）
  std('glow', 0xfff3df, .6, { emissive: 0xffc98a, emissiveIntensity: .8 });
  std('strip', 0xffe9cc, .6, { emissive: 0xffb466, emissiveIntensity: .5 });
  // 周辺
  std('asphalt', 0xffffff, .96, { map: noiseTex(2, '#4d4a49', 'rgba(150,145,140,.25)', 'rgba(20,20,20,.35)') });
  std('road', 0xffffff, .96, { map: noiseTex(2.4, '#98938c', 'rgba(200,195,185,.3)', 'rgba(80,76,72,.3)') });
  std('nDark', 0x474a51, .8); std('nGrey', 0x8d8990, .9); std('nWood', 0x6d5040, .8);
  std('nGlass', 0x53626e, .1, { metalness: .3 });
  std('paint', 0xf2f2f0, .8);
  const wn = waterNormal();
  std('water', 0x0d3f96, .06, { transparent: true, opacity: .3, metalness: 0, normalMap: wn.clone(), depthWrite: false });
  M.water.normalMap.repeat.set(.45, .45); M.water.normalScale.set(.3, .3);
  std('sea', 0xffffff, .16, { normalMap: wn.clone(), vertexColors: true, metalness: .05 });
  M.sea.normalMap.repeat.set(70, 70); M.sea.normalScale.set(.5, .5);
  return M;
}

/* ---------- 組み立て ---------- */
export function buildHouse(M) {
  const bins = new Map();
  const put = (g, m, geo, mat4) => {
    let q = geo.index ? geo.toNonIndexed() : geo.clone();
    const p = q.attributes.position, n = q.attributes.normal, uv = new Float32Array(p.count * 2);
    if (mat4) q.applyMatrix4(mat4);
    for (let i = 0; i < p.count; i++) { // 面の向きに合わせ、実寸で模様を貼る
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
      uv[i * 2] = u; uv[i * 2 + 1] = v;
    }
    q.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    const key = g + '|' + m; if (!M[m]) throw new Error('材質なし: ' + m);
    if (!bins.has(key)) bins.set(key, []); bins.get(key).push(q);
  };
  const T = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const box = (g, m, x0, x1, y0, y1, z0, z1) => { if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return; put(g, m, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); };
  const rbox = (g, m, x0, x1, y0, y1, z0, z1, r = .05, mat) => { const geo = new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 3, r); const t = T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); put(g, m, geo, mat ? mat.clone().multiply(t) : t); };
  const cyl = (g, m, x, y, z, rt, rb, h, s = 24, mat) => { const t = T(x, y, z); put(g, m, new THREE.CylinderGeometry(rt, rb, h, s), mat ? mat.clone().multiply(t) : t); };
  const ball = (g, m, x, y, z, r) => put(g, m, new THREE.SphereGeometry(r, 20, 14), T(x, y, z));
  const tube = (g, m, pts, r, mat, seg = 14) => put(g, m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 7), mat);
  // [z,y] の断面を x 方向に押し出す
  const prism = (g, m, pts, x0, x1) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y))); const e = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false }); e.rotateY(Math.PI / 2); put(g, m, e, T(x0, 0, 0)); };
  const wallX = (g, m, x0, x1, y0, y1, z0, z1, ops = []) => { let x = x0; for (const [a, b, c, d] of ops) { box(g, m, x, a, y0, y1, z0, z1); box(g, m, a, b, y0, c, z0, z1); box(g, m, a, b, d, y1, z0, z1); x = b; } box(g, m, x, x1, y0, y1, z0, z1); };
  const wallZ = (g, m, x0, x1, y0, y1, z0, z1, ops = []) => { let z = z0; for (const [a, b, c, d] of ops) { box(g, m, x0, x1, y0, y1, z, a); box(g, m, x0, x1, y0, c, a, b); box(g, m, x0, x1, d, y1, a, b); z = b; } box(g, m, x0, x1, y0, y1, z, z1); };
  // 窓：枠とガラス。panes は縦桟の位置（0〜1）
  const winX = (g, x0, x1, y0, y1, z, panes = [], fr = 'trim', w = .045, d = .1) => {
    box(g, fr, x0, x1, y0, y0 + w, z - d / 2, z + d / 2); box(g, fr, x0, x1, y1 - w, y1, z - d / 2, z + d / 2);
    box(g, fr, x0, x0 + w, y0, y1, z - d / 2, z + d / 2); box(g, fr, x1 - w, x1, y0, y1, z - d / 2, z + d / 2);
    for (const p of panes) { const x = x0 + (x1 - x0) * p; box(g, fr, x - w / 2, x + w / 2, y0, y1, z - d / 2.4, z + d / 2.4); }
    box(g, 'glass', x0 + w, x1 - w, y0 + w, y1 - w, z - .006, z + .006);
  };
  const winZ = (g, z0, z1, y0, y1, x, w = .045, d = .1) => {
    box(g, 'trim', x - d / 2, x + d / 2, y0, y0 + w, z0, z1); box(g, 'trim', x - d / 2, x + d / 2, y1 - w, y1, z0, z1);
    box(g, 'trim', x - d / 2, x + d / 2, y0, y1, z0, z0 + w); box(g, 'trim', x - d / 2, x + d / 2, y0, y1, z1 - w, z1);
    box(g, 'glass', x - .006, x + .006, y0 + w, y1 - w, z0 + w, z1 - w);
  };
  const slats = (g, x0, x1, y0, y1, zBack, pitch = .062, w = .044, d = .03) => { box(g, 'slatGap', x0, x1, y0, y1, zBack, zBack + .008); for (let x = x0; x + w <= x1; x += pitch) box(g, 'slat', x, x + w, y0, y1, zBack + .008, zBack + .008 + d); };

  /* ===== 1階：床と基礎 ===== */
  box('base', 'foundation', -5, 5, 0, .4, .02, 11.88 - 3.4);
  box('base', 'oak', -4.9, 4.85, .4, F1, 3.65, 8.45);
  box('base', 'oak', -.05, 4.85, .4, F1, 2.5, 3.65);
  box('base', 'oak', -.05, 1.05, .4, F1, .95, 2.5);
  box('base', 'oak', -4.9, -.05, .4, F1, 3.1, 3.65);
  box('base', 'tile', -2.55, -.05, .4, F1, .95, 3.1);
  box('base', 'tile', -4.9, -2.55, .4, F1 - .02, .95, 3.1);
  box('base', 'tile', 1.05, 2.7, .4, F1, .95, 2.5);
  box('base', 'slab', 2.7, 4.85, .4, .5, 1.55, 2.5);

  /* ===== 1階：外壁 ===== */
  for (const s of [-1, 1]) {
    const o = s < 0 ? [-5, -4.93] : [4.93, 5], i = s < 0 ? [-4.93, -4.85] : [4.85, 4.93];
    box('f1', 'foundation', Math.min(o[0], i[0]), Math.max(o[1], i[1]), 0, .4, 0, 11.88);
    box('f1', 'siding', ...o, .4, C1 + .05, 0, 11.88);
    box('f1', 'terraceWall', ...i, .4, C1 + .05, 0, .95);
    box('f1', 'plaster', ...i, .4, C1, .95, 8.35);
    box('f1', 'terraceWall', ...i, .06, C1 + .05, 8.35, 11.88);
    box('f1', 'trim', Math.min(o[0], i[0]) - .012, Math.max(o[1], i[1]) + .012, 0, C1 + .05, 11.86, 11.93);
    box('f1', 'trim', Math.min(o[0], i[0]) - .012, Math.max(o[1], i[1]) + .012, .4, C1 + .05, -.03, .02);
  }
  // 山側の縦張り壁（小窓2つ）
  const w1 = [[-3.56, -2.94, 2.0, 2.58], [.2, .82, 2.0, 2.58]];
  wallX('f1', 'greySiding', -4.85, 2.75, .42, C1 + .1, .75, .85, w1);
  wallX('f1', 'plaster', -.05, 2.65, .4, C1, .85, .95, [[.2, .82, 2.0, 2.58]]);
  wallX('f1', 'bathWall', -4.85, -2.55, .4, C1, .85, .95, [[-3.56, -2.94, 2.0, 2.58]]);
  wallX('f1', 'plaster', -2.55, -.05, .4, C1, .85, .95);
  for (const [a, b, c, d] of w1) { winX('f1', a, b, c, d, .8, [], 'trim', .05, .2); box('f1', 'wood', a - .02, b + .02, c - .02, c + .01, .9, 1.0); }
  box('f1', 'trim', -4.85, 2.78, .38, .44, .72, .87);
  // 玄関
  box('f1', 'greySiding', 2.75, 2.85, .42, C1 + .1, .75, 1.5);
  box('f1', 'plaster', 2.65, 2.75, .4, C1, .85, 2.65);
  box('f1', 'plaster', 2.85, 4.85, 2.85, C1 + .1, 1.42, 1.55);
  box('f1', 'column', 2.85, 4.85, 2.78, 2.86, 1.4, 1.57);
  for (const x of [2.85, 3.28, 4.28, 4.8]) box('f1', 'column', x, x + .05, .5, 2.8, 1.4, 1.57);
  box('f1', 'glassSide', 2.9, 3.28, .5, 2.78, 1.47, 1.49); box('f1', 'glassSide', 4.33, 4.8, .5, 2.78, 1.47, 1.49);
  box('f1', 'doorOut', 3.33, 4.28, .52, 2.77, 1.44, 1.5); box('f1', 'nWood', 3.35, 4.26, .54, .76, 1.425, 1.445);
  box('f1', 'black', 3.4, 3.47, 1.55, 1.82, 1.41, 1.44); box('f1', 'gold', 3.4, 3.55, 1.45, 1.475, 1.37, 1.4);
  box('f1', 'trim', 4.8, 4.86, 1.5, 2.02, .42, .98); box('f1', 'slate', 4.79, 4.82, 1.55, 1.97, .47, .93); box('f1', 'gold', 4.79, 4.84, 1.55, 1.95, 1.1, 1.18);
  cyl('f1', 'black', 2.55, 2.3, .7, .05, .06, .06); ball('f1', 'glow', 2.55, 2.2, .69, .055);
  box('base', 'slab', 2.62, 4.85, 0, .5, -.05, 1.55); box('base', 'slab', 2.4, 4.85, 0, .25, -.42, .1);
  box('base', 'gravel', -4.9, 2.4, 0, .05, -.1, .75);

  /* ===== 1階：海側の大窓 ===== */
  const op = [[-3.86, -1.06], [-.92, .9], [1.04, 3.84]];
  const ops = op.map(([a, b]) => [a, b, F1 + .02, 3.08]);
  wallX('f1', 'greySiding', -4.85, 4.85, .4, C1 + .05, 8.4, 8.48, ops);
  wallX('f1', 'plaster', -4.85, 4.85, .4, C1, 8.3, 8.4, ops);
  op.forEach(([a, b], i) => winX('f1', a, b, F1 + .02, 3.08, 8.42, i === 1 ? [] : [.5], 'trim', .055, .13));
  for (const x of [-3.98, -1.06, .9, 3.84]) box('f1', 'column', x, x + .14, F1, 3.1, 8.19, 8.298);
  box('f1', 'column', -3.98, 3.98, 3.08, 3.15, 8.19, 8.298); box('f1', 'strip', -4.8, 4.8, 3.12, 3.15, 8.12, 8.18);
  for (const x0 of [-4.72, 4.02]) for (let i = 0; i < 9; i++) cyl('f1', 'curtain', x0 + .05 + i * .078, F1 + 1.24, 8.12 + (i % 2) * .05, .05, .06, 2.42, 8);

  /* ===== 1階：間仕切り ===== */
  wallX('f1', 'plaster', -4.85, 0, F1, C1, 3.05, 3.17);             // キッチン背面
  wallZ('f1', 'plaster', -.08, .02, F1, C1, .95, 3.05, [[1.65, 2.45, F1, 2.75]]); // 洗面入口
  wallZ('f1', 'bathWall', -2.6, -2.5, F1, C1, .95, 3.05, [[1.85, 2.6, F1, 2.7]]);
  wallZ('f1', 'plaster', -2.5, -2.488, F1, C1, .95, 3.05, [[1.85, 2.6, F1, 2.7]]);
  wallZ('f1', 'plaster', 1.0, 1.1, F1, C1, .95, 2.7);
  wallX('f1', 'plaster', 1.1, 2.75, F1, C1, 2.6, 2.7, [[1.45, 2.2, F1, 2.75]]);
  wallX('f1', 'plaster', 1.0, 4.0, F1, C1, 3.7, 3.8, [[1.12, 1.92, F1, 2.6]]);
  box('f1', 'plaster', 1.0, 4.85, F1, C1, 4.7, 4.8);
  box('f1', 'plaster', .94, 1.04, F1, C1, 3.7, 4.8);
  box('f1', 'plaster', 1.95, 2.02, F1, 2.5, 3.8, 4.7);
  // 階段（玄関ホール奥から上がり、廊下へ）
  const rise = (F2 - F1) / 14;
  box('f1', 'stair', 4.0, 4.85, F1, F1 + rise, 3.72, 4.7);
  for (let k = 1; k <= 12; k++) { const x1 = 4.0 - (k - 1) * .25, y = F1 + rise * (k + 1); box('f1', 'stair', x1 - .25, x1 + .02, y - .035, y, 3.8, 4.7); box('f1', 'stair', x1 - .02, x1, y - rise, y - .03, 3.8, 4.7); box('f1', 'plaster', x1 - .25, x1 - .02, y - .26, y - .035, 3.8, 4.7); }
  tube('f1', 'woodPale', [[4.05, F1 + 1.05, 3.86], [1.1, F2 + .95, 3.86]], .022);
  ball('f1', 'glow', 3.5, 2.75, 4.62, .08);

  /* ===== キッチン ===== */
  slats('f1', -3.85, -.02, F1 + .85, 2.92, 3.17);
  box('f1', 'plaster', -3.93, -3.85, F1, 2.92, 3.17, 3.95);
  box('f1', 'counter', -3.85, .02, F1 + .83, F1 + .87, 3.17, 3.65); box('f1', 'wood', -3.85, .02, F1 + .75, F1 + .83, 3.61, 3.65);
  box('f1', 'plaster', -.1, .02, F1, F1 + .83, 3.17, 3.64);
  for (let i = 0; i < 4; i++) box('f1', 'cabinet', -3.85 + i * .54 + .004, -3.85 + (i + 1) * .54 - .004, 2.15, 2.88, 3.17, 3.55);
  ball('f1', 'glow', -.95, 2.42, 3.3, .085); ball('f1', 'glow', -.6, 2.47, 3.3, .085);
  rbox('f1', 'white', -3.75, -3.3, F1 + .88, F1 + 1.14, 3.22, 3.58, .02); box('f1', 'black', -3.72, -3.42, F1 + .92, F1 + 1.1, 3.575, 3.585);
  rbox('f1', 'black', -3.22, -2.87, F1 + .88, F1 + 1.08, 3.24, 3.55, .03); rbox('f1', 'sofa', -2.78, -2.48, F1 + .88, F1 + 1.09, 3.24, 3.53, .07);
  cyl('f1', 'white', -2.15, F1 + .98, 3.4, .055, .085, .17); tube('f1', 'white', [[-2.08, F1 + .93, 3.4], [-1.99, F1 + 1.0, 3.4], [-1.96, F1 + 1.08, 3.4]], .009);
  box('f1', 'counter', -3.78, -3.05, F1, F1 + .55, 3.22, 3.58);
  rbox('f1', 'steel', -4.78, -4.08, F1, F1 + 1.8, 3.22, 3.92, .015); box('f1', 'black', -4.78, -4.08, F1 + .74, F1 + .755, 3.9, 3.925);
  // シンク側カウンター・柱・レンジ
  box('f1', 'cabinet', -4.2, -1.2, F1 + .08, F1 + .82, 4.68, 5.22); box('f1', 'black', -4.2, -1.2, F1, F1 + .08, 4.74, 5.22);
  for (let i = 1; i < 4; i++) box('f1', 'black', -4.2 + i * .75, -4.195 + i * .75, F1 + .08, F1 + .82, 4.674, 4.69); box('f1', 'black', -4.2, -1.2, F1 + .5, F1 + .512, 4.674, 4.69);
  box('f1', 'steel', -4.2, -1.12, F1 + .82, F1 + .86, 4.65, 5.24);
  box('f1', 'plaster', -4.2, -1.12, F1, F1 + 1.02, 5.24, 5.36); box('f1', 'plaster', -1.2, -1.12, F1, F1 + .84, 4.65, 5.36);
  box('f1', 'counter', -4.2, -1.12, F1 + 1.02, F1 + 1.06, 5.18, 5.5);
  box('f1', 'black', -2.55, -1.85, F1 + .858, F1 + .864, 4.76, 5.1); tube('f1', 'chrome', [[-2.2, F1 + .86, 5.14], [-2.2, F1 + 1.14, 5.14], [-2.2, F1 + 1.2, 5.06], [-2.2, F1 + 1.13, 4.98]], .012);
  box('f1', 'black', -4.05, -3.5, F1 + .86, F1 + .872, 4.75, 5.14);
  box('f1', 'slate', -4.2, -4.18, F1 + .87, 2.9, 4.66, 5.23); box('f1', 'slate', -4.18, -3.4, F1 + 1.07, 2.9, 5.25, 5.3);
  { const h = new THREE.CylinderGeometry(.14, .42, .34, 4); put('f1', 'white', h, T(-3.8, 2.55, 4.95, Math.PI / 4)); box('f1', 'white', -3.93, -3.67, 2.7, 2.95, 4.82, 5.08); }
  // 飾り棚の入った袖壁
  box('f1', 'plaster', -4.85, -4.2, F1, C1, 4.65, 5.18); box('f1', 'plaster', -4.85, -4.72, F1, C1, 5.18, 5.42); box('f1', 'plaster', -4.33, -4.2, F1, C1, 5.18, 5.42);
  box('f1', 'plaster', -4.72, -4.33, 2.72, C1, 5.18, 5.42); box('f1', 'plaster', -4.72, -4.33, F1, F1 + .3, 5.18, 5.42);
  for (const y of [1.42, 1.88, 2.3]) box('f1', 'wood', -4.72, -4.33, y, y + .035, 5.18, 5.43);
  cyl('f1', 'black', -4.6, 1.99, 5.3, .025, .03, .15); box('f1', 'green', -4.5, -4.42, 2.34, 2.52, 5.24, 5.36); cyl('f1', 'nWood', -4.47, 1.54, 5.3, .03, .035, .16);
  box('f1', 'column', -1.115, -.995, F1, C1 - .06, 5.22, 5.375);

  /* ===== ダイニング ===== */
  const chair = (x, z, ry) => {
    const m = T(x, F1, z, ry); // 座面の前が +z
    cyl('f1', 'rattan', 0, .465, 0, .2, .2, .02, 24, m); put('f1', 'chair', new THREE.TorusGeometry(.205, .02, 8, 28), m.clone().multiply(T(0, .455, 0, 0, Math.PI / 2)));
    for (const s of [-1, 1]) {
      tube('f1', 'chair', [[s * .15, .45, .13], [s * .175, .2, .17], [s * .19, 0, .2]], .016, m, 8);
      tube('f1', 'chair', [[s * .2, 0, -.23], [s * .175, .3, -.17], [s * .18, .6, -.2], [s * .19, .87, -.26]], .016, m, 12);
      tube('f1', 'black', [[s * .17, .84, -.25], [0, .66, -.225], [-s * .15, .5, -.17]], .011, m, 10);
      tube('f1', 'chair', [[s * .17, .22, -.17], [s * .1, .36, 0], [s * .17, .22, .16]], .009, m, 10);
    }
    tube('f1', 'chair', [[-.2, .86, -.255], [-.1, .895, -.29], [.1, .895, -.29], [.2, .86, -.255]], .024, m, 14);
  };
  rbox('f1', 'woodPale', -3.75, -1.35, F1 + .7, F1 + .745, 6.3, 6.785, .008); rbox('f1', 'woodPale', -3.75, -1.35, F1 + .7, F1 + .745, 6.8, 7.28, .008);
  for (const x of [-3.35, -1.8]) box('f1', 'counter', x, x + .05, F1, F1 + .7, 6.45, 7.13);
  for (const x of [-3.2, -2.55, -1.9]) { chair(x, 6.13, 0); chair(x, 7.45, Math.PI); }
  chair(-3.98, 6.79, Math.PI / 2); chair(-1.12, 6.79, -Math.PI / 2);
  box('f1', 'screen', -4.85, -4.8, F1 + 1.0, F1 + 1.83, 6.15, 7.62);

  /* ===== リビング ===== */
  const sofa = (x, z, ry) => { const m = T(x, F1, z, ry); for (const s of [-1, 1]) { rbox('f1', 'sofa', s * .5 - .495, s * .5 + .495, .24, .42, -.15, .45, .05, m); rbox('f1', 'sofa', s * .5 - .495, s * .5 + .495, 0, .5, -.09, .07, .05, m.clone().multiply(T(0, .36, -.22, 0, -.28))); for (const z2 of [-.2, .35]) cyl('f1', 'wood', s * .8, .12, z2, .022, .016, .24, 10, m); } };
  sofa(4.42, 6.75, -Math.PI / 2); sofa(2.95, 5.2, 0);
  rbox('f1', 'wood', 4.1, 4.78, F1 + .32, F1 + .36, 4.9, 5.65, .01); box('f1', 'wood', 4.2, 4.7, F1, F1 + .32, 5.0, 5.55); cyl('f1', 'glow', 4.45, F1 + .5, 5.15, .05, .07, .14); cyl('f1', 'wood', 4.45, F1 + .39, 5.15, .05, .05, .07);
  for (const [x, z] of [[3.45, 7.55], [1.95, 6.4]]) { rbox('f1', 'sofa', x - .37, x + .37, F1 + .3, F1 + .46, z - .26, z + .26, .05); box('f1', 'woodPale', x - .37, x + .37, F1 + .22, F1 + .31, z - .26, z + .26); for (const a of [-1, 1]) for (const b of [-1, 1]) cyl('f1', 'woodPale', x + a * .32, F1 + .11, z + b * .21, .02, .016, .22, 8); }
  for (const [x, z, h, r] of [[3.1, 6.3, .36, .34], [3.05, 6.85, .3, .32]]) { cyl('f1', 'black', x, F1 + h, z, r, r, .02, 36); for (let i = 0; i < 3; i++) { const a = i * 2.1; cyl('f1', 'woodPale', x + Math.cos(a) * r * .6, F1 + h / 2, z + Math.sin(a) * r * .6, .014, .012, h, 8); } }
  rbox('f1', 'white', 4.6, 4.85, 2.78, 3.06, 5.3, 6.1, .04);
  box('f1', 'white', 1.35, 1.5, F1 + 1.2, F1 + 1.42, 4.8, 4.83);

  /* ===== 洗面・浴室・トイレ・洗濯 ===== */
  box('f1', 'marble', -2.5, -.08, F1 + .74, F1 + .8, .95, 1.47);
  for (const [a, b] of [[-2.2, -1.75], [-1.45, -.62]]) box('f1', 'woodPale', a, b, F1 + .1, F1 + .74, 1.0, 1.42); box('f1', 'cabinet', -2.5, -.08, F1 + .38, F1 + .41, .96, 1.38);
  for (const x of [-1.98, -1.02]) { rbox('f1', 'white', x - .27, x + .27, F1 + .8, F1 + .93, 1.06, 1.42, .06); box('f1', 'foundation', x - .2, x + .2, F1 + .925, F1 + .932, 1.12, 1.36); tube('f1', 'black', [[x, F1 + 1.08, .97], [x, F1 + 1.08, 1.16], [x, F1 + 1.05, 1.18]], .012); }
  box('f1', 'slate', -2.5, -.08, F1 + .8, F1 + 1.15, .95, .97); box('f1', 'wood', -2.5, -.08, F1 + 1.15, F1 + 1.18, .95, 1.03); box('f1', 'mirror', -2.3, -.5, F1 + 1.18, F1 + 1.95, .95, .975); slats('f1', -.5, -.1, F1 + 1.18, 2.7, .95, .11, .1, .015); slats('f1', -2.5, -2.3, F1 + 1.18, 2.7, .95, .1, .09, .015);
  box('f1', 'strip', -2.3, -.5, F1 + 1.96, F1 + 1.98, .96, 1.0); ball('f1', 'glow', -.3, F1 + 1.75, 1.05, .08);
  for (const y of [1.1, 1.3]) tube('f1', 'black', [[-2.2, F1 + y - .3, 2.97], [-1.3, F1 + y - .3, 2.97]], .009);
  wallZ('f1', 'black', -2.57, -2.53, F1, 2.7, 1.85, 2.6, [[1.91, 2.54, F1 + .06, 2.64]]); box('f1', 'frost', -2.556, -2.544, F1 + .06, 2.64, 1.91, 2.54); box('f1', 'chrome', -2.52, -2.5, F1 + 1, F1 + 1.02, 1.9, 2.55);
  box('f1', 'bathWall', -4.85, -4.8, F1, C1, .95, 3.05); box('f1', 'bathWall', -4.8, -2.6, F1, C1, 3.0, 3.05);
  box('f1', 'black', -4.8, -2.62, F1, F1 + .5, 1.72, 1.78); box('f1', 'white', -4.8, -2.62, F1 + .5, F1 + .54, 1.66, 1.8); box('f1', 'white', -4.8, -2.62, F1 + .5, F1 + .54, .95, 1.03); box('f1', 'white', -4.8, -4.68, F1 + .5, F1 + .54, 1.0, 1.7); box('f1', 'white', -2.74, -2.62, F1 + .5, F1 + .54, 1.0, 1.7); box('f1', 'white', -4.7, -2.7, F1 + .08, F1 + .12, 1.0, 1.72); box('f1', 'white', -4.7, -2.7, F1, F1 + .5, .95, 1.0); box('f1', 'white', -4.7, -2.7, F1, F1 + .5, 1.68, 1.72);
  tube('f1', 'chrome', [[-4.76, F1 + .75, 2.2], [-4.76, F1 + 1.5, 2.2]], .012); cyl('f1', 'black', -4.68, F1 + 1.55, 2.2, .05, .05, .03); rbox('f1', 'white', -4.35, -4.0, F1 + .3, F1 + .34, 2.4, 2.7, .015); for (const x of [-4.33, -4.05]) box('f1', 'white', x, x + .03, F1, F1 + .32, 2.42, 2.68);
  ['gold', 'nDark', 'white'].forEach((m, i) => cyl('f1', m, -4.6 + i * .09, F1 + .82, 2.95, .035, .04, .2));
  const wc = (g, x, y, z, ry) => { const m = T(x, y, z, ry); rbox(g, 'white', -.2, .2, .42, .82, -.32, -.14, .04, m); rbox(g, 'white', -.18, .18, 0, .38, -.2, .26, .09, m); rbox(g, 'white', -.19, .19, .38, .44, -.16, .34, .03, m); };
  wc('f1', 1.85, F1, 1.32, 0); box('f1', 'counter', 1.1, 1.4, F1 + .72, F1 + .76, .95, 2.4); box('f1', 'slate', 1.1, 1.115, F1 + .76, F1 + 1.5, .95, 2.4); cyl('f1', 'black', 1.26, F1 + .84, 1.95, .13, .13, .16); tube('f1', 'black', [[1.2, F1 + .76, 2.18], [1.2, F1 + 1.05, 2.18], [1.22, F1 + 1.1, 2.1], [1.24, F1 + 1.05, 2.02]], .013);
  rbox('f1', 'white', 1.2, 1.82, F1, F1 + 1.0, 4.0, 4.62, .04); put('f1', 'chrome', new THREE.TorusGeometry(.19, .025, 8, 28), T(1.51, F1 + .55, 4.0)); put('f1', 'screen', new THREE.CylinderGeometry(.17, .17, .02, 28), T(1.51, F1 + .55, 4.0, 0, Math.PI / 2)); cyl('f1', 'green', 1.45, F1 + 1.13, 4.32, .17, .14, .25);

  /* ===== 天井・下屋の屋根（1階を見るときに外れる） ===== */
  box('f2', 'ceiling', -4.85, .98, 3.15, C1, 3.62, 8.35); box('f2', 'ceiling', .98, 4.85, 3.15, C1, 4.72, 8.35); box('f2', 'ceiling', .98, 4.85, 3.15, C1, 3.62, 3.78);
  box('r1', 'ceiling', -4.85, 4.85, 3.15, C1, .9, 3.62); box('f2', 'ceiling', -4.2, 1.0, 2.92, 3.16, 3.17, 5.24); box('f2', 'plaster', -4.2, 1.02, 2.9, 3.16, 5.24, 5.36);
  for (const [x, z] of [[-3.3, 6], [-2.5, 6], [-1.7, 6], [.2, 6], [1.8, 7.4], [3.2, 7.4], [1.8, 5.4], [3.9, 5.4]]) cyl('f2', 'glow', x, 3.148, z, .045, .045, .008);
  for (const x of [-3.4, -2.4, -1.5]) cyl('f2', 'glow', x, 2.918, 4.2, .04, .04, .008);
  box('r1', 'soffit', -4.93, 4.93, 3.22, 3.28, 0, .9); box('r1', 'soffit', 2.8, 4.93, 3.22, 3.28, .8, 1.5);
  box('r1', 'soffit', -4.93, 4.93, C1 + .02, C1 + .08, 8.4, 11.9);
  for (const x of [-3.9, -3.1, -2.3, .9, 1.9, 2.9, 3.9]) cyl('r1', 'glow', x, C1 + .016, 9.6, .05, .05, .01);
  cyl('r1', 'glow', 3.8, 3.215, .75, .05, .05, .01);
  box('r1', 'trim', -5.14, 5.14, 3.26, 3.78, 11.86, 11.98); box('r1', 'trim', -5.18, 5.18, 3.68, 3.82, 11.96, 12.08);
  box('r1', 'trim', -5.14, 5.14, 3.27, 3.66, -.1, .02); box('r1', 'trim', -5.18, 5.18, 3.6, 3.74, -.2, -.08);
  const roof = (g, z0, y0, z1, y1, x0, x1) => { prism(g, 'roof', [[z0, y0], [z1, y1], [z1, y1 + .07], [z0, y0 + .07]], x0, x1); for (let x = x0 + .02; x <= x1; x += .455) prism(g, 'roof', [[z0, y0 + .07], [z1, y1 + .07], [z1, y1 + .115], [z0, y0 + .115]], x, x + .03); };
  roof('r1', -.12, 3.68, 3.62, 4.05, -5.16, 5.16); roof('r1', 8.38, 4.0, 12.02, 3.76, -5.16, 5.16);
  for (const [a, b] of [[-5, -4.9], [4.9, 5]]) { prism('r1', 'siding', [[-.05, C1 + .04], [3.6, C1 + .04], [3.6, 4.06], [-.05, 3.7]], a, b); prism('r1', 'siding', [[8.4, C1 + .04], [11.9, C1 + .04], [11.9, 3.78], [8.4, 4.02]], a, b); box('f2', 'siding', a, b, C1 + .04, F2 + .1, 3.6, 8.4); box('r1', 'trim', a - .06, b + .06, 3.66, 3.72, -.1, 0); }
  for (const x of [-5.09, 5.09]) { box('f1', 'trim', x - .035, x + .035, 0, C1 + .05, 11.8, 11.88); box('r1', 'trim', x - .035, x + .035, C1 + .05, 3.7, 11.8, 11.88); }
  box('f1', 'trim', -5.1, -5.03, 0, C1 + .05, -.08, 0); box('r1', 'trim', -5.1, -5.03, C1 + .05, 3.6, -.08, 0);
  cyl('f1', 'chrome', -3, 2.98, .72, .09, .09, .07); cyl('f1', 'chrome', 1.5, 2.98, .72, .09, .09, .07);

  /* ===== 2階 ===== */
  const ax = 4.9, ix = 4.78;
  box('f2', 'greige', -4.85, .98, C1, F2 - .05, 3.62, 8.38); box('f2', 'greige', .98, 4.85, C1, F2 - .05, 4.72, 8.38); box('f2', 'greige', .98, 4.85, C1, F2 - .05, 3.62, 3.8);
  box('f2', 'carpet', -ix, ix, F2 - .05, F2, 4.75, 8.28); box('f2', 'oak', -3.6, .98, F2 - .05, F2, 3.72, 4.75); box('f2', 'tile', -ix, -3.6, F2 - .05, F2, 3.72, 4.75);
  box('f2', 'stair', .96, 1.02, F2 - rise, F2 + .001, 3.8, 4.7);
  const wS = [[-3.72, -1.07, 4.48, 5.8], [1.05, 3.7, 4.48, 5.8]], wM = [[-.78, -.06, 4.85, 5.33]];
  wallX('f2', 'siding', -ax, ax, F2 - .15, 6.25, 8.32, 8.42, wS); wallX('f2', 'plaster', -ix, ix, F2, C2, 8.24, 8.32, wS);
  wallX('f2', 'siding', -ax, ax, F2 - .15, 6.25, 3.58, 3.66, wM); wallX('f2', 'plaster', -ix, ix, F2, C2, 3.66, 3.74, wM); box('f2', 'plaster', 1, ix, C1, F2, 3.66, 3.78);
  for (const [a, b, c, d] of wS) { winX('f2', a, b, c, d, 8.38, [.24, .76], 'trim', .05, .11); box('f2', 'wood', a - .02, b + .02, c - .025, c + .01, 8.16, 8.34); box('f2', 'strip', a, b, d + .02, d + .035, 8.19, 8.23); }
  for (const [a, b, c, d] of wM) winX('f2', a, b, c, d, 3.64, [], 'trim', .05, .16);
  for (const s of [-1, 1]) { const o = [s * ax, s * (ax - .06)].sort((a, b) => a - b), i = [s * (ax - .06), s * ix].sort((a, b) => a - b), q = [[6.75, 7.4, 5.0, 5.42]]; wallZ('f2', 'siding', ...o, F2 - .15, 6.25, 3.6, 8.4, q); wallZ('f2', 'plaster', ...i, F2, C2, 3.66, 8.3, q); winZ('f2', 6.75, 7.4, 5.0, 5.42, s * (ax - .04)); }
  wallX('f2', 'greige', -ix, ix, F2, C2, 4.7, 4.8, [[-.98, -.2, F2, F2 + 2.1], [.15, .93, F2, F2 + 2.1]]);
  box('f2', 'plaster', -.06, .06, F2, C2, 4.8, 8.25); wallZ('f2', 'plaster', -3.65, -3.55, F2, C2, 3.74, 4.7, [[3.85, 4.6, F2, F2 + 2.05]]);
  for (const x of [-1.0, -.2, .13, .93]) box('f2', 'woodPale', x, x + .025, F2, F2 + 2.12, 4.68, 4.82);
  ball('f2', 'glow', .9, 5.25, 4.63, .07); ball('f2', 'glow', -2.6, 5.4, 4.63, .07);
  wc('f2', -4.42, F2, 4.22, Math.PI / 2);
  const bedroom = (s) => {
    const X = v => s * v, rng2 = (a, b) => [X(a), X(b)].sort((p, q) => p - q);
    const [h0, h1] = rng2(1.12, 4.76); slats('f2', h0, h1, F2, F2 + .95, 4.8, .07, .052, .025); box('f2', 'wood', h0, h1, F2 + .95, F2 + .975, 4.79, 4.87);
    for (const c of [1.95, 3.98]) {
      const [a, b] = rng2(c - .7, c + .7); rbox('f2', 'counter', a + .06, b - .06, F2 + .02, F2 + .16, 4.92, 6.8, .02); rbox('f2', 'linen', a, b, F2 + .16, F2 + .42, 4.88, 6.88, .07); rbox('f2', 'linen', a - .04, b + .04, F2 + .1, F2 + .5, 5.42, 6.95, .09);
      for (const k of [-.33, .33]) rbox('f2', 'linen', -.29, .29, -.08, .08, -.2, .2, .075, T(X(c) + k, F2 + .58, 5.08, 0, .75));
    }
    cyl('f2', 'steel', X(2.965), F2 + .15, 5.1, .1, .16, .3); cyl('f2', 'steel', X(2.965), F2 + .4, 5.1, .17, .1, .22); ball('f2', 'white', X(3.02), F2 + .57, 5.12, .055); box('f2', 'woodPale', X(2.965) - .15, X(2.965) + .15, F2 + .66, F2 + .8, 4.835, 4.84);
    const [c0, c1] = rng2(4.55, 4.78); rbox('f2', 'white', c0, c1, 5.6, 5.86, 7.2 - .95, 7.95 - .95 - .3, .04); rbox('f2', 'white', ...rng2(4.35, 4.62), F2, F2 + .55, 7.78, 8.05, .03);
    const rx = X(.42); for (const [dx, dz] of [[-.2, .1], [.2, .1], [0, -.18]]) cyl('f2', 'black', rx + dx, F2 + .85, 7.75 + dz, .014, .014, 1.7, 8); box('f2', 'black', rx - .2, rx + .2, F2 + 1.55, F2 + 1.57, 7.84, 7.86); cyl('f2', 'black', rx, F2 + .55, 7.75, .2, .2, .015);
    ball('f2', 'glow', X(.55), 5.5, 8.17, .06);
  };
  bedroom(1); bedroom(-1);
  // 2階の屋根
  box('r2', 'ceiling', -ix, ix, C2, C2 + .06, 3.66, 8.32);
  for (const x of [-4, -2.5, -1, 1, 2.5, 4]) cyl('r2', 'glow', x, C2 - .004, 7.4, .045, .045, .008);
  for (const s of [-1, 1]) { const o = [s * ax, s * (ax - .06)].sort((a, b) => a - b); prism('r2', 'siding', [[3.6, 6.24], [8.4, 6.24], [8.4, 6.95], [3.6, 6.3]], ...o); }
  box('r2', 'siding', -ax, ax, 6.24, 6.95, 8.32, 8.42); box('r2', 'siding', -ax, ax, 6.24, 6.32, 3.58, 3.66);
  roof('r2', 3.42, 6.27, 8.56, 6.96, -5.02, 5.02); box('r2', 'trim', -5.03, 5.03, 6.89, 7.05, 8.52, 8.58); box('r2', 'trim', -5.03, 5.03, 6.2, 6.36, 3.38, 3.46);
  for (const x of [-5.0, 4.97]) prism('r2', 'trim', [[3.4, 6.2], [8.57, 6.89], [8.57, 7.05], [3.4, 6.36]], x, x + .03);

  /* ===== テラス ===== */
  box('base', 'deck', -4.85, .55, .55, F1 - .01, 8.45, 11.87); box('base', 'deck', .55, 4.85, .55, F1 - .01, 8.45, 9.2);
  box('base', 'deck', .5, .55, 0, .55, 9.9, 11.87); box('base', 'foundation', -4.85, .5, 0, .55, 8.45, 11.8);
  box('base', 'deck', .55, .88, 0, .43, 9.98, 11.87); box('base', 'deck', .88, 1.21, 0, .22, 9.98, 11.87);
  box('base', 'slab', .55, 4.85, 0, .07, 9.2, 13.4); box('base', 'slab', 3.3, 4.4, 0, .06, 13.45, 16.7); box('base', 'slab', 4.4, 7.4, 0, .05, 15.25, 17.4);
  box('base', 'concrete', .55, 4.85, 0, .88, 9.2, 9.42); box('base', 'concrete', .55, .92, 0, .88, 9.42, 9.97); box('base', 'concrete', .92, 4.85, 0, .48, 9.42, 9.97);
  box('base', 'concrete', 4.62, 4.85, 0, .88, 9.97, 12.5); box('base', 'concrete', 4.1, 4.62, 0, .48, 9.97, 12.2); box('base', 'concrete', 4.1, 4.62, 0, .88, 12.2, 12.5);
  for (const x of [1.35, 2.05, 2.75]) for (let k = 0; k < 4; k++) put('base', 'rattan', new THREE.TorusGeometry(.045 + k * .045, .022, 6, 28), T(x, .5, 9.69, 0, Math.PI / 2));
  box('base', 'column', .27, .4, .63, C1 + .03, 11.45, 11.58);
  box('base', 'strip', -4.85, -4.82, .66, .69, 8.6, 11.7); box('base', 'strip', 4.82, 4.85, .9, .93, 9.3, 12.3);
  cyl('base', 'teak', -2.35, F1 + .42, 10.1, .82, .82, .045, 56); cyl('base', 'black', -2.35, F1 + .2, 10.1, .42, .46, .4, 40);
  { const pr = [[0, 0], [.17, 0], [.15, .06], [.105, .2], [.12, .235], [.18, .3], [.195, .4], [.185, .44], [0, .445]].map(p => new THREE.Vector2(...p)), L = new THREE.LatheGeometry(pr, 28); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .2; put('base', 'terrazzo', L, T(-2.35 + Math.cos(a) * 1.18, F1, 10.1 + Math.sin(a) * 1.12)); } }
  box('base', 'counter', 1.75, 3.0, .46, .485, 10.55, 11.2); for (const x of [1.9, 2.82]) { box('base', 'black', x, x + .04, .07, .46, 10.6, 10.64); box('base', 'black', x, x + .04, .07, .46, 11.1, 11.14); box('base', 'black', x, x + .04, .07, .1, 10.6, 11.14); }
  // 焚き火台（六角の鉄皿）と薪
  const fx = 3.45, fz = 11.85; put('base', 'rust', new THREE.CylinderGeometry(.5, .14, .17, 6, 1, true), T(fx, .27, fz)); put('base', 'rust', new THREE.CylinderGeometry(.14, .5, .17, 6, 1, true).scale(1, -1, 1), T(fx, .275, fz)); cyl('base', 'rust', fx, .19, fz, .15, .15, .02, 6); for (let i = 0; i < 3; i++) { const a = i * 2.094; box('base', 'rust', fx + Math.cos(a) * .3 - .03, fx + Math.cos(a) * .3 + .03, .07, .25, fz + Math.sin(a) * .3 - .03, fz + Math.sin(a) * .3 + .03); }
  for (let i = 0; i < 5; i++) put('base', i % 2 ? 'ember' : 'log', new THREE.CylinderGeometry(.034, .04, .42, 6), T(fx + (i - 2) * .05, .29 + i * .018, fz, i * 1.15, 0, 1.45));

  /* ===== プール ===== */
  const px0 = -4.55, px1 = .82, pz0 = 11.88, pz1 = 15.05, ry = .7, t = .27;
  box('base', 'concrete', px0, px1, 0, ry, pz1 - t, pz1); box('base', 'concrete', px0, px1, 0, ry, pz0, pz0 + t); box('base', 'concrete', px0, px0 + t, 0, ry, pz0 + t, pz1 - t); box('base', 'concrete', px1 - t, px1, 0, ry, pz0 + t, pz1 - t);
  const a0 = px0 + t, a1 = px1 - t, b0 = pz0 + t, b1 = pz1 - t; box('base', 'mosaic', a0, a1, -.1, -.02, b0, b1);
  box('base', 'mosaic', a0, a1, -.02, ry - .03, b0, b0 + .012); box('base', 'mosaic', a0, a1, -.02, ry - .03, b1 - .012, b1); box('base', 'mosaic', a0, a0 + .012, -.02, ry - .03, b0, b1); box('base', 'mosaic', a1 - .012, a1, -.02, ry - .03, b0, b1);
  for (let i = 0; i < 3; i++) box('base', 'mosaic', a0, a0 + .95 - i * .3, -.02 + i * .17, .15 + i * .17, b0, b0 + .9);
  box('base', 'water', a0 + .012, a1 - .012, ry - .13, ry - .125, b0 + .012, b1 - .012);

  /* ===== 庭まわり ===== */
  box('base', 'gravel', -5.8, 5.35, -.05, .03, 15.05, 17.2); box('base', 'gravel', px1, 5.35, -.05, .03, 11.9, 15.05); box('base', 'gravel', -5.8, px0, -.05, .03, 11.2, 15.05); box('base', 'gravel', -5.75, -5, -.05, .02, 0, 11.2); box('base', 'gravel', 5, 5.4, -.05, .02, 0, 11.9);
  box('base', 'concrete', -5.95, 4.9, 0, .98, 17.2, 17.38); box('base', 'concrete', 4.72, 4.9, 0, .98, 16.45, 17.2);
  box('base', 'panel', -5.95, -5.77, 0, 2.05, 11.3, 17.2); box('base', 'panel', 4.75, 7.4, 0, 2.1, 15.05, 15.23); box('base', 'panel', 5.35, 5.5, 0, 2.0, 9.5, 15.05);
  for (let z = 15.3; z < 16.44; z += .125) box('base', 'trim', 4.8, 4.83, .1, 1.35, z, z + .035); for (const y of [.18, 1.12]) box('base', 'trim', 4.79, 4.84, y, y + .05, 15.26, 16.44);
  for (const x of [5.6, 6.8]) { tube('base', 'chrome', [[x, .1, 15.28], [x, 1.2, 15.28], [x, 2.3, 15.28], [x, 2.48, 15.4], [x, 2.42, 15.55]], .014, null, 24); cyl('base', 'chrome', x, 2.39, 15.55, .13, .13, .02, 28); box('base', 'chrome', x - .07, x + .07, 1.0, 1.04, 15.24, 15.32); }

  /* ===== となりの棟（簡略） ===== */
  const N = 'near';
  box(N, 'nDark', -18, -7.2, 0, 3.6, 1.5, 12.5); prism(N, 'nDark', [[2, 3.6], [8, 3.6], [8, 7.6], [2, 6.9]], -14.5, -7.2); box(N, 'nGlass', -12.6, -9.9, 4.6, 6.6, 7.98, 8.03); box(N, 'nGlass', -7.21, -7.17, 5.4, 5.9, 5, 6.8); box(N, 'nGlass', -16, -9.5, .6, 2.9, 12.48, 12.53); box(N, 'concrete', -18, -5.95, 0, .98, 17.2, 17.38); box(N, 'slab', -18, -5.95, 0, .05, 12.5, 17.2); box(N, 'nWood', -10.5, -9.5, .5, 2.7, 1.46, 1.52);
  prism(N, 'nGrey', [[1, 0], [9.5, 0], [9.5, 7.6], [1, 6.4]], 7.6, 15.5); prism(N, 'nDark', [[.8, 6.35], [9.8, 7.6], [9.8, 7.78], [.8, 6.55]], 7.4, 15.7); box(N, 'nDark', 7.55, 7.6, 0, 7.4, 1.1, 9.4); box(N, 'nGlass', 8.2, 9.6, 4.3, 5.9, 9.48, 9.53); box(N, 'nGlass', 10.8, 14.6, 3.8, 6, 9.48, 9.53); box(N, 'nGlass', 8.4, 14.6, .5, 2.8, 9.48, 9.53); box(N, 'slab', 7.4, 16, 0, .06, 9.5, 17.2); box(N, 'nWood', 9, 16, .06, .5, 12.6, 17.2); box(N, 'mosaic', 10, 15, .5, .52, 13.4, 16.4); box(N, 'nDark', 9.3, 15, 2.75, 2.85, 9.5, 12.4); for (const x of [9.4, 14.9]) box(N, 'nDark', x, x + .1, .5, 2.75, 12.2, 12.3);
  for (let i = 0; i < 6; i++) box(N, 'nWood', 7.6, 16.1, .15 + i * .2, .33 + i * .2, 17.2, 17.25);

  /* ===== まとめ ===== */
  const groups = {};
  for (const g of ['base', 'f1', 'r1', 'f2', 'r2', 'near']) { groups[g] = new THREE.Group(); groups[g].name = g; }
  for (const [key, list] of bins) {
    const [g, m] = key.split('|');
    const mesh = new THREE.Mesh(mergeGeometries(list, false), M[m]); mesh.name = key;
    const clear = ['glass', 'glassSide', 'water'].includes(m), lit = ['glow', 'strip'].includes(m);
    mesh.castShadow = !clear && !lit; mesh.receiveShadow = !clear && !lit; if (clear) mesh.renderOrder = 2;
    groups[g].add(mesh);
  }
  /* ===== 室内ドア（最初は閉まっている。押すと開く） ===== */
  // [階, 蝶番の x, z, 幅, 向き(閉), 開く角度, 床, 高さ]。向き 0 は +x、-90度 は +z へ伸びる
  const doors = [];
  const door = (g, x, z, w, ry, swing, y, h) => {
    const d = new THREE.Group(); d.position.set(x, y, z); d.rotation.y = ry; d.userData = { shut: ry, open: ry + swing, t: 0, to: 0 };
    const part = (m, sx, sy, sz, px, py, pz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), M[m]); o.position.set(px, py, pz); o.name = 'door|' + m; o.castShadow = o.receiveShadow = true; o.userData.door = d; d.add(o); };
    part('cabinet', w - .012, h - .015, .036, w / 2, h / 2, 0);
    for (const s of [-1, 1]) { part('steel', .11, .018, .016, w - .11, .98, s * .045); part('steel', .018, .018, .04, w - .065, .98, s * .03); }
    groups[g].add(d); doors.push(d);
  };
  const Q = Math.PI / 2;
  door('f1', 1.45, 2.65, .75, 0, -1.5, F1, 2.75 - F1);        // 1階トイレ
  door('f1', 1.12, 3.75, .8, 0, 1.5, F1, 2.6 - F1);           // 洗濯機置き場
  door('f1', -.03, 1.65, .8, -Q, -1.5, F1, 2.75 - F1);        // 洗面
  door('f2', -3.6, 3.85, .75, -Q, 1.5, F2, 2.05);             // 2階トイレ
  door('f2', -.98, 4.75, .78, 0, -1.5, F2, 2.1);              // 寝室B
  door('f2', .15, 4.75, .78, 0, -1.5, F2, 2.1);               // 寝室A
  groups.doors = doors;
  return groups;
}

/* ---------- 土地・道・砂浜・海・山 ---------- */
export function buildSite(M) {
  const G = new THREE.Group(); G.name = 'site';
  const n2 = (x, z) => Math.sin(x * .21 + z * .13) * .5 + Math.sin(x * .47 - z * .39 + 2) * .3 + Math.sin(x * 1.1 + z * .9) * .2;
  const flat = (m, x0, x1, y, z0, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i), p.getZ(i)); const o = new THREE.Mesh(g, m); o.receiveShadow = true; G.add(o); return o; };
  flat(M.asphalt, -19, 17, -.02, -11, 1); flat(M.road, -90, 90, -.03, 17.38, 23.2); flat(M.road, -90, 90, -.03, -15, -11); flat(M.slab, -19, 17, -.045, 1, 17.4);
  for (const x of [-6.2, -9, -11.8, 6.2]) flat(M.paint, x, x + .12, -.008, -9.8, -4.8);
  // 砂浜（なだらかに海へ下がる。草まじり）
  const sg = new THREE.PlaneGeometry(420, 44, 210, 44); sg.rotateX(-Math.PI / 2); sg.translate(0, 0, 45.6);
  const p = sg.attributes.position, col = new Float32Array(p.count * 3), sand = new THREE.Color(0xdcc4a0), grass = new THREE.Color(0x92994f), wet = new THREE.Color(0xa98a64), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = (z - 23.6) / 44, n = n2(x, z); p.setY(i, -.15 - Math.pow(k, 1.5) * 2.5 + n * .1); c.copy(sand).lerp(grass, THREE.MathUtils.clamp((.38 - k) * 2.4 + n * .7, 0, .85)); if (k > .72) c.lerp(wet, Math.min(1, (k - .72) * 6)); col.set([c.r, c.g, c.b], i * 3); }
  sg.setAttribute('color', new THREE.BufferAttribute(col, 3)); sg.computeVertexNormals();
  const beach = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); beach.receiveShadow = true; G.add(beach);
  // 護岸
  const wallM = M.concrete; for (const [y0, y1, z0, z1] of [[-.4, .5, 23.2, 23.6], [-.6, .12, 23.6, 24.2]]) { const o = new THREE.Mesh(new THREE.BoxGeometry(180, y1 - y0, z1 - z0), wallM); o.position.set(0, (y0 + y1) / 2, (z0 + z1) / 2); const u = o.geometry.attributes.uv, q = o.geometry.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i), q.getY(i) + q.getZ(i)); o.receiveShadow = true; G.add(o); }
  // 海（沖へ向かって深い色に）
  const wg = new THREE.PlaneGeometry(2600, 1500, 40, 60); wg.rotateX(-Math.PI / 2); wg.translate(0, -2.05, 50 + 750);
  const wp = wg.attributes.position, wc2 = new Float32Array(wp.count * 3), s1 = new THREE.Color(0x4aa39b), s2 = new THREE.Color(0x1d5c80);
  for (let i = 0; i < wp.count; i++) { c.copy(s1).lerp(s2, Math.min(1, (wp.getZ(i) - 50) / 330)); wc2.set([c.r, c.g, c.b], i * 3); }
  wg.setAttribute('color', new THREE.BufferAttribute(wc2, 3)); G.add(new THREE.Mesh(wg, M.sea));
  // 突堤の石
  const R = rng(5), rock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xc5bdae, roughness: 1, flatShading: true }), 230), m4 = new THREE.Matrix4();
  for (let i = 0; i < 230; i++) { const k = R(), w = 2.4; m4.compose(new THREE.Vector3(20 + k * 13 + (R() - .5) * w * 2, -.35 - k * 1.5 + R() * .5, 27 + k * 50 + (R() - .5) * 3), new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, 0)), new THREE.Vector3(.5 + R() * .7, .4 + R() * .4, .5 + R() * .7)); rock.setMatrixAt(i, m4); }
  rock.castShadow = rock.receiveShadow = true; G.add(rock);
  // 畑と遠景
  const land = new THREE.Mesh(new THREE.PlaneGeometry(900, 330).rotateX(-Math.PI / 2).translate(0, -.12, -180), new THREE.MeshStandardMaterial({ color: 0x7e9155, roughness: 1 })); land.receiveShadow = true; G.add(land);
  const sideL = new THREE.Mesh(new THREE.PlaneGeometry(420, 40).rotateX(-Math.PI / 2).translate(0, -.1, 3), new THREE.MeshStandardMaterial({ color: 0xa39b7d, roughness: 1 })); sideL.receiveShadow = true; G.add(sideL);
  const crop = new THREE.InstancedMesh(new THREE.BoxGeometry(56, .35, .45), new THREE.MeshStandardMaterial({ color: 0x5f7f3b, roughness: 1 }), 14); for (let i = 0; i < 14; i++) crop.setMatrixAt(i, m4.makeTranslation(0, .05, -17 - i * 1.3)); G.add(crop);
  const hillM = new THREE.MeshStandardMaterial({ color: 0x49624a, roughness: 1 });
  const hill = (x, z, rx, h, rz, s) => { const g = new THREE.PlaneGeometry(2, 2, 40, 24); g.rotateX(-Math.PI / 2); const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const u = q.getX(i), v = q.getZ(i), e = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v); q.setXYZ(i, x + u * rx, -3 + h * Math.pow(e, .8) * (.72 + .28 * Math.sin(u * 7 + s) * Math.cos(v * 4 + s) + .13 * Math.sin(u * 19 + s * 3)), z + v * rz); } g.computeVertexNormals(); G.add(new THREE.Mesh(g, hillM)); };
  hill(430, 330, 210, 105, 190, 1); hill(250, 470, 70, 24, 40, 4); hill(150, 620, 34, 24, 30, 2); hill(-160, 760, 40, 26, 30, 5); hill(-210, 780, 26, 18, 26, 3); hill(-520, 700, 200, 62, 90, 8);
  hill(-200, -330, 260, 44, 90, 2); hill(130, -360, 290, 62, 90, 6); hill(430, -300, 220, 50, 100, 9); hill(-480, -290, 220, 42, 100, 3);
  // 山側の家並み（箱）
  const H = 90, town = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: .95 }), H); for (let i = 0; i < H; i++) { const h = 4 + R() * 4; m4.compose(new THREE.Vector3((R() - .5) * 420, h / 2, -75 - R() * 130), new THREE.Quaternion(), new THREE.Vector3(9 + R() * 8, h, 8 + R() * 5)); town.setMatrixAt(i, m4); town.setColorAt(i, c.setHSL(.08 + R() * .5, .05, .42 + R() * .4)); } G.add(town);
  return G;
}
