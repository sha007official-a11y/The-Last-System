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

/**
 * Shared Three.js browser preview runner for animation-only Mixamo retarget tests.
 * Loads original Male_Ranger.gltf + source FBX, retargets, exports animation-only GLB,
 * reloads the GLB via GLTFLoader, and binds it onto the untouched original Male_Ranger.
 *
 * @param {object} config
 * @param {string} config.fbxUrl
 * @param {string} config.clipName
 * @param {string} config.outputFilename
 * @param {boolean} [config.stripForwardZ]
 * @param {boolean} [config.centerHorizontally]
 * @param {string} [config.windowResultKey]
 */
export async function runAnimationOnlyPreview({
  fbxUrl,
  clipName,
  outputFilename,
  stripForwardZ = true,
  stripLateralX = false,
  centerHorizontally = false,
  skipGroundCalibration = false,
  windowResultKey = '__ANIM_RETARGET_RESULT__',
}) {
  const statusEl = document.getElementById('status');
  const diagEl = document.getElementById('diagnostics');
  const downloadBtn = document.getElementById('download-glb-btn');
  const pauseBtn = document.getElementById('toggle-play-btn');
  const speedInput = document.getElementById('speed-slider');
  const canvas = document.getElementById('preview-canvas');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(2.2, 1.35, 3.0);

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

  statusEl.textContent = `Loading original Male_Ranger.gltf & ${fbxUrl.split('/').pop()}...`;

  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const [rangerGltf, fbxGroup] = await Promise.all([
    gltfLoader.loadAsync(RANGER_GLTF_URL),
    fbxLoader.loadAsync(fbxUrl),
  ]);

  const originalRangerModel = cloneSkinned(rangerGltf.scene);
  prepareRangerMaterials(originalRangerModel);

  const retargetSourceModel = cloneSkinned(rangerGltf.scene);
  statusEl.textContent = `Retargeting ${clipName} to Male Ranger & exporting animation-only GLB...`;
  const { clip, diagnostics } = retargetMixamoClipToRanger(retargetSourceModel, fbxGroup, {
    clipName,
    stripForwardZ,
    stripLateralX,
    centerHorizontally,
    skipGroundCalibration,
  });

  const animGlbBuffer = await exportAnimationOnlyGlb(retargetSourceModel, clip);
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
  action.play();

  const pelvis = originalRangerModel.getObjectByName('pelvis');
  const pSample = new THREE.Vector3();
  mixer.setTime(0);
  originalRangerModel.updateMatrixWorld(true);
  pelvis.getWorldPosition(pSample);
  const z0 = pSample.z;

  let maxDriftZ = 0;
  for (let i = 0; i <= 16; i++) {
    mixer.setTime((i / 16) * reloadedClip.duration);
    originalRangerModel.updateMatrixWorld(true);
    pelvis.getWorldPosition(pSample);
    maxDriftZ = Math.max(maxDriftZ, Math.abs(pSample.z - z0));
  }
  mixer.setTime(0);

  const fullDiagnostics = {
    ...diagnostics,
    exportedAnimOnlyGlbBytes: animGlbBuffer.byteLength,
    exportedAnimOnlyGlbKB: Number((animGlbBuffer.byteLength / 1024).toFixed(2)),
    exportedMeshCount,
    reloadedClips: reloadedAnimGltf.animations.length,
    reloadedClipName: reloadedClip?.name,
    reloadedDuration: Number((reloadedClip?.duration || 0).toFixed(4)),
    hipZStart: Number(z0.toFixed(4)),
    rootMotionDriftZ: Number(maxDriftZ.toFixed(4)),
  };

  window[windowResultKey] = fullDiagnostics;
  statusEl.textContent = `Previewing Original Male_Ranger.gltf + Animation-Only ${outputFilename}`;
  diagEl.textContent = JSON.stringify(fullDiagnostics, null, 2);

  downloadBtn.disabled = false;
  downloadBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = animUrl;
    a.download = outputFilename;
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
