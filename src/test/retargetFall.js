import { runAnimationOnlyPreview } from './animPreviewPage.js';

runAnimationOnlyPreview({
  fbxUrl: '/assets/characters/test/Falling_Idle.fbx',
  clipName: 'Fall_InPlace',
  outputFilename: 'Male_Ranger_Fall_Anim.glb',
  stripForwardZ: true,
  stripLateralX: true,
  centerHorizontally: false,
  skipGroundCalibration: true,
  windowResultKey: '__FALL_RETARGET_RESULT__',
}).catch((err) => {
  console.error('Fall retarget preview failed:', err);
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = `ERROR: ${err.message}`;
});
