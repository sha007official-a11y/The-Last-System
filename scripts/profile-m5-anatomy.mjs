import fs from 'fs';
import path from 'path';
import * as THREE from 'three';

const MODELS = [
  { id: 'goblin_raider', file: 'assets-source/mission5-raw/ultra_realistic_goblin.glb' },
  { id: 'orc_ravager', file: 'assets-source/mission5-raw/monster_orc.glb' },
  { id: 'crimson_hornlord', file: 'assets-source/mission5-raw/razghul__the_crimson_hornlord.glb' },
  { id: 'bloodhorn_tyrant', file: 'assets-source/mission5-raw/krovath__the_bloodhorn_tyrant.glb' },
  { id: 'ember_king', file: 'assets-source/mission5-raw/demon_lord__ember-cracked_corrupted_armor.glb' },
];

function parseGlbVertices(filePath) {
  const buf = fs.readFileSync(filePath);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const binOff = 20 + jsonLen + 8;
  const bin = buf.slice(binOff);

  const getAccessorVec3 = (accIdx) => {
    const acc = json.accessors[accIdx];
    const bv = json.bufferViews[acc.bufferView];
    const stride = bv.byteStride || 12;
    const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const out = new Float32Array(acc.count * 3);
    for (let i = 0; i < acc.count; i++) {
      const o = base + i * stride;
      out[i * 3] = bin.readFloatLE(o);
      out[i * 3 + 1] = bin.readFloatLE(o + 4);
      out[i * 3 + 2] = bin.readFloatLE(o + 8);
    }
    return out;
  };

  // Build world matrices per node
  const nodes = json.nodes || [];
  const parents = new Array(nodes.length).fill(-1);
  nodes.forEach((n, idx) => (n.children || []).forEach((c) => (parents[c] = idx)));

  const localMat = (n) => {
    const m = new THREE.Matrix4();
    if (n.matrix) {
      m.fromArray(n.matrix);
      return m;
    }
    const t = new THREE.Vector3(...(n.translation || [0, 0, 0]));
    const r = new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1]));
    const s = new THREE.Vector3(...(n.scale || [1, 1, 1]));
    return m.compose(t, r, s);
  };
  const worldMat = (idx) => {
    const chain = [];
    let cur = idx;
    while (cur >= 0) {
      chain.push(localMat(nodes[cur]));
      cur = parents[cur];
    }
    const res = new THREE.Matrix4();
    for (let i = chain.length - 1; i >= 0; i--) res.multiply(chain[i]);
    return res;
  };

  const pts = [];
  const v = new THREE.Vector3();
  nodes.forEach((n, idx) => {
    if (n.mesh == null) return;
    const wm = worldMat(idx);
    const mesh = json.meshes[n.mesh];
    for (const pr of mesh.primitives || []) {
      const pos = getAccessorVec3(pr.attributes.POSITION);
      const step = pos.length > 300000 ? 4 : 1;
      for (let i = 0; i < pos.length / 3; i += step) {
        v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(wm);
        pts.push([v.x, v.y, v.z]);
      }
    }
  });
  return pts;
}

for (const m of MODELS) {
  const pts = parseGlbVertices(path.resolve('c:/Code Warriors', m.file));
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const [x, y, z] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const h = maxY - minY;
  const s = 2.0 / h;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const norm = pts.map(([x, y, z]) => [(x - cx) * s, (y - minY) * s, (z - cz) * s]);

  console.log(`\n=== ${m.id} (sampled=${norm.length}) ===`);
  for (let b = 0; b < 20; b++) {
    const y0 = b * 0.1, y1 = y0 + 0.1;
    let lx0 = 1e9, lx1 = -1e9, gapCount = 0, cnt = 0, lz0 = 1e9, lz1 = -1e9;
    let armMinAbsX = 1e9, torsoMaxAbsX = 0;
    const xBins = new Array(24).fill(0);
    for (const [x, y, z] of norm) {
      if (y < y0 || y >= y1) continue;
      cnt++;
      if (x < lx0) lx0 = x; if (x > lx1) lx1 = x;
      if (z < lz0) lz0 = z; if (z > lz1) lz1 = z;
      if (Math.abs(x) < 0.04) gapCount++;
      const bi = Math.max(0, Math.min(23, Math.floor(((x + 0.9) / 1.8) * 24)));
      xBins[bi]++;
    }
    const bar = xBins.map((c) => (c > cnt * 0.01 ? '#' : '.')).join('');
    console.log(
      `y[${y0.toFixed(1)}..${y1.toFixed(1)}] x[${lx0.toFixed(2)},${lx1.toFixed(2)}] z[${lz0.toFixed(2)},${lz1.toFixed(2)}] ctrGap=${gapCount} ${bar}`
    );
  }
}
