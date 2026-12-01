import './index.css';
import { audioEngine } from './audio/audioEngine.ts';
import { PlayerController } from './player/playerController.ts';
import { gameState } from './state/gameState.ts';
import { runInterrogationSelfTest } from './state/interrogation.ts';
import { UIManager } from './ui/uiManager.ts';
import { WorldRenderer } from './world/worldRenderer.ts';

function bootstrap(): void {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  const viewportContainer = document.createElement('div');
  viewportContainer.id = 'webgl-viewport';
  viewportContainer.style.position = 'fixed';
  viewportContainer.style.inset = '0';
  viewportContainer.style.zIndex = '0';
  appRoot.appendChild(viewportContainer);

  let ui: UIManager | null = null;

  const player = new PlayerController({
    onCompleteIntroTyping: () => ui?.completeIntroTyping(),
    onCompleteDialogueTyping: () => ui?.completeDialogueTyping(),
    onCompleteEpilogueTyping: () => ui?.completeEpilogueTyping(),
  });

  ui = new UIManager(appRoot, player);

  const world = new WorldRenderer(viewportContainer, {
    onQualityDetected: (tier) => gameState.setQualityTier(tier),
    onWebGLFail: (msg) => gameState.setWebGLFailure(msg),
    onLoadProgress: (pct, label) => gameState.setLoadingProgress(pct, label, pct >= 100),
  });

  if (!gameState.snapshot.webglFailed) {
    gameState.setLoadingProgress(100, 'Ready', true);
  }

  player.attachWorld(world);
  ui.setFpsProvider(() => ({
    fps: world.estimatedFps,
    tier: world.qualityTier,
  }));
  gameState.registerWorldHooks({
    onCampaignReset: () => world.resetForCampaign(),
    onLockerReveal: () => world.revealLocker14Aura(),
  });

  // Automated in-page verification of Kabir's 3 contradictions and statement-heard gating rule
  const selfTest = runInterrogationSelfTest();

  const startMs = performance.now();
  let lastMs = startMs;
  let frameHandle = 0;

  const tick = (): void => {
    const nowMs = performance.now();
    const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
    const elapsed = (nowMs - startMs) / 1000;
    lastMs = nowMs;

    const snap = gameState.snapshot;

    if (snap.mode === 'opening_cinematic' || snap.mode === 'closing_cinematic') {
      gameState.advanceCinematic(dt);
    }

    if (snap.mode === 'playing') {
      player.update(dt);
    }

    gameState.tickTimers(dt, nowMs);
    gameState.advanceClock(dt, nowMs);
    ui?.update(dt);

    const activeSnap = gameState.snapshot;
    const dimStep = activeSnap.deadlineEnabled ? activeSnap.dimStep : 0;

    if (world.isReady) {
      const prompt = world.updateAndRender({
        dt,
        elapsed,
        mode: activeSnap.mode,
        reduceMotion: activeSnap.reduceMotion,
        uvOn: activeSnap.uvOn,
        currentRoom: activeSnap.currentRoom,
        cinematicElapsed: activeSnap.cinematicElapsed,
        cinematicDuration: activeSnap.cinematicDuration,
        playerPos: player.pos,
        playerYaw: player.yaw,
        playerPitch: player.pitch,
        dimStep,
        nervousnessMap: activeSnap.nervousnessMap,
        kabirCracked: gameState.kabirCracked,
      });
      if (activeSnap.mode === 'playing' && !activeSnap.tapGateVisible) {
        gameState.setActivePrompt(prompt);
      } else {
        gameState.setActivePrompt(null);
      }
      frameHandle = world.scheduleNextFrame(tick);
    }
  };

  if (world.isReady) {
    frameHandle = world.scheduleNextFrame(tick);
  } else {
    const fallbackTick = (): void => {
      const nowMs = performance.now();
      const dt = Math.min((nowMs - lastMs) / 1000, 0.05);
      lastMs = nowMs;
      ui?.update(dt);
      frameHandle = requestAnimationFrame(fallbackTick);
    };
    frameHandle = requestAnimationFrame(fallbackTick);
  }

  // Expose lightweight debug hooks in dev for deterministic full-case verification
  if (import.meta.env.DEV) {
    (window as unknown as Record<string, unknown>).__GAME_DEBUG__ = {
      gameState,
      player,
      world,
      audioEngine,
      selfTest,
      runInterrogationSelfTest,
    };
  }

  window.addEventListener('beforeunload', () => {
    cancelAnimationFrame(frameHandle);
    clearTimeout(frameHandle);
    player.dispose();
    world.dispose();
    audioEngine.dispose();
  });
}

bootstrap();
