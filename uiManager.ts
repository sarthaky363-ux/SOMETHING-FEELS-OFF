import {
  CLUE_BY_ID,
  INCIDENT_BRIEFING_LINES,
  PALETTE,
  STATEMENT_BY_ID,
  STORY,
  SUSPECT_BY_ID,
} from '../data/index.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { formatGameClock, gameState, type GameSnapshot } from '../state/gameState.ts';
import type { PlayerController } from '../player/playerController.ts';
import { renderDialogueOverlay, type DialogueOverlayRefs } from './dialogueOverlay.ts';
import {
  drawCctvFrame,
  renderCctvOverlay,
  renderEpilogueOverlay,
  renderKeypadOverlay,
  renderRankOverlay,
  renderTimelineOverlay,
  type CctvCanvasRefs,
  type EpilogueRefs,
} from './stationsOverlay.ts';

const CONTROLS_LIST: Array<[string, string]> = [
  ['W A S D', 'Move'],
  ['Shift', 'Run'],
  ['Mouse', 'Look'],
  ['E', 'Interact / Talk / Doors / Terminals'],
  ['Hold Q', 'Gut check'],
  ['F', 'UV torch'],
  ['Tab', 'Notebook (1–3 tabs)'],
  ['M', 'Mute'],
  ['Esc', 'Pause'],
];

const BRIEFING_FULL_TEXT = INCIDENT_BRIEFING_LINES.join('\n\n');

export class UIManager {
  private root: HTMLElement;
  private fxLayer: HTMLDivElement;
  private vignetteEl: HTMLDivElement;
  private uvTintEl: HTMLDivElement;
  private fpsOverlayEl: HTMLDivElement;
  private fpsProvider: (() => { fps: number; tier: string }) | null = null;
  private fpsUiAccum = 0;

  private overlayHost: HTMLDivElement;
  private player: PlayerController;
  private lastRenderedKey = '';
  private typingTimer = 0;
  private lastTickChar = 0;
  private dialogueTypingTimer = 0;
  private dialogueLastTickChar = 0;
  private epilogueTypingTimer = 0;
  private epilogueLastTickChar = 0;
  private lastCrackSeq = 0;
  private amberFlashAlpha = 0;

  private amberFlashEl: HTMLDivElement;
  private introTextEl: HTMLParagraphElement | null = null;
  private introActionBtn: HTMLButtonElement | null = null;
  private introHintEl: HTMLSpanElement | null = null;
  private dialogueRefs: DialogueOverlayRefs | null = null;
  private cctvRefs: CctvCanvasRefs | null = null;
  private epilogueRefs: EpilogueRefs | null = null;
  private hudClockEl: HTMLSpanElement | null = null;
  private hudCluesEl: HTMLSpanElement | null = null;
  private hudRoomEl: HTMLSpanElement | null = null;
  private hudMuteBtn: HTMLButtonElement | null = null;
  private hudUvBtn: HTMLButtonElement | null = null;
  private crosshairEl: HTMLDivElement | null = null;
  private promptEl: HTMLDivElement | null = null;
  private gutHoldWrap: HTMLDivElement | null = null;
  private gutHoldFill: HTMLDivElement | null = null;
  private gutToastWrap: HTMLDivElement | null = null;
  private paBannerWrap: HTMLDivElement | null = null;
  private stareBannerWrap: HTMLDivElement | null = null;

  constructor(root: HTMLElement, player: PlayerController) {
    this.root = root;
    this.player = player;

    // Clean post-FX layer: optional light vignette (Cinematic effects toggle, default OFF), UV tint, and amber crack flash
    this.fxLayer = document.createElement('div');
    this.fxLayer.style.position = 'fixed';
    this.fxLayer.style.inset = '0';
    this.fxLayer.style.zIndex = '5';
    this.fxLayer.style.pointerEvents = 'none';

    this.uvTintEl = document.createElement('div');
    this.uvTintEl.style.position = 'absolute';
    this.uvTintEl.style.inset = '0';
    this.uvTintEl.style.background =
      'radial-gradient(circle at center, rgba(157, 92, 255, 0.16) 0%, rgba(110, 70, 184, 0.06) 55%, transparent 82%)';
    this.uvTintEl.style.opacity = '0';
    this.uvTintEl.style.transition = 'opacity 140ms ease';

    this.vignetteEl = document.createElement('div');
    this.vignetteEl.style.position = 'absolute';
    this.vignetteEl.style.inset = '0';
    this.vignetteEl.style.background =
      'radial-gradient(circle at center, transparent 62%, rgba(11, 15, 26, 0.36) 100%)';
    this.vignetteEl.style.display = 'none';

    this.amberFlashEl = document.createElement('div');
    this.amberFlashEl.style.position = 'absolute';
    this.amberFlashEl.style.inset = '0';
    this.amberFlashEl.style.backgroundColor = PALETTE.amber;
    this.amberFlashEl.style.opacity = '0';
    this.amberFlashEl.style.pointerEvents = 'none';

    this.fxLayer.append(this.uvTintEl, this.vignetteEl, this.amberFlashEl);
    this.root.appendChild(this.fxLayer);

    // Optional F3 FPS overlay
    this.fpsOverlayEl = document.createElement('div');
    this.fpsOverlayEl.className = 'ui-text-small tabular-nums';
    this.fpsOverlayEl.style.position = 'fixed';
    this.fpsOverlayEl.style.top = '64px';
    this.fpsOverlayEl.style.left = '20px';
    this.fpsOverlayEl.style.zIndex = '20';
    this.fpsOverlayEl.style.pointerEvents = 'none';
    this.fpsOverlayEl.style.backgroundColor = 'rgba(17, 24, 39, 0.88)';
    this.fpsOverlayEl.style.border = `1px solid ${PALETTE.border}`;
    this.fpsOverlayEl.style.color = PALETTE.clueOutline;
    this.fpsOverlayEl.style.padding = '5px 10px';
    this.fpsOverlayEl.style.display = 'none';
    this.fpsOverlayEl.textContent = 'FPS: 60 · HIGH';
    this.root.appendChild(this.fpsOverlayEl);

    this.overlayHost = document.createElement('div');
    this.overlayHost.id = 'game-ui-overlay';
    this.overlayHost.style.position = 'fixed';
    this.overlayHost.style.inset = '0';
    this.overlayHost.style.zIndex = '10';
    this.overlayHost.style.pointerEvents = 'none';
    this.root.appendChild(this.overlayHost);

    gameState.subscribe((snap) => this.onStateChange(snap));
    this.render(gameState.snapshot);
  }

  setFpsProvider(provider: () => { fps: number; tier: string }): void {
    this.fpsProvider = provider;
  }

  completeIntroTyping(): void {
    gameState.setIntroProgress(BRIEFING_FULL_TEXT.length, true);
    this.syncIntroText(gameState.snapshot);
  }

  completeDialogueTyping(): void {
    const full = gameState.snapshot.dialogueFullText;
    gameState.setDialogueProgress(full.length, true);
    if (this.dialogueRefs) {
      this.dialogueRefs.bodyEl.textContent = full;
    }
  }

  completeEpilogueTyping(): void {
    const card = STORY.EPILOGUES[gameState.snapshot.epilogueIndex];
    if (!card) return;
    gameState.setEpilogueProgress(card.body.length, true);
    if (this.epilogueRefs) {
      this.epilogueRefs.bodyEl.textContent = card.body;
      const isLast = gameState.snapshot.epilogueIndex + 1 >= STORY.EPILOGUES.length;
      this.epilogueRefs.nextBtn.textContent = isLast ? 'View Case Rank' : 'Next Card';
    }
  }

  update(dt: number): void {
    const snap = gameState.snapshot;

    // Only light vignette when "Cinematic effects" toggle is enabled in Pause menu
    this.vignetteEl.style.display = snap.cinematicEffects ? 'block' : 'none';

    // F3 FPS overlay
    if (snap.fpsOverlayVisible) {
      this.fpsOverlayEl.style.display = 'block';
      this.fpsUiAccum += dt;
      if (this.fpsUiAccum >= 0.25 && this.fpsProvider) {
        this.fpsUiAccum = 0;
        const { fps, tier } = this.fpsProvider();
        this.fpsOverlayEl.textContent = `FPS: ${fps} · ${tier}`;
      }
    } else {
      this.fpsOverlayEl.style.display = 'none';
    }

    this.uvTintEl.style.opacity = snap.mode === 'playing' && snap.uvOn ? '1' : '0';

    if (this.amberFlashAlpha > 0) {
      this.amberFlashAlpha = Math.max(0, this.amberFlashAlpha - dt * 0.82);
      this.amberFlashEl.style.opacity = String(this.amberFlashAlpha);
    }

    if (snap.mode === 'intro' && !snap.introTypingComplete) {
      if (snap.reduceMotion) {
        this.completeIntroTyping();
      } else {
        this.typingTimer += dt;
        const nextCount = Math.min(
          BRIEFING_FULL_TEXT.length,
          Math.floor(this.typingTimer * 48),
        );
        if (nextCount > snap.introTypedChars) {
          const ch = BRIEFING_FULL_TEXT[nextCount - 1];
          if (ch && ch !== ' ' && ch !== '\n' && nextCount - this.lastTickChar >= 2) {
            this.lastTickChar = nextCount;
            audioEngine.playTypeTick();
          }
          const done = nextCount >= BRIEFING_FULL_TEXT.length;
          gameState.setIntroProgress(nextCount, done);
          this.syncIntroText(gameState.snapshot);
        }
      }
    }

    if (snap.mode === 'dialogue' && !snap.dialogueTypingComplete) {
      const full = snap.dialogueFullText;
      if (snap.reduceMotion) {
        this.completeDialogueTyping();
      } else {
        this.dialogueTypingTimer += dt;
        const nextCount = Math.min(full.length, Math.floor(this.dialogueTypingTimer * 64));
        if (nextCount > snap.dialogueTypedChars) {
          const ch = full[nextCount - 1];
          if (ch && ch !== ' ' && ch !== '\n' && nextCount - this.dialogueLastTickChar >= 2) {
            this.dialogueLastTickChar = nextCount;
            audioEngine.playTypeTick();
          }
          const done = nextCount >= full.length;
          gameState.setDialogueProgress(nextCount, done);
          if (this.dialogueRefs) {
            this.dialogueRefs.bodyEl.textContent = full.slice(0, nextCount);
          }
        }
      }
    }

    if (snap.mode === 'epilogue' && !snap.epilogueTypingComplete) {
      const card = STORY.EPILOGUES[snap.epilogueIndex];
      const full = card ? card.body : '';
      if (snap.reduceMotion) {
        this.completeEpilogueTyping();
      } else {
        this.epilogueTypingTimer += dt;
        const nextCount = Math.min(full.length, Math.floor(this.epilogueTypingTimer * 52));
        if (nextCount > snap.epilogueTypedChars) {
          const ch = full[nextCount - 1];
          if (ch && ch !== ' ' && ch !== '\n' && nextCount - this.epilogueLastTickChar >= 2) {
            this.epilogueLastTickChar = nextCount;
            audioEngine.playTypeTick();
          }
          const done = nextCount >= full.length;
          gameState.setEpilogueProgress(nextCount, done);
          if (this.epilogueRefs) {
            this.epilogueRefs.bodyEl.textContent = full.slice(0, nextCount);
            if (done) {
              const isLast = snap.epilogueIndex + 1 >= STORY.EPILOGUES.length;
              this.epilogueRefs.nextBtn.textContent = isLast ? 'View Case Rank' : 'Next Card';
            }
          }
        }
      }
    }

    if (snap.mode === 'cctv' && this.cctvRefs) {
      drawCctvFrame(this.cctvRefs, snap);
    }

    if (snap.mode === 'playing' && !snap.tapGateVisible) {
      this.syncHud(snap);
    }
  }

  private getRenderKey(snap: GameSnapshot): string {
    if (snap.webglFailed) return 'webgl_failed';
    if (!snap.loadingDone) return `loading:${Math.round(snap.loadingPct)}`;
    if (snap.mode === 'notebook') {
      return `notebook:${snap.notebookTab}:${snap.selectedNotebookClueId ?? ''}:${snap.discoveredClues.size}:${snap.heardStatements.size}:${snap.contradictionsFound.size}`;
    }
    if (snap.mode === 'inspect') {
      return `inspect:${snap.activeInspectClueId ?? ''}`;
    }
    if (snap.mode === 'dialogue') {
      return `dialogue:${snap.activeSuspectId ?? ''}:${snap.dialogueFullText}:${snap.dialogueShowEvidenceGrid}:${snap.dialogueAmber}:${snap.dialogueBadge ?? ''}:${snap.heardStatements.size}:${snap.contradictionsFound.size}`;
    }
    if (snap.mode === 'cctv') {
      return `cctv:${snap.discoveredClues.has('C13')}:${snap.cctvPlaying}`;
    }
    if (snap.mode === 'timeline') {
      return `timeline:${snap.timelineOrder.join(',')}:${snap.timelineSlotStatus.join(',')}:${snap.accusationVerified}:${snap.timelineAttempts}`;
    }
    if (snap.mode === 'keypad') {
      return `keypad:${snap.keypadInput}:${snap.keypadAttempts}:${snap.keypadHintShown}`;
    }
    if (snap.mode === 'epilogue') {
      return `epilogue:${snap.epilogueIndex}`;
    }
    if (snap.mode === 'playing') {
      return `playing:${snap.tapGateVisible}:${snap.isTouchDevice}`;
    }
    return snap.mode;
  }

  private onStateChange(snap: GameSnapshot): void {
    document.body.classList.toggle('reduce-motion', snap.reduceMotion);
    if (snap.crackEffectSeq !== this.lastCrackSeq) {
      this.lastCrackSeq = snap.crackEffectSeq;
      this.amberFlashAlpha = 0.45;
      this.amberFlashEl.style.opacity = '0.45';
    }
    const key = this.getRenderKey(snap);
    if (key !== this.lastRenderedKey) {
      if (snap.mode === 'intro' && !this.lastRenderedKey.startsWith('intro')) {
        this.typingTimer = 0;
        this.lastTickChar = 0;
      }
      if (snap.mode === 'dialogue' && !snap.dialogueTypingComplete) {
        this.dialogueTypingTimer = 0;
        this.dialogueLastTickChar = 0;
      }
      if (snap.mode === 'epilogue' && !snap.epilogueTypingComplete) {
        this.epilogueTypingTimer = 0;
        this.epilogueLastTickChar = 0;
      }
      this.render(snap);
    } else if (snap.mode === 'playing' && !snap.tapGateVisible) {
      this.syncHud(snap);
    }
  }

  private syncIntroText(snap: GameSnapshot): void {
    if (this.introTextEl) {
      this.introTextEl.textContent = BRIEFING_FULL_TEXT.slice(0, snap.introTypedChars);
    }
    if (this.introActionBtn) {
      this.introActionBtn.textContent = snap.introTypingComplete
        ? 'Enter Robotics Wing'
        : 'Skip Typing';
      this.introActionBtn.classList.toggle('game-btn-primary', snap.introTypingComplete);
    }
    if (this.introHintEl) {
      this.introHintEl.textContent = snap.introTypingComplete
        ? 'Press Space or click to begin'
        : 'Press Space or click briefing to complete text';
    }
  }

  private syncHud(snap: GameSnapshot): void {
    if (this.hudRoomEl) this.hudRoomEl.textContent = snap.currentRoom;
    if (this.hudCluesEl) {
      this.hudCluesEl.textContent = `Clues: ${snap.discoveredClues.size} / ${STORY.CLUES.length}`;
    }
    if (this.hudClockEl) {
      this.hudClockEl.textContent = snap.deadlineEnabled
        ? formatGameClock(snap.gameMinute)
        : 'No Deadline';
    }
    if (this.hudMuteBtn) {
      this.hudMuteBtn.textContent = snap.muted ? 'Muted [M]' : 'Audio On [M]';
      this.hudMuteBtn.style.color = snap.muted ? PALETTE.textDim : PALETTE.textSecondary;
    }
    if (this.hudUvBtn) {
      this.hudUvBtn.textContent = snap.uvOn ? 'UV On [F]' : 'UV Off [F]';
      this.hudUvBtn.style.color = snap.uvOn ? PALETTE.uvGlow : PALETTE.textSecondary;
      this.hudUvBtn.style.borderColor = snap.uvOn ? PALETTE.uvGlow : PALETTE.border;
    }

    if (this.crosshairEl && this.promptEl) {
      if (snap.activePrompt) {
        const col = snap.activePrompt.uvOnly ? PALETTE.uvGlow : PALETTE.clueOutline;
        this.crosshairEl.style.backgroundColor = col;
        this.crosshairEl.style.transform = 'translate(-50%, -50%) scale(1.5)';
        this.promptEl.style.display = 'block';
        this.promptEl.style.color = col;
        this.promptEl.textContent = snap.activePrompt.label;
      } else {
        this.crosshairEl.style.backgroundColor = PALETTE.textPrimary;
        this.crosshairEl.style.transform = 'translate(-50%, -50%) scale(1)';
        this.promptEl.style.display = 'none';
      }
    }

    if (this.gutHoldWrap && this.gutHoldFill) {
      if (snap.gutHoldProgress > 0.02) {
        this.gutHoldWrap.style.display = 'block';
        this.gutHoldFill.style.width = `${Math.round(snap.gutHoldProgress * 100)}%`;
      } else {
        this.gutHoldWrap.style.display = 'none';
      }
    }

    if (this.gutToastWrap) {
      if (snap.gutToast) {
        this.gutToastWrap.style.display = 'block';
        this.gutToastWrap.style.borderColor = snap.gutToast.isAnomaly ? PALETTE.amber : PALETTE.border;
        const head = this.gutToastWrap.querySelector('[data-gut-head]') as HTMLElement | null;
        const body = this.gutToastWrap.querySelector('[data-gut-note]') as HTMLElement | null;
        if (head) {
          head.style.color = snap.gutToast.isAnomaly ? PALETTE.amber : PALETTE.textPrimary;
          head.textContent = snap.gutToast.isAnomaly
            ? `${snap.gutToast.headline} · ${snap.gutToast.foundCount} / ${snap.gutToast.totalCount}`
            : snap.gutToast.headline;
        }
        if (body) {
          body.textContent = snap.gutToast.note;
        }
      } else {
        this.gutToastWrap.style.display = 'none';
      }
    }
    if (this.paBannerWrap) {
      if (snap.paBanner) {
        this.paBannerWrap.style.display = 'block';
        const h = this.paBannerWrap.querySelector('[data-pa-head]') as HTMLElement | null;
        const b = this.paBannerWrap.querySelector('[data-pa-body]') as HTMLElement | null;
        if (h) h.textContent = snap.paBanner.title;
        if (b) b.textContent = snap.paBanner.text;
      } else {
        this.paBannerWrap.style.display = 'none';
      }
    }

    if (this.stareBannerWrap) {
      if (snap.stareBanner) {
        this.stareBannerWrap.style.display = 'block';
        const h = this.stareBannerWrap.querySelector('[data-stare-head]') as HTMLElement | null;
        const b = this.stareBannerWrap.querySelector('[data-stare-body]') as HTMLElement | null;
        if (h) h.textContent = snap.stareBanner.title;
        if (b) b.textContent = snap.stareBanner.text;
      } else {
        this.stareBannerWrap.style.display = 'none';
      }
    }
  }

  private render(snap: GameSnapshot): void {
    this.lastRenderedKey = this.getRenderKey(snap);

    this.introTextEl = null;
    this.introActionBtn = null;
    this.introHintEl = null;
    this.dialogueRefs = null;
    this.cctvRefs = null;
    this.epilogueRefs = null;
    this.hudClockEl = null;
    this.hudCluesEl = null;
    this.hudRoomEl = null;
    this.hudMuteBtn = null;
    this.hudUvBtn = null;
    this.crosshairEl = null;
    this.promptEl = null;
    this.gutHoldWrap = null;
    this.gutHoldFill = null;
    this.gutToastWrap = null;
    this.paBannerWrap = null;
    this.stareBannerWrap = null;

    this.overlayHost.innerHTML = '';

    if (snap.webglFailed) {
      this.renderWebGLError(snap);
      return;
    }

    if (!snap.loadingDone) {
      this.renderLoadingScreen(snap);
      return;
    }

    switch (snap.mode) {
      case 'title':
        this.renderTitleScreen();
        break;
      case 'controls':
        this.renderControlsScreen();
        break;
      case 'opening_cinematic':
        this.renderCinematicOverlay('ROBOTICS WING // FRIDAY DUSK, 4:15 PM');
        break;
      case 'closing_cinematic':
        this.renderCinematicOverlay('CORRIDOR // LOCKER 14');
        break;
      case 'intro':
        this.renderIntroBriefing(snap);
        break;
      case 'playing':
        if (snap.tapGateVisible) {
          this.renderTapToStartGate(snap);
        } else {
          this.renderPlayingHud(snap);
        }
        break;
      case 'inspect':
        this.renderInspectCard(snap);
        break;
      case 'dialogue':
        this.dialogueRefs = renderDialogueOverlay(
          this.overlayHost,
          snap,
          this.player,
          () => this.completeDialogueTyping(),
        );
        break;
      case 'notebook':
        this.renderNotebook(snap);
        break;
      case 'cctv':
        this.cctvRefs = renderCctvOverlay(this.overlayHost, snap, this.player);
        break;
      case 'timeline':
        renderTimelineOverlay(this.overlayHost, snap, this.player);
        break;
      case 'keypad':
        renderKeypadOverlay(this.overlayHost, snap, this.player);
        break;
      case 'paused':
        this.renderPauseMenu(snap);
        break;
      case 'epilogue':
        this.epilogueRefs = renderEpilogueOverlay(
          this.overlayHost,
          snap,
          () => this.completeEpilogueTyping(),
        );
        break;
      case 'rank':
        renderRankOverlay(this.overlayHost, snap, this.player);
        break;
      case 'time_up':
        this.renderStateNotice(
          "TIME'S UP",
          '6:00 PM wing security lockdown initiated before the AURA core was recovered.',
          'Retry',
          () => {
            this.player.resetPose();
            gameState.startCampaign();
          },
          'Return to Title',
          () => {
            this.player.resetPose();
            gameState.returnToTitle();
          },
        );
        break;
    }
  }

  private renderLoadingScreen(snap: GameSnapshot): void {
    const wrap = this.createFullscreenBackdrop(PALETTE.bg);
    const card = this.createCard('460px');

    const title = document.createElement('h1');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 8px 0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.style.letterSpacing = '0.06em';
    title.textContent = 'SOMETHING FEELS OFF';

    const lbl = document.createElement('p');
    lbl.className = 'ui-text-small';
    lbl.style.margin = '0 0 14px 0';
    lbl.style.color = PALETTE.textSecondary;
    lbl.textContent = `${snap.loadingLabel} (${Math.round(snap.loadingPct)}%)`;

    const barTrack = document.createElement('div');
    barTrack.style.width = '100%';
    barTrack.style.height = '8px';
    barTrack.style.backgroundColor = PALETTE.panelAlt;
    barTrack.style.border = `1px solid ${PALETTE.border}`;

    const barFill = document.createElement('div');
    barFill.style.height = '100%';
    barFill.style.width = `${Math.round(snap.loadingPct)}%`;
    barFill.style.backgroundColor = PALETTE.clueOutline;
    barTrack.appendChild(barFill);

    card.append(title, lbl, barTrack);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
  }

  private renderWebGLError(snap: GameSnapshot): void {
    const wrap = this.createFullscreenBackdrop(PALETTE.bg);
    const card = this.createCard('520px');

    const label = document.createElement('p');
    label.className = 'ui-text-small';
    label.style.color = PALETTE.danger;
    label.style.margin = '0 0 8px 0';
    label.style.fontWeight = '600';
    label.textContent = 'Graphics Initialization Error';

    const title = document.createElement('h1');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 12px 0';
    title.style.color = PALETTE.textPrimary;
    title.textContent = '3D View Unavailable';

    const desc = document.createElement('p');
    desc.className = 'ui-text-body';
    desc.style.margin = '0 0 12px 0';
    desc.style.color = PALETTE.textSecondary;
    desc.textContent =
      'SOMETHING FEELS OFF requires WebGL to render the 3D Robotics Wing. Please enable hardware acceleration or try a modern browser with WebGL support.';

    const detail = document.createElement('p');
    detail.className = 'ui-text-small';
    detail.style.margin = '0 0 24px 0';
    detail.style.color = PALETTE.textDim;
    detail.textContent = snap.webglError ?? 'WebGL context could not be created.';

    const reloadBtn = this.createButton('Reload', () => window.location.reload(), true);
    card.append(label, title, desc, detail, reloadBtn);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
  }

  private renderTitleScreen(): void {
    const wrap = document.createElement('div');
    wrap.style.position = 'absolute';
    wrap.style.inset = '0';
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.justifyContent = 'flex-end';
    wrap.style.alignItems = 'center';
    wrap.style.padding = '32px 24px 48px';
    wrap.style.pointerEvents = 'none';

    const box = document.createElement('div');
    box.style.width = '100%';
    box.style.maxWidth = '560px';
    box.style.textAlign = 'center';
    box.style.pointerEvents = 'auto';
    box.style.backgroundColor = 'rgba(11, 15, 26, 0.80)';
    box.style.border = `1px solid ${PALETTE.border}`;
    box.style.padding = '28px 24px';

    const title = document.createElement('h1');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 8px 0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.style.letterSpacing = '0.08em';
    title.textContent = 'SOMETHING FEELS OFF';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-text-body';
    subtitle.style.margin = '0 0 24px 0';
    subtitle.style.color = PALETTE.textSecondary;
    subtitle.textContent = 'A Meridian Institute mystery';

    const btnRow = document.createElement('div');
    btnRow.style.display = 'flex';
    btnRow.style.flexWrap = 'wrap';
    btnRow.style.justifyContent = 'center';
    btnRow.style.gap = '12px';

    const startBtn = this.createButton(
      'Start',
      () => {
        const unlocked = audioEngine.unlock(true);
        if (unlocked) gameState.setAudioUnlocked(true);
        this.player.resetPose();
        gameState.startCampaign();
      },
      true,
    );

    const controlsBtn = this.createButton('Controls', () => {
      const unlocked = audioEngine.unlock();
      if (unlocked) gameState.setAudioUnlocked(true);
      audioEngine.playClick();
      gameState.openControls('title');
    });

    const reloadBtn = this.createButton('Reload', () => {
      audioEngine.playClick();
      window.location.reload();
    });

    btnRow.append(startBtn, controlsBtn, reloadBtn);
    box.append(title, subtitle, btnRow);
    wrap.appendChild(box);
    this.overlayHost.appendChild(wrap);
    requestAnimationFrame(() => startBtn.focus());
  }

  private renderControlsScreen(): void {
    const wrap = this.createFullscreenBackdrop('rgba(11, 15, 26, 0.84)');
    const card = this.createCard('640px');

    const title = document.createElement('h2');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 8px 0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.textContent = 'Controls';

    const sub = document.createElement('p');
    sub.className = 'ui-text-small';
    sub.style.margin = '0 0 20px 0';
    sub.style.color = PALETTE.textSecondary;
    sub.textContent = 'Desktop keyboard & mouse or touch controls are supported.';

    const list = document.createElement('div');
    list.style.display = 'grid';
    list.style.gap = '10px';
    list.style.marginBottom = '24px';

    for (const [keyLabel, actionLabel] of CONTROLS_LIST) {
      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.justifyContent = 'space-between';
      row.style.gap = '16px';
      row.style.padding = '8px 0';
      row.style.borderBottom = `1px solid ${PALETTE.border}`;

      const keyEl = document.createElement('span');
      keyEl.className = 'ui-text-small';
      keyEl.style.color = PALETTE.clueOutline;
      keyEl.style.fontWeight = '600';
      keyEl.style.whiteSpace = 'nowrap';
      keyEl.textContent = keyLabel;

      const actionEl = document.createElement('span');
      actionEl.className = 'ui-text-body';
      actionEl.style.color = PALETTE.textPrimary;
      actionEl.style.textAlign = 'right';
      actionEl.textContent = actionLabel;

      row.append(keyEl, actionEl);
      list.appendChild(row);
    }

    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.justifyContent = 'space-between';
    footer.style.alignItems = 'center';
    footer.style.gap = '16px';

    const hint = document.createElement('span');
    hint.className = 'ui-text-small';
    hint.style.color = PALETTE.textDim;
    hint.textContent = 'Press Esc to go back';

    const backBtn = this.createButton(
      'Back',
      () => {
        audioEngine.playClick();
        gameState.closeControls();
      },
      true,
    );

    footer.append(hint, backBtn);
    card.append(title, sub, list, footer);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
    requestAnimationFrame(() => backBtn.focus());
  }

  private renderCinematicOverlay(captionText: string): void {
    const wrap = document.createElement('div');
    wrap.style.position = 'absolute';
    wrap.style.inset = '0';
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.justifyContent = 'flex-end';
    wrap.style.alignItems = 'center';
    wrap.style.padding = '32px 24px';
    wrap.style.pointerEvents = 'auto';
    wrap.style.cursor = 'pointer';

    wrap.addEventListener('click', () => {
      const unlocked = audioEngine.unlock();
      if (unlocked) gameState.setAudioUnlocked(true);
      audioEngine.playClick();
      gameState.skipCinematic();
    });

    const bar = document.createElement('div');
    bar.className = 'game-panel';
    bar.style.padding = '16px 24px';
    bar.style.textAlign = 'center';
    bar.style.maxWidth = '560px';

    const caption = document.createElement('p');
    caption.className = 'ui-text-body';
    caption.style.margin = '0 0 6px 0';
    caption.style.color = PALETTE.textPrimary;
    caption.style.fontWeight = '600';
    caption.style.letterSpacing = '0.06em';
    caption.textContent = captionText;

    const skip = document.createElement('p');
    skip.className = 'ui-text-small';
    skip.style.margin = '0';
    skip.style.color = PALETTE.textSecondary;
    skip.textContent = 'Press Space or click to skip';

    bar.append(caption, skip);
    wrap.appendChild(bar);
    this.overlayHost.appendChild(wrap);
  }

  private renderIntroBriefing(snap: GameSnapshot): void {
    const wrap = this.createFullscreenBackdrop('rgba(11, 15, 26, 0.82)');
    const card = this.createCard('660px');

    const kicker = document.createElement('p');
    kicker.className = 'ui-text-small';
    kicker.style.margin = '0 0 8px 0';
    kicker.style.color = PALETTE.clueOutline;
    kicker.style.fontWeight = '600';
    kicker.textContent = 'Meridian Institute · Robotics Wing';

    const title = document.createElement('h1');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 20px 0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.style.letterSpacing = '0.05em';
    title.textContent = 'INCIDENT BRIEFING';

    const divider = document.createElement('div');
    divider.style.height = '1px';
    divider.style.backgroundColor = PALETTE.border;
    divider.style.marginBottom = '20px';

    const body = document.createElement('p');
    body.className = 'ui-text-body';
    body.style.margin = '0 0 28px 0';
    body.style.color = PALETTE.textPrimary;
    body.style.whiteSpace = 'pre-line';
    body.style.minHeight = '150px';
    body.style.cursor = 'pointer';
    body.textContent = BRIEFING_FULL_TEXT.slice(0, snap.introTypedChars);
    body.addEventListener('click', () => {
      if (!gameState.snapshot.introTypingComplete) {
        this.completeIntroTyping();
      }
    });
    this.introTextEl = body;

    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.flexWrap = 'wrap';
    footer.style.justifyContent = 'space-between';
    footer.style.alignItems = 'center';
    footer.style.gap = '16px';

    const hint = document.createElement('span');
    hint.className = 'ui-text-small';
    hint.style.color = PALETTE.textSecondary;
    this.introHintEl = hint;

    const actionBtn = this.createButton(
      snap.introTypingComplete ? 'Enter Robotics Wing' : 'Skip Typing',
      () => {
        if (!gameState.snapshot.introTypingComplete) {
          this.completeIntroTyping();
          return;
        }
        const unlocked = audioEngine.unlock();
        if (unlocked) gameState.setAudioUnlocked(true);
        audioEngine.playClick();
        gameState.setMode('playing');
      },
      snap.introTypingComplete,
    );
    this.introActionBtn = actionBtn;

    footer.append(hint, actionBtn);
    card.append(kicker, title, divider, body, footer);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);

    this.syncIntroText(snap);
    requestAnimationFrame(() => actionBtn.focus());
  }

  private renderTapToStartGate(snap: GameSnapshot): void {
    const wrap = this.createFullscreenBackdrop('rgba(11, 15, 26, 0.72)');
    wrap.style.cursor = 'pointer';

    const card = this.createCard('480px');
    card.style.textAlign = 'center';

    const title = document.createElement('h2');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 10px 0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.textContent = 'Enter the Wing';

    const desc = document.createElement('p');
    desc.className = 'ui-text-body';
    desc.style.margin = '0 0 24px 0';
    desc.style.color = PALETTE.textSecondary;
    desc.textContent = snap.isTouchDevice
      ? 'Tap to unlock Web Audio and begin investigating the Robotics Wing.'
      : 'Click or tap to unlock Web Audio and capture mouse look.';

    const activate = (): void => {
      this.player.requestAudioAndPointerLock();
      audioEngine.playClick();
      gameState.dismissTapGate();
    };

    const btn = this.createButton('Tap to Start', activate, true);
    wrap.addEventListener('click', (e) => {
      if (e.target === wrap) activate();
    });

    card.append(title, desc, btn);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
    requestAnimationFrame(() => btn.focus());
  }

  private renderPlayingHud(snap: GameSnapshot): void {
    const hud = document.createElement('div');
    hud.style.position = 'absolute';
    hud.style.inset = '0';
    hud.style.pointerEvents = 'none';

    // Crosshair
    const crosshair = document.createElement('div');
    crosshair.style.position = 'absolute';
    crosshair.style.left = '50%';
    crosshair.style.top = '50%';
    crosshair.style.width = '5px';
    crosshair.style.height = '5px';
    crosshair.style.transform = 'translate(-50%, -50%)';
    crosshair.style.backgroundColor = PALETTE.textPrimary;
    crosshair.style.transition = 'transform 100ms ease, background-color 100ms ease';
    this.crosshairEl = crosshair;
    hud.appendChild(crosshair);

    // Contextual interact prompt below crosshair
    const prompt = document.createElement('div');
    prompt.className = 'ui-text-small';
    prompt.style.position = 'absolute';
    prompt.style.left = '50%';
    prompt.style.top = 'calc(50% + 20px)';
    prompt.style.transform = 'translateX(-50%)';
    prompt.style.backgroundColor = 'rgba(17, 24, 39, 0.90)';
    prompt.style.border = `1px solid ${PALETTE.border}`;
    prompt.style.padding = '6px 12px';
    prompt.style.fontWeight = '600';
    prompt.style.whiteSpace = 'nowrap';
    prompt.style.display = 'none';
    this.promptEl = prompt;
    hud.appendChild(prompt);

    // Hold-Q gut check progress bar
    const gutWrap = document.createElement('div');
    gutWrap.style.position = 'absolute';
    gutWrap.style.left = '50%';
    gutWrap.style.top = 'calc(50% + 56px)';
    gutWrap.style.transform = 'translateX(-50%)';
    gutWrap.style.width = '140px';
    gutWrap.style.backgroundColor = 'rgba(17, 24, 39, 0.92)';
    gutWrap.style.border = `1px solid ${PALETTE.amber}`;
    gutWrap.style.padding = '3px';
    gutWrap.style.display = 'none';

    const gutFill = document.createElement('div');
    gutFill.style.height = '5px';
    gutFill.style.width = '0%';
    gutFill.style.backgroundColor = PALETTE.amber;
    gutWrap.appendChild(gutFill);
    this.gutHoldWrap = gutWrap;
    this.gutHoldFill = gutFill;
    hud.appendChild(gutWrap);

    // Gut-check toast
    const toast = document.createElement('div');
    toast.className = 'game-panel';
    toast.style.position = 'absolute';
    toast.style.bottom = '28px';
    toast.style.left = '50%';
    toast.style.transform = 'translateX(-50%)';
    toast.style.maxWidth = '540px';
    toast.style.width = 'calc(100% - 40px)';
    toast.style.padding = '14px 18px';
    toast.style.display = 'none';

    const toastHead = document.createElement('p');
    toastHead.className = 'ui-text-body';
    toastHead.dataset.gutHead = '1';
    toastHead.style.margin = '0 0 4px 0';
    toastHead.style.fontWeight = '700';

    const toastNote = document.createElement('p');
    toastNote.className = 'ui-text-small';
    toastNote.dataset.gutNote = '1';
    toastNote.style.margin = '0';
    toastNote.style.color = PALETTE.textSecondary;

    toast.append(toastHead, toastNote);
    this.gutToastWrap = toast;
    hud.appendChild(toast);

    // PA Announcement Banner (5:00 / 5:30 PM)
    const pa = document.createElement('div');
    pa.className = 'game-panel';
    pa.style.position = 'absolute';
    pa.style.top = '72px';
    pa.style.left = '50%';
    pa.style.transform = 'translateX(-50%)';
    pa.style.maxWidth = '580px';
    pa.style.width = 'calc(100% - 40px)';
    pa.style.padding = '12px 16px';
    pa.style.borderColor = PALETTE.clueOutline;
    pa.style.display = 'none';

    const paHead = document.createElement('p');
    paHead.className = 'ui-text-small';
    paHead.dataset.paHead = '1';
    paHead.style.margin = '0 0 2px 0';
    paHead.style.color = PALETTE.clueOutline;
    paHead.style.fontWeight = '700';

    const paBody = document.createElement('p');
    paBody.className = 'ui-text-small';
    paBody.dataset.paBody = '1';
    paBody.style.margin = '0';
    paBody.style.color = PALETTE.textPrimary;

    pa.append(paHead, paBody);
    this.paBannerWrap = pa;
    hud.appendChild(pa);

    // 3-second Stare Line Banner
    const stare = document.createElement('div');
    stare.className = 'game-panel';
    stare.style.position = 'absolute';
    stare.style.bottom = '96px';
    stare.style.left = '50%';
    stare.style.transform = 'translateX(-50%)';
    stare.style.maxWidth = '500px';
    stare.style.width = 'calc(100% - 40px)';
    stare.style.padding = '10px 16px';
    stare.style.display = 'none';

    const stareHead = document.createElement('p');
    stareHead.className = 'ui-text-small';
    stareHead.dataset.stareHead = '1';
    stareHead.style.margin = '0 0 2px 0';
    stareHead.style.color = PALETTE.clueOutline;
    stareHead.style.fontWeight = '700';

    const stareBody = document.createElement('p');
    stareBody.className = 'ui-text-small';
    stareBody.dataset.stareBody = '1';
    stareBody.style.margin = '0';
    stareBody.style.color = PALETTE.textPrimary;

    stare.append(stareHead, stareBody);
    this.stareBannerWrap = stare;
    hud.appendChild(stare);

    // Top bar
    const topBar = document.createElement('div');
    topBar.style.position = 'absolute';
    topBar.style.top = '16px';
    topBar.style.left = '20px';
    topBar.style.right = '20px';
    topBar.style.display = 'flex';
    topBar.style.flexWrap = 'wrap';
    topBar.style.justifyContent = 'space-between';
    topBar.style.alignItems = 'center';
    topBar.style.gap = '12px';

    const leftMeta = document.createElement('div');
    leftMeta.style.display = 'flex';
    leftMeta.style.alignItems = 'center';
    leftMeta.style.gap = '10px';
    leftMeta.style.backgroundColor = 'rgba(17, 24, 39, 0.88)';
    leftMeta.style.border = `1px solid ${PALETTE.border}`;
    leftMeta.style.padding = '8px 14px';

    const roomSpan = document.createElement('span');
    roomSpan.className = 'ui-text-small';
    roomSpan.style.color = PALETTE.textPrimary;
    roomSpan.style.fontWeight = '600';
    this.hudRoomEl = roomSpan;

    const sep = document.createElement('span');
    sep.className = 'ui-text-small';
    sep.style.color = PALETTE.textDim;
    sep.textContent = '·';

    const cluesSpan = document.createElement('span');
    cluesSpan.className = 'ui-text-small tabular-nums';
    cluesSpan.style.color = PALETTE.clueOutline;
    this.hudCluesEl = cluesSpan;

    leftMeta.append(roomSpan, sep, cluesSpan);

    const rightMeta = document.createElement('div');
    rightMeta.style.display = 'flex';
    rightMeta.style.flexWrap = 'wrap';
    rightMeta.style.alignItems = 'center';
    rightMeta.style.gap = '8px';
    rightMeta.style.pointerEvents = 'auto';

    const clockSpan = document.createElement('span');
    clockSpan.className = 'ui-text-small tabular-nums';
    clockSpan.style.color = PALETTE.textPrimary;
    clockSpan.style.backgroundColor = 'rgba(17, 24, 39, 0.88)';
    clockSpan.style.border = `1px solid ${PALETTE.border}`;
    clockSpan.style.padding = '8px 14px';
    this.hudClockEl = clockSpan;

    const nbBtn = this.createSmallHudBtn('Notebook [Tab]', () => {
      this.player.exitPointerLock();
      audioEngine.playClick();
      gameState.setMode('notebook');
    });

    const uvBtn = this.createSmallHudBtn('', () => {
      gameState.toggleUV();
      audioEngine.playUvToggle(gameState.snapshot.uvOn);
    });
    this.hudUvBtn = uvBtn;

    const muteBtn = this.createSmallHudBtn('', () => {
      gameState.toggleMute();
      audioEngine.setMuted(gameState.snapshot.muted);
    });
    this.hudMuteBtn = muteBtn;

    const pauseBtn = this.createSmallHudBtn('Pause [Esc]', () => {
      this.player.exitPointerLock();
      audioEngine.playClick();
      gameState.setMode('paused');
    });

    rightMeta.append(clockSpan, nbBtn, uvBtn, muteBtn, pauseBtn);
    topBar.append(leftMeta, rightMeta);
    hud.appendChild(topBar);

    if (snap.isTouchDevice) {
      this.appendTouchControls(hud);
    }

    this.overlayHost.appendChild(hud);
    this.syncHud(snap);
  }

  private appendTouchControls(hud: HTMLElement): void {
    // Left virtual move pad
    const joy = document.createElement('div');
    joy.style.position = 'absolute';
    joy.style.left = '24px';
    joy.style.bottom = '28px';
    joy.style.width = '112px';
    joy.style.height = '112px';
    joy.style.borderRadius = '50%';
    joy.style.border = `1px solid ${PALETTE.border}`;
    joy.style.backgroundColor = 'rgba(17, 24, 39, 0.65)';
    joy.style.pointerEvents = 'auto';
    joy.style.touchAction = 'none';

    const knob = document.createElement('div');
    knob.style.position = 'absolute';
    knob.style.left = '50%';
    knob.style.top = '50%';
    knob.style.width = '40px';
    knob.style.height = '40px';
    knob.style.borderRadius = '50%';
    knob.style.transform = 'translate(-50%, -50%)';
    knob.style.backgroundColor = PALETTE.clueOutline;
    knob.style.opacity = '0.75';
    joy.appendChild(knob);

    const updateStick = (clientX: number, clientY: number): void => {
      const rect = joy.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width / 2 - 16;
      const dx = Math.max(-maxR, Math.min(maxR, clientX - cx));
      const dy = Math.max(-maxR, Math.min(maxR, clientY - cy));
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.player.setVirtualMove(-dy / maxR, dx / maxR);
    };

    joy.addEventListener('touchstart', (e) => {
      if (e.touches[0]) updateStick(e.touches[0].clientX, e.touches[0].clientY);
    });
    joy.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (e.touches[0]) updateStick(e.touches[0].clientX, e.touches[0].clientY);
    });
    const resetStick = (): void => {
      knob.style.transform = 'translate(-50%, -50%)';
      this.player.setVirtualMove(0, 0);
    };
    joy.addEventListener('touchend', resetStick);
    joy.addEventListener('touchcancel', resetStick);

    // Right touch action buttons: Interact, UV, Notebook, Gut check, Pause
    const actions = document.createElement('div');
    actions.style.position = 'absolute';
    actions.style.right = '20px';
    actions.style.bottom = '28px';
    actions.style.display = 'grid';
    actions.style.gridTemplateColumns = '1fr 1fr';
    actions.style.gap = '8px';
    actions.style.pointerEvents = 'auto';

    actions.append(
      this.createSmallHudBtn('Interact', () => this.player.triggerInteract()),
      this.createSmallHudBtn('Gut Check', () => this.player.triggerInstantGutCheck()),
      this.createSmallHudBtn('UV Torch', () => {
        gameState.toggleUV();
        audioEngine.playUvToggle(gameState.snapshot.uvOn);
      }),
      this.createSmallHudBtn('Notebook', () => {
        audioEngine.playClick();
        gameState.setMode('notebook');
      }),
      this.createSmallHudBtn('Pause', () => {
        audioEngine.playClick();
        gameState.setMode('paused');
      }),
    );

    hud.append(joy, actions);
  }

  private renderInspectCard(snap: GameSnapshot): void {
    const clue = snap.activeInspectClueId ? CLUE_BY_ID[snap.activeInspectClueId] : null;
    if (!clue) {
      gameState.setMode('playing');
      return;
    }

    const wrap = this.createFullscreenBackdrop('rgba(11, 15, 26, 0.80)');
    const card = this.createCard('620px');

    const tag = document.createElement('p');
    tag.className = 'ui-text-small';
    tag.style.margin = '0 0 8px 0';
    tag.style.color = clue.uvOnly ? PALETTE.uvGlow : PALETTE.clueOutline;
    tag.style.fontWeight = '700';
    tag.textContent = `${clue.clueId} // ${clue.category.toUpperCase()}`;

    const title = document.createElement('h2');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 8px 0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.textContent = clue.title;

    const loc = document.createElement('p');
    loc.className = 'ui-text-small';
    loc.style.margin = '0 0 18px 0';
    loc.style.color = PALETTE.textSecondary;
    loc.textContent = clue.location;

    const divider = document.createElement('div');
    divider.style.height = '1px';
    divider.style.backgroundColor = PALETTE.border;
    divider.style.marginBottom = '18px';

    const desc = document.createElement('p');
    desc.className = 'ui-text-body';
    desc.style.margin = '0 0 22px 0';
    desc.style.color = PALETTE.textPrimary;
    desc.style.whiteSpace = 'pre-line';
    desc.textContent = clue.description;

    const status = document.createElement('p');
    status.className = 'ui-text-small';
    status.style.margin = '0 0 20px 0';
    status.style.color = PALETTE.clueOutline;
    status.style.fontWeight = '600';
    status.textContent = 'SAVED TO NOTEBOOK [TAB]';

    const btnRow = document.createElement('div');
    btnRow.style.display = 'flex';
    btnRow.style.flexWrap = 'wrap';
    btnRow.style.justifyContent = 'space-between';
    btnRow.style.gap = '12px';

    const nbBtn = this.createButton('Open Notebook [Tab]', () => {
      audioEngine.playClick();
      gameState.selectNotebookClue(clue.clueId);
      gameState.setNotebookTab(1);
      gameState.setMode('notebook');
    });

    const closeBtn = this.createButton(
      'Resume [E / Esc]',
      () => {
        this.player.requestAudioAndPointerLock();
        audioEngine.playClick();
        gameState.setMode('playing');
      },
      true,
    );

    btnRow.append(nbBtn, closeBtn);
    card.append(tag, title, loc, divider, desc, status, btnRow);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
    requestAnimationFrame(() => closeBtn.focus());
  }

  private renderNotebook(snap: GameSnapshot): void {
    const wrap = this.createFullscreenBackdrop('rgba(11, 15, 26, 0.86)');
    const card = this.createCard('860px');

    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.flexWrap = 'wrap';
    header.style.justifyContent = 'space-between';
    header.style.alignItems = 'center';
    header.style.gap = '12px';
    header.style.marginBottom = '16px';

    const title = document.createElement('h2');
    title.className = 'ui-text-large';
    title.style.margin = '0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.textContent = 'Case Notebook';

    const closeBtn = this.createButton('Close [Tab / Esc]', () => {
      this.player.requestAudioAndPointerLock();
      audioEngine.playClick();
      gameState.setMode('playing');
    });

    header.append(title, closeBtn);

    // Tab bar: [1] Clues [2] Statements [3] Contradictions
    const tabBar = document.createElement('div');
    tabBar.style.display = 'flex';
    tabBar.style.flexWrap = 'wrap';
    tabBar.style.gap = '8px';
    tabBar.style.marginBottom = '20px';
    tabBar.style.borderBottom = `1px solid ${PALETTE.border}`;
    tabBar.style.paddingBottom = '12px';

    const tabs: Array<{ id: 1 | 2 | 3; label: string }> = [
      { id: 1, label: `[1] Clues (${snap.discoveredClues.size} / ${STORY.CLUES.length})` },
      { id: 2, label: `[2] Statements (${snap.heardStatements.size} / ${STORY.STATEMENTS.length})` },
      { id: 3, label: `[3] Contradictions (${snap.contradictionsFound.size} / ${STORY.CONTRADICTIONS.length})` },
    ];

    for (const t of tabs) {
      const active = snap.notebookTab === t.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ui-text-small';
      btn.style.padding = '10px 16px';
      btn.style.minHeight = '40px';
      btn.style.cursor = 'pointer';
      btn.style.fontWeight = '600';
      btn.style.border = `1px solid ${active ? (t.id === 3 && snap.contradictionsFound.size > 0 ? PALETTE.amber : PALETTE.clueOutline) : PALETTE.border}`;
      btn.style.backgroundColor = active ? PALETTE.panelAlt : PALETTE.button;
      btn.style.color = active ? PALETTE.textPrimary : PALETTE.textSecondary;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        audioEngine.playClick();
        gameState.setNotebookTab(t.id);
      });
      tabBar.appendChild(btn);
    }

    const body = document.createElement('div');
    body.style.minHeight = '320px';
    body.style.maxHeight = '58vh';
    body.style.overflowY = 'auto';

    if (snap.notebookTab === 1) {
      this.renderNotebookCluesTab(body, snap);
    } else if (snap.notebookTab === 2) {
      this.renderNotebookStatementsTab(body, snap);
    } else {
      this.renderNotebookContradictionsTab(body, snap);
    }

    card.append(header, tabBar, body);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
  }

  private renderNotebookCluesTab(container: HTMLElement, snap: GameSnapshot): void {
    const foundList = STORY.CLUES.filter((c) => snap.discoveredClues.has(c.clueId));
    if (foundList.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'ui-text-body';
      empty.style.color = PALETTE.textSecondary;
      empty.textContent =
        'No clues logged yet. Explore the Robotics Wing and press [E] on highlighted objects.';
      container.appendChild(empty);
      return;
    }

    const grid = document.createElement('div');
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'minmax(220px, 1fr) minmax(280px, 1.5fr)';
    grid.style.gap = '20px';

    const listCol = document.createElement('div');
    listCol.style.display = 'grid';
    listCol.style.gap = '8px';
    listCol.style.alignContent = 'start';

    const selectedId =
      snap.selectedNotebookClueId && snap.discoveredClues.has(snap.selectedNotebookClueId)
        ? snap.selectedNotebookClueId
        : foundList[0].clueId;

    for (const clue of foundList) {
      const isSelected = clue.clueId === selectedId;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ui-text-small';
      item.style.textAlign = 'left';
      item.style.padding = '10px 12px';
      item.style.cursor = 'pointer';
      item.style.border = `1px solid ${isSelected ? PALETTE.clueOutline : PALETTE.border}`;
      item.style.backgroundColor = isSelected ? PALETTE.panelAlt : PALETTE.button;
      item.style.color = PALETTE.textPrimary;
      item.textContent = `${clue.clueId} · ${clue.shortLabel}`;
      item.addEventListener('click', () => {
        audioEngine.playClick();
        gameState.selectNotebookClue(clue.clueId);
      });
      listCol.appendChild(item);
    }

    const detail = CLUE_BY_ID[selectedId];
    const detailCol = document.createElement('div');
    detailCol.style.padding = '16px';
    detailCol.style.backgroundColor = PALETTE.panelAlt;
    detailCol.style.border = `1px solid ${PALETTE.border}`;

    if (detail) {
      const meta = document.createElement('p');
      meta.className = 'ui-text-small';
      meta.style.margin = '0 0 6px 0';
      meta.style.color = detail.uvOnly ? PALETTE.uvGlow : PALETTE.clueOutline;
      meta.style.fontWeight = '600';
      meta.textContent = `${detail.clueId} · ${detail.category} · ${detail.room}`;

      const h3 = document.createElement('h3');
      h3.className = 'ui-text-body';
      h3.style.margin = '0 0 8px 0';
      h3.style.fontWeight = '700';
      h3.style.color = PALETTE.textPrimary;
      h3.textContent = detail.title;

      const loc = document.createElement('p');
      loc.className = 'ui-text-small';
      loc.style.margin = '0 0 14px 0';
      loc.style.color = PALETTE.textSecondary;
      loc.textContent = detail.location;

      const desc = document.createElement('p');
      desc.className = 'ui-text-body';
      desc.style.margin = '0';
      desc.style.color = PALETTE.textPrimary;
      desc.style.whiteSpace = 'pre-line';
      desc.textContent = detail.description;

      detailCol.append(meta, h3, loc, desc);
    }

    grid.append(listCol, detailCol);
    container.appendChild(grid);
  }

  private renderNotebookStatementsTab(container: HTMLElement, snap: GameSnapshot): void {
    if (snap.heardStatements.size === 0) {
      const empty = document.createElement('p');
      empty.className = 'ui-text-body';
      empty.style.color = PALETTE.textSecondary;
      empty.textContent =
        'No suspect statements recorded yet. Question suspects in the corridor to log their statements.';
      container.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.style.display = 'grid';
    list.style.gap = '16px';

    for (const suspect of STORY.SUSPECTS) {
      const heardForSuspect = STORY.STATEMENTS.filter(
        (s) => s.suspectId === suspect.suspectId && snap.heardStatements.has(s.statementId),
      );
      if (heardForSuspect.length === 0) continue;

      const group = document.createElement('div');
      group.style.padding = '14px 16px';
      group.style.border = `1px solid ${PALETTE.border}`;
      group.style.backgroundColor = PALETTE.panelAlt;

      const name = document.createElement('p');
      name.className = 'ui-text-small';
      name.style.margin = '0 0 10px 0';
      name.style.color = PALETTE.clueOutline;
      name.style.fontWeight = '700';
      name.textContent = `${SUSPECT_BY_ID[suspect.suspectId]?.name ?? suspect.suspectId} · ${suspect.role}`;
      group.appendChild(name);

      for (const st of heardForSuspect) {
        const row = document.createElement('p');
        row.className = 'ui-text-body';
        row.style.margin = '0 0 8px 0';
        row.style.color = PALETTE.textPrimary;
        const verified =
          snap.clearedStatements.has(st.statementId) ||
          Boolean(st.clearedBy && snap.discoveredClues.has(st.clearedBy));
        const cracked = st.contradictionId && snap.contradictionsFound.has(st.contradictionId);
        const suffix = cracked ? ' [CONTRADICTION]' : verified ? ' [VERIFIED]' : '';
        row.textContent = `${st.statementId} (${st.topicLabel}): "${STATEMENT_BY_ID[st.statementId]?.text ?? st.text}"${suffix}`;
        if (cracked) row.style.color = PALETTE.amber;
        else if (verified) row.style.color = PALETTE.clueOutline;
        group.appendChild(row);
      }
      list.appendChild(group);
    }

    container.appendChild(list);
  }

  private renderNotebookContradictionsTab(container: HTMLElement, snap: GameSnapshot): void {
    const found = STORY.CONTRADICTIONS.filter((c) =>
      snap.contradictionsFound.has(c.contradictionId),
    );
    if (found.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'ui-text-body';
      empty.style.color = PALETTE.textSecondary;
      empty.textContent =
        'No contradictions uncovered yet. Cross-check suspect statements against physical and UV clues.';
      container.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.style.display = 'grid';
    list.style.gap = '12px';

    for (const c of found) {
      const box = document.createElement('div');
      box.style.padding = '16px';
      box.style.backgroundColor = PALETTE.panelAlt;
      box.style.border = `1px solid ${PALETTE.amber}`;

      const head = document.createElement('p');
      head.className = 'ui-text-body';
      head.style.margin = '0 0 6px 0';
      head.style.color = PALETTE.amber;
      head.style.fontWeight = '700';
      head.textContent = `${c.contradictionId} · ${c.title}`;

      const sum = document.createElement('p');
      sum.className = 'ui-text-small';
      sum.style.margin = '0';
      sum.style.color = PALETTE.textPrimary;
      sum.textContent = c.summary;

      box.append(head, sum);
      list.appendChild(box);
    }

    container.appendChild(list);
  }

  private renderPauseMenu(snap: GameSnapshot): void {
    const wrap = this.createFullscreenBackdrop('rgba(11, 15, 26, 0.84)');
    const card = this.createCard('480px');
    card.style.maxHeight = '90vh';
    card.style.overflowY = 'auto';

    const title = document.createElement('h2');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 18px 0';
    title.style.color = PALETTE.textPrimary;
    title.style.fontWeight = '700';
    title.textContent = 'Paused';

    const controlsGroup = document.createElement('div');
    controlsGroup.style.display = 'grid';
    controlsGroup.style.gap = '12px';
    controlsGroup.style.marginBottom = '20px';

    const makeRangeRow = (
      label: string,
      min: number,
      max: number,
      step: number,
      value: number,
      formatVal: (v: number) => string,
      onChange: (v: number) => void,
    ): HTMLLabelElement => {
      const row = document.createElement('label');
      row.style.display = 'grid';
      row.style.gap = '4px';

      const header = document.createElement('div');
      header.style.display = 'flex';
      header.style.justifyContent = 'space-between';

      const lbl = document.createElement('span');
      lbl.className = 'ui-text-small';
      lbl.style.color = PALETTE.textSecondary;
      lbl.textContent = label;

      const valSpan = document.createElement('span');
      valSpan.className = 'ui-text-small tabular-nums';
      valSpan.style.color = PALETTE.textPrimary;
      valSpan.textContent = formatVal(value);
      header.append(lbl, valSpan);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(value);
      input.style.width = '100%';
      input.style.accentColor = PALETTE.clueOutline;
      input.addEventListener('input', () => {
        const v = Number(input.value);
        valSpan.textContent = formatVal(v);
        onChange(v);
      });
      row.append(header, input);
      return row;
    };

    const sensRow = makeRangeRow(
      'Mouse Sensitivity',
      0.3,
      2.5,
      0.1,
      snap.mouseSensitivity,
      (v) => `${v.toFixed(1)}x`,
      (v) => gameState.setMouseSensitivity(v),
    );

    const masterRow = makeRangeRow(
      'Master',
      0,
      1,
      0.05,
      snap.masterVolume,
      (v) => `${Math.round(v * 100)}%`,
      (v) => gameState.setMasterVolume(v),
    );

    const effectsRow = makeRangeRow(
      'Effects',
      0,
      1,
      0.05,
      snap.effectsVolume,
      (v) => `${Math.round(v * 100)}%`,
      (v) => gameState.setEffectsVolume(v),
    );

    const ambienceRow = makeRangeRow(
      'Ambience',
      0,
      1,
      0.05,
      snap.ambienceVolume,
      (v) => `${Math.round(v * 100)}%`,
      (v) => gameState.setAmbienceVolume(v),
    );

    const cinematicRow = this.createCheckboxRow(
      'Cinematic effects',
      snap.cinematicEffects,
      (checked) => gameState.setCinematicEffects(checked),
    );

    const reduceRow = this.createCheckboxRow(
      'Reduce Motion',
      snap.reduceMotion,
      (checked) => gameState.setReduceMotion(checked),
    );

    const muteRow = this.createCheckboxRow(
      'Mute Audio [M]',
      snap.muted,
      (checked) => {
        if (checked !== gameState.snapshot.muted) {
          gameState.toggleMute();
          audioEngine.setMuted(gameState.snapshot.muted);
        }
      },
    );

    const deadlineRow = this.createCheckboxRow(
      '6:00 PM Wing Deadline',
      snap.deadlineEnabled,
      (checked) => gameState.setDeadlineEnabled(checked),
    );

    controlsGroup.append(
      sensRow,
      masterRow,
      effectsRow,
      ambienceRow,
      cinematicRow,
      reduceRow,
      muteRow,
      deadlineRow,
    );

    const btnCol = document.createElement('div');
    btnCol.style.display = 'grid';
    btnCol.style.gap = '10px';

    const resumeBtn = this.createButton(
      'Resume',
      () => {
        this.player.requestAudioAndPointerLock();
        audioEngine.playClick();
        gameState.setMode('playing');
      },
      true,
    );

    const testSoundBtn = this.createButton('Test sound', () => {
      audioEngine.playTestSound();
    });

    const ctrlBtn = this.createButton('Controls', () => {
      audioEngine.playClick();
      gameState.openControls('paused');
    });

    const titleBtn = this.createButton('Return to Title', () => {
      audioEngine.playClick();
      this.player.resetPose();
      gameState.returnToTitle();
    });

    btnCol.append(resumeBtn, testSoundBtn, ctrlBtn, titleBtn);
    card.append(title, controlsGroup, btnCol);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
    requestAnimationFrame(() => resumeBtn.focus());
  }

  private renderStateNotice(
    heading: string,
    message: string,
    actionLabel: string,
    onAction: () => void,
    secondaryLabel?: string,
    onSecondary?: () => void,
  ): void {
    const wrap = this.createFullscreenBackdrop('rgba(11, 15, 26, 0.84)');
    const card = this.createCard('480px');

    const title = document.createElement('h2');
    title.className = 'ui-text-large';
    title.style.margin = '0 0 12px 0';
    title.style.color = PALETTE.textPrimary;
    title.textContent = heading;

    const body = document.createElement('p');
    body.className = 'ui-text-body';
    body.style.margin = '0 0 24px 0';
    body.style.color = PALETTE.textSecondary;
    body.textContent = message;

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.flexWrap = 'wrap';
    row.style.gap = '12px';

    const btn = this.createButton(
      actionLabel,
      () => {
        audioEngine.playClick();
        onAction();
      },
      true,
    );
    row.appendChild(btn);

    if (secondaryLabel && onSecondary) {
      row.appendChild(
        this.createButton(secondaryLabel, () => {
          audioEngine.playClick();
          onSecondary();
        }),
      );
    }

    card.append(title, body, row);
    wrap.appendChild(card);
    this.overlayHost.appendChild(wrap);
    requestAnimationFrame(() => btn.focus());
  }

  private createFullscreenBackdrop(bg: string): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.style.position = 'absolute';
    wrap.style.inset = '0';
    wrap.style.display = 'flex';
    wrap.style.alignItems = 'center';
    wrap.style.justifyContent = 'center';
    wrap.style.padding = '20px';
    wrap.style.backgroundColor = bg;
    wrap.style.pointerEvents = 'auto';
    return wrap;
  }

  private createCard(maxWidth: string): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'game-panel';
    card.style.width = '100%';
    card.style.maxWidth = maxWidth;
    card.style.padding = '28px';
    return card;
  }

  private createButton(
    label: string,
    onClick: () => void,
    primary = false,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = primary ? 'game-btn game-btn-primary' : 'game-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private createSmallHudBtn(
    label: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ui-text-small';
    btn.style.backgroundColor = 'rgba(17, 24, 39, 0.88)';
    btn.style.border = `1px solid ${PALETTE.border}`;
    btn.style.color = PALETTE.textSecondary;
    btn.style.padding = '8px 12px';
    btn.style.minHeight = '36px';
    btn.style.cursor = 'pointer';
    btn.style.whiteSpace = 'nowrap';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private createCheckboxRow(
    labelText: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
  ): HTMLLabelElement {
    const row = document.createElement('label');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.gap = '12px';
    row.style.cursor = 'pointer';

    const span = document.createElement('span');
    span.className = 'ui-text-small';
    span.style.color = PALETTE.textSecondary;
    span.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    input.style.width = '18px';
    input.style.height = '18px';
    input.style.accentColor = PALETTE.clueOutline;
    input.addEventListener('change', () => onChange(input.checked));

    row.append(span, input);
    return row;
  }
}
