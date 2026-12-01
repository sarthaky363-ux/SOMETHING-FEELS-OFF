import {
  GAME_CONSTANTS,
  STATEMENTS_BY_SUSPECT,
  STORY,
  getCalmDeflection,
  getReactiveStatementText,
  type Contradiction,
  type Statement,
} from '../data/index.ts';

export interface InterrogationContext {
  discoveredClues: Set<string>;
  heardStatements: Set<string>;
  clearedStatements: Set<string>;
  contradictionsFound: Set<string>;
  partialEvidence: Record<string, Set<string>>;
  nervousnessMap: Record<string, number>;
  dimStep: number;
}

export type PresentOutcome =
  | {
      kind: 'crack' | 'replay_crack';
      contradiction: Contradiction;
      text: string;
      isNewCrack: boolean;
    }
  | {
      kind: 'partial';
      contradiction: Contradiction;
      text: string;
      badge: string;
    }
  | {
      kind: 'deflect';
      text: string;
      clearedStatementId: string | null;
    };

export function getEffectiveNervousness(
  suspectId: string,
  nervousnessMap: Record<string, number>,
  dimStep: number,
  contradictionsCount: number,
): number {
  let n = (nervousnessMap[suspectId] ?? 0) + dimStep * GAME_CONSTANTS.nervousness.deadlineBoostPerStep;
  if (suspectId === 'kabir' && contradictionsCount > 0) {
    const floor = GAME_CONSTANTS.nervousness.kabirFloorAfterCrack[contradictionsCount] ?? 0;
    n = Math.max(n, floor);
  }
  return Math.max(0, Math.min(1, n));
}

export function getGreetingForSuspect(
  suspectId: string,
  ctx: InterrogationContext,
): string {
  const kabirCracked = ctx.contradictionsFound.size >= STORY.CONTRADICTIONS.length;
  const tiers = STORY.REACTIVE_GREETINGS[suspectId];
  if (!tiers) return '';
  if (suspectId === 'kabir' && kabirCracked && tiers.postCrack) {
    return tiers.postCrack;
  }
  const effNerv = getEffectiveNervousness(
    suspectId,
    ctx.nervousnessMap,
    ctx.dimStep,
    ctx.contradictionsFound.size,
  );
  if (effNerv >= GAME_CONSTANTS.nervousness.defensiveAt) return tiers.defensive ?? tiers.calm;
  if (effNerv >= GAME_CONSTANTS.nervousness.tenseAt) return tiers.tense ?? tiers.calm;
  return tiers.calm;
}

export function askSuspectTopic(
  suspectId: string,
  topicKey: string,
  ctx: InterrogationContext,
): { statement: Statement; text: string } | null {
  const stmt = STATEMENTS_BY_SUSPECT[suspectId]?.[topicKey];
  if (!stmt) return null;

  ctx.heardStatements.add(stmt.statementId);
  ctx.nervousnessMap[suspectId] = Math.min(
    1,
    (ctx.nervousnessMap[suspectId] ?? 0) + GAME_CONSTANTS.nervousness.onAsk,
  );

  const kabirCracked = ctx.contradictionsFound.size >= STORY.CONTRADICTIONS.length;
  const effNerv = getEffectiveNervousness(
    suspectId,
    ctx.nervousnessMap,
    ctx.dimStep,
    ctx.contradictionsFound.size,
  );

  const text = getReactiveStatementText(stmt, effNerv, ctx.discoveredClues, kabirCracked);
  return { statement: stmt, text };
}

export function evaluatePresentEvidence(
  suspectId: string,
  clueId: string,
  ctx: InterrogationContext,
): PresentOutcome {
  const kabirCracked = ctx.contradictionsFound.size >= STORY.CONTRADICTIONS.length;

  // Only Kabir can crack, and ONLY when the matching statement was already heard
  if (suspectId === 'kabir') {
    for (const c of STORY.CONTRADICTIONS) {
      if (!ctx.heardStatements.has(c.statementId)) continue;
      if (!c.requiredClues.includes(clueId)) continue;

      if (ctx.contradictionsFound.has(c.contradictionId)) {
        return {
          kind: 'replay_crack',
          contradiction: c,
          text: c.confessionLine,
          isNewCrack: false,
        };
      }

      if (c.requiredClues.length === 1) {
        ctx.contradictionsFound.add(c.contradictionId);
        const floor = GAME_CONSTANTS.nervousness.kabirFloorAfterCrack[ctx.contradictionsFound.size] ?? 0;
        ctx.nervousnessMap.kabir = Math.max(ctx.nervousnessMap.kabir ?? 0, floor);
        return {
          kind: 'crack',
          contradiction: c,
          text: c.confessionLine,
          isNewCrack: true,
        };
      }

      // Two-clue contradiction: accumulate partial evidence
      const bucket = (ctx.partialEvidence[c.contradictionId] ??= new Set<string>());
      bucket.add(clueId);
      const allPresent = c.requiredClues.every((req) => bucket.has(req));
      if (allPresent) {
        ctx.contradictionsFound.add(c.contradictionId);
        const floor = GAME_CONSTANTS.nervousness.kabirFloorAfterCrack[ctx.contradictionsFound.size] ?? 0;
        ctx.nervousnessMap.kabir = Math.max(ctx.nervousnessMap.kabir ?? 0, floor);
        return {
          kind: 'crack',
          contradiction: c,
          text: c.confessionLine,
          isNewCrack: true,
        };
      }

      const hint =
        c.partialHints[clueId] ??
        'You are onto something, but you still need the corroborating clue.';
      return {
        kind: 'partial',
        contradiction: c,
        text: hint,
        badge: 'NEEDS CORROBORATING CLUE',
      };
    }
  }

  // Otherwise deflect (calm/tense/defensive + clearedBy checks)
  const relevant = GAME_CONSTANTS.nervousness.relevantClues[suspectId] ?? [];
  const delta = relevant.includes(clueId)
    ? GAME_CONSTANTS.nervousness.onRelevantClue
    : GAME_CONSTANTS.nervousness.onOtherClue;
  ctx.nervousnessMap[suspectId] = Math.min(1, (ctx.nervousnessMap[suspectId] ?? 0) + delta);

  const effNerv = getEffectiveNervousness(
    suspectId,
    ctx.nervousnessMap,
    ctx.dimStep,
    ctx.contradictionsFound.size,
  );
  const [reply, clearedStmtId] = getCalmDeflection(
    suspectId,
    clueId,
    ctx.heardStatements,
    effNerv,
    kabirCracked,
  );
  if (clearedStmtId) {
    ctx.clearedStatements.add(clearedStmtId);
  }
  return {
    kind: 'deflect',
    text: reply,
    clearedStatementId: clearedStmtId,
  };
}

export interface RankEvaluation {
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  label: string;
}

export function evaluateCaseRank(params: {
  cluesCount: number;
  contradictionsCount: number;
  timelineAttempts: number;
  keypadAttempts: number;
  timeUp: boolean;
}): RankEvaluation {
  const penalties = params.timelineAttempts + params.keypadAttempts;
  const score =
    params.cluesCount * 5 +
    params.contradictionsCount * 15 -
    penalties * 5 +
    (params.timeUp ? 0 : 10);

  if (score >= 110 && penalties === 0) {
    return { score, grade: 'S', label: 'RANK S // IRONCLAD CASE' };
  }
  if (score >= 88) {
    return { score, grade: 'A', label: 'RANK A // SHARP INVESTIGATOR' };
  }
  if (score >= 65) {
    return { score, grade: 'B', label: 'RANK B // CASE SOLVED' };
  }
  return { score, grade: 'C', label: 'RANK C // CLOSE CALL' };
}

export interface SelfTestReport {
  passed: boolean;
  checks: Array<{ name: string; pass: boolean; detail: string }>;
}

/**
 * Automated in-page self-test verifying Kabir's three contradictions AND the gating rule
 * (a crack must NEVER fire unless the matching statement has been heard first).
 */
export function runInterrogationSelfTest(): SelfTestReport {
  const checks: Array<{ name: string; pass: boolean; detail: string }> = [];

  const ctx: InterrogationContext = {
    discoveredClues: new Set(['C04', 'C05', 'C06', 'C07', 'C08']),
    heardStatements: new Set(),
    clearedStatements: new Set(),
    contradictionsFound: new Set(),
    partialEvidence: {},
    nervousnessMap: { rao: 0, nisha: 0, dsouza: 0, kabir: 0 },
    dimStep: 0,
  };

  // 1. Gating rule: presenting C06 BEFORE hearing S10 must NOT crack X01
  const gatedX01 = evaluatePresentEvidence('kabir', 'C06', ctx);
  checks.push({
    name: 'Gating: C06 before S10',
    pass: gatedX01.kind === 'deflect' && !ctx.contradictionsFound.has('X01'),
    detail: `kind=${gatedX01.kind}, cracked=${ctx.contradictionsFound.has('X01')}`,
  });

  // 2. Hear S10 then present C06 -> X01 cracks immediately
  askSuspectTopic('kabir', 'afternoon', ctx);
  const crackX01 = evaluatePresentEvidence('kabir', 'C06', ctx);
  checks.push({
    name: 'X01: S10 + C06 cracks',
    pass: crackX01.kind === 'crack' && crackX01.contradiction.contradictionId === 'X01',
    detail: `kind=${crackX01.kind}`,
  });

  // 3. Gating rule: presenting C05 & C04 BEFORE hearing S11 must NOT crack X02
  const gatedX02a = evaluatePresentEvidence('kabir', 'C05', ctx);
  const gatedX02b = evaluatePresentEvidence('kabir', 'C04', ctx);
  checks.push({
    name: 'Gating: C05+C04 before S11',
    pass:
      gatedX02a.kind === 'deflect' &&
      gatedX02b.kind === 'deflect' &&
      !ctx.contradictionsFound.has('X02'),
    detail: `kinds=${gatedX02a.kind}/${gatedX02b.kind}, cracked=${ctx.contradictionsFound.has('X02')}`,
  });

  // 4. Hear S11 -> C05 gives NEEDS CORROBORATING CLUE -> C04 completes X02 crack
  askSuspectTopic('kabir', 'lab_door', ctx);
  const partialX02 = evaluatePresentEvidence('kabir', 'C05', ctx);
  const crackX02 = evaluatePresentEvidence('kabir', 'C04', ctx);
  checks.push({
    name: 'X02: S11 + C05 (partial) + C04 (crack)',
    pass:
      partialX02.kind === 'partial' &&
      partialX02.badge === 'NEEDS CORROBORATING CLUE' &&
      crackX02.kind === 'crack' &&
      crackX02.contradiction.contradictionId === 'X02',
    detail: `partial=${partialX02.kind}, second=${crackX02.kind}`,
  });

  // 5. Gating rule for X03 before S12, then S12 + C07 + C08 -> X03 crack
  const gatedX03 = evaluatePresentEvidence('kabir', 'C07', ctx);
  askSuspectTopic('kabir', 'rival_team', ctx);
  const partialX03 = evaluatePresentEvidence('kabir', 'C07', ctx);
  const crackX03 = evaluatePresentEvidence('kabir', 'C08', ctx);
  checks.push({
    name: 'X03: gating + S12 + C07 (partial) + C08 (crack)',
    pass:
      gatedX03.kind === 'deflect' &&
      partialX03.kind === 'partial' &&
      crackX03.kind === 'crack' &&
      crackX03.contradiction.contradictionId === 'X03' &&
      ctx.contradictionsFound.size === 3,
    detail: `gated=${gatedX03.kind}, partial=${partialX03.kind}, crack=${crackX03.kind}, total=${ctx.contradictionsFound.size}/3`,
  });

  const passed = checks.every((c) => c.pass);
  console.info('[INTERROGATION SELF-TEST]', passed ? 'PASSED' : 'FAILED', checks);
  return { passed, checks };
}
