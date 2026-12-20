import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyDarkHoodedStyle } from '../character/applyDarkHoodedStyle.js';
import {
  RANGER_GLTF_URL,
  prepareRangerMaterials,
  retargetMixamoClipToRanger,
  exportAnimationOnlyGlb,
} from './retargetHelper.js';

const COMBAT_FBX_SPECS = [
  {
    key: 'SWORD_SLASH',
    label: '1. Sword & Shield Slash',
    fbxUrl: '/assets/characters/test/Sword_And_Shield_Slash.fbx',
    clipName: 'Sword_Slash',
    outputFilename: 'Male_Ranger_Sword_Slash_Anim.glb',
    stripForwardZ: true,
    stripLateralX: true,
    centerHorizontally: true,
    skipGroundCalibration: false,
    enforceLoopEndpoints: false,
  },
  {
    key: 'GREAT_SWORD_SLASH',
    label: '2. Great Sword Slash',
    fbxUrl: '/assets/characters/test/Great_Sword_Slash.fbx',
    clipName: 'Great_Sword_Slash',
    outputFilename: 'Male_Ranger_Great_Sword_Slash_Anim.glb',
    stripForwardZ: true,
    stripLateralX: true,
    centerHorizontally: true,
    skipGroundCalibration: false,
    enforceLoopEndpoints: false,
  },
  {
    key: 'SWORD_ATTACK',
    label: '3. Sword & Shield Attack',
    fbxUrl: '/assets/characters/test/Sword_And_Shield_Attack.fbx',
    clipName: 'Sword_Attack',
    outputFilename: 'Male_Ranger_Sword_Attack_Anim.glb',
    stripForwardZ: true,
    stripLateralX: true,
    centerHorizontally: true,
    skipGroundCalibration: false,
    enforceLoopEndpoints: false,
  },
  {
    key: 'HIT_REACTION',
    label: '4. Hit Reaction',
    fbxUrl: '/assets/characters/test/Hit_Reaction.fbx',
    clipName: 'Hit_Reaction',
    outputFilename: 'Male_Ranger_Hit_Anim.glb',
    stripForwardZ: true,
    stripLateralX: true,
    centerHorizontally: true,
    skipGroundCalibration: false,
    enforceLoopEndpoints: false,
  },
  {
    key: 'DYING',
    label: '5. Dying',
    fbxUrl: '/assets/characters/test/Dying.fbx',
    clipName: 'Dying',
    outputFilename: 'Male_Ranger_Dying_Anim.glb',
    stripForwardZ: false,
    stripLateralX: false,
    centerHorizontally: false,
    skipGroundCalibration: true,
    enforceLoopEndpoints: false,
  },
];

function createRunebladeForHand() {
  const bladeGroup = new THREE.Group();
  const hiltMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.3,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x3b82f6,
    emissiveIntensity: 1.0,
    metalness: 0.6,
    roughness: 0.2,
  });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.22, 8), hiltMat);
  handle.position.y = -0.02;
  bladeGroup.add(handle);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.032, 0.055), hiltMat);
  guard.position.y = 0.095;
  bladeGroup.add(guard);

  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.86, 0.018), edgeMat);
  blade.position.y = 0.54;
  bladeGroup.add(blade);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.16, 4), edgeMat);
  tip.position.y = 1.04;
  tip.rotation.y = Math.PI / 4;
  bladeGroup.add(tip);

  bladeGroup.position.set(-0.012, 0.088, 0.022);
  bladeGroup.rotation.set(1.36, 0.08, -0.18);
  return bladeGroup;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function init() {
  const statusEl = document.getElementById('status');
  const diagEl = document.getElementById('diagnostics');
  const btnContainer = document.getElementById('clip-buttons');
  const replayBtn = document.getElementById('replay-btn');
  const returnIdleBtn = document.getElementById('return-idle-btn');
  const pauseBtn = document.getElementById('toggle-play-btn');
  const speedSlider = document.getElementById('speed-slider');
  const scrubSlider = document.getElementById('scrub-slider');
  const canvas = document.getElementById('preview-canvas');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(1.9, 1.45, 2.8);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.95, 0);
  controls.enableDamping = true;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xc7d2fe, 0x1e1b4b, 1.4));
  const dirLight = new THREE.DirectionalLight(0xffffff, 2.2);
  dirLight.position.set(3, 6, 4);
  dirLight.castShadow = true;
  scene.add(dirLight);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(6, 48),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(10, 20, 0x60a5fa, 0x1e293b);
  grid.position.y = 0.004;
  scene.add(grid);

  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  statusEl.textContent = 'Loading Male_Ranger.gltf, Idle GLB & 5 combat FBXs...';
  const [rangerGltf, idleGltf, ...fbxGroups] = await Promise.all([
    gltfLoader.loadAsync(RANGER_GLTF_URL),
    gltfLoader.loadAsync('/assets/characters/test/Male_Ranger_Idle_Anim.glb'),
    ...COMBAT_FBX_SPECS.map((s) => fbxLoader.loadAsync(s.fbxUrl)),
  ]);

  const rangerModel = cloneSkinned(rangerGltf.scene);
  prepareRangerMaterials(rangerModel);
  applyDarkHoodedStyle(rangerModel);
  scene.add(rangerModel);

  // Attach actual Runeblade onto `hand_r`
  const rightHand = rangerModel.getObjectByName('hand_r');
  const swordMesh = createRunebladeForHand();
  if (rightHand) {
    rightHand.add(swordMesh);
  }

  const mixer = new THREE.AnimationMixer(rangerModel);
  const actions = {};
  const results = {};
  const exportedBuffers = {};

  const idleClip = idleGltf.animations[0];
  actions.IDLE = mixer.clipAction(idleClip);
  actions.IDLE.setLoop(THREE.LoopRepeat, Infinity);
  results.IDLE = {
    key: 'IDLE',
    label: '0. Idle (Verified)',
    duration: Number(idleClip.duration.toFixed(3)),
    tracks: idleClip.tracks.length,
    exportedMeshCount: 0,
  };

  for (let i = 0; i < COMBAT_FBX_SPECS.length; i++) {
    const spec = COMBAT_FBX_SPECS[i];
    const retargetSource = cloneSkinned(rangerGltf.scene);
    const { clip, diagnostics } = retargetMixamoClipToRanger(retargetSource, fbxGroups[i], spec);

    const glbBuffer = await exportAnimationOnlyGlb(retargetSource, clip);
    exportedBuffers[spec.key] = {
      filename: spec.outputFilename,
      bytes: glbBuffer.byteLength,
      buffer: glbBuffer,
    };

    const blobUrl = URL.createObjectURL(new Blob([glbBuffer], { type: 'model/gltf-binary' }));
    const reloaded = await gltfLoader.loadAsync(blobUrl);
    URL.revokeObjectURL(blobUrl);

    let exportedMeshCount = 0;
    reloaded.scene.traverse((n) => {
      if (n.isMesh) exportedMeshCount += 1;
    });

    const reloadedClip = reloaded.animations[0];
    const act = mixer.clipAction(reloadedClip);
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    actions[spec.key] = act;

    results[spec.key] = {
      key: spec.key,
      label: spec.label,
      outputFilename: spec.outputFilename,
      glbBytes: glbBuffer.byteLength,
      exportedMeshCount,
      ...diagnostics,
    };
  }

  let activeKey = 'IDLE';
  let paused = false;
  let playbackSpeed = 1.0;
  let autoReturnToIdle = false;

  const pelvis = rangerModel.getObjectByName('pelvis');
  const footL = rangerModel.getObjectByName('foot_l');
  const footR = rangerModel.getObjectByName('foot_r');
  const tmpVec = new THREE.Vector3();

  function selectAnimation(key, { returnToIdle = false } = {}) {
    if (!actions[key]) return;
    autoReturnToIdle = returnToIdle && key !== 'IDLE';

    const prev = actions[activeKey];
    const next = actions[key];
    activeKey = key;

    next.reset();
    next.setEffectiveTimeScale(playbackSpeed);
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, 0.14, true);
    }

    const dur = next.getClip().duration;
    scrubSlider.max = String(dur.toFixed(2));
    scrubSlider.value = '0';

    for (const btn of btnContainer.querySelectorAll('button')) {
      btn.classList.toggle('is-active', btn.dataset.key === key);
    }
    updateDiagnostics();
  }

  function updateDiagnostics() {
    rangerModel.updateMatrixWorld(true);
    const pPos = pelvis ? pelvis.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
    const flY = footL ? footL.getWorldPosition(tmpVec).y : 0;
    const frY = footR ? footR.getWorldPosition(tmpVec).y : 0;
    const swordPos = swordMesh.getWorldPosition(new THREE.Vector3());
    const handPos = rightHand ? rightHand.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
    const swordDist = swordPos.distanceTo(handPos);

    diagEl.textContent = JSON.stringify(
      {
        activeKey,
        autoReturnToIdle,
        currentTime: Number((actions[activeKey]?.time || 0).toFixed(3)),
        swordAttachedToBone: Boolean(swordMesh.parent === rightHand),
        swordGripDistFromHandR: Number(swordDist.toFixed(4)),
        pelvisWorld: [pPos.x, pPos.y, pPos.z].map((v) => Number(v.toFixed(3))),
        footL_Y: Number(flY.toFixed(3)),
        footR_Y: Number(frY.toFixed(3)),
        clips: results,
      },
      null,
      2
    );
  }

  mixer.addEventListener('finished', (event) => {
    if (autoReturnToIdle && event.action === actions[activeKey] && activeKey !== 'IDLE') {
      selectAnimation('IDLE', { returnToIdle: false });
    }
  });

  // Render clip buttons
  for (const key of ['IDLE', ...COMBAT_FBX_SPECS.map((s) => s.key)]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.key = key;
    btn.textContent = results[key].label;
    btn.addEventListener('click', () => selectAnimation(key));
    btnContainer.appendChild(btn);
  }

  replayBtn.addEventListener('click', () => selectAnimation(activeKey, { returnToIdle: autoReturnToIdle }));
  returnIdleBtn.addEventListener('click', () => {
    const target = activeKey === 'IDLE' ? 'SWORD_SLASH' : activeKey;
    selectAnimation(target, { returnToIdle: true });
  });
  pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  });
  speedSlider.addEventListener('input', () => {
    playbackSpeed = Number(speedSlider.value);
    if (actions[activeKey]) {
      actions[activeKey].setEffectiveTimeScale(playbackSpeed);
    }
  });
  scrubSlider.addEventListener('input', () => {
    paused = true;
    pauseBtn.textContent = 'Resume';
    const act = actions[activeKey];
    if (act) {
      act.time = Number(scrubSlider.value);
      mixer.update(0);
      updateDiagnostics();
    }
  });

  selectAnimation('IDLE');
  statusEl.textContent = 'Ready — 5 Mixamo combat FBXs retargeted & bound onto Male_Ranger + hand_r Runeblade.';

  window.__COMBAT_ANIM_TEST__ = {
    selectAnimation: (k, opts) => selectAnimation(k, opts),
    setTime: (t) => {
      paused = true;
      const act = actions[activeKey];
      if (act) {
        act.time = THREE.MathUtils.clamp(t, 0, act.getClip().duration);
        mixer.update(0);
        updateDiagnostics();
      }
    },
    getExportedGlbBase64: (k) =>
      exportedBuffers[k] ? arrayBufferToBase64(exportedBuffers[k].buffer) : null,
    getDiagnostics: () => ({
      activeKey,
      results,
      swordAttachedToHand: swordMesh.parent === rightHand,
    }),
  };

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    if (!paused) {
      mixer.update(delta);
      const act = actions[activeKey];
      if (act) {
        scrubSlider.value = String(act.time.toFixed(2));
      }
    }
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
}

init().catch((err) => {
  console.error(err);
  const el = document.getElementById('status');
  if (el) el.textContent = `ERROR: ${err.message}`;
});
