import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  RANGER_GLTF_URL,
  prepareRangerMaterials,
  retargetMixamoClipToRanger,
  exportAnimationOnlyGlb,
} from './retargetHelper.js';

const LANDING_FBX_URL = '/assets/characters/test/Landing.fbx';

async function init() {
  const statusEl = document.getElementById('status');
  const diagEl = document.getElementById('diagnostics');
  const downloadBtn = document.getElementById('download-glb-btn');
  const replayBtn = document.getElementById('replay-btn');
  const pauseBtn = document.getElementById('toggle-play-btn');
  const loopBtn = document.getElementById('toggle-loop-btn');
  const speedInput = document.getElementById('speed-slider');
  const scrubInput = document.getElementById('scrub-slider');
  const canvas = document.getElementById('preview-canvas');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(2.5, 1.5, 3.4);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.0, 0);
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

  const grid = new THREE.GridHelper(10, 20, 0x38bdf8, 0x1e293b);
  grid.position.y = 0.004;
  scene.add(grid);

  statusEl.textContent = 'Loading original Male_Ranger.gltf & Landing.fbx...';

  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const [rangerGltf, fbxGroup] = await Promise.all([
    gltfLoader.loadAsync(RANGER_GLTF_URL),
    fbxLoader.loadAsync(LANDING_FBX_URL),
  ]);

  const originalRangerModel = cloneSkinned(rangerGltf.scene);
  prepareRangerMaterials(originalRangerModel);

  const retargetSource = cloneSkinned(rangerGltf.scene);
  statusEl.textContent = 'Retargeting Mixamo Landing to Male Ranger & exporting animation-only GLB...';

  // Preserve hip counterbalance (X/Z) so planted feet stay anchored without sliding across the floor,
  // and preserve the distinct airborne-start to upright-standing end pose (enforceLoopEndpoints: false).
  const { clip, diagnostics } = retargetMixamoClipToRanger(retargetSource, fbxGroup, {
    clipName: 'Landing',
    stripForwardZ: false,
    stripLateralX: false,
    centerHorizontally: false,
    enforceLoopEndpoints: false,
  });

  const animGlbBuffer = await exportAnimationOnlyGlb(retargetSource, clip);
  const animBlob = new Blob([animGlbBuffer], { type: 'model/gltf-binary' });
  const animUrl = URL.createObjectURL(animBlob);

  const reloadedAnimGltf = await gltfLoader.loadAsync(animUrl);
  let exportedMeshCount = 0;
  reloadedAnimGltf.scene.traverse((n) => {
    if (n.isMesh) exportedMeshCount += 1;
  });

  const reloadedClip = reloadedAnimGltf.animations[0];
  scene.add(originalRangerModel);

  const mixer = new THREE.AnimationMixer(originalRangerModel);
  const action = mixer.clipAction(reloadedClip);
  action.setLoop(THREE.LoopOnce);
  action.clampWhenFinished = true;
  action.play();

  // Measure pelvis trajectory, foot grounding, and planted foot stability on the reloaded clip
  const pelvis = originalRangerModel.getObjectByName('pelvis');
  const ballL = originalRangerModel.getObjectByName('ball_l');
  const ballR = originalRangerModel.getObjectByName('ball_r');
  const footL = originalRangerModel.getObjectByName('foot_l');
  const footR = originalRangerModel.getObjectByName('foot_r');

  const pSample = new THREE.Vector3();
  const bLSample = new THREE.Vector3();
  const bRSample = new THREE.Vector3();
  const fLSample = new THREE.Vector3();
  const fRSample = new THREE.Vector3();

  originalRangerModel.updateMatrixWorld(true);
  const restBallY = new THREE.Vector3();
  ballL.getWorldPosition(restBallY);
  const soleOffset = restBallY.y;

  mixer.setTime(0);
  originalRangerModel.updateMatrixWorld(true);
  pelvis.getWorldPosition(pSample);
  const startY = pSample.y;
  const startXZ = [Number(pSample.x.toFixed(4)), Number(pSample.z.toFixed(4))];

  let minY = Infinity;
  let maxXZFromOrigin = 0;
  let plantedBallL0 = null;
  let plantedBallR0 = null;
  let maxPlantedFootSlideXZ = 0;
  let minPlantedFootJointY = Infinity;
  let impactY = 0;

  const sampleCount = 42;
  for (let i = 0; i <= sampleCount; i++) {
    const t = Math.min((i / sampleCount) * reloadedClip.duration, reloadedClip.duration - 1e-4);
    mixer.setTime(t);
    originalRangerModel.updateMatrixWorld(true);

    pelvis.getWorldPosition(pSample);
    ballL.getWorldPosition(bLSample);
    ballR.getWorldPosition(bRSample);
    footL.getWorldPosition(fLSample);
    footR.getWorldPosition(fRSample);

    minY = Math.min(minY, pSample.y);
    maxXZFromOrigin = Math.max(maxXZFromOrigin, Math.hypot(pSample.x, pSample.z));
    if (Math.abs(t - 0.55) < 0.04) impactY = pSample.y;

    // Planted phase after initial ground contact (~0.50s .. 2.10s)
    if (t >= 0.5) {
      if (!plantedBallL0) {
        plantedBallL0 = bLSample.clone();
        plantedBallR0 = bRSample.clone();
      } else {
        maxPlantedFootSlideXZ = Math.max(
          maxPlantedFootSlideXZ,
          Math.hypot(bLSample.x - plantedBallL0.x, bLSample.z - plantedBallL0.z),
          Math.hypot(bRSample.x - plantedBallR0.x, bRSample.z - plantedBallR0.z)
        );
      }
      minPlantedFootJointY = Math.min(
        minPlantedFootJointY,
        bLSample.y,
        bRSample.y,
        fLSample.y,
        fRSample.y
      );
    }
  }

  const endY = pSample.y;
  const endXZ = [Number(pSample.x.toFixed(4)), Number(pSample.z.toFixed(4))];
  const endBallLY = Number(bLSample.y.toFixed(4));
  const endBallRY = Number(bRSample.y.toFixed(4));

  mixer.setTime(0);
  scrubInput.max = String(reloadedClip.duration);

  const fullDiagnostics = {
    ...diagnostics,
    exportedAnimOnlyGlbBytes: animGlbBuffer.byteLength,
    exportedAnimOnlyGlbKB: Number((animGlbBuffer.byteLength / 1024).toFixed(2)),
    exportedMeshCount,
    reloadedClips: reloadedAnimGltf.animations.length,
    reloadedClipName: reloadedClip?.name,
    reloadedDuration: Number((reloadedClip?.duration || 0).toFixed(4)),
    pelvisStartY: Number(startY.toFixed(4)),
    pelvisImpactMinY: Number(minY.toFixed(4)),
    pelvisMidImpactY: Number(impactY.toFixed(4)),
    pelvisEndY: Number(endY.toFixed(4)),
    pelvisStartXZ: startXZ,
    pelvisEndXZ: endXZ,
    maxPelvisOffsetXZ: Number(maxXZFromOrigin.toFixed(4)),
    maxPlantedFootSlideXZ: Number(maxPlantedFootSlideXZ.toFixed(4)),
    minPlantedFootJointY: Number(minPlantedFootJointY.toFixed(4)),
    soleOffsetRefY: Number(soleOffset.toFixed(4)),
    endBallLY,
    endBallRY,
  };

  window.__LANDING_RETARGET_RESULT__ = fullDiagnostics;
  statusEl.textContent =
    'Previewing Original Male_Ranger.gltf + Animation-Only Male_Ranger_Landing_Anim.glb';
  diagEl.textContent = JSON.stringify(fullDiagnostics, null, 2);

  downloadBtn.disabled = false;
  downloadBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = animUrl;
    a.download = 'Male_Ranger_Landing_Anim.glb';
    a.click();
  });

  let isPlaying = true;
  let autoReplay = true;
  let holdElapsed = 0;
  const HOLD_AFTER_FINISH_SEC = 0.85;

  function restartLanding() {
    holdElapsed = 0;
    action.reset();
    action.setLoop(THREE.LoopOnce);
    action.clampWhenFinished = true;
    action.setEffectiveTimeScale(Number(speedInput.value));
    action.paused = false;
    action.play();
    isPlaying = true;
    pauseBtn.textContent = 'Pause';
  }

  replayBtn.addEventListener('click', restartLanding);

  pauseBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    action.paused = !isPlaying;
    pauseBtn.textContent = isPlaying ? 'Pause' : 'Play';
  });

  loopBtn.addEventListener('click', () => {
    autoReplay = !autoReplay;
    loopBtn.textContent = autoReplay ? 'Mode: Auto-Replay' : 'Mode: Play Once';
  });

  speedInput.addEventListener('input', () => {
    action.setEffectiveTimeScale(Number(speedInput.value));
  });

  scrubInput.addEventListener('input', () => {
    isPlaying = false;
    action.paused = true;
    pauseBtn.textContent = 'Play';
    const t = Math.min(Number(scrubInput.value), reloadedClip.duration - 1e-4);
    action.time = t;
    mixer.update(0);
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    if (isPlaying) {
      mixer.update(delta);
      scrubInput.value = action.time.toFixed(2);
      if (autoReplay && action.time >= reloadedClip.duration - 1e-4) {
        holdElapsed += delta;
        if (holdElapsed >= HOLD_AFTER_FINISH_SEC) {
          restartLanding();
        }
      }
    }
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
}

init().catch((err) => {
  console.error('Landing retarget preview failed:', err);
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = `ERROR: ${err.message}`;
});
