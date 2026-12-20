import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  RANGER_GLTF_URL,
  prepareRangerMaterials,
  retargetMixamoClipToRanger,
} from './retargetHelper.js';

const WALKING_FBX_URL = '/assets/characters/test/Walking.fbx';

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
  camera.position.set(2.1, 1.35, 3.0);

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

  statusEl.textContent = 'Loading Male_Ranger.gltf & Walking.fbx...';

  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const [rangerGltf, fbxGroup] = await Promise.all([
    gltfLoader.loadAsync(RANGER_GLTF_URL),
    fbxLoader.loadAsync(WALKING_FBX_URL),
  ]);

  const rangerRoot = rangerGltf.scene;
  prepareRangerMaterials(rangerRoot);

  statusEl.textContent = 'Retargeting Mixamo walk to Male Ranger & exporting GLB...';
  const { clip, diagnostics } = retargetMixamoClipToRanger(rangerRoot, fbxGroup, {
    clipName: 'Walk_InPlace',
    stripForwardZ: true,
  });

  const exporter = new GLTFExporter();
  const glbBuffer = await exporter.parseAsync(rangerRoot, {
    binary: true,
    animations: [clip],
  });

  const glbBlob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  const glbUrl = URL.createObjectURL(glbBlob);
  const reloadedGltf = await gltfLoader.loadAsync(glbUrl);
  const previewModel = reloadedGltf.scene;
  prepareRangerMaterials(previewModel);
  scene.add(previewModel);

  const reloadedClip = reloadedGltf.animations[0];
  const mixer = new THREE.AnimationMixer(previewModel);
  const action = mixer.clipAction(reloadedClip);
  action.play();

  const pelvisOut = previewModel.getObjectByName('pelvis');
  const pelvisPosSample = new THREE.Vector3();
  mixer.setTime(0);
  previewModel.updateMatrixWorld(true);
  pelvisOut.getWorldPosition(pelvisPosSample);
  const z0 = pelvisPosSample.z;
  mixer.setTime(reloadedClip.duration * 0.5);
  previewModel.updateMatrixWorld(true);
  pelvisOut.getWorldPosition(pelvisPosSample);
  const zMid = pelvisPosSample.z;
  mixer.setTime(0);

  const fullDiagnostics = {
    ...diagnostics,
    exportedGlbBytes: glbBuffer.byteLength,
    reloadedClips: reloadedGltf.animations.length,
    reloadedClipName: reloadedClip?.name,
    reloadedDuration: Number((reloadedClip?.duration || 0).toFixed(4)),
    hipZStart: Number(z0.toFixed(4)),
    hipZMid: Number(zMid.toFixed(4)),
    rootMotionDriftZ: Number(Math.abs(zMid - z0).toFixed(4)),
  };

  window.__WALK_RETARGET_RESULT__ = fullDiagnostics;
  statusEl.textContent = 'Previewing Exported Male_Ranger_Walking_Test.glb (Reloaded via GLTFLoader)';
  diagEl.textContent = JSON.stringify(fullDiagnostics, null, 2);

  downloadBtn.disabled = false;
  downloadBtn.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = glbUrl;
    a.download = 'Male_Ranger_Walking_Test.glb';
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
  console.error('Retarget preview failed:', err);
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = `ERROR: ${err.message}`;
});
