import * as THREE from 'three';
import { LIGHTS, PALETTE, WORLD } from '../data/index.ts';
import { createGlowSpriteTexture, createLightPoolTexture } from './textures.ts';

interface FixedLightChannel {
  light: THREE.PointLight | THREE.SpotLight;
  room: string;
  baseIntensity: number;
  flicker?: boolean;
  sightlineRoom?: string;
}

interface GlowEntry {
  basePower: number;
  flicker: boolean;
  sprite: THREE.Sprite;
  pool?: THREE.Mesh;
}

const _uvDir = new THREE.Vector3();

// Total real lights in Wing scene = strictly 8 (1 corridor PointLight + 1 display SpotLight + 5 room PointLights + 1 UV/AURA SpotLight).
// Never swapped, never enabled/disabled per frame — intensities smoothly damp per room (zero shader recompile, zero light popping).
export class LightingRig {
  private channels: FixedLightChannel[] = [];
  private glowEntries: GlowEntry[] = [];
  private uvOrAuraSpot: THREE.SpotLight;
  private hemiLight: THREE.HemisphereLight;
  private ambientLight: THREE.AmbientLight;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    const glowTex = createGlowSpriteTexture(this.disposables);
    const poolTex = createLightPoolTexture(this.disposables);

    // Brightened cool blue-grey ambient (~3x brighter than dark build) so rooms read clearly everywhere
    this.hemiLight = new THREE.HemisphereLight('#7A92BA', '#3A4864', 1.12);
    this.ambientLight = new THREE.AmbientLight('#4F6282', 0.44);
    scene.add(this.hemiLight, this.ambientLight);

    // 1. Corridor primary fluorescent tube (gentle 0.75..1.0 flicker, wide cool reach)
    const corrTube = new THREE.PointLight('#B8DAFF', 3.4, 24, 1.0);
    corrTube.position.set(0, 3.1, 0);
    corrTube.castShadow = false;
    scene.add(corrTube);
    this.channels.push({
      light: corrTube,
      room: 'Corridor',
      baseIntensity: 3.4,
      flicker: true,
    });

    // 2. Hero display case warm spotlight in Robotics Lab (always visible through corridor lab door glass)
    const caseSpot = new THREE.SpotLight('#FFE0B8', 5.2, 14, 0.54, 0.55, 1.05);
    caseSpot.position.set(-6.0, 3.22, -7.0);
    caseSpot.target.position.set(-6.0, 0.9, -7.0);
    caseSpot.castShadow = false;
    scene.add(caseSpot, caseSpot.target);
    this.channels.push({
      light: caseSpot,
      room: 'Robotics Lab',
      sightlineRoom: 'Corridor',
      baseIntensity: 5.2,
    });

    // 3. Robotics Lab main warm workbench fill
    const labFill = new THREE.PointLight('#FFDDB6', 3.1, 15, 1.05);
    labFill.position.set(-6.0, 2.8, -6.8);
    labFill.castShadow = false;
    scene.add(labFill);
    this.channels.push({
      light: labFill,
      room: 'Robotics Lab',
      sightlineRoom: 'Corridor',
      baseIntensity: 3.1,
    });

    // 4. Robotics Lab dusk window cool-rose rim light
    const labDusk = new THREE.PointLight('#E8A89E', 2.4, 11.5, 1.1);
    labDusk.position.set(-9.5, 2.35, -10.8);
    labDusk.castShadow = false;
    scene.add(labDusk);
    this.channels.push({
      light: labDusk,
      room: 'Robotics Lab',
      baseIntensity: 2.4,
    });

    // 5. Storage Room overhead bulb
    const storageBulb = new THREE.PointLight('#FFE0B8', 2.9, 12, 1.1);
    storageBulb.position.set(3.0, 3.1, -7.0);
    storageBulb.castShadow = false;
    scene.add(storageBulb);
    this.channels.push({
      light: storageBulb,
      room: 'Storage Room',
      sightlineRoom: 'Robotics Lab',
      baseIntensity: 2.9,
    });

    // 6. Library warm desk banker lamp
    const libraryLamp = new THREE.PointLight('#FFE0B8', 3.1, 14, 1.08);
    libraryLamp.position.set(-5.2, 2.25, 6.4);
    libraryLamp.castShadow = false;
    scene.add(libraryLamp);
    this.channels.push({
      light: libraryLamp,
      room: 'Library',
      baseIntensity: 3.1,
    });

    // 7. Staff Room warm pendant lamp
    const staffPendant = new THREE.PointLight('#FFE0B8', 3.2, 14.5, 1.08);
    staffPendant.position.set(5.4, 2.6, 6.8);
    staffPendant.castShadow = false;
    scene.add(staffPendant);
    this.channels.push({
      light: staffPendant,
      room: 'Staff Room',
      baseIntensity: 3.2,
    });

    // 8. Shared Spotlight slot: UV torch during exploration OR Amber AURA spotlight inside Locker 14 during reveal
    this.uvOrAuraSpot = new THREE.SpotLight(
      PALETTE.uvGlow,
      0.001,
      WORLD.player.uvTorchRange,
      Math.acos(WORLD.player.uvConeCos),
      0.45,
      1.2,
    );
    this.uvOrAuraSpot.castShadow = false;
    scene.add(this.uvOrAuraSpot, this.uvOrAuraSpot.target);

    // Glow sprites + non-z-fighting floor light pools for all LIGHTS entries
    const poolGeo = new THREE.PlaneGeometry(3.8, 3.8);
    this.disposables.push(poolGeo);

    for (const def of LIGHTS) {
      const threePos = new THREE.Vector3(def.pos[0], def.pos[1], -def.pos[2]);
      const col = new THREE.Color(def.rgb[0], def.rgb[1], def.rgb[2]);

      const spriteMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: col,
        transparent: true,
        opacity: Math.min(0.85, def.power * 0.42),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.copy(threePos);
      const scale = def.spot ? 1.15 : 1.5;
      sprite.scale.set(scale, scale, 1);
      scene.add(sprite);
      this.disposables.push(spriteMat);

      let pool: THREE.Mesh | undefined;
      if (def.spot || def.id.startsWith('corr_tube')) {
        const poolMat = new THREE.MeshBasicMaterial({
          map: poolTex,
          color: col,
          transparent: true,
          opacity: Math.min(0.45, def.power * 0.22),
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        pool = new THREE.Mesh(poolGeo, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(threePos.x, 0.008, threePos.z);
        const rScale = def.id === 'case_spot' ? 1.25 : 1.5;
        pool.scale.set(rScale, rScale, 1);
        scene.add(pool);
        this.disposables.push(poolMat);
      }

      this.glowEntries.push({
        basePower: def.power,
        flicker: Boolean(def.flicker),
        sprite,
        pool,
      });
    }

    // Subtle dusk window volumetric shaft inside Robotics Lab north bay
    const shaftGeo = new THREE.PlaneGeometry(3.4, 3.6);
    const shaftMat = new THREE.MeshBasicMaterial({
      color: '#D89E94',
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const shaft = new THREE.Mesh(shaftGeo, shaftMat);
    shaft.position.set(-9.5, 1.45, -10.5);
    shaft.rotation.x = -0.58;
    scene.add(shaft);
    this.disposables.push(shaftGeo, shaftMat);
  }

  prepareForCompile(): void {
    this.uvOrAuraSpot.intensity = 1.0;
  }

  update(params: {
    dt: number;
    elapsed: number;
    camera: THREE.PerspectiveCamera;
    currentRoom: string;
    uvOn: boolean;
    auraRevealed: boolean;
    auraPulse: number;
    reduceMotion: boolean;
    dimStep: number;
  }): void {
    const dimMult = params.dimStep === 2 ? 0.78 : params.dimStep === 1 ? 0.90 : 1.0;

    // Gentle fluorescent undulation (strictly 0.75 to 1.0 intensity — zero strobing)
    let flickerMult = 1.0;
    if (!params.reduceMotion) {
      const t = params.elapsed;
      const wave =
        0.5 +
        0.28 * Math.sin(t * 5.2) +
        0.14 * Math.sin(t * 13.7 + 1.4) +
        0.08 * Math.sin(t * 23.1 + 0.7);
      flickerMult = 0.75 + Math.max(0, Math.min(1, wave)) * 0.25;
    }

    // Smooth intensity fade per room on fixed lights (zero on/off popping, zero allocations)
    for (let i = 0; i < this.channels.length; i++) {
      const ch = this.channels[i];
      let roomScale = 0.56;
      if (ch.room === params.currentRoom) {
        roomScale = 1.0;
      } else if (ch.sightlineRoom && ch.sightlineRoom === params.currentRoom) {
        roomScale = 0.88;
      }
      const f = ch.flicker ? flickerMult : 1.0;
      const target = ch.baseIntensity * roomScale * f * dimMult;
      ch.light.intensity = THREE.MathUtils.damp(ch.light.intensity, target, 4.5, params.dt);
    }

    // Glow sprites & floor pools match gentle flicker
    for (let i = 0; i < this.glowEntries.length; i++) {
      const entry = this.glowEntries[i];
      const f = entry.flicker ? flickerMult : 1.0;
      const spriteMat = entry.sprite.material as THREE.SpriteMaterial;
      spriteMat.opacity = Math.min(0.85, entry.basePower * 0.44) * f * dimMult;
      if (entry.pool) {
        const poolMat = entry.pool.material as THREE.MeshBasicMaterial;
        poolMat.opacity = Math.min(0.42, entry.basePower * 0.21) * f * dimMult;
      }
    }

    // Slot 8: Amber AURA Locker 14 spotlight during closing reveal, else UV torch following camera
    if (params.auraRevealed) {
      this.uvOrAuraSpot.color.set(PALETTE.amber);
      this.uvOrAuraSpot.position.set(7.89, 1.45, -1.12);
      this.uvOrAuraSpot.target.position.set(7.89, 0.93, -1.74);
      this.uvOrAuraSpot.target.updateMatrixWorld();
      this.uvOrAuraSpot.distance = 4.5;
      this.uvOrAuraSpot.angle = 0.65;
      this.uvOrAuraSpot.intensity = 3.2 * params.auraPulse;
    } else if (params.uvOn) {
      this.uvOrAuraSpot.color.set(PALETTE.uvGlow);
      this.uvOrAuraSpot.distance = WORLD.player.uvTorchRange;
      this.uvOrAuraSpot.angle = Math.acos(WORLD.player.uvConeCos);
      this.uvOrAuraSpot.position.copy(params.camera.position);
      params.camera.getWorldDirection(_uvDir);
      this.uvOrAuraSpot.target.position.copy(params.camera.position).add(_uvDir.multiplyScalar(3));
      this.uvOrAuraSpot.target.updateMatrixWorld();
      this.uvOrAuraSpot.intensity = 4.6;
    } else {
      this.uvOrAuraSpot.intensity = 0;
    }
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}
