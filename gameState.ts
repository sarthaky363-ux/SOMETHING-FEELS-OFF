import { CLUE_BY_ID, GAME_CONSTANTS, STORY, SUSPECT_BY_ID } from '../data/index.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import {
  askSuspectTopic,
  evaluatePresentEvidence,
  getGreetingForSuspect,
  type InterrogationContext,
} from './interrogation.ts';

export type GameMode =
  | 'title'
  | 'controls'
  | 'opening_cinematic'
  | 'intro'
  | 'playing'
  | 'paused'
  | 'inspect'
  | 'dialogue'
  | 'notebook'
  | 'cctv'
  | 'keypad'
  | 'timeline'
  | 'closing_cinematic'
  | 'epilogue'
  | 'rank'
  | 'time_up';

export type QualityTier = 'LOW' | 'MEDIUM' | 'HIGH';

export const ALL_GAME_MODES: readonly GameMode[] = [
  'title',
  'controls',
  'opening_cinematic',
  'intro',
  'playing',
  'paused',
  'inspect',
  'dialogue',
  'notebook',
  'cctv',
  'keypad',
  'timeline',
  'closing_cinematic',
  'epilogue',
  'rank',
  'time_up',
];

export interface InteractPrompt {
  kind: 'clue' | 'door' | 'station' | 'suspect';
  id: string;
  label: string;
  uvOnly?: boolean;
}

export interface GutToast {
  headline: string;
  note: string;
  isAnomaly: boolean;
  foundCount: number;
  totalCount: number;
  expiresAt: number;
}

export interface TimedBanner {
  title: string;
  text: string;
  expiresAt: number;
}

export interface GameSnapshot {
  mode: GameMode;
  previousMode: GameMode;
  loadingPct: number;
  loadingLabel: string;
  loadingDone: boolean;
  audioUnlocked: boolean;
  pointerLocked: boolean;
  tapGateVisible: boolean;
  isTouchDevice: boolean;
  muted: boolean;
  masterVolume: number;
  effectsVolume: number;
  ambienceVolume: number;
  uvOn: boolean;
  reduceMotion: boolean;
  cinematicEffects: boolean;
  fpsOverlayVisible: boolean;
  deadlineEnabled: boolean;
  mouseSensitivity: number;
  qualityTier: QualityTier;
  webglFailed: boolean;
  webglError: string | null;
  cinematicElapsed: number;
  cinematicDuration: number;
  introTypedChars: number;
  introTypingComplete: boolean;
  gameMinute: number;
  dimStep: number;
  timeUp: boolean;
  currentRoom: string;
  discoveredClues: Set<string>;
  heardStatements: Set<string>;
  clearedStatements: Set<string>;
  contradictionsFound: Set<string>;
  anomaliesFound: Set<string>;
  partialEvidence: Record<string, Set<string>>;
  suspectVisited: Set<string>;
  nervousnessMap: Record<string, number>;
  activeInspectClueId: string | null;
  activeSuspectId: string | null;
  dialogueFullText: string;
  dialogueTypedChars: number;
  dialogueTypingComplete: boolean;
  dialogueAmber: boolean;
  dialogueBadge: string | null;
  dialogueShowEvidenceGrid: boolean;
  crackEffectSeq: number;
  activePrompt: InteractPrompt | null;
  gutHoldProgress: number;
  gutToast: GutToast | null;
  paBanner: TimedBanner | null;
  stareBanner: TimedBanner | null;
  notebookTab: 1 | 2 | 3;
  selectedNotebookClueId: string | null;
  cctvMinute: number;
  cctvPlaying: boolean;
  cctvSeenFreeze: boolean;
  cctvSeenBag: boolean;
  accusedSuspectId: string | null;
  accusationVerified: boolean;
  timelineOrder: string[];
  timelineSlotStatus: Array<'OK' | 'OFF' | null>;
  timelineAttempts: number;
  timelineMessage: string | null;
  keypadInput: string;
  keypadAttempts: number;
  keypadHintShown: boolean;
  keypadMessage: string | null;
  epilogueIndex: number;
  epilogueTypedChars: number;
  epilogueTypingComplete: boolean;
}

type StateListener = (snapshot: GameSnapshot, prevMode: GameMode) => void;

const OPENING_CINEMATIC_DURATION = 4.7;
const CLOSING_CINEMATIC_DURATION = 5.6;

function createInitialNervousness(): Record<string, number> {
  return { rao: 0, nisha: 0, dsouza: 0, kabir: 0 };
}

class GameStateMachine {
  private state: GameSnapshot;
  private listeners = new Set<StateListener>();
  private paTriggered = new Set<number>();
  private stareCooldownUntil: Record<string, number> = {};
  private initialGateCleared = false;
  private onCampaignResetHook: (() => void) | null = null;
  private onLockerRevealHook: (() => void) | null = null;

  constructor() {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    this.state = {
      mode: 'title',
      previousMode: 'title',
      loadingPct: 0,
      loadingLabel: 'Preparing Robotics Wing...',
      loadingDone: false,
      audioUnlocked: false,
      pointerLocked: false,
      tapGateVisible: false,
      isTouchDevice: isTouch,
      muted: false,
      masterVolume: 0.85,
      effectsVolume: 0.9,
      ambienceVolume: 0.75,
      uvOn: false,
      reduceMotion: Boolean(prefersReduced),
      cinematicEffects: false,
      fpsOverlayVisible: false,
      deadlineEnabled: true,
      mouseSensitivity: 1.0,
      qualityTier: 'HIGH',
      webglFailed: false,
      webglError: null,
      cinematicElapsed: 0,
      cinematicDuration: OPENING_CINEMATIC_DURATION,
      introTypedChars: 0,
      introTypingComplete: false,
      gameMinute: GAME_CONSTANTS.deadline.startMinute,
      dimStep: 0,
      timeUp: false,
      currentRoom: 'Corridor',
      discoveredClues: new Set(),
      heardStatements: new Set(),
      clearedStatements: new Set(),
      contradictionsFound: new Set(),
      anomaliesFound: new Set(),
      partialEvidence: {},
      suspectVisited: new Set(),
      nervousnessMap: createInitialNervousness(),
      activeInspectClueId: null,
      activeSuspectId: null,
      dialogueFullText: '',
      dialogueTypedChars: 0,
      dialogueTypingComplete: true,
      dialogueAmber: false,
      dialogueBadge: null,
      dialogueShowEvidenceGrid: false,
      crackEffectSeq: 0,
      activePrompt: null,
      gutHoldProgress: 0,
      gutToast: null,
      paBanner: null,
      stareBanner: null,
      notebookTab: 1,
      selectedNotebookClueId: null,
      cctvMinute: GAME_CONSTANTS.cctv.rangeMinutes[0],
      cctvPlaying: false,
      cctvSeenFreeze: false,
      cctvSeenBag: false,
      accusedSuspectId: null,
      accusationVerified: false,
      timelineOrder: [...GAME_CONSTANTS.timelineStartOrder],
      timelineSlotStatus: new Array(GAME_CONSTANTS.timelineStartOrder.length).fill(null),
      timelineAttempts: 0,
      timelineMessage: null,
      keypadInput: '',
      keypadAttempts: 0,
      keypadHintShown: false,
      keypadMessage: null,
      epilogueIndex: 0,
      epilogueTypedChars: 0,
      epilogueTypingComplete: false,
    };
  }

  registerWorldHooks(hooks: { onCampaignReset: () => void; onLockerReveal: () => void }): void {
    this.onCampaignResetHook = hooks.onCampaignReset;
    this.onLockerRevealHook = hooks.onLockerReveal;
  }

  get snapshot(): Readonly<GameSnapshot> {
    return this.state;
  }

  get kabirCracked(): boolean {
    return this.state.contradictionsFound.size >= STORY.CONTRADICTIONS.length;
  }

  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(prevMode: GameMode): void {
    for (const listener of this.listeners) {
      listener(this.state, prevMode);
    }
  }

  setLoadingProgress(pct: number, label: string, done = false): void {
    this.state.loadingPct = Math.max(0, Math.min(100, pct));
    this.state.loadingLabel = label;
    this.state.loadingDone = done;
    this.emit(this.state.mode);
  }

  setMode(nextMode: GameMode): void {
    if (!ALL_GAME_MODES.includes(nextMode)) return;
    const prevMode = this.state.mode;
    if (prevMode === nextMode) return;

    if (prevMode !== 'controls' && prevMode !== 'paused') {
      this.state.previousMode = prevMode;
    }

    this.state.mode = nextMode;

    if (nextMode === 'opening_cinematic') {
      this.state.cinematicElapsed = 0;
      this.state.cinematicDuration = OPENING_CINEMATIC_DURATION;
      audioEngine.setWingAmbienceActive(true);
    } else if (nextMode === 'closing_cinematic') {
      this.state.cinematicElapsed = 0;
      this.state.cinematicDuration = CLOSING_CINEMATIC_DURATION;
      this.onLockerRevealHook?.();
      audioEngine.setWingAmbienceActive(true);
    } else if (nextMode === 'intro') {
      this.state.introTypedChars = 0;
      this.state.introTypingComplete = false;
      audioEngine.setWingAmbienceActive(true);
    } else if (nextMode === 'epilogue') {
      this.state.epilogueIndex = 0;
      this.state.epilogueTypedChars = 0;
      this.state.epilogueTypingComplete = false;
      audioEngine.setWingAmbienceActive(false);
    } else if (nextMode === 'playing') {
      this.state.tapGateVisible =
        !this.state.isTouchDevice && !this.initialGateCleared;
      if (prevMode === 'cctv') {
        this.state.cctvPlaying = false;
      }
      audioEngine.setWingAmbienceActive(true);
    } else {
      this.state.tapGateVisible = false;
      this.state.gutHoldProgress = 0;
      if (nextMode === 'title' || nextMode === 'controls' || nextMode === 'rank' || nextMode === 'time_up') {
        audioEngine.setWingAmbienceActive(false);
      }
    }

    if (nextMode === 'notebook' && prevMode !== 'notebook') {
      audioEngine.playPageFlip();
    }

    this.emit(prevMode);
  }

  startCampaign(): void {
    this.state.gameMinute = GAME_CONSTANTS.deadline.startMinute;
    this.state.dimStep = 0;
    this.state.timeUp = false;
    this.state.currentRoom = 'Corridor';
    this.state.uvOn = false;
    audioEngine.playUvToggle(false);
    this.state.discoveredClues.clear();
    this.state.heardStatements.clear();
    this.state.clearedStatements.clear();
    this.state.contradictionsFound.clear();
    this.state.anomaliesFound.clear();
    this.state.partialEvidence = {};
    this.state.suspectVisited.clear();
    this.state.nervousnessMap = createInitialNervousness();
    this.state.activeInspectClueId = null;
    this.state.activeSuspectId = null;
    this.state.dialogueFullText = '';
    this.state.dialogueTypedChars = 0;
    this.state.dialogueTypingComplete = true;
    this.state.dialogueAmber = false;
    this.state.dialogueBadge = null;
    this.state.dialogueShowEvidenceGrid = false;
    this.state.activePrompt = null;
    this.state.gutHoldProgress = 0;
    this.state.gutToast = null;
    this.state.paBanner = null;
    this.state.stareBanner = null;
    this.state.selectedNotebookClueId = null;
    this.state.notebookTab = 1;
    this.state.cctvMinute = GAME_CONSTANTS.cctv.rangeMinutes[0];
    this.state.cctvPlaying = false;
    this.state.cctvSeenFreeze = false;
    this.state.cctvSeenBag = false;
    this.state.accusedSuspectId = null;
    this.state.accusationVerified = false;
    this.state.timelineOrder = [...GAME_CONSTANTS.timelineStartOrder];
    this.state.timelineSlotStatus = new Array(GAME_CONSTANTS.timelineStartOrder.length).fill(null);
    this.state.timelineAttempts = 0;
    this.state.timelineMessage = null;
    this.state.keypadInput = '';
    this.state.keypadAttempts = 0;
    this.state.keypadHintShown = false;
    this.state.keypadMessage = null;
    this.state.epilogueIndex = 0;
    this.state.epilogueTypedChars = 0;
    this.state.epilogueTypingComplete = false;
    this.paTriggered.clear();
    this.stareCooldownUntil = {};
    this.initialGateCleared = false;
    this.onCampaignResetHook?.();
    this.setMode('opening_cinematic');
  }

  returnToTitle(): void {
    this.state.tapGateVisible = false;
    this.state.uvOn = false;
    audioEngine.playUvToggle(false);
    this.setMode('title');
  }

  openControls(from?: GameMode): void {
    this.state.previousMode = from ?? this.state.mode;
    this.setMode('controls');
  }

  closeControls(): void {
    const target = this.state.previousMode === 'paused' ? 'paused' : 'title';
    this.setMode(target);
  }

  setAudioUnlocked(unlocked: boolean): void {
    if (this.state.audioUnlocked === unlocked) return;
    this.state.audioUnlocked = unlocked;
    if (
      this.state.mode === 'playing' &&
      unlocked &&
      (this.state.pointerLocked || this.state.isTouchDevice)
    ) {
      this.state.tapGateVisible = false;
    }
    this.emit(this.state.mode);
  }

  setPointerLocked(locked: boolean): void {
    if (this.state.pointerLocked === locked) return;
    this.state.pointerLocked = locked;
    if (locked) {
      this.initialGateCleared = true;
      if (this.state.mode === 'playing') {
        this.state.tapGateVisible = false;
      }
    }
    this.emit(this.state.mode);
  }

  dismissTapGate(): void {
    this.initialGateCleared = true;
    if (!this.state.tapGateVisible) return;
    this.state.tapGateVisible = false;
    this.emit(this.state.mode);
  }

  setWebGLFailure(message: string): void {
    this.state.webglFailed = true;
    this.state.webglError = message;
    this.state.loadingDone = true;
    this.emit(this.state.mode);
  }

  setQualityTier(tier: QualityTier): void {
    if (this.state.qualityTier === tier) return;
    this.state.qualityTier = tier;
    this.emit(this.state.mode);
  }

  toggleMute(): void {
    this.state.muted = !this.state.muted;
    audioEngine.setMuted(this.state.muted);
    this.emit(this.state.mode);
  }

  setMasterVolume(val: number): void {
    this.state.masterVolume = Math.max(0, Math.min(1, val));
    audioEngine.setMasterVolume(this.state.masterVolume);
    this.emit(this.state.mode);
  }

  setEffectsVolume(val: number): void {
    this.state.effectsVolume = Math.max(0, Math.min(1, val));
    audioEngine.setEffectsVolume(this.state.effectsVolume);
    this.emit(this.state.mode);
  }

  setAmbienceVolume(val: number): void {
    this.state.ambienceVolume = Math.max(0, Math.min(1, val));
    audioEngine.setAmbienceVolume(this.state.ambienceVolume);
    this.emit(this.state.mode);
  }

  toggleUV(): void {
    if (this.state.mode !== 'playing') return;
    this.state.uvOn = !this.state.uvOn;
    this.emit(this.state.mode);
  }

  setReduceMotion(enabled: boolean): void {
    this.state.reduceMotion = enabled;
    this.emit(this.state.mode);
  }

  setCinematicEffects(enabled: boolean): void {
    this.state.cinematicEffects = enabled;
    this.emit(this.state.mode);
  }

  toggleFpsOverlay(): void {
    this.state.fpsOverlayVisible = !this.state.fpsOverlayVisible;
    this.emit(this.state.mode);
  }

  setDeadlineEnabled(enabled: boolean): void {
    this.state.deadlineEnabled = enabled;
    if (!enabled) {
      this.state.dimStep = 0;
    }
    this.emit(this.state.mode);
  }

  setMouseSensitivity(value: number): void {
    this.state.mouseSensitivity = Math.max(0.3, Math.min(2.5, value));
    this.emit(this.state.mode);
  }

  setCurrentRoom(room: string): void {
    if (this.state.currentRoom === room) return;
    this.state.currentRoom = room;
    this.emit(this.state.mode);
  }

  setActivePrompt(prompt: InteractPrompt | null): void {
    const prev = this.state.activePrompt;
    if (
      prev?.kind === prompt?.kind &&
      prev?.id === prompt?.id &&
      prev?.label === prompt?.label &&
      prev?.uvOnly === prompt?.uvOnly
    ) {
      return;
    }
    this.state.activePrompt = prompt;
    this.emit(this.state.mode);
  }

  inspectClue(clueId: string): void {
    if (!CLUE_BY_ID[clueId]) return;
    this.state.discoveredClues.add(clueId);
    this.state.activeInspectClueId = clueId;
    if (!this.state.selectedNotebookClueId) {
      this.state.selectedNotebookClueId = clueId;
    }
    this.setMode('inspect');
  }

  // ---- Interrogation & Dialogue ----------------------------------------------

  private getInterrogationCtx(): InterrogationContext {
    return {
      discoveredClues: this.state.discoveredClues,
      heardStatements: this.state.heardStatements,
      clearedStatements: this.state.clearedStatements,
      contradictionsFound: this.state.contradictionsFound,
      partialEvidence: this.state.partialEvidence,
      nervousnessMap: this.state.nervousnessMap,
      dimStep: this.state.dimStep,
    };
  }

  openSuspectDialogue(suspectId: string): void {
    if (!SUSPECT_BY_ID[suspectId]) return;
    if (this.state.suspectVisited.has(suspectId)) {
      this.state.nervousnessMap[suspectId] = Math.min(
        1,
        (this.state.nervousnessMap[suspectId] ?? 0) + GAME_CONSTANTS.nervousness.onRevisit,
      );
    } else {
      this.state.suspectVisited.add(suspectId);
    }

    this.state.activeSuspectId = suspectId;
    const greeting = getGreetingForSuspect(suspectId, this.getInterrogationCtx());
    this.state.dialogueFullText = greeting;
    this.state.dialogueTypedChars = this.state.reduceMotion ? greeting.length : 0;
    this.state.dialogueTypingComplete = this.state.reduceMotion;
    this.state.dialogueAmber = false;
    this.state.dialogueBadge = null;
    this.state.dialogueShowEvidenceGrid = false;
    this.setMode('dialogue');
  }

  askTopicInDialogue(topicKey: string): void {
    const suspectId = this.state.activeSuspectId;
    if (!suspectId || this.state.mode !== 'dialogue') return;
    const res = askSuspectTopic(suspectId, topicKey, this.getInterrogationCtx());
    if (!res) return;

    this.state.dialogueFullText = res.text;
    this.state.dialogueTypedChars = this.state.reduceMotion ? res.text.length : 0;
    this.state.dialogueTypingComplete = this.state.reduceMotion;
    this.state.dialogueAmber = false;
    this.state.dialogueBadge = res.statement.statementId;
    this.state.dialogueShowEvidenceGrid = false;
    this.emit(this.state.mode);
  }

  toggleDialogueEvidenceGrid(show?: boolean): void {
    this.state.dialogueShowEvidenceGrid = show ?? !this.state.dialogueShowEvidenceGrid;
    this.emit(this.state.mode);
  }

  presentEvidenceInDialogue(clueId: string): void {
    const suspectId = this.state.activeSuspectId;
    if (!suspectId || this.state.mode !== 'dialogue') return;
    const outcome = evaluatePresentEvidence(suspectId, clueId, this.getInterrogationCtx());

    this.state.dialogueShowEvidenceGrid = false;
    this.state.dialogueFullText = outcome.text;
    this.state.dialogueTypedChars = this.state.reduceMotion ? outcome.text.length : 0;
    this.state.dialogueTypingComplete = this.state.reduceMotion;

    if (outcome.kind === 'crack' || outcome.kind === 'replay_crack') {
      this.state.dialogueAmber = true;
      this.state.dialogueBadge = 'CONTRADICTION FOUND';
      if (outcome.isNewCrack) {
        this.state.crackEffectSeq += 1;
        audioEngine.playCrackStinger();
      } else {
        audioEngine.playClueInspect();
      }
    } else if (outcome.kind === 'partial') {
      this.state.dialogueAmber = false;
      this.state.dialogueBadge = outcome.badge;
      audioEngine.playDeflectTap();
    } else if (outcome.kind === 'deflect') {
      this.state.dialogueAmber = false;
      this.state.dialogueBadge = outcome.clearedStatementId
        ? `${outcome.clearedStatementId} VERIFIED`
        : null;
      audioEngine.playDeflectTap();
    }
    this.emit(this.state.mode);
  }

  attemptAccuseSuspect(): void {
    const suspectId = this.state.activeSuspectId;
    if (!suspectId || this.state.mode !== 'dialogue') return;
    if (this.state.contradictionsFound.size < STORY.CONTRADICTIONS.length) {
      const msg =
        "You still haven't broken three concrete contradictions yet. Expose all three lies before making an accusation.";
      this.state.dialogueShowEvidenceGrid = false;
      this.state.dialogueFullText = msg;
      this.state.dialogueTypedChars = this.state.reduceMotion ? msg.length : 0;
      this.state.dialogueTypingComplete = this.state.reduceMotion;
      this.state.dialogueAmber = false;
      this.state.dialogueBadge = '3 / 3 CONTRADICTIONS REQUIRED';
      audioEngine.playDeflectTap();
      this.emit(this.state.mode);
      return;
    }

    this.state.accusedSuspectId = suspectId;
    this.state.timelineSlotStatus = new Array(this.state.timelineOrder.length).fill(null);
    this.state.timelineMessage = null;
    audioEngine.playClick();
    this.setMode('timeline');
  }

  setDialogueProgress(chars: number, complete: boolean): void {
    if (this.state.dialogueTypedChars === chars && this.state.dialogueTypingComplete === complete) {
      return;
    }
    this.state.dialogueTypedChars = chars;
    this.state.dialogueTypingComplete = complete;
    this.emit(this.state.mode);
  }

  // ---- Stare Lines -----------------------------------------------------------

  triggerStareLine(suspectId: string, nowMs: number): void {
    const until = this.stareCooldownUntil[suspectId] ?? 0;
    if (nowMs < until) return;
    const key = suspectId === 'kabir' && this.kabirCracked ? 'kabirCracked' : suspectId;
    const lines = STORY.AMBIENT_STARE_LINES[key];
    if (!lines || lines.length === 0) return;

    const line = lines[Math.floor(Math.random() * lines.length)];
    const name = SUSPECT_BY_ID[suspectId]?.name ?? suspectId;
    this.stareCooldownUntil[suspectId] = nowMs + GAME_CONSTANTS.stareCooldown * 1000;
    this.state.stareBanner = {
      title: name,
      text: `"${line}"`,
      expiresAt: nowMs + 3600,
    };
    this.emit(this.state.mode);
  }

  // ---- CCTV Monitor ----------------------------------------------------------

  openCctv(): void {
    this.state.cctvPlaying = false;
    this.updateCctvProgress(this.state.cctvMinute);
    this.setMode('cctv');
  }

  setCctvMinute(minute: number): void {
    const [minM, maxM] = GAME_CONSTANTS.cctv.rangeMinutes;
    const clamped = Math.max(minM, Math.min(maxM, minute));
    this.state.cctvMinute = clamped;
    this.updateCctvProgress(clamped);
    this.emit(this.state.mode);
  }

  toggleCctvPlay(): void {
    this.state.cctvPlaying = !this.state.cctvPlaying;
    if (
      this.state.cctvPlaying &&
      this.state.cctvMinute >= GAME_CONSTANTS.cctv.rangeMinutes[1] - 0.1
    ) {
      this.state.cctvMinute = GAME_CONSTANTS.cctv.rangeMinutes[0];
    }
    this.emit(this.state.mode);
  }

  private updateCctvProgress(minute: number): void {
    const [f0, f1] = GAME_CONSTANTS.cctv.freezeGap;
    const [b0, b1] = GAME_CONSTANTS.cctv.bagFigure;
    if (minute >= f0 && minute <= f1) {
      this.state.cctvSeenFreeze = true;
    }
    if (minute >= b0 && minute <= b1) {
      this.state.cctvSeenBag = true;
    }
    if (
      GAME_CONSTANTS.cctv.logsC13WhenBothSeen &&
      this.state.cctvSeenFreeze &&
      this.state.cctvSeenBag &&
      !this.state.discoveredClues.has('C13')
    ) {
      this.state.discoveredClues.add('C13');
      audioEngine.playClueInspect();
    }
  }

  // ---- Timeline Reconstruction -----------------------------------------------

  moveTimelineCard(fromIndex: number, toIndex: number): void {
    const len = this.state.timelineOrder.length;
    if (fromIndex < 0 || fromIndex >= len || toIndex < 0 || toIndex >= len || fromIndex === toIndex) {
      return;
    }
    const next = [...this.state.timelineOrder];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    this.state.timelineOrder = next;
    this.state.timelineSlotStatus = new Array(len).fill(null);
    this.state.timelineMessage = null;
    audioEngine.playClick();
    this.emit(this.state.mode);
  }

  confirmTimeline(): void {
    const correct = GAME_CONSTANTS.timelineCorrectOrder;
    const statuses = this.state.timelineOrder.map((id, i) =>
      id === correct[i] ? ('OK' as const) : ('OFF' as const),
    );
    this.state.timelineSlotStatus = statuses;

    if (statuses.some((s) => s === 'OFF')) {
      this.state.timelineAttempts += 1;
      this.state.timelineMessage =
        'Timeline order has discrepancies — check slots marked OFF and try again.';
      audioEngine.playDeflectTap();
      this.emit(this.state.mode);
      return;
    }

    const accused = this.state.accusedSuspectId ?? 'kabir';
    if (accused !== 'kabir') {
      const name = SUSPECT_BY_ID[accused]?.name ?? accused;
      this.state.timelineMessage = `Your timeline holds up, Detective, but the evidence contradicts Kabir Mehta — not ${name}. Confront Kabir to close the case.`;
      audioEngine.playDeflectTap();
      this.emit(this.state.mode);
      return;
    }

    this.state.accusationVerified = true;
    this.state.timelineMessage =
      'ACCUSATION VERIFIED — open Locker 14 with the 4-digit code from C05';
    audioEngine.playClueInspect();
    this.emit(this.state.mode);
  }

  // ---- Locker 14 Keypad ------------------------------------------------------

  openKeypad(): void {
    this.state.keypadInput = '';
    this.state.keypadMessage = this.state.accusationVerified
      ? 'Enter the 4-digit locker code from C05.'
      : 'Locker 14 keypad locked. Enter 4-digit code.';
    this.setMode('keypad');
  }

  pressKeypadDigit(digit: string): void {
    if (this.state.keypadInput.length >= 4) return;
    this.state.keypadInput += digit;
    this.state.keypadMessage = null;
    audioEngine.playKeypadBeep(Number(digit) || 0);
    this.emit(this.state.mode);
  }

  clearKeypad(): void {
    this.state.keypadInput = '';
    this.state.keypadMessage = null;
    audioEngine.playClick();
    this.emit(this.state.mode);
  }

  backspaceKeypad(): void {
    if (this.state.keypadInput.length > 0) {
      this.state.keypadInput = this.state.keypadInput.slice(0, -1);
      audioEngine.playClick();
      this.emit(this.state.mode);
    }
  }

  submitKeypad(): void {
    if (this.state.keypadInput.length < 4) {
      this.state.keypadMessage = 'Enter all 4 digits.';
      audioEngine.playKeypadBuzz();
      this.emit(this.state.mode);
      return;
    }

    if (this.state.keypadInput === GAME_CONSTANTS.lockerCode) {
      this.state.discoveredClues.add('C14');
      this.state.keypadMessage = 'UNLOCKED — AURA CORE RECOVERED (C14)';
      audioEngine.playKeypadUnlock();
      this.setMode('closing_cinematic');
      return;
    }

    this.state.keypadAttempts += 1;
    this.state.keypadInput = '';
    if (this.state.keypadAttempts >= GAME_CONSTANTS.keypadHintAfterAttempts) {
      this.state.keypadHintShown = true;
      this.state.keypadMessage =
        "INCORRECT CODE — Hint: Check Kabir's torn page (C05): LAB TEMP CODE (RAO): 4917#";
    } else {
      this.state.keypadMessage = `INCORRECT CODE (${this.state.keypadAttempts} / ${GAME_CONSTANTS.keypadHintAfterAttempts} before hint)`;
    }
    audioEngine.playKeypadBuzz();
    this.emit(this.state.mode);
  }

  // ---- Epilogue --------------------------------------------------------------

  setEpilogueProgress(chars: number, complete: boolean): void {
    if (this.state.epilogueTypedChars === chars && this.state.epilogueTypingComplete === complete) {
      return;
    }
    this.state.epilogueTypedChars = chars;
    this.state.epilogueTypingComplete = complete;
    this.emit(this.state.mode);
  }

  advanceEpilogue(): void {
    if (this.state.epilogueIndex + 1 < STORY.EPILOGUES.length) {
      this.state.epilogueIndex += 1;
      this.state.epilogueTypedChars = 0;
      this.state.epilogueTypingComplete = false;
      this.emit(this.state.mode);
    } else {
      this.setMode('rank');
    }
  }

  // ---- Notebook, Gut Check, Timers, Cinematics, Clock ------------------------

  setNotebookTab(tab: 1 | 2 | 3): void {
    if (this.state.notebookTab !== tab) {
      this.state.notebookTab = tab;
      audioEngine.playPageFlip();
      this.emit(this.state.mode);
    }
  }

  selectNotebookClue(clueId: string | null): void {
    if (this.state.selectedNotebookClueId !== clueId) {
      this.state.selectedNotebookClueId = clueId;
      audioEngine.playPageFlip();
      this.emit(this.state.mode);
    }
  }

  setGutHoldProgress(progress: number): void {
    const clamped = Math.max(0, Math.min(1, progress));
    if (Math.abs(this.state.gutHoldProgress - clamped) < 0.01) return;
    this.state.gutHoldProgress = clamped;
    this.emit(this.state.mode);
  }

  triggerGutResult(anomalyId: string | null, nowMs: number): void {
    if (anomalyId) {
      const anomaly = STORY.ANOMALIES.find((a) => a.anomalyId === anomalyId);
      if (anomaly) {
        this.state.anomaliesFound.add(anomalyId);
        this.state.gutToast = {
          headline: anomaly.gutHeadline,
          note: anomaly.gutNote,
          isAnomaly: true,
          foundCount: this.state.anomaliesFound.size,
          totalCount: STORY.ANOMALIES.length,
          expiresAt: nowMs + 4800,
        };
        this.state.gutHoldProgress = 0;
        this.emit(this.state.mode);
        return;
      }
    }

    this.state.gutToast = {
      headline: 'Nothing feels off right here.',
      note: 'No subtle irregularity detected at this spot.',
      isAnomaly: false,
      foundCount: this.state.anomaliesFound.size,
      totalCount: STORY.ANOMALIES.length,
      expiresAt: nowMs + 2600,
    };
    this.state.gutHoldProgress = 0;
    this.emit(this.state.mode);
  }

  tickTimers(dt: number, nowMs: number): void {
    let changed = false;
    if (this.state.gutToast && nowMs >= this.state.gutToast.expiresAt) {
      this.state.gutToast = null;
      changed = true;
    }
    if (this.state.paBanner && nowMs >= this.state.paBanner.expiresAt) {
      this.state.paBanner = null;
      changed = true;
    }
    if (this.state.stareBanner && nowMs >= this.state.stareBanner.expiresAt) {
      this.state.stareBanner = null;
      changed = true;
    }

    if (this.state.mode === 'cctv' && this.state.cctvPlaying) {
      const nextMin = this.state.cctvMinute + dt * 1.8;
      if (nextMin >= GAME_CONSTANTS.cctv.rangeMinutes[1]) {
        this.state.cctvMinute = GAME_CONSTANTS.cctv.rangeMinutes[1];
        this.state.cctvPlaying = false;
      } else {
        this.state.cctvMinute = nextMin;
      }
      this.updateCctvProgress(this.state.cctvMinute);
      changed = true;
    }

    if (changed) {
      this.emit(this.state.mode);
    }
  }

  advanceCinematic(dt: number): void {
    if (this.state.mode !== 'opening_cinematic' && this.state.mode !== 'closing_cinematic') {
      return;
    }
    this.state.cinematicElapsed += dt;
    if (this.state.cinematicElapsed >= this.state.cinematicDuration) {
      if (this.state.mode === 'opening_cinematic') {
        this.setMode('intro');
      } else {
        this.setMode('epilogue');
      }
    }
  }

  skipCinematic(): void {
    if (this.state.mode === 'opening_cinematic') {
      this.setMode('intro');
    } else if (this.state.mode === 'closing_cinematic') {
      this.setMode('epilogue');
    }
  }

  setIntroProgress(chars: number, complete: boolean): void {
    if (this.state.introTypedChars === chars && this.state.introTypingComplete === complete) {
      return;
    }
    this.state.introTypedChars = chars;
    this.state.introTypingComplete = complete;
    this.emit(this.state.mode);
  }

  advanceClock(dt: number, nowMs: number): void {
    if (!this.state.deadlineEnabled) return;
    const { mode, tapGateVisible } = this.state;
    const activePlay = mode === 'playing' && !tapGateVisible;
    const readingOverlay =
      mode === 'inspect' ||
      mode === 'dialogue' ||
      mode === 'notebook' ||
      mode === 'cctv' ||
      mode === 'keypad' ||
      mode === 'timeline';

    if (!activePlay && !readingOverlay) return;

    const rate =
      (readingOverlay ? GAME_CONSTANTS.deadline.slowFactorWhileReading : 1.0) /
      GAME_CONSTANTS.deadline.realSecondsPerGameMinute;
    const prevInt = Math.floor(this.state.gameMinute);
    this.state.gameMinute = Math.min(
      GAME_CONSTANTS.deadline.endMinute,
      this.state.gameMinute + dt * rate,
    );

    // Check PA milestones (5:00 PM / 5:30 PM)
    for (const pa of GAME_CONSTANTS.deadline.pa) {
      if (this.state.gameMinute >= pa.atMinute && !this.paTriggered.has(pa.atMinute)) {
        this.paTriggered.add(pa.atMinute);
        this.state.dimStep = Math.max(this.state.dimStep, pa.dimStep);
        this.state.paBanner = {
          title: `PA ANNOUNCEMENT · ${pa.label}`,
          text: pa.text,
          expiresAt: nowMs + 6000,
        };
        audioEngine.playPaChime();
        this.emit(this.state.mode);
      }
    }

    if (Math.floor(this.state.gameMinute) !== prevInt) {
      this.emit(this.state.mode);
    }

    if (this.state.gameMinute >= GAME_CONSTANTS.deadline.endMinute) {
      this.state.timeUp = true;
      this.setMode('time_up');
    }
  }
}

export const gameState = new GameStateMachine();

export function formatGameClock(minuteFloat: number): string {
  const totalMinutes = Math.floor(minuteFloat);
  const h24 = 12 + Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const h12 = h24 > 12 ? h24 - 12 : h24;
  return `${h12}:${String(mins).padStart(2, '0')} PM`;
}
