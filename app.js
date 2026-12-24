/* ===== 表示と操作 ===== */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const root = document.getElementById('tsuda'), $ = s => root.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const msg = $('.msg'), note = $('.note');

/* 光の計算を省く：届かない照明と裏向きの面は結果が 0 なので、明るさも影も計算しない（見た目は同じ） */
{
  const swap = (re, to) => { const C = THREE.ShaderChunk, k = 'lights_fragment_begin'; if (!re.test(C[k])) console.warn('three の更新で光の省略が効いていません'); C[k] = C[k].replace(re, to); };
  swap(/(pointLight = pointLights\[ i \];)([\s\S]*?RE_Direct\([^;]*;)/, '$1\nvec3 toL = pointLight.position - geometryPosition; if ( dot( toL, toL ) < pointLight.distance * pointLight.distance && dot( toL, geometryNormal ) > 0. ) {$2\n}');
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('PointLight pointLight;', 'PointLight pointLight; vec3 toL;').replace('vec3 toL = pointLight', 'toL = pointLight');
  // スマホ：影は四隅を先に調べ、ふちにかかるところだけ細かくならす
  if (touch) THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/(#elif defined\( SHADOWMAP_TYPE_PCF_SOFT \)[\s\S]*?uv -= f \* texelSize;)([\s\S]*?)(#elif defined\( SHADOWMAP_TYPE_VSM \))/, `$1
    vec2 far2 = 2.0 * texelSize; float corners = texture2DCompare( shadowMap, uv - texelSize, shadowCoord.z ) + texture2DCompare( shadowMap, uv + far2, shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( - dx, far2.y ), shadowCoord.z ) + texture2DCompare( shadowMap, uv + vec2( far2.x, - dy ), shadowCoord.z );
    if ( corners < 0.5 ) shadow = 0.0; else if ( corners > 3.5 ) shadow = 1.0; else {$2}
    $3`);
}

function start() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement; canvas.tabIndex = 0; canvas.setAttribute('aria-label', tr('津田の宿 C棟の3Dモデル。ドラッグで見る向きを変えます')); root.prepend(canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .3, 2600);

  /* 形 */
  const M = makeMaterials(), mats = new Set(Object.values(M)), G = buildHouse(M), doors = G.doors, site = buildSite(M);
  delete G.doors; scene.add(site); for (const g of Object.values(G)) scene.add(g);
  const person = makePerson(); scene.add(person); person.traverse(o => { if (o.material) mats.add(o.material); });
  site.traverse(o => { if (o.material) mats.add(o.material); });
  const keepAlpha = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );'); }; // 透明の切り替えで再コンパイルしない（回転中の引っかかり防止）
  /* スマホ：ざらっとした面は、ほとんど見えない映り込みを「わずかな白み」で置き換えて計算を減らす */
  // 空の明るさは、時間帯ごとに9個の係数（球面調和）へまとめておき、画像を引かずに求める
  const SH = { value: Array.from({ length: 9 }, () => V(0, 0, 0)) }, shs = {};
  function skySH(t) {
    const c = [], n = 4000, C = h => new THREE.Color(h), top = C(t.eTop), hor = C(t.eHor), glow = C(t.glow), gr = C(t.ground), sd = V(...t.sun).normalize(), d = V(0, 0, 0), q = C(0); for (let i = 0; i < 9; i++) c.push(V(0, 0, 0));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + .5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963; d.set(Math.cos(a) * r, y, Math.sin(a) * r);
      if (y < -.03) q.copy(gr); else { q.copy(hor).lerp(top, Math.pow(Math.max(0, y), .52)); const g = Math.max(0, d.dot(sd)), k = Math.pow(g, 6) * .35 + Math.pow(g, 60) * .5; q.r += glow.r * k; q.g += glow.g * k; q.b += glow.b * k; }
      const { x, z } = d, b = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let j = 0; j < 9; j++) { const w = b[j] * 4 * Math.PI / n; c[j].x += q.r * w; c[j].y += q.g * w; c[j].z += q.b * w; }
    }
    return c;
  }
  const soft = s => { s.uniforms.skySH = SH; s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_maps>', `{ vec3 wn = inverseTransformDirection( normal, viewMatrix ); iblIrradiance += max( vec3( 0. ), shGetIrradianceAt( wn, skySH ) ) * envMapIntensity; }`).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n uniform vec3 skySH[ 9 ];'); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
    void RE_Direct_Soft( const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r ) { r.directDiffuse += saturate( dot( n, l.direction ) ) * l.color * RECIPROCAL_PI * ( m.diffuseColor + .035 ); }
    void RE_IndirectSpecular_Soft( const in vec3 rad, const in vec3 irr, const in vec3 crad, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight r ) { r.indirectDiffuse += irr * RECIPROCAL_PI * ( m.diffuseColor * .96 + .035 ); }
    #undef RE_Direct
    #define RE_Direct RE_Direct_Soft
    #undef RE_IndirectSpecular
    #define RE_IndirectSpecular RE_IndirectSpecular_Soft`); };
  // スマホ：照明も、その場所に届くものだけを計算する（番号は下の lamp を書いた順）
  const LIT = { base: [0, 1, 9, 10, 11, 12], f1: [0, 1, 2, 3, 4, 8], r1: [0, 1, 2, 3, 4, 8, 9, 10], f2: [5, 6, 7], r2: [5, 6, 7], near: [], site: [] };
  const lighten = (m, area, alpha) => {
    const extra = area === 'near' || area === 'site' ? [] : /ceiling/.test(m.name) ? (area === 'f2' ? [0, 1, 2, 3, 4, 8] : [0, 1]) : /siding|trim|roof|soffit|terraceWall|column|foundation|curtain|glass/i.test(m.name) ? [0, 1, 9, 10] : [],
      list = [...new Set([...(area === 'f2' && /ceiling/.test(m.name) ? [] : LIT[area]), ...extra])].sort((a, b) => a - b), easy = m.roughness >= .6 && !m.metalness && !m.userData.tr && !m.transparent;
    m.onBeforeCompile = s => {
      const chunk = THREE.ShaderChunk.lights_fragment_begin.replace(/#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{([\s\S]*?)\}\s*#pragma unroll_loop_end/, (_, body) => list.map(i => `{${body.replace(/#if defined\( USE_SHADOWMAP \)[\s\S]*?#endif/, '').replace(/\[ i \]/g, `[ ${i} ]`)}}`).join('\n'));
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', chunk); if (easy) soft(s); if (alpha) keepAlpha(s);
    };
    m.customProgramCacheKey = () => `${list}|${easy}|${alpha}`;
  };
  if (touch) { // 場所ごとに材質を分ける（外せる部分は下で分ける）
    for (const [area, g] of [['f1', G.f1], ['site', site]]) { const made = new Map(); g.traverse(o => { const m = o.material; if (!m?.isMeshStandardMaterial) return; if (!made.has(m)) { const c = m.clone(); c.name = m.name; c.userData = { ...m.userData }; lighten(c, area, false); made.set(m, c); mats.add(c); } o.material = made.get(m); }); }
    G.base.traverse(o => { if (o.material?.isMeshStandardMaterial) lighten(o.material, 'base', false); });
  }
  const fade = {}; // 外せる部分は材質を分け、持ち上げながら薄くする
  for (const k of ['r1', 'f2', 'r2', 'near']) { fade[k] = { t: 0, to: 0, mats: [] }; G[k].traverse(o => { if (!o.material) return; const m = o.material.clone(); m.userData = { ...o.material.userData, o: m.opacity, tr: m.transparent }; m.name = o.material.name; if (touch && m.isMeshStandardMaterial) lighten(m, k, true); else m.onBeforeCompile = keepAlpha; o.material = m; mats.add(m); fade[k].mats.push(m); }); }
  for (const m of mats) if (m.userData.occ === undefined) m.userData.occ = 1;

  /* 空 */
  const skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: V(0, 1, 0) }, glow: { value: new THREE.Color() } };
  const skyM = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 top,hor,sun,glow;varying vec3 d;void main(){vec3 n=normalize(d);float h=pow(clamp(n.y,0.,1.),.52);vec3 c=mix(hor,top,h);float s=max(dot(n,normalize(sun)),0.);c+=glow*(pow(s,6.)*.35+pow(s,60.)*.5);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2200, 32, 20), skyM); sky.renderOrder = 1; /* 建物に隠れる空は塗らない */ scene.add(sky);
  const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), skyM), envGround = new THREE.Mesh(new THREE.CircleGeometry(49, 40).rotateX(-Math.PI / 2).translate(0, -1.5, 0), new THREE.MeshBasicMaterial()); envScene.add(envSky, envGround);
  const envs = {}; scene.fog = new THREE.FogExp2(0xffffff, .0011);

  /* 光 */
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(touch ? 2048 : 4096); Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 21, bottom: -21, near: 1, far: 90 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; sun.target.position.set(0, 1, 8); scene.add(sun, sun.target);
  const lamps = [], lamp = (x, y, z, c, i, d) => { const l = new THREE.PointLight(c, 0, d, 1.7); l.position.set(x, y, z); l.userData.i = i; scene.add(l); lamps.push(l); return l; }, warm = 0xffc58c;
  lamp(-2.5, 2.75, 6.6, warm, 7, 7); lamp(2.6, 2.75, 6.7, warm, 7, 7); lamp(-2, 2.6, 4.2, warm, 4, 4.5); lamp(3.4, 2.7, 2.9, warm, 3, 4); lamp(-1.3, 2.6, 1.9, warm, 3, 3.6);
  lamp(-2.4, 5.6, 7.2, warm, 6, 5.5); lamp(2.4, 5.6, 7.2, warm, 6, 5.5); lamp(-1.6, 5.4, 4.2, warm, 1.5, 3.5); lamp(3.7, 2.8, .6, warm, 3.5, 4.5);
  lamp(-3.2, 2.7, 10, warm, 6, 6.5); lamp(2.8, 2.7, 10, warm, 6, 6.5); const poolL = lamp(-1.9, .28, 13.4, 0x4f9dff, 2.2, 3.2), fireL = lamp(3.45, .75, 11.85, 0xff7a2c, 4, 5);

  const TIMES = {
    day: { top: 0x2f69b4, hor: 0xc4d9ea, eTop: 0xb9c6d8, eHor: 0xf6f3ee, glow: 0xffffff, sun: [-13, 25, 24], sc: 0xfff1dc, si: 3.3, ground: 0xc9c1b4, env: .84, lamp: .12, em: .8, exp: .92, fog: 0xc3d5e3, fogD: .0011 },
    dusk: { top: 0x4a64a0, hor: 0xf2b497, eTop: 0x8d8fae, eHor: 0xf0c4ac, glow: 0xffa060, sun: [-30, 8.5, 24], sc: 0xff9c5e, si: 1.7, ground: 0x94806f, env: .72, lamp: .75, em: 2, exp: .9, fog: 0xd8a998, fogD: .0014 },
    night: { top: 0x0d2456, hor: 0x4a78b8, eTop: 0x14306a, eHor: 0x4a78b8, glow: 0x000000, sun: [-14, 24, 20], sc: 0x7ea2e0, si: .28, ground: 0x1a2536, env: .62, lamp: 1, em: 3, exp: 1, fog: 0x38598c, fogD: .0014 }
  };
  let time = 'day';
  function setTime(k) {
    time = k; const t = TIMES[k]; skyU.top.value.set(t.top); skyU.hor.value.set(t.hor); skyU.glow.value.set(t.glow); skyU.sun.value.set(...t.sun); envGround.material.color.set(t.ground);
    skyU.top.value.set(t.eTop); skyU.hor.value.set(t.eHor); SH.value = shs[k] ??= skySH(t); const envRT = envs[k] ??= pm.fromScene(envScene, .02); skyU.top.value.set(t.top); skyU.hor.value.set(t.hor); fires.forEach(f => f.visible = k !== 'day');
    for (const m of mats) if (m.isMeshStandardMaterial) { m.envMap = envRT.texture; m.envMapIntensity = t.env * m.userData.occ; if (m.name === 'glow' || m.name === 'strip') m.emissiveIntensity = t.em; if (m.name === 'ember') m.emissiveIntensity = k === 'day' ? 0 : 3; }
    M.mosaic.emissive.set(0x2a62c8); M.mosaic.emissiveIntensity = k === 'night' ? .35 : k === 'dusk' ? .12 : 0;
    sun.position.set(...t.sun).add(sun.target.position); sun.color.set(t.sc); sun.intensity = t.si; lamps.forEach(l => l.intensity = l.userData.i * t.lamp);
    scene.fog.color.set(t.fog); scene.fog.density = t.fogD; caus.uniforms.k.value = k === 'day' ? .34 : k === 'dusk' ? .16 : .1; renderer.shadowMap.needsUpdate = true; mark('time', k);
  }
  /* 軒天にゆれる水面の反射 */
  const caus = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: .3 } }, vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float t,k;varying vec2 p;void main(){vec2 q=p*2.6;float c=0.;for(int i=0;i<4;i++){float f=float(i);q+=vec2(sin(q.y*1.3+t*.7+f),cos(q.x*1.2-t*.6+f*1.7))*.55;c+=1./(1.+34.*abs(sin(q.x*.9+q.y*.7+f)));}c=pow(c*.32,1.5);float e=smoothstep(-4.8,-3.,p.x)*(1.-smoothstep(-.6,1.6,p.x))*smoothstep(8.9,10.6,p.y);gl_FragColor=vec4(vec3(1.,.98,.92)*c*e*k*2.,1.);}' });
  const cp = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.4).rotateX(Math.PI / 2).translate(-1.4, C1 + .012, 10.15), caus); cp.renderOrder = 3; G.r1.add(cp);
  /* 焚き火の炎（昼は消えている） */
  const fires = [];
  const fireM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: caus.uniforms.t }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float t;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*4375.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}void main(){float x=(u.x-.5)*2.;float w=n(vec2(u.x*4.,u.y*3.-t*2.4))*.6+n(vec2(u.x*9.,u.y*6.-t*4.))*.4;float f=smoothstep(.0,.55,(1.-u.y)*1.15-abs(x)*(1.+u.y)-w*.62*(.4+u.y));gl_FragColor=vec4(mix(vec3(1.,.22,.03),vec3(1.,.78,.3),f)*f*1.7,f);}' });
  for (const a of [0, 1.05, 2.1]) { const f = new THREE.Mesh(new THREE.PlaneGeometry(.42, .55), fireM); f.position.set(3.45, .58, 11.85); f.rotation.y = a; f.renderOrder = 4; G.base.add(f); fires.push(f); }

  /* 視点。look は立って見まわす場所 */
  const VIEWS = {
    sea: { n: '海側', p: [-7.5, 5.2, 27], t: [-.2, 2.3, 9] }, front: { n: '玄関側', p: [7.5, 3.6, -11], t: [.3, 2.4, 3] }, sky: { n: '空から', p: [-13, 19, 27], t: [0, 1, 9.5] },
    terrace: { n: 'テラス', look: 1, p: [4.3, 2.25, 9.2], t: [-2.4, 1.2, 13.4], f: 72 }, living: { n: 'リビング', look: 1, p: [-.7, 2.2, 7.5], t: [4, 1.5, 6.0], f: 72 }, dining: { n: 'ダイニング', look: 1, p: [1.2, 2.15, 7.9], t: [-3.4, 1.6, 5.2], f: 70 },
    kitchen: { n: 'キッチン', look: 1, p: [.35, 2.2, 4.35], t: [-3.6, 1.6, 4.1], f: 68 }, wash: { n: '洗面', look: 1, p: [-.25, 2.2, 2.35], t: [-2.4, 1.65, 1.7], f: 74 }, hall: { n: '玄関ホール', look: 1, p: [4.55, 2.2, 2.7], t: [1.2, 1.7, 3.25], f: 74 }, stair: { n: '階段', look: 1, p: [4.62, 2.55, 4.24], t: [1.4, 3.2, 4.24], f: 66 },
    bedA: { n: '寝室A', look: 1, p: [.5, 5.1, 5.15], t: [3.2, 4.65, 7.6], f: 74 }, bedB: { n: '寝室B', look: 1, p: [-.95, 5.1, 7.75], t: [-3.6, 4.3, 5.5], f: 74 }
  };
  const CUT = { all: [], f1: ['r1', 'f2', 'r2', 'near'], f2: ['r2', 'near'] }, CUTCAM = { f1: { p: [-5, 15.5, 21], t: [0, 0, 8.2] }, f2: { p: [-4.5, 15.5, 16], t: [0, 3.4, 6] } };
  const TAGS = { f1: [['リビング', 2.9, 1.6, 6.6], ['ダイニング', -2.5, 1.7, 6.8], ['キッチン', -2.4, 1.9, 4.2], ['浴室', -3.7, 1.7, 2], ['洗面', -1.3, 1.8, 2], ['トイレ', 1.85, 1.8, 1.6], ['玄関', 3.8, 1.5, 2.2], ['プール', -1.9, .8, 13.5], ['焚き火', 3.45, .9, 11.85], ['テラス', -2.35, 1.4, 10.1]], f2: [['寝室A', 2.7, 4.6, 6.6], ['寝室B', -2.7, 4.6, 6.6], ['トイレ', -4.3, 4.6, 4.2], ['廊下', -1.6, 4.3, 4.2], ['階段', 2.6, 3, 4.25]] };
  let tags = [];
  const vs = $('[data-set=view]'); for (const k in VIEWS) { const b = document.createElement('button'); b.dataset.v = k; b.textContent = tr(VIEWS[k].n); vs.append(b); }
  function mark(set, v) { root.querySelectorAll(`[data-set=${set}] button`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); }

  const orbit = new OrbitControls(camera, canvas); Object.assign(orbit, { enableDamping: !calm, dampingFactor: .08, minDistance: 3, maxDistance: 62, maxPolarAngle: 1.52, zoomSpeed: .7 });
  let look = false, yaw = 0, pitch = 0, aim = { y: 0, p: 0, vy: 0, vp: 0, at: 0 }, move = null, fovBase = 45;
  const wide = () => { const a = camera.aspect; return a < 1 ? 1 + (1 - a) * 1.15 : 1; }; // 縦長画面では引いて見せる
  const e1 = new THREE.Euler(0, 0, 0, 'YXZ');
  function go(v, quick) {
    const tgt = V(...v.t), p = V(...v.p); if (!v.look) p.sub(tgt).multiplyScalar(wide()).add(tgt);
    const o = new THREE.Object3D(); const m = new THREE.Matrix4().lookAt(p, tgt, V(0, 1, 0)); o.quaternion.setFromRotationMatrix(m);
    look = !!v.look; orbit.enabled = false; camera.near = look ? .06 : .3; fovBase = v.f || 45;
    move = { a: camera.position.clone(), b: p, qa: camera.quaternion.clone(), qb: o.quaternion, fa: camera.fov, fb: fovBase, t: quick || calm ? 1 : 0, d: v.d || 1.5, tgt };
    note.textContent = look ? tr('ドラッグで見まわす。') + (touch ? tr('2本指で拡大。') : '') + tr('床を押すと移動、ドアを押すと開閉') : tr('ドラッグで回転、拡大縮小もできます。寸法は写真からの推定です');
  }
  let cutNow = 'all';
  function setCut(k, cam = true, quick) { endTour(); endWalk(); cutNow = k; for (const g in fade) { fade[g].to = CUT[k].includes(g) ? 1 : 0; if (quick || calm) fade[g].t = fade[g].to + (fade[g].to ? -.001 : .001); } tags.forEach(t => t.el.remove()); tags = (TAGS[k] || []).map(([n, x, y, z]) => { const el = document.createElement('div'); el.className = 'tag'; el.textContent = tr(n); $('.name').after(el); return { el, p: V(x, y, z) }; }); mark('cut', k); if (cam) { mark('view', ''); go(k === 'all' ? VIEWS.sea : CUTCAM[k], quick); if (k === 'all') mark('view', 'sea'); } }
  function setView(k, quick) { setCut('all', false, quick); go(VIEWS[k], quick); mark('view', k); if (VIEWS[k].look) mark('cut', ''); }
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const s = b.closest('[data-set]').dataset.set; ({ time: setTime, cut: setCut, view: setView, walk: setWalk, tour: startTour })[s](b.dataset.v); if (b.scrollIntoView && s === 'view') b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: calm ? 'auto' : 'smooth' }); });

  /* 室内：見まわしと床への移動 */
  const ray = new THREE.Raycaster(), FLOOR = /\|(oak|deck|slab|carpet|tile|stair|gravel)$/; let down = null; const keys = new Set();
  const solids = () => { const a = []; for (const k of ['base', 'f1', 'r1', 'f2', 'r2']) if (G[k].visible) a.push(...G[k].children.filter(o => o.name.includes('|') && !/water|glass$/.test(o.name))); for (const d of doors) if (d.parent.visible) a.push(...d.children); return a; };
  const fingers = new Map(), gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }; let pinch = null; // 室内では2本指で拡大
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { fingers.delete(e.pointerId); if (pinch) { down = null; if (!fingers.size) pinch = null; } });
  canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (look && fingers.size === 2) { pinch = { d: gap(), f: fovBase }; canvas.setPointerCapture(e.pointerId); return; } aim.vy = aim.vp = 0; aim.at = e.timeStamp; down = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }; if (look) canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch) { if (look && fingers.size === 2) fovBase = THREE.MathUtils.clamp(pinch.f * pinch.d / Math.max(1, gap()), 25, 85); return; } if (!down || !look || move) return; const s = camera.fov / root.clientHeight * Math.PI / 180 * (touch ? 2 : 1), dy = (e.clientX - down.x) * s, dp = (e.clientY - down.y) * s, gapT = Math.max(.004, (e.timeStamp - aim.at) / 1000), w = Math.min(1, gapT * 25);
    aim.y += dy; aim.p = THREE.MathUtils.clamp(aim.p + dp, -1.35, 1.35); aim.vy += (dy / gapT - aim.vy) * w; aim.vp += (dp / gapT - aim.vp) * w; aim.at = e.timeStamp; down.x = e.clientX; down.y = e.clientY; });
  canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointerup', e => {
    const d = down; down = null; if (calm || e.timeStamp - aim.at > 80) aim.vy = aim.vp = 0; if (!d || !look || move || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 6) return;
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera); ray.far = 14;
    const h = ray.intersectObjects(solids(), false)[0]; if (h?.object.userData.door) { const u = h.object.userData.door.userData; if (h.distance < 6) u.to = 1 - u.to; return; } if (mode === 'tp' || !h || !FLOOR.test(h.object.name) || h.face.normal.y < .9) return;
    move = { a: camera.position.clone(), b: h.point.clone().add(V(0, 1.55, 0)), qa: camera.quaternion.clone(), qb: camera.quaternion.clone(), fa: camera.fov, fb: camera.fov, t: calm ? 1 : 0, d: .8 }; mark('view', '');
  });
  canvas.addEventListener('wheel', e => { if (!look) return; e.preventDefault(); fovBase = THREE.MathUtils.clamp(fovBase + e.deltaY * .03, 35, 85); }, { passive: false });
  canvas.addEventListener('keydown', e => { if (look && /^(Arrow|Key[WASD])/.test(e.code)) { keys.add(e.code); e.preventDefault(); } }); addEventListener('keyup', e => keys.delete(e.code)); canvas.addEventListener('blur', () => keys.clear());
  /* おまかせ：場面ごとにゆっくり動き、暗転でつなぐ。a から b へ動く（p は位置、t は見る先） */
  const TOUR = [
    { n: '海側の外観', k: 'day', out: 1, s: 6.5, a: { p: [-10, 4.6, 27], t: [-.2, 2.3, 9] }, b: { p: [-3.5, 3.6, 23], t: [-.2, 2.3, 9] } },
    { n: 'テラスとプール', k: 'day', s: 5.5, f: 72, a: { p: [4.3, 2.25, 9.2], t: [-1.2, 1.1, 13.4] }, b: { p: [3.3, 2.15, 9.5], t: [-2.8, 1.1, 13] } },
    { n: 'リビング', k: 'day', s: 5.5, f: 72, a: { p: [-.9, 2.2, 7.5], t: [3.6, 1.4, 7.2] }, b: { p: [.3, 2.1, 7.4], t: [4, 1.4, 5.6] } },
    { n: 'ダイニング', k: 'day', s: 5.5, f: 70, a: { p: [1.4, 2.15, 7.9], t: [-3, 1.5, 6.4] }, b: { p: [.4, 2.1, 7.7], t: [-3.4, 1.5, 5] } },
    { n: 'キッチン', k: 'day', s: 5, f: 68, a: { p: [.5, 2.2, 4.35], t: [-3.6, 1.6, 4.1] }, b: { p: [-.7, 2.15, 4.3], t: [-3.8, 1.6, 4.1] } },
    { n: '階段', k: 'dusk', s: 5, f: 68, line: 1, a: { p: [4.4, 2.5, 4.25], t: [1.4, 3.6, 4.25] }, b: { p: [1.5, 4.85, 4.25], t: [-1.5, 5, 4.25] } },
    { n: '寝室A', k: 'dusk', s: 5, f: 74, a: { p: [.5, 5.1, 5.15], t: [3.4, 4.6, 6.8] }, b: { p: [.9, 5, 5.4], t: [2.8, 4.65, 7.8] } },
    { n: '寝室B', k: 'dusk', s: 5, f: 74, a: { p: [-.8, 5.1, 7.8], t: [-3.6, 4.3, 6.4] }, b: { p: [-1.2, 5, 7.5], t: [-3.6, 4.3, 5.2] } },
    { n: '夜の焚き火', k: 'night', s: 6, f: 62, a: { p: [-.2, 2.2, 9.5], t: [3.3, .9, 11.9] }, b: { p: [1, 1.9, 10], t: [3.45, .8, 11.85] } },
    { n: '夜の外観', k: 'night', out: 1, s: 6.5, a: { p: [-3, 3.4, 23], t: [-.2, 2.2, 9] }, b: { p: [-8, 5, 25.5], t: [-.2, 2.2, 9] } },
    { n: '空から', k: 'day', out: 1, s: 7, a: { p: [-14, 17, 25], t: [0, 1, 9.5] }, b: { p: [-5, 20, 28], t: [0, 1, 9.5] } }
  ];
  const veil = $('.veil'), at = V(0, 0, 0), at2 = V(0, 0, 0); let tour = null, snap = false;
  function startTour() { setCut('all', false, true); move = null; mark('cut', ''); mark('view', ''); tour = { i: -1, t: 0, s: .35, back: time }; veil.classList.add('on'); root.classList.add('touring'); orbit.enabled = false; mark('tour', 'on'); }
  function endTour() { // 止めた場所から、そのまま自分で操作できる
    if (!tour) return; const c = TOUR[tour.i]; tour = null; veil.classList.remove('on'); root.classList.remove('touring'); mark('tour', '');
    if (look) { e1.setFromQuaternion(camera.quaternion); yaw = aim.y = e1.y; pitch = aim.p = e1.x; aim.vy = aim.vp = 0; } else orbit.enabled = true;
    if (c) fovBase = camera.fov; note.textContent = look ? tr('ドラッグで見まわす。') + tr('床を押すと移動、ドアを押すと開閉') : tr('ドラッグで回転、拡大縮小もできます。寸法は写真からの推定です');
  }
  function tourStep(dt) {
    tour.t += dt; if (tour.t > tour.s - .4 && tour.i < TOUR.length) veil.classList.add('on');
    if (tour.t >= tour.s) {
      if (tour.i + 1 >= TOUR.length) { const b = tour.back; endTour(); if (time !== b) setTime(b); setView('sea', true); return; }
      const c = TOUR[++tour.i]; tour.t = 0; tour.s = c.s; look = !c.out; camera.near = look ? .06 : .3; if (time !== c.k) setTime(c.k); snap = true; veil.classList.remove('on'); note.textContent = tr(c.n) + tr('（画面に触ると止まります）');
    }
    const c = TOUR[tour.i]; if (!c) return; const r = Math.min(1, tour.t / tour.s), u = calm ? .5 : c.line ? r : r + Math.sin(r * 6.28318) * -.06; // ほぼ一定の速さで、始めと終わりだけゆるめる
    camera.position.set(...c.a.p).lerp(tmp.set(...c.b.p), u); at.set(...c.a.t).lerp(at2.set(...c.b.t), u); if (c.out) camera.position.sub(at).multiplyScalar(wide()).add(at); orbit.target.copy(at); camera.lookAt(at); camera.fov = c.f || 45;
  }
  canvas.addEventListener('pointerdown', () => { if (tour) endTour(); }, true);

  /* 見まわし：指の動きをならし、離したあとも少し流れて止まる */
  function turn(dt) {
    if (!down) { aim.y += aim.vy * dt; aim.p = THREE.MathUtils.clamp(aim.p + aim.vp * dt, -1.35, 1.35); const f = Math.exp(-dt * 5); aim.vy *= f; aim.vp *= f; }
    const k = calm ? 1 : 1 - Math.exp(-dt * 24); yaw += (aim.y - yaw) * k; pitch += (aim.p - pitch) * k;
  }
  /* 歩く：fp は自分の目線、tp は後ろから。スティック・ゲームパッド・キーボードで動く */
  const EYE = 1.55, me = person, feet = V(0, 0, 0), stick = $('.stick'), knob = $('.stick i'), push = { x: 0, y: 0 }, go2 = { x: 0, z: 0 }; let mode = null, solid3 = null, eyeY = 0, back = 0, face = 0, padView = false, hand = 0, reach = 2.6, room = 2.6, look3 = 0; // hand：最後に自分で見まわしてからの秒数
  function setWalk(k) {
    endTour();
    if (mode && !move) { mode = k; } else {
      solid3 ??= makeSolid([...['base', 'f1', 'r1', 'f2', 'r2', 'near'].flatMap(g => G[g].children.filter(o => o.isMesh && o.name.includes('|') && !/water|glass$/.test(o.name)).map(mesh => ({ mesh, dy: G[g].position.y }))), ...site.children.filter(o => o.isMesh && !o.isInstancedMesh && o.receiveShadow).map(mesh => ({ mesh, dy: 0 }))]);
      const p = camera.position, y = look && !move ? solid3.floor(p.x, p.y - EYE, p.z) : null, here = y !== null;
      setCut('all', false); mode = k; if (here) feet.set(p.x, y, p.z); else feet.set(0, solid3.floor(0, F1, 11.2) ?? F1, 11.2); eyeY = feet.y;
      const e = feet.clone().add(V(0, EYE, 0)); if (!here) go({ look: 1, p: e.toArray(), t: [0, 1.9, 5], f: 70 }); else fovBase = 70;
      back = 0; face = here ? yaw : 0; mark('view', ''); mark('cut', '');
    }
    stick.hidden = false; mark('walk', k); note.textContent = tr(touch ? 'スティック' : 'スティックか W A S D キー') + tr('で歩く。ドラッグで見まわす。ドアは近づくと開く') + (k === 'tp' ? tr('。カメラは自動で追います') : '');
  }
  function endWalk() { if (!mode) return; mode = null; go2.x = go2.z = 0; me.visible = false; stick.hidden = true; push.x = push.y = 0; knob.style.transform = ''; mark('walk', ''); }
  { let id = null; const at = e => { const r = stick.getBoundingClientRect(), R = r.width / 2 - 20, x = (e.clientX - r.left - r.width / 2) / R, y = (e.clientY - r.top - r.height / 2) / R, l = Math.max(1, Math.hypot(x, y)); push.x = x / l; push.y = y / l; knob.style.transform = `translate(${push.x * R}px,${push.y * R}px)`; };
    stick.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; stick.setPointerCapture(id); at(e); e.preventDefault(); }); stick.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(k, e => { if (e.pointerId !== id) return; id = null; push.x = push.y = 0; knob.style.transform = ''; }); }
  const dead = v => Math.abs(v) < .16 ? 0 : (v - Math.sign(v) * .16) / .84;
  function walk(dt) {
    if (!mode) { if (keys.size) setWalk('fp'); return; }
    const k = c => keys.has(c) ? 1 : 0; let sx = push.x + k('KeyD') - k('KeyA'), sy = push.y + k('KeyS') + k('ArrowDown') - k('KeyW') - k('ArrowUp'); aim.y += (k('ArrowLeft') - k('ArrowRight')) * dt * 1.6;
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p?.connected && p.axes.length >= 2);
    if (pad) { sx += dead(pad.axes[0]); sy += dead(pad.axes[1]); aim.y -= dead(pad.axes[2] || 0) * dt * 2.4; aim.p = THREE.MathUtils.clamp(aim.p - dead(pad.axes[3] || 0) * dt * 1.8, -1.35, 1.35); const b = !!pad.buttons[3]?.pressed; if (b && !padView) setWalk(mode === 'fp' ? 'tp' : 'fp'); padView = b; } // Y / △ で視点を切り替え
    const l = Math.hypot(sx, sy), x0 = feet.x, z0 = feet.z, v = l > .05 ? 2.2 / Math.max(1, l) : 0, c = Math.cos(yaw), s = Math.sin(yaw), ac = 1 - Math.exp(-dt * 9);
    go2.x += ((sx * c + sy * s) * v - go2.x) * ac; go2.z += ((-sx * s + sy * c) * v - go2.z) * ac; // すっと歩き出し、すっと止まる
    if (Math.hypot(go2.x, go2.z) > .03) {
      const dx = go2.x * dt, dz = go2.z * dt; solid3.step(feet, dx, dz);
      const want = Math.atan2(-dx, -dz), diff = Math.atan2(Math.sin(want - face), Math.cos(want - face)); face += diff * Math.min(1, dt * 10);
      for (const d of doors) { d.getWorldPosition(tmp); if (Math.abs(tmp.y - feet.y) < .6 && Math.hypot(tmp.x - feet.x, tmp.z - feet.z) < 1.5) d.userData.to = 1; }
    }
    hand = down || k('ArrowLeft') || k('ArrowRight') || (pad && (dead(pad.axes[2] || 0) || dead(pad.axes[3] || 0))) ? 0 : hand + dt;
    if (mode === 'tp') { // 自動カメラ：進む向きへ回り込み、狭い所では寄って広い所では引く
      const sp = Math.hypot(go2.x, go2.z) / 2.2, climb = dt ? (feet.y - eyeY) : 0;
      if (hand > 1 && sp > .1) { const df = Math.atan2(Math.sin(face - aim.y), Math.cos(face - aim.y)), w = Math.min(1, hand - 1) * sp; if (Math.abs(df) < 2.5) aim.y += Math.sin(df) * w * dt; aim.p += (THREE.MathUtils.clamp(-.14 + climb * 1.6, -.4, .12) - aim.p) * (1 - Math.exp(-dt * 1.5 * w)); }
      if (look3++ % 12 === 0) { const y = feet.y + 1.5, side = [[Math.cos(yaw), -Math.sin(yaw)], [-Math.cos(yaw), Math.sin(yaw)]].map(([x, z]) => Math.min(2, solid3.ray(feet.x, y, feet.z, x, 0, z, 2))), roof = solid3.ray(feet.x, y, feet.z, 0, 1, 0, 6) < 6; room = side[0] + side[1] < 2 ? 1.7 : roof ? 2.4 : 3.8; }
      reach += (room - reach) * (1 - Math.exp(-dt * 1.8));
    }
    eyeY += (feet.y - eyeY) * Math.min(1, dt * 12); const h = eyeY + EYE; camera.position.set(feet.x, h, feet.z);
    if (mode === 'tp') { // 後ろへ引く。壁があれば手前で止める
      const cp = Math.cos(pitch), bx = Math.sin(yaw) * cp, by = -Math.sin(pitch), bz = Math.cos(yaw) * cp, free = Math.min(reach, solid3.ray(feet.x, h, feet.z, bx, by, bz, reach + .2) - .2); back = Math.max(0, back + (free - back) * (1 - Math.exp(-dt * (free < back ? 25 : 4)))); camera.position.set(feet.x + bx * back, h + by * back, feet.z + bz * back);
      me.position.set(feet.x, eyeY, feet.z); me.rotation.y = face; me.visible = back > .75; me.userData.pose(Math.hypot(feet.x - x0, feet.z - z0), dt);
    } else { me.visible = false; back = 0; }
  }

  /* 描画 */
  let composer, ao; const useAO = !touch;
  if (useAO) { composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 })); composer.addPass(new RenderPass(scene, camera)); ao = new GTAOPass(scene, camera, 4, 4); ao.updateGtaoMaterial({ radius: .32, distanceExponent: 1.6, thickness: .25, scale: 1, samples: 12 }); ao.blendIntensity = .8; composer.addPass(ao); composer.addPass(new OutputPass()); }
  /* スマホ：先に建物の奥行きだけを描き、壁や家具に隠れる面の色を計算しない（近づくほど効く）。Apple の GPU は自前で同じことをするので不要 */
  let pre = touch && !/iPhone|iPad|Macintosh/.test(navigator.userAgent); const shells = [], depthM = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false }), shellScene = new THREE.Scene();
  if (touch) for (const g of Object.values(G)) { // 階ごとに1つの形へまとめ、描画の指示を減らす
    const list = g.children.filter(o => o.isMesh && o.name.includes('|') && o.material.isMeshStandardMaterial && !o.material.transparent).map(o => new THREE.BufferGeometry().setAttribute('position', o.geometry.attributes.position)); if (!list.length) continue;
    const o = new THREE.Mesh(mergeGeometries(list, false), depthM); o.matrixAutoUpdate = false; shellScene.add(o); shells.push([o, g]);
  }
  function draw() {
    if (pre) {
      for (const [o, g] of shells) { o.visible = g.visible && !(fade[g.name]?.t > 0); g.updateMatrix(); o.matrix.copy(g.matrix); o.matrixWorldNeedsUpdate = true; }
      const sm = renderer.shadowMap, up = sm.needsUpdate; sm.needsUpdate = false; renderer.render(shellScene, camera); sm.needsUpdate = up; renderer.autoClear = false;
    }
    renderer.render(scene, camera); renderer.autoClear = true;
  }
  let dpr = Math.min(devicePixelRatio || 1, touch ? 1.75 : 2), W = 1, H = 1;
  function size() { const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return; W = w; H = h; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer?.setPixelRatio(dpr); composer?.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  new ResizeObserver(size).observe(root); size();
  let doorN = 0, seen = true, last = 0, slow = 0, n = 0; new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(root);
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, tmp = V(0, 0, 0);
  /* スマホ：60fps に届かなければ解像度を少しずつ下げる。下げても速くならない（省電力などで上限がある）ときは元に戻す */
  const top = dpr, save = () => { try { localStorage.setItem('tsuda3d', JSON.stringify({ dpr, pre })); } catch {} }; let sum = 0, cnt = 0, from = null, capped = 0, good = false, ups = 0, trial = null, tried = false, fps = 0, tuneAt = Infinity; // 読み込み直後のもたつきは数えない
  if (touch) try { const o = JSON.parse(localStorage.getItem('tsuda3d')); if (o) { dpr = Math.min(top, Math.max(1, +o.dpr || top)); pre = !!o.pre; size(); } } catch {} // 前回この端末に合った設定から始める
  function tune(raw) {
    if (raw > .25 || performance.now() < tuneAt) return; sum += raw; if (++cnt < (trial ? 32 : 16)) return; const avg = sum / cnt; sum = cnt = 0; good = avg < .0185; fps = 1 / avg;
    if (trial) { if (avg > trial * .95) pre = !pre; trial = null; save(); return; } // 奥行きの先描きは、効く端末でだけ使う
    if (avg < .0215 || avg < capped * 1.3) { from = null; return; }
    if (!tried) { tried = true; trial = avg; pre = !pre; return; }
    if (dpr > 1) { from ??= { dpr, avg }; dpr = Math.max(1, Math.min(dpr - .25, Math.round(dpr * Math.sqrt(.0165 / avg) * 4) / 4)); size(); save(); }
    else if (from) { if (avg > from.avg * .93) { dpr = from.dpr; capped = avg; size(); save(); } from = null; }
  }
  /* 重い場面で下げた解像度は、余裕が戻ったら手を止めたときに1段ずつ戻す */
  function recover() { if (good && dpr < top && ups < 6) { ups++; dpr = Math.min(top, dpr + .25); size(); save(); } good = false; }
  /* スマホ：止まっている間は水面だけなので 30fps に落とし、発熱による速度低下を防ぐ */
  let busy = 0, wasBusy = false; const cp0 = V(0, 0, 0), cq0 = new THREE.Quaternion();
  const active = now => { if (tour || down || move || keys.size || cp0.distanceToSquared(camera.position) > 1e-8 || 1 - Math.abs(cq0.dot(camera.quaternion)) > 1e-9 || Object.values(fade).some(f => f.t !== f.to) || doors.some(d => d.userData.t !== d.userData.to)) busy = now; cp0.copy(camera.position); cq0.copy(camera.quaternion); return now - busy < 1000; };
  root.addEventListener('pointerdown', () => { busy = performance.now(); }); canvas.addEventListener('pointermove', () => { busy = performance.now(); });
  if (/[?&]stats/.test(location.search)) { const el = document.createElement('p'), g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); el.className = 'stats'; root.append(el); setInterval(() => { el.textContent = `${fps.toFixed(0)}fps ×${dpr} 先描き${pre ? 'あり' : 'なし'} ${x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''}`; }, 500); } // ?stats で動作の速さを表示
  function frame(now) {
    requestAnimationFrame(frame); if (!seen || document.hidden) { last = now; wasBusy = false; return; }
    if (touch) { const b = active(now); if (!b && !wasBusy && now - last < 30) return; if (b && wasBusy) tune((now - last) / 1000); if (!b && wasBusy) recover(); wasBusy = b; }
    const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now;
    // 重い端末では解像度を下げる
    if (!touch && n++ > 20) { slow = raw > .036 ? slow + 1 : Math.max(0, slow - .5); if (slow > 45 && dpr > 1) { dpr = Math.max(1, dpr - .5); slow = 0; size(); } else if (slow > 90 && ao?.enabled) { ao.enabled = false; slow = 0; } }
    if (!calm) { const t = now / 1000; caus.uniforms.t.value = t; M.water.normalMap.offset.set(t * .018, t * .012); M.sea.normalMap.offset.set(t * .006, -t * .012); if (fireL.intensity) fireL.intensity = fireL.userData.i * TIMES[time].lamp * (.85 + .15 * Math.sin(t * 9) * Math.sin(t * 5.3)); }
    for (const k in fade) { const f = fade[k]; if (f.t === f.to) continue; f.t = THREE.MathUtils.clamp(f.t + Math.sign(f.to - f.t) * dt / .7, 0, 1); const u = ease(f.t); G[k].visible = f.t < 1; if (k !== 'near') G[k].position.y = u * 2.2; f.mats.forEach(m => { const tr = f.t > 0 || m.userData.tr; m.transparent = tr; m.opacity = m.userData.o * (1 - u); }); if (f.t === f.to) renderer.shadowMap.needsUpdate = true; }
    for (const d of doors) { const u = d.userData; if (u.t === u.to) continue; u.t = calm ? u.to : THREE.MathUtils.clamp(u.t + Math.sign(u.to - u.t) * dt / .6, 0, 1); d.rotation.y = u.shut + (u.open - u.shut) * ease(u.t); if (!touch || u.t === u.to || doorN++ % 3 === 0) renderer.shadowMap.needsUpdate = true; }
    if (!look && !move && tour?.i !== -1 && cutNow === 'all') { const q = camera.position, o = orbit.target; fade.near.to = Math.abs(q.x - o.x) / q.distanceTo(o) > .64 ? 1 : 0; } // 横から見るときは隣の棟をどける
    if (tour) tourStep(dt); else if (move) { move.t = Math.min(1, move.t + dt / move.d); const u = ease(move.t); camera.position.lerpVectors(move.a, move.b, u); camera.quaternion.slerpQuaternions(move.qa, move.qb, u); camera.fov = move.fa + (move.fb - move.fa) * u; if (move.t === 1) { if (look) { e1.setFromQuaternion(camera.quaternion); yaw = aim.y = e1.y; pitch = aim.p = e1.x; aim.vy = aim.vp = 0; if (mode) { feet.copy(camera.position); feet.y -= EYE; feet.y = solid3.floor(feet.x, feet.y, feet.z) ?? feet.y; eyeY = camera.position.y - EYE; } } else { orbit.target.copy(move.tgt); orbit.enabled = true; } move = null; } }
    else if (look) { turn(dt); walk(dt); camera.quaternion.setFromEuler(e1.set(pitch, yaw, 0)); camera.fov += (fovBase - camera.fov) * .2; } else { orbit.dampingFactor = 1 - Math.exp(-dt * 5); orbit.update(); if (camera.position.y < .5) camera.position.y = .5; }
    { const c = camera.position, inside = look && Math.abs(c.x) < 4.85 && c.z > .9 && c.z < 8.35, T = TIMES[time], want = T.exp * (inside && time === 'day' ? 1.42 : 1); renderer.toneMappingExposure += (want - renderer.toneMappingExposure) * (calm || snap ? 1 : .06); snap = false; } // 目が慣れるように明るさを合わせる
    camera.updateProjectionMatrix(); sky.position.copy(camera.position);
    if (composer) composer.render(); else draw();
    const w = W, h = H; for (const t of tags) { tmp.copy(t.p).project(camera); t.el.style.transform = `translate(${(tmp.x + 1) / 2 * w}px,${(1 - tmp.y) / 2 * h}px) translate(-50%,-50%)`; t.el.style.opacity = !move && tmp.z < 1 ? 1 : 0; }
  }
  setTime('day'); const h0 = location.hash.slice(1); if (VIEWS[h0]) setView(h0, true); else if (CUTCAM[h0]) setCut(h0, true, true); else { camera.position.set(-15, 15, 44); camera.lookAt(0, 1, 9); setView('sea'); }
  const begin = () => requestAnimationFrame(t => { last = busy = t; tuneAt = t + 2000; frame(t); setTimeout(() => msg.classList.add('off'), 120); });
  // スマホ：シェーダー・模様・形を先に全部送り、動き出してからの引っかかりをなくす
  if (touch) {
    Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 6000))]).catch(() => {}).then(() => {
      const undo = []; scene.traverse(o => { undo.push([o, o.visible, o.frustumCulled]); if (!o.isLight) o.visible = true; o.frustumCulled = false; });
      draw(); for (const [o, v, f] of undo) { o.visible = v; o.frustumCulled = f; } renderer.shadowMap.needsUpdate = true;
    }).catch(console.error).then(begin);
  } else begin();
  for (const o of [...Object.values(G).flatMap(g => g.children.filter(o => o.isMesh && o.name.includes('|'))), ...site.children]) { o.updateMatrix(); o.matrixAutoUpdate = false; }
  window.tsuda3d = { startTour, TOUR, setWalk, draw, setTime, setCut, setView, go, renderer, scene, groups: G, THREE };
}
setTimeout(() => { try { start(); } catch (err) { console.error(err); msg.textContent = tr('この端末では3Dを表示できませんでした。別のブラウザでお試しください。'); } }, 30);
