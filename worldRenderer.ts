import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine } from '../audio/audioEngine.ts';
import { PALETTE, WORLD } from '../data/index.ts';
import type { GameMode, InteractPrompt, QualityTier } from '../state/gameState.ts';
import { buildLevelGeometry, getRoomAtPosition } from './levelGeometry.ts';
import { LightingRig } from './lighting.ts';
import {
  buildWorldProps,
  type AABB2D,
  type InteractableTarget,
  type SlidingDoorInstance,
} from './props.ts';
import {
  buildSuspects,
  updateSuspectsAnimation,
  type SuspectRig,
} from './suspects.ts';
import { createTitleSlateTexture } from './textures.ts';

const _raycaster = new THREE.Raycaster();
const _centerNDC = new THREE.Vector2(0, 0);
const _camDir = new THREE.Vector3();
const _camUp = new THREE.Vector3();
const _toTarget = new THREE.Vector3();

// Cap linear/exp fog opacity at 0.35 globally so distant rooms stay clear while keeping atmosphere
let fogShaderPatched = false;
function patchGlobalFogCap(): void {
  if (fogShaderPatched) return;
  fogShaderPatched = true;
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(
    'gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
    'fogFactor = min( fogFactor, 0.35 );\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );',
  );
}

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean; reason?: string } {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      probeCanvas.getContext('webgl2') ||
      probeCanvas.getContext('webgl') ||
      probeCanvas.getContext('experimental-webgl');
    if (!gl) {
      return {
        supported: false,
        isSoftwareGl: false,
        reason: 'WebGL is disabled or unsupported in this browser.',
      };
    }

    const webgl = gl as WebGLRenderingContext;
    const ext = webgl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : webgl.RENDERER;
    const rendererString = String(webgl.getParameter(param) ?? '');
    webgl.getExtension('WEBGL_lose_context')?.loseContext();

    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(
      rendererString,
    );
    return { supported: true, isSoftwareGl };
  } catch (err) {
    return {
      supported: false,
      isSoftwareGl: false,
      reason: err instanceof Error ? err.message : 'Unable to initialize WebGL context.',
    };
  }
}

export class WorldRenderer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private titleScene: THREE.Scene;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private slateCubeGroup: THREE.Group;
  private wingGroup: THREE.Group;

  private lightingRig: LightingRig | null = null;
  private doors: SlidingDoorInstance[] = [];
  private doorMap = new Map<string, SlidingDoorInstance>();
  private interactables: InteractableTarget[] = [];
  private interactableByProxy = new Map<THREE.Object3D, InteractableTarget>();
  private anomalyByProxy = new Map<THREE.Object3D, InteractableTarget>();
  private anomalyProxies: THREE.Object3D[] = [];
  private uvClueMeshes = new Map<string, THREE.Mesh>();
  private wallOccludingMeshes: THREE.Mesh[] = [];
  private staticColliders: AABB2D[] = [];
  private activeColliderScratch: AABB2D[] = [];
  private blockerScratch: THREE.Object3D[] = [];
  private candidateProxyScratch: THREE.Object3D[] = [];
  private visibleUvScratch = new Set<string>();

  private outlineWire: THREE.LineSegments;
  private outlineMat: THREE.LineBasicMaterial;
  private currentTarget: InteractableTarget | null = null;

  private suspectRigs: SuspectRig[] = [];
  private auraCoreMat: THREE.MeshStandardMaterial | null = null;
  private auraCoreGlowSprite: THREE.Sprite | null = null;
  private locker14DoorPivot: THREE.Group | null = null;
  private auraRevealed = false;

  private envRT: THREE.WebGLRenderTarget | null = null;
  private disposables: Array<{ dispose: () => void }> = [];

  public readonly isSoftwareGl: boolean;
  public qualityTier: QualityTier = 'HIGH';
  public estimatedFps = 60;
  private contextLost = false;
  private probeAccum = 0;
  private probeFrames = 0;
  private probeDone = false;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private onQualityDetected?: (tier: QualityTier) => void;
  private onWebGLFail?: (msg: string) => void;
  private onLoadProgress?: (pct: number, label: string) => void;
  private onResizeBound: () => void;

  constructor(
    container: HTMLElement,
    options?: {
      onQualityDetected?: (tier: QualityTier) => void;
      onWebGLFail?: (msg: string) => void;
      onLoadProgress?: (pct: number, label: string) => void;
    },
  ) {
    patchGlobalFogCap();

    this.container = container;
    this.onQualityDetected = options?.onQualityDetected;
    this.onWebGLFail = options?.onWebGLFail;
    this.onLoadProgress = options?.onLoadProgress;

    this.titleScene = new THREE.Scene();
    this.titleScene.background = new THREE.Color('#0B0F1A');

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1A2236');
    this.scene.fog = new THREE.Fog('#1A2236', 14, 60);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(WORLD.player.fov, width / height, 0.08, 75);

    this.slateCubeGroup = new THREE.Group();
    this.wingGroup = new THREE.Group();

    // 12-edge wire outline box for interactive targets
    const unitBoxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.outlineMat = new THREE.LineBasicMaterial({ color: PALETTE.clueOutline });
    this.outlineWire = new THREE.LineSegments(unitBoxEdges, this.outlineMat);
    this.outlineWire.visible = false;
    this.disposables.push(unitBoxEdges, this.outlineMat);

    const probe = detectSoftwareWebGL();
    this.isSoftwareGl = probe.isSoftwareGl;
    this.onResizeBound = () => this.handleResize();

    if (!probe.supported) {
      this.onWebGLFail?.(probe.reason ?? 'WebGL is not available on this device.');
      return;
    }

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      this.onWebGLFail?.(err instanceof Error ? err.message : 'Failed to create WebGLRenderer.');
      return;
    }

    const renderer = this.renderer;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !this.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('aria-label', '3D game viewport');

    renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
    });
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });

    this.container.appendChild(renderer.domElement);

    this.onLoadProgress?.(18, 'Initializing WebGL environment...');
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.titleScene.environment = this.envRT.texture;
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.onLoadProgress?.(42, 'Constructing title scene...');
    this.buildTitleScene();
    this.onLoadProgress?.(68, 'Building Robotics Wing & suspects...');
    this.buildWingScene();
    this.scene.add(this.outlineWire);

    this.onLoadProgress?.(88, 'Pre-compiling wing shaders & lights...');
    this.precompileScenes(renderer);
    this.onLoadProgress?.(100, 'Ready');

    window.addEventListener('resize', this.onResizeBound);
  }

  private precompileScenes(renderer: THREE.WebGLRenderer): void {
    // Compile both isolated scenes cleanly so zero shader compilation occurs during gameplay
    this.camera.position.set(0, 1.45, 4.4);
    this.camera.lookAt(0, 1.35, 0);
    renderer.compile(this.titleScene, this.camera);

    this.wingGroup.visible = true;
    for (const mesh of this.uvClueMeshes.values()) {
      mesh.visible = true;
    }
    this.outlineWire.visible = true;
    this.lightingRig?.prepareForCompile();

    this.camera.position.set(WORLD.player.spawn[0], WORLD.player.eyeHeight, -WORLD.player.spawn[2]);
    this.camera.rotation.set(0, (-WORLD.player.spawnYaw * Math.PI) / 180, 0, 'YXZ');
    renderer.compile(this.scene, this.camera);

    for (const mesh of this.uvClueMeshes.values()) {
      mesh.visible = false;
    }
    this.outlineWire.visible = false;
  }

  get canvas(): HTMLCanvasElement | null {
    return this.renderer?.domElement ?? null;
  }

  get isReady(): boolean {
    return this.renderer !== null;
  }

  private buildTitleScene(): void {
    const maxAniso = this.renderer?.capabilities.getMaxAnisotropy() ?? 1;
    const slateTex = createTitleSlateTexture(maxAniso, this.disposables);

    const keyLight = new THREE.DirectionalLight('#FFE4C4', 1.35);
    keyLight.position.set(3.5, 5.2, 4.0);
    const rimLight = new THREE.DirectionalLight(PALETTE.clueOutline, 0.9);
    rimLight.position.set(-4.0, 2.6, -4.5);

    const cubeGeo = new THREE.BoxGeometry(1.42, 1.42, 1.42);
    const slateMat = new THREE.MeshStandardMaterial({
      color: PALETTE.wall,
      map: slateTex,
      roughness: 0.48,
      metalness: 0.28,
    });
    const cubeMesh = new THREE.Mesh(cubeGeo, slateMat);

    const innerGeo = new THREE.BoxGeometry(1.46, 0.12, 1.46);
    const innerMat = new THREE.MeshStandardMaterial({
      color: PALETTE.metalDark,
      roughness: 0.25,
      metalness: 0.8,
    });
    const bandMesh = new THREE.Mesh(innerGeo, innerMat);

    const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.48, 1.48, 1.48));
    const edgesMat = new THREE.LineBasicMaterial({
      color: PALETTE.clueOutline,
      transparent: true,
      opacity: 0.35,
    });
    const wireFrame = new THREE.LineSegments(edgesGeo, edgesMat);

    this.slateCubeGroup.add(cubeMesh, bandMesh, wireFrame);
    this.slateCubeGroup.position.set(0, 1.48, 0);
    this.slateCubeGroup.rotation.set(0.32, 0.65, 0.14);

    const plinthGeo = new THREE.CylinderGeometry(1.25, 1.35, 0.06, 32);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: PALETTE.panelAlt,
      roughness: 0.55,
      metalness: 0.35,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set(0, 0.03, 0);

    this.disposables.push(cubeGeo, slateMat, innerGeo, innerMat, edgesGeo, edgesMat, plinthGeo, plinthMat);
    this.titleScene.add(keyLight, rimLight, this.slateCubeGroup, plinth);
  }

  private buildWingScene(): void {
    const maxAniso = this.renderer?.capabilities.getMaxAnisotropy() ?? 1;

    const levelProxy = new THREE.Group();
    this.wingGroup.add(levelProxy);

    const levelRes = buildLevelGeometry(
      levelProxy as unknown as THREE.Scene,
      maxAniso,
      this.isSoftwareGl,
    );
    const propsRes = buildWorldProps(
      levelProxy as unknown as THREE.Scene,
      maxAniso,
      this.isSoftwareGl,
    );
    this.lightingRig = new LightingRig(levelProxy as unknown as THREE.Scene);
    const suspectsRes = buildSuspects(levelProxy, maxAniso, this.isSoftwareGl);
    this.suspectRigs = suspectsRes.rigs;

    this.auraCoreMat = propsRes.auraCoreMat;
    this.auraCoreGlowSprite = propsRes.auraCoreGlowSprite;
    this.locker14DoorPivot = propsRes.locker14DoorPivot;

    this.wallOccludingMeshes = levelRes.wallMeshes;
    this.staticColliders = [...levelRes.wallColliders, ...propsRes.solidBoxes, ...suspectsRes.solidBoxes];
    this.doors = propsRes.doors;
    for (const d of this.doors) {
      this.doorMap.set(d.id, d);
    }

    this.interactables = [...propsRes.interactables, ...suspectsRes.interactables];
    for (const item of this.interactables) {
      this.interactableByProxy.set(item.proxy, item);
    }

    for (const a of propsRes.anomalies) {
      this.anomalyByProxy.set(a.proxy, a);
      this.anomalyProxies.push(a.proxy);
    }

    this.uvClueMeshes = propsRes.uvClueMeshes;
    this.disposables.push(
      ...levelRes.disposables,
      ...propsRes.disposables,
      ...suspectsRes.disposables,
    );

    this.scene.add(this.wingGroup);
  }

  resetForCampaign(): void {
    for (const d of this.doors) {
      d.isOpen = false;
      d.openProgress = 0;
      if (d.axis === 'x') {
        d.leafGroup.position.x = d.centerThree;
        d.hitProxy.position.x = d.centerThree;
      } else {
        d.leafGroup.position.z = d.centerThree;
        d.hitProxy.position.z = d.centerThree;
      }
    }
    this.auraRevealed = false;
    if (this.locker14DoorPivot) {
      this.locker14DoorPivot.rotation.y = 0;
    }
    if (this.auraCoreMat) {
      this.auraCoreMat.color.set('#74B9D8');
      this.auraCoreMat.emissive.set('#3C88AD');
      this.auraCoreMat.emissiveIntensity = 0.75;
    }
    if (this.auraCoreGlowSprite) {
      const mat = this.auraCoreGlowSprite.material as THREE.SpriteMaterial;
      mat.color.set('#74B9D8');
      mat.opacity = 0.25;
      this.auraCoreGlowSprite.scale.set(0.45, 0.45, 1);
    }
  }

  revealLocker14Aura(): void {
    this.auraRevealed = true;
    if (this.auraCoreMat) {
      this.auraCoreMat.color.set(PALETTE.amber);
      this.auraCoreMat.emissive.set(PALETTE.amber);
      this.auraCoreMat.emissiveIntensity = 1.65;
    }
    if (this.auraCoreGlowSprite) {
      const mat = this.auraCoreGlowSprite.material as THREE.SpriteMaterial;
      mat.color.set(PALETTE.amber);
      mat.opacity = 0.85;
      this.auraCoreGlowSprite.scale.set(0.75, 0.75, 1);
    }
  }

  getActiveColliders(): AABB2D[] {
    const result = this.activeColliderScratch;
    result.length = 0;
    for (let i = 0; i < this.staticColliders.length; i++) {
      result.push(this.staticColliders[i]);
    }
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (d.openProgress < 0.72) {
        result.push(d.solidBox);
      }
    }
    return result;
  }

  getRoomName(x: number, zThree: number): string {
    return getRoomAtPosition(x, zThree);
  }

  getDoorWorldPos(doorId: string): { x: number; y: number; z: number } | undefined {
    return this.doorMap.get(doorId)?.audioPos;
  }

  toggleDoor(doorId: string): boolean {
    const door = this.doorMap.get(doorId);
    if (!door) return false;
    door.isOpen = !door.isOpen;
    return door.isOpen;
  }

  getTargetedInteractable(): InteractableTarget | null {
    return this.currentTarget;
  }

  probeAnomalyAtCrosshair(): string | null {
    _raycaster.setFromCamera(_centerNDC, this.camera);
    _raycaster.far = WORLD.player.interactDistance;

    const blockers = this.blockerScratch;
    blockers.length = 0;
    for (let i = 0; i < this.wallOccludingMeshes.length; i++) {
      blockers.push(this.wallOccludingMeshes[i]);
    }
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (d.openProgress < 0.72) blockers.push(d.hitProxy);
    }
    const blockHits = _raycaster.intersectObjects(blockers, false);
    const maxDist = blockHits.length > 0 ? blockHits[0].distance : WORLD.player.interactDistance;

    const hits = _raycaster.intersectObjects(this.anomalyProxies, false);
    if (hits.length > 0 && hits[0].distance <= maxDist + 0.05) {
      return this.anomalyByProxy.get(hits[0].object)?.id ?? null;
    }
    return null;
  }

  private updateUvCluesAndRaycast(uvOn: boolean): InteractPrompt | null {
    this.camera.getWorldDirection(_camDir);

    const visibleUvIds = this.visibleUvScratch;
    visibleUvIds.clear();
    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      if (!item.uvOnly) continue;
      const mesh = this.uvClueMeshes.get(item.id);
      if (!mesh) continue;

      if (!uvOn) {
        mesh.visible = false;
        continue;
      }
      _toTarget.copy(item.center).sub(this.camera.position);
      const dist = _toTarget.length();
      if (dist <= WORLD.player.uvClueRange && dist > 0.01) {
        _toTarget.divideScalar(dist);
        const cos = _toTarget.dot(_camDir);
        const lit = cos >= WORLD.player.uvConeCos;
        mesh.visible = lit;
        if (lit) visibleUvIds.add(item.id);
      } else {
        mesh.visible = false;
      }
    }

    // Raycast from crosshair within 3.1 m, blocked by walls & closed doors (zero per-frame array allocs)
    _raycaster.setFromCamera(_centerNDC, this.camera);
    _raycaster.far = WORLD.player.interactDistance;

    const blockers = this.blockerScratch;
    blockers.length = 0;
    for (let i = 0; i < this.wallOccludingMeshes.length; i++) {
      blockers.push(this.wallOccludingMeshes[i]);
    }
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      if (d.openProgress < 0.72) blockers.push(d.hitProxy);
    }
    const blockHits = _raycaster.intersectObjects(blockers, false);
    const blockDist = blockHits.length > 0 ? blockHits[0].distance : WORLD.player.interactDistance;

    const candidateProxies = this.candidateProxyScratch;
    candidateProxies.length = 0;
    for (let i = 0; i < this.interactables.length; i++) {
      const item = this.interactables[i];
      if (item.uvOnly && !visibleUvIds.has(item.id)) continue;
      candidateProxies.push(item.proxy);
    }

    const hits = _raycaster.intersectObjects(candidateProxies, false);
    let chosen: InteractableTarget | null = null;
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      const match = this.interactableByProxy.get(h.object);
      if (!match) continue;
      if (match.kind === 'door' || h.distance <= blockDist + 0.04) {
        chosen = match;
        break;
      }
    }

    this.currentTarget = chosen;
    if (!chosen) {
      this.outlineWire.visible = false;
      return null;
    }

    this.outlineWire.visible = true;
    this.outlineWire.position.copy(chosen.center);
    if (chosen.kind === 'door') {
      const door = this.doorMap.get(chosen.id);
      if (door) {
        this.outlineWire.position.copy(door.hitProxy.position);
      }
    }
    this.outlineWire.scale.set(
      chosen.size.x + 0.02,
      chosen.size.y + 0.02,
      chosen.size.z + 0.02,
    );
    this.outlineMat.color.set(chosen.uvOnly ? PALETTE.uvGlow : PALETTE.clueOutline);

    if (chosen.kind === 'door') {
      const door = this.doorMap.get(chosen.id);
      const verb = door?.isOpen ? 'Close' : 'Open';
      return { kind: 'door', id: chosen.id, label: `[E] ${verb} ${chosen.label}` };
    }
    if (chosen.kind === 'station') {
      return { kind: 'station', id: chosen.id, label: `[E] Use ${chosen.label}` };
    }
    if (chosen.kind === 'suspect') {
      return { kind: 'suspect', id: chosen.id, label: `[E] Talk to ${chosen.label}` };
    }
    return {
      kind: 'clue',
      id: chosen.id,
      label: `[E] Inspect ${chosen.label}`,
      uvOnly: chosen.uvOnly,
    };
  }

  private handleResize(): void {
    if (!this.renderer) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  }

  updateAndRender(params: {
    dt: number;
    elapsed: number;
    mode: GameMode;
    reduceMotion: boolean;
    uvOn: boolean;
    currentRoom: string;
    cinematicElapsed: number;
    cinematicDuration: number;
    playerPos: { x: number; y: number; z: number };
    playerYaw: number;
    playerPitch: number;
    dimStep: number;
    nervousnessMap: Record<string, number>;
    kabirCracked: boolean;
  }): InteractPrompt | null {
    if (!this.renderer || this.contextLost) return null;

    // Rolling FPS tracker
    this.fpsAccum += params.dt;
    this.fpsFrames += 1;
    if (this.fpsAccum >= 0.5) {
      this.estimatedFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // 2-second frame-time probe targeting 60 FPS
    if (!this.probeDone) {
      this.probeAccum += params.dt;
      this.probeFrames += 1;
      if (this.probeAccum >= 2.0) {
        this.probeDone = true;
        const avgMs = (this.probeAccum / Math.max(1, this.probeFrames)) * 1000;
        const tier: QualityTier = avgMs > 34 ? 'LOW' : avgMs > 20 ? 'MEDIUM' : 'HIGH';
        this.qualityTier = tier;
        if (tier === 'LOW' && !this.isSoftwareGl) {
          this.renderer.setPixelRatio(1);
          this.renderer.shadowMap.enabled = false;
        }
        this.onQualityDetected?.(tier);
      }
    }

    // Animate sliding doors
    for (let i = 0; i < this.doors.length; i++) {
      const d = this.doors[i];
      const targetOpen = d.isOpen ? 1 : 0;
      d.openProgress = THREE.MathUtils.damp(d.openProgress, targetOpen, 8.5, params.dt);
      const slideOffset = d.openProgress * (WORLD.doorWidth - 0.14) * d.slideDir;
      if (d.axis === 'x') {
        d.leafGroup.position.x = d.centerThree + slideOffset;
        d.hitProxy.position.x = d.centerThree + slideOffset;
      } else {
        d.leafGroup.position.z = d.centerThree - slideOffset;
        d.hitProxy.position.z = d.centerThree - slideOffset;
      }
    }

    const inTitleView = params.mode === 'title' || params.mode === 'controls';
    let prompt: InteractPrompt | null = null;
    let auraPulse = 1.0;

    if (inTitleView) {
      this.outlineWire.visible = false;
      const rotSpeed = params.reduceMotion ? 0.08 : 0.28;
      this.slateCubeGroup.rotation.y += params.dt * rotSpeed;
      this.slateCubeGroup.rotation.x =
        0.32 + (params.reduceMotion ? 0 : Math.sin(params.elapsed * 0.45) * 0.08);
      this.slateCubeGroup.position.y =
        1.48 + (params.reduceMotion ? 0 : Math.sin(params.elapsed * 0.9) * 0.05);

      this.camera.position.set(0, 1.45, 4.4);
      this.camera.rotation.set(0, 0, 0);
      this.camera.lookAt(0, 1.35, 0);
      this.renderer.render(this.titleScene, this.camera);
      return null;
    }

    if (params.mode === 'opening_cinematic') {
      this.outlineWire.visible = false;
      const t = Math.min(1, params.cinematicElapsed / Math.max(0.1, params.cinematicDuration));
      const smooth = t * t * (3 - 2 * t);
      if (t < 0.55) {
        const k = t / 0.55;
        this.camera.position.set(
          THREE.MathUtils.lerp(-9.5, -6.0, k),
          1.7,
          THREE.MathUtils.lerp(-11.0, -4.6, k),
        );
        this.camera.lookAt(-6.0, 1.2, -7.0);
      } else {
        const k = (smooth - 0.55) / 0.45;
        this.camera.position.set(
          THREE.MathUtils.lerp(-11.0, WORLD.player.spawn[0], k),
          WORLD.player.eyeHeight,
          0,
        );
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.y = (-WORLD.player.spawnYaw * Math.PI) / 180;
        this.camera.rotation.x = 0;
      }
    } else if (params.mode === 'closing_cinematic') {
      this.outlineWire.visible = false;
      const t = Math.min(1, params.cinematicElapsed / Math.max(0.1, params.cinematicDuration));
      const smooth = t * t * (3 - 2 * t);
      const l14x = 7.89;
      this.camera.position.set(
        THREE.MathUtils.lerp(4.2, l14x - 0.15, smooth),
        THREE.MathUtils.lerp(1.55, 1.08, smooth),
        THREE.MathUtils.lerp(-0.1, -0.58, smooth),
      );
      this.camera.lookAt(l14x, 0.94, -1.76);

      const doorRatio = Math.min(1, Math.max(0, (t - 0.22) / 0.35));
      const easedDoor = doorRatio * doorRatio * (3 - 2 * doorRatio);
      if (this.locker14DoorPivot) {
        this.locker14DoorPivot.rotation.y = easedDoor * ((88 * Math.PI) / 180);
      }
      if (!this.auraRevealed && t >= 0.22) {
        this.revealLocker14Aura();
        audioEngine.playLockerCreak({ x: l14x, y: 1.18, z: -1.76 });
      }
      if (this.auraRevealed && this.auraCoreMat) {
        auraPulse = params.reduceMotion ? 1.0 : 0.85 + Math.sin(params.elapsed * 4.5) * 0.35;
        this.auraCoreMat.emissiveIntensity = 1.65 * auraPulse;
        if (this.auraCoreGlowSprite) {
          const mat = this.auraCoreGlowSprite.material as THREE.SpriteMaterial;
          mat.opacity = 0.72 * auraPulse;
        }
      }
    } else {
      // Steady camera (zero head bob, zero settle/shake)
      this.camera.position.set(
        params.playerPos.x,
        params.playerPos.y,
        params.playerPos.z,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = params.playerYaw;
      this.camera.rotation.x = params.playerPitch;
      this.camera.updateMatrixWorld(true);
      this.wingGroup.updateMatrixWorld(true);

      if (params.mode === 'playing') {
        prompt = this.updateUvCluesAndRaycast(params.uvOn);
      } else {
        this.outlineWire.visible = false;
      }
    }

    // Update Web Audio spatial listener to follow camera
    this.camera.getWorldDirection(_camDir);
    _camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    audioEngine.updateListener(this.camera.position, _camDir, _camUp);

    updateSuspectsAnimation(this.suspectRigs, {
      dt: params.dt,
      elapsed: params.elapsed,
      playerPos: this.camera.position,
      reduceMotion: params.reduceMotion,
      nervousnessMap: params.nervousnessMap,
      dimStep: params.dimStep,
      kabirCracked: params.kabirCracked,
    });

    if (this.lightingRig) {
      this.lightingRig.update({
        dt: params.dt,
        elapsed: params.elapsed,
        camera: this.camera,
        currentRoom: params.currentRoom,
        uvOn: params.uvOn,
        auraRevealed: this.auraRevealed,
        auraPulse,
        reduceMotion: params.reduceMotion,
        dimStep: params.dimStep,
      });
    }

    this.renderer.render(this.scene, this.camera);
    return prompt;
  }

  scheduleNextFrame(tick: () => void): number {
    if (this.isSoftwareGl && this.renderer) {
      return window.setTimeout(() => requestAnimationFrame(tick), 24);
    }
    return requestAnimationFrame(tick);
  }

  dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    this.lightingRig?.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
    this.envRT?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
  }
}
