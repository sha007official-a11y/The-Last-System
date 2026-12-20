import { runAnimationOnlyPreview } from './animPreviewPage.js';

runAnimationOnlyPreview({
  fbxUrl: '/assets/characters/test/Sprint.fbx',
  clipName: 'Sprint_InPlace',
  outputFilename: 'Male_Ranger_Sprint_Anim.glb',
  stripForwardZ: true,
  centerHorizontally: false,
  windowResultKey: '__SPRINT_RETARGET_RESULT__',
}).catch((err) => {
  console.error('Sprint retarget preview failed:', err);
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = `ERROR: ${err.message}`;
});
