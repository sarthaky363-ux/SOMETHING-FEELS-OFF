export interface Clue {
  clueId: string;
  shortLabel: string;
  title: string;
  location: string;
  room: string;
  category: string;
  summary: string;
  description: string;
  uvOnly: boolean;
  redHerring: boolean;
  boardLinks: string[];
  timelineTime: string | null;
}

export interface Suspect {
  suspectId: string;
  name: string;
  role: string;
  greeting: string;
  position: [number, number, number];
  yaw: number;
  skinHex: string;
  hairHex: string;
  torsoHex: string;
  accentHex: string;
  pantsHex: string;
  hasGlasses: boolean;
  idlePhase: number;
  heightScale: number;
}

export interface Statement {
  statementId: string;
  suspectId: string;
  topicKey: string;
  topicLabel: string;
  text: string;
  clearedBy: string | null;
  contradictionId: string | null;
  tenseText: string;
  defensiveText: string;
}

export interface Contradiction {
  contradictionId: string;
  suspectId: string;
  statementId: string;
  title: string;
  requiredClues: string[];
  partialHints: Record<string, string>;
  confessionLine: string;
  summary: string;
}

export interface Anomaly {
  anomalyId: string;
  label: string;
  room: string;
  isRealClue: boolean;
  gutHeadline: string;
  gutNote: string;
  relatedClues: string[];
}

export interface TimelineEvent {
  eventId: string;
  timeLabel: string;
  cardSummary: string;
  supportingClues: string[];
  supportingStatements: string[];
  unverifiedSummary: string;
}

export interface EpilogueCard {
  suspectId: string;
  heading: string;
  body: string;
}

export const STORY: {
  CLUES: Clue[];
  SUSPECTS: Suspect[];
  STATEMENTS: Statement[];
  CONTRADICTIONS: Contradiction[];
  ANOMALIES: Anomaly[];
  TIMELINE_EVENTS: TimelineEvent[];
  EPILOGUES: EpilogueCard[];
  REACTIVE_GREETINGS: Record<string, Record<string, string>>;
  KABIR_POST_CRACK_TOPICS: Record<string, string>;
  AMBIENT_STARE_LINES: Record<string, string[]>;
};

export const WORLD: {
  units: string;
  ceilingHeight: number;
  wallThickness: number;
  doorWidth: number;
  doorHeight: number;
  player: {
    spawn: [number, number, number];
    spawnYaw: number;
    eyeHeight: number;
    radius: number;
    walkSpeed: number;
    runSpeed: number;
    fov: number;
    interactDistance: number;
    uvClueRange: number;
    uvTorchRange: number;
    uvConeCos: number;
  };
  rooms: Record<string, { bounds: [number, number, number, number]; floor: string; mood: string }>;
  doors: Array<{
    id: string;
    label: string;
    axis: 'x' | 'z';
    fixed: number;
    center: number;
    slideDir: number;
    note?: string;
  }>;
  clueHitboxes: Record<string, { center: [number, number, number]; size: [number, number, number]; what: string; uvOnly?: boolean }>;
  stations: Record<string, { label: string; center: [number, number, number]; size: [number, number, number]; opens: string }>;
  anomalyHitboxes: Record<string, { center: [number, number, number]; size: [number, number, number]; what: string }>;
  lockers: {
    count: number;
    firstX: number;
    pitch: number;
    secondBankExtra: number;
    bodyDepth: number;
    height: number;
    special: Record<number, string>;
  };
  corridorProps: string[];
  labProps: string[];
  storageProps: string[];
  libraryProps: string[];
  staffProps: string[];
};

export const LIGHTS: Array<{
  id: string;
  pos: [number, number, number];
  rgb: [number, number, number];
  power: number;
  flicker?: boolean;
  spot?: boolean;
  note?: string;
}>;

export const PALETTE: {
  bg: string;
  amber: string;
  panel: string;
  panelAlt: string;
  border: string;
  button: string;
  buttonHover: string;
  textPrimary: string;
  textSecondary: string;
  textDim: string;
  clueOutline: string;
  uvGlow: string;
  uvBadge: string;
  danger: string;
  wall: string;
  floor: string;
  ceiling: string;
  trim: string;
  doorFrame: string;
  doorLeaf: string;
  wood: string;
  woodDark: string;
  metalDark: string;
  metalLight: string;
  counterTop: string;
  blueTape: string;
  ambient: [number, number, number];
  fog: string;
  fogStart: number;
  fogEnd: number;
  fogMaxOpacity: number;
  rule: string;
};

export const TEXT_SIZES: {
  title: string;
  body: string;
  small: string;
  rule: string;
};

export const GAME_CONSTANTS: {
  deadline: {
    startMinute: number;
    endMinute: number;
    startLabel: string;
    endLabel: string;
    realSecondsPerGameMinute: number;
    slowFactorWhileReading: number;
    pa: Array<{ atMinute: number; label: string; dimStep: number; text: string }>;
  };
  nervousness: {
    onRevisit: number;
    onAsk: number;
    onRelevantClue: number;
    onOtherClue: number;
    deadlineBoostPerStep: number;
    tenseAt: number;
    defensiveAt: number;
    relevantClues: Record<string, string[]>;
    kabirFloorAfterCrack: Record<number, number>;
  };
  stareSeconds: number;
  stareCooldown: number;
  gutCheckHoldSeconds: number;
  lockerCode: string;
  keypadHintAfterAttempts: number;
  cctv: {
    rangeMinutes: [number, number];
    freezeGap: [number, number];
    rao: [number, number];
    bagFigure: [number, number];
    dsouzaFigure: [number, number];
    logsC13WhenBothSeen: boolean;
  };
  timelineStartOrder: string[];
  timelineCorrectOrder: string[];
  ranks: string;
};

export const CLUE_BY_ID: Record<string, Clue>;
export const SUSPECT_BY_ID: Record<string, Suspect>;
export const STATEMENT_BY_ID: Record<string, Statement>;
export const STATEMENTS_BY_SUSPECT: Record<string, Record<string, Statement>>;

export function getReactiveStatementText(
  stmt: Statement,
  nervousness: number,
  discoveredClues: Set<string>,
  kabirCracked?: boolean,
): string;

export function getCalmDeflection(
  suspectId: string,
  clueId: string,
  heard: Set<string>,
  nervousness?: number,
  kabirCracked?: boolean,
): [string, string | null];
