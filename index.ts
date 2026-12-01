export {
  STORY,
  WORLD,
  LIGHTS,
  PALETTE,
  TEXT_SIZES,
  GAME_CONSTANTS,
  CLUE_BY_ID,
  SUSPECT_BY_ID,
  STATEMENT_BY_ID,
  STATEMENTS_BY_SUSPECT,
  getReactiveStatementText,
  getCalmDeflection,
} from './case-data.js';

export type {
  Clue,
  Suspect,
  Statement,
  Contradiction,
  Anomaly,
  TimelineEvent,
  EpilogueCard,
} from './case-data.js';

export const INCIDENT_BRIEFING_LINES: string[] = [
  'Friday, 4:15 PM — Meridian Institute Robotics Wing.',
  'Team Orion\'s AURA drone core prototype has vanished from its locked display case inside the Robotics Lab.',
  'Four suspects remain in the corridor outside while the wing is held before 6:00 PM lockup.',
  'The school is quiet. Something feels off.',
];
