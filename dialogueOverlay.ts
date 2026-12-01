import {
  CLUE_BY_ID,
  PALETTE,
  STATEMENTS_BY_SUSPECT,
  SUSPECT_BY_ID,
} from '../data/index.ts';
import { audioEngine } from '../audio/audioEngine.ts';
import { gameState, type GameSnapshot } from '../state/gameState.ts';
import type { PlayerController } from '../player/playerController.ts';

const TOPICS: Array<{ key: 'afternoon' | 'lab_door' | 'rival_team'; label: string }> = [
  { key: 'afternoon', label: 'The afternoon' },
  { key: 'lab_door', label: 'The lab door' },
  { key: 'rival_team', label: 'The rival team' },
];

export interface DialogueOverlayRefs {
  bodyEl: HTMLParagraphElement;
  cardEl: HTMLDivElement;
}

export function renderDialogueOverlay(
  host: HTMLElement,
  snap: GameSnapshot,
  player: PlayerController,
  onCompleteTyping: () => void,
): DialogueOverlayRefs | null {
  const suspectId = snap.activeSuspectId;
  const suspect = suspectId ? SUSPECT_BY_ID[suspectId] : null;
  if (!suspect || !suspectId) return null;

  const wrap = document.createElement('div');
  wrap.style.position = 'absolute';
  wrap.style.inset = '0';
  wrap.style.display = 'flex';
  wrap.style.alignItems = 'flex-end';
  wrap.style.justifyContent = 'center';
  wrap.style.padding = '24px 20px';
  wrap.style.backgroundColor = 'rgba(11, 15, 26, 0.52)';
  wrap.style.pointerEvents = 'auto';

  const card = document.createElement('div');
  card.className = 'game-panel';
  card.style.width = '100%';
  card.style.maxWidth = '820px';
  card.style.padding = '24px 26px';
  card.style.borderColor = snap.dialogueAmber ? PALETTE.amber : PALETTE.border;

  // Header row: Suspect Name + Role + Leave button
  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.flexWrap = 'wrap';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'flex-start';
  header.style.gap = '12px';
  header.style.marginBottom = '12px';

  const speakerBox = document.createElement('div');
  const nameEl = document.createElement('h2');
  nameEl.className = 'ui-text-large';
  nameEl.style.margin = '0 0 2px 0';
  nameEl.style.color = PALETTE.textPrimary;
  nameEl.style.fontWeight = '700';
  nameEl.textContent = suspect.name;

  const roleEl = document.createElement('p');
  roleEl.className = 'ui-text-small';
  roleEl.style.margin = '0';
  roleEl.style.color = PALETTE.clueOutline;
  roleEl.textContent = suspect.role;
  speakerBox.append(nameEl, roleEl);

  const leaveBtn = document.createElement('button');
  leaveBtn.type = 'button';
  leaveBtn.className = 'ui-text-small game-btn';
  leaveBtn.style.padding = '8px 14px';
  leaveBtn.style.minHeight = '38px';
  leaveBtn.textContent = 'Leave [Esc]';
  leaveBtn.addEventListener('click', () => {
    player.requestAudioAndPointerLock();
    audioEngine.playClick();
    gameState.setMode('playing');
  });

  header.append(speakerBox, leaveBtn);
  card.appendChild(header);

  if (snap.dialogueBadge) {
    const badge = document.createElement('p');
    badge.className = 'ui-text-small';
    badge.style.margin = '0 0 8px 0';
    badge.style.fontWeight = '700';
    badge.style.letterSpacing = '0.05em';
    badge.style.color = snap.dialogueAmber ? PALETTE.amber : PALETTE.clueOutline;
    badge.textContent = snap.dialogueBadge;
    card.appendChild(badge);
  }

  // Dialogue text box
  const bodyEl = document.createElement('p');
  bodyEl.className = 'ui-text-body';
  bodyEl.style.margin = '0 0 18px 0';
  bodyEl.style.minHeight = '76px';
  bodyEl.style.padding = '14px 16px';
  bodyEl.style.backgroundColor = PALETTE.panelAlt;
  bodyEl.style.border = `1px solid ${snap.dialogueAmber ? PALETTE.amber : PALETTE.border}`;
  bodyEl.style.color = snap.dialogueAmber ? PALETTE.amber : PALETTE.textPrimary;
  bodyEl.style.whiteSpace = 'pre-line';
  bodyEl.style.cursor = 'pointer';
  bodyEl.textContent = snap.dialogueFullText.slice(0, snap.dialogueTypedChars);
  bodyEl.addEventListener('click', () => {
    if (!gameState.snapshot.dialogueTypingComplete) {
      onCompleteTyping();
    }
  });
  card.appendChild(bodyEl);

  // Evidence grid when "Present Evidence" is expanded
  if (snap.dialogueShowEvidenceGrid) {
    const evWrap = document.createElement('div');
    evWrap.style.marginBottom = '16px';
    evWrap.style.padding = '14px';
    evWrap.style.backgroundColor = PALETTE.panelAlt;
    evWrap.style.border = `1px solid ${PALETTE.clueOutline}`;

    const evHead = document.createElement('div');
    evHead.style.display = 'flex';
    evHead.style.justifyContent = 'space-between';
    evHead.style.alignItems = 'center';
    evHead.style.marginBottom = '10px';

    const evTitle = document.createElement('span');
    evTitle.className = 'ui-text-small';
    evTitle.style.color = PALETTE.clueOutline;
    evTitle.style.fontWeight = '700';
    evTitle.textContent = 'Select Discovered Evidence to Present';

    const cancelEv = document.createElement('button');
    cancelEv.type = 'button';
    cancelEv.className = 'ui-text-small game-btn';
    cancelEv.style.padding = '6px 12px';
    cancelEv.style.minHeight = '32px';
    cancelEv.textContent = 'Back';
    cancelEv.addEventListener('click', () => {
      audioEngine.playClick();
      gameState.toggleDialogueEvidenceGrid(false);
    });
    evHead.append(evTitle, cancelEv);
    evWrap.appendChild(evHead);

    const clueIds = Array.from(snap.discoveredClues).sort();
    if (clueIds.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'ui-text-small';
      empty.style.margin = '0';
      empty.style.color = PALETTE.textSecondary;
      empty.textContent = 'No clues logged yet. Search the Robotics Wing first.';
      evWrap.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(210px, 1fr))';
      grid.style.gap = '8px';
      grid.style.maxHeight = '180px';
      grid.style.overflowY = 'auto';

      for (const cid of clueIds) {
        const clue = CLUE_BY_ID[cid];
        if (!clue) continue;
        const cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.className = 'ui-text-small game-btn';
        cBtn.style.textAlign = 'left';
        cBtn.style.padding = '9px 12px';
        cBtn.style.minHeight = '38px';
        cBtn.style.whiteSpace = 'normal';
        cBtn.textContent = `${cid} · ${clue.shortLabel}`;
        cBtn.addEventListener('click', () => {
          gameState.presentEvidenceInDialogue(cid);
        });
        grid.appendChild(cBtn);
      }
      evWrap.appendChild(grid);
    }
    card.appendChild(evWrap);
  }

  // Action buttons row: 3 topics + Present Evidence + Accuse Suspect
  const btnGrid = document.createElement('div');
  btnGrid.style.display = 'flex';
  btnGrid.style.flexWrap = 'wrap';
  btnGrid.style.gap = '8px';

  let firstTopicBtn: HTMLButtonElement | null = null;
  for (const topic of TOPICS) {
    const stmt = STATEMENTS_BY_SUSPECT[suspectId]?.[topic.key];
    const heard = stmt ? snap.heardStatements.has(stmt.statementId) : false;
    const cracked = Boolean(
      stmt?.contradictionId && snap.contradictionsFound.has(stmt.contradictionId),
    );

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ui-text-small game-btn';
    btn.style.padding = '10px 14px';
    btn.style.minHeight = '40px';
    btn.style.display = 'inline-flex';
    btn.style.alignItems = 'center';
    btn.style.gap = '6px';
    if (cracked) {
      btn.style.borderColor = PALETTE.amber;
    }

    const labelSpan = document.createElement('span');
    labelSpan.textContent = topic.label;
    btn.appendChild(labelSpan);

    if (stmt && heard) {
      const idSpan = document.createElement('span');
      idSpan.style.color = PALETTE.clueOutline;
      idSpan.textContent = `(${stmt.statementId})`;
      btn.appendChild(idSpan);
    }
    if (cracked) {
      const foundSpan = document.createElement('span');
      foundSpan.style.color = PALETTE.amber;
      foundSpan.style.fontWeight = '700';
      foundSpan.textContent = '[FOUND]';
      btn.appendChild(foundSpan);
    }

    btn.addEventListener('click', () => {
      audioEngine.playClick();
      gameState.askTopicInDialogue(topic.key);
    });
    if (!firstTopicBtn) firstTopicBtn = btn;
    btnGrid.appendChild(btn);
  }

  const presentBtn = document.createElement('button');
  presentBtn.type = 'button';
  presentBtn.className = 'ui-text-small game-btn game-btn-primary';
  presentBtn.style.padding = '10px 14px';
  presentBtn.style.minHeight = '40px';
  presentBtn.textContent = snap.dialogueShowEvidenceGrid ? 'Hide Evidence' : 'Present Evidence';
  presentBtn.addEventListener('click', () => {
    audioEngine.playClick();
    gameState.toggleDialogueEvidenceGrid();
  });

  const accuseBtn = document.createElement('button');
  accuseBtn.type = 'button';
  accuseBtn.className = 'ui-text-small game-btn';
  accuseBtn.style.padding = '10px 14px';
  accuseBtn.style.minHeight = '40px';
  accuseBtn.style.borderColor =
    snap.contradictionsFound.size >= 3 ? PALETTE.clueOutline : PALETTE.border;
  accuseBtn.textContent = 'Accuse Suspect';
  accuseBtn.addEventListener('click', () => {
    gameState.attemptAccuseSuspect();
  });

  btnGrid.append(presentBtn, accuseBtn);
  card.appendChild(btnGrid);

  wrap.appendChild(card);
  host.appendChild(wrap);
  requestAnimationFrame(() => firstTopicBtn?.focus());

  return { bodyEl, cardEl: card };
}
