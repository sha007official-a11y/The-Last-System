import * as THREE from 'three';

/**
 * Applies the dark-hooded protagonist aesthetic directly onto Male_Ranger's 3D meshes and skeleton:
 * 1. Attaches a sculpted shadow-black head/jaw/neck void inside the hollow hood opening on the
 *    `Head` and `neck_01` bones so no features, eyes, or hollow gaps appear from any angle.
 * 2. Clones only `Male_Ranger_Head_Hood`'s material to darken the hood interior and add subtle
 *    purple Fresnel rim lighting along the outer hood edge while keeping the outfit untouched.
 *
 * @param {THREE.Object3D} modelRoot
 */
export function applyDarkHoodedStyle(modelRoot) {
  if (!modelRoot) return;

  // 1. Add subtle purple Fresnel rim lighting + dark interior shadow to the hood mesh only
  const maleHood = modelRoot.getObjectByName('Male_Ranger_Head_Hood');
  const femaleHood = modelRoot.getObjectByName('Female_Ranger_Head_Hood');
  const hoodMesh = maleHood || femaleHood;
  const isFemale = Boolean(femaleHood && !maleHood);
  const scaleFactor = isFemale ? 0.84 : 1.0;

  if (hoodMesh && hoodMesh.isMesh && hoodMesh.material) {
    const hoodMat = hoodMesh.material.clone();
    hoodMat.customProgramCacheKey = () => 'ranger-dark-hood-rim-v1';
    hoodMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float hoodFresnel = pow(
          clamp(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0),
          2.8
        );
        if (gl_FrontFacing) {
          diffuseColor.rgb *= 0.8;
          totalEmissiveRadiance += vec3(0.50, 0.18, 0.88) * (hoodFresnel * 0.58);
        } else {
          diffuseColor.rgb *= 0.08;
          totalEmissiveRadiance *= 0.1;
        }`
      );
    };
    hoodMat.needsUpdate = true;
    hoodMesh.material = hoodMat;
  }

  // 2. Attach feature-free shadow-black head & neck fill onto animated skeleton bones
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x020206,
    fog: true,
  });

  const headBone = modelRoot.getObjectByName('Head');
  if (headBone && !headBone.getObjectByName('DarkHoodShadowHead')) {
    const headFillGroup = new THREE.Group();
    headFillGroup.name = 'DarkHoodShadowHead';

    // Sized inside measured Ranger Head_Hood bounds so nothing pokes through
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), shadowMat);
    cranium.position.set(0, 0.058 * scaleFactor, -0.022 * scaleFactor);
    cranium.scale.set(0.072 * scaleFactor, 0.088 * scaleFactor, 0.078 * scaleFactor);
    headFillGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), shadowMat);
    jaw.position.set(0, -0.012 * scaleFactor, -0.014 * scaleFactor);
    jaw.scale.set(0.058 * scaleFactor, 0.052 * scaleFactor, 0.058 * scaleFactor);
    headFillGroup.add(jaw);

    headBone.add(headFillGroup);
  }

  const neckBone = modelRoot.getObjectByName('neck_01');
  if (neckBone && !neckBone.getObjectByName('DarkHoodShadowNeck')) {
    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046 * scaleFactor, 0.056 * scaleFactor, 0.115 * scaleFactor, 18),
      shadowMat
    );
    neck.name = 'DarkHoodShadowNeck';
    neck.position.set(0, 0.042 * scaleFactor, -0.004 * scaleFactor);
    neckBone.add(neck);
  }
}
