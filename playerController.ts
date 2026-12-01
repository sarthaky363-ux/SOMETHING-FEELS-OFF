import { GAME_CONSTANTS, WORLD } from '../data/index.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { gameState } from '../state/gameState.ts';
import type { AABB2D } from '../world/props.ts';
import type { WorldRenderer } from '../world/worldRenderer.ts';

function resolveCircleAABB(
  x: number,
  z: number,
  radius: number,
  box: AABB2D,
): [number, number] {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return [x, z];
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    return [x + (dx / dist) * overlap, z + (dz / dist) * overlap];
  }

  // Center inside AABB: push out along nearest edge
  const leftPen = x - box.minX;
  const rightPen = box.maxX - x;
  const topPen = z - box.minZ;
  const botPen = box.maxZ - z;
  const minPen = Math.min(leftPen, rightPen, topPen, botPen);
  if (minPen === leftPen) return [box.minX - radius, z];
  if (minPen === rightPen) return [box.maxX + radius, z];
  if (minPen === topPen) return [x, box.minZ - radius];
  return [x, box.maxZ + radius];
}

export class PlayerController {
  public pos = {
    x: WORLD.player.spawn[0],
    y: WORLD.player.eyeHeight,
    z: -WORLD.player.spawn[2],
  };
  public yaw = (-WORLD.player.spawnYaw * Math.PI) / 180;
  public pitch = 0;
  public headBobY = 0;

  private keys = new Set<string>();
  private walkPhase = 0;
  private lastStepIndex = 0;
  private stareSuspectId: string | null = null;
  private stareElapsed = 0;
  private qHoldElapsed = 0;
  private qTriggeredThisHold = false;
  private virtualForward = 0;
  private virtualRight = 0;

  private canvas: HTMLCanvasElement | null = null;
  private world: WorldRenderer | null = null;
  private touchLookId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onPointerLockChangeBound: () => void;
  private onPointerLockErrorBound: () => void;
  private onBlurBound: () => void;
  private onTouchStartBound: (e: TouchEvent) => void;
  private onTouchMoveBound: (e: TouchEvent) => void;
  private onTouchEndBound: (e: TouchEvent) => void;
  private onCanvasClickBound: () => void;

  private onCompleteIntroTyping?: () => void;
  private onCompleteDialogueTyping?: () => void;
  private onCompleteEpilogueTyping?: () => void;

  constructor(options?: {
    onCompleteIntroTyping?: () => void;
    onCompleteDialogueTyping?: () => void;
    onCompleteEpilogueTyping?: () => void;
  }) {
    this.onCompleteIntroTyping = options?.onCompleteIntroTyping;
    this.onCompleteDialogueTyping = options?.onCompleteDialogueTyping;
    this.onCompleteEpilogueTyping = options?.onCompleteEpilogueTyping;

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onMouseMoveBound = (e) => this.handleMouseMove(e);
    this.onPointerLockChangeBound = () => this.handlePointerLockChange();
    this.onPointerLockErrorBound = () => this.handlePointerLockError();
    this.onBlurBound = () => {
      this.keys.clear();
      this.qHoldElapsed = 0;
      this.qTriggeredThisHold = false;
    };
    this.onTouchStartBound = (e) => this.handleTouchStart(e);
    this.onTouchMoveBound = (e) => this.handleTouchMove(e);
    this.onTouchEndBound = (e) => this.handleTouchEnd(e);
    this.onCanvasClickBound = () => {
      const snap = gameState.snapshot;
      if (snap.mode === 'playing' && !snap.tapGateVisible && !snap.pointerLocked && !snap.isTouchDevice) {
        this.requestAudioAndPointerLock();
      }
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('mousemove', this.onMouseMoveBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.addEventListener('pointerlockerror', this.onPointerLockErrorBound);
  }

  attachWorld(world: WorldRenderer): void {
    this.world = world;
    this.attachCanvas(world.canvas);
  }

  attachCanvas(canvas: HTMLCanvasElement | null): void {
    this.canvas = canvas;
    if (!canvas) return;
    canvas.addEventListener('click', this.onCanvasClickBound);
    canvas.addEventListener('touchstart', this.onTouchStartBound, { passive: true });
    canvas.addEventListener('touchmove', this.onTouchMoveBound, { passive: true });
    canvas.addEventListener('touchend', this.onTouchEndBound, { passive: true });
  }

  setVirtualMove(forward: number, right: number): void {
    this.virtualForward = forward;
    this.virtualRight = right;
  }

  resetPose(): void {
    this.pos.x = WORLD.player.spawn[0];
    this.pos.y = WORLD.player.eyeHeight;
    this.pos.z = -WORLD.player.spawn[2];
    this.yaw = (-WORLD.player.spawnYaw * Math.PI) / 180;
    this.pitch = 0;
    this.headBobY = 0;
    this.walkPhase = 0;
    this.lastStepIndex = 0;
    this.stareSuspectId = null;
    this.stareElapsed = 0;
    this.qHoldElapsed = 0;
    this.qTriggeredThisHold = false;
    this.keys.clear();
  }

  requestAudioAndPointerLock(): void {
    const unlocked = audioEngine.unlock();
    if (unlocked) gameState.setAudioUnlocked(true);
    this.requestPointerLock();
  }

  requestPointerLock(): void {
    if (!this.canvas || gameState.snapshot.isTouchDevice) return;
    if (document.pointerLockElement === this.canvas) {
      gameState.setPointerLocked(true);
      return;
    }
    try {
      const result = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          gameState.dismissTapGate();
        });
      }
    } catch {
      gameState.dismissTapGate();
    }
  }

  exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Safe no-op
    }
  }

  triggerInteract(): void {
    if (gameState.snapshot.mode !== 'playing' || !this.world) return;
    const target = this.world.getTargetedInteractable();
    if (!target) return;

    if (target.kind === 'door') {
      const nowOpen = this.world.toggleDoor(target.id);
      audioEngine.playDoorSlide(nowOpen, this.world.getDoorWorldPos(target.id));
      return;
    }

    if (target.kind === 'clue') {
      this.exitPointerLock();
      audioEngine.playClueInspect();
      gameState.inspectClue(target.id);
      return;
    }

    if (target.kind === 'station') {
      this.exitPointerLock();
      audioEngine.playClick();
      if (target.id === 'cctv_monitor') {
        gameState.openCctv();
      } else if (target.id === 'locker_14') {
        gameState.openKeypad();
      }
      return;
    }

    if (target.kind === 'suspect') {
      this.exitPointerLock();
      audioEngine.playClick();
      gameState.openSuspectDialogue(target.id);
    }
  }

  triggerInstantGutCheck(): void {
    if (gameState.snapshot.mode !== 'playing' || !this.world) return;
    const anomalyId = this.world.probeAnomalyAtCrosshair();
    audioEngine.playGutCheck(Boolean(anomalyId));
    gameState.triggerGutResult(anomalyId, performance.now());
  }

  private handlePointerLockChange(): void {
    const wasLocked = gameState.snapshot.pointerLocked;
    const locked = Boolean(this.canvas && document.pointerLockElement === this.canvas);
    gameState.setPointerLocked(locked);
    if (
      wasLocked &&
      !locked &&
      gameState.snapshot.mode === 'playing' &&
      !gameState.snapshot.tapGateVisible
    ) {
      gameState.setMode('paused');
    }
  }

  private handlePointerLockError(): void {
    gameState.setPointerLocked(false);
    gameState.dismissTapGate();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    this.keys.add(code);
    const snap = gameState.snapshot;

    if (code === 'F3') {
      e.preventDefault();
      gameState.toggleFpsOverlay();
      return;
    }

    if (code === 'KeyM') {
      gameState.toggleMute();
      audioEngine.setMuted(gameState.snapshot.muted);
      return;
    }

    if (snap.mode === 'controls') {
      if (code === 'Escape' || code === 'Backspace') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.closeControls();
      }
      return;
    }

    if (snap.mode === 'opening_cinematic' || snap.mode === 'closing_cinematic') {
      if (code === 'Space' || code === 'Enter' || code === 'Escape') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.skipCinematic();
      }
      return;
    }

    if (snap.mode === 'intro') {
      if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        if (!snap.introTypingComplete) {
          this.onCompleteIntroTyping?.();
        } else {
          const unlocked = audioEngine.unlock();
          if (unlocked) gameState.setAudioUnlocked(true);
          audioEngine.playClick();
          gameState.setMode('playing');
        }
      }
      return;
    }

    if (snap.mode === 'playing') {
      if (code === 'Escape') {
        e.preventDefault();
        this.exitPointerLock();
        gameState.setMode('paused');
        return;
      }
      if (code === 'Tab') {
        e.preventDefault();
        this.exitPointerLock();
        audioEngine.playClick();
        gameState.setMode('notebook');
        return;
      }
      if (code === 'KeyF') {
        gameState.toggleUV();
        audioEngine.playUvToggle(gameState.snapshot.uvOn);
        return;
      }
      if (code === 'KeyE' && !snap.tapGateVisible && !e.repeat) {
        this.triggerInteract();
        return;
      }
      if (snap.tapGateVisible && (code === 'Space' || code === 'Enter')) {
        e.preventDefault();
        this.requestAudioAndPointerLock();
        gameState.dismissTapGate();
      }
      return;
    }

    if (snap.mode === 'paused') {
      if (code === 'Escape') {
        e.preventDefault();
        gameState.setMode('playing');
      }
      return;
    }

    if (snap.mode === 'inspect') {
      if (code === 'Escape' || code === 'KeyE' || code === 'Space' || code === 'Enter') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.setMode('playing');
      } else if (code === 'Tab') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.setMode('notebook');
      }
      return;
    }

    if (snap.mode === 'notebook') {
      if (code === 'Tab' || code === 'Escape') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.setMode('playing');
      } else if (code === 'Digit1') {
        audioEngine.playClick();
        gameState.setNotebookTab(1);
      } else if (code === 'Digit2') {
        audioEngine.playClick();
        gameState.setNotebookTab(2);
      } else if (code === 'Digit3') {
        audioEngine.playClick();
        gameState.setNotebookTab(3);
      }
      return;
    }

    if (snap.mode === 'dialogue') {
      if (code === 'Escape') {
        e.preventDefault();
        if (snap.dialogueShowEvidenceGrid) {
          gameState.toggleDialogueEvidenceGrid(false);
        } else {
          audioEngine.playClick();
          gameState.setMode('playing');
        }
      } else if (code === 'Space' && !snap.dialogueTypingComplete) {
        e.preventDefault();
        this.onCompleteDialogueTyping?.();
      }
      return;
    }

    if (snap.mode === 'cctv') {
      if (code === 'Escape') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.setMode('playing');
      } else if (code === 'ArrowLeft') {
        e.preventDefault();
        audioEngine.playCctvScrub();
        gameState.setCctvMinute(snap.cctvMinute - 0.5);
      } else if (code === 'ArrowRight') {
        e.preventDefault();
        audioEngine.playCctvScrub();
        gameState.setCctvMinute(snap.cctvMinute + 0.5);
      } else if (code === 'Space') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.toggleCctvPlay();
      }
      return;
    }

    if (snap.mode === 'keypad') {
      if (code === 'Escape') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.setMode('playing');
      } else if (code === 'Backspace') {
        e.preventDefault();
        gameState.backspaceKeypad();
      } else if (code === 'Enter') {
        e.preventDefault();
        gameState.submitKeypad();
      } else if (/^(Digit|Numpad)[0-9]$/.test(code)) {
        e.preventDefault();
        gameState.pressKeypadDigit(code.slice(-1));
      }
      return;
    }

    if (snap.mode === 'timeline') {
      if (code === 'Escape') {
        e.preventDefault();
        audioEngine.playClick();
        gameState.setMode('playing');
      }
      return;
    }

    if (snap.mode === 'epilogue') {
      if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        if (!snap.epilogueTypingComplete) {
          this.onCompleteEpilogueTyping?.();
        } else {
          audioEngine.playClick();
          gameState.advanceEpilogue();
        }
      }
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
    if (e.code === 'KeyQ') {
      this.qHoldElapsed = 0;
      this.qTriggeredThisHold = false;
      gameState.setGutHoldProgress(0);
    }
  }

  private handleMouseMove(e: MouseEvent): void {
    const snap = gameState.snapshot;
    if (snap.mode !== 'playing' || snap.tapGateVisible) return;
    if (!snap.pointerLocked) return;

    const sens = 0.0022 * snap.mouseSensitivity;
    this.yaw -= e.movementX * sens;
    this.pitch = Math.max(
      -Math.PI * 0.44,
      Math.min(Math.PI * 0.44, this.pitch - e.movementY * sens),
    );
  }

  private handleTouchStart(e: TouchEvent): void {
    const snap = gameState.snapshot;
    if (snap.mode !== 'playing' || snap.tapGateVisible) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.clientX >= window.innerWidth * 0.35 && this.touchLookId === null) {
        this.touchLookId = t.identifier;
        this.lastTouchX = t.clientX;
        this.lastTouchY = t.clientY;
      }
    }
  }

  private handleTouchMove(e: TouchEvent): void {
    const snap = gameState.snapshot;
    if (snap.mode !== 'playing' || snap.tapGateVisible) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.touchLookId) {
        const dx = t.clientX - this.lastTouchX;
        const dy = t.clientY - this.lastTouchY;
        this.lastTouchX = t.clientX;
        this.lastTouchY = t.clientY;
        const sens = 0.004 * snap.mouseSensitivity;
        this.yaw -= dx * sens;
        this.pitch = Math.max(
          -Math.PI * 0.44,
          Math.min(Math.PI * 0.44, this.pitch - dy * sens),
        );
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.touchLookId) {
        this.touchLookId = null;
      }
    }
  }

  update(dt: number): void {
    const snap = gameState.snapshot;
    if (snap.mode !== 'playing' || snap.tapGateVisible) {
      this.headBobY = 0;
      return;
    }

    // Hold Q gut-check timer (0.35 s)
    if (this.keys.has('KeyQ') && !this.qTriggeredThisHold) {
      this.qHoldElapsed += dt;
      const ratio = this.qHoldElapsed / GAME_CONSTANTS.gutCheckHoldSeconds;
      gameState.setGutHoldProgress(ratio);
      if (this.qHoldElapsed >= GAME_CONSTANTS.gutCheckHoldSeconds) {
        this.qTriggeredThisHold = true;
        this.triggerInstantGutCheck();
      }
    }

    // 3-second stare tracking on targeted suspect
    const targeted = this.world?.getTargetedInteractable();
    if (targeted && targeted.kind === 'suspect') {
      if (this.stareSuspectId === targeted.id) {
        this.stareElapsed += dt;
        if (this.stareElapsed >= GAME_CONSTANTS.stareSeconds) {
          this.stareElapsed = 0;
          gameState.triggerStareLine(targeted.id, performance.now());
        }
      } else {
        this.stareSuspectId = targeted.id;
        this.stareElapsed = 0;
      }
    } else {
      this.stareSuspectId = null;
      this.stareElapsed = 0;
    }

    let moveForward = this.virtualForward;
    let moveRight = this.virtualRight;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    const moving = Math.abs(moveForward) > 0.01 || Math.abs(moveRight) > 0.01;
    if (moving) {
      const len = Math.max(1, Math.hypot(moveForward, moveRight));
      const nf = moveForward / len;
      const nr = moveRight / len;
      const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = running ? WORLD.player.runSpeed : WORLD.player.walkSpeed;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const forwardX = -sinY;
      const forwardZ = -cosY;
      const rightX = cosY;
      const rightZ = -sinY;

      let nx = this.pos.x + (forwardX * nf + rightX * nr) * speed * dt;
      let nz = this.pos.z + (forwardZ * nf + rightZ * nr) * speed * dt;

      // Circle-vs-AABB wall & prop sliding collision (2 passes for corners)
      const colliders = this.world?.getActiveColliders() ?? [];
      const radius = WORLD.player.radius;
      for (let pass = 0; pass < 2; pass++) {
        for (const box of colliders) {
          [nx, nz] = resolveCircleAABB(nx, nz, radius, box);
        }
      }

      this.pos.x = nx;
      this.pos.z = nz;

      const room = this.world ? this.world.getRoomName(nx, nz) : 'Corridor';
      if (this.world) {
        gameState.setCurrentRoom(room);
      }

      this.walkPhase += dt * (running ? 13.5 : 9.5);
      const stepIdx = Math.floor(this.walkPhase / Math.PI);
      if (stepIdx !== this.lastStepIndex) {
        this.lastStepIndex = stepIdx;
        audioEngine.playFootstep(room === 'Library' ? 'wood' : 'tile', running);
      }

      // Head bob removed for steady, glitch-free camera motion
      this.headBobY = 0;
    } else {
      this.headBobY = 0;
    }
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('mousemove', this.onMouseMoveBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('pointerlockchange', this.onPointerLockChangeBound);
    document.removeEventListener('pointerlockerror', this.onPointerLockErrorBound);
    if (this.canvas) {
      this.canvas.removeEventListener('click', this.onCanvasClickBound);
      this.canvas.removeEventListener('touchstart', this.onTouchStartBound);
      this.canvas.removeEventListener('touchmove', this.onTouchMoveBound);
      this.canvas.removeEventListener('touchend', this.onTouchEndBound);
    }
  }
}
