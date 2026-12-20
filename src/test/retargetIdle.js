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

const IDLE_FBX_URL = '/assets/characters/test/Idle.fbx';

async function init() {
  const statusEl = document.getElementById('status');
  const diagEl = document.getElementById('diagnostics');
  const downloadBtn = document.getElementById('download-glb-btn');
  const pauseBtn = document.getElementById('toggle-play-btn');
  const speedInput = document.getElementById('speed-slider');
  const canvas = document.getElementById('preview-canvas');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(1.8, 1.35, 2.8);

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

  statusEl.textContent = 'Loading original Male_Ranger.gltf & Idle.fbx...';

  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const [rangerGltf, fbxGroup] = await Promise.all([
    gltfLoader.loadAsync(RANGER_GLTF_URL),
    fbxLoader.loadAsync(IDLE_FBX_URL),
  ]);

  // Keep a pristine clone of original Male_Ranger.gltf for runtime preview
  const originalRangerModel = cloneSkinned(rangerGltf.scene);
  prepareRangerMaterials(originalRangerModel);

  const retargetSourceModel = cloneSkinned(rangerGltf.scene);
  statusEl.textContent = 'Retargeting Mixamo Idle to Male Ranger & exporting animation-only GLB...';
  const { clip, diagnostics } = retargetMixamoClipToRanger(retargetSourceModel, fbxGroup, {
    clipName: 'Idle_InPlace',
    stripForwardZ: false,
    centerHorizontally: true,
  });

  // Export lightweight animation-only GLB (no meshes or textures duplicated)
  const animGlbBuffer = await exportAnimationOnlyGlb(retargetSourceModel, clip);
  const animBlob = new Blob([animGlbBuffer], { type: 'model/gltf-binary' });
  const animUrl = URL.createObjectURL(animBlob);

  // Reload the animation-only GLB via GLTFLoader and bind its clip to original Male_Ranger.gltf
  const reloadedAnimGltf = await gltfLoader.loadAsync(animUrl);
  let exportedMeshCount = 0;
  reloadedAnimGltf.scene.traverse((n) => {
    if (n.isMesh) exportedMeshCount += 1;
  });

  const idleClip = reloadedAnimGltf.animations[0];
  scene.add(originalRangerModel);

  const mixer = new THREE.AnimationMixer(originalRangerModel);
  const action = mixer.clipAction(idleClip);
  action.play();

  // Measure horizontal drift and loop endpoint continuity
  const pelvis = originalRangerModel.getObjectByName('pelvis');
  const pSample = new THREE.Vector3();
  mixer.setTime(0);
  originalRangerModel.updateMatrixWorld(true);
  pelvis.getWorldPosition(pSample);
  const startPos = pSample.clone();

  let maxDriftXZ = 0;
  for (let i = 0; i <= 16; i++) {
    mixer.setTime((i / 16) * idleClip.duration);
    originalRangerModel.updateMatrixWorld(true);
    pelvis.getWorldPosition(pSample);
    const d = Math.hypot(pSample.x - startPos.x, pSample.z - startPos.z);
    if (d > maxDriftXZ) maxDriftXZ = d;
  }
  mixer.setTime(0);

  const fullDiagnostics = {
    ...diagnostics,
    exportedAnimOnlyGlbBytes: animGlbBuffer.byteLength,
    exportedAnimOnlyGlbKB: Number((animGlbBuffer.byteLength / 1024).toFixed(2)),
    exportedMeshCount,
    reloadedClips: reloadedAnimGltf.animations.length,
    reloadedClipName: idleClip?.name,
    reloadedDuration: Number((idleClip?.duration || 0).toFixed(4)),
    maxPelvisDriftXZMeters: Number(maxDriftXZ.toFixed(4)),
  };

  window.__IDLE_RETARGET_RESULT__ = fullDiagnostics;
  statusEl.textContent =
    'Previewing Original Male_Ranger.gltf + Animation-Only Male_Ranger_Idle_Anim.glb';
  diagEl.textContent = JSON.stringify(fullDiagnostics, null, 2);

  downloadBtn.disabled = false;
  downloadBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = animUrl;
    a.download = 'Male_Ranger_Idle_Anim.glb';
    a.click();
  });

  let isPlaying = true;
  pauseBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    action.paused = !isPlaying;
    pauseBtn.textContent = isPlaying ? 'Pause' : 'Play';
  });

  speedInput.addEventListener('input', () => {
    action.setEffectiveTimeScale(Number(speedInput.value));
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
  console.error('Idle retarget preview failed:', err);
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = `ERROR: ${err.message}`;
});
