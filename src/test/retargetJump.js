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

const JUMP_FBX_URL = '/assets/characters/test/Jump.fbx';

async function init() {
  const statusEl = document.getElementById('status');
  const diagEl = document.getElementById('diagnostics');
  const downloadBtn = document.getElementById('download-glb-btn');
  const pauseBtn = document.getElementById('toggle-play-btn');
  const modeBtn = document.getElementById('toggle-mode-btn');
  const speedInput = document.getElementById('speed-slider');
  const canvas = document.getElementById('preview-canvas');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(2.4, 1.4, 3.2);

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

  const grid = new THREE.GridHelper(10, 20, 0x60a5fa, 0x1e293b);
  grid.position.y = 0.004;
  scene.add(grid);

  statusEl.textContent = 'Loading original Male_Ranger.gltf & Jump.fbx...';

  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const [rangerGltf, fbxGroup] = await Promise.all([
    gltfLoader.loadAsync(RANGER_GLTF_URL),
    fbxLoader.loadAsync(JUMP_FBX_URL),
  ]);

  const originalRangerModel = cloneSkinned(rangerGltf.scene);
  prepareRangerMaterials(originalRangerModel);

  const retargetSourceA = cloneSkinned(rangerGltf.scene);
  const retargetSourceB = cloneSkinned(rangerGltf.scene);

  statusEl.textContent = 'Retargeting Mixamo Jump to Male Ranger & exporting animation-only GLB...';

  // Clip 0: Full jump cycle (horizontal XZ drift removed, natural crouch + vertical arc + landing preserved)
  const fullResult = retargetMixamoClipToRanger(retargetSourceA, fbxGroup, {
    clipName: 'Jump_Cycle',
    stripForwardZ: true,
    stripLateralX: true,
    clampUpwardVerticalRoot: false,
  });

  // Clip 1: Skeletal pose with upward vertical root lift separated (for physics-driven jump height)
  const separatedResult = retargetMixamoClipToRanger(retargetSourceB, fbxGroup, {
    clipName: 'Jump_SkeletalOnly',
    stripForwardZ: true,
    stripLateralX: true,
    clampUpwardVerticalRoot: true,
  });

  const animGlbBuffer = await exportAnimationOnlyGlb(retargetSourceA, [
    fullResult.clip,
    separatedResult.clip,
  ]);
  const animBlob = new Blob([animGlbBuffer], { type: 'model/gltf-binary' });
  const animUrl = URL.createObjectURL(animBlob);

  const reloadedAnimGltf = await gltfLoader.loadAsync(animUrl);
  let exportedMeshCount = 0;
  reloadedAnimGltf.scene.traverse((n) => {
    if (n.isMesh) exportedMeshCount += 1;
  });

  scene.add(originalRangerModel);

  const clips = reloadedAnimGltf.animations;
  const mixer = new THREE.AnimationMixer(originalRangerModel);
  const actions = clips.map((c) => mixer.clipAction(c));
  let activeIndex = 0;
  actions[0].play();

  // Measure horizontal drift, vertical range, and start/end pose return on Clip 0
  const pelvis = originalRangerModel.getObjectByName('pelvis');
  const pSample = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  let maxDriftXZ = 0;

  mixer.setTime(0);
  originalRangerModel.updateMatrixWorld(true);
  pelvis.getWorldPosition(pSample);
  const startY = pSample.y;

  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    mixer.setTime((i / steps) * clips[0].duration);
    originalRangerModel.updateMatrixWorld(true);
    pelvis.getWorldPosition(pSample);
    minY = Math.min(minY, pSample.y);
    maxY = Math.max(maxY, pSample.y);
    maxDriftXZ = Math.max(maxDriftXZ, Math.hypot(pSample.x, pSample.z));
  }
  const endY = pSample.y;
  mixer.setTime(0);

  const fullDiagnostics = {
    mappedBones: fullResult.diagnostics.mappedBones,
    hipScale: fullResult.diagnostics.hipScale,
    duration: fullResult.diagnostics.duration,
    trackCount: fullResult.diagnostics.trackCount,
    minFootJointYBeforeCalib: fullResult.diagnostics.minFootJointYBeforeCalib,
    groundAdjustY: fullResult.diagnostics.groundAdjustY,
    separatedVerticalLiftMax: separatedResult.diagnostics.separatedVerticalLiftMax,
    exportedAnimOnlyGlbBytes: animGlbBuffer.byteLength,
    exportedAnimOnlyGlbKB: Number((animGlbBuffer.byteLength / 1024).toFixed(2)),
    exportedMeshCount,
    reloadedClips: clips.map((c) => c.name),
    reloadedDuration: Number(clips[0].duration.toFixed(4)),
    pelvisStartY: Number(startY.toFixed(4)),
    pelvisMinY: Number(minY.toFixed(4)),
    pelvisMaxY: Number(maxY.toFixed(4)),
    pelvisEndY: Number(endY.toFixed(4)),
    startEndReturnDeltaY: Number(Math.abs(endY - startY).toFixed(4)),
    maxDriftXZMeters: Number(maxDriftXZ.toFixed(4)),
  };

  window.__JUMP_RETARGET_RESULT__ = fullDiagnostics;
  statusEl.textContent =
    'Previewing Original Male_Ranger.gltf + Animation-Only Male_Ranger_Jump_Anim.glb';
  diagEl.textContent = JSON.stringify(fullDiagnostics, null, 2);

  downloadBtn.disabled = false;
  downloadBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = animUrl;
    a.download = 'Male_Ranger_Jump_Anim.glb';
    a.click();
  });

  modeBtn.disabled = false;
  modeBtn.addEventListener('click', () => {
    const nextIdx = (activeIndex + 1) % actions.length;
    actions[activeIndex].stop();
    activeIndex = nextIdx;
    actions[activeIndex].reset().setEffectiveTimeScale(Number(speedInput.value)).play();
    modeBtn.textContent = `Clip: ${clips[activeIndex].name}`;
  });

  let isPlaying = true;
  pauseBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    actions[activeIndex].paused = !isPlaying;
    pauseBtn.textContent = isPlaying ? 'Pause' : 'Play';
  });

  speedInput.addEventListener('input', () => {
    actions[activeIndex].setEffectiveTimeScale(Number(speedInput.value));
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
    mixer.update(delta);
    controls.update();
    renderer.render(scene, camera);
  }
  animate();
}

init().catch((err) => {
  console.error('Jump retarget preview failed:', err);
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = `ERROR: ${err.message}`;
});
