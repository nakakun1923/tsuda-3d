/* ===== 歩く：当たり判定と人の形 ===== */
// 家と地面の三角形を 0.5m ごとのマスに分けておき、近くの面だけを調べる（スマホでも軽い）
export function makeSolid(meshes, { x0 = -45, x1 = 45, z0 = -15, z1 = 68, s = .5 } = {}) {
  const W = Math.ceil((x1 - x0) / s), H = Math.ceil((z1 - z0) / s), cells = new Map(), tri = [], cx = x => Math.floor((x - x0) / s), cz = z => Math.floor((z - z0) / s), v = new THREE.Vector3();
  for (const { mesh, dy } of meshes) {
    const p = mesh.geometry.attributes.position, ix = mesh.geometry.index, n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i += 3) {
      const q = []; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j).applyMatrix4(mesh.matrixWorld); q.push(v.x, v.y - dy, v.z); }
      const a = Math.max(0, cx(Math.min(q[0], q[3], q[6]))), b = Math.min(W - 1, cx(Math.max(q[0], q[3], q[6]))), c = Math.max(0, cz(Math.min(q[2], q[5], q[8]))), d = Math.min(H - 1, cz(Math.max(q[2], q[5], q[8])));
      if (a > b || c > d) continue; const id = tri.length / 9; tri.push(...q);
      for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) { const k = z * W + x, l = cells.get(k); if (l) l.push(id); else cells.set(k, [id]); }
    }
  }
  const T = new Float32Array(tri);
  // 線分 o + d*t（0〜len）が最初に当たる距離。up なら上を向いた面だけ
  function ray(ox, oy, oz, dx, dy, dz, len, up) {
    let best = Infinity; const done = new Set(), steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) * len / (s * .5)));
    for (let k = 0; k <= steps; k++) {
      const t = len * k / steps, x = cx(ox + dx * t), z = cz(oz + dz * t); if (x < 0 || z < 0 || x >= W || z >= H) continue; const key = z * W + x; if (done.has(key)) continue; done.add(key);
      for (const id of cells.get(key) || []) {
        const i = id * 9, ax = T[i], ay = T[i + 1], az = T[i + 2], ex = T[i + 3] - ax, ey = T[i + 4] - ay, ez = T[i + 5] - az, fx = T[i + 6] - ax, fy = T[i + 7] - ay, fz = T[i + 8] - az;
        if (up) { const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx; if (ny < .5 * Math.hypot(nx, ny, nz)) continue; }
        const px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-10) continue;
        const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
        const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, w = (dx * qx + dy * qy + dz * qz) / det; if (w < 0 || u + w > 1) continue;
        const r = (fx * qx + fy * qy + fz * qz) / det; if (r >= 0 && r <= len && r < best) best = r;
      }
    }
    return best;
  }
  const STEP = .57, floor = (x, y, z) => { const r = ray(x, y + STEP, z, 0, -1, 0, STEP + .8, true); return r === Infinity ? null : y + STEP - r; };
  const wall = (x, y, z, dx, dz, len) => ray(x, y + .6, z, dx, 0, dz, len) < Infinity || ray(x, y + 1.5, z, dx, 0, dz, len) < Infinity;
  // 縦横を別々に進めるので、壁に当たると沿ってすべる
  function step(f, dx, dz) {
    for (const [mx, mz] of [[dx, 0], [0, dz]]) { const l = Math.abs(mx + mz); if (l < 1e-5 || wall(f.x, f.y, f.z, Math.sign(mx), Math.sign(mz), l + .28)) continue; const y = floor(f.x + mx, f.y, f.z + mz); if (y === null || y < -1.95) continue; f.set(f.x + mx, y, f.z + mz); }
  }
  return { ray, floor, step };
}

export function makePerson() {
  const g = new THREE.Group(), mat = (color, roughness = .85) => new THREE.MeshStandardMaterial({ color, roughness }), skin = mat(0xd9a986, .7), shirt = mat(0xf2efe8), pants = mat(0x2f4a6b), hair = mat(0x2a211d), sole = mat(0xb98146);
  const add = (geo, m, x, y, z, to = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); to.add(o); return o; };
  const torso = add(new THREE.CapsuleGeometry(.17, .3, 6, 16), shirt, 0, 1.12, 0); torso.scale.z = .72;
  const hip = add(new THREE.CapsuleGeometry(.155, .08, 6, 16), pants, 0, .86, 0); hip.scale.z = .75;
  add(new THREE.CylinderGeometry(.05, .055, .1, 12), skin, 0, 1.43, 0); add(new THREE.SphereGeometry(.115, 20, 16), skin, 0, 1.56, 0).scale.set(.92, 1.1, 1);
  add(new THREE.SphereGeometry(.125, 20, 14, 0, 6.2832, 0, 1.75), hair, 0, 1.585, .015).scale.set(.95, 1.02, 1.02);
  const limb = (x, y, parts) => { const p = new THREE.Group(); p.position.set(x, y, 0); for (const [geo, m, py, pz = 0] of parts) add(geo, m, 0, py, pz, p); g.add(p); return p; };
  const leg = x => limb(x, .84, [[new THREE.CapsuleGeometry(.075, .3, 4, 12), pants, -.2], [new THREE.CapsuleGeometry(.05, .32, 4, 12), skin, -.58], [new THREE.BoxGeometry(.09, .05, .24), sole, -.81, -.04]]);
  const arm = x => { const a = limb(x, 1.33, [[new THREE.CapsuleGeometry(.052, .16, 4, 12), shirt, -.1], [new THREE.CapsuleGeometry(.038, .34, 4, 12), skin, -.34]]); a.rotation.z = x > 0 ? .1 : -.1; return a; };
  const L = [leg(-.085), leg(.085)], A = [arm(-.21), arm(.21)];
  const sh = new THREE.Mesh(new THREE.CircleGeometry(.36, 28).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 p;void main(){p=position.xz/.36;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 p;void main(){gl_FragColor=vec4(0.,0.,0.,.42*pow(max(0.,1.-dot(p,p)),1.5));}' })); sh.position.y = .015; sh.renderOrder = 1.5; g.add(sh);
  let ph = 0, amp = 0;
  g.userData.pose = (dist, dt) => { ph += dist * 4.4; amp += ((dist > 1e-4 ? .55 : 0) - amp) * Math.min(1, dt * 10); const a = Math.sin(ph) * amp; L[0].rotation.x = a; L[1].rotation.x = -a; A[0].rotation.x = -a * .8; A[1].rotation.x = a * .8; };
  g.visible = false; return g; // 前は -z
}
