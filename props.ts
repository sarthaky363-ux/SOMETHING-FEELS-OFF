import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, STORY, WORLD } from '../data/index.ts';
import {
  createCctvTexture,
  createClockFaceTexture,
  createClueTexture,
  createCorkboardTexture,
  createDuskSkyTexture,
  createGlowSpriteTexture,
  createKeypadBezelTexture,
  createLockerFaceTexture,
  createPosterTexture,
  createVendingTexture,
  createWhiteboardTexture,
} from './textures.ts';

export interface AABB2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SlidingDoorInstance {
  id: string;
  label: string;
  axis: 'x' | 'z';
  fixedThree: number; // wall coordinate in Three.js
  centerThree: number; // along-wall center in Three.js
  slideDir: number;
  isOpen: boolean;
  openProgress: number; // 0..1
  leafGroup: THREE.Group;
  hitProxy: THREE.Mesh;
  solidBox: AABB2D;
  audioPos: { x: number; y: number; z: number };
}

export interface InteractableTarget {
  kind: 'clue' | 'door' | 'station' | 'anomaly' | 'suspect';
  id: string;
  label: string;
  uvOnly?: boolean;
  proxy: THREE.Mesh;
  center: THREE.Vector3;
  size: THREE.Vector3;
}

export interface PropsBuildResult {
  doors: SlidingDoorInstance[];
  interactables: InteractableTarget[];
  anomalies: InteractableTarget[];
  uvClueMeshes: Map<string, THREE.Mesh>;
  auraCoreMat: THREE.MeshStandardMaterial;
  auraCoreGlowSprite: THREE.Sprite | null;
  locker14DoorPivot: THREE.Group | null;
  solidBoxes: AABB2D[];
  disposables: Array<{ dispose: () => void }>;
}

function addBoxCollider(
  solidBoxes: AABB2D[],
  cx: number,
  cz: number,
  sx: number,
  sz: number,
): void {
  solidBoxes.push({
    minX: cx - sx / 2,
    maxX: cx + sx / 2,
    minZ: cz - sz / 2,
    maxZ: cz + sz / 2,
  });
}

export function buildWorldProps(
  scene: THREE.Scene,
  maxAniso: number,
  isSoftwareGl: boolean,
): PropsBuildResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const doors: SlidingDoorInstance[] = [];
  const interactables: InteractableTarget[] = [];
  const anomalies: InteractableTarget[] = [];
  const uvClueMeshes = new Map<string, THREE.Mesh>();
  const solidBoxes: AABB2D[] = [];
  let locker14DoorPivot: THREE.Group | null = null;
  let auraCoreGlowSprite: THREE.Sprite | null = null;

  const group = new THREE.Group();
  scene.add(group);

  const woodMat = new THREE.MeshStandardMaterial({ color: PALETTE.wood, roughness: 0.72, metalness: 0.05 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: PALETTE.woodDark, roughness: 0.78, metalness: 0.05 });
  const metalDarkMat = new THREE.MeshStandardMaterial({ color: PALETTE.metalDark, roughness: 0.42, metalness: 0.72 });
  const metalLightMat = new THREE.MeshStandardMaterial({ color: PALETTE.metalLight, roughness: 0.32, metalness: 0.82 });
  const counterMat = new THREE.MeshStandardMaterial({ color: PALETTE.counterTop, roughness: 0.5, metalness: 0.25 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: PALETTE.blueTape, roughness: 0.55 });
  const frameMat = new THREE.MeshStandardMaterial({ color: PALETTE.doorFrame, roughness: 0.55, metalness: 0.4 });
  const doorLeafMat = new THREE.MeshStandardMaterial({ color: PALETTE.doorLeaf, roughness: 0.48, metalness: 0.35 });
  const scrapMat = new THREE.MeshStandardMaterial({
    color: '#DCE4EF',
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#A8CCE0',
    transparent: true,
    opacity: 0.24,
    roughness: 0.12,
    metalness: 0.1,
    depthWrite: false,
  });
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

  disposables.push(
    woodMat,
    woodDarkMat,
    metalDarkMat,
    metalLightMat,
    counterMat,
    tapeMat,
    frameMat,
    doorLeafMat,
    scrapMat,
    glassMat,
    proxyMat,
  );

  // Buckets for merging static geometry per shared material
  const mergedBuckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const m4 = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const unitScale = new THREE.Vector3(1, 1, 1);

  const addStaticMerged = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): void => {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    pos.set(x, y, z);
    euler.set(rx, ry, rz);
    quat.setFromEuler(euler);
    m4.compose(pos, quat, unitScale);
    nonIdx.applyMatrix4(m4);
    let list = mergedBuckets.get(mat);
    if (!list) {
      list = [];
      mergedBuckets.set(mat, list);
    }
    list.push(nonIdx);
  };

  const addMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    parent: THREE.Object3D = group,
  ): THREE.Mesh => {
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // ---- 1. FOUR SLIDING DOORS ---------------------------------------------------
  for (const d of WORLD.doors) {
    const fixedThree = d.axis === 'x' ? -d.fixed : d.fixed;
    const centerThree = d.axis === 'x' ? d.center : -d.center;
    const leafGroup = new THREE.Group();
    const w = WORLD.doorWidth;
    const h = WORLD.doorHeight;

    if (d.axis === 'x') {
      leafGroup.position.set(centerThree, 0, fixedThree);
      if (d.id === 'door_robotics_lab') {
        // Door leaf with glass vision window so lit case is visible from corridor (zero overlapping rails)
        addMesh(new THREE.BoxGeometry(0.45, h, 0.09), doorLeafMat, -w / 2 + 0.225, h / 2, 0, 0, 0, 0, leafGroup);
        addMesh(new THREE.BoxGeometry(0.45, h, 0.09), doorLeafMat, w / 2 - 0.225, h / 2, 0, 0, 0, 0, leafGroup);
        addMesh(new THREE.BoxGeometry(w - 0.9, 1.05, 0.09), doorLeafMat, 0, 0.525, 0, 0, 0, 0, leafGroup);
        addMesh(new THREE.BoxGeometry(w - 0.9, 0.35, 0.09), doorLeafMat, 0, h - 0.175, 0, 0, 0, 0, leafGroup);
        addMesh(new THREE.BoxGeometry(w - 0.9, 1.0, 0.03), glassMat, 0, 1.55, 0, 0, 0, 0, leafGroup);
      } else {
        addMesh(new THREE.BoxGeometry(w, h, 0.09), doorLeafMat, 0, h / 2, 0, 0, 0, 0, leafGroup);
      }
      addMesh(new THREE.BoxGeometry(0.08, 0.42, 0.14), metalLightMat, w * 0.34, 1.15, 0, 0, 0, 0, leafGroup);
    } else {
      leafGroup.position.set(fixedThree, 0, centerThree);
      addMesh(new THREE.BoxGeometry(0.09, h, w), doorLeafMat, 0, h / 2, 0, 0, 0, 0, leafGroup);
      addMesh(new THREE.BoxGeometry(0.14, 0.42, 0.08), metalLightMat, 0, 1.15, w * 0.34, 0, 0, 0, leafGroup);
    }
    group.add(leafGroup);

    const proxyGeo =
      d.axis === 'x'
        ? new THREE.BoxGeometry(w, h, 0.24)
        : new THREE.BoxGeometry(0.24, h, w);
    disposables.push(proxyGeo);
    const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    const doorX = d.axis === 'x' ? centerThree : fixedThree;
    const doorZ = d.axis === 'x' ? fixedThree : centerThree;
    hitProxy.position.set(doorX, h / 2, doorZ);
    group.add(hitProxy);

    const solidBox: AABB2D =
      d.axis === 'x'
        ? { minX: centerThree - w / 2, maxX: centerThree + w / 2, minZ: fixedThree - 0.14, maxZ: fixedThree + 0.14 }
        : { minX: fixedThree - 0.14, maxX: fixedThree + 0.14, minZ: centerThree - w / 2, maxZ: centerThree + w / 2 };

    const inst: SlidingDoorInstance = {
      id: d.id,
      label: d.label,
      axis: d.axis,
      fixedThree,
      centerThree,
      slideDir: d.slideDir,
      isOpen: false,
      openProgress: 0,
      leafGroup,
      hitProxy,
      solidBox,
      audioPos: { x: doorX, y: 1.25, z: doorZ },
    };
    doors.push(inst);

    interactables.push({
      kind: 'door',
      id: d.id,
      label: d.label,
      proxy: hitProxy,
      center: hitProxy.position.clone(),
      size: new THREE.Vector3(d.axis === 'x' ? w : 0.22, h, d.axis === 'x' ? 0.22 : w),
    });
  }

  // ---- 2. 20 NUMBERED LOCKERS ALONG CORRIDOR NORTH WALL (Three z ~ -1.76) ----
  const auraCoreMat = new THREE.MeshStandardMaterial({
    color: '#74B9D8',
    emissive: '#3C88AD',
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.65,
  });
  disposables.push(auraCoreMat);

  const lSpec = WORLD.lockers;
  const lockerZCenter = -2.0 + lSpec.bodyDepth / 2; // Three z = -1.76, front face = -1.52
  for (let n = 1; n <= lSpec.count; n++) {
    const lx = lSpec.firstX + (n - 1) * lSpec.pitch + (n > 10 ? lSpec.secondBankExtra : 0);
    const lTex = createLockerFaceTexture(n, maxAniso, disposables);
    const lFaceMat = new THREE.MeshStandardMaterial({
      map: lTex,
      roughness: 0.45,
      metalness: 0.55,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    disposables.push(lFaceMat);

    if (n === 13 || n === 14) {
      // Hollow interior frame for Locker 13 & 14 (non-overlapping segments)
      addStaticMerged(new THREE.BoxGeometry(0.49, lSpec.height, 0.04), metalDarkMat, lx, lSpec.height / 2, lockerZCenter - 0.22);
      addStaticMerged(new THREE.BoxGeometry(0.03, lSpec.height - 0.08, lSpec.bodyDepth - 0.04), metalDarkMat, lx - 0.23, lSpec.height / 2, lockerZCenter + 0.02);
      addStaticMerged(new THREE.BoxGeometry(0.03, lSpec.height - 0.08, lSpec.bodyDepth - 0.04), metalDarkMat, lx + 0.23, lSpec.height / 2, lockerZCenter + 0.02);
      addStaticMerged(new THREE.BoxGeometry(0.49, 0.04, lSpec.bodyDepth - 0.04), metalDarkMat, lx, lSpec.height - 0.02, lockerZCenter + 0.02);
      addStaticMerged(new THREE.BoxGeometry(0.49, 0.04, lSpec.bodyDepth - 0.04), metalDarkMat, lx, 0.02, lockerZCenter + 0.02);

      // Door hinged at left edge
      const doorPivot = new THREE.Group();
      doorPivot.position.set(lx - 0.23, 0, lockerZCenter + lSpec.bodyDepth / 2);
      addMesh(
        new THREE.BoxGeometry(0.46, lSpec.height - 0.04, 0.03),
        lFaceMat,
        0.23,
        lSpec.height / 2,
        0,
        0,
        0,
        0,
        doorPivot,
      );
      if (n === 13) {
        // Locker 13 ajar ~13 deg + blue tape glint inside
        doorPivot.rotation.y = (13 * Math.PI) / 180;
        addStaticMerged(new THREE.TorusGeometry(0.06, 0.022, 8, 16), tapeMat, lx + 0.05, 0.92, lockerZCenter + 0.06, Math.PI / 2);
      } else {
        // Locker 14 keypad bezel on door + folded dark jacket + AURA core inside
        locker14DoorPivot = doorPivot;
        const bezelTex = createKeypadBezelTexture(maxAniso, disposables);
        const bezelMat = new THREE.MeshStandardMaterial({
          map: bezelTex,
          roughness: 0.35,
          metalness: 0.5,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        disposables.push(bezelMat);
        addMesh(new THREE.BoxGeometry(0.14, 0.22, 0.025), bezelMat, 0.33, 1.18, 0.028, 0, 0, 0, doorPivot);

        // Folded dark jacket inside
        const jacketMat = new THREE.MeshStandardMaterial({ color: '#1D222E', roughness: 0.9 });
        disposables.push(jacketMat);
        addMesh(new THREE.BoxGeometry(0.32, 0.14, 0.28), jacketMat, lx, 0.72, lockerZCenter + 0.02);

        // AURA core on small base with 4 pods
        addStaticMerged(new THREE.CylinderGeometry(0.11, 0.13, 0.05, 16), metalDarkMat, lx, 0.82, lockerZCenter + 0.02);
        addMesh(new THREE.OctahedronGeometry(0.08, 0), auraCoreMat, lx, 0.93, lockerZCenter + 0.02);

        // Additive glow sprite on AURA core (shifts to AMBER #FFB000 on reveal)
        const auraGlowTex = createGlowSpriteTexture(disposables);
        const auraSpriteMat = new THREE.SpriteMaterial({
          map: auraGlowTex,
          color: '#74B9D8',
          transparent: true,
          opacity: 0.25,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(auraSpriteMat);
        auraCoreGlowSprite = new THREE.Sprite(auraSpriteMat);
        auraCoreGlowSprite.position.set(lx, 0.94, lockerZCenter + 0.06);
        auraCoreGlowSprite.scale.set(0.45, 0.45, 1);
        group.add(auraCoreGlowSprite);

        for (let pod = 0; pod < 4; pod++) {
          const ang = (pod * Math.PI) / 2 + Math.PI / 4;
          addStaticMerged(
            new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10),
            metalLightMat,
            lx + Math.cos(ang) * 0.11,
            0.86,
            lockerZCenter + 0.02 + Math.sin(ang) * 0.11,
          );
        }
      }
      group.add(doorPivot);
    } else {
      addStaticMerged(new THREE.BoxGeometry(0.49, lSpec.height, lSpec.bodyDepth), metalDarkMat, lx, lSpec.height / 2, lockerZCenter);
      addMesh(new THREE.PlaneGeometry(0.46, lSpec.height - 0.06), lFaceMat, lx, lSpec.height / 2, lockerZCenter + lSpec.bodyDepth / 2 + 0.006);
    }
  }
  addBoxCollider(solidBoxes, 2.99, lockerZCenter, 5.2, lSpec.bodyDepth);
  addBoxCollider(solidBoxes, 8.61, lockerZCenter, 5.2, lSpec.bodyDepth);

  // ---- 3. CORRIDOR PROPS (south wall Three z ~ +1.5..+2.0) --------------------
  addStaticMerged(new THREE.BoxGeometry(1.35, 0.08, 0.52), woodMat, -2.55, 0.48, 1.62);
  addStaticMerged(new THREE.BoxGeometry(0.08, 0.44, 0.44), metalDarkMat, -3.12, 0.22, 1.62);
  addStaticMerged(new THREE.BoxGeometry(0.08, 0.44, 0.44), metalDarkMat, -1.98, 0.22, 1.62);
  addBoxCollider(solidBoxes, -2.55, 1.62, 1.38, 0.56);

  // Recycling bin at x -0.55, Three z +1.56
  addStaticMerged(new THREE.BoxGeometry(0.48, 0.78, 0.44), metalDarkMat, -0.55, 0.39, 1.56);
  addStaticMerged(new THREE.BoxGeometry(0.52, 0.08, 0.48), counterMat, -0.55, 0.82, 1.56);
  addBoxCollider(solidBoxes, -0.55, 1.56, 0.54, 0.50);

  // Paper scrap on floor near bin
  addStaticMerged(new THREE.BoxGeometry(0.18, 0.01, 0.14), scrapMat, -0.95, 0.008, 1.32, 0, 0.4);

  // Vending machine at x 1.9, Three z +1.55 (front face at z = 1.14 -> overlay at 1.132)
  const vendTex = createVendingTexture(maxAniso, disposables);
  const vendFrontMat = new THREE.MeshStandardMaterial({
    map: vendTex,
    emissive: '#3D7A9E',
    emissiveMap: vendTex,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(vendFrontMat);
  addStaticMerged(new THREE.BoxGeometry(1.05, 1.98, 0.82), metalDarkMat, 1.9, 0.99, 1.55);
  addMesh(new THREE.PlaneGeometry(0.98, 1.88), vendFrontMat, 1.9, 0.99, 1.132, 0, Math.PI);
  addBoxCollider(solidBoxes, 1.9, 1.55, 1.08, 0.86);

  // Corkboard + posters on corridor walls (clean >=0.008 m offset + polygonOffset)
  const corkTex = createCorkboardTexture(maxAniso, disposables);
  const corkMat = new THREE.MeshStandardMaterial({ map: corkTex, roughness: 0.85 });
  const compPosterTex = createPosterTexture('ROBOTICS FINALS', ['5:00 PM DEMO', 'TEAM ORION', 'TEAM HELIX'], PALETTE.clueOutline, maxAniso, disposables);
  const compPosterMat = new THREE.MeshStandardMaterial({
    map: compPosterTex,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const libPosterTex = createPosterTexture('QUIET ZONE', ['BADGE SCAN', 'REQUIRED', 'LIBRARY WING'], '#6FA1B2', maxAniso, disposables);
  const libPosterMat = new THREE.MeshStandardMaterial({
    map: libPosterTex,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const cleanPosterTex = createPosterTexture('WING NOTICE', ['EVENING CLEANUP', '4:10 PM', 'MASTER KEY LOG'], '#9BAAC4', maxAniso, disposables);
  const cleanPosterMat = new THREE.MeshStandardMaterial({
    map: cleanPosterTex,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(corkMat, compPosterMat, libPosterMat, cleanPosterMat);

  addMesh(new THREE.BoxGeometry(1.5, 0.92, 0.05), corkMat, -9.2, 1.65, -1.97);
  addMesh(new THREE.PlaneGeometry(0.68, 0.88), compPosterMat, -3.9, 1.65, -1.99);
  addMesh(new THREE.PlaneGeometry(0.62, 0.82), libPosterMat, -8.4, 1.65, 1.99, 0, Math.PI);
  addMesh(new THREE.PlaneGeometry(0.62, 0.82), cleanPosterMat, 4.1, 1.65, 1.99, 0, Math.PI);

  // Corridor ceiling beam ribs & conduit pipe
  for (let bx = -10; bx <= 10; bx += 4) {
    addStaticMerged(new THREE.BoxGeometry(0.18, 0.22, 3.98), frameMat, bx, WORLD.ceilingHeight - 0.11, 0);
  }
  addStaticMerged(new THREE.CylinderGeometry(0.035, 0.035, 23.6, 8), metalDarkMat, 0, WORLD.ceilingHeight - 0.22, -1.75, 0, 0, Math.PI / 2);

  // ---- 4. ROBOTICS LAB PROPS (Three x [-12,0], z [-12,-2]) -------------------
  addStaticMerged(new THREE.BoxGeometry(0.96, 0.92, 0.96), metalDarkMat, -6.0, 0.46, -7.0);
  addMesh(new THREE.BoxGeometry(0.92, 0.92, 0.92), glassMat, -6.0, 1.38, -7.0);
  // Empty U-cradle inside
  addStaticMerged(new THREE.BoxGeometry(0.28, 0.05, 0.22), metalLightMat, -6.0, 0.96, -7.0);
  addStaticMerged(new THREE.BoxGeometry(0.04, 0.16, 0.18), metalLightMat, -6.12, 1.06, -7.0);
  addStaticMerged(new THREE.BoxGeometry(0.04, 0.16, 0.18), metalLightMat, -5.88, 1.06, -7.0);
  addBoxCollider(solidBoxes, -6.0, -7.0, 1.04, 1.04);

  // Three workbenches
  const benchPositions: Array<[number, number, number, number]> = [
    [-11.2, -7.2, 1.1, 3.2],
    [-8.6, -4.4, 2.2, 0.85],
    [-3.6, -7.6, 2.4, 0.9],
  ];
  for (const [bx, bz, bw, bd] of benchPositions) {
    addStaticMerged(new THREE.BoxGeometry(bw, 0.07, bd), woodMat, bx, 0.84, bz);
    addStaticMerged(new THREE.BoxGeometry(bw - 0.14, 0.8, bd - 0.14), metalDarkMat, bx, 0.4, bz);
    addBoxCollider(solidBoxes, bx, bz, bw, bd);
  }
  addStaticMerged(new THREE.BoxGeometry(0.36, 0.05, 0.24), metalLightMat, -11.1, 0.9, -6.5);
  addStaticMerged(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 12), metalDarkMat, -11.1, 0.95, -7.4);
  addStaticMerged(new THREE.BoxGeometry(0.45, 0.34, 0.06), metalDarkMat, -8.8, 1.05, -4.4);
  addStaticMerged(new THREE.BoxGeometry(0.34, 0.24, 0.22), counterMat, -8.1, 0.995, -4.4);
  addStaticMerged(new THREE.BoxGeometry(0.42, 0.02, 0.08), tapeMat, -11.1, 0.89, -7.9);

  // Half-built backup drone on (-3.6, -7.6)
  addStaticMerged(new THREE.CylinderGeometry(0.16, 0.18, 0.08, 12), metalDarkMat, -3.6, 0.92, -7.6);
  addStaticMerged(new THREE.BoxGeometry(0.42, 0.03, 0.05), metalLightMat, -3.4, 0.91, -7.55, 0, 0.45);
  addStaticMerged(new THREE.CylinderGeometry(0.18, 0.18, 0.01, 16), metalLightMat, -3.22, 0.93, -7.48);
  const ledMat = new THREE.MeshStandardMaterial({ color: '#74B9D8', emissive: '#74B9D8', emissiveIntensity: 0.9 });
  disposables.push(ledMat);
  addMesh(new THREE.SphereGeometry(0.025, 8, 8), ledMat, -3.6, 0.97, -7.6);

  // Researcher desk near (-1.5, -10.8)
  addStaticMerged(new THREE.BoxGeometry(1.6, 0.07, 0.85), woodMat, -1.5, 0.78, -10.8);
  addStaticMerged(new THREE.BoxGeometry(1.48, 0.74, 0.74), woodDarkMat, -1.5, 0.37, -10.8);
  addStaticMerged(new THREE.BoxGeometry(0.48, 0.34, 0.05), metalDarkMat, -1.35, 1.02, -10.95);
  addStaticMerged(new THREE.BoxGeometry(0.38, 0.02, 0.14), metalLightMat, -1.35, 0.83, -10.65);
  addStaticMerged(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 10), counterMat, -1.95, 0.87, -10.62);
  addStaticMerged(new THREE.CylinderGeometry(0.08, 0.12, 0.14, 12), metalDarkMat, -1.0, 1.18, -10.98);
  addStaticMerged(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 8), metalDarkMat, -1.0, 0.98, -10.98);
  addBoxCollider(solidBoxes, -1.5, -10.8, 1.65, 0.9);

  // Whiteboard "AURA PROJECT TIMELINE" on lab east wall
  const wbTex = createWhiteboardTexture(maxAniso, disposables);
  const wbMat = new THREE.MeshStandardMaterial({ map: wbTex, roughness: 0.35 });
  disposables.push(wbMat);
  addMesh(new THREE.BoxGeometry(0.05, 1.2, 2.4), wbMat, -0.04, 1.75, -9.2);

  // Dusk window bay on lab north wall
  const skyTex = createDuskSkyTexture(maxAniso, disposables);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex });
  disposables.push(skyMat);
  addMesh(new THREE.PlaneGeometry(3.6, 1.85), skyMat, -9.5, 1.85, -12.35);
  addMesh(new THREE.PlaneGeometry(3.6, 1.85), glassMat, -9.5, 1.85, -12.02);

  // Safety poster & hanging cables in lab
  const safetyTex = createPosterTexture('LAB SAFETY', ['NO UNAUTHORIZED', 'ACCESS AFTER', '3:30 PM'], '#9BAAC4', maxAniso, disposables);
  const safetyMat = new THREE.MeshStandardMaterial({
    map: safetyTex,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(safetyMat);
  addMesh(new THREE.PlaneGeometry(0.64, 0.82), safetyMat, -11.988, 1.75, -4.2, 0, Math.PI / 2);
  addStaticMerged(new THREE.CylinderGeometry(0.018, 0.018, 1.1, 6), metalDarkMat, -10.8, 2.85, -8.8);
  addStaticMerged(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 6), metalDarkMat, -10.5, 2.95, -9.0);

  // ---- 5. STORAGE ROOM PROPS (Three x [0,6], z [-10,-4]) ----------------------
  for (const rx of [2.4, 5.2]) {
    addStaticMerged(new THREE.BoxGeometry(0.95, 2.1, 2.8), metalDarkMat, rx, 1.05, -5.6);
    addStaticMerged(new THREE.BoxGeometry(0.54, 0.38, 0.54), woodMat, rx, 0.45, -5.0);
    addStaticMerged(new THREE.BoxGeometry(0.54, 0.34, 0.54), counterMat, rx, 1.15, -6.1);
    addBoxCollider(solidBoxes, rx, -5.6, 1.0, 2.85);
  }
  addStaticMerged(new THREE.TorusGeometry(0.18, 0.035, 8, 18), metalDarkMat, 4.95, 1.12, -6.6, Math.PI / 2);
  addStaticMerged(new THREE.TorusGeometry(0.09, 0.03, 8, 16), tapeMat, 4.95, 1.12, -4.7, Math.PI / 2);
  const storageBulbMat = new THREE.MeshBasicMaterial({ color: '#FFE0B8' });
  disposables.push(storageBulbMat);
  addMesh(new THREE.SphereGeometry(0.08, 10, 10), storageBulbMat, 3.0, 3.2, -7.0);

  // ---- 6. LIBRARY PROPS (Three x [-12,-1], z [2,11]) ---------------------------
  const shelfSpecs: Array<[number, number, number, number]> = [
    [-11.55, 6.5, 0.72, 7.2],
    [-6.5, 10.55, 9.6, 0.72],
    [-1.45, 6.5, 0.72, 7.2],
    [-8.6, 6.4, 0.76, 3.4],
  ];
  for (const [sx, sz, sw, sd] of shelfSpecs) {
    addStaticMerged(new THREE.BoxGeometry(sw, 2.25, sd), woodDarkMat, sx, 1.125, sz);
    addBoxCollider(solidBoxes, sx, sz, sw, sd);
  }

  // Reading table + banker lamp + papers + coffee mug
  addStaticMerged(new THREE.BoxGeometry(2.2, 0.08, 1.15), woodMat, -5.0, 0.76, 6.5);
  addStaticMerged(new THREE.BoxGeometry(1.9, 0.72, 0.9), woodDarkMat, -5.0, 0.36, 6.5);
  addBoxCollider(solidBoxes, -5.0, 6.5, 2.24, 1.2);
  const bankerMat = new THREE.MeshStandardMaterial({ color: '#2F6F54', emissive: '#1D4D39', emissiveIntensity: 0.45 });
  disposables.push(bankerMat);
  addMesh(new THREE.BoxGeometry(0.26, 0.12, 0.16), bankerMat, -4.9, 1.02, 6.5);
  addStaticMerged(new THREE.CylinderGeometry(0.02, 0.04, 0.22, 8), metalLightMat, -4.9, 0.91, 6.5);
  addStaticMerged(new THREE.BoxGeometry(0.28, 0.01, 0.34), scrapMat, -5.45, 0.81, 6.65, 0, 0.2);
  addStaticMerged(new THREE.CylinderGeometry(0.045, 0.04, 0.09, 10), counterMat, -4.35, 0.85, 6.32);

  // NW chair with burgundy-striped sweater draped
  addStaticMerged(new THREE.BoxGeometry(0.5, 0.06, 0.5), woodMat, -5.4, 0.46, 5.4);
  addStaticMerged(new THREE.BoxGeometry(0.5, 0.54, 0.06), woodMat, -5.4, 0.76, 5.18);
  const sweaterMat = new THREE.MeshStandardMaterial({ color: '#6E2634', roughness: 0.9 });
  disposables.push(sweaterMat);
  addMesh(new THREE.BoxGeometry(0.46, 0.42, 0.12), sweaterMat, -5.4, 0.74, 5.15);

  // Wrong-way chair A03 at (-4.16, 7.72)
  addStaticMerged(new THREE.BoxGeometry(0.5, 0.06, 0.5), woodMat, -4.16, 0.46, 7.72);
  addStaticMerged(new THREE.BoxGeometry(0.5, 0.54, 0.06), woodMat, -4.16, 0.76, 7.49);

  // Rules poster by library entrance + scan terminal stand (C06)
  addMesh(new THREE.PlaneGeometry(0.64, 0.84), libPosterMat, -5.1, 1.65, 2.25);
  addStaticMerged(new THREE.BoxGeometry(0.68, 0.96, 0.42), metalDarkMat, -3.0, 0.48, 4.35);
  addBoxCollider(solidBoxes, -3.0, 4.35, 0.72, 0.46);

  // ---- 7. STAFF ROOM PROPS (Three x [1,12], z [2,10]) -------------------------
  addStaticMerged(new THREE.CylinderGeometry(0.95, 0.95, 0.07, 24), woodMat, 5.0, 0.76, 6.2);
  addStaticMerged(new THREE.CylinderGeometry(0.14, 0.24, 0.72, 12), metalDarkMat, 5.0, 0.36, 6.2);
  addBoxCollider(solidBoxes, 5.0, 6.2, 1.85, 1.85);
  for (const [cx, cz] of [[3.8, 6.2], [6.2, 6.2], [5.0, 5.0], [5.0, 7.4]]) {
    addStaticMerged(new THREE.BoxGeometry(0.45, 0.46, 0.45), woodDarkMat, cx, 0.23, cz);
  }
  addStaticMerged(new THREE.ConeGeometry(0.28, 0.2, 16), metalDarkMat, 5.0, 2.55, 6.2);
  addStaticMerged(new THREE.CylinderGeometry(0.015, 0.015, 0.75, 8), metalDarkMat, 5.0, 3.02, 6.2);

  // Kitchenette counter along south-east + coffee maker + fridge
  addStaticMerged(new THREE.BoxGeometry(3.6, 0.92, 0.85), counterMat, 9.3, 0.46, 9.45);
  addStaticMerged(new THREE.BoxGeometry(0.32, 0.42, 0.28), metalDarkMat, 10.2, 1.13, 9.45);
  addStaticMerged(new THREE.BoxGeometry(0.92, 1.95, 0.88), metalLightMat, 11.45, 0.975, 9.45);
  addBoxCollider(solidBoxes, 9.75, 9.45, 4.4, 0.95);

  // Notice board on staff wall
  addMesh(new THREE.BoxGeometry(1.3, 0.85, 0.05), corkMat, 11.96, 1.68, 6.2, 0, Math.PI / 2);

  // CCTV desk + monitor (x 4.65, Three z +9.35)
  addStaticMerged(new THREE.BoxGeometry(1.5, 0.78, 0.76), woodDarkMat, 4.65, 0.39, 9.35);
  const cctvTex = createCctvTexture(maxAniso, disposables);
  const cctvMat = new THREE.MeshStandardMaterial({
    map: cctvTex,
    emissive: '#3C7EA1',
    emissiveMap: cctvTex,
    emissiveIntensity: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(cctvMat);
  addStaticMerged(new THREE.BoxGeometry(0.76, 0.48, 0.08), metalDarkMat, 4.65, 1.04, 9.35);
  addMesh(new THREE.PlaneGeometry(0.70, 0.42), cctvMat, 4.65, 1.04, 9.302, 0, Math.PI);
  addBoxCollider(solidBoxes, 4.65, 9.35, 1.54, 0.82);

  // Unplugged desk + warm lamp (A04) at (1.85, 9.30)
  addStaticMerged(new THREE.BoxGeometry(1.1, 0.74, 0.74), woodDarkMat, 1.85, 0.37, 9.3);
  const staffLampMat = new THREE.MeshStandardMaterial({ color: '#C69D72', emissive: '#6E4C2B', emissiveIntensity: 0.35 });
  disposables.push(staffLampMat);
  addMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.2, 12), staffLampMat, 1.85, 1.05, 9.3);
  addStaticMerged(new THREE.CylinderGeometry(0.025, 0.04, 0.24, 8), metalDarkMat, 1.85, 0.86, 9.3);
  addBoxCollider(solidBoxes, 1.85, 9.3, 1.15, 0.8);

  // Merge all accumulated static prop buckets (1 draw call per shared material)
  for (const [mat, geos] of mergedBuckets.entries()) {
    if (geos.length === 0) continue;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = true;
      group.add(m);
      disposables.push(merged);
    }
  }

  // ---- 8. ALL 12 PHYSICAL CLUE OBJECTS + RAYCAST HITBOXES --------------------
  for (const clue of STORY.CLUES) {
    const hb = WORLD.clueHitboxes[clue.clueId];
    if (!hb) continue;

    const threePos = new THREE.Vector3(hb.center[0], hb.center[1], -hb.center[2]);
    const sizeVec = new THREE.Vector3(hb.size[0], hb.size[1], hb.size[2]);

    const cTex = createClueTexture(clue.clueId, maxAniso, disposables);
    const cMat = clue.uvOnly
      ? new THREE.MeshBasicMaterial({
          map: cTex,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      : new THREE.MeshStandardMaterial({
          map: cTex,
          roughness: 0.55,
          metalness: clue.clueId === 'C01' || clue.clueId === 'C04' || clue.clueId === 'C06' ? 0.35 : 0.1,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
    disposables.push(cMat);

    const geo = new THREE.BoxGeometry(
      Math.max(0.08, hb.size[0] * 0.85),
      Math.max(0.04, hb.size[1] * 0.85),
      Math.max(0.06, hb.size[2] * 0.85),
    );
    const mesh = addMesh(geo, cMat, threePos.x, threePos.y, threePos.z);

    if (clue.uvOnly) {
      mesh.visible = false;
      mesh.castShadow = false;
      uvClueMeshes.set(clue.clueId, mesh);
    }

    const pGeo = new THREE.BoxGeometry(hb.size[0], hb.size[1], hb.size[2]);
    disposables.push(pGeo);
    const proxy = new THREE.Mesh(pGeo, proxyMat);
    proxy.position.copy(threePos);
    group.add(proxy);

    interactables.push({
      kind: 'clue',
      id: clue.clueId,
      label: clue.shortLabel,
      uvOnly: clue.uvOnly,
      proxy,
      center: threePos,
      size: sizeVec,
    });
  }

  // ---- 9. STATIONS (cctv_monitor, locker_14) ----------------------------------
  for (const [stationId, st] of Object.entries(WORLD.stations)) {
    const threePos = new THREE.Vector3(st.center[0], st.center[1], -st.center[2]);
    const sizeVec = new THREE.Vector3(st.size[0], st.size[1], st.size[2]);
    const pGeo = new THREE.BoxGeometry(st.size[0], st.size[1], st.size[2]);
    disposables.push(pGeo);
    const proxy = new THREE.Mesh(pGeo, proxyMat);
    proxy.position.copy(threePos);
    group.add(proxy);

    interactables.push({
      kind: 'station',
      id: stationId,
      label: st.label,
      proxy,
      center: threePos,
      size: sizeVec,
    });
  }

  // ---- 10. ANOMALY HITBOXES (A01..A04) & WALL CLOCK FACE ----------------------
  const clockTex = createClockFaceTexture(maxAniso, disposables);
  const clockMat = new THREE.MeshStandardMaterial({
    map: clockTex,
    roughness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  disposables.push(clockMat);
  const a02 = WORLD.anomalyHitboxes.A02;
  addMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 24), clockMat, a02.center[0], a02.center[1], -a02.center[2] + 0.05, Math.PI / 2);

  for (const [anomId, hb] of Object.entries(WORLD.anomalyHitboxes)) {
    const threePos = new THREE.Vector3(hb.center[0], hb.center[1], -hb.center[2]);
    const sizeVec = new THREE.Vector3(hb.size[0], hb.size[1], hb.size[2]);
    const pGeo = new THREE.BoxGeometry(hb.size[0], hb.size[1], hb.size[2]);
    disposables.push(pGeo);
    const proxy = new THREE.Mesh(pGeo, proxyMat);
    proxy.position.copy(threePos);
    group.add(proxy);

    anomalies.push({
      kind: 'anomaly',
      id: anomId,
      label: hb.what,
      proxy,
      center: threePos,
      size: sizeVec,
    });
  }

  return {
    doors,
    interactables,
    anomalies,
    uvClueMeshes,
    auraCoreMat,
    auraCoreGlowSprite,
    locker14DoorPivot,
    solidBoxes,
    disposables,
  };
}
