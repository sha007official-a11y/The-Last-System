import * as THREE from 'three';

/**
 * Enhances Malakor, the Ashen King (Ember_Demon_King.glb) into a colossal,
 * heavily armored Royal-Warrior Final Boss (~6.7m-7.2m tall, 3.7x-4.0x Hero height)
 * while preserving the sculpted detail of the underlying Ember_Demon_King armor mesh:
 *  - Giant bone-proportion tuning (safe because animations have only translation/rotation tracks)
 *  - Tapered horned royal pauldrons & spiked vambrace fins
 *  - Sovereign chest rune core & high gorget rim
 *  - Royal spiked crown crest & piercing glowing eyes above helm brow
 *  - Sculpted beveled dark-fantasy Runic Greatsword (~5.4m world scale) attached to `hand_r`
 *  - Shared low-poly BufferGeometries + 3 PBR materials for integrated graphics performance
 *
 * @param {THREE.Object3D} model
 * @returns {THREE.Object3D}
 */
export function enhanceColossalKingModel(model) {
  if (!model || model.userData._colossalEnhanced) return model;
  model.userData._colossalEnhanced = true;

  const armorMat = new THREE.MeshStandardMaterial({
    name: 'KingObsidianArmor',
    color: 0x1e1b29,
    metalness: 0.82,
    roughness: 0.3,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    name: 'KingRoyalTrim',
    color: 0x826742,
    metalness: 0.86,
    roughness: 0.26,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    name: 'KingEnergyRune',
    color: 0xd8b4fe,
    emissive: 0x9333ea,
    emissiveIntensity: 2.2,
    roughness: 0.18,
    metalness: 0.42,
  });

  model.userData._kingRuneMat = runeMat;
  model.userData._kingExtraDisposables = [armorMat, trimMat, runeMat];

  const getBone = (name) => model.getObjectByName(name) || null;
  const registerGeo = (g) => {
    model.userData._kingExtraDisposables.push(g);
    return g;
  };

  // Giant warrior silhouette proportions (broader chest, massive shoulders & fists)
  const pelvis = getBone('pelvis');
  const spine = getBone('spine_01');
  const chest = getBone('chest');
  const upperL = getBone('upperarm_l');
  const upperR = getBone('upperarm_r');
  const lowerL = getBone('lowerarm_l');
  const lowerR = getBone('lowerarm_r');
  const handL = getBone('hand_l');
  const handR = getBone('hand_r');
  const head = getBone('head');

  if (pelvis) pelvis.scale.set(1.06, 1.0, 1.06);
  if (spine) spine.scale.set(1.06, 1.02, 1.06);
  if (chest) chest.scale.set(1.16, 1.05, 1.15);
  if (upperL) upperL.scale.set(1.18, 1.03, 1.18);
  if (upperR) upperR.scale.set(1.18, 1.03, 1.18);
  if (lowerL) lowerL.scale.set(1.16, 1.04, 1.16);
  if (lowerR) lowerR.scale.set(1.16, 1.04, 1.16);
  if (handL) handL.scale.set(1.2, 1.12, 1.2);
  if (handR) handR.scale.set(1.2, 1.12, 1.2);

  // 1. Chest Reactor Core Diamond & Sovereign Collar Rim (leaves sculpted ribcage visible)
  if (chest) {
    const coreGeo = registerGeo(new THREE.OctahedronGeometry(0.078, 0));
    const core = new THREE.Mesh(coreGeo, runeMat);
    core.position.set(0, 0.08, 0.21);
    core.scale.set(1.0, 1.45, 0.45);
    chest.add(core);

    const collarGeo = registerGeo(new THREE.TorusGeometry(0.22, 0.026, 6, 16, Math.PI * 1.4));
    const collar = new THREE.Mesh(collarGeo, trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = Math.PI * 0.8;
    collar.position.set(0, 0.21, 0.0);
    chest.add(collar);
  }

  // 2. Sculpted Tiered Shoulder Wing Pauldrons & Swept Horn Blades
  const buildPauldron = (sideSign) => {
    const g = new THREE.Group();
    g.name = sideSign > 0 ? 'KingPauldron_L' : 'KingPauldron_R';

    const capGeo = registerGeo(new THREE.ConeGeometry(0.18, 0.14, 6));
    const cap = new THREE.Mesh(capGeo, armorMat);
    cap.position.set(sideSign * 0.08, 0.1, 0.0);
    cap.rotation.z = -sideSign * 0.42;
    cap.scale.set(1.2, 1.0, 1.35);
    g.add(cap);

    const wingTipGeo = registerGeo(new THREE.ConeGeometry(0.068, 0.36, 5));
    const wingTip = new THREE.Mesh(wingTipGeo, trimMat);
    wingTip.position.set(sideSign * 0.22, 0.22, -0.02);
    wingTip.rotation.z = -sideSign * 0.62;
    g.add(wingTip);

    const backHornGeo = registerGeo(new THREE.ConeGeometry(0.045, 0.28, 5));
    const backHorn = new THREE.Mesh(backHornGeo, armorMat);
    backHorn.position.set(sideSign * 0.14, 0.18, -0.14);
    backHorn.rotation.set(-0.4, 0, -sideSign * 0.35);
    g.add(backHorn);

    const runeArcGeo = registerGeo(new THREE.TorusGeometry(0.16, 0.015, 5, 14, Math.PI * 0.85));
    const runeArc = new THREE.Mesh(runeArcGeo, runeMat);
    runeArc.rotation.y = Math.PI / 2;
    runeArc.rotation.z = Math.PI * 0.08;
    runeArc.position.set(sideSign * 0.12, 0.08, 0);
    g.add(runeArc);

    return g;
  };
  if (upperL) upperL.add(buildPauldron(1));
  if (upperR) upperR.add(buildPauldron(-1));

  // 3. Sleek Spiked Gauntlet Fins on Forearms (keeps sculpted hands visible)
  const buildForearmFin = (sideSign) => {
    const g = new THREE.Group();
    const bladeGeo = registerGeo(new THREE.ConeGeometry(0.045, 0.26, 4));
    const blade = new THREE.Mesh(bladeGeo, armorMat);
    blade.position.set(sideSign * 0.11, -0.18, -0.02);
    blade.rotation.z = -sideSign * 2.55;
    g.add(blade);

    const glowEdgeGeo = registerGeo(new THREE.BoxGeometry(0.02, 0.18, 0.028));
    const glowEdge = new THREE.Mesh(glowEdgeGeo, runeMat);
    glowEdge.position.set(sideSign * 0.09, -0.18, 0.03);
    g.add(glowEdge);
    return g;
  };
  if (lowerL) lowerL.add(buildForearmFin(1));
  if (lowerR) lowerR.add(buildForearmFin(-1));

  // 4. Jagged Royal Crown Crest & Piercing Glowing Eyes (preserves Demon King helm face)
  if (head) {
    const crownGroup = new THREE.Group();
    crownGroup.name = 'KingRoyalCrown';

    const circletGeo = registerGeo(new THREE.TorusGeometry(0.135, 0.022, 6, 16));
    const circlet = new THREE.Mesh(circletGeo, trimMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.set(0, 0.2, 0.01);
    crownGroup.add(circlet);

    // Three sharp sovereign crown spires
    for (const [sx, sy, sz, rotZ] of [
      [0, 0.34, 0.11, 0],
      [-0.12, 0.31, 0.05, 0.32],
      [0.12, 0.31, 0.05, -0.32],
    ]) {
      const spireGeo = registerGeo(new THREE.ConeGeometry(0.034, 0.22, 5));
      const spire = new THREE.Mesh(spireGeo, trimMat);
      spire.position.set(sx, sy, sz);
      spire.rotation.z = rotZ;
      crownGroup.add(spire);
    }

    // Glowing sovereign crown gem & piercing eye slits
    const gemGeo = registerGeo(new THREE.OctahedronGeometry(0.036, 0));
    const gem = new THREE.Mesh(gemGeo, runeMat);
    gem.position.set(0, 0.22, 0.145);
    crownGroup.add(gem);

    for (const s of [-1, 1]) {
      const eyeGeo = registerGeo(new THREE.BoxGeometry(0.046, 0.018, 0.03));
      const eye = new THREE.Mesh(eyeGeo, runeMat);
      eye.position.set(s * 0.048, 0.095, 0.155);
      eye.rotation.z = -s * 0.24;
      crownGroup.add(eye);
    }

    head.add(crownGroup);
  }

  // 5. Colossal Sculpted Runic Greatsword (*Ashen Eclipse*, ~1.62m local -> ~5.4m world scale) in hand_r
  if (handR) {
    const swordGroup = new THREE.Group();
    swordGroup.name = 'KingColossalGreatsword';
    swordGroup.position.set(-0.02, -0.05, 0.04);
    swordGroup.rotation.set(Math.PI * 0.48, 0.04, -0.08);

    const hiltGeo = registerGeo(new THREE.CylinderGeometry(0.02, 0.024, 0.34, 8));
    const hilt = new THREE.Mesh(hiltGeo, trimMat);
    hilt.position.y = -0.04;
    swordGroup.add(hilt);

    const pommelGeo = registerGeo(new THREE.OctahedronGeometry(0.048, 0));
    const pommel = new THREE.Mesh(pommelGeo, runeMat);
    pommel.position.y = -0.22;
    swordGroup.add(pommel);

    // Swept angled dark-fantasy crossguard
    for (const s of [-1, 1]) {
      const wingGeo = registerGeo(new THREE.ConeGeometry(0.046, 0.26, 4));
      const wing = new THREE.Mesh(wingGeo, trimMat);
      wing.position.set(s * 0.12, 0.17, 0);
      wing.rotation.z = -s * 1.18;
      swordGroup.add(wing);
    }
    const guardCoreGeo = registerGeo(new THREE.OctahedronGeometry(0.058, 0));
    const guardCore = new THREE.Mesh(guardCoreGeo, runeMat);
    guardCore.position.set(0, 0.14, 0);
    guardCore.scale.set(1.2, 0.9, 0.7);
    swordGroup.add(guardCore);

    // Tapered extruded beveled greatsword blade silhouette
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.078, 0);
    bladeShape.lineTo(-0.095, 0.28);
    bladeShape.lineTo(-0.068, 1.18);
    bladeShape.lineTo(0, 1.46);
    bladeShape.lineTo(0.068, 1.18);
    bladeShape.lineTo(0.095, 0.28);
    bladeShape.lineTo(0.078, 0);
    bladeShape.closePath();

    const bladeGeo = registerGeo(
      new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.014,
        bevelSize: 0.014,
        bevelSegments: 1,
      })
    );
    bladeGeo.translate(0, 0.15, -0.009);
    const blade = new THREE.Mesh(bladeGeo, armorMat);
    swordGroup.add(blade);

    // Thin razor-sharp glowing runic spine fuller down blade centerline
    const fullerGeo = registerGeo(new THREE.ConeGeometry(0.022, 1.28, 4));
    const fuller = new THREE.Mesh(fullerGeo, runeMat);
    fuller.rotation.y = Math.PI / 4;
    fuller.position.set(0, 0.85, 0);
    swordGroup.add(fuller);

    swordGroup.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = true;
        n.receiveShadow = true;
      }
    });
    handR.add(swordGroup);
  }

  model.traverse((n) => {
    if (n.isMesh) {
      n.castShadow = true;
      n.receiveShadow = true;
      n.frustumCulled = false;
    }
  });

  return model;
}
