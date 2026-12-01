import * as THREE from 'three';
import { PALETTE } from '../data/index.ts';

function makeScaledCanvas(
  pixelW: number,
  pixelH: number,
  logicalW: number,
  logicalH: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = pixelW;
  canvas.height = pixelH;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(pixelW / logicalW, pixelH / logicalH);
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(8, maxAniso);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  disposables.push(tex);
  return tex;
}

export function createTitleSlateTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 1024, 256, 256);
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle architectural panel gradient & corner grime (no per-pixel random noise)
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, 'rgba(230, 236, 245, 0.08)');
  grad.addColorStop(0.5, 'rgba(11, 15, 26, 0.02)');
  grad.addColorStop(1, 'rgba(11, 15, 26, 0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(42, 57, 84, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 240);
  ctx.strokeStyle = 'rgba(116, 185, 216, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(20, 20, 216, 216);

  return toTexture(c, maxAniso, disposables);
}

export function createTerrazzoTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
  rx = 6,
  ry = 2,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 1024, 256, 256);
  ctx.fillStyle = PALETTE.floor;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle terrazzo sheen & grime band near tile edges (deterministic, no random pixel noise)
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const tx = gx * 64;
      const ty = gy * 64;
      const g = ctx.createRadialGradient(tx + 32, ty + 32, 6, tx + 32, ty + 32, 46);
      g.addColorStop(0, 'rgba(230, 236, 245, 0.05)');
      g.addColorStop(1, 'rgba(15, 22, 34, 0.14)');
      ctx.fillStyle = g;
      ctx.fillRect(tx, ty, 64, 64);

      // Subtle deterministic mineral chips (small crisp aggregate, 0 noise)
      const chips = [
        [14, 18, 3],
        [44, 15, 2.5],
        [28, 38, 3],
        [50, 48, 2],
        [16, 52, 2.5],
      ];
      chips.forEach(([ox, oy, sz], idx) => {
        ctx.fillStyle =
          (gx + gy + idx) % 2 === 0 ? 'rgba(230, 236, 245, 0.14)' : 'rgba(32, 44, 64, 0.22)';
        ctx.fillRect(tx + ox, ty + oy, sz, sz);
      });
    }
  }

  // Crisp tile grout lines
  ctx.strokeStyle = 'rgba(20, 26, 38, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  return toTexture(c, maxAniso, disposables, rx, ry);
}

export function createWoodTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 1024, 256, 256);
  ctx.fillStyle = PALETTE.wood;
  ctx.fillRect(0, 0, 256, 256);

  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    ctx.fillStyle = p % 2 === 0 ? PALETTE.wood : PALETTE.woodDark;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(0, y, 256, 32);
    ctx.globalAlpha = 1;

    // Plank seam + subtle darker wear near ends
    ctx.fillStyle = 'rgba(20, 14, 10, 0.48)';
    ctx.fillRect(0, y, 256, 1.8);
    ctx.fillRect(((p * 73) % 180) + 28, y, 1.8, 32);

    // Smooth deterministic wood grain bands
    ctx.fillStyle = 'rgba(30, 20, 14, 0.12)';
    ctx.fillRect(0, y + 7, 256, 1.4);
    ctx.fillRect(0, y + 17, 256, 1.1);
    ctx.fillRect(0, y + 25, 256, 1.3);
  }
  return toTexture(c, maxAniso, disposables, 4, 4);
}

export function createConcreteTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 1024, 256, 256);
  ctx.fillStyle = '#535E6E';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle concrete slab seam + soft radial grime
  const grime = ctx.createRadialGradient(128, 128, 24, 128, 128, 175);
  grime.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
  grime.addColorStop(1, 'rgba(15, 22, 34, 0.22)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(24, 30, 42, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(0, 128);
  ctx.lineTo(256, 128);
  ctx.stroke();

  return toTexture(c, maxAniso, disposables, 2, 2);
}

export function createStaffTileTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 1024, 256, 256);
  ctx.fillStyle = '#5B6678';
  ctx.fillRect(0, 0, 256, 256);
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const shade = ((gx * 7 + gy * 13) % 5) * 4 - 8;
      ctx.fillStyle = `rgb(${95 + shade}, ${106 + shade}, ${124 + shade})`;
      ctx.fillRect(gx * 64 + 1, gy * 64 + 1, 62, 62);
    }
  }
  return toTexture(c, maxAniso, disposables, 4, 3);
}

export function createWallPlasterTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
  rx = 4,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 1024, 256, 256);
  ctx.fillStyle = PALETTE.wall;
  ctx.fillRect(0, 0, 256, 256);

  // Smooth upper plaster sheen (zero random noise)
  const topGrad = ctx.createLinearGradient(0, 0, 0, 210);
  topGrad.addColorStop(0, 'rgba(230, 236, 245, 0.06)');
  topGrad.addColorStop(1, 'rgba(18, 24, 36, 0.06)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, 256, 210);

  // Subtle baseboard grime gradient at bottom
  const grad = ctx.createLinearGradient(0, 208, 0, 256);
  grad.addColorStop(0, 'rgba(18, 24, 36, 0)');
  grad.addColorStop(0.75, 'rgba(18, 24, 36, 0.24)');
  grad.addColorStop(1, 'rgba(18, 24, 36, 0.50)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 208, 256, 48);

  // Crisp architectural dado/baseboard trim molding
  ctx.fillStyle = PALETTE.trim;
  ctx.fillRect(0, 244, 256, 12);

  return toTexture(c, maxAniso, disposables, rx, 1);
}

export function createLockerFaceTexture(
  lockerNum: number,
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 1024, 128, 384);
  ctx.fillStyle = '#3B485E';
  ctx.fillRect(0, 0, 128, 384);

  // Subtle vertical brushed-metal sheen
  const metalGrad = ctx.createLinearGradient(0, 0, 128, 0);
  metalGrad.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
  metalGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  metalGrad.addColorStop(1, 'rgba(11, 15, 26, 0.14)');
  ctx.fillStyle = metalGrad;
  ctx.fillRect(0, 0, 128, 384);

  // Recessed door edge
  ctx.strokeStyle = '#1E2738';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, 120, 376);

  // Louver vents near top & bottom
  ctx.fillStyle = '#182233';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(24, 44 + i * 10, 80, 4);
    ctx.fillRect(24, 316 + i * 10, 80, 4);
  }

  // Number plate
  ctx.fillStyle = '#172033';
  ctx.fillRect(42, 16, 44, 20);
  ctx.strokeStyle = PALETTE.border;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 16, 44, 20);
  ctx.fillStyle = PALETTE.textPrimary;
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(lockerNum).padStart(2, '0'), 64, 26);

  // Subtle deterministic scuffs
  ctx.fillStyle = 'rgba(11, 15, 26, 0.22)';
  if (lockerNum % 3 === 0) ctx.fillRect(22, 140, 28, 6);
  if (lockerNum % 4 === 1) ctx.fillRect(70, 240, 22, 5);

  // Team Orion / Team Helix stickers
  if (lockerNum === 4 || lockerNum === 8 || lockerNum === 16) {
    ctx.fillStyle = PALETTE.clueOutline;
    ctx.fillRect(26, 120, 74, 26);
    ctx.fillStyle = '#0B0F1A';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('TEAM ORION', 63, 133);
  } else if (lockerNum === 14 || lockerNum === 17) {
    ctx.fillStyle = '#584B78';
    ctx.fillRect(28, 210, 72, 24);
    ctx.fillStyle = PALETTE.textPrimary;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('TEAM HELIX', 64, 222);
  }

  // Handle latch
  ctx.fillStyle = PALETTE.metalLight;
  ctx.fillRect(102, 178, 8, 32);

  return toTexture(c, maxAniso, disposables);
}

export function createPosterTexture(
  heading: string,
  bodyLines: string[],
  accent: string,
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 256, 320);
  ctx.fillStyle = '#182236';
  ctx.fillRect(0, 0, 256, 320);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 256, 56);

  ctx.fillStyle = '#0B0F1A';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(heading, 128, 35);

  ctx.fillStyle = PALETTE.textPrimary;
  ctx.font = '15px sans-serif';
  bodyLines.forEach((line, i) => {
    ctx.fillText(line, 128, 108 + i * 32);
  });

  ctx.strokeStyle = PALETTE.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 312);

  return toTexture(c, maxAniso, disposables);
}

export function createCorkboardTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 512, 384, 224);
  ctx.fillStyle = '#6E5138';
  ctx.fillRect(0, 0, 384, 224);

  // Soft edge grime vignette without noisy pixel speckles
  const corkShade = ctx.createRadialGradient(192, 112, 36, 192, 112, 220);
  corkShade.addColorStop(0, 'rgba(255, 245, 225, 0.05)');
  corkShade.addColorStop(1, 'rgba(22, 14, 10, 0.24)');
  ctx.fillStyle = corkShade;
  ctx.fillRect(0, 0, 384, 224);

  const slips = [
    { x: 24, y: 22, w: 96, h: 112, col: '#D6DFEB', txt: 'ROBOTICS\nFINALS 5:00' },
    { x: 142, y: 28, w: 102, h: 90, col: '#C4D5E8', txt: 'WING CLEANUP\n4:10 PM' },
    { x: 264, y: 20, w: 94, h: 120, col: '#DCE4F0', txt: 'LIBRARY\nBADGE LOGS' },
    { x: 76, y: 144, w: 120, h: 56, col: '#9FB0C9', txt: 'LOCKUP AT 6:00' },
  ];
  slips.forEach((s) => {
    ctx.fillStyle = s.col;
    ctx.fillRect(s.x, s.y, s.w, s.h);
    ctx.fillStyle = '#182236';
    ctx.font = 'bold 12px sans-serif';
    s.txt.split('\n').forEach((line, idx) => {
      ctx.fillText(line, s.x + 10, s.y + 26 + idx * 18);
    });
    ctx.fillStyle = PALETTE.clueOutline;
    ctx.beginPath();
    ctx.arc(s.x + s.w / 2, s.y + 8, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  return toTexture(c, maxAniso, disposables);
}

export function createWhiteboardTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 512, 512, 256);
  ctx.fillStyle = '#DCE4EF';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = PALETTE.metalDark;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 248);

  ctx.fillStyle = '#182236';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('AURA PROJECT TIMELINE', 28, 44);

  ctx.strokeStyle = '#32496B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 56);
  ctx.lineTo(484, 56);
  ctx.stroke();

  const rows = [
    '3:15 PM  Pre-demo flight telemetry check OK',
    '3:30 PM  Bench power-down / display case locked',
    '5:00 PM  Showcase assembly inspection',
    '6:00 PM  Robotics wing security lockup',
  ];
  ctx.font = '17px sans-serif';
  rows.forEach((r, i) => {
    ctx.fillText(r, 34, 96 + i * 36);
  });

  return toTexture(c, maxAniso, disposables);
}

export function createDuskSkyTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(1024, 512, 512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1B2040');
  grad.addColorStop(0.45, '#59426C');
  grad.addColorStop(0.78, '#B86E74');
  grad.addColorStop(1, '#261E33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Campus buildings silhouette
  ctx.fillStyle = '#0D1220';
  const blocks = [
    [0, 170, 90, 86],
    [85, 145, 70, 111],
    [150, 182, 110, 74],
    [255, 154, 85, 102],
    [335, 176, 95, 80],
    [425, 148, 87, 108],
  ];
  blocks.forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h));

  // Distant lit campus windows
  ctx.fillStyle = 'rgba(255, 224, 178, 0.65)';
  for (let i = 0; i < 24; i++) {
    ctx.fillRect(18 + i * 20, 188 + (i % 3) * 14, 6, 8);
  }

  return toTexture(c, maxAniso, disposables);
}

export function createVendingTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 256, 384);
  ctx.fillStyle = '#1C283B';
  ctx.fillRect(0, 0, 256, 384);

  // Cool cyan lit display window
  ctx.fillStyle = '#122B3F';
  ctx.fillRect(24, 28, 160, 220);
  ctx.strokeStyle = PALETTE.clueOutline;
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 28, 160, 220);

  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = '#243C54';
    ctx.fillRect(34, 68 + r * 48, 140, 6);
  }

  // SOLD OUT banner
  ctx.fillStyle = '#111827';
  ctx.fillRect(38, 118, 132, 34);
  ctx.fillStyle = PALETTE.clueOutline;
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SOLD OUT', 104, 141);

  // Dispense chute
  ctx.fillStyle = '#0B0F1A';
  ctx.fillRect(28, 284, 152, 54);

  return toTexture(c, maxAniso, disposables);
}

export function createClockFaceTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 256, 256);
  ctx.fillStyle = '#D9E1EC';
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1E2738';
  ctx.lineWidth = 10;
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90);
    ctx.lineTo(128 + Math.cos(a) * 105, 128 + Math.sin(a) * 105);
    ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
    ctx.stroke();
  }

  // Hands frozen/slow at 4:09 (11 minutes slow vs 4:20)
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(
    128 + Math.cos((4.15 / 12) * Math.PI * 2 - Math.PI / 2) * 62,
    128 + Math.sin((4.15 / 12) * Math.PI * 2 - Math.PI / 2) * 62,
  );
  ctx.stroke();

  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(
    128 + Math.cos((9 / 60) * Math.PI * 2 - Math.PI / 2) * 84,
    128 + Math.sin((9 / 60) * Math.PI * 2 - Math.PI / 2) * 84,
  );
  ctx.stroke();

  return toTexture(c, maxAniso, disposables);
}

export function createCctvTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 256, 160);
  ctx.fillStyle = '#0E1A26';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = PALETTE.clueOutline;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('CAM-02 CORRIDOR ARCHIVE', 14, 28);
  ctx.fillStyle = PALETTE.textSecondary;
  ctx.font = '13px sans-serif';
  ctx.fillText('15:30 - 16:15 REPLAY READY', 14, 58);
  ctx.strokeStyle = PALETTE.clueOutline;
  ctx.strokeRect(14, 76, 228, 64);
  return toTexture(c, maxAniso, disposables);
}

export function createKeypadBezelTexture(
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 128, 192);
  ctx.fillStyle = '#172033';
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#0D2130';
  ctx.fillRect(16, 16, 96, 36);
  ctx.fillStyle = PALETTE.clueOutline;
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LOCK-14', 64, 39);

  ctx.fillStyle = '#2A3954';
  for (let r = 0; r < 4; r++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillRect(20 + col * 32, 68 + r * 26, 24, 20);
    }
  }
  return toTexture(c, maxAniso, disposables);
}

export function createClueTexture(
  clueId: string,
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 256, 256);

  switch (clueId) {
    case 'C01': {
      ctx.fillStyle = '#6E5A38';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#B89B5E';
      ctx.fillRect(36, 56, 184, 144);
      ctx.fillStyle = '#182236';
      ctx.fillRect(92, 92, 72, 24);
      ctx.strokeStyle = '#E6ECF5';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(78, 148);
      ctx.lineTo(132, 114);
      ctx.moveTo(148, 152);
      ctx.lineTo(178, 120);
      ctx.stroke();
      break;
    }
    case 'C02': {
      ctx.fillStyle = '#6A533C';
      ctx.fillRect(0, 0, 256, 256);
      // Pegboard holes
      ctx.fillStyle = '#2C2218';
      for (let x = 16; x < 256; x += 20) {
        for (let y = 16; y < 256; y += 20) {
          ctx.fillRect(x, y, 4, 4);
        }
      }
      ctx.fillStyle = '#9FB0C9';
      ctx.fillRect(38, 60, 18, 130);
      ctx.fillRect(194, 70, 20, 120);
      ctx.strokeStyle = '#E6ECF5';
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(114, 48, 28, 154);
      ctx.setLineDash([]);
      break;
    }
    case 'C03': {
      ctx.fillStyle = '#2A3344';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#182236';
      ctx.fillRect(32, 108, 76, 40);
      ctx.fillStyle = '#9FB0C9';
      ctx.fillRect(108, 122, 116, 12);
      ctx.fillStyle = PALETTE.blueTape;
      ctx.fillRect(98, 112, 48, 32);
      ctx.fillRect(156, 115, 36, 26);
      break;
    }
    case 'C04': {
      ctx.fillStyle = '#182236';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#0D2234';
      ctx.fillRect(20, 24, 216, 128);
      ctx.fillStyle = PALETTE.clueOutline;
      ctx.font = 'bold 17px sans-serif';
      ctx.fillText('DOOR LOG', 32, 54);
      ctx.fillStyle = PALETTE.textPrimary;
      ctx.font = '15px sans-serif';
      ctx.fillText('15:41 TEMP_CODE_RAO', 32, 92);
      ctx.fillText('15:52 TEMP_CODE_RAO', 32, 124);
      ctx.fillStyle = '#2A3954';
      ctx.fillRect(20, 168, 216, 64);
      break;
    }
    case 'C05': {
      ctx.fillStyle = '#DCE4EF';
      ctx.fillRect(16, 16, 224, 224);
      ctx.strokeStyle = '#9BAAC4';
      for (let y = 52; y < 230; y += 26) {
        ctx.beginPath();
        ctx.moveTo(24, y);
        ctx.lineTo(232, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#182236';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('LAB TEMP CODE (RAO):', 30, 86);
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('4917#', 30, 124);
      ctx.font = '15px sans-serif';
      ctx.fillText('return slip before 4.', 30, 166);
      break;
    }
    case 'C06': {
      ctx.fillStyle = '#182236';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#0F2536';
      ctx.fillRect(18, 26, 220, 150);
      ctx.fillStyle = PALETTE.clueOutline;
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('LIBRARY SCAN LOG', 28, 58);
      ctx.fillStyle = PALETTE.textPrimary;
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('KABIR M.   16:12', 28, 106);
      ctx.fillStyle = PALETTE.textSecondary;
      ctx.font = '14px sans-serif';
      ctx.fillText('NO PRIOR ENTRY', 28, 144);
      break;
    }
    case 'C07': {
      ctx.clearRect(0, 0, 256, 256);
      const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 108);
      g.addColorStop(0, 'rgba(157, 92, 255, 0.95)');
      g.addColorStop(0.5, 'rgba(157, 92, 255, 0.45)');
      g.addColorStop(1, 'rgba(157, 92, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      break;
    }
    case 'C08': {
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = 'rgba(157, 92, 255, 0.85)';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TEAM HELIX', 128, 118);
      ctx.strokeStyle = 'rgba(157, 92, 255, 0.7)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(128, 168, 28, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'C09': {
      ctx.fillStyle = '#4B3A2C';
      ctx.fillRect(16, 8, 224, 240);
      ctx.fillStyle = '#E6ECF5';
      ctx.fillRect(32, 34, 192, 198);
      ctx.fillStyle = '#182236';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('STAFF SIGN-IN', 48, 66);
      ctx.font = '15px sans-serif';
      ctx.fillText('15:38  R. Rao', 48, 110);
      ctx.fillText('Maintenance', 48, 136);
      break;
    }
    case 'C10': {
      ctx.fillStyle = '#3B2C38';
      ctx.fillRect(20, 16, 216, 224);
      ctx.fillStyle = '#E6ECF5';
      ctx.fillRect(38, 34, 180, 188);
      ctx.strokeStyle = '#2D5968';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(64, 148);
      ctx.lineTo(128, 86);
      ctx.lineTo(192, 148);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#2D5968';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('NISHA SKETCH', 56, 66);
      break;
    }
    case 'C11': {
      ctx.fillStyle = '#D9CF9E';
      ctx.fillRect(16, 16, 224, 224);
      ctx.fillStyle = '#182236';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('Interview', 34, 78);
      ctx.fillText('Vertex Labs', 34, 110);
      ctx.fillText('3:35 PM', 34, 142);
      ctx.font = '14px sans-serif';
      ctx.fillText('Zoom link in mail.', 34, 184);
      break;
    }
    case 'C12': {
      ctx.fillStyle = '#2A3954';
      ctx.fillRect(12, 16, 232, 224);
      ctx.fillStyle = '#E6ECF5';
      ctx.fillRect(28, 32, 200, 192);
      ctx.fillStyle = '#182236';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('MASTER KEY LOG', 42, 66);
      ctx.font = '14px sans-serif';
      ctx.fillText("16:10  E. D'Souza", 42, 112);
      ctx.fillText('Master Key (4:10)', 42, 140);
      break;
    }
  }

  return toTexture(c, maxAniso, disposables);
}

export function createGlowSpriteTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.35, 'rgba(255, 255, 255, 0.4)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(c, 1, disposables);
}

export function createLightPoolTexture(
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.12)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return toTexture(c, 1, disposables);
}

export function createSuspectFaceTexture(
  skinHex: string,
  hairHex: string,
  suspectId: string,
  maxAniso: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.CanvasTexture {
  const [c, ctx] = makeScaledCanvas(512, 512, 256, 256);
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 256);

  const shade = ctx.createRadialGradient(128, 122, 30, 128, 128, 125);
  shade.addColorStop(0, 'rgba(255,255,255,0.06)');
  shade.addColorStop(0.75, 'rgba(0,0,0,0.08)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;

  // Eyebrows
  ctx.strokeStyle = hairHex;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const browTilt = suspectId === 'kabir' ? -3 : suspectId === 'nisha' ? 2 : 0;
  ctx.beginPath();
  ctx.moveTo(cx - 46, 102 - browTilt);
  ctx.lineTo(cx - 18, 98 + browTilt);
  ctx.moveTo(cx + 18, 98 + browTilt);
  ctx.lineTo(cx + 46, 102 - browTilt);
  ctx.stroke();

  // Eyes (sclera + dark iris + highlight)
  for (const side of [-1, 1]) {
    const ex = cx + side * 32;
    const ey = 118;
    ctx.fillStyle = '#EAECEF';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1C1E24';
    ctx.beginPath();
    ctx.arc(ex, ey, 4.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 1.5, ey - 1.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose bridge shadow & tip
  ctx.strokeStyle = 'rgba(40, 24, 16, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, 122);
  ctx.lineTo(cx - 3, 148);
  ctx.lineTo(cx + 5, 150);
  ctx.stroke();

  // Mouth expression
  ctx.strokeStyle = 'rgba(72, 36, 32, 0.72)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (suspectId === 'dsouza') {
    ctx.moveTo(cx - 16, 174);
    ctx.quadraticCurveTo(cx, 177, cx + 16, 174);
  } else if (suspectId === 'kabir') {
    ctx.moveTo(cx - 17, 176);
    ctx.quadraticCurveTo(cx, 171, cx + 17, 176);
  } else {
    ctx.moveTo(cx - 16, 175);
    ctx.lineTo(cx + 16, 175);
  }
  ctx.stroke();

  if (suspectId === 'rao') {
    ctx.fillStyle = 'rgba(30, 32, 40, 0.12)';
    ctx.fillRect(cx - 38, 168, 76, 36);
  }

  return toTexture(c, maxAniso, disposables);
}
