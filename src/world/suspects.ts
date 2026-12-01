import * as THREE from 'three';
import { PALETTE, STORY, type Suspect } from '../data/index.ts';
import type { AABB2D, InteractableTarget } from './props.ts';
import { createSuspectFaceTexture } from './textures.ts';

interface EllipseRing {
  y: number;
  rx: number;
  rz: number;
  zOff?: number;
}

/**
 * Builds a smooth lofted mesh from vertical ellipse rings (humanoid torso, arms, legs).
 */
function createLoftedGeometry(
  rings: EllipseRing[],
  radialSegs = 12,
  capBottom = true,
  capTop = true,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const ringCount = rings.length;
  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, ringCount - 1);
    const zOff = ring.zOff ?? 0;
    for (let s = 0; s <= radialSegs; s++) {
      const u = s / radialSegs;
      const theta = u * Math.PI * 2;
      const x = Math.cos(theta) * ring.rx;
      const z = Math.sin(theta) * ring.rz + zOff;
      positions.push(x, ring.y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom && rings.length > 0) {
    const baseIdx = positions.length / 3;
    const bot = rings[0];
    positions.push(0, bot.y, bot.zOff ?? 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(baseIdx, s, s + 1);
    }
  }

  if (capTop && rings.length > 0) {
    const topIdx = positions.length / 3;
    const top = rings[ringCount - 1];
    positions.push(0, top.y, top.zOff ?? 0);
    uvs.push(0.5, 1);
    const rowStart = (ringCount - 1) * stride;
    for (let s = 0; s < radialSegs; s++) {
      indices.push(topIdx, rowStart + s + 1, rowStart + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export interface SuspectRig {
  def: Suspect;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torsoGroup: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  baseThreePos: THREE.Vector3;
  baseThreeYaw: number;
  currentHeadYaw: number;
  currentHeadPitch: number;
}

export interface SuspectsBuildResult {
  rigs: SuspectRig[];
  interactables: InteractableTarget[];
  solidBoxes: AABB2D[];
  disposables: Array<{ dispose: () => void }>;
}

const _toPlayer = new THREE.Vector3();

export function buildSuspects(
  parent: THREE.Object3D,
  maxAniso: number,
  isSoftwareGl: boolean,
): SuspectsBuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const rigs: SuspectRig[] = [];
  const interactables: InteractableTarget[] = [];
  const solidBoxes: AABB2D[] = [];

  const shoeMat = new THREE.MeshStandardMaterial({ color: '#141822', roughness: 0.72, metalness: 0.1 });
  const glassesMat = new THREE.MeshStandardMaterial({ color: '#1A2230', roughness: 0.28, metalness: 0.85 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: '#BFD8EE',
    transparent: true,
    opacity: 0.25,
    roughness: 0.1,
    metalness: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const collarMat = new THREE.MeshStandardMaterial({ color: '#D7E0EB', roughness: 0.65 });
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  disposables.push(shoeMat, glassesMat, lensMat, collarMat, proxyMat);

  // Shared anatomical lofted geometries (1.725 m base height => ~7.5 heads tall: head height ~0.23 m)
  const torsoGeo = createLoftedGeometry([
    { y: 0.0, rx: 0.165, rz: 0.105 },   // hips
    { y: 0.12, rx: 0.145, rz: 0.095 },  // waist
    { y: 0.32, rx: 0.178, rz: 0.112, zOff: 0.01 }, // mid ribcage
    { y: 0.48, rx: 0.205, rz: 0.115 },  // chest / shoulders
    { y: 0.56, rx: 0.145, rz: 0.095 },  // upper collar shelf
  ]);
  const legGeo = createLoftedGeometry([
    { y: -0.78, rx: 0.044, rz: 0.048 }, // ankle
    { y: -0.52, rx: 0.058, rz: 0.062 }, // calf
    { y: -0.38, rx: 0.056, rz: 0.058 }, // knee
    { y: -0.15, rx: 0.078, rz: 0.080 }, // upper thigh
    { y: 0.0, rx: 0.082, rz: 0.082 },   // hip joint
  ]);
  const armGeo = createLoftedGeometry([
    { y: -0.53, rx: 0.036, rz: 0.036 }, // wrist
    { y: -0.34, rx: 0.046, rz: 0.046 }, // forearm
    { y: -0.24, rx: 0.048, rz: 0.048 }, // elbow
    { y: -0.06, rx: 0.056, rz: 0.056 }, // bicep
    { y: 0.02, rx: 0.058, rz: 0.056 },  // deltoid cap
  ]);
  const neckGeo = createLoftedGeometry([
    { y: 0.0, rx: 0.058, rz: 0.058 },
    { y: 0.09, rx: 0.052, rz: 0.052 },
  ]);
  const headGeo = new THREE.SphereGeometry(0.112, 18, 16);
  headGeo.scale(0.88, 1.06, 0.94); // sculpted human cranial oval (~0.237 m tall)
  const handGeo = new THREE.SphereGeometry(0.038, 10, 8);
  handGeo.scale(0.85, 1.15, 0.72);
  const shoeGeo = new THREE.BoxGeometry(0.095, 0.065, 0.21);
  disposables.push(torsoGeo, legGeo, armGeo, neckGeo, headGeo, handGeo, shoeGeo);

  const trackMesh = (m: THREE.Mesh): THREE.Mesh => {
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = true;
    return m;
  };

  for (const s of STORY.SUSPECTS) {
    const threePos = new THREE.Vector3(s.position[0], s.position[1], -s.position[2]);
    const threeYaw = (-s.yaw * Math.PI) / 180;

    const skinMat = new THREE.MeshStandardMaterial({ color: s.skinHex, roughness: 0.68, metalness: 0.04 });
    const hairMat = new THREE.MeshStandardMaterial({ color: s.hairHex, roughness: 0.85, metalness: 0.05 });
    const torsoMat = new THREE.MeshStandardMaterial({ color: s.torsoHex, roughness: 0.72, metalness: 0.08 });
    const accentMat = new THREE.MeshStandardMaterial({ color: s.accentHex, roughness: 0.58, metalness: 0.14 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: s.pantsHex, roughness: 0.78, metalness: 0.04 });
    const faceTex = createSuspectFaceTexture(s.skinHex, s.hairHex, s.suspectId, maxAniso, disposables);
    const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.64, metalness: 0.03 });
    disposables.push(skinMat, hairMat, torsoMat, accentMat, pantsMat, headMat);

    const root = new THREE.Group();
    root.position.copy(threePos);
    root.rotation.y = threeYaw;
    root.scale.setScalar(s.heightScale);

    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Legs (hips at y = 0.84; ankle at y = 0.06 -> shoes on floor)
    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.095, 0.84, 0);
    leftLegPivot.add(trackMesh(new THREE.Mesh(legGeo, pantsMat)));
    const leftShoe = trackMesh(new THREE.Mesh(shoeGeo, shoeMat));
    leftShoe.position.set(0, -0.805, 0.04);
    leftLegPivot.add(leftShoe);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.095, 0.84, 0);
    rightLegPivot.add(trackMesh(new THREE.Mesh(legGeo, pantsMat)));
    const rightShoe = trackMesh(new THREE.Mesh(shoeGeo, shoeMat));
    rightShoe.position.set(0, -0.805, 0.04);
    rightLegPivot.add(rightShoe);

    bodyPivot.add(leftLegPivot, rightLegPivot);

    // Torso group (starts at pelvis y = 0.84)
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, 0.84, 0);
    torsoGroup.add(trackMesh(new THREE.Mesh(torsoGeo, torsoMat)));

    // Clothing details: collar + jacket lapel / scarf / lanyard badge
    const collarGeo = new THREE.CylinderGeometry(0.075, 0.092, 0.06, 12);
    disposables.push(collarGeo);
    const collar = trackMesh(new THREE.Mesh(collarGeo, collarMat));
    collar.position.set(0, 0.56, 0.005);
    torsoGroup.add(collar);

    const stripeGeo = new THREE.BoxGeometry(0.065, 0.44, 0.03);
    disposables.push(stripeGeo);
    const chestDetail = trackMesh(new THREE.Mesh(stripeGeo, accentMat));
    chestDetail.position.set(0, 0.30, 0.106);
    torsoGroup.add(chestDetail);

    // Subtle school ID lanyard on chest
    const badgeGeo = new THREE.BoxGeometry(0.05, 0.075, 0.012);
    disposables.push(badgeGeo);
    const badge = trackMesh(new THREE.Mesh(badgeGeo, collarMat));
    badge.position.set(0.085, 0.34, 0.115);
    torsoGroup.add(badge);

    // Neck + Head pivot
    const neckMesh = trackMesh(new THREE.Mesh(neckGeo, skinMat));
    neckMesh.position.set(0, 0.56, 0.005);
    torsoGroup.add(neckMesh);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.65, 0.01);

    const headMesh = trackMesh(new THREE.Mesh(headGeo, headMat));
    // Rotate SphereGeometry so UV center u=0.5 faces +Z (character's forward)
    headMesh.rotation.y = -Math.PI / 2;
    headMesh.position.set(0, 0.10, 0);
    headPivot.add(headMesh);

    // Hair shape tailored per suspect
    if (s.suspectId === 'nisha') {
      const capGeo = new THREE.SphereGeometry(0.116, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
      capGeo.scale(0.92, 1.04, 0.98);
      const bunGeo = new THREE.SphereGeometry(0.056, 10, 10);
      disposables.push(capGeo, bunGeo);
      const cap = trackMesh(new THREE.Mesh(capGeo, hairMat));
      cap.position.set(0, 0.11, -0.012);
      cap.rotation.x = -0.22;
      const bun = trackMesh(new THREE.Mesh(bunGeo, hairMat));
      bun.position.set(0, 0.11, -0.125);
      headPivot.add(cap, bun);
    } else if (s.suspectId === 'dsouza') {
      const capGeo = new THREE.SphereGeometry(0.117, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6);
      capGeo.scale(0.94, 1.05, 1.02);
      const backGeo = new THREE.BoxGeometry(0.18, 0.14, 0.09);
      disposables.push(capGeo, backGeo);
      const cap = trackMesh(new THREE.Mesh(capGeo, hairMat));
      cap.position.set(0, 0.11, -0.015);
      cap.rotation.x = -0.18;
      const back = trackMesh(new THREE.Mesh(backGeo, hairMat));
      back.position.set(0, 0.05, -0.075);
      headPivot.add(cap, back);
    } else if (s.suspectId === 'kabir') {
      const capGeo = new THREE.SphereGeometry(0.116, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.52);
      capGeo.scale(0.93, 1.08, 1.0);
      const tuftGeo = new THREE.BoxGeometry(0.11, 0.045, 0.08);
      disposables.push(capGeo, tuftGeo);
      const cap = trackMesh(new THREE.Mesh(capGeo, hairMat));
      cap.position.set(0, 0.115, -0.012);
      cap.rotation.x = -0.15;
      const tuft = trackMesh(new THREE.Mesh(tuftGeo, hairMat));
      tuft.position.set(0, 0.215, 0.04);
      tuft.rotation.x = 0.28;
      headPivot.add(cap, tuft);
    } else {
      // Mr. Rao: neat parted hair
      const capGeo = new THREE.SphereGeometry(0.115, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
      capGeo.scale(0.91, 1.02, 0.96);
      disposables.push(capGeo);
      const cap = trackMesh(new THREE.Mesh(capGeo, hairMat));
      cap.position.set(0, 0.115, -0.015);
      cap.rotation.x = -0.22;
      headPivot.add(cap);
    }

    // Glasses on Rao and D'Souza
    if (s.hasGlasses) {
      const glassesGroup = new THREE.Group();
      glassesGroup.position.set(0, 0.108, 0.104);
      const rimGeo = new THREE.TorusGeometry(0.022, 0.0032, 6, 16);
      const bridgeGeo = new THREE.BoxGeometry(0.018, 0.004, 0.004);
      const paneGeo = new THREE.CircleGeometry(0.020, 14);
      disposables.push(rimGeo, bridgeGeo, paneGeo);

      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(rimGeo, glassesMat);
        rim.position.set(side * 0.029, 0, 0);
        const pane = new THREE.Mesh(paneGeo, lensMat);
        pane.position.set(side * 0.029, 0, 0.004);
        glassesGroup.add(rim, pane);
      }
      const bridge = new THREE.Mesh(bridgeGeo, glassesMat);
      glassesGroup.add(bridge);
      headPivot.add(glassesGroup);
    }

    torsoGroup.add(headPivot);

    // Arms (attached at shoulder y = 0.48 on torsoGroup)
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.225, 0.47, 0);
    leftArmPivot.add(trackMesh(new THREE.Mesh(armGeo, torsoMat)));
    const lHand = trackMesh(new THREE.Mesh(handGeo, skinMat));
    lHand.position.set(0, -0.56, 0.01);
    leftArmPivot.add(lHand);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.225, 0.47, 0);
    rightArmPivot.add(trackMesh(new THREE.Mesh(armGeo, torsoMat)));
    const rHand = trackMesh(new THREE.Mesh(handGeo, skinMat));
    rHand.position.set(0, -0.56, 0.01);
    rightArmPivot.add(rHand);

    torsoGroup.add(leftArmPivot, rightArmPivot);
    bodyPivot.add(torsoGroup);

    parent.add(root);

    // Collision AABB blocking player movement
    solidBoxes.push({
      minX: threePos.x - 0.34,
      maxX: threePos.x + 0.34,
      minZ: threePos.z - 0.34,
      maxZ: threePos.z + 0.34,
    });

    // Raycast proxy box for `[E] Talk to <name>` & 3s stare check
    const totalH = 1.72 * s.heightScale;
    const pGeo = new THREE.BoxGeometry(0.68, totalH, 0.62);
    disposables.push(pGeo);
    const proxy = new THREE.Mesh(pGeo, proxyMat);
    proxy.position.set(threePos.x, totalH / 2, threePos.z);
    parent.add(proxy);

    interactables.push({
      kind: 'suspect',
      id: s.suspectId,
      label: s.name,
      proxy,
      center: proxy.position.clone(),
      size: new THREE.Vector3(0.68, totalH, 0.62),
    });

    rigs.push({
      def: s,
      root,
      bodyPivot,
      torsoGroup,
      headPivot,
      leftArmPivot,
      rightArmPivot,
      leftLegPivot,
      rightLegPivot,
      baseThreePos: threePos,
      baseThreeYaw: threeYaw,
      currentHeadYaw: 0,
      currentHeadPitch: 0,
    });
  }

  return { rigs, interactables, solidBoxes, disposables };
}

export function updateSuspectsAnimation(
  rigs: SuspectRig[],
  params: {
    dt: number;
    elapsed: number;
    playerPos: THREE.Vector3;
    reduceMotion: boolean;
    nervousnessMap: Record<string, number>;
    dimStep: number;
    kabirCracked: boolean;
  },
): void {
  const { dt, elapsed, playerPos, reduceMotion, nervousnessMap, dimStep, kabirCracked } = params;

  for (const rig of rigs) {
    const id = rig.def.suspectId;
    const baseNerv = nervousnessMap[id] ?? 0;
    const effNerv = Math.min(1, baseNerv + dimStep * 0.22);
    const t = elapsed + rig.def.idlePhase;

    // Head turns smoothly toward the player when within 4.0 m
    _toPlayer.copy(playerPos).sub(rig.baseThreePos);
    const dist = Math.hypot(_toPlayer.x, _toPlayer.z);

    let targetHeadYaw = 0;
    let targetHeadPitch = 0;
    if (dist <= 4.0 && dist > 0.25) {
      const worldYawToPlayer = Math.atan2(_toPlayer.x, _toPlayer.z);
      let relYaw = worldYawToPlayer - rig.baseThreeYaw;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      targetHeadYaw = Math.max(-0.68, Math.min(0.68, relYaw));
      const dy = playerPos.y - (1.58 * rig.def.heightScale);
      targetHeadPitch = Math.max(-0.24, Math.min(0.24, -Math.atan2(dy, dist)));
    } else if (!reduceMotion) {
      targetHeadYaw = Math.sin(t * 0.45) * 0.14;
    }

    if (id === 'kabir' && kabirCracked) {
      targetHeadPitch = Math.max(targetHeadPitch, 0.24);
    }

    const alpha = Math.min(1, dt * 6);
    rig.currentHeadYaw += (targetHeadYaw - rig.currentHeadYaw) * alpha;
    rig.currentHeadPitch += (targetHeadPitch - rig.currentHeadPitch) * alpha;
    rig.headPivot.rotation.y = rig.currentHeadYaw;
    rig.headPivot.rotation.x = rig.currentHeadPitch;

    if (reduceMotion) {
      rig.torsoGroup.position.set(0, 0.84, 0);
      rig.torsoGroup.rotation.set(id === 'kabir' && kabirCracked ? 0.16 : 0, 0, 0);
      rig.leftArmPivot.rotation.set(0, 0, 0.06);
      rig.rightArmPivot.rotation.set(0, 0, -0.06);
      rig.root.position.copy(rig.baseThreePos);
      continue;
    }

    // Breathing
    const breathSpeed = id === 'kabir' && kabirCracked ? 1.4 : 2.1 + effNerv * 1.4;
    const breath = Math.sin(t * breathSpeed);
    rig.torsoGroup.scale.set(1 + breath * 0.008, 1, 1 + breath * 0.012);
    rig.torsoGroup.position.y = 0.84 + breath * 0.006;

    // Default relaxed pose
    let lArmX = Math.sin(t * 1.4) * 0.04;
    let lArmZ = 0.07;
    let rArmX = -Math.sin(t * 1.4) * 0.04;
    let rArmZ = -0.07;
    let torsoPitch = 0;
    let torsoYaw = 0;
    let paceX = 0;

    if (id === 'kabir') {
      if (kabirCracked) {
        // Slumped and calm after cracking
        torsoPitch = 0.17;
        lArmX = 0.14;
        rArmX = 0.14;
        lArmZ = 0.04;
        rArmZ = -0.04;
      } else {
        // Fidgets — intensity scales with nervousness
        const f = 0.35 + effNerv * 0.9;
        lArmX = Math.sin(t * 4.2) * 0.09 * f;
        rArmX = -Math.cos(t * 3.7) * 0.11 * f;
        torsoYaw = Math.sin(t * 2.1) * 0.06 * f;
        rig.headPivot.rotation.y += Math.sin(t * 3.3) * 0.07 * effNerv;
      }
    } else if (id === 'nisha') {
      // Crosses arms as nervousness rises
      const cross = Math.min(1, effNerv * 1.35);
      lArmX = -0.58 * cross + Math.sin(t * 1.3) * 0.03 * (1 - cross);
      lArmZ = 0.42 * cross + 0.06 * (1 - cross);
      rArmX = -0.62 * cross - Math.sin(t * 1.3) * 0.03 * (1 - cross);
      rArmZ = -0.42 * cross - 0.06 * (1 - cross);
      rig.leftArmPivot.rotation.y = 0.45 * cross;
      rig.rightArmPivot.rotation.y = -0.45 * cross;
    } else if (id === 'rao') {
      // Paces slightly side-to-side & glances at wristwatch
      const paceAmp = 0.06 + effNerv * 0.09;
      paceX = Math.sin(t * 1.1) * paceAmp;
      rig.leftLegPivot.rotation.x = Math.sin(t * 2.2) * 0.06 * (0.4 + effNerv);
      rig.rightLegPivot.rotation.x = -Math.sin(t * 2.2) * 0.06 * (0.4 + effNerv);
      const watchPhase = Math.max(0, Math.sin(t * 0.9));
      lArmX = -0.35 * watchPhase;
      lArmZ = 0.15 * watchPhase + 0.06;
    } else if (id === 'dsouza') {
      // Keeps cleaning / wiping sleeve anxiously
      const wipe = Math.sin(t * (2.6 + effNerv * 1.8));
      rArmX = -0.42 + wipe * 0.12;
      rArmZ = -0.26;
      lArmX = -0.32;
      lArmZ = 0.22;
    }

    rig.torsoGroup.rotation.set(torsoPitch, torsoYaw, 0);
    rig.leftArmPivot.rotation.x = lArmX;
    rig.leftArmPivot.rotation.z = lArmZ;
    rig.rightArmPivot.rotation.x = rArmX;
    rig.rightArmPivot.rotation.z = rArmZ;

    rig.root.position.set(
      rig.baseThreePos.x + Math.cos(rig.baseThreeYaw) * paceX,
      rig.baseThreePos.y,
      rig.baseThreePos.z - Math.sin(rig.baseThreeYaw) * paceX,
    );
  }
}
