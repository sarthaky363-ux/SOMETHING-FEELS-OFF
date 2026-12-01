import {
  GAME_CONSTANTS,
  PALETTE,
  STORY,
  SUSPECT_BY_ID,
} from '../data/index.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { formatGameClock, gameState, type GameSnapshot } from '../state/gameState.ts';
import { evaluateCaseRank } from '../state/interrogation.ts';
import type { PlayerController } from '../player/playerController.ts';

export interface CctvCanvasRefs {
  canvas: HTMLCanvasElement;
  timeLabel: HTMLElement;
  statusLine: HTMLElement;
  freezeBadge: HTMLElement;
  bagBadge: HTMLElement;
  c13Badge: HTMLElement;
  slider: HTMLInputElement;
  playBtn: HTMLButtonElement;
}

export function drawCctvFrame(refs: CctvCanvasRefs, snap: GameSnapshot): void {
  const min = snap.cctvMinute;
  const ctx = refs.canvas.getContext('2d');
  const w = refs.canvas.width;
  const h = refs.canvas.height;
  const clockStr = formatGameClock(min);
  const [f0, f1] = GAME_CONSTANTS.cctv.freezeGap;
  const [r0, r1] = GAME_CONSTANTS.cctv.rao;
  const [b0, b1] = GAME_CONSTANTS.cctv.bagFigure;
  const [d0, d1] = GAME_CONSTANTS.cctv.dsouzaFigure;

  const isFreeze = min >= f0 && min <= f1;
  const isRao = min >= r0 && min <= r1;
  const isBag = min >= b0 && min <= b1;
  const isDsouza = min >= d0 && min <= d1;

  if (ctx) {
    // Dark CCTV corridor feed
    ctx.fillStyle = '#0D1420';
    ctx.fillRect(0, 0, w, h);

    // Corridor perspective lines
    ctx.strokeStyle = '#24334F';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(40, 34, w - 80, h - 68);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(130, h - 75);
    ctx.lineTo(w - 130, h - 75);
    ctx.lineTo(w, h);
    ctx.stroke();

    // Locker bank & lab door outlines
    ctx.fillStyle = '#172033';
    ctx.fillRect(145, 58, 120, 122);
    ctx.fillRect(w - 220, 62, 76, 118);

    // Figures
    if (isRao) {
      const k = (min - r0) / Math.max(0.1, r1 - r0);
      const fx = 120 + k * 250;
      ctx.fillStyle = '#9BAAC4';
      ctx.fillRect(fx - 12, 110, 24, 62);
      ctx.beginPath();
      ctx.arc(fx, 98, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (isFreeze) {
      // Static band across frozen feed
      for (let sy = 40; sy < h - 30; sy += 6) {
        ctx.fillStyle = sy % 12 === 0 ? 'rgba(116, 185, 216, 0.24)' : 'rgba(230, 236, 245, 0.12)';
        ctx.fillRect(20, sy + ((min * 29) % 5), w - 40, 3);
      }
      ctx.fillStyle = 'rgba(17, 24, 39, 0.84)';
      ctx.fillRect(w / 2 - 110, h / 2 - 22, 220, 44);
      ctx.strokeStyle = PALETTE.clueOutline;
      ctx.strokeRect(w / 2 - 110, h / 2 - 22, 220, 44);
      ctx.fillStyle = PALETTE.textPrimary;
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FEED FROZEN', w / 2, h / 2 + 6);
    } else if (isBag) {
      // Blurred figure carrying a bag
      const k = (min - b0) / Math.max(0.1, b1 - b0);
      const fx = 190 + k * 140;
      ctx.fillStyle = 'rgba(155, 170, 196, 0.55)';
      ctx.fillRect(fx - 16, 104, 32, 68);
      ctx.fillRect(fx + 14, 128, 16, 24); // bag silhouette
      ctx.beginPath();
      ctx.arc(fx, 92, 11, 0, Math.PI * 2);
      ctx.fill();
    } else if (isDsouza) {
      const k = (min - d0) / Math.max(0.1, d1 - d0);
      const fx = 340 - k * 110;
      ctx.fillStyle = '#B9C3D0';
      ctx.fillRect(fx - 12, 108, 24, 64);
      ctx.beginPath();
      ctx.arc(fx, 96, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    // Overlay HUD timestamp (keeps ticking even when feed is frozen!)
    ctx.fillStyle = 'rgba(11, 15, 26, 0.78)';
    ctx.fillRect(14, 12, 192, 26);
    ctx.fillRect(w - 126, 12, 112, 26);
    ctx.fillStyle = PALETTE.clueOutline;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CAM-02 · NORTH CORRIDOR', 22, 29);
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.textAlign = 'right';
    ctx.fillText(clockStr, w - 22, 29);
  }

  refs.timeLabel.textContent = clockStr;
  refs.slider.value = String(min);
  refs.playBtn.textContent = snap.cctvPlaying ? 'Pause [Space]' : 'Play [Space]';

  if (isFreeze) {
    refs.statusLine.textContent =
      '3:41–3:52 · FEED FROZEN — video loop stalled while wall timestamp kept ticking.';
  } else if (isBag) {
    refs.statusLine.textContent =
      '4:08 · Blurred figure carrying a bag moving west — build matches Kabir only vaguely.';
  } else if (isRao) {
    refs.statusLine.textContent =
      '3:30–3:38 · Mr. Rao silhouette walking east toward the Staff Room.';
  } else if (isDsouza) {
    refs.statusLine.textContent =
      '4:10 · Ms. D\'Souza crossing corridor toward Robotics Lab with cleanup cart.';
  } else {
    refs.statusLine.textContent = `${clockStr} · Corridor quiet. Scrub or play to review anomalies.`;
  }

  refs.freezeBadge.textContent = `3:41–3:52 Freeze: ${snap.cctvSeenFreeze ? 'Observed' : 'Unseen'}`;
  refs.freezeBadge.style.color = snap.cctvSeenFreeze ? PALETTE.clueOutline : PALETTE.textDim;
  refs.bagBadge.textContent = `4:08 Bag Figure: ${snap.cctvSeenBag ? 'Observed' : 'Unseen'}`;
  refs.bagBadge.style.color = snap.cctvSeenBag ? PALETTE.clueOutline : PALETTE.textDim;
  refs.c13Badge.textContent = snap.discoveredClues.has('C13')
    ? 'C13 LOGGED TO NOTEBOOK [TAB] — Supporting evidence (not standalone proof).'
    : 'Observe both the 3:41–3:52 freeze and 4:08 figure to log C13.';
  refs.c13Badge.style.color = snap.discoveredClues.has('C13')
    ? PALETTE.clueOutline
    : PALETTE.textSecondary;
}

export function renderCctvOverlay(
  host: HTMLElement,
  snap: GameSnapshot,
  player: PlayerController,
): CctvCanvasRefs {
  const wrap = createBackdrop('rgba(11, 15, 26, 0.86)');
  const card = createCard('760px');

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.gap = '12px';
  header.style.marginBottom = '14px';

  const title = document.createElement('h2');
  title.className = 'ui-text-large';
  title.style.margin = '0';
  title.style.color = PALETTE.textPrimary;
  title.style.fontWeight = '700';
  title.textContent = 'Corridor CCTV Archive (CAM-02)';

  const closeBtn = createBtn('Close [Esc]', () => {
    player.requestAudioAndPointerLock();
    audioEngine.playClick();
    gameState.setMode('playing');
  });
  header.append(title, closeBtn);

  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 240;
  canvas.style.width = '100%';
  canvas.style.height = 'auto';
  canvas.style.display = 'block';
  canvas.style.border = `1px solid ${PALETTE.border}`;
  canvas.style.marginBottom = '14px';

  const statusLine = document.createElement('p');
  statusLine.className = 'ui-text-body';
  statusLine.style.margin = '0 0 12px 0';
  statusLine.style.color = PALETTE.textPrimary;

  // Scrub bar + time readout
  const scrubRow = document.createElement('div');
  scrubRow.style.display = 'flex';
  scrubRow.style.alignItems = 'center';
  scrubRow.style.gap = '12px';
  scrubRow.style.marginBottom = '14px';

  const startLbl = document.createElement('span');
  startLbl.className = 'ui-text-small tabular-nums';
  startLbl.style.color = PALETTE.textSecondary;
  startLbl.textContent = '3:30 PM';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = String(GAME_CONSTANTS.cctv.rangeMinutes[0]);
  slider.max = String(GAME_CONSTANTS.cctv.rangeMinutes[1]);
  slider.step = '0.25';
  slider.value = String(snap.cctvMinute);
  slider.style.flex = '1';
  slider.style.accentColor = PALETTE.clueOutline;
  slider.setAttribute('aria-label', 'CCTV timeline scrubber');
  slider.addEventListener('input', () => {
    audioEngine.playCctvScrub();
    gameState.setCctvMinute(Number(slider.value));
  });

  const timeLabel = document.createElement('span');
  timeLabel.className = 'ui-text-small tabular-nums';
  timeLabel.style.color = PALETTE.clueOutline;
  timeLabel.style.fontWeight = '700';
  timeLabel.style.minWidth = '72px';
  timeLabel.style.textAlign = 'right';

  scrubRow.append(startLbl, slider, timeLabel);

  // Playback buttons
  const ctrlRow = document.createElement('div');
  ctrlRow.style.display = 'flex';
  ctrlRow.style.flexWrap = 'wrap';
  ctrlRow.style.gap = '8px';
  ctrlRow.style.marginBottom = '14px';

  const backBtn = createBtn('← -30s [Left]', () => {
    audioEngine.playCctvScrub();
    gameState.setCctvMinute(gameState.snapshot.cctvMinute - 0.5);
  });
  const playBtn = createBtn(
    snap.cctvPlaying ? 'Pause [Space]' : 'Play [Space]',
    () => {
      audioEngine.playClick();
      gameState.toggleCctvPlay();
    },
    true,
  );
  const fwdBtn = createBtn('+30s [Right] →', () => {
    audioEngine.playCctvScrub();
    gameState.setCctvMinute(gameState.snapshot.cctvMinute + 0.5);
  });
  ctrlRow.append(backBtn, playBtn, fwdBtn);

  // Checkpoints + C13 status
  const metaRow = document.createElement('div');
  metaRow.style.display = 'flex';
  metaRow.style.flexWrap = 'wrap';
  metaRow.style.gap = '16px';
  metaRow.style.marginBottom = '8px';

  const freezeBadge = document.createElement('span');
  freezeBadge.className = 'ui-text-small';
  const bagBadge = document.createElement('span');
  bagBadge.className = 'ui-text-small';
  metaRow.append(freezeBadge, bagBadge);

  const c13Badge = document.createElement('p');
  c13Badge.className = 'ui-text-small';
  c13Badge.style.margin = '0';
  c13Badge.style.fontWeight = '600';

  card.append(header, canvas, statusLine, scrubRow, ctrlRow, metaRow, c13Badge);
  wrap.appendChild(card);
  host.appendChild(wrap);

  const refs: CctvCanvasRefs = {
    canvas,
    timeLabel,
    statusLine,
    freezeBadge,
    bagBadge,
    c13Badge,
    slider,
    playBtn,
  };
  drawCctvFrame(refs, snap);
  requestAnimationFrame(() => slider.focus());
  return refs;
}

export function renderTimelineOverlay(
  host: HTMLElement,
  snap: GameSnapshot,
  player: PlayerController,
): void {
  const wrap = createBackdrop('rgba(11, 15, 26, 0.88)');
  const card = createCard('780px');

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.flexWrap = 'wrap';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.gap = '12px';
  header.style.marginBottom = '8px';

  const accusedName = snap.accusedSuspectId
    ? SUSPECT_BY_ID[snap.accusedSuspectId]?.name ?? snap.accusedSuspectId
    : 'Suspect';

  const title = document.createElement('h2');
  title.className = 'ui-text-large';
  title.style.margin = '0';
  title.style.color = PALETTE.textPrimary;
  title.style.fontWeight = '700';
  title.textContent = `Timeline Reconstruction · Accusing ${accusedName}`;

  const closeBtn = createBtn('Back [Esc]', () => {
    player.requestAudioAndPointerLock();
    audioEngine.playClick();
    gameState.setMode('playing');
  });
  header.append(title, closeBtn);

  const sub = document.createElement('p');
  sub.className = 'ui-text-small';
  sub.style.margin = '0 0 14px 0';
  sub.style.color = PALETTE.textSecondary;
  sub.textContent =
    'Arrange the 8 afternoon events from 3:15 PM (top) to 4:15 PM (bottom) using drag or arrow buttons, then Confirm.';

  const list = document.createElement('div');
  list.style.display = 'grid';
  list.style.gap = '8px';
  list.style.maxHeight = '52vh';
  list.style.overflowY = 'auto';
  list.style.marginBottom = '16px';

  let dragFromIdx = -1;

  snap.timelineOrder.forEach((eventId, idx) => {
    const ev = STORY.TIMELINE_EVENTS.find((e) => e.eventId === eventId);
    if (!ev) return;

    const verifiedClues = ev.supportingClues.filter((c) => snap.discoveredClues.has(c));
    const verifiedStmts = ev.supportingStatements.filter((s) => snap.heardStatements.has(s));
    const allSources = [...verifiedClues, ...verifiedStmts];
    const isVerified = allSources.length > 0;
    const slotStatus = snap.timelineSlotStatus[idx];

    const row = document.createElement('div');
    row.draggable = true;
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.gap = '12px';
    row.style.padding = '10px 14px';
    row.style.backgroundColor = PALETTE.panelAlt;
    row.style.border = `1px solid ${
      slotStatus === 'OK'
        ? PALETTE.clueOutline
        : slotStatus === 'OFF'
          ? PALETTE.danger
          : PALETTE.border
    }`;
    row.style.cursor = 'grab';

    row.addEventListener('dragstart', (e) => {
      dragFromIdx = idx;
      e.dataTransfer?.setData('text/plain', String(idx));
    });
    row.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      if (dragFromIdx >= 0 && dragFromIdx !== idx) {
        gameState.moveTimelineCard(dragFromIdx, idx);
      }
      dragFromIdx = -1;
    });

    const left = document.createElement('div');
    left.style.display = 'grid';
    left.style.gap = '2px';
    left.style.flex = '1';

    const tagLine = document.createElement('span');
    tagLine.className = 'ui-text-small';
    tagLine.style.color = isVerified ? PALETTE.clueOutline : PALETTE.textDim;
    tagLine.style.fontWeight = '600';
    tagLine.textContent = isVerified
      ? `${ev.eventId} · [${allSources.join('/')}]`
      : `${ev.eventId} · [Unverified]`;

    const summary = document.createElement('span');
    summary.className = 'ui-text-body';
    summary.style.color = PALETTE.textPrimary;
    summary.textContent = isVerified ? ev.cardSummary : ev.unverifiedSummary;

    left.append(tagLine, summary);

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.alignItems = 'center';
    right.style.gap = '6px';

    if (slotStatus) {
      const badge = document.createElement('span');
      badge.className = 'ui-text-small';
      badge.style.fontWeight = '700';
      badge.style.minWidth = '36px';
      badge.style.textAlign = 'center';
      badge.style.color = slotStatus === 'OK' ? PALETTE.clueOutline : PALETTE.danger;
      badge.textContent = slotStatus;
      right.appendChild(badge);
    }

    const upBtn = createSmallBtn('↑', () => gameState.moveTimelineCard(idx, idx - 1));
    upBtn.disabled = idx === 0;
    upBtn.setAttribute('aria-label', `Move ${ev.eventId} up`);

    const downBtn = createSmallBtn('↓', () => gameState.moveTimelineCard(idx, idx + 1));
    downBtn.disabled = idx === snap.timelineOrder.length - 1;
    downBtn.setAttribute('aria-label', `Move ${ev.eventId} down`);

    right.append(upBtn, downBtn);
    row.append(left, right);
    list.appendChild(row);
  });

  if (snap.timelineMessage) {
    const msg = document.createElement('p');
    msg.className = 'ui-text-body';
    msg.style.margin = '0 0 14px 0';
    msg.style.padding = '12px 14px';
    msg.style.backgroundColor = PALETTE.panelAlt;
    msg.style.border = `1px solid ${snap.accusationVerified ? PALETTE.clueOutline : PALETTE.danger}`;
    msg.style.color = snap.accusationVerified ? PALETTE.clueOutline : PALETTE.textPrimary;
    msg.textContent = snap.timelineMessage;
    card.append(header, sub, list, msg);
  } else {
    card.append(header, sub, list);
  }

  const footer = document.createElement('div');
  footer.style.display = 'flex';
  footer.style.justifyContent = 'flex-end';
  footer.style.gap = '10px';

  if (snap.accusationVerified) {
    const goLockerBtn = createBtn(
      'Go to Locker 14',
      () => {
        player.requestAudioAndPointerLock();
        audioEngine.playClick();
        gameState.setMode('playing');
      },
      true,
    );
    footer.appendChild(goLockerBtn);
    requestAnimationFrame(() => goLockerBtn.focus());
  } else {
    const confirmBtn = createBtn(
      'Confirm Timeline',
      () => gameState.confirmTimeline(),
      true,
    );
    footer.appendChild(confirmBtn);
    requestAnimationFrame(() => confirmBtn.focus());
  }

  card.appendChild(footer);
  wrap.appendChild(card);
  host.appendChild(wrap);
}

export function renderKeypadOverlay(
  host: HTMLElement,
  snap: GameSnapshot,
  player: PlayerController,
): void {
  const wrap = createBackdrop('rgba(11, 15, 26, 0.86)');
  const card = createCard('420px');
  card.style.textAlign = 'center';

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.marginBottom = '16px';

  const title = document.createElement('h2');
  title.className = 'ui-text-large';
  title.style.margin = '0';
  title.style.color = PALETTE.textPrimary;
  title.style.fontWeight = '700';
  title.textContent = 'Locker 14 Keypad';

  const closeBtn = createSmallBtn('Close [Esc]', () => {
    player.requestAudioAndPointerLock();
    audioEngine.playClick();
    gameState.setMode('playing');
  });
  header.append(title, closeBtn);

  const display = document.createElement('div');
  display.className = 'ui-text-large tabular-nums';
  display.style.padding = '14px';
  display.style.marginBottom = '12px';
  display.style.backgroundColor = PALETTE.panelAlt;
  display.style.border = `1px solid ${PALETTE.clueOutline}`;
  display.style.letterSpacing = '0.35em';
  display.style.color = PALETTE.clueOutline;
  const padded = snap.keypadInput.padEnd(4, '_').split('').join(' ');
  display.textContent = padded;

  const msg = document.createElement('p');
  msg.className = 'ui-text-small';
  msg.style.margin = '0 0 16px 0';
  msg.style.minHeight = '38px';
  msg.style.color = snap.keypadHintShown ? PALETTE.clueOutline : PALETTE.textSecondary;
  msg.textContent = snap.keypadMessage ?? 'Enter 4-digit code or use keyboard digits.';

  const pad = document.createElement('div');
  pad.style.display = 'grid';
  pad.style.gridTemplateColumns = 'repeat(3, 1fr)';
  pad.style.gap = '10px';

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Enter'];
  let firstKey: HTMLButtonElement | null = null;
  for (const k of keys) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = k === 'Enter' ? 'game-btn game-btn-primary' : 'game-btn';
    b.style.padding = '12px 8px';
    b.textContent = k;
    b.addEventListener('click', () => {
      if (k === 'Clear') gameState.clearKeypad();
      else if (k === 'Enter') gameState.submitKeypad();
      else gameState.pressKeypadDigit(k);
    });
    if (!firstKey) firstKey = b;
    pad.appendChild(b);
  }

  card.append(header, display, msg, pad);
  wrap.appendChild(card);
  host.appendChild(wrap);
  requestAnimationFrame(() => firstKey?.focus());
}

export interface EpilogueRefs {
  bodyEl: HTMLParagraphElement;
  nextBtn: HTMLButtonElement;
}

export function renderEpilogueOverlay(
  host: HTMLElement,
  snap: GameSnapshot,
  onCompleteTyping: () => void,
): EpilogueRefs {
  const cardData = STORY.EPILOGUES[snap.epilogueIndex] ?? STORY.EPILOGUES[0];
  const isLast = snap.epilogueIndex + 1 >= STORY.EPILOGUES.length;

  const wrap = createBackdrop('rgba(11, 15, 26, 0.86)');
  const card = createCard('660px');

  const kicker = document.createElement('p');
  kicker.className = 'ui-text-small';
  kicker.style.margin = '0 0 8px 0';
  kicker.style.color = PALETTE.clueOutline;
  kicker.style.fontWeight = '700';
  kicker.textContent = `EPILOGUE ${snap.epilogueIndex + 1} / ${STORY.EPILOGUES.length}`;

  const title = document.createElement('h2');
  title.className = 'ui-text-large';
  title.style.margin = '0 0 18px 0';
  title.style.color = PALETTE.textPrimary;
  title.style.fontWeight = '700';
  title.textContent = cardData.heading;

  const bodyEl = document.createElement('p');
  bodyEl.className = 'ui-text-body';
  bodyEl.style.margin = '0 0 24px 0';
  bodyEl.style.minHeight = '104px';
  bodyEl.style.color = PALETTE.textPrimary;
  bodyEl.style.whiteSpace = 'pre-line';
  bodyEl.style.cursor = 'pointer';
  bodyEl.textContent = cardData.body.slice(0, snap.epilogueTypedChars);
  bodyEl.addEventListener('click', () => {
    if (!gameState.snapshot.epilogueTypingComplete) onCompleteTyping();
  });

  const footer = document.createElement('div');
  footer.style.display = 'flex';
  footer.style.justifyContent = 'space-between';
  footer.style.alignItems = 'center';
  footer.style.gap = '12px';

  const hint = document.createElement('span');
  hint.className = 'ui-text-small';
  hint.style.color = PALETTE.textSecondary;
  hint.textContent = 'Press Space or click to continue';

  const nextBtn = createBtn(
    snap.epilogueTypingComplete ? (isLast ? 'View Case Rank' : 'Next Card') : 'Skip Typing',
    () => {
      if (!gameState.snapshot.epilogueTypingComplete) {
        onCompleteTyping();
      } else {
        audioEngine.playClick();
        gameState.advanceEpilogue();
      }
    },
    true,
  );

  footer.append(hint, nextBtn);
  card.append(kicker, title, bodyEl, footer);
  wrap.appendChild(card);
  host.appendChild(wrap);
  requestAnimationFrame(() => nextBtn.focus());

  return { bodyEl, nextBtn };
}

export function renderRankOverlay(host: HTMLElement, snap: GameSnapshot, player: PlayerController): void {
  const evalRes = evaluateCaseRank({
    cluesCount: snap.discoveredClues.size,
    contradictionsCount: snap.contradictionsFound.size,
    timelineAttempts: snap.timelineAttempts,
    keypadAttempts: snap.keypadAttempts,
    timeUp: snap.timeUp,
  });

  const wrap = createBackdrop('rgba(11, 15, 26, 0.90)');
  const card = createCard('580px');

  const kicker = document.createElement('p');
  kicker.className = 'ui-text-small';
  kicker.style.margin = '0 0 8px 0';
  kicker.style.color = PALETTE.clueOutline;
  kicker.style.fontWeight = '700';
  kicker.textContent = 'CASE CLOSED // MERIDIAN INSTITUTE';

  const title = document.createElement('h1');
  title.className = 'ui-text-large';
  title.style.margin = '0 0 20px 0';
  title.style.color = PALETTE.textPrimary;
  title.style.fontWeight = '700';
  title.textContent = evalRes.label;

  const statsGrid = document.createElement('div');
  statsGrid.style.display = 'grid';
  statsGrid.style.gap = '10px';
  statsGrid.style.padding = '16px';
  statsGrid.style.marginBottom = '24px';
  statsGrid.style.backgroundColor = PALETTE.panelAlt;
  statsGrid.style.border = `1px solid ${PALETTE.border}`;

  const rows: Array<[string, string, boolean?]> = [
    ['Final Score', String(evalRes.score)],
    ['Clues Discovered', `${snap.discoveredClues.size} / ${STORY.CLUES.length}`],
    ['Contradictions Broken', `${snap.contradictionsFound.size} / ${STORY.CONTRADICTIONS.length}`, snap.contradictionsFound.size > 0],
    ['Gut-Check Anomalies', `${snap.anomaliesFound.size} / ${STORY.ANOMALIES.length}`],
    ['Timeline / Keypad Penalties', String(snap.timelineAttempts + snap.keypadAttempts)],
    ['Closing Time', snap.deadlineEnabled ? formatGameClock(snap.gameMinute) : 'No Deadline'],
  ];

  for (const [k, v, isAmber] of rows) {
    const r = document.createElement('div');
    r.style.display = 'flex';
    r.style.justifyContent = 'space-between';
    r.style.borderBottom = `1px solid ${PALETTE.border}`;
    r.style.paddingBottom = '6px';

    const kl = document.createElement('span');
    kl.className = 'ui-text-small';
    kl.style.color = PALETTE.textSecondary;
    kl.textContent = k;

    const vl = document.createElement('span');
    vl.className = 'ui-text-body tabular-nums';
    vl.style.color = isAmber ? PALETTE.amber : PALETTE.textPrimary;
    vl.style.fontWeight = '700';
    vl.textContent = v;

    r.append(kl, vl);
    statsGrid.appendChild(r);
  }

  const btnRow = document.createElement('div');
  btnRow.style.display = 'flex';
  btnRow.style.flexWrap = 'wrap';
  btnRow.style.justifyContent = 'space-between';
  btnRow.style.gap = '12px';

  const titleBtn = createBtn('Return to Title', () => {
    audioEngine.playClick();
    player.resetPose();
    gameState.returnToTitle();
  });

  const retryBtn = createBtn(
    'Play Again',
    () => {
      audioEngine.playClick();
      player.resetPose();
      gameState.startCampaign();
    },
    true,
  );

  btnRow.append(titleBtn, retryBtn);
  card.append(kicker, title, statsGrid, btnRow);
  wrap.appendChild(card);
  host.appendChild(wrap);
  requestAnimationFrame(() => retryBtn.focus());
}

function createBackdrop(bg: string): HTMLDivElement {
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

function createCard(maxWidth: string): HTMLDivElement {
  const card = document.createElement('div');
  card.className = 'game-panel';
  card.style.width = '100%';
  card.style.maxWidth = maxWidth;
  card.style.padding = '26px';
  return card;
}

function createBtn(label: string, onClick: () => void, primary = false): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = primary ? 'game-btn game-btn-primary' : 'game-btn';
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

function createSmallBtn(label: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ui-text-small';
  btn.style.backgroundColor = PALETTE.button;
  btn.style.border = `1px solid ${PALETTE.border}`;
  btn.style.color = PALETTE.textPrimary;
  btn.style.padding = '8px 12px';
  btn.style.minHeight = '36px';
  btn.style.cursor = 'pointer';
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}
