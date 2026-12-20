import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import * as THREE from 'three';
import { MeshoptSimplifier } from '../node_modules/three/examples/jsm/libs/meshopt_simplifier.module.js';

await MeshoptSimplifier.ready;

const ROOT_DIR = 'c:/Code Warriors';
const OUT_DIR = path.join(ROOT_DIR, 'public/assets/monsters/mission5');
const TMP_TEX_DIR = path.join(ROOT_DIR, '.cache-m5-tex');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_TEX_DIR, { recursive: true });

const TARGETS = [
  {
    id: 'goblin_raider',
    src: 'assets-source/mission5-raw/ultra_realistic_goblin.glb',
    outFile: 'Goblin_Raider.glb',
    targetTris: 14000,
    albedoSize: 512,
    extraTexSize: 512,
    isBoss: false,
    hasCape: false,
    armMinY: 0.36,
    torsoHalfW: 0.25,
    emissiveBoost: 0.0,
    minAmbientColor: [0.03, 0.04, 0.03],
  },
  {
    id: 'orc_ravager',
    src: 'assets-source/mission5-raw/monster_orc.glb',
    outFile: 'Orc_Ravager.glb',
    targetTris: 19822, // Already 19.8k tris — weld & preserve full crisp silhouette
    albedoSize: 512,
    extraTexSize: 512,
    isBoss: false,
    hasCape: false,
    armMinY: 0.50,
    torsoHalfW: 0.27,
    emissiveBoost: 0.0,
    minAmbientColor: [0.03, 0.03, 0.03],
  },
  {
    id: 'crimson_hornlord',
    src: 'assets-source/mission5-raw/razghul__the_crimson_hornlord.glb',
    outFile: 'Crimson_Hornlord.glb',
    targetTris: 18000,
    albedoSize: 512,
    extraTexSize: 512,
    isBoss: false,
    hasCape: false,
    armMinY: 0.56,
    torsoHalfW: 0.33,
    emissiveBoost: 0.45,
    minAmbientColor: [0.05, 0.02, 0.02],
  },
  {
    id: 'bloodhorn_tyrant',
    src: 'assets-source/mission5-raw/krovath__the_bloodhorn_tyrant.glb',
    outFile: 'Bloodhorn_Tyrant.glb',
    targetTris: 20000,
    albedoSize: 512,
    extraTexSize: 512,
    isBoss: true,
    hasCape: false,
    armMinY: 0.58,
    torsoHalfW: 0.30,
    emissiveBoost: 0.35,
    minAmbientColor: [0.08, 0.035, 0.04],
  },
  {
    id: 'ember_king',
    src: 'assets-source/mission5-raw/demon_lord__ember-cracked_corrupted_armor.glb',
    outFile: 'Ember_Demon_King.glb',
    targetTris: 26000,
    albedoSize: 1024,
    extraTexSize: 512,
    isBoss: true,
    hasCape: true,
    armMinY: 0.55,
    torsoHalfW: 0.28,
    emissiveBoost: 0.65,
    minAmbientColor: [0.09, 0.045, 0.035],
  },
];

function readGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  const binOff = 20 + jsonLen + 8;
  const bin = buf.slice(binOff);
  return { json, bin };
}

function readAccessor(json, bin, accIdx) {
  const acc = json.accessors[accIdx];
  const bv = json.bufferViews[acc.bufferView];
  const typeCount = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  const compSize = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[acc.componentType];
  const stride = bv.byteStride || typeCount * compSize;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const total = acc.count * typeCount;
  const out = acc.componentType === 5126 ? new Float32Array(total) : new Uint32Array(total);
  for (let i = 0; i < acc.count; i++) {
    const o = base + i * stride;
    for (let c = 0; c < typeCount; c++) {
      const eo = o + c * compSize;
      if (acc.componentType === 5126) out[i * typeCount + c] = bin.readFloatLE(eo);
      else if (acc.componentType === 5125) out[i * typeCount + c] = bin.readUInt32LE(eo);
      else if (acc.componentType === 5123) out[i * typeCount + c] = bin.readUInt16LE(eo);
      else if (acc.componentType === 5121) out[i * typeCount + c] = bin.readUInt8(eo);
    }
  }
  return { data: out, count: acc.count, typeCount };
}

function extractGlbData(filePath) {
  const { json, bin } = readGlb(filePath);
  const nodes = json.nodes || [];
  const parents = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => (n.children || []).forEach((c) => (parents[c] = i)));

  const localMat = (n) => {
    const m = new THREE.Matrix4();
    if (n.matrix) return m.fromArray(n.matrix);
    return m.compose(
      new THREE.Vector3(...(n.translation || [0, 0, 0])),
      new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])),
      new THREE.Vector3(...(n.scale || [1, 1, 1]))
    );
  };
  const worldMat = (idx) => {
    const chain = [];
    for (let c = idx; c >= 0; c = parents[c]) chain.push(localMat(nodes[c]));
    const res = new THREE.Matrix4();
    for (let i = chain.length - 1; i >= 0; i--) res.multiply(chain[i]);
    return res;
  };

  const rawPos = [];
  const rawNorm = [];
  const rawUv = [];
  const rawIdx = [];
  let vertBase = 0;

  const pV = new THREE.Vector3();
  const nV = new THREE.Vector3();
  const normalMat = new THREE.Matrix3();

  nodes.forEach((n, idx) => {
    if (n.mesh == null) return;
    const wm = worldMat(idx);
    const det = wm.determinant();
    normalMat.getNormalMatrix(wm);
    const mesh = json.meshes[n.mesh];
    for (const pr of mesh.primitives || []) {
      const pos = readAccessor(json, bin, pr.attributes.POSITION);
      const norm = pr.attributes.NORMAL != null ? readAccessor(json, bin, pr.attributes.NORMAL) : null;
      const uv = pr.attributes.TEXCOORD_0 != null ? readAccessor(json, bin, pr.attributes.TEXCOORD_0) : null;
      const ind = pr.indices != null ? readAccessor(json, bin, pr.indices) : null;

      for (let i = 0; i < pos.count; i++) {
        pV.set(pos.data[i * 3], pos.data[i * 3 + 1], pos.data[i * 3 + 2]).applyMatrix4(wm);
        rawPos.push(pV.x, pV.y, pV.z);
        if (norm) {
          nV.set(norm.data[i * 3], norm.data[i * 3 + 1], norm.data[i * 3 + 2]).applyMatrix3(normalMat).normalize();
          rawNorm.push(nV.x, nV.y, nV.z);
        } else {
          rawNorm.push(0, 1, 0);
        }
        if (uv) rawUv.push(uv.data[i * 2], uv.data[i * 2 + 1]);
        else rawUv.push(0, 0);
      }

      if (ind) {
        for (let i = 0; i < ind.count; i += 3) {
          if (det < 0) rawIdx.push(vertBase + ind.data[i], vertBase + ind.data[i + 2], vertBase + ind.data[i + 1]);
          else rawIdx.push(vertBase + ind.data[i], vertBase + ind.data[i + 1], vertBase + ind.data[i + 2]);
        }
      } else {
        for (let i = 0; i < pos.count; i += 3) {
          if (det < 0) rawIdx.push(vertBase + i, vertBase + i + 2, vertBase + i + 1);
          else rawIdx.push(vertBase + i, vertBase + i + 1, vertBase + i + 2);
        }
      }
      vertBase += pos.count;
    }
  });

  const mat = (json.materials && json.materials[0]) || {};
  const pbr = mat.pbrMetallicRoughness || {};
  const extractImg = (texInfo) => {
    if (!texInfo) return null;
    const tex = json.textures?.[texInfo.index];
    if (!tex || tex.source == null) return null;
    const img = json.images?.[tex.source];
    if (!img || img.bufferView == null) return null;
    const bv = json.bufferViews[img.bufferView];
    return {
      mime: img.mimeType || 'image/png',
      data: bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength),
    };
  };

  return {
    positions: new Float32Array(rawPos),
    normals: new Float32Array(rawNorm),
    uvs: new Float32Array(rawUv),
    indices: new Uint32Array(rawIdx),
    textures: {
      baseColor: extractImg(pbr.baseColorTexture),
      normal: extractImg(mat.normalTexture),
      metallicRoughness: extractImg(pbr.metallicRoughnessTexture),
      emissive: extractImg(mat.emissiveTexture),
    },
    pbrFactors: {
      baseColorFactor: pbr.baseColorFactor || [1, 1, 1, 1],
      metallicFactor: pbr.metallicFactor ?? 0.25,
      roughnessFactor: pbr.roughnessFactor ?? 0.72,
      emissiveFactor: mat.emissiveFactor || [0, 0, 0],
    },
  };
}

function normalizeGeometry(positions) {
  const n = positions.length / 3;
  let minY = 1e9, maxY = -1e9;
  for (let i = 0; i < n; i++) {
    const y = positions[i * 3 + 1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const scale = 2.0 / Math.max(maxY - minY, 0.001);
  for (let i = 0; i < n; i++) {
    positions[i * 3] *= scale;
    positions[i * 3 + 1] = (positions[i * 3 + 1] - minY) * scale;
    positions[i * 3 + 2] *= scale;
  }

  let sumX = 0, cntX = 0;
  let sumZ = 0, cntZ = 0;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    if (y >= 0.04 && y <= 1.85) {
      sumX += x;
      cntX++;
    }
    if (y <= 0.14 || (y >= 1.72 && y <= 1.92)) {
      sumZ += z;
      cntZ++;
    }
  }
  const cx = cntX ? sumX / cntX : 0;
  const cz = cntZ ? sumZ / cntZ : 0;
  for (let i = 0; i < n; i++) {
    positions[i * 3] -= cx;
    positions[i * 3 + 2] -= cz;
  }
  return { scale, cx, cz };
}

// Weld exact / sub-mm split chunk borders cleanly (preserving UV seams & facing hemispheres!)
function weldChunkVertices(positions, normals, uvs, indices) {
  const vCount = positions.length / 3;
  const hashMap = new Map();
  const remap = new Int32Array(vCount);
  const outPos = [];
  const outNorm = [];
  const outUv = [];

  for (let i = 0; i < vCount; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const u = uvs[i * 2], v = uvs[i * 2 + 1];
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    // 0.2mm spatial + 0.015 UV bucket welds split Sketchfab chunks into 1 manifold mesh cleanly!
    const key = `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}|${Math.round(u * 64)},${Math.round(v * 64)}`;
    let ni = hashMap.get(key);
    if (ni === undefined) {
      ni = outPos.length / 3;
      hashMap.set(key, ni);
      outPos.push(x, y, z);
      const nl = Math.hypot(nx, ny, nz) || 1;
      outNorm.push(nx / nl, ny / nl, nz / nl);
      outUv.push(u, v);
    }
    remap[i] = ni;
  }

  const outIdx = [];
  for (let t = 0; t < indices.length; t += 3) {
    const a = remap[indices[t]];
    const b = remap[indices[t + 1]];
    const c = remap[indices[t + 2]];
    if (a === b || b === c || c === a) continue;
    outIdx.push(a, b, c);
  }

  return {
    positions: new Float32Array(outPos),
    normals: new Float32Array(outNorm),
    uvs: new Float32Array(outUv),
    indices: new Uint32Array(outIdx),
  };
}

// High-quality edge-collapse decimation via WebAssembly MeshoptSimplifier (zeux/meshoptimizer)
function meshoptDecimate(positions, normals, uvs, indices, targetTris) {
  const welded = weldChunkVertices(positions, normals, uvs, indices);
  const currentTris = welded.indices.length / 3;
  if (currentTris <= targetTris * 1.05) {
    return {
      positions: welded.positions,
      normals: welded.normals,
      uvs: welded.uvs,
      indices: welded.indices,
      triCount: currentTris,
    };
  }

  const vCount = welded.positions.length / 3;
  const targetIndexCount = Math.max(300, Math.floor(targetTris) * 3);
  const vertexAttributes = new Float32Array(vCount * 5);
  for (let i = 0; i < vCount; i++) {
    vertexAttributes[i * 5 + 0] = welded.normals[i * 3 + 0];
    vertexAttributes[i * 5 + 1] = welded.normals[i * 3 + 1];
    vertexAttributes[i * 5 + 2] = welded.normals[i * 3 + 2];
    vertexAttributes[i * 5 + 3] = welded.uvs[i * 2 + 0];
    vertexAttributes[i * 5 + 4] = welded.uvs[i * 2 + 1];
  }
  const attrWeights = [0.25, 0.25, 0.25, 0.65, 0.65];

  let [simIndices] = MeshoptSimplifier.simplifyWithAttributes(
    welded.indices,
    welded.positions,
    3,
    vertexAttributes,
    5,
    attrWeights,
    null,
    targetIndexCount,
    1.0
  );
  // Second pass without rigid seam locking if many UV islands capped decimation
  if (simIndices.length > targetIndexCount * 1.25) {
    [simIndices] = MeshoptSimplifier.simplify(
      simIndices,
      welded.positions,
      3,
      targetIndexCount,
      1.0,
      ['LockBorder']
    );
    if (simIndices.length > targetIndexCount * 1.25) {
      [simIndices] = MeshoptSimplifier.simplify(
        simIndices,
        welded.positions,
        3,
        targetIndexCount,
        10.0
      );
    }
  }

  const [remap, unique] = MeshoptSimplifier.compactMesh(simIndices);
  const outPos = new Float32Array(unique * 3);
  const outNorm = new Float32Array(unique * 3);
  const outUv = new Float32Array(unique * 2);

  for (let i = 0; i < remap.length; i++) {
    const t = remap[i];
    if (t === 0xffffffff) continue;
    outPos[t * 3 + 0] = welded.positions[i * 3 + 0];
    outPos[t * 3 + 1] = welded.positions[i * 3 + 1];
    outPos[t * 3 + 2] = welded.positions[i * 3 + 2];
    outNorm[t * 3 + 0] = welded.normals[i * 3 + 0];
    outNorm[t * 3 + 1] = welded.normals[i * 3 + 1];
    outNorm[t * 3 + 2] = welded.normals[i * 3 + 2];
    outUv[t * 2 + 0] = welded.uvs[i * 2 + 0];
    outUv[t * 2 + 1] = welded.uvs[i * 2 + 1];
  }

  return {
    positions: outPos,
    normals: outNorm,
    uvs: outUv,
    indices: simIndices,
    triCount: simIndices.length / 3,
  };
}

function resizeTexturesBatch(jobSpecs) {
  const jobs = [];
  for (const j of jobSpecs) {
    if (!j.buf) continue;
    const ext = j.mime.includes('png') ? 'png' : 'jpg';
    const srcPath = path.join(TMP_TEX_DIR, `${j.key}_in.${ext}`);
    const dstPath = path.join(TMP_TEX_DIR, `${j.key}_out.jpg`);
    fs.writeFileSync(srcPath, j.buf);
    jobs.push({ srcPath, dstPath, size: j.size, key: j.key });
  }
  if (!jobs.length) return {};

  const psScript = [
    'Add-Type -AssemblyName System.Drawing;',
    ...jobs.map((j) => {
      return `
$img = [System.Drawing.Image]::FromFile('${j.srcPath.replace(/\\/g, '\\\\')}');
$w = [Math]::Min($img.Width, ${j.size});
$h = [Math]::Min($img.Height, ${j.size});
$bmp = New-Object System.Drawing.Bitmap($w, $h);
$g = [System.Drawing.Graphics]::FromImage($bmp);
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic;
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality;
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality;
$g.DrawImage($img, 0, 0, $w, $h);
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' };
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1);
$ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]86);
$bmp.Save('${j.dstPath.replace(/\\/g, '\\\\')}', $enc, $ep);
$g.Dispose(); $bmp.Dispose(); $img.Dispose();
`;
    }),
  ].join('\n');

  const psFile = path.join(TMP_TEX_DIR, 'resize.ps1');
  fs.writeFileSync(psFile, psScript);
  execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${psFile}"`, { stdio: 'inherit' });

  const out = {};
  for (const j of jobs) {
    out[j.key] = { mime: 'image/jpeg', data: fs.readFileSync(j.dstPath) };
  }
  return out;
}

// Measure FULL 3D joint positions (X, Y, Z) so shoulder/elbow pivots sit directly inside the actual mesh!
function measureJointLandmarks(positions, target) {
  const n = positions.length / 3;
  const hasCape = target.hasCape;

  let crotchY = 0.84;
  for (let y = 0.62; y <= 1.05; y += 0.025) {
    let ctr = 0, tot = 0;
    for (let i = 0; i < n; i++) {
      const py = positions[i * 3 + 1];
      if (Math.abs(py - y) < 0.025) {
        const px = positions[i * 3], pz = positions[i * 3 + 2];
        if (Math.abs(px) < 0.25 && (!hasCape || pz > -0.15)) {
          tot++;
          if (Math.abs(px) < 0.04) ctr++;
        }
      }
    }
    if (tot > 15 && ctr / tot > 0.10) {
      crotchY = y;
      break;
    }
  }
  const hipY = Math.min(1.06, Math.max(0.84, crotchY + 0.07));
  const kneeY = hipY * 0.52;
  const ankleY = 0.08;

  let lFootX = 0, lFootZ = 0, lFootCnt = 0;
  let hipZSum = 0, hipZCnt = 0;
  for (let i = 0; i < n; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    if (py >= 0.04 && py <= 0.16 && px > 0.04 && px < 0.32 && (!hasCape || pz > -0.18)) {
      lFootX += px; lFootZ += pz; lFootCnt++;
    }
    if (Math.abs(py - hipY) < 0.06 && Math.abs(px) < 0.25 && (!hasCape || pz > -0.18)) {
      hipZSum += pz; hipZCnt++;
    }
  }
  const footX = lFootCnt ? Math.max(0.11, Math.min(0.24, lFootX / lFootCnt)) : 0.16;
  const footZ = lFootCnt ? lFootZ / lFootCnt : 0;
  const hipX = footX * 0.84;
  const hipZ = hipZCnt ? hipZSum / hipZCnt : 0;

  let neckY = 1.56;
  let minSpan = 999;
  for (let y = 1.44; y <= 1.68; y += 0.02) {
    let innerWidth = 0, cnt = 0;
    for (let i = 0; i < n; i++) {
      const py = positions[i * 3 + 1], pz = positions[i * 3 + 2], ax = Math.abs(positions[i * 3]);
      if (Math.abs(py - y) < 0.02 && ax < 0.42 && (!hasCape || pz > -0.22)) {
        innerWidth = Math.max(innerWidth, ax);
        cnt++;
      }
    }
    if (cnt > 15 && innerWidth < minSpan) {
      minSpan = innerWidth;
      neckY = y;
    }
  }
  neckY = Math.max(1.48, Math.min(1.66, neckY));
  const chestY = neckY - 0.22;
  const waistY = hipY + (chestY - hipY) * 0.45;
  const headY = neckY + 0.10;

  // Measure actual 3D shoulder, elbow, and hand centroids (captures back-leaning shoulders like Bloodhorn!)
  const shoulderY = neckY - 0.14;
  const shoulderX = Math.max(0.22, Math.min(0.29, target.torsoHalfW - 0.02));

  let shZSum = 0, shZCnt = 0;
  let chestZSum = 0, chestZCnt = 0;
  let minArmVertY = 1.2;
  for (let i = 0; i < n; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    const ax = Math.abs(px);
    if (Math.abs(py - chestY) < 0.08 && ax < 0.22 && (!hasCape || pz > -0.20)) {
      chestZSum += pz; chestZCnt++;
    }
    if (py >= shoulderY - 0.10 && py <= shoulderY + 0.08 && ax >= shoulderX - 0.04 && ax <= shoulderX + 0.08 && (!hasCape || pz > -0.20)) {
      shZSum += pz; shZCnt++;
    }
    if (py >= target.armMinY && py <= shoulderY && ax > target.torsoHalfW + 0.06 && (!hasCape || pz > -0.18)) {
      if (py < minArmVertY) minArmVertY = py;
    }
  }
  const chestZ = chestZCnt ? chestZSum / chestZCnt : 0;
  const shoulderZ = shZCnt ? shZSum / shZCnt : chestZ;

  let handSumX = 0, handSumY = 0, handSumZ = 0, handCnt = 0;
  for (let i = 0; i < n; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    const ax = Math.abs(px);
    if (py >= minArmVertY + 0.04 && py <= minArmVertY + 0.22 && ax > target.torsoHalfW + 0.06 && (!hasCape || pz > -0.18)) {
      handSumX += ax; handSumY += py; handSumZ += pz; handCnt++;
    }
  }
  const handX = handCnt ? handSumX / handCnt : 0.50;
  const handY = handCnt ? handSumY / handCnt : 0.78;
  const handZ = handCnt ? handSumZ / handCnt : shoulderZ;

  // Measure actual elbow Z directly at mid-arm Y/X!
  const midArmX = shoulderX + (handX - shoulderX) * 0.50;
  const midArmY = shoulderY + (handY - shoulderY) * 0.50;
  let elbZSum = 0, elbZCnt = 0;
  for (let i = 0; i < n; i++) {
    const px = positions[i * 3], py = positions[i * 3 + 1], pz = positions[i * 3 + 2];
    const ax = Math.abs(px);
    if (Math.abs(py - midArmY) < 0.09 && Math.abs(ax - midArmX) < 0.09 && (!hasCape || pz > -0.20)) {
      elbZSum += pz; elbZCnt++;
    }
  }
  const elbowX = midArmX;
  const elbowY = midArmY;
  const elbowZ = elbZCnt ? elbZSum / elbZCnt : (shoulderZ + handZ) * 0.5;

  return {
    crotchY, hipY, hipX, hipZ, kneeY, ankleY, footX, footZ,
    waistY, chestY, chestZ, neckY, headY,
    shoulderX, shoulderY, shoulderZ,
    elbowX, elbowY, elbowZ,
    handX, handY, handZ,
    minArmVertY,
    torsoHalfW: target.torsoHalfW,
    armMinY: target.armMinY,
    hasCape,
  };
}

const BONE_NAMES = [
  'root', 'pelvis', 'spine_01', 'chest', 'neck', 'head',
  'upperarm_l', 'lowerarm_l', 'hand_l',
  'upperarm_r', 'lowerarm_r', 'hand_r',
  'thigh_l', 'calf_l', 'foot_l',
  'thigh_r', 'calf_r', 'foot_r',
  'cape',
];
const BONE_PARENTS = [
  -1, 0, 1, 2, 3, 4,
  3, 6, 7,
  3, 9, 10,
  1, 12, 13,
  1, 15, 16,
  3,
];

function buildSkeletonData(lm) {
  const worldPos = [
    [0, 0, 0],
    [0, lm.hipY, lm.hipZ],
    [0, lm.waistY, (lm.hipZ + lm.chestZ) * 0.5],
    [0, lm.chestY, lm.chestZ],
    [0, lm.neckY, lm.chestZ + 0.02],
    [0, lm.headY, lm.chestZ + 0.03],
    [lm.shoulderX, lm.shoulderY, lm.shoulderZ],
    [lm.elbowX, lm.elbowY, lm.elbowZ],
    [lm.handX, lm.handY, lm.handZ],
    [-lm.shoulderX, lm.shoulderY, lm.shoulderZ],
    [-lm.elbowX, lm.elbowY, lm.elbowZ],
    [-lm.handX, lm.handY, lm.handZ],
    [lm.hipX, lm.hipY - 0.03, lm.hipZ],
    [lm.footX, lm.kneeY, (lm.hipZ + lm.footZ) * 0.5 + 0.02],
    [lm.footX, lm.ankleY, lm.footZ],
    [-lm.hipX, lm.hipY - 0.03, lm.hipZ],
    [-lm.footX, lm.kneeY, (lm.hipZ + lm.footZ) * 0.5 + 0.02],
    [-lm.footX, lm.ankleY, lm.footZ],
    [0, lm.chestY - 0.12, lm.chestZ - 0.20],
  ];

  const localPos = worldPos.map((wp, idx) => {
    const p = BONE_PARENTS[idx];
    if (p < 0) return wp;
    return [wp[0] - worldPos[p][0], wp[1] - worldPos[p][1], wp[2] - worldPos[p][2]];
  });

  const invBind = new Float32Array(19 * 16);
  const mat = new THREE.Matrix4();
  for (let i = 0; i < 19; i++) {
    mat.makeTranslation(-worldPos[i][0], -worldPos[i][1], -worldPos[i][2]);
    mat.toArray(invBind, i * 16);
  }
  return { worldPos, localPos, invBind };
}

function computeSkinWeights(positions, indices, lm) {
  const n = positions.length / 3;
  const joints = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);

  const smoothstep = (edge0, edge1, x) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-5)));
    return t * t * (3 - 2 * t);
  };

  // Build adjacency INCLUDING links across UV-split co-located vertices (so UV seams NEVER break BFS!)
  const adj = Array.from({ length: n }, () => []);
  const posHash = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(positions[i * 3] * 2000)},${Math.round(positions[i * 3 + 1] * 2000)},${Math.round(positions[i * 3 + 2] * 2000)}`;
    const prev = posHash.get(k);
    if (prev !== undefined) {
      adj[prev].push(i);
      adj[i].push(prev);
    } else {
      posHash.set(k, i);
    }
  }
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t], b = indices[t + 1], c = indices[t + 2];
    adj[a].push(b, c);
    adj[b].push(a, c);
    adj[c].push(a, b);
  }

  // 1) Arm BFS from outer elbow/forearm/hand upward to shoulder ring
  const armVisited = new Uint8Array(n);
  const q = [];
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const ax = Math.abs(x);
    if (ax > lm.torsoHalfW + 0.12 && y >= lm.armMinY - 0.04 && y <= lm.shoulderY + 0.05 && (!lm.hasCape || z > -0.18)) {
      armVisited[i] = x >= 0 ? 1 : 2;
      q.push(i);
    }
  }
  for (let head = 0; head < q.length; head++) {
    const cur = q[head];
    const side = armVisited[cur];
    for (const nb of adj[cur]) {
      if (armVisited[nb]) continue;
      const nx = positions[nb * 3], ny = positions[nb * 3 + 1], nz = positions[nb * 3 + 2];
      const nax = Math.abs(nx);
      if ((side === 1 && nx <= 0.05) || (side === 2 && nx >= -0.05)) continue;
      // Only stop at torso/skirt inner corridor; keep out of rear shoulder cape collar too
      const innerCut = ny >= lm.hipY ? lm.torsoHalfW + 0.015 : (lm.torsoHalfW > 0.28 ? lm.torsoHalfW + 0.08 : 0.27);
      if (nax <= innerCut) continue;
      if (ny < lm.armMinY - 0.08) continue;
      if (lm.hasCape && ((nz < -0.18 && ny < lm.shoulderY - 0.02) || (nz < -0.10 && nax < 0.36))) continue;
      armVisited[nb] = side;
      q.push(nb);
    }
  }

  // 2) Cape BFS on Ember Demon King — strictly uses measured 0.4m..0.7m Z air gap behind legs/boots!
  const capeVisited = new Uint8Array(n);
  if (lm.hasCape) {
    const cq = [];
    for (let i = 0; i < n; i++) {
      const y = positions[i * 3 + 1], z = positions[i * 3 + 2];
      // Seed only clearly behind legs/hips (z < -0.44 below hip, z < -0.26 at upper back)
      if (!armVisited[i] && y < lm.shoulderY - 0.06 && ((y < 0.80 && z < -0.46) || (y >= 0.80 && z < -0.34))) {
        capeVisited[i] = 1;
        cq.push(i);
      }
    }
    for (let head = 0; head < cq.length; head++) {
      const cur = cq[head];
      for (const nb of adj[cur]) {
        if (capeVisited[nb] || armVisited[nb]) continue;
        const ny = positions[nb * 3 + 1], nz = positions[nb * 3 + 2];
        const zLimit = ny >= 1.15 ? -0.22 : (ny >= 0.80 ? -0.34 : -0.43);
        if (ny < lm.shoulderY - 0.05 && nz < zLimit) {
          capeVisited[nb] = 1;
          cq.push(nb);
        }
      }
    }
  }

  const comp = new Array(n);
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    if (capeVisited[i]) comp[i] = 'CAPE';
    else if (armVisited[i] === 1) comp[i] = 'ARM_L';
    else if (armVisited[i] === 2) comp[i] = 'ARM_R';
    else if (y >= lm.neckY - 0.03) comp[i] = 'HEAD';
    else if (y >= lm.hipY + 0.03) comp[i] = 'TORSO';
    else comp[i] = x >= 0 ? 'LEG_L' : 'LEG_R';
  }

  // Assign smooth weights inside each isolated compartment
  let crossViolations = 0;
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const c = comp[i];
    const pairs = [];

    if (c === 'CAPE') {
      // Blend smoothly from chest (at shoulder/collar) to cape (lower sheet) — never pulling leg bones
      const collarB = smoothstep(lm.chestY - 0.28, lm.shoulderY, y);
      pairs.push([3, collarB * 0.75]);
      pairs.push([18, 1 - collarB * 0.75]);
    } else if (c === 'HEAD') {
      const headW = smoothstep(lm.neckY - 0.03, lm.headY + 0.03, y);
      pairs.push([5, headW]);
      pairs.push([4, (1 - headW) * 0.78]);
      pairs.push([3, (1 - headW) * 0.22]);
    } else if (c === 'ARM_L' || c === 'ARM_R') {
      const isLeft = c === 'ARM_L';
      const sign = isLeft ? 1 : -1;
      const ua = isLeft ? 6 : 9;
      const la = isLeft ? 7 : 10;
      const ha = isLeft ? 8 : 11;

      const sx = sign * lm.shoulderX, sy = lm.shoulderY, sz = lm.shoulderZ;
      const hx = sign * lm.handX, hy = lm.handY, hz = lm.handZ;
      const dx = hx - sx, dy = hy - sy, dz = hz - sz;
      const lenSq = dx * dx + dy * dy + dz * dz || 1e-5;
      const u = ((x - sx) * dx + (y - sy) * dy + (z - sz) * dz) / lenSq;

      const nearSocket =
        (1 - smoothstep(lm.torsoHalfW - 0.02, lm.torsoHalfW + 0.11, Math.abs(x))) *
        smoothstep(lm.chestY - 0.14, lm.shoulderY + 0.02, y);
      const armW = 1 - nearSocket * 0.65;

      if (u <= 0.62) {
        const elbowB = smoothstep(0.36, 0.62, u);
        pairs.push([ua, armW * (1 - elbowB)]);
        pairs.push([la, armW * elbowB]);
      } else {
        const wristB = smoothstep(0.80, 0.98, u);
        pairs.push([la, armW * (1 - wristB)]);
        pairs.push([ha, armW * wristB]);
      }
      if (armW < 0.999) pairs.push([3, 1 - armW]);
    } else if (c === 'TORSO') {
      if (y < lm.waistY) {
        const w = smoothstep(lm.hipY, lm.waistY, y);
        pairs.push([2, w]);
        pairs.push([1, 1 - w]);
      } else if (y < lm.chestY) {
        const w = smoothstep(lm.waistY, lm.chestY, y);
        pairs.push([3, w]);
        pairs.push([2, 1 - w]);
      } else {
        const w = smoothstep(lm.chestY, lm.neckY, y);
        pairs.push([4, w * 0.65]);
        pairs.push([3, 1 - w * 0.65]);
      }
    } else {
      const isLeft = c === 'LEG_L';
      const th = isLeft ? 12 : 15;
      const ca = isLeft ? 13 : 16;
      const ft = isLeft ? 14 : 17;

      const pelvisW = smoothstep(lm.crotchY - 0.05, lm.hipY + 0.03, y) * (1 - smoothstep(0.04, 0.16, Math.abs(x)) * 0.45);
      const legW = 1 - pelvisW;

      if (y >= lm.kneeY + 0.04) {
        const kneeB = 1 - smoothstep(lm.kneeY + 0.04, lm.kneeY + 0.16, y);
        pairs.push([th, legW * (1 - kneeB * 0.42)]);
        pairs.push([ca, legW * (kneeB * 0.42)]);
      } else if (y >= lm.ankleY + 0.04) {
        const tTop = smoothstep(lm.kneeY - 0.08, lm.kneeY + 0.04, y);
        const fBot = 1 - smoothstep(lm.ankleY + 0.03, lm.ankleY + 0.12, y);
        pairs.push([ca, legW * (1 - tTop * 0.42) * (1 - fBot * 0.48)]);
        pairs.push([th, legW * (tTop * 0.42)]);
        pairs.push([ft, legW * (fBot * 0.48)]);
      } else {
        const ankB = smoothstep(lm.ankleY - 0.03, lm.ankleY + 0.06, y);
        pairs.push([ft, legW * (1 - ankB * 0.35)]);
        pairs.push([ca, legW * (ankB * 0.35)]);
      }
      if (pelvisW > 0.001) pairs.push([1, pelvisW]);
    }

    pairs.sort((a, b) => b[1] - a[1]);
    let wSum = 0;
    const top4 = pairs.slice(0, 4);
    for (const p of top4) wSum += p[1];
    if (wSum <= 1e-5) {
      joints[i * 4] = 1;
      weights[i * 4] = 1;
    } else {
      for (let k = 0; k < top4.length; k++) {
        joints[i * 4 + k] = top4[k][0];
        weights[i * 4 + k] = top4[k][1] / wSum;
      }
    }
  }

  // Gentle 3-pass weight smoothing across upper-body / armpit / cape seams (strictly preserves ARM<->LEG isolation)
  const denseW = new Float32Array(n * 19);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 4; k++) denseW[i * 19 + joints[i * 4 + k]] += weights[i * 4 + k];
  }
  const canSmooth = (i) => comp[i] === 'TORSO' || comp[i] === 'CAPE' || comp[i] === 'ARM_L' || comp[i] === 'ARM_R';
  for (let pass = 0; pass < 3; pass++) {
    const nextW = new Float32Array(denseW);
    for (let i = 0; i < n; i++) {
      if (!canSmooth(i) || adj[i].length === 0) continue;
      // Only smooth vertices near compartment boundaries to keep limb centers stiff & crisp
      let diffNb = false;
      for (const nb of adj[i]) {
        if (comp[nb] !== comp[i] && canSmooth(nb)) { diffNb = true; break; }
      }
      if (!diffNb && pass === 0) continue;
      let validCnt = 1;
      const sum = new Float32Array(19);
      for (let b = 0; b < 19; b++) sum[b] = denseW[i * 19 + b];
      for (const nb of adj[i]) {
        if (!canSmooth(nb)) continue;
        // Never average left/right arms with each other or with lower-body legs
        if ((comp[i] === 'ARM_L' && comp[nb] === 'ARM_R') || (comp[i] === 'ARM_R' && comp[nb] === 'ARM_L')) continue;
        for (let b = 0; b < 19; b++) sum[b] += denseW[nb * 19 + b] * 0.65;
        validCnt += 0.65;
      }
      for (let b = 0; b < 19; b++) nextW[i * 19 + b] = sum[b] / validCnt;
    }
    denseW.set(nextW);
  }
  // Re-pack top-4 weights after smoothing
  for (let i = 0; i < n; i++) {
    const sorted = [];
    for (let b = 0; b < 19; b++) if (denseW[i * 19 + b] > 1e-4) sorted.push([b, denseW[i * 19 + b]]);
    sorted.sort((a, b) => b[1] - a[1]);
    const top4 = sorted.slice(0, 4);
    let wSum = 0;
    for (const p of top4) wSum += p[1];
    for (let k = 0; k < 4; k++) {
      if (k < top4.length && wSum > 1e-5) {
        joints[i * 4 + k] = top4[k][0];
        weights[i * 4 + k] = top4[k][1] / wSum;
      } else {
        joints[i * 4 + k] = 0;
        weights[i * 4 + k] = 0;
      }
    }
  }

  for (let t = 0; t < indices.length; t += 3) {
    const cs = [comp[indices[t]], comp[indices[t + 1]], comp[indices[t + 2]]];
    const hasArm = cs.some((v) => v === 'ARM_L' || v === 'ARM_R');
    const hasLeg = cs.some((v) => v === 'LEG_L' || v === 'LEG_R');
    if (hasArm && hasLeg) crossViolations++;
  }
  console.log(`  Skin Check: crossViolations (arm<->leg tris) = ${crossViolations}`);

  return { joints, weights };
}

function quatEuler(rx, ry, rz) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'));
  return [q.x, q.y, q.z, q.w];
}

function quatFromArmGoal(sk, isLeft, dirVec) {
  const uIdx = isLeft ? 6 : 9;
  const lIdx = isLeft ? 7 : 10;
  const restVec = new THREE.Vector3(
    sk.worldPos[lIdx][0] - sk.worldPos[uIdx][0],
    sk.worldPos[lIdx][1] - sk.worldPos[uIdx][1],
    sk.worldPos[lIdx][2] - sk.worldPos[uIdx][2]
  ).normalize();
  const goal = new THREE.Vector3(...dirVec).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(restVec, goal);
  return [q.x, q.y, q.z, q.w];
}

function quatFromForearmGoal(sk, isLeft, dirVec) {
  const lIdx = isLeft ? 7 : 10;
  const hIdx = isLeft ? 8 : 11;
  const restVec = new THREE.Vector3(
    sk.worldPos[hIdx][0] - sk.worldPos[lIdx][0],
    sk.worldPos[hIdx][1] - sk.worldPos[lIdx][1],
    sk.worldPos[hIdx][2] - sk.worldPos[lIdx][2]
  ).normalize();
  const goal = new THREE.Vector3(...dirVec).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(restVec, goal);
  return [q.x, q.y, q.z, q.w];
}

function groundSnapClip(clip, sk, positions, skinWeights) {
  const n = positions.length / 3;
  const times = clip.channels[0].times;
  const frameCount = times.length;

  let rootTransCh = clip.channels.find((ch) => ch.boneIdx === 0 && ch.path === 'translation');
  if (!rootTransCh) {
    rootTransCh = {
      boneIdx: 0,
      path: 'translation',
      times: [...times],
      values: new Array(frameCount * 3).fill(0),
    };
    clip.channels.unshift(rootTransCh);
  }

  const worldMats = Array.from({ length: 19 }, () => new THREE.Matrix4());
  const localMats = Array.from({ length: 19 }, () => new THREE.Matrix4());
  const skinMats = Array.from({ length: 19 }, () => new THREE.Matrix4());
  const tVec = new THREE.Vector3();
  const qVec = new THREE.Quaternion();
  const sVec = new THREE.Vector3(1, 1, 1);

  const invBindMats = [];
  for (let b = 0; b < 19; b++) {
    invBindMats.push(new THREE.Matrix4().fromArray(sk.invBind, b * 16));
  }

  const sampleIndices = [];
  for (let i = 0; i < n; i += n > 8000 ? 2 : 1) sampleIndices.push(i);

  for (let f = 0; f < frameCount; f++) {
    const tNow = times[f];
    for (let b = 0; b < 19; b++) {
      let tx = sk.localPos[b][0], ty = sk.localPos[b][1], tz = sk.localPos[b][2];
      let qx = 0, qy = 0, qz = 0, qw = 1;

      const tCh = clip.channels.find((c) => c.boneIdx === b && c.path === 'translation');
      if (tCh) {
        let k = 0;
        while (k + 1 < tCh.times.length && tCh.times[k + 1] < tNow) k++;
        const k2 = Math.min(k + 1, tCh.times.length - 1);
        const span = tCh.times[k2] - tCh.times[k];
        const alpha = span > 1e-5 ? (tNow - tCh.times[k]) / span : 0;
        tx = tCh.values[k * 3] + (tCh.values[k2 * 3] - tCh.values[k * 3]) * alpha;
        ty = tCh.values[k * 3 + 1] + (tCh.values[k2 * 3 + 1] - tCh.values[k * 3 + 1]) * alpha;
        tz = tCh.values[k * 3 + 2] + (tCh.values[k2 * 3 + 2] - tCh.values[k * 3 + 2]) * alpha;
      }

      const rCh = clip.channels.find((c) => c.boneIdx === b && c.path === 'rotation');
      if (rCh) {
        let k = 0;
        while (k + 1 < rCh.times.length && rCh.times[k + 1] < tNow) k++;
        const k2 = Math.min(k + 1, rCh.times.length - 1);
        const span = rCh.times[k2] - rCh.times[k];
        const alpha = span > 1e-5 ? (tNow - rCh.times[k]) / span : 0;
        const qa = new THREE.Quaternion(rCh.values[k * 4], rCh.values[k * 4 + 1], rCh.values[k * 4 + 2], rCh.values[k * 4 + 3]);
        const qb = new THREE.Quaternion(rCh.values[k2 * 4], rCh.values[k2 * 4 + 1], rCh.values[k2 * 4 + 2], rCh.values[k2 * 4 + 3]);
        qa.slerp(qb, alpha);
        qx = qa.x; qy = qa.y; qz = qa.z; qw = qa.w;
      }

      tVec.set(tx, ty, tz);
      qVec.set(qx, qy, qz, qw);
      localMats[b].compose(tVec, qVec, sVec);
      if (BONE_PARENTS[b] < 0) worldMats[b].copy(localMats[b]);
      else worldMats[b].multiplyMatrices(worldMats[BONE_PARENTS[b]], localMats[b]);

      skinMats[b].multiplyMatrices(worldMats[b], invBindMats[b]);
    }

    let minY = 1e9;
    for (const vi of sampleIndices) {
      const px = positions[vi * 3], py = positions[vi * 3 + 1], pz = positions[vi * 3 + 2];
      let sy = 0;
      for (let k = 0; k < 4; k++) {
        const w = skinWeights.weights[vi * 4 + k];
        if (w <= 0) break;
        const bi = skinWeights.joints[vi * 4 + k];
        const e = skinMats[bi].elements;
        sy += w * (e[1] * px + e[5] * py + e[9] * pz + e[13]);
      }
      if (sy < minY) minY = sy;
    }

    if (minY < -0.005 || (clip.name !== 'Special_Slam' && minY > 0.025)) {
      rootTransCh.values[f * 3 + 1] -= minY;
    }
  }
}

function buildAnimationClips(sk, isBoss, positions, skinWeights) {
  const clips = [];
  const hipBase = sk.localPos[1];

  const addClip = (name, times, tracksObj) => {
    const channels = [];
    for (const [key, keyframes] of Object.entries(tracksObj)) {
      const [boneIdxStr, pathProp] = key.split(':');
      channels.push({
        boneIdx: Number(boneIdxStr),
        path: pathProp,
        times,
        values: keyframes.flat(),
      });
    }
    const clip = { name, channels };
    groundSnapClip(clip, sk, positions, skinWeights);
    clips.push(clip);
  };

  const guardUpperL = quatFromArmGoal(sk, true, [0.34, -0.78, 0.35]);
  const guardUpperR = quatFromArmGoal(sk, false, [-0.34, -0.78, 0.35]);
  const guardLowerL = quatFromForearmGoal(sk, true, [-0.08, -0.18, 0.85]);
  const guardLowerR = quatFromForearmGoal(sk, false, [0.08, -0.18, 0.85]);

  addClip('Idle', [0, 0.6, 1.2, 1.8, 2.4], {
    '1:translation': [
      [0, hipBase[1], hipBase[2]], [0, hipBase[1] - 0.02, hipBase[2]], [0, hipBase[1], hipBase[2]], [0, hipBase[1] + 0.01, hipBase[2]], [0, hipBase[1], hipBase[2]],
    ],
    '2:rotation': [
      quatEuler(0.06, 0.03, 0), quatEuler(0.10, -0.02, 0), quatEuler(0.06, 0.03, 0), quatEuler(0.04, 0.04, 0), quatEuler(0.06, 0.03, 0),
    ],
    '3:rotation': [
      quatEuler(0.04, -0.03, 0), quatEuler(0.08, 0.03, 0), quatEuler(0.04, -0.03, 0), quatEuler(0.01, -0.04, 0), quatEuler(0.04, -0.03, 0),
    ],
    '5:rotation': [
      quatEuler(-0.04, 0.04, 0), quatEuler(-0.07, -0.06, 0), quatEuler(-0.04, 0.04, 0), quatEuler(-0.02, 0.06, 0), quatEuler(-0.04, 0.04, 0),
    ],
    '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.36, -0.82, 0.30]), guardUpperL, quatFromArmGoal(sk, true, [0.36, -0.74, 0.38]), guardUpperL],
    '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.36, -0.82, 0.30]), guardUpperR, quatFromArmGoal(sk, false, [-0.36, -0.74, 0.38]), guardUpperR],
    '7:rotation': [guardLowerL, guardLowerL, guardLowerL, guardLowerL, guardLowerL],
    '10:rotation': [guardLowerR, guardLowerR, guardLowerR, guardLowerR, guardLowerR],
    '12:rotation': [quatEuler(-0.06, 0.06, 0.04), quatEuler(-0.09, 0.06, 0.04), quatEuler(-0.06, 0.06, 0.04), quatEuler(-0.05, 0.06, 0.04), quatEuler(-0.06, 0.06, 0.04)],
    '15:rotation': [quatEuler(0.04, -0.06, -0.04), quatEuler(0.06, -0.06, -0.04), quatEuler(0.04, -0.06, -0.04), quatEuler(0.03, -0.06, -0.04), quatEuler(0.04, -0.06, -0.04)],
    '13:rotation': [quatEuler(0.10, 0, 0), quatEuler(0.15, 0, 0), quatEuler(0.10, 0, 0), quatEuler(0.08, 0, 0), quatEuler(0.10, 0, 0)],
    '16:rotation': [quatEuler(0.06, 0, 0), quatEuler(0.09, 0, 0), quatEuler(0.06, 0, 0), quatEuler(0.04, 0, 0), quatEuler(0.06, 0, 0)],
    '18:rotation': [quatEuler(-0.05, 0, 0), quatEuler(-0.08, 0.02, 0), quatEuler(-0.05, 0, 0), quatEuler(-0.03, -0.02, 0), quatEuler(-0.05, 0, 0)],
  });

  addClip('Walk', [0, 0.25, 0.5, 0.75, 1.0], {
    '1:translation': [
      [0, hipBase[1] - 0.03, hipBase[2]], [0, hipBase[1] + 0.01, hipBase[2]], [0, hipBase[1] - 0.03, hipBase[2]], [0, hipBase[1] + 0.01, hipBase[2]], [0, hipBase[1] - 0.03, hipBase[2]],
    ],
    '1:rotation': [quatEuler(0.04, 0.06, 0.02), quatEuler(0.04, 0, -0.02), quatEuler(0.04, -0.06, -0.02), quatEuler(0.04, 0, 0.02), quatEuler(0.04, 0.06, 0.02)],
    '2:rotation': [quatEuler(0.08, -0.06, 0), quatEuler(0.06, 0, 0), quatEuler(0.08, 0.06, 0), quatEuler(0.06, 0, 0), quatEuler(0.08, -0.06, 0)],
    '3:rotation': [quatEuler(0.05, -0.08, 0), quatEuler(0.04, 0, 0), quatEuler(0.05, 0.08, 0), quatEuler(0.04, 0, 0), quatEuler(0.05, -0.08, 0)],
    '12:rotation': [quatEuler(-0.44, 0, 0.04), quatEuler(0.02, 0, 0.04), quatEuler(0.36, 0, 0.04), quatEuler(-0.22, 0, 0.04), quatEuler(-0.44, 0, 0.04)],
    '13:rotation': [quatEuler(0.14, 0, 0), quatEuler(0.12, 0, 0), quatEuler(0.45, 0, 0), quatEuler(0.64, 0, 0), quatEuler(0.14, 0, 0)],
    '14:rotation': [quatEuler(0.10, 0, 0), quatEuler(-0.08, 0, 0), quatEuler(-0.20, 0, 0), quatEuler(0.05, 0, 0), quatEuler(0.10, 0, 0)],
    '15:rotation': [quatEuler(0.36, 0, -0.04), quatEuler(-0.22, 0, -0.04), quatEuler(-0.44, 0, -0.04), quatEuler(0.02, 0, -0.04), quatEuler(0.36, 0, -0.04)],
    '16:rotation': [quatEuler(0.45, 0, 0), quatEuler(0.64, 0, 0), quatEuler(0.14, 0, 0), quatEuler(0.12, 0, 0), quatEuler(0.45, 0, 0)],
    '17:rotation': [quatEuler(-0.20, 0, 0), quatEuler(0.05, 0, 0), quatEuler(0.10, 0, 0), quatEuler(-0.08, 0, 0), quatEuler(-0.20, 0, 0)],
    '6:rotation': [quatFromArmGoal(sk, true, [0.36, -0.80, -0.22]), guardUpperL, quatFromArmGoal(sk, true, [0.34, -0.68, 0.50]), guardUpperL, quatFromArmGoal(sk, true, [0.36, -0.80, -0.22])],
    '9:rotation': [quatFromArmGoal(sk, false, [-0.34, -0.68, 0.50]), guardUpperR, quatFromArmGoal(sk, false, [-0.36, -0.80, -0.22]), guardUpperR, quatFromArmGoal(sk, false, [-0.34, -0.68, 0.50])],
    '7:rotation': [guardLowerL, guardLowerL, guardLowerL, guardLowerL, guardLowerL],
    '10:rotation': [guardLowerR, guardLowerR, guardLowerR, guardLowerR, guardLowerR],
    '18:rotation': [quatEuler(-0.14, 0.04, 0), quatEuler(-0.20, 0, 0), quatEuler(-0.14, -0.04, 0), quatEuler(-0.20, 0, 0), quatEuler(-0.14, 0.04, 0)],
  });

  addClip('Run', [0, 0.17, 0.34, 0.51, 0.68], {
    '1:translation': [
      [0, hipBase[1] - 0.05, hipBase[2]], [0, hipBase[1] + 0.03, hipBase[2]], [0, hipBase[1] - 0.05, hipBase[2]], [0, hipBase[1] + 0.03, hipBase[2]], [0, hipBase[1] - 0.05, hipBase[2]],
    ],
    '1:rotation': [quatEuler(0.14, 0.10, 0.03), quatEuler(0.14, 0, -0.03), quatEuler(0.14, -0.10, -0.03), quatEuler(0.14, 0, 0.03), quatEuler(0.14, 0.10, 0.03)],
    '2:rotation': [quatEuler(0.18, -0.10, 0), quatEuler(0.16, 0, 0), quatEuler(0.18, 0.10, 0), quatEuler(0.16, 0, 0), quatEuler(0.18, -0.10, 0)],
    '3:rotation': [quatEuler(0.12, -0.14, 0), quatEuler(0.10, 0, 0), quatEuler(0.12, 0.14, 0), quatEuler(0.10, 0, 0), quatEuler(0.12, -0.14, 0)],
    '5:rotation': [quatEuler(-0.24, 0.12, 0), quatEuler(-0.22, 0, 0), quatEuler(-0.24, -0.12, 0), quatEuler(-0.22, 0, 0), quatEuler(-0.24, 0.12, 0)],
    '12:rotation': [quatEuler(-0.65, 0, 0.04), quatEuler(0.08, 0, 0.04), quatEuler(0.52, 0, 0.04), quatEuler(-0.36, 0, 0.04), quatEuler(-0.65, 0, 0.04)],
    '13:rotation': [quatEuler(0.24, 0, 0), quatEuler(0.20, 0, 0), quatEuler(0.72, 0, 0), quatEuler(0.90, 0, 0), quatEuler(0.24, 0, 0)],
    '15:rotation': [quatEuler(0.52, 0, -0.04), quatEuler(-0.36, 0, -0.04), quatEuler(-0.65, 0, -0.04), quatEuler(0.08, 0, -0.04), quatEuler(0.52, 0, -0.04)],
    '16:rotation': [quatEuler(0.72, 0, 0), quatEuler(0.90, 0, 0), quatEuler(0.24, 0, 0), quatEuler(0.20, 0, 0), quatEuler(0.72, 0, 0)],
    '6:rotation': [quatFromArmGoal(sk, true, [0.36, -0.68, -0.45]), guardUpperL, quatFromArmGoal(sk, true, [0.32, -0.42, 0.72]), guardUpperL, quatFromArmGoal(sk, true, [0.36, -0.68, -0.45])],
    '9:rotation': [quatFromArmGoal(sk, false, [-0.32, -0.42, 0.72]), guardUpperR, quatFromArmGoal(sk, false, [-0.36, -0.68, -0.45]), guardUpperR, quatFromArmGoal(sk, false, [-0.32, -0.42, 0.72])],
    '7:rotation': [quatFromForearmGoal(sk, true, [-0.15, 0.45, 0.85]), guardLowerL, quatFromForearmGoal(sk, true, [-0.25, 0.65, 0.75]), guardLowerL, quatFromForearmGoal(sk, true, [-0.15, 0.45, 0.85])],
    '10:rotation': [quatFromForearmGoal(sk, false, [0.25, 0.65, 0.75]), guardLowerR, quatFromForearmGoal(sk, false, [0.15, 0.45, 0.85]), guardLowerR, quatFromForearmGoal(sk, false, [0.25, 0.65, 0.75])],
    '18:rotation': [quatEuler(-0.30, 0.08, 0), quatEuler(-0.36, 0, 0), quatEuler(-0.30, -0.08, 0), quatEuler(-0.36, 0, 0), quatEuler(-0.30, 0.08, 0)],
  });

  addClip('Combat_Move', [0, 0.21, 0.42, 0.63, 0.84], {
    '1:translation': [
      [0, hipBase[1] - 0.06, hipBase[2]], [0, hipBase[1] - 0.02, hipBase[2]], [0, hipBase[1] - 0.06, hipBase[2]], [0, hipBase[1] - 0.02, hipBase[2]], [0, hipBase[1] - 0.06, hipBase[2]],
    ],
    '2:rotation': [quatEuler(0.18, 0.08, 0), quatEuler(0.16, 0, 0), quatEuler(0.18, -0.08, 0), quatEuler(0.16, 0, 0), quatEuler(0.18, 0.08, 0)],
    '3:rotation': [quatEuler(0.12, -0.10, 0), quatEuler(0.10, 0, 0), quatEuler(0.12, 0.10, 0), quatEuler(0.10, 0, 0), quatEuler(0.12, -0.10, 0)],
    '12:rotation': [quatEuler(-0.40, 0.08, 0.06), quatEuler(-0.10, 0.08, 0.06), quatEuler(0.24, 0.08, 0.06), quatEuler(-0.22, 0.08, 0.06), quatEuler(-0.40, 0.08, 0.06)],
    '13:rotation': [quatEuler(0.32, 0, 0), quatEuler(0.26, 0, 0), quatEuler(0.52, 0, 0), quatEuler(0.64, 0, 0), quatEuler(0.32, 0, 0)],
    '15:rotation': [quatEuler(0.24, -0.08, -0.06), quatEuler(-0.22, -0.08, -0.06), quatEuler(-0.40, -0.08, -0.06), quatEuler(-0.10, -0.08, -0.06), quatEuler(0.24, -0.08, -0.06)],
    '16:rotation': [quatEuler(0.52, 0, 0), quatEuler(0.64, 0, 0), quatEuler(0.32, 0, 0), quatEuler(0.26, 0, 0), quatEuler(0.52, 0, 0)],
    '6:rotation': [quatFromArmGoal(sk, true, [0.42, -0.45, 0.65]), guardUpperL, quatFromArmGoal(sk, true, [0.48, -0.52, 0.50]), guardUpperL, quatFromArmGoal(sk, true, [0.42, -0.45, 0.65])],
    '9:rotation': [quatFromArmGoal(sk, false, [-0.48, -0.52, 0.50]), guardUpperR, quatFromArmGoal(sk, false, [-0.42, -0.45, 0.65]), guardUpperR, quatFromArmGoal(sk, false, [-0.48, -0.52, 0.50])],
    '7:rotation': [quatFromForearmGoal(sk, true, [-0.20, 0.30, 0.90]), guardLowerL, quatFromForearmGoal(sk, true, [-0.20, 0.25, 0.92]), guardLowerL, quatFromForearmGoal(sk, true, [-0.20, 0.30, 0.90])],
    '10:rotation': [quatFromForearmGoal(sk, false, [0.20, 0.25, 0.92]), guardLowerR, quatFromForearmGoal(sk, false, [0.20, 0.30, 0.90]), guardLowerR, quatFromForearmGoal(sk, false, [0.20, 0.25, 0.92])],
  });

  addClip('Attack_Basic', [0, 0.24, 0.44, 0.62, 0.85], {
    '1:translation': [
      [0, hipBase[1], hipBase[2]], [0, hipBase[1] - 0.04, hipBase[2] - 0.04], [0, hipBase[1] - 0.03, hipBase[2] + 0.14], [0, hipBase[1] - 0.04, hipBase[2] + 0.10], [0, hipBase[1], hipBase[2]],
    ],
    '2:rotation': [quatEuler(0.06, 0, 0), quatEuler(-0.08, -0.36, -0.06), quatEuler(0.28, 0.44, 0.10), quatEuler(0.20, 0.30, 0.06), quatEuler(0.06, 0, 0)],
    '3:rotation': [quatEuler(0.04, 0, 0), quatEuler(-0.06, -0.42, -0.05), quatEuler(0.24, 0.52, 0.08), quatEuler(0.16, 0.32, 0.04), quatEuler(0.04, 0, 0)],
    '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.82, 0.35, -0.22]), quatFromArmGoal(sk, false, [0.38, -0.18, 0.88]), quatFromArmGoal(sk, false, [0.22, -0.45, 0.72]), guardUpperR],
    '10:rotation': [guardLowerR, quatFromForearmGoal(sk, false, [0.15, 0.35, 0.85]), quatFromForearmGoal(sk, false, [0.35, -0.15, 0.85]), guardLowerR, guardLowerR],
    '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.40, -0.40, 0.70]), quatFromArmGoal(sk, true, [0.55, -0.58, -0.38]), quatFromArmGoal(sk, true, [0.42, -0.68, 0.12]), guardUpperL],
    '12:rotation': [quatEuler(-0.06, 0, 0.04), quatEuler(-0.14, 0, 0.06), quatEuler(-0.34, 0, 0.06), quatEuler(-0.22, 0, 0.04), quatEuler(-0.06, 0, 0.04)],
    '13:rotation': [quatEuler(0.10, 0, 0), quatEuler(0.22, 0, 0), quatEuler(0.38, 0, 0), quatEuler(0.26, 0, 0), quatEuler(0.10, 0, 0)],
    '18:rotation': [quatEuler(-0.05, 0, 0), quatEuler(-0.16, 0.22, 0), quatEuler(-0.38, -0.30, 0), quatEuler(-0.22, -0.18, 0), quatEuler(-0.05, 0, 0)],
  });

  addClip('Attack_Heavy', [0, 0.38, 0.62, 0.84, 1.25], {
    '1:translation': [
      [0, hipBase[1], hipBase[2]], [0, hipBase[1] + 0.06, hipBase[2] - 0.05], [0, hipBase[1] - 0.10, hipBase[2] + 0.20], [0, hipBase[1] - 0.08, hipBase[2] + 0.18], [0, hipBase[1], hipBase[2]],
    ],
    '2:rotation': [quatEuler(0.06, 0, 0), quatEuler(-0.24, 0, 0), quatEuler(0.44, 0, 0), quatEuler(0.38, 0, 0), quatEuler(0.06, 0, 0)],
    '3:rotation': [quatEuler(0.04, 0, 0), quatEuler(-0.26, 0, 0), quatEuler(0.34, 0, 0), quatEuler(0.28, 0, 0), quatEuler(0.04, 0, 0)],
    '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.35, 0.88, 0.28]), quatFromArmGoal(sk, true, [0.24, -0.35, 0.90]), quatFromArmGoal(sk, true, [0.26, -0.52, 0.72]), guardUpperL],
    '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.35, 0.88, 0.28]), quatFromArmGoal(sk, false, [-0.24, -0.35, 0.90]), quatFromArmGoal(sk, false, [-0.26, -0.52, 0.72]), guardUpperR],
    '7:rotation': [guardLowerL, quatFromForearmGoal(sk, true, [-0.12, 0.60, 0.72]), quatFromForearmGoal(sk, true, [-0.08, -0.25, 0.92]), guardLowerL, guardLowerL],
    '10:rotation': [guardLowerR, quatFromForearmGoal(sk, false, [0.12, 0.60, 0.72]), quatFromForearmGoal(sk, false, [0.08, -0.25, 0.92]), guardLowerR, guardLowerR],
    '12:rotation': [quatEuler(-0.06, 0, 0.04), quatEuler(-0.10, 0, 0.06), quatEuler(-0.40, 0, 0.08), quatEuler(-0.34, 0, 0.08), quatEuler(-0.06, 0, 0.04)],
    '13:rotation': [quatEuler(0.10, 0, 0), quatEuler(0.14, 0, 0), quatEuler(0.52, 0, 0), quatEuler(0.45, 0, 0), quatEuler(0.10, 0, 0)],
    '15:rotation': [quatEuler(0.04, 0, -0.04), quatEuler(0.06, 0, -0.06), quatEuler(0.24, 0, -0.08), quatEuler(0.20, 0, -0.08), quatEuler(0.04, 0, -0.04)],
    '16:rotation': [quatEuler(0.06, 0, 0), quatEuler(0.08, 0, 0), quatEuler(0.28, 0, 0), quatEuler(0.24, 0, 0), quatEuler(0.06, 0, 0)],
    '18:rotation': [quatEuler(-0.05, 0, 0), quatEuler(-0.10, 0, 0), quatEuler(-0.25, 0, 0), quatEuler(-0.20, 0, 0), quatEuler(-0.05, 0, 0)],
  });

  addClip('Hit_Reaction', [0, 0.14, 0.34, 0.55], {
    '1:translation': [[0, hipBase[1], hipBase[2]], [0, hipBase[1] - 0.03, hipBase[2] - 0.08], [0, hipBase[1] - 0.02, hipBase[2] - 0.04], [0, hipBase[1], hipBase[2]]],
    '2:rotation': [quatEuler(0.06, 0, 0), quatEuler(-0.28, -0.14, -0.08), quatEuler(-0.12, -0.06, -0.04), quatEuler(0.06, 0, 0)],
    '3:rotation': [quatEuler(0.04, 0, 0), quatEuler(-0.22, 0.12, -0.06), quatEuler(-0.08, 0.05, 0), quatEuler(0.04, 0, 0)],
    '5:rotation': [quatEuler(-0.04, 0, 0), quatEuler(-0.34, 0.18, 0.08), quatEuler(-0.14, 0.06, 0), quatEuler(-0.04, 0, 0)],
    '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.75, -0.35, -0.22]), guardUpperL, guardUpperL],
    '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.75, -0.35, -0.22]), guardUpperR, guardUpperR],
  });

  // Find ideal cape pitch on Death end-pose so cape lies flat on ground/back (never tent-sticks upward!)
  let deathCapeRx = -0.45;
  {
    const capeIndices = [];
    for (let i = 0; i < positions.length / 3; i++) {
      if (skinWeights.joints[i * 4] === 18) capeIndices.push(i);
    }
    if (capeIndices.length > 0) {
      let bestScore = 1e9;
      const wMats = Array.from({ length: 19 }, () => new THREE.Matrix4());
      const lMats = Array.from({ length: 19 }, () => new THREE.Matrix4());
      const ibm18 = new THREE.Matrix4().fromArray(sk.invBind, 18 * 16);
      const sm = new THREE.Matrix4();
      const tv = new THREE.Vector3(), qv = new THREE.Quaternion(), sv = new THREE.Vector3(1, 1, 1);
      for (let rx = -1.4; rx <= 1.2; rx += 0.05) {
        const rots = { 1: quatEuler(1.48, 0.04, 0.04), 2: quatEuler(-0.06, 0, 0), 18: quatEuler(rx, 0, 0) };
        const trans = { 1: [0, 0.18, 0.42] };
        for (let b = 0; b < 19; b++) {
          const tp = trans[b] || sk.localPos[b];
          const rp = rots[b] || [0, 0, 0, 1];
          lMats[b].compose(tv.set(...tp), qv.set(...rp), sv);
          if (BONE_PARENTS[b] < 0) wMats[b].copy(lMats[b]);
          else wMats[b].multiplyMatrices(wMats[BONE_PARENTS[b]], lMats[b]);
        }
        sm.multiplyMatrices(wMats[18], ibm18);
        const e = sm.elements;
        let minY = 1e9, maxY = -1e9;
        for (const vi of capeIndices) {
          const py = e[1] * positions[vi * 3] + e[5] * positions[vi * 3 + 1] + e[9] * positions[vi * 3 + 2] + e[13];
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
        // Ideal: cape stays close to ground level (minY >= -0.08, maxY as low as possible)
        const penalty = minY < -0.08 ? (-0.08 - minY) * 8 : 0;
        const score = maxY + penalty;
        if (score < bestScore) { bestScore = score; deathCapeRx = rx; }
      }
      console.log(`  Solved Death Cape Rx = ${deathCapeRx.toFixed(2)} rad (bestMaxY=${bestScore.toFixed(2)})`);
    }
  }

  // 8. DEATH (forward collapse with solved cape pitch so body + cape settle flat along floor!)
  addClip('Death', [0, 0.30, 0.70, 1.08, 1.35], {
    '1:translation': [
      [0, hipBase[1], hipBase[2]], [0, hipBase[1] - 0.16, hipBase[2] + 0.06], [0, 0.46, 0.22], [0, 0.22, 0.38], [0, 0.18, 0.42],
    ],
    '1:rotation': [
      quatEuler(0.04, 0, 0), quatEuler(0.32, 0.06, 0.04), quatEuler(0.95, 0.04, 0.04), quatEuler(1.42, 0.04, 0.04), quatEuler(1.48, 0.04, 0.04),
    ],
    '2:rotation': [quatEuler(0.06, 0, 0), quatEuler(0.18, 0, 0), quatEuler(0.12, 0, 0), quatEuler(-0.04, 0, 0), quatEuler(-0.06, 0, 0)],
    '5:rotation': [quatEuler(-0.04, 0, 0), quatEuler(0.15, -0.15, 0), quatEuler(0.10, -0.22, 0), quatEuler(-0.18, -0.26, 0), quatEuler(-0.24, -0.28, 0)],
    '12:rotation': [quatEuler(-0.06, 0, 0.04), quatEuler(-0.48, 0, 0.10), quatEuler(-0.22, 0, 0.12), quatEuler(0.04, 0, 0.14), quatEuler(0.06, 0, 0.15)],
    '13:rotation': [quatEuler(0.10, 0, 0), quatEuler(0.85, 0, 0), quatEuler(0.38, 0, 0), quatEuler(0.14, 0, 0), quatEuler(0.10, 0, 0)],
    '15:rotation': [quatEuler(0.04, 0, -0.04), quatEuler(-0.34, 0, -0.08), quatEuler(-0.15, 0, -0.10), quatEuler(0.04, 0, -0.12), quatEuler(0.06, 0, -0.13)],
    '16:rotation': [quatEuler(0.06, 0, 0), quatEuler(0.68, 0, 0), quatEuler(0.30, 0, 0), quatEuler(0.12, 0, 0), quatEuler(0.08, 0, 0)],
    '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.72, -0.35, 0.25]), quatFromArmGoal(sk, true, [0.88, -0.20, 0.18]), quatFromArmGoal(sk, true, [0.88, -0.10, 0.28]), quatFromArmGoal(sk, true, [0.88, -0.10, 0.30])],
    '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.72, -0.35, 0.25]), quatFromArmGoal(sk, false, [-0.88, -0.20, 0.18]), quatFromArmGoal(sk, false, [-0.88, -0.10, 0.28]), quatFromArmGoal(sk, false, [-0.88, -0.10, 0.30])],
    '18:rotation': [quatEuler(-0.05, 0, 0), quatEuler(deathCapeRx * 0.25, 0, 0), quatEuler(deathCapeRx * 0.65, 0, 0), quatEuler(deathCapeRx * 0.94, 0, 0), quatEuler(deathCapeRx, 0, 0)],
  });

  if (isBoss) {
    addClip('Special_Roar', [0, 0.35, 0.85, 1.45], {
      '1:translation': [[0, hipBase[1], hipBase[2]], [0, hipBase[1] - 0.08, hipBase[2]], [0, hipBase[1] + 0.02, hipBase[2] + 0.04], [0, hipBase[1], hipBase[2]]],
      '2:rotation': [quatEuler(0.10, 0, 0), quatEuler(0.24, 0, 0), quatEuler(-0.32, 0, 0), quatEuler(0.06, 0, 0)],
      '3:rotation': [quatEuler(0.06, 0, 0), quatEuler(0.18, 0, 0), quatEuler(-0.26, 0, 0), quatEuler(0.04, 0, 0)],
      '5:rotation': [quatEuler(0, 0, 0), quatEuler(0.18, 0, 0), quatEuler(-0.42, 0, 0), quatEuler(-0.04, 0, 0)],
      '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.25, -0.55, 0.65]), quatFromArmGoal(sk, true, [0.65, 0.28, 0.25]), guardUpperL],
      '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.25, -0.55, 0.65]), quatFromArmGoal(sk, false, [-0.65, 0.28, 0.25]), guardUpperR],
      '18:rotation': [quatEuler(-0.08, 0, 0), quatEuler(-0.12, 0, 0), quatEuler(-0.22, 0, 0), quatEuler(-0.05, 0, 0)],
    });

    addClip('Special_Slam', [0, 0.36, 0.68, 0.92, 1.40], {
      '1:translation': [[0, hipBase[1], hipBase[2]], [0, hipBase[1] + 0.24, hipBase[2] + 0.05], [0, hipBase[1] - 0.14, hipBase[2] + 0.20], [0, hipBase[1] - 0.12, hipBase[2] + 0.18], [0, hipBase[1], hipBase[2]]],
      '2:rotation': [quatEuler(0.06, 0, 0), quatEuler(-0.24, 0, 0), quatEuler(0.50, 0, 0), quatEuler(0.42, 0, 0), quatEuler(0.06, 0, 0)],
      '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.22, 0.95, 0.22]), quatFromArmGoal(sk, true, [0.20, -0.45, 0.88]), quatFromArmGoal(sk, true, [0.22, -0.55, 0.72]), guardUpperL],
      '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.22, 0.95, 0.22]), quatFromArmGoal(sk, false, [-0.20, -0.45, 0.88]), quatFromArmGoal(sk, false, [-0.22, -0.55, 0.72]), guardUpperR],
      '12:rotation': [quatEuler(-0.06, 0, 0.04), quatEuler(-0.42, 0, 0.08), quatEuler(-0.48, 0, 0.10), quatEuler(-0.40, 0, 0.08), quatEuler(-0.06, 0, 0.04)],
      '13:rotation': [quatEuler(0.10, 0, 0), quatEuler(0.70, 0, 0), quatEuler(0.68, 0, 0), quatEuler(0.56, 0, 0), quatEuler(0.10, 0, 0)],
      '18:rotation': [quatEuler(-0.05, 0, 0), quatEuler(-0.35, 0, 0), quatEuler(-0.18, 0, 0), quatEuler(-0.25, 0, 0), quatEuler(-0.05, 0, 0)],
    });

    addClip('Special_Cast', [0, 0.35, 0.78, 1.35], {
      '1:translation': [[0, hipBase[1], hipBase[2]], [0, hipBase[1] - 0.05, hipBase[2] - 0.04], [0, hipBase[1] + 0.03, hipBase[2] + 0.12], [0, hipBase[1], hipBase[2]]],
      '2:rotation': [quatEuler(0.06, 0, 0), quatEuler(-0.14, 0, 0), quatEuler(0.22, 0, 0), quatEuler(0.06, 0, 0)],
      '6:rotation': [guardUpperL, quatFromArmGoal(sk, true, [0.45, -0.10, -0.25]), quatFromArmGoal(sk, true, [0.20, 0.12, 0.96]), guardUpperL],
      '9:rotation': [guardUpperR, quatFromArmGoal(sk, false, [-0.45, -0.10, -0.25]), quatFromArmGoal(sk, false, [-0.20, 0.12, 0.96]), guardUpperR],
      '7:rotation': [guardLowerL, guardLowerL, quatFromForearmGoal(sk, true, [0.0, 0.10, 0.98]), guardLowerL],
      '10:rotation': [guardLowerR, guardLowerR, quatFromForearmGoal(sk, false, [0.0, 0.10, 0.98]), guardLowerR],
    });
  }

  return clips;
}

function writeGlb({ outPath, name, decimated, skinWeights, sk, texOut, pbrFactors, clips, emissiveBoost, minAmbientColor }) {
  const chunks = [];
  let byteOffset = 0;
  const bufferViews = [];
  const accessors = [];

  const pushBuffer = (typedOrBuf, target) => {
    const raw = Buffer.isBuffer(typedOrBuf)
      ? typedOrBuf
      : Buffer.from(typedOrBuf.buffer, typedOrBuf.byteOffset, typedOrBuf.byteLength);
    const bvIdx = bufferViews.length;
    const bv = { buffer: 0, byteOffset, byteLength: raw.length };
    if (target) bv.target = target;
    bufferViews.push(bv);
    chunks.push(raw);
    byteOffset += raw.length;
    const pad = (4 - (byteOffset % 4)) % 4;
    if (pad) {
      chunks.push(Buffer.alloc(pad));
      byteOffset += pad;
    }
    return bvIdx;
  };

  const addAccessor = (typedArr, type, componentType, target, withMinMax = false) => {
    const bvIdx = pushBuffer(typedArr, target);
    const strideMap = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
    const comps = strideMap[type];
    const count = typedArr.length / comps;
    const acc = { bufferView: bvIdx, componentType, count, type };
    if (withMinMax && comps === 3) {
      const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
      for (let i = 0; i < count; i++) {
        for (let k = 0; k < 3; k++) {
          const val = typedArr[i * 3 + k];
          if (val < min[k]) min[k] = val;
          if (val > max[k]) max[k] = val;
        }
      }
      acc.min = min;
      acc.max = max;
    }
    const idx = accessors.length;
    accessors.push(acc);
    return idx;
  };

  const posAcc = addAccessor(decimated.positions, 'VEC3', 5126, 34962, true);
  const normAcc = addAccessor(decimated.normals, 'VEC3', 5126, 34962);
  const uvAcc = addAccessor(decimated.uvs, 'VEC2', 5126, 34962);
  const jntAcc = addAccessor(skinWeights.joints, 'VEC4', 5123, 34962);
  const wgtAcc = addAccessor(skinWeights.weights, 'VEC4', 5126, 34962);
  const vCount = decimated.positions.length / 3;
  const idxTyped = vCount < 65535 ? new Uint16Array(decimated.indices) : decimated.indices;
  const idxComp = vCount < 65535 ? 5123 : 5125;
  const idxAcc = addAccessor(idxTyped, 'SCALAR', idxComp, 34963);
  const ibmAcc = addAccessor(sk.invBind, 'MAT4', 5126, undefined);

  const images = [];
  const textures = [];
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const addTex = (imgObj) => {
    if (!imgObj) return undefined;
    const bvIdx = pushBuffer(imgObj.data);
    const imgIdx = images.length;
    images.push({ bufferView: bvIdx, mimeType: imgObj.mime });
    const texIdx = textures.length;
    textures.push({ sampler: 0, source: imgIdx });
    return texIdx;
  };

  const baseTexIdx = addTex(texOut.baseColor);
  const mrTexIdx = addTex(texOut.metallicRoughness);
  const emTexIdx = addTex(texOut.emissive);

  const material = {
    name: `${name}_Mat`,
    pbrMetallicRoughness: {
      baseColorFactor: pbrFactors.baseColorFactor,
      metallicFactor: Math.min(0.42, pbrFactors.metallicFactor ?? 0.25),
      roughnessFactor: Math.min(0.80, Math.max(0.45, pbrFactors.roughnessFactor ?? 0.65)),
    },
    doubleSided: true,
  };
  if (baseTexIdx !== undefined) material.pbrMetallicRoughness.baseColorTexture = { index: baseTexIdx };
  if (mrTexIdx !== undefined) material.pbrMetallicRoughness.metallicRoughnessTexture = { index: mrTexIdx };
  if (emTexIdx !== undefined) {
    material.emissiveTexture = { index: emTexIdx };
    material.emissiveFactor = [emissiveBoost || 1, emissiveBoost || 1, emissiveBoost || 1];
  } else if (minAmbientColor) {
    material.emissiveFactor = minAmbientColor;
  }

  const nodes = BONE_NAMES.map((bn, idx) => {
    const children = [];
    BONE_PARENTS.forEach((p, cIdx) => {
      if (p === idx) children.push(cIdx);
    });
    const node = { name: bn, translation: sk.localPos[idx] };
    if (children.length) node.children = children;
    return node;
  });

  const meshNodeIdx = nodes.length;
  nodes.push({ name: `${name}_Mesh`, mesh: 0, skin: 0 });
  const rootHolderIdx = nodes.length;
  nodes.push({ name, children: [0, meshNodeIdx] });

  const gltfAnimations = clips.map((clip) => {
    const animSamplers = [];
    const animChannels = [];
    for (const ch of clip.channels) {
      const tAcc = addAccessor(new Float32Array(ch.times), 'SCALAR', 5126);
      const valType = ch.path === 'translation' ? 'VEC3' : 'VEC4';
      const vAcc = addAccessor(new Float32Array(ch.values), valType, 5126);
      const sampIdx = animSamplers.length;
      animSamplers.push({ input: tAcc, output: vAcc, interpolation: 'LINEAR' });
      animChannels.push({ sampler: sampIdx, target: { node: ch.boneIdx, path: ch.path } });
    }
    return { name: clip.name, samplers: animSamplers, channels: animChannels };
  });

  const gltfJson = {
    asset: { version: '2.0', generator: 'TheLastSystem-Mission5-Meshopt-Rigger' },
    scene: 0,
    scenes: [{ name: `${name}_Scene`, nodes: [rootHolderIdx] }],
    nodes,
    meshes: [
      {
        name: `${name}_Geometry`,
        primitives: [
          {
            attributes: {
              POSITION: posAcc,
              NORMAL: normAcc,
              TEXCOORD_0: uvAcc,
              JOINTS_0: jntAcc,
              WEIGHTS_0: wgtAcc,
            },
            indices: idxAcc,
            material: 0,
          },
        ],
      },
    ],
    skins: [
      {
        name: `${name}_Skeleton`,
        inverseBindMatrices: ibmAcc,
        skeleton: 0,
        joints: BONE_NAMES.map((_, i) => i),
      },
    ],
    materials: [material],
    textures,
    images,
    samplers,
    animations: gltfAnimations,
    buffers: [{ byteLength: byteOffset }],
    bufferViews,
    accessors,
  };

  if (!textures.length) {
    delete gltfJson.textures;
    delete gltfJson.images;
    delete gltfJson.samplers;
  }

  let jsonBuf = Buffer.from(JSON.stringify(gltfJson), 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

  const binBuf = Buffer.concat(chunks);
  const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHdr = Buffer.alloc(8);
  jsonHdr.writeUInt32LE(jsonBuf.length, 0);
  jsonHdr.writeUInt32LE(0x4e4f534a, 4);

  const binHdr = Buffer.alloc(8);
  binHdr.writeUInt32LE(binBuf.length, 0);
  binHdr.writeUInt32LE(0x004e4942, 4);

  fs.writeFileSync(outPath, Buffer.concat([header, jsonHdr, jsonBuf, binHdr, binBuf]));
  return totalLen;
}

console.log('=== Mission 5 MeshoptSimplifier + 3D Pivot Rigger Pipeline ===');
for (const target of TARGETS) {
  const srcPath = path.join(ROOT_DIR, target.src);
  const outPath = path.join(OUT_DIR, target.outFile);
  console.log(`\nProcessing ${target.id} from ${target.src}...`);

  const raw = extractGlbData(srcPath);
  const rawTris = raw.indices.length / 3;
  normalizeGeometry(raw.positions);

  const decimated = meshoptDecimate(raw.positions, raw.normals, raw.uvs, raw.indices, target.targetTris);
  console.log(`  Meshopt Decimated: ${Math.round(rawTris).toLocaleString()} -> ${decimated.triCount.toLocaleString()} tris (${(decimated.positions.length / 3).toLocaleString()} verts)`);

  const lm = measureJointLandmarks(decimated.positions, target);
  console.log(`  3D Landmarks: hipZ=${lm.hipZ.toFixed(2)}, shZ=${lm.shoulderZ.toFixed(2)}, elZ=${lm.elbowZ.toFixed(2)}, haZ=${lm.handZ.toFixed(2)}, shY=${lm.shoulderY.toFixed(2)}, haY=${lm.handY.toFixed(2)}`);

  const sk = buildSkeletonData(lm);
  const skinWeights = computeSkinWeights(decimated.positions, decimated.indices, lm);
  const clips = buildAnimationClips(sk, target.isBoss, decimated.positions, skinWeights);

  const texJobs = [];
  if (raw.textures.baseColor) texJobs.push({ key: `${target.id}_bc`, buf: raw.textures.baseColor.data, mime: raw.textures.baseColor.mime, size: target.albedoSize });
  if (raw.textures.metallicRoughness) texJobs.push({ key: `${target.id}_mr`, buf: raw.textures.metallicRoughness.data, mime: raw.textures.metallicRoughness.mime, size: target.extraTexSize });
  if (raw.textures.emissive) texJobs.push({ key: `${target.id}_em`, buf: raw.textures.emissive.data, mime: raw.textures.emissive.mime, size: target.extraTexSize });

  const resized = resizeTexturesBatch(texJobs);
  const texOut = {
    baseColor: resized[`${target.id}_bc`],
    metallicRoughness: resized[`${target.id}_mr`],
    emissive: resized[`${target.id}_em`],
  };

  const outBytes = writeGlb({
    outPath,
    name: target.id,
    decimated,
    skinWeights,
    sk,
    texOut,
    pbrFactors: raw.pbrFactors,
    clips,
    emissiveBoost: target.emissiveBoost,
    minAmbientColor: target.minAmbientColor,
  });

  console.log(`  Exported: ${target.outFile} | Size: ${(outBytes / 1048576).toFixed(2)} MB | Bones: ${BONE_NAMES.length} | Clips: ${clips.map((c) => c.name).join(', ')}`);
}

fs.rmSync(TMP_TEX_DIR, { recursive: true, force: true });
console.log('\nMeshopt Pipeline COMPLETE!');
