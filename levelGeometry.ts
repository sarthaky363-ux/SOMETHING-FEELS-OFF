import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, WORLD } from '../data/index.ts';
import type { AABB2D } from './props.ts';
import {
  createConcreteTexture,
  createStaffTileTexture,
  createTerrazzoTexture,
  createWallPlasterTexture,
  createWoodTexture,
} from './textures.ts';

export interface LevelGeometryResult {
  wallMeshes: THREE.Mesh[];
  wallColliders: AABB2D[];
  disposables: Array<{ dispose: () => void }>;
}

export function getRoomAtPosition(x: number, zThree: number): string {
  const zUrsina = -zThree;
  for (const [roomName, info] of Object.entries(WORLD.rooms)) {
    const [xMin, xMax, zMin, zMax] = info.bounds;
    if (x >= xMin && x <= xMax && zUrsina >= zMin && zUrsina <= zMax) {
      return roomName;
    }
  }
  return 'Corridor';
}

export function buildLevelGeometry(
  scene: THREE.Scene,
  maxAniso: number,
  isSoftwareGl: boolean,
): LevelGeometryResult {
  const disposables: Array<{ dispose: () => void }> = [];
  const wallMeshes: THREE.Mesh[] = [];
  const wallColliders: AABB2D[] = [];

  const levelGroup = new THREE.Group();
  scene.add(levelGroup);

  const H = WORLD.ceilingHeight;
  const T = WORLD.wallThickness;

  const terrazzoCorr = createTerrazzoTexture(maxAniso, disposables, 8, 2);
  const terrazzoLab = createTerrazzoTexture(maxAniso, disposables, 4, 4);
  const woodTex = createWoodTexture(maxAniso, disposables);
  const concreteTex = createConcreteTexture(maxAniso, disposables);
  const staffTex = createStaffTileTexture(maxAniso, disposables);
  const wallTex = createWallPlasterTexture(maxAniso, disposables, 4);

  const corrFloorMat = new THREE.MeshStandardMaterial({ map: terrazzoCorr, roughness: 0.34, metalness: 0.14 });
  const labFloorMat = new THREE.MeshStandardMaterial({ map: terrazzoLab, roughness: 0.42, metalness: 0.12 });
  const libFloorMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.05 });
  const storageFloorMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.88, metalness: 0.04 });
  const staffFloorMat = new THREE.MeshStandardMaterial({ map: staffTex, roughness: 0.52, metalness: 0.1 });
  const ceilMat = new THREE.MeshStandardMaterial({ color: PALETTE.ceiling, roughness: 0.88, metalness: 0.04 });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.78, metalness: 0.04 });

  disposables.push(
    corrFloorMat,
    labFloorMat,
    libFloorMat,
    storageFloorMat,
    staffFloorMat,
    ceilMat,
    wallMat,
  );

  const ceilingParts: THREE.BufferGeometry[] = [];
  const wallParts: THREE.BufferGeometry[] = [];
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);

  const addRoomFloorCeil = (
    xMin: number,
    xMax: number,
    zMinThree: number,
    zMaxThree: number,
    floorMat: THREE.Material,
  ): void => {
    const w = xMax - xMin;
    const d = zMaxThree - zMinThree;
    const cx = (xMin + xMax) / 2;
    const cz = (zMinThree + zMaxThree) / 2;

    const fGeo = new THREE.PlaneGeometry(w, d);
    const fMesh = new THREE.Mesh(fGeo, floorMat);
    fMesh.rotation.x = -Math.PI / 2;
    fMesh.position.set(cx, 0, cz);
    fMesh.receiveShadow = true;
    levelGroup.add(fMesh);
    disposables.push(fGeo);

    const cGeo = new THREE.PlaneGeometry(w, d);
    cGeo.rotateX(Math.PI / 2);
    cGeo.translate(cx, H, cz);
    ceilingParts.push(cGeo.toNonIndexed());
    cGeo.dispose();
  };

  // Floors & ceilings for all 5 rooms (Ursina [xMin,xMax,zMin,zMax] => Three z [-zMax, -zMin])
  addRoomFloorCeil(-12, 12, -2, 2, corrFloorMat);       // Corridor
  addRoomFloorCeil(-12, 0, -12, -2, labFloorMat);      // Robotics Lab
  addRoomFloorCeil(0, 6, -10, -4, storageFloorMat);    // Storage Room
  addRoomFloorCeil(-12, -1, 2, 11, libFloorMat);       // Library
  addRoomFloorCeil(1, 12, 2, 10, staffFloorMat);       // Staff Room

  // Merge all 5 ceiling planes into 1 static draw call
  const mergedCeilGeo = mergeGeometries(ceilingParts, false);
  for (const p of ceilingParts) p.dispose();
  if (mergedCeilGeo) {
    const ceilMesh = new THREE.Mesh(mergedCeilGeo, ceilMat);
    levelGroup.add(ceilMesh);
    disposables.push(mergedCeilGeo);
  }

  // Non-overlapping wall helper: trims corners cleanly so no two wall boxes share coplanar faces
  const addWallBox = (
    x1: number,
    x2: number,
    z1: number,
    z2: number,
    y1 = 0,
    y2 = H,
    collide = true,
  ): void => {
    const w = Math.abs(x2 - x1);
    const d = Math.abs(z2 - z1);
    const h = Math.abs(y2 - y1);
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const cz = (z1 + z2) / 2;

    const geo = new THREE.BoxGeometry(w, h, d);
    pos.set(cx, cy, cz);
    mat4.compose(pos, quat, scale);
    geo.applyMatrix4(mat4);
    wallParts.push(geo.toNonIndexed());
    geo.dispose();

    if (collide) {
      wallColliders.push({
        minX: Math.min(x1, x2),
        maxX: Math.max(x1, x2),
        minZ: Math.min(z1, z2),
        maxZ: Math.max(z1, z2),
      });
    }
  };

  // Corridor North Wall (Three z in [-2.24, -2.0]), door_robotics_lab at x in [-6.9, -5.1]
  addWallBox(-12.24, -6.9, -2.24, -2.0);
  addWallBox(-6.9, -5.1, -2.24, -2.0, WORLD.doorHeight, H, false);
  addWallBox(-5.1, 12.24, -2.24, -2.0);

  // Corridor South Wall (Three z in [2.0, 2.24]), doors at [-7.4, -5.6] and [5.6, 7.4]
  addWallBox(-12.24, -7.4, 2.0, 2.24);
  addWallBox(-7.4, -5.6, 2.0, 2.24, WORLD.doorHeight, H, false);
  addWallBox(-5.6, 5.6, 2.0, 2.24);
  addWallBox(5.6, 7.4, 2.0, 2.24, WORLD.doorHeight, H, false);
  addWallBox(7.4, 12.24, 2.0, 2.24);

  // Corridor West & East end walls (trimmed strictly between z = -2.0 and +2.0 to avoid corner overlap)
  addWallBox(-12.24, -12.0, -2.0, 2.0);
  addWallBox(12.0, 12.24, -2.0, 2.0);

  // Robotics Lab walls: West (trimmed between -12.0 and -2.24), North (with dusk window bay x [-11.3, -7.7], y [0.95, 2.75])
  addWallBox(-12.24, -12.0, -12.0, -2.24);
  addWallBox(-12.24, -11.3, -12.24, -12.0);
  addWallBox(-11.3, -7.7, -12.24, -12.0, 0, 0.95, true);
  addWallBox(-11.3, -7.7, -12.24, -12.0, 2.75, H, false);
  addWallBox(-7.7, 0.24, -12.24, -12.0);

  // Shared Lab / Storage East wall (x in [0.0, 0.24], trimmed between -12.0 and -2.24)
  addWallBox(0.0, 0.24, -12.0, -7.9);
  addWallBox(0.0, 0.24, -7.9, -6.1, WORLD.doorHeight, H, false);
  addWallBox(0.0, 0.24, -6.1, -2.24);

  // Storage Room South, North, East walls (trimmed to avoid shared-wall overlap at x=0..0.24)
  addWallBox(0.24, 6.24, -4.0, -4.0 + T);
  addWallBox(0.24, 6.24, -10.0 - T, -10.0);
  addWallBox(6.0, 6.0 + T, -10.0, -4.0);

  // Library West, South, East walls (trimmed between z=2.24..11.0 for W/E, full width on South)
  addWallBox(-12.24, -12.0, 2.24, 11.0);
  addWallBox(-12.24, -0.76, 11.0, 11.24);
  addWallBox(-1.0, -0.76, 2.24, 11.0);

  // Staff Room West, South, East walls (trimmed between z=2.24..10.0 for W/E, full width on South)
  addWallBox(0.76, 1.0, 2.24, 10.0);
  addWallBox(0.76, 12.24, 10.0, 10.24);
  addWallBox(12.0, 12.24, 2.24, 10.0);

  // Merge all static room walls into ONE mesh (drastically reduces draw calls & raycast cost)
  const mergedWallGeo = mergeGeometries(wallParts, false);
  for (const p of wallParts) p.dispose();
  if (mergedWallGeo) {
    const mergedWallMesh = new THREE.Mesh(mergedWallGeo, wallMat);
    mergedWallMesh.castShadow = !isSoftwareGl;
    mergedWallMesh.receiveShadow = true;
    levelGroup.add(mergedWallMesh);
    wallMeshes.push(mergedWallMesh);
    disposables.push(mergedWallGeo);
  }

  return { wallMeshes, wallColliders, disposables };
}
