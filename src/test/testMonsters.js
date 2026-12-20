import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  MonsterAnimationController,
  MonsterAnimState,
  prepareMonsterMaterials,
  retargetUalClipsToMonster,
  UAL1_MONSTER_GLB_URL,
} from '../combat/MonsterAnimation.js';

const IMP_GLB_URL = '/assets/monsters/bestiary/Imp.glb';
const PUGLIN_GLB_URL = '/assets/monsters/bestiary/Puglin.glb';

async function init() {
  const statusEl = document.getElementById('status');
  const diagEl = document.getElementById('diagnostics');
  const canvas = document.getElementById('preview-canvas');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1020);

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(0.2, 1.8, 4.4);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.85, 0);
  controls.enableDamping = true;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xc7d2fe, 0x1e1b4b, 1.5));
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

  statusEl.textContent = 'Loading Imp.glb, Puglin.glb & UAL1_Standard.glb...';

  const loader = new GLTFLoader();
  const [impGltf, puglinGltf, ualGltf] = await Promise.all([
    loader.loadAsync(IMP_GLB_URL),
    loader.loadAsync(PUGLIN_GLB_URL),
    loader.loadAsync(UAL1_MONSTER_GLB_URL),
  ]);

  const puglinModel = cloneSkinned(puglinGltf.scene);
  prepareMonsterMaterials(puglinModel);
  puglinModel.position.set(-1.1, 0, 0);
  scene.add(puglinModel);

  const impModel = cloneSkinned(impGltf.scene);
  prepareMonsterMaterials(impModel);
  impModel.position.set(1.1, 0, 0);
  scene.add(impModel);

  const puglinRetarget = retargetUalClipsToMonster(
    cloneSkinned(puglinGltf.scene),
    ualGltf.scene,
    ualGltf.animations
  );
  const impRetarget = retargetUalClipsToMonster(
    cloneSkinned(impGltf.scene),
    ualGltf.scene,
    ualGltf.animations
  );

  const puglinCtrl = new MonsterAnimationController(puglinModel, puglinRetarget.clips);
  const impCtrl = new MonsterAnimationController(impModel, impRetarget.clips);

  const boxP = new THREE.Box3().setFromObject(puglinModel);
  const boxI = new THREE.Box3().setFromObject(impModel);

  const report = {
    puglin: {
      boundsMinY: Number(boxP.min.y.toFixed(4)),
      boundsMaxY: Number(boxP.max.y.toFixed(4)),
      ...puglinRetarget.diagnostics,
    },
    imp: {
      boundsMinY: Number(boxI.min.y.toFixed(4)),
      boundsMaxY: Number(boxI.max.y.toFixed(4)),
      ...impRetarget.diagnostics,
    },
  };

  diagEl.textContent = JSON.stringify(report, null, 2);
  statusEl.textContent = 'Ready — Puglin.glb (left) & Imp.glb (right) retargeted via UAL1_Standard.glb.';

  const bindStateBtn = (id, state) => {
    document.getElementById(id)?.addEventListener('click', () => {
      if (state === MonsterAnimState.HIT) {
        puglinCtrl.resetToIdle();
        impCtrl.resetToIdle();
        puglinCtrl.playHitReaction();
        impCtrl.playHitReaction();
        return;
      }
      if (state === MonsterAnimState.DEAD) {
        puglinCtrl.playDeath();
        impCtrl.playDeath();
        return;
      }
      puglinCtrl.resetToIdle();
      impCtrl.resetToIdle();
      puglinCtrl.playState(state, { forceRestart: true });
      impCtrl.playState(state, { forceRestart: true });
    });
  };

  bindStateBtn('btn-idle', MonsterAnimState.IDLE);
  bindStateBtn('btn-chase', MonsterAnimState.CHASE);
  bindStateBtn('btn-attack', MonsterAnimState.ATTACK);
  bindStateBtn('btn-hit', MonsterAnimState.HIT);
  bindStateBtn('btn-dead', MonsterAnimState.DEAD);

  const gl = renderer.getContext();
  let isSoftware = false;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      isSoftware = /swiftshader|llvmpipe|software|basic render/i.test(
        String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      );
    }
  } catch {
    isSoftware = false;
  }

  const clock = new THREE.Clock();
  function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    puglinCtrl.mixer.update(dt);
    impCtrl.mixer.update(dt);
    controls.update();
    renderer.render(scene, camera);

    if (isSoftware) {
      window.setTimeout(() => requestAnimationFrame(animate), 160);
    } else {
      requestAnimationFrame(animate);
    }
  }
  animate();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

init().catch((err) => {
  console.error(err);
  document.getElementById('status').textContent = `Error: ${err.message}`;
});
