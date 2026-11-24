import { COMPANIONS, ITEMS, MOUNTS } from './data';
import { hash2D } from './rules';
import {
  AscendedPlace,
  CharacterCustomization,
  CompanionDef,
  EnemyInstance,
  EquipSlot,
  GameWorldId,
  InventoryEntry,
  Landmark,
  MountDef,
  TileType,
  WeaponCategory,
  WorldAgentState,
} from './types';
import { AGENT_RACE_PROFILES, getAgentXpToNext } from './agentBrain';

const tileCache = new Map<string, HTMLCanvasElement>();
const iconCache = new Map<string, string>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

// === RICH PIXEL-ART TERRAIN TILES (32x32) ===
export function getTileSprite(type: TileType, variant: number, waterFrame: number): HTMLCanvasElement {
  const anim = type === 'water' || type === 'shallow_water' || type === 'lava' ? waterFrame : 0;
  const key = `${type}_${variant}_${anim}`;
  const existing = tileCache.get(key);
  if (existing) return existing;

  const [c, ctx] = makeCanvas(32, 32);
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };

  switch (type) {
    case 'grass':
    case 'grass_flower': {
      px(0, 0, 32, 32, '#347432');
      for (let i = 0; i < 24; i++) {
        const gx = Math.floor(hash2D(variant * 17 + i, 5) * 30);
        const gy = Math.floor(hash2D(i, variant * 23 + 9) * 30);
        px(gx, gy, 2, 3, i % 3 === 0 ? '#4ca142' : i % 2 === 0 ? '#2b6129' : '#3e873a');
      }
      if (type === 'grass_flower') {
        const colors = ['#fde047', '#f8fafc', '#fb923c', '#f472b6'];
        for (let f = 0; f < 3; f++) {
          const fx = 5 + ((variant * 11 + f * 9) % 22);
          const fy = 5 + ((variant * 7 + f * 13) % 22);
          px(fx, fy + 2, 2, 2, '#166534');
          px(fx - 1, fy, 3, 2, colors[(variant + f) % colors.length]);
          px(fx, fy - 1, 2, 3, colors[(variant + f) % colors.length]);
        }
      }
      break;
    }
    case 'cobble': {
      // Mossy medieval rounded cobblestone inspired by screenshot #6
      px(0, 0, 32, 32, '#2d3a4b');
      const stones = [
        [1, 1, 9, 7],
        [11, 2, 10, 6],
        [22, 1, 9, 8],
        [0, 9, 7, 8],
        [8, 9, 12, 7],
        [21, 10, 10, 7],
        [1, 18, 10, 7],
        [12, 17, 9, 8],
        [22, 18, 9, 7],
        [2, 26, 8, 5],
        [11, 26, 11, 5],
        [23, 26, 8, 5],
      ];
      stones.forEach(([sx, sy, sw, sh], idx) => {
        const shade = (idx + variant) % 3 === 0 ? '#5b6e87' : (idx + variant) % 2 === 0 ? '#4d5e75' : '#425166';
        px(sx + 1, sy, sw - 2, sh, shade);
        px(sx, sy + 1, sw, sh - 2, shade);
        px(sx + 1, sy + 1, sw - 3, 2, '#8296b0');
      });
      if (variant === 0) {
        px(9, 15, 3, 2, '#3f6212');
        px(20, 8, 3, 2, '#4d7c0f');
      }
      break;
    }
    case 'dirt_road': {
      px(0, 0, 32, 32, '#8b5e34');
      for (let i = 0; i < 20; i++) {
        const dx = Math.floor(hash2D(variant * 9 + i, 3) * 28);
        const dy = Math.floor(hash2D(i, variant * 23) * 28);
        px(dx, dy, 3, 2, i % 3 === 0 ? '#a8784c' : i % 2 === 0 ? '#734b27' : '#bc8f62');
      }
      break;
    }
    case 'wheat': {
      // Warm golden-amber wheat field without grid stripes (inspired by screenshot #4)
      px(0, 0, 32, 32, '#a16207');
      for (let i = 0; i < 22; i++) {
        const wx = Math.floor(hash2D(variant * 13 + i, 17) * 28) + 1;
        const wy = Math.floor(hash2D(i, variant * 19 + 11) * 26) + 3;
        px(wx, wy, 2, 3, '#78350f');
        px(wx - 1, wy - 2, 3, 3, i % 3 === 0 ? '#fde047' : '#eab308');
        px(wx + 1, wy - 3, 2, 2, '#fef08a');
      }
      break;
    }
    case 'water':
    case 'shallow_water': {
      px(0, 0, 32, 32, type === 'water' ? '#1d4ed8' : '#2563eb');
      const shift = waterFrame * 6;
      for (let y = 3; y < 30; y += 7) {
        const x = (y * 3 + shift + variant * 5) % 24;
        px(x, y, 9, 2, type === 'water' ? '#3b82f6' : '#60a5fa');
        px((x + 14) % 25, y + 3, 6, 1, '#dbeafe');
      }
      break;
    }
    case 'bridge': {
      // Wooden bridge with stone pier edges inspired by screenshot #4
      px(0, 0, 32, 32, '#451a03');
      for (let x = 0; x < 32; x += 6) {
        px(x, 3, 5, 26, '#92400e');
        px(x, 3, 5, 2, '#b45309');
        px(x + 4, 3, 1, 26, '#290f02');
      }
      px(0, 0, 32, 4, '#b45309');
      px(0, 28, 32, 4, '#b45309');
      px(3, 0, 4, 5, '#fde047');
      px(23, 0, 4, 5, '#fde047');
      px(3, 27, 4, 5, '#d97706');
      px(23, 27, 4, 5, '#d97706');
      break;
    }
    case 'wood_dock': {
      px(0, 0, 32, 32, '#5c3310');
      for (let y = 0; y < 32; y += 6) {
        px(0, y, 32, 5, '#854d0e');
        px(0, y, 32, 1, '#a16207');
        px(0, y + 4, 32, 1, '#3b1e06');
      }
      break;
    }
    case 'sand': {
      px(0, 0, 32, 32, '#d9a452');
      for (let i = 0; i < 14; i++) {
        const sx = Math.floor(hash2D(variant + i, 41) * 28);
        const sy = Math.floor(hash2D(19, variant + i) * 28);
        px(sx, sy, 4, 1, i % 2 === 0 ? '#f3c677' : '#b88234');
      }
      break;
    }
    case 'desert_stone': {
      px(0, 0, 32, 32, '#a37133');
      px(1, 1, 14, 14, '#c48f4a');
      px(2, 2, 12, 2, '#ddb06b');
      px(17, 1, 14, 14, '#b88441');
      px(1, 17, 14, 14, '#b88441');
      px(17, 17, 14, 14, '#c48f4a');
      break;
    }
    case 'snow': {
      px(0, 0, 32, 32, '#dbeafe');
      for (let i = 0; i < 12; i++) {
        const sx = Math.floor(hash2D(variant * 5 + i, 7) * 27);
        const sy = Math.floor(hash2D(3, variant * 7 + i) * 27);
        px(sx, sy, 5, 2, i % 2 === 0 ? '#f8fafc' : '#bfdbfe');
      }
      break;
    }
    case 'ice': {
      px(0, 0, 32, 32, '#38bdf8');
      px(3, 5, 11, 2, '#bae6fd');
      px(14, 18, 13, 2, '#e0f2fe');
      px(6, 25, 8, 1, '#0284c7');
      break;
    }
    case 'dark_soil': {
      px(0, 0, 32, 32, '#151a26');
      for (let i = 0; i < 16; i++) {
        const sx = Math.floor(hash2D(variant + i * 3, 11) * 29);
        const sy = Math.floor(hash2D(29, variant + i * 5) * 29);
        px(sx, sy, 3, 2, i % 2 === 0 ? '#232b3d' : '#0d111a');
      }
      if (variant === 1) {
        // Golden runic floor fissure inspired by screenshot #5
        px(10, 14, 7, 1, '#d97706');
        px(16, 15, 5, 1, '#fbbf24');
        px(19, 13, 2, 3, '#fde047');
      }
      break;
    }
    case 'cursed_stone': {
      px(0, 0, 32, 32, '#1e2436');
      px(1, 1, 14, 14, '#2b344d');
      px(17, 1, 14, 14, '#242c42');
      px(1, 17, 14, 14, '#242c42');
      px(17, 17, 14, 14, '#2b344d');
      if (variant === 0) {
        px(13, 14, 6, 1, '#f59e0b');
        px(15, 12, 2, 5, '#fbbf24');
      }
      break;
    }
    case 'ash': {
      px(0, 0, 32, 32, '#211c1d');
      for (let i = 0; i < 14; i++) {
        const ax = Math.floor(hash2D(variant + i, 19) * 28);
        const ay = Math.floor(hash2D(23, variant + i) * 28);
        px(ax, ay, 2, 2, i === 0 ? '#dc2626' : '#3b3032');
      }
      break;
    }
    case 'lava': {
      px(0, 0, 32, 32, '#991b1b');
      const off = waterFrame * 4;
      px((4 + off) % 22, 5, 11, 4, '#ea580c');
      px((14 - off + 24) % 20, 17, 12, 5, '#f59e0b');
      px((8 + off) % 24, 12, 6, 2, '#fef08a');
      break;
    }
    case 'mountain': {
      // Natural layered stone ridge with sunlit bevels and zero grid/spot repetition (Screenshot #4)
      px(0, 0, 32, 32, '#3b4a5e');
      const ox = (variant * 7) % 10;
      const oy = (variant * 3) % 5;
      // Soft faceted rock planes
      ctx.fillStyle = '#4b5d73';
      ctx.beginPath();
      ctx.moveTo(0, 18 + oy);
      ctx.lineTo(10 + ox * 0.5, 4);
      ctx.lineTo(22, 10 + oy);
      ctx.lineTo(32, 2);
      ctx.lineTo(32, 32);
      ctx.lineTo(0, 32);
      ctx.closePath();
      ctx.fill();
      // Sunlit upper ridge highlights
      ctx.fillStyle = '#647991';
      ctx.beginPath();
      ctx.moveTo(2, 16 + oy);
      ctx.lineTo(10 + ox * 0.5, 4);
      ctx.lineTo(17, 13);
      ctx.lineTo(8, 21);
      ctx.closePath();
      ctx.fill();
      px(9 + Math.floor(ox * 0.5), 4, 5, 2, '#94a3b8');
      px(25, 3, 5, 2, '#94a3b8');
      // Mossy foothill specks along lower edge
      if (variant % 2 === 0) {
        px(4 + ox, 25, 4, 3, '#2f6a34');
        px(19, 27, 5, 2, '#3c7a36');
      }
      break;
    }
    case 'dungeon_floor': {
      px(0, 0, 32, 32, '#151822');
      px(1, 1, 14, 14, '#212636');
      px(2, 2, 12, 2, '#2d3448');
      px(17, 1, 14, 14, '#1c202e');
      px(1, 17, 14, 14, '#1c202e');
      px(17, 17, 14, 14, '#212636');
      break;
    }
    case 'dungeon_wall':
    case 'wall': {
      // Cohesive shaded stone rampart wall (no dark blocky seams)
      px(0, 0, 32, 32, '#475569');
      px(0, 0, 32, 4, '#94a3b8');
      px(0, 26, 32, 6, '#1e293b');
      px(2, 6, 13, 8, '#64748b');
      px(17, 6, 13, 8, '#55657a');
      px(8, 16, 15, 8, '#55657a');
      px(0, 16, 6, 8, '#475569');
      px(25, 16, 7, 8, '#475569');
      break;
    }
    case 'white_marble': {
      px(0, 0, 32, 32, '#faf8f2');
      px(1, 1, 14, 14, '#ffffff');
      px(17, 1, 14, 14, '#f8f3e6');
      px(1, 17, 14, 14, '#f8f3e6');
      px(17, 17, 14, 14, '#ffffff');
      // Subtle golden marble veins
      px(0, 15, 32, 1, '#e7d5a3');
      px(15, 0, 1, 32, '#e7d5a3');
      if (variant % 2 === 0) {
        px(4, 6, 6, 1, '#efe4c4');
        px(20, 22, 7, 1, '#efe4c4');
      }
      break;
    }
    case 'gold_brick': {
      px(0, 0, 32, 32, '#d4a017');
      px(1, 1, 14, 14, '#facc15');
      px(17, 1, 14, 14, '#eab308');
      px(1, 17, 14, 14, '#eab308');
      px(17, 17, 14, 14, '#fde047');
      px(2, 2, 10, 2, '#fef9c3');
      px(18, 18, 10, 2, '#fef9c3');
      px(0, 15, 32, 1, '#a16207');
      px(15, 0, 1, 32, '#a16207');
      break;
    }
    case 'heaven_cloud': {
      px(0, 0, 32, 32, '#f1f5f9');
      px(2, 3, 24, 18, '#ffffff');
      px(6, 10, 22, 16, '#fefce8');
      if (variant === 0 || variant === 2) {
        px(8, 8, 4, 2, '#fde047');
        px(21, 20, 3, 2, '#fef08a');
      }
      break;
    }
    case 'arena_gold': {
      px(0, 0, 32, 32, '#fffbeb');
      px(2, 2, 28, 28, '#fef9e7');
      px(0, 0, 32, 1, '#eab308');
      px(0, 31, 32, 1, '#eab308');
      if (variant % 2 === 0) {
        px(13, 13, 6, 6, '#fde68a');
      }
      break;
    }
  }

  tileCache.set(key, c);
  return c;
}

// === VOLUMETRIC PIXEL TREES & ENVIRONMENTAL PROPS ===
export function drawProp(
  ctx: CanvasRenderingContext2D,
  kind: 'tree' | 'pine' | 'palm' | 'dead_tree' | 'rock' | 'herb' | 'ore',
  wx: number,
  wy: number,
  time: number
): void {
  const sway = Math.sin(time * 2.0 + wx * 0.04) * 1.5;
  ctx.save();
  ctx.translate(wx, wy);

  if (kind === 'tree') {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090d16';
    ctx.fillRect(-5, -6, 10, 18);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-3, -6, 6, 16);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(-2, -6, 3, 14);

    const lobes = [
      { x: -7, y: -13, r: 12, c: '#14532d' },
      { x: 7, y: -13, r: 12, c: '#14532d' },
      { x: 0, y: -21, r: 14, c: '#166534' },
      { x: -5, y: -18, r: 10, c: '#15803d' },
      { x: 4, y: -20, r: 9, c: '#22c55e' },
    ];
    ctx.fillStyle = '#090d16';
    for (const l of lobes) {
      ctx.beginPath();
      ctx.arc(l.x + sway * 0.6, l.y, l.r + 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const l of lobes) {
      ctx.fillStyle = l.c;
      ctx.beginPath();
      ctx.arc(l.x + sway * 0.6, l.y, l.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'pine') {
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-3, -2, 6, 14);
    const layers = [
      { y: -4, w: 16, c: '#064e3b' },
      { y: -14, w: 13, c: '#047857' },
      { y: -23, w: 9, c: '#10b981' },
    ];
    for (const l of layers) {
      ctx.fillStyle = l.c;
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sway, l.y - 14);
      ctx.lineTo(-l.w, l.y);
      ctx.lineTo(l.w, l.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (kind === 'palm') {
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 11, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.fillRect(-3, -18, 6, 28);
    ctx.strokeRect(-3, -18, 6, 28);
    ctx.fillStyle = '#16a34a';
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2 + sway * 0.04;
      ctx.beginPath();
      ctx.ellipse(Math.cos(ang) * 11, -19 + Math.sin(ang) * 6, 11, 4, ang, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (kind === 'dead_tree') {
    ctx.fillStyle = '#1e2430';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.fillRect(-4, -14, 8, 25);
    ctx.strokeRect(-4, -14, 8, 25);
    ctx.strokeStyle = '#2d3748';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(-12, -20);
    ctx.moveTo(0, -12);
    ctx.lineTo(11, -22);
    ctx.stroke();
  } else if (kind === 'rock') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-7, -4, 11, 5);
  } else if (kind === 'herb') {
    const glow = 0.65 + Math.sin(time * 4 + wx) * 0.25;
    ctx.fillStyle = `rgba(250, 204, 21, ${glow * 0.35})`;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#15803d';
    ctx.fillRect(-5, -2, 10, 7);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-4, -6, 4, 4);
    ctx.fillRect(2, -5, 4, 4);
  } else if (kind === 'ore') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 12, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-5, -5, 5, 6);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(1, -4, 4, 5);
  }
  ctx.restore();
}

// === COVERED WOODEN CARRIAGE & IRON GATE (Screenshot #6!) ===
export function drawCarriage(ctx: CanvasRenderingContext2D, wx: number, wy: number): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2;

  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 34, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Carriage body
  ctx.fillStyle = '#3f2e21';
  ctx.fillRect(-26, -24, 52, 28);
  ctx.strokeRect(-26, -24, 52, 28);
  // Pitched wooden roof
  ctx.fillStyle = '#5c422c';
  ctx.fillRect(-29, -32, 58, 10);
  ctx.strokeRect(-29, -32, 58, 10);
  // Gold-framed window & door trim
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-10, -20, 18, 13);
  ctx.strokeRect(-10, -20, 18, 13);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(-28, -20, 4, 5);

  // Spoked wheels
  for (const x of [-18, 18]) {
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(x, 8, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(x - 1.5, 6.5, 3, 3);
  }
  ctx.restore();
}

export function drawIronGate(ctx: CanvasRenderingContext2D, wx: number, wy: number): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2;

  // Flanking stone piers
  for (const sx of [-48, 36]) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(sx, -28, 12, 32);
    ctx.strokeRect(sx, -28, 12, 32);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(sx - 2, -32, 16, 6);
    ctx.strokeRect(sx - 2, -32, 16, 6);
  }
  // Iron spear bars across fence wing
  ctx.fillStyle = '#1e293b';
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 4; i++) {
      const bx = side * (48 + i * 10);
      ctx.fillRect(bx, -22, 3, 24);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(bx, -25, 3, 4);
      ctx.fillStyle = '#1e293b';
    }
    ctx.fillRect(side === -1 ? -92 : 48, -14, 44, 3);
  }
  ctx.restore();
}

// === DETAILED ARCHITECTURE & ATMOSPHERIC LANDMARKS (Screenshots #4 & #6) ===
export function drawLandmark(ctx: CanvasRenderingContext2D, lm: Landmark, wx: number, wy: number, time: number): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2;

  if (lm.kind === 'castle' || lm.kind === 'citadel') {
    const isDark = lm.biome === 'darklands';
    const stone = isDark ? '#27272a' : lm.biome === 'frozen_north' ? '#94a3b8' : '#e2e8f0';
    const shade = isDark ? '#18181b' : lm.biome === 'frozen_north' ? '#64748b' : '#94a3b8';
    const roof = isDark ? '#7f1d1d' : lm.biome === 'frozen_north' ? '#0284c7' : '#2563eb';
    const roofHighlight = isDark ? '#dc2626' : lm.biome === 'frozen_north' ? '#38bdf8' : '#3b82f6';

    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.fillRect(-88, -10, 176, 44);

    // Outer Rampart Walls
    ctx.fillStyle = shade;
    ctx.fillRect(-76, -58, 152, 66);
    ctx.fillStyle = stone;
    ctx.fillRect(-72, -54, 144, 58);
    ctx.strokeRect(-72, -54, 144, 58);

    // Stone Battlements
    for (let bx = -68; bx <= 58; bx += 12) {
      ctx.fillStyle = stone;
      ctx.fillRect(bx, -63, 8, 10);
      ctx.strokeRect(bx, -63, 8, 10);
    }

    // Grand Central Keep
    ctx.fillStyle = stone;
    ctx.fillRect(-34, -108, 68, 64);
    ctx.strokeRect(-34, -108, 68, 64);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-18, -92, 8, 14);
    ctx.fillRect(10, -92, 8, 14);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-16, -90, 4, 10);
    ctx.fillRect(12, -90, 4, 10);

    // Stained Glass Rose Window (Advanced Gothic Detail)
    ctx.fillStyle = isDark ? '#991b1b' : '#2563eb';
    ctx.beginPath();
    ctx.arc(0, -74, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, -74, 4, 0, Math.PI * 2);
    ctx.fill();

    // Floating Arcane Runic Seal
    const runicGlow = 0.5 + Math.sin(time * 4) * 0.3;
    ctx.fillStyle = isDark ? 'rgba(239, 68, 68, 0.45)' : 'rgba(56, 189, 248, 0.45)';
    ctx.globalAlpha = runicGlow;
    ctx.beginPath();
    ctx.arc(0, -128, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Shaded Conical Central Spire
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.moveTo(0, -152);
    ctx.lineTo(-40, -108);
    ctx.lineTo(40, -108);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = roofHighlight;
    ctx.beginPath();
    ctx.moveTo(0, -152);
    ctx.lineTo(-38, -108);
    ctx.lineTo(0, -108);
    ctx.closePath();
    ctx.fill();

    // 4 Flanking Turrets
    for (const tx of [-70, -44, 22, 48]) {
      ctx.fillStyle = stone;
      ctx.fillRect(tx, -88, 22, 88);
      ctx.strokeRect(tx, -88, 22, 88);
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(tx + 11, -120);
      ctx.lineTo(tx - 4, -88);
      ctx.lineTo(tx + 26, -88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Portcullis Arched Gate
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-16, -28, 32, 34);
    ctx.beginPath();
    ctx.arc(0, -28, 16, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.5;
    for (let gx = -12; gx <= 12; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, -36);
      ctx.lineTo(gx, 4);
      ctx.stroke();
    }

    // Animated Royal Banner with fluttering wave
    const wave = Math.sin(time * 4.5) * 3;
    ctx.fillStyle = isDark ? '#dc2626' : '#eab308';
    ctx.fillRect(0, -166, 2, 16);
    ctx.beginPath();
    ctx.moveTo(2, -166);
    ctx.lineTo(26, -160 + wave);
    ctx.lineTo(2, -152);
    ctx.closePath();
    ctx.fill();
  } else if (lm.kind === 'village') {
    const isDesert = lm.biome === 'desert_empire';
    const cottages = [
      { x: -56, y: -24 },
      { x: 28, y: -20 },
    ];
    for (const c of cottages) {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(c.x - 20, c.y + 8, 44, 15);
      ctx.fillStyle = isDesert ? '#eab308' : '#fef3c7';
      ctx.fillRect(c.x - 18, c.y - 14, 36, 28);
      ctx.strokeRect(c.x - 18, c.y - 14, 36, 28);
      if (!isDesert) {
        ctx.fillStyle = '#78350f';
        ctx.fillRect(c.x - 18, c.y - 2, 36, 3);
      }
      ctx.fillStyle = isDesert ? '#b45309' : '#991b1b';
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 34);
      ctx.lineTo(c.x - 22, c.y - 14);
      ctx.lineTo(c.x + 22, c.y - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#451a03';
      ctx.fillRect(c.x - 5, c.y + 2, 10, 12);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(c.x + 8, c.y - 10, 6, 6);
    }

    if (!isDesert) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-12, -62, 24, 48);
      ctx.strokeRect(-12, -62, 24, 48);
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.moveTo(0, -80);
      ctx.lineTo(-16, -62);
      ctx.lineTo(16, -62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(0, -52);
      ctx.rotate(time * 0.9);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 3;
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -28);
        ctx.stroke();
        ctx.fillStyle = 'rgba(254, 243, 199, 0.65)';
        ctx.fillRect(1, -26, 6, 18);
      }
      ctx.restore();
    }
  } else if (lm.kind === 'dungeon') {
    const pulse = 0.65 + Math.sin(time * 3.5) * 0.3;
    const portalCol =
      lm.biome === 'volcanic_lands'
        ? '#f97316'
        : lm.biome === 'frozen_north'
        ? '#38bdf8'
        : lm.biome === 'desert_empire'
        ? '#eab308'
        : '#a855f7';

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 34, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.fillRect(-30, -48, 60, 54);
    ctx.strokeRect(-30, -48, 60, 54);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-18, -34, 36, 40);
    ctx.fillStyle = portalCol;
    ctx.globalAlpha = pulse;
    ctx.fillRect(-14, -30, 28, 35);
    ctx.globalAlpha = 1;
  } else if (lm.kind === 'harbor') {
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.ellipse(26, 18, 42, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-8, 10, 68, 14);
    ctx.strokeRect(-8, 10, 68, 14);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(24, -34, 5, 44);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(29, -32);
    ctx.quadraticCurveTo(54, -16, 29, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (lm.kind === 'shrine') {
    const glow = 0.55 + Math.sin(time * 3) * 0.25;
    const runeCol = lm.biome === 'frozen_north' ? '#38bdf8' : lm.biome === 'darklands' ? '#c084fc' : '#4ade80';
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 30, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(-24, -8, 48, 14);
    ctx.strokeRect(-24, -8, 48, 14);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-10, -56, 20, 48);
    ctx.strokeRect(-10, -56, 20, 48);
    ctx.fillStyle = runeCol;
    ctx.globalAlpha = glow;
    ctx.beginPath();
    ctx.arc(0, -34, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-3, -52, 6, 12);
    ctx.globalAlpha = 1;
  } else if (lm.kind === 'tavern') {
    drawTavernLobbyBuilding(ctx, '#78350f', '#b45309', '#fbbf24', '#f59e0b', time);
  } else if (lm.kind === 'camp' || lm.kind === 'ruin') {
    const isRuin = lm.kind === 'ruin';
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.fillRect(-44, -6, 88, 22);
    ctx.fillStyle = isRuin ? '#3f3f46' : '#94a3b8';
    ctx.fillRect(-38, -42, 24, 44);
    ctx.strokeRect(-38, -42, 24, 44);
    ctx.fillRect(14, -36, 24, 38);
    ctx.strokeRect(14, -36, 24, 38);
    ctx.fillStyle = isRuin ? '#f97316' : '#2563eb';
    ctx.fillRect(-16, -26, 32, 28);
    ctx.strokeRect(-16, -26, 32, 28);
  }

  // Hooded Stone Statues flanking Citadel/Dungeon gates (Screenshot #6!)
  if (lm.kind === 'castle' || lm.kind === 'citadel' || lm.kind === 'dungeon') {
    for (const sx of [-78, 78]) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(sx - 7, -4, 14, 12);
      ctx.strokeRect(sx - 7, -4, 14, 12);
      ctx.fillStyle = '#475569';
      ctx.fillRect(sx - 6, -24, 12, 20);
      ctx.strokeRect(sx - 6, -24, 12, 20);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(sx, -27, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Iron Streetlamps with Warm Atmospheric Glow Pools (Screenshot #6!)
  for (const lx of [-46, 46]) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(lx - 2, -10, 4, 22);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(lx - 4, -15, 8, 6);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
    ctx.beginPath();
    ctx.arc(lx, -12, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
    ctx.beginPath();
    ctx.arc(lx, -12, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawTavernLobbyBuilding(
  ctx: CanvasRenderingContext2D,
  wallDark: string,
  roofCol: string,
  glowCol: string,
  accentCol: string,
  time: number
): void {
  // Ground patio shadow & wooden veranda
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(-58, -4, 116, 26);
  ctx.fillStyle = '#451a03';
  ctx.fillRect(-52, 2, 104, 16);
  ctx.strokeRect(-52, 2, 104, 16);

  // Stone Hearth Chimney with drifting smoke
  ctx.fillStyle = '#475569';
  ctx.fillRect(24, -76, 14, 34);
  ctx.strokeRect(24, -76, 14, 34);
  for (let s = 0; s < 3; s++) {
    const prog = ((time * 0.6 + s * 0.33) % 1);
    ctx.fillStyle = `rgba(226, 232, 240, ${(1 - prog) * 0.42})`;
    ctx.beginPath();
    ctx.arc(31 + Math.sin(time * 2 + s) * 3, -82 - prog * 22, 4 + prog * 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cozy two-story tavern body
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(-44, -44, 88, 48);
  ctx.strokeRect(-44, -44, 88, 48);
  // Timber beams
  ctx.fillStyle = wallDark;
  ctx.fillRect(-44, -22, 88, 5);
  ctx.fillRect(-44, -44, 6, 48);
  ctx.fillRect(38, -44, 6, 48);
  ctx.fillRect(-14, -44, 4, 48);
  ctx.fillRect(10, -44, 4, 48);

  // Steep Tavern Gable Roof
  ctx.fillStyle = roofCol;
  ctx.beginPath();
  ctx.moveTo(0, -76);
  ctx.lineTo(-50, -42);
  ctx.lineTo(50, -42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm Glowing Lobby Windows & Tavern Hearth Door
  const flicker = 0.8 + Math.sin(time * 5.2) * 0.15;
  ctx.fillStyle = glowCol;
  ctx.globalAlpha = flicker;
  ctx.fillRect(-34, -36, 14, 11);
  ctx.fillRect(20, -36, 14, 11);
  ctx.fillRect(-34, -14, 12, 10);
  ctx.fillRect(22, -14, 12, 10);
  ctx.globalAlpha = 1;
  ctx.strokeRect(-34, -36, 14, 11);
  ctx.strokeRect(20, -36, 14, 11);

  // Open Arched Bar Entrance
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(-10, -16, 20, 20);
  ctx.strokeRect(-10, -16, 20, 20);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 22, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hanging Golden Mug Signpost on Front Post
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-52, -26, 4, 30);
  ctx.fillRect(-52, -26, 14, 3);
  ctx.fillStyle = accentCol;
  ctx.fillRect(-45, -22, 10, 12);
  ctx.strokeRect(-45, -22, 10, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-44, -22, 8, 3);

  // Outdoor Bar Counter / Barrels
  ctx.fillStyle = '#78350f';
  ctx.fillRect(20, 4, 24, 9);
  ctx.strokeRect(20, 4, 24, 9);
  ctx.fillStyle = accentCol;
  ctx.fillRect(25, 0, 4, 5);
  ctx.fillRect(34, 0, 4, 5);
}

export function drawAscendedPlaceStructure(
  ctx: CanvasRenderingContext2D,
  place: AscendedPlace,
  worldThemeColor: string,
  worldId: Exclude<GameWorldId, 'mortal'>,
  wx: number,
  wy: number,
  time: number
): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2;

  const palettes: Record<
    Exclude<GameWorldId, 'mortal'>,
    { stone: string; shade: string; roof: string; glow: string; wallWood: string }
  > = {
    inferno: { stone: '#3f3f46', shade: '#18181b', roof: '#9a3412', glow: '#fb923c', wallWood: '#451a03' },
    abyss: { stone: '#312e81', shade: '#1e1b4b', roof: '#581c87', glow: '#c084fc', wallWood: '#3b0764' },
    celestial: { stone: '#f1f5f9', shade: '#cbd5e1', roof: '#0284c7', glow: '#fde047', wallWood: '#0c4a6e' },
    chaos: { stone: '#4c0519', shade: '#1f0812', roof: '#be123c', glow: '#fb7185', wallWood: '#450a0a' },
    heaven: { stone: '#ffffff', shade: '#f3e5ab', roof: '#eab308', glow: '#fef08a', wallWood: '#fffbeb' },
  };
  const pal = palettes[worldId];

  // Glowing runic plaza ring
  ctx.fillStyle = `${worldThemeColor}22`;
  ctx.beginPath();
  ctx.ellipse(0, 8, 64, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `${worldThemeColor}88`;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = worldId === 'heaven' ? '#92400e' : '#090d16';
  ctx.lineWidth = 2;

  if (place.kind === 'owner_castle') {
    // Towering Sovereign White-and-Gold Owner Castle Archway & Twin Sunlit Spires
    const pulse = 0.72 + Math.sin(time * 2.6) * 0.22;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, -14, 150, 54, 0, 0, Math.PI * 2);
    ctx.fill();

    // Twin Outer White-Marble & Gold Corner Towers
    for (const tx of [-128, 86]) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(tx, -138, 42, 138);
      ctx.strokeRect(tx, -138, 42, 138);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(tx, -138, 42, 10);
      ctx.fillRect(tx, -34, 42, 8);
      // Golden Dome Spire
      ctx.beginPath();
      ctx.moveTo(tx + 21, -184);
      ctx.lineTo(tx - 5, -138);
      ctx.lineTo(tx + 47, -138);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Fluttering Royal Gold Banner
      const wave = Math.sin(time * 4 + tx) * 3;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(tx + 21, -184);
      ctx.lineTo(tx + 39 + wave, -176);
      ctx.lineTo(tx + 21, -168);
      ctx.closePath();
      ctx.fill();
    }

    // Grand White-Marble North Throne Hall Backdrop (behind throne at y ~ -96)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-92, -164, 184, 74);
    ctx.strokeRect(-92, -164, 184, 74);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-92, -164, 184, 12);
    ctx.strokeRect(-92, -164, 184, 12);

    // Central Crown Spire Dome
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -228);
    ctx.lineTo(-48, -164);
    ctx.lineTo(48, -164);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Sun Crown Emblem above Throne Hall
    ctx.fillStyle = `rgba(253, 224, 71, ${pulse})`;
    ctx.beginPath();
    ctx.arc(0, -132, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Flanking Golden Pillars Inside Courtyard
    for (const pxCol of [-76, -48, 48, 76]) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(pxCol - 7, -72, 14, 54);
      ctx.strokeRect(pxCol - 7, -72, 14, 54);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(pxCol - 9, -76, 18, 6);
      ctx.fillRect(pxCol - 9, -20, 18, 6);
    }
  } else if (place.kind === 'pvp_arena') {
    // Grand White-Gold PvP Arena Medallion & Crossed Blades Emblem
    ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-22, -22);
    ctx.lineTo(22, 22);
    ctx.moveTo(22, -22);
    ctx.lineTo(-22, 22);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (place.kind === 'tavern') {
    drawTavernLobbyBuilding(ctx, pal.wallWood, pal.roof, pal.glow, worldThemeColor, time);
  } else if (place.kind === 'village') {
    const cottages = [
      { x: -46, y: -18 },
      { x: 40, y: -16 },
    ];
    for (const c of cottages) {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(c.x - 18, c.y + 8, 38, 12);
      ctx.fillStyle = pal.stone;
      ctx.fillRect(c.x - 16, c.y - 12, 32, 24);
      ctx.strokeRect(c.x - 16, c.y - 12, 32, 24);
      ctx.fillStyle = pal.roof;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 30);
      ctx.lineTo(c.x - 20, c.y - 12);
      ctx.lineTo(c.x + 20, c.y - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.glow;
      ctx.fillRect(c.x - 10, c.y - 6, 6, 6);
      ctx.fillRect(c.x + 4, c.y - 6, 6, 6);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(c.x - 4, c.y + 2, 8, 10);
    }
    // Central Village Hall / Hearth Plaza Spire
    ctx.fillStyle = pal.shade;
    ctx.fillRect(-14, -46, 28, 44);
    ctx.strokeRect(-14, -46, 28, 44);
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(-18, -46);
    ctx.lineTo(18, -46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.glow;
    ctx.fillRect(-5, -32, 10, 14);
  } else if (place.kind === 'sanctuary' || place.kind === 'fortress') {
    const scale = place.kind === 'sanctuary' ? 0.92 : 0.86;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = pal.shade;
    ctx.fillRect(-62, -46, 124, 54);
    ctx.fillStyle = pal.stone;
    ctx.fillRect(-58, -42, 116, 48);
    ctx.strokeRect(-58, -42, 116, 48);
    ctx.fillStyle = pal.stone;
    ctx.fillRect(-26, -86, 52, 52);
    ctx.strokeRect(-26, -86, 52, 52);
    ctx.fillStyle = pal.roof;
    ctx.beginPath();
    ctx.moveTo(0, -124);
    ctx.lineTo(-32, -86);
    ctx.lineTo(32, -86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    for (const tx of [-56, 36]) {
      ctx.fillStyle = pal.stone;
      ctx.fillRect(tx, -70, 20, 70);
      ctx.strokeRect(tx, -70, 20, 70);
      ctx.fillStyle = pal.roof;
      ctx.beginPath();
      ctx.moveTo(tx + 10, -96);
      ctx.lineTo(tx - 3, -70);
      ctx.lineTo(tx + 23, -70);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = pal.glow;
    ctx.fillRect(-10, -24, 20, 26);
    ctx.strokeRect(-10, -24, 20, 26);
    ctx.restore();
  } else if (place.kind === 'boss_lair') {
    const pulse = 0.65 + Math.sin(time * 3.5) * 0.3;
    ctx.fillStyle = pal.shade;
    ctx.fillRect(-34, -56, 68, 60);
    ctx.strokeRect(-34, -56, 68, 60);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-18, -38, 36, 42);
    ctx.fillStyle = worldThemeColor;
    ctx.globalAlpha = pulse;
    ctx.fillRect(-14, -34, 28, 36);
    ctx.globalAlpha = 1;
  } else if (place.kind === 'ruin') {
    ctx.fillStyle = pal.stone;
    ctx.fillRect(-34, -40, 18, 42);
    ctx.strokeRect(-34, -40, 18, 42);
    ctx.fillRect(16, -34, 18, 36);
    ctx.strokeRect(16, -34, 18, 36);
    ctx.fillStyle = pal.glow;
    ctx.beginPath();
    ctx.arc(0, -28 + Math.sin(time * 2.5) * 3, 9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // hunting_ground obelisk camp
    ctx.fillStyle = pal.shade;
    ctx.fillRect(-20, -10, 40, 14);
    ctx.strokeRect(-20, -10, 40, 14);
    ctx.fillStyle = pal.stone;
    ctx.fillRect(-9, -52, 18, 42);
    ctx.strokeRect(-9, -52, 18, 42);
    ctx.fillStyle = worldThemeColor;
    ctx.beginPath();
    ctx.arc(0, -34, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Realm braziers flanking safe hubs
  if (place.kind === 'sanctuary' || place.kind === 'village' || place.kind === 'tavern') {
    for (const lx of [-48, 48]) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(lx - 2, -8, 4, 20);
      ctx.fillStyle = pal.glow;
      ctx.fillRect(lx - 4, -14, 8, 6);
      ctx.fillStyle = `${pal.glow}2e`;
      ctx.beginPath();
      ctx.arc(lx, -10, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawWorldFeature(
  ctx: CanvasRenderingContext2D,
  kind: 'chest' | 'shrine' | 'crystal',
  wx: number,
  wy: number,
  time: number
): void {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.8;

  if (kind === 'chest') {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 15, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-10, -8, 20, 14);
    ctx.strokeRect(-10, -8, 20, 14);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-10, -2, 20, 3);
    ctx.fillRect(-2, -3, 4, 5);
  } else if (kind === 'shrine') {
    const pulse = 0.5 + Math.sin(time * 3.5) * 0.25;
    ctx.fillStyle = `rgba(56, 189, 248, ${pulse * 0.4})`;
    ctx.beginPath();
    ctx.arc(0, -10, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.fillRect(-8, -4, 16, 10);
    ctx.strokeRect(-8, -4, 16, 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-5, -24, 10, 20);
    ctx.strokeRect(-5, -24, 10, 20);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-2, -19, 4, 9);
  } else {
    const bob = Math.sin(time * 3 + wx * 0.05) * 2;
    ctx.fillStyle = 'rgba(192, 132, 252, 0.28)';
    ctx.beginPath();
    ctx.arc(0, -6 + bob, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.moveTo(0, -20 + bob);
    ctx.lineTo(-8, -4 + bob);
    ctx.lineTo(0, 6 + bob);
    ctx.lineTo(8, -4 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// === HIGH-DETAIL RUNIC & BEVEL-SHADED PIXEL WEAPONS (Screenshots #2 & #3!) ===
export function drawWeaponInHand(
  ctx: CanvasRenderingContext2D,
  category: WeaponCategory,
  c1: string,
  c2: string,
  lengthScale = 1
): void {
  ctx.save();
  ctx.scale(lengthScale, lengthScale);
  ctx.lineWidth = 1.9;
  ctx.strokeStyle = '#090d16';

  if (
    category === 'shortsword' ||
    category === 'longsword' ||
    category === 'greatsword' ||
    category === 'dagger' ||
    category === 'dual_blades'
  ) {
    const len =
      category === 'greatsword'
        ? 36
        : category === 'longsword'
        ? 29
        : category === 'dagger' || category === 'dual_blades'
        ? 17
        : 22;
    const width = category === 'greatsword' ? 7 : 4.8;

    // Hilt + Gem Pommel
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-1.8, -3, 3.6, 8);
    ctx.strokeRect(-1.8, -3, 3.6, 8);
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.arc(0, 6, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Winged Crossguard (Screenshot #2 top-left broadsword!)
    ctx.fillStyle = c2;
    ctx.beginPath();
    ctx.moveTo(-7.5, -6);
    ctx.lineTo(-3, -3.5);
    ctx.lineTo(3, -3.5);
    ctx.lineTo(7.5, -6);
    ctx.lineTo(5, -2.5);
    ctx.lineTo(-5, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gem Core on Crossguard
    ctx.fillStyle = c1 === '#fde047' ? '#38bdf8' : '#22c55e';
    ctx.fillRect(-1.5, -5, 3, 3);

    // Bevel-Shaded Blade
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(-width / 2, -4.5);
    ctx.lineTo(-width / 2, -len + 6);
    ctx.lineTo(0, -len - 1);
    ctx.lineTo(width / 2, -len + 6);
    ctx.lineTo(width / 2, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright edge highlight + dark fuller
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-width / 2 + 0.8, -len + 7, 1.5, len - 13);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(0.3, -len + 8, 1.3, len - 14);
  } else if (category === 'axe' || category === 'greataxe') {
    const len = category === 'greataxe' ? 33 : 25;
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-2, -len, 4, len + 6);
    ctx.strokeRect(-2, -len, 4, len + 6);

    // Crescent Bearded Blade with Rune Accent (Screenshot #3 golden double-axe!)
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(2, -len + 2);
    ctx.quadraticCurveTo(16, -len + 5, 13, -len + 16);
    ctx.lineTo(2, -len + 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bright outer cutting edge
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(10, -len + 6, 2.5, 8);

    if (category === 'greataxe') {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(-2, -len + 2);
      ctx.quadraticCurveTo(-16, -len + 5, -13, -len + 16);
      ctx.lineTo(-2, -len + 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-12.5, -len + 6, 2.5, 8);

      // Top Spear Crystal (Screenshot #3!)
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, -len - 7);
      ctx.lineTo(-3.5, -len + 1);
      ctx.lineTo(3.5, -len + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = c2;
    ctx.fillRect(-2.8, -len + 3, 5.6, 8);
    ctx.strokeRect(-2.8, -len + 3, 5.6, 8);
  } else if (category === 'hammer' || category === 'mace' || category === 'flail') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-2, -26, 4, 29);
    ctx.strokeRect(-2, -26, 4, 29);
    if (category === 'mace' || category === 'flail') {
      // Spiked Morningstar Head (Screenshot #2!)
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, -26, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-9, -27, 3, 2);
      ctx.fillRect(6, -27, 3, 2);
      ctx.fillRect(-1, -35, 2, 3);
    } else {
      ctx.fillStyle = c1;
      ctx.fillRect(-8, -30, 16, 10);
      ctx.strokeRect(-8, -30, 16, 10);
      ctx.fillStyle = c2;
      ctx.fillRect(-8, -30, 3.5, 10);
      ctx.fillRect(4.5, -30, 3.5, 10);
    }
  } else if (category === 'spear' || category === 'halberd') {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-1.8, -35, 3.6, 41);
    ctx.strokeRect(-1.8, -35, 3.6, 41);
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(-4, -34);
    ctx.lineTo(0, -45);
    ctx.lineTo(4, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (category === 'halberd') {
      ctx.beginPath();
      ctx.moveTo(2, -32);
      ctx.quadraticCurveTo(12, -29, 10, -21);
      ctx.lineTo(2, -23);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (category === 'scythe') {
    // Curved Runic Scythe (Screenshot #3 ice & crimson scythe!)
    ctx.fillStyle = '#475569';
    ctx.fillRect(-2, -30, 4, 35);
    ctx.strokeRect(-2, -30, 4, 35);
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(-2, -30);
    ctx.quadraticCurveTo(22, -33, 18, -12);
    ctx.quadraticCurveTo(11, -24, 0, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bright outer crescent edge
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(1, -29);
    ctx.quadraticCurveTo(20, -31, 17, -15);
    ctx.stroke();
  } else if (category === 'shortbow' || category === 'longbow' || category === 'crossbow') {
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -8, 14, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.stroke();
    ctx.strokeStyle = c1;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -8, 14, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -20);
    ctx.lineTo(-7, 4);
    ctx.stroke();
  } else {
    // Runic Staff with Crescent Cradle & Glowing Gem Orb (Screenshot #7!)
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-1.8, -28, 3.6, 33);
    ctx.strokeRect(-1.8, -28, 3.6, 33);
    ctx.strokeStyle = c2;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -32, 7.5, 0.25 * Math.PI, 0.75 * Math.PI, true);
    ctx.stroke();
    ctx.fillStyle = c1;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -32, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-2, -34, 2, 2);
  }
  ctx.restore();
}

// === ADVANCED ARTICULATED HORSE & FANTASY MOUNT RENDERER ===
function drawAdvancedMount(
  ctx: CanvasRenderingContext2D,
  m: MountDef,
  walkDist: number,
  attackProgress: number,
  timeNow: number
): void {
  const gallopPhase = walkDist * 0.36;
  const strideA = Math.sin(gallopPhase);
  const strideB = Math.sin(gallopPhase + Math.PI * 0.65);
  const strideC = Math.sin(gallopPhase + Math.PI);
  const strideD = Math.sin(gallopPhase + Math.PI * 1.65);
  const tailWave = Math.sin(walkDist * 0.28 + timeNow * 0.004) * 3.5;
  const maneWave = Math.cos(walkDist * 0.3 + timeNow * 0.005) * 1.6;
  const rearLift = attackProgress > 0 ? Math.sin(attackProgress * Math.PI) * 4 : 0;

  const isRoyal = m.kind === 'royal_horse';
  const isWar = m.kind === 'warhorse';
  const isNightmare = m.id === 'obsidian_nightmare' || m.horseModel === 'inferno';
  const isVoid = m.horseModel === 'void';
  const isFrost = m.horseModel === 'frost';
  const isStorm = m.horseModel === 'storm';
  const isSeraph = m.horseModel === 'seraph';
  const isDappled = m.horseModel === 'dappled';
  const isEquine = m.kind === 'horse' || isWar || isRoyal;
  const resolvedMane =
    m.maneColor || (isRoyal ? '#e2e8f0' : isNightmare ? '#dc2626' : '#1c1917');

  ctx.save();
  ctx.translate(0, 5 - rearLift * 0.5);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.9;

  // Elemental Aura Ring & Pixel Sparks for Special Model Horses
  if (m.auraColor) {
    ctx.save();
    const pulse = 0.55 + Math.sin(timeNow * 0.006) * 0.2;
    ctx.globalAlpha = pulse * 0.48;
    ctx.strokeStyle = m.auraColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 17, 25, 7, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Orbiting elemental pixel motes
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = isVoid ? '#090612' : m.auraColor;
    for (let i = 0; i < 4; i++) {
      const ang = timeNow * 0.004 + i * (Math.PI / 2);
      const px = Math.cos(ang) * 20;
      const py = 2 + Math.sin(ang * 1.5) * 8;
      ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3);
      if (isVoid) {
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3);
      }
    }
    ctx.restore();
  }

  // Back-side legs first (darker depth shading)
  const backLegs: [number, number, string][] = [
    [-13, strideB, '#0f172a'],
    [12, strideD, '#0f172a'],
  ];
  for (const [lx, ph, shadowCol] of backLegs) {
    const hipX = lx + ph * 4.5;
    const kneeX = hipX - ph * 1.8;
    const hoofY = 17 - Math.max(0, ph) * 3;
    ctx.fillStyle = m.coatColor;
    ctx.beginPath();
    ctx.moveTo(lx - 2, 1);
    ctx.lineTo(kneeX - 1.5, 9);
    ctx.lineTo(hipX - 2, hoofY - 2);
    ctx.lineTo(hipX + 2.5, hoofY - 2);
    ctx.lineTo(kneeX + 2.5, 9);
    ctx.lineTo(lx + 3, 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    ctx.stroke();
    // Hoof + metal shoe
    ctx.fillStyle = isRoyal || isSeraph ? '#fde047' : isFrost ? '#38bdf8' : isVoid ? '#c084fc' : shadowCol;
    ctx.fillRect(hipX - 2.2, hoofY - 2, 4.8, 3);
    ctx.strokeRect(hipX - 2.2, hoofY - 2, 4.8, 3);
  }

  // Flowing multi-strand tail
  if (m.kind === 'dragon') {
    ctx.fillStyle = m.coatColor;
    ctx.beginPath();
    ctx.moveTo(-17, -2);
    ctx.quadraticCurveTo(-31, 4 + tailWave, -36, -3 + tailWave);
    ctx.lineTo(-32, 7 + tailWave);
    ctx.quadraticCurveTo(-24, 9, -16, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-36, -3 + tailWave);
    ctx.lineTo(-42, -5 + tailWave);
    ctx.lineTo(-33, 4 + tailWave);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = resolvedMane;
    ctx.beginPath();
    ctx.moveTo(-18, -7);
    ctx.quadraticCurveTo(-29, -3 + tailWave * 0.5, -31, 8 + tailWave);
    ctx.quadraticCurveTo(-26, 12 + tailWave, -22, 6 + tailWave * 0.4);
    ctx.quadraticCurveTo(-22, 1, -17, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (isRoyal || isNightmare || isVoid || isStorm || isFrost) {
      ctx.fillStyle = isSeraph || isRoyal ? '#fde047' : isFrost ? '#bae6fd' : isStorm ? '#fef08a' : isVoid ? '#e9d5ff' : '#f97316';
      ctx.fillRect(-29, 4 + tailWave, 4, 2.5);
    }
  }

  // Sculpted Equine / Beast Barrel & Haunches
  ctx.fillStyle = m.coatColor;
  ctx.beginPath();
  ctx.moveTo(-19, -5);
  ctx.quadraticCurveTo(-20, -12, -11, -11);
  ctx.lineTo(11, -12);
  ctx.quadraticCurveTo(19, -11, 19, -3);
  ctx.quadraticCurveTo(19, 6, 11, 6);
  ctx.lineTo(-12, 6);
  ctx.quadraticCurveTo(-19, 5, -19, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dappled spots pattern
  if (isDappled) {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(-13, -6, 3, 3);
    ctx.fillRect(-8, -2, 3, 2.5);
    ctx.fillRect(10, -5, 3, 3);
    ctx.fillRect(-15, 0, 2.5, 2.5);
  }

  // Muscle sheen & barrel highlight
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.ellipse(-9, -4, 6, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(10, -4, 5.5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Heraldic Caparison / Barding Skirt & Trim
  if (isEquine || m.kind === 'elder_stag') {
    ctx.fillStyle = m.saddleColor;
    ctx.beginPath();
    ctx.moveTo(-17, -11);
    ctx.lineTo(14, -11);
    ctx.lineTo(15, 2);
    ctx.lineTo(5, 5);
    ctx.lineTo(-7, 2);
    ctx.lineTo(-17, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isNightmare ? '#f97316' : isVoid ? '#d8b4fe' : isFrost ? '#bae6fd' : '#eab308';
    ctx.fillRect(-16, 0, 30, 2);
    ctx.fillStyle = isRoyal || isSeraph ? '#fef08a' : '#f8fafc';
    ctx.fillRect(-13, -7, 6, 4);
    if (isWar) {
      ctx.fillStyle = isNightmare ? '#334155' : isVoid ? '#1e1b4b' : '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(11, -11);
      ctx.lineTo(19, -6);
      ctx.lineTo(17, 3);
      ctx.lineTo(10, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isNightmare ? '#ef4444' : isVoid ? '#c084fc' : isStorm ? '#fde047' : '#e2e8f0';
      ctx.fillRect(14, -5, 2, 2);
      ctx.fillRect(14, -1, 2, 2);
    }
  }

  // Leather Saddle (Pommel & Cantle)
  ctx.fillStyle = '#451a03';
  ctx.fillRect(-9, -14, 16, 4.5);
  ctx.strokeRect(-9, -14, 16, 4.5);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-10, -16, 4, 4);
  ctx.fillRect(4, -15, 3, 3);

  // Arched Neck + Tapered Head + Ears + Bridle
  ctx.save();
  ctx.translate(12, -9);
  ctx.rotate(-rearLift * 0.05);

  if (isEquine) {
    ctx.fillStyle = resolvedMane;
    for (let i = 0; i < 4; i++) {
      const my = -3 - i * 4;
      const mx = -4 - i * 0.4 + Math.sin(walkDist * 0.35 + i) * 1.1;
      ctx.fillRect(mx, my, 5, 4);
      ctx.strokeRect(mx, my, 5, 4);
    }
  }

  ctx.fillStyle = m.coatColor;
  ctx.beginPath();
  ctx.moveTo(-2, 4);
  ctx.lineTo(2, -14);
  ctx.lineTo(10, -14);
  ctx.lineTo(7, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (isWar || isRoyal) {
    ctx.fillStyle = isRoyal || isSeraph ? '#fde047' : isNightmare ? '#475569' : isVoid ? '#581c87' : '#cbd5e1';
    ctx.fillRect(1, -13, 7, 3);
    ctx.fillRect(1, -9, 7, 3);
    ctx.fillRect(0, -5, 7, 3);
  }

  ctx.fillStyle = m.coatColor;
  ctx.beginPath();
  ctx.moveTo(0, -15);
  ctx.lineTo(8, -19);
  ctx.lineTo(18, -11 + maneWave * 0.25);
  ctx.lineTo(16, -6 + maneWave * 0.25);
  ctx.lineTo(5, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (m.kind === 'horse' || isRoyal) {
    ctx.fillStyle = isRoyal || isSeraph ? '#fde047' : '#f8fafc';
    ctx.fillRect(9, -16, 4, 2);
  }

  // Alert Equine Ears
  ctx.fillStyle = m.coatColor;
  ctx.beginPath();
  ctx.moveTo(2, -16);
  ctx.lineTo(4, -24);
  ctx.lineTo(7, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Chamfron head armor & Royal Feather Plume
  if (isWar || isRoyal) {
    ctx.fillStyle = isRoyal || isSeraph ? '#eab308' : isNightmare ? '#334155' : isVoid ? '#4c1d95' : '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(3, -17);
    ctx.lineTo(9, -19);
    ctx.lineTo(16, -12);
    ctx.lineTo(12, -10);
    ctx.lineTo(4, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (isRoyal) {
      ctx.fillStyle = isSeraph ? '#fef08a' : isFrost ? '#38bdf8' : '#dc2626';
      ctx.beginPath();
      ctx.moveTo(5, -19);
      ctx.quadraticCurveTo(0, -29, -7, -23 + maneWave);
      ctx.lineTo(2, -19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = isNightmare ? '#ef4444' : isStorm ? '#fde047' : isVoid ? '#d8b4fe' : '#e2e8f0';
      ctx.fillRect(7, -24, 2.5, 5);
    }
  } else if (m.kind === 'elder_stag') {
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, -18);
    ctx.lineTo(0, -32);
    ctx.moveTo(2, -25);
    ctx.lineTo(-4, -27);
    ctx.moveTo(6, -18);
    ctx.lineTo(13, -30);
    ctx.moveTo(10, -24);
    ctx.lineTo(16, -26);
    ctx.stroke();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.9;
  }

  // Unicorn / Seraph Horn
  if (m.hasHorn) {
    ctx.fillStyle = isVoid ? '#d8b4fe' : isSeraph ? '#fef08a' : '#f0abfc';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(11, -18);
    ctx.lineTo(19, -30);
    ctx.lineTo(14, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(15, -26, 2, 2);
  }

  // Expressive Eye & Glint + Nostril
  ctx.fillStyle = isNightmare ? '#ef4444' : isVoid ? '#d8b4fe' : isStorm ? '#fde047' : '#090d16';
  ctx.fillRect(8, -14, 3, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, -14, 1.2, 1.2);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(15, -10, 1.8, 1.8);

  ctx.strokeStyle = isRoyal || isSeraph ? '#fde047' : '#92400e';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(13, -9);
  ctx.lineTo(-10, -9);
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.fillRect(11, -10, 2.5, 2.5);
  ctx.restore();

  // Dragon Wings or Pegasus/Seraph Feathered Wings
  if (m.kind === 'dragon') {
    const wingFlap = Math.sin(timeNow * 0.01) * 9;
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(-2, -9);
    ctx.lineTo(-27, -33 + wingFlap);
    ctx.lineTo(-16, -22 + wingFlap);
    ctx.lineTo(-9, -24 + wingFlap * 0.7);
    ctx.lineTo(-4, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (m.hasWings) {
    const wingFlap = Math.sin(timeNow * 0.0085) * 7.5;
    ctx.fillStyle = isSeraph ? '#fef9c3' : '#f8fafc';
    ctx.strokeStyle = isSeraph ? '#ca8a04' : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.lineTo(-24, -31 + wingFlap);
    ctx.lineTo(-20, -20 + wingFlap * 0.8);
    ctx.lineTo(-14, -22 + wingFlap * 0.6);
    ctx.lineTo(-9, -14 + wingFlap * 0.4);
    ctx.lineTo(-3, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isSeraph ? '#fde047' : '#bae6fd';
    ctx.fillRect(-19, -25 + wingFlap * 0.8, 6, 3);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.9;
  }

  // Near-side Fore & Hind Articulated Galloping Legs
  const frontLegs: [number, number][] = [
    [-11, strideA],
    [13, strideC],
  ];
  for (const [lx, ph] of frontLegs) {
    const hoofX = lx + ph * 5.2;
    const kneeX = lx + ph * 2.2;
    const hoofY = 18 - Math.max(0, ph) * 3.8;
    ctx.fillStyle = m.coatColor;
    ctx.beginPath();
    ctx.moveTo(lx - 2.5, 0);
    ctx.lineTo(kneeX - 1.8, 10);
    ctx.lineTo(hoofX - 2.2, hoofY - 2);
    ctx.lineTo(hoofX + 2.6, hoofY - 2);
    ctx.lineTo(kneeX + 2.6, 10);
    ctx.lineTo(lx + 3.2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isWar || isRoyal) {
      ctx.fillStyle = isRoyal || isSeraph ? '#e2e8f0' : isNightmare ? '#dc2626' : isVoid ? '#a855f7' : '#94a3b8';
      ctx.fillRect(hoofX - 2.4, hoofY - 4.5, 5, 2.5);
    }

    ctx.fillStyle = isRoyal || isSeraph ? '#fde047' : isNightmare ? '#f97316' : isVoid ? '#d8b4fe' : isFrost ? '#38bdf8' : isStorm ? '#fef08a' : '#1e293b';
    ctx.fillRect(hoofX - 2.4, hoofY - 2, 5, 3.2);
    ctx.strokeRect(hoofX - 2.4, hoofY - 2, 5, 3.2);
  }

  ctx.restore();
}

function drawVoidPurplePixelAuraBack(
  ctx: CanvasRenderingContext2D,
  nowSec: number,
  isMounted: boolean
): void {
  ctx.save();
  const baseY = isMounted ? 20 : 12;
  const centerY = isMounted ? -16 : -6;
  const pulse = Math.sin(nowSec * 4.2);

  // 1. Deep Obsidian Void Shadow Pool & Pulsing Light-Purple Ground Ring
  ctx.fillStyle = 'rgba(4, 2, 10, 0.86)';
  ctx.beginPath();
  ctx.ellipse(0, baseY, (isMounted ? 31 : 21) + pulse * 1.5, (isMounted ? 10 : 8.5) + pulse * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, baseY, (isMounted ? 28 : 19) + pulse * 1.6, (isMounted ? 8.5 : 7.2) + pulse * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(233, 213, 255, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, baseY, (isMounted ? 22 : 14) - pulse * 1.1, (isMounted ? 6.2 : 5) - pulse * 0.35, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 2. Soft Abyssal Violet Back-Glow
  const auraGrad = ctx.createRadialGradient(0, centerY, 4, 0, centerY, isMounted ? 36 : 28);
  auraGrad.addColorStop(0, 'rgba(192, 132, 252, 0.28)');
  auraGrad.addColorStop(0.55, 'rgba(126, 34, 206, 0.16)');
  auraGrad.addColorStop(1, 'rgba(5, 2, 12, 0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(0, centerY, isMounted ? 36 : 28, 0, Math.PI * 2);
  ctx.fill();

  // 3. Pixel-Stepped Black Shadow Flames with Light-Purple Rims
  const flameCols = 7;
  for (let i = 0; i < flameCols; i++) {
    const phase = nowSec * 4.5 + i * 1.37;
    const fx = Math.round((i - (flameCols - 1) / 2) * 5.2 + Math.sin(phase * 0.9) * 1.6);
    const height = 14 + Math.sin(phase * 1.7) * 6 + (i === 3 ? 6 : 0);
    const fy = Math.round(baseY - 4 - height);

    // Light-purple outer flame edge
    ctx.fillStyle = i % 2 === 0 ? 'rgba(216, 180, 254, 0.55)' : 'rgba(192, 132, 252, 0.5)';
    ctx.fillRect(fx - 3, fy - 2, 6, Math.round(height));
    // Core Void Black flame body
    ctx.fillStyle = 'rgba(8, 4, 16, 0.88)';
    ctx.fillRect(fx - 2, fy, 4, Math.round(height - 1));
    // Bright lavender tip pixel
    if (Math.sin(phase * 2.1) > 0.1) {
      ctx.fillStyle = '#e9d5ff';
      ctx.fillRect(fx - 1, fy - 3, 2, 2);
    }
  }

  // 4. Rising & Orbiting Pixel Squares (Black + Light Purple, matching & elevating reference style)
  const backParticleCount = 22;
  for (let i = 0; i < backParticleCount; i++) {
    const seed = i * 19.31;
    const cycle = (nowSec * (0.52 + (i % 4) * 0.14) + seed * 0.17) % 1;
    const spreadX = Math.sin(seed * 2.3) * (isMounted ? 28 : 22) + Math.cos(nowSec * 2.2 + seed) * 3;
    const py = baseY + 6 - cycle * (isMounted ? 62 : 52);
    const px = Math.round(spreadX);
    const ipy = Math.round(py);
    const alpha = Math.sin(cycle * Math.PI);
    const sz = i % 5 === 0 ? 3.5 : i % 2 === 0 ? 2.8 : 2.2;

    ctx.globalAlpha = Math.max(0.15, alpha * 0.95);
    if (i % 3 === 0) {
      // Deep Void Black pixel square with light-purple glint edge
      ctx.fillStyle = '#07040e';
      ctx.fillRect(px, ipy, sz + 1, sz + 1);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(px, ipy, 1.5, 1.5);
    } else if (i % 3 === 1) {
      // Bright Light Purple glowing pixel square
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(px, ipy, sz, sz);
      ctx.fillStyle = '#f3e8ff';
      ctx.fillRect(px + 0.5, ipy + 0.5, Math.max(1, sz - 1.5), Math.max(1, sz - 1.5));
    } else {
      // Soft Lavender Ember square
      ctx.fillStyle = '#d8b4fe';
      ctx.fillRect(px, ipy, sz, sz);
    }
  }

  ctx.restore();
}

function drawVoidPurplePixelAuraFront(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  nowSec: number,
  isMounted: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  const baseY = isMounted ? 20 : 12;

  // Foreground floating black & light-purple pixel squares + cross sparkles
  const frontParticleCount = 12;
  for (let i = 0; i < frontParticleCount; i++) {
    const seed = i * 31.7 + 7.5;
    const cycle = (nowSec * (0.48 + (i % 3) * 0.16) + seed * 0.23) % 1;
    const px = Math.round(Math.cos(seed * 1.9 + nowSec * 0.9) * (isMounted ? 26 : 20));
    const py = Math.round(baseY + 8 - cycle * (isMounted ? 56 : 48));
    const alpha = Math.sin(cycle * Math.PI);
    ctx.globalAlpha = Math.max(0.2, alpha * 0.92);

    if (i % 4 === 0) {
      // Crisp 4-point light-purple pixel star glint
      ctx.fillStyle = '#e9d5ff';
      ctx.fillRect(px - 1, py - 3, 2, 6);
      ctx.fillRect(px - 3, py - 1, 6, 2);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(px - 1, py - 1, 2, 2);
    } else if (i % 2 === 0) {
      // Void Black pixel mote with subtle purple rim
      ctx.fillStyle = '#090512';
      ctx.fillRect(px, py, 3, 3);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(px + 2, py, 1, 1);
    } else {
      // Glowing Light Purple pixel square
      ctx.fillStyle = '#d8b4fe';
      ctx.fillRect(px, py, 2.6, 2.6);
    }
  }

  ctx.restore();
}

// === CHUNKY, EXPRESSIVE PIXEL-ART HERO & MOUNTS ===
export function drawHeroSprite(
  ctx: CanvasRenderingContext2D,
  params: {
    x: number;
    y: number;
    facing: number;
    walkDist: number;
    customization: CharacterCustomization;
    equipment: Partial<Record<EquipSlot, InventoryEntry>>;
    attackProgress: number;
    blocking: boolean;
    rolling: boolean;
    hitFlash: number;
    isMounted: boolean;
    mountId: string | null;
    squashX?: number;
    squashY?: number;
    hasVoidPurpleAura?: boolean;
    isDevilGiant?: boolean;
    isSitting?: boolean;
  }
): void {
  const {
    x,
    y,
    facing,
    walkDist,
    customization,
    equipment,
    attackProgress,
    blocking,
    rolling,
    hitFlash,
    isMounted,
    mountId,
    hasVoidPurpleAura,
    isDevilGiant,
    isSitting,
  } = params;

  const bob = isMounted ? Math.sin(walkDist * 0.36) * 1.8 : Math.sin(walkDist * 0.25) * 2.5;
  const flip = Math.cos(facing) < -0.15 ? -1 : 1;
  const nowSec = Date.now() * 0.001;

  const chestItem = equipment.chest ? ITEMS[equipment.chest.itemId] : null;
  const helmItem = equipment.helmet ? ITEMS[equipment.helmet.itemId] : null;
  const cloakItem = equipment.cloak ? ITEMS[equipment.cloak.itemId] : null;
  const shieldItem = equipment.shield ? ITEMS[equipment.shield.itemId] : null;
  const wepItem = equipment.mainWeapon ? ITEMS[equipment.mainWeapon.itemId] : null;

  ctx.save();
  ctx.translate(x, y);

  // Special Black & Light Purple Aura for shfshfhussain@gmail.com (back layer)
  if (hasVoidPurpleAura) {
    drawVoidPurplePixelAuraBack(ctx, nowSec, isMounted);
  }

  // Towering Devil Giant Ground Hell-Sigil & Demonic Crimson Aura
  if (isDevilGiant) {
    const pulse = Math.sin(nowSec * 6) * 2.5;
    const hellGrad = ctx.createRadialGradient(0, -10, 8, 0, -10, 62 + pulse);
    hellGrad.addColorStop(0, 'rgba(220, 38, 38, 0.42)');
    hellGrad.addColorStop(0.55, 'rgba(127, 29, 29, 0.24)');
    hellGrad.addColorStop(1, 'rgba(9, 13, 22, 0)');
    ctx.fillStyle = hellGrad;
    ctx.beginPath();
    ctx.arc(0, -10, 62 + pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 14, 34 + pulse, 12 + pulse * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ground shadow
  ctx.fillStyle = isDevilGiant ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(
    0,
    isMounted ? 21 : 13,
    (isMounted ? 27 : 14) * (isDevilGiant ? 2.1 : 1),
    (isMounted ? 7.5 : 6.5) * (isDevilGiant ? 1.85 : 1),
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  if (isDevilGiant) {
    ctx.translate(0, 13);
    ctx.scale(2.25, 2.25);
    ctx.translate(0, -13);
  }

  if (rolling) ctx.rotate(walkDist * 0.45);
  ctx.scale((params.squashX ?? 1) * flip, params.squashY ?? 1);

  ctx.strokeStyle = isDevilGiant ? '#1f060a' : '#090d16';
  ctx.lineWidth = 2;

  // === MOUNT RENDERING ===
  let riderOffsetY = 0;
  if (isMounted && mountId && MOUNTS[mountId]) {
    const m = MOUNTS[mountId];
    riderOffsetY = -15;
    drawAdvancedMount(ctx, m, walkDist, attackProgress, Date.now());
  }

  const race = isDevilGiant ? 'devil' : (customization.race || 'human');
  const raceHop = !isMounted && race === 'rabbit' ? Math.abs(Math.sin(walkDist * 0.34)) * 3.5 : 0;

  ctx.translate(0, riderOffsetY + bob - raceHop);

  // Race back silhouettes (Devil Bat Wings + Tail / Rabbit Cotton Tail / Shark Dorsal Fin)
  if (race === 'devil') {
    const flap = Math.sin(nowSec * 7 + walkDist * 0.1) * 4;
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(-22, -20 + flap);
    ctx.lineTo(-16, -6 + flap * 0.5);
    ctx.lineTo(-20, 4 + flap * 0.4);
    ctx.lineTo(-7, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.quadraticCurveTo(-18, 9, -19, 1);
    ctx.stroke();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
  } else if (race === 'rabbit') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(-11, 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (race === 'shark') {
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.lineTo(-18, -21);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Flowing Cape (billows further back when mounted!)
  ctx.fillStyle = cloakItem ? cloakItem.colorPrimary : customization.cloakColor;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(isMounted ? -22 : -15, isMounted ? 11 : 13);
  ctx.lineTo(isMounted ? -2 : 6, 13);
  ctx.lineTo(6, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Legs (sitting on Golden Throne, unmounted stride, OR mounted stirrup & rider boot!)
  if (isSitting) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-7, 5, 6, 6);
    ctx.strokeRect(-7, 5, 6, 6);
    ctx.fillRect(1, 5, 6, 6);
    ctx.strokeRect(1, 5, 6, 6);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-7, 9, 6, 3);
    ctx.fillRect(1, 9, 6, 3);
  } else if (!isMounted) {
    const stride = Math.sin(walkDist * 0.35) * 4;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-7 + stride, 6, 5, 8);
    ctx.strokeRect(-7 + stride, 6, 5, 8);
    ctx.fillRect(2 - stride, 6, 5, 8);
    ctx.strokeRect(2 - stride, 6, 5, 8);
  } else {
    // Seated rider leg + stirrup strap + steel boot
    ctx.fillStyle = '#334155';
    ctx.fillRect(-3, 5, 6, 9);
    ctx.strokeRect(-3, 5, 6, 9);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-3, 12, 8, 4);
    ctx.strokeRect(-3, 12, 8, 4);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-2, 11, 5, 2);
  }

  // Chunky Shaded Chest Armor + Pauldrons + Belt
  const bodyCol = hitFlash > 0 ? '#ffffff' : chestItem ? chestItem.colorPrimary : customization.tunicColor;
  const trimCol = chestItem ? chestItem.colorSecondary : '#eab308';
  ctx.fillStyle = bodyCol;
  ctx.fillRect(-9, -9, 18, 16);
  ctx.strokeRect(-9, -9, 18, 16);
  // Breastplate highlight
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(-6, -7, 8, 9);
  // Pauldrons
  ctx.fillStyle = trimCol;
  ctx.fillRect(-11, -9, 5, 7);
  ctx.strokeRect(-11, -9, 5, 7);
  ctx.fillRect(6, -9, 5, 7);
  ctx.strokeRect(6, -9, 5, 7);
  ctx.fillRect(-9, 3, 18, 3);

  // Chunky Expressive Head (Screenshot #1 proportions!)
  ctx.fillStyle = hitFlash > 0 ? '#ffffff' : customization.skinColor;
  ctx.fillRect(-8, -24, 16, 15);
  ctx.strokeRect(-8, -24, 16, 15);

  // Pointed Devil Ears (sticking cleanly out on both sides of head)
  if (race === 'devil') {
    ctx.fillStyle = hitFlash > 0 ? '#ffffff' : customization.skinColor;
    ctx.beginPath();
    ctx.moveTo(-8, -19);
    ctx.lineTo(-14, -22);
    ctx.lineTo(-8, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, -19);
    ctx.lineTo(14, -22);
    ctx.lineTo(8, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Eyes (race-tinted)
  ctx.fillStyle =
    race === 'rabbit'
      ? '#e11d48'
      : race === 'devil'
      ? '#fde047'
      : race === 'shark'
      ? '#38bdf8'
      : '#090d16';
  ctx.fillRect(2, -18, 2.5, 3);
  ctx.fillRect(-3, -18, 2.5, 3);

  // Shark Gill Slits & Jagged Tooth Grin
  if (race === 'shark') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-6, -15, 1.8, 3.5);
    ctx.fillRect(-3.5, -15, 1.8, 3.5);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(1, -13, 6, 2.5);
  }

  // Facial Style (0: Clean, 1: Battle Scar, 2: Royal Beard)
  if (customization.faceStyle === 1) {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(1, -21, 1.5, 8);
    ctx.fillRect(2, -17, 1.5, 3);
  } else if (customization.faceStyle === 2) {
    ctx.fillStyle = customization.hairColor;
    ctx.fillRect(-7, -13, 14, 5);
    ctx.fillRect(-4, -9, 8, 3);
    ctx.strokeRect(-7, -13, 14, 5);
  }

  // Helmet OR Hair
  if (helmItem && !customization.hideHelmet) {
    ctx.fillStyle = helmItem.colorPrimary;
    ctx.fillRect(-9, -27, 18, 16);
    ctx.strokeRect(-9, -27, 18, 16);
    // Steel shading strip
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-7, -25, 6, 12);
    // T-visor slit
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-2, -18, 9, 2.5);
    ctx.fillRect(1, -18, 2.5, 6);
    if (helmItem.id === 'royal_crown_helm') {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-8, -32, 16, 5);
      ctx.strokeRect(-8, -32, 16, 5);
    } else if (helmItem.id === 'horned_dreadhelm') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-13, -34, 4, 9);
      ctx.fillRect(9, -34, 4, 9);
    }
  } else {
    ctx.fillStyle = customization.hairColor;
    if (customization.hairStyle === 0) {
      // Short Crop
      ctx.fillRect(-9, -27, 18, 6);
      ctx.strokeRect(-9, -27, 18, 6);
    } else if (customization.hairStyle === 1) {
      // Noble Sweep
      ctx.fillRect(-9, -28, 18, 7);
      ctx.strokeRect(-9, -28, 18, 7);
      ctx.fillRect(-9, -22, 4, 10);
      ctx.fillRect(4, -22, 4, 4);
    } else if (customization.hairStyle === 2 || customization.gender === 'female') {
      // Long Flowing
      ctx.fillRect(-9, -28, 18, 7);
      ctx.strokeRect(-9, -28, 18, 7);
      ctx.fillRect(-10, -23, 5, 16);
      ctx.strokeRect(-10, -23, 5, 16);
      ctx.fillRect(5, -22, 4, 11);
    } else {
      // Warrior Braid / Topknot Crest
      ctx.fillRect(-9, -27, 18, 6);
      ctx.strokeRect(-9, -27, 18, 6);
      ctx.fillRect(-4, -32, 8, 6);
      ctx.strokeRect(-4, -32, 8, 6);
      ctx.fillRect(-10, -22, 3, 13);
    }
  }

  // Prominent Race Headwear Crown Features (Rabbit Ears / Devil Horns / Shark Dorsal Crest)
  if (race === 'rabbit') {
    const earTwitch = Math.sin(nowSec * 5 + walkDist * 0.08) * 1.4;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-6, -39 + earTwitch, 4.5, 14);
    ctx.strokeRect(-6, -39 + earTwitch, 4.5, 14);
    ctx.fillRect(2, -38 - earTwitch * 0.5, 4.5, 13);
    ctx.strokeRect(2, -38 - earTwitch * 0.5, 4.5, 13);
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(-4.6, -36 + earTwitch, 2, 9);
    ctx.fillRect(3.2, -35 - earTwitch * 0.5, 2, 8);
  } else if (race === 'devil') {
    ctx.fillStyle = isDevilGiant ? '#dc2626' : '#18181b';
    ctx.beginPath();
    ctx.moveTo(-6, -25);
    ctx.lineTo(isDevilGiant ? -16 : -12, isDevilGiant ? -41 : -36);
    ctx.lineTo(-3, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -25);
    ctx.lineTo(isDevilGiant ? 14 : 10, isDevilGiant ? -41 : -36);
    ctx.lineTo(7, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (isDevilGiant) {
      // Glowing demonic brow crown & fiery eye flare
      ctx.fillStyle = '#fde047';
      ctx.fillRect(2, -18, 3, 3.2);
      ctx.fillRect(-3.5, -18, 3, 3.2);
    }
  } else if (race === 'shark') {
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.moveTo(-2, -25);
    ctx.lineTo(-8, -36);
    ctx.lineTo(5, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Quartered Knight Kite Shield in off-hand (Screenshot #1!)
  if (shieldItem) {
    ctx.save();
    ctx.translate(blocking ? 11 : 8, blocking ? -4 : 0);
    ctx.fillStyle = shieldItem.colorPrimary;
    ctx.fillRect(-5, -8, 10, 14);
    ctx.strokeRect(-5, -8, 10, 14);
    ctx.fillStyle = shieldItem.colorSecondary;
    ctx.fillRect(-5, -8, 5, 7);
    ctx.fillRect(0, -1, 5, 7);
    ctx.restore();
  }

  // === VISIBLY ATTACHED WEAPON IN HAND ===
  const wepCat: WeaponCategory = wepItem?.weaponCategory || 'shortsword';
  const c1 = wepItem?.colorPrimary || '#e2e8f0';
  const c2 = wepItem?.colorSecondary || '#eab308';
  ctx.save();
  ctx.translate(9, -2);
  let swingAngle = 0.25;
  if (attackProgress > 0) {
    if (wepCat === 'spear' || wepCat === 'halberd' || wepCat === 'dagger') {
      const thrust = Math.sin(attackProgress * Math.PI) * 18;
      ctx.translate(thrust, 0);
      swingAngle = Math.PI / 2;
    } else if (wepCat.includes('bow')) {
      swingAngle = Math.PI / 2 - 0.12;
    } else {
      swingAngle = -1.35 + attackProgress * 3.7;
    }
  } else if (blocking) {
    swingAngle = -0.35;
  }
  ctx.rotate(swingAngle);
  drawWeaponInHand(ctx, wepCat, c1, c2, 1.18);
  ctx.restore();

  ctx.restore();

  // Foreground floating pixel sparks for shfshfhussain@gmail.com aura
  if (hasVoidPurpleAura) {
    drawVoidPurplePixelAuraFront(ctx, x, y, nowSec, isMounted);
  }
}

// === ENEMIES & BOSSES (Screenshots #1 & #7 Style!) ===
export function drawEnemySprite(ctx: CanvasRenderingContext2D, e: EnemyInstance, time: number): void {
  const bob = Math.sin(e.walkDist * 0.28) * 2.2;
  const flip = Math.cos(e.facing) < -0.15 ? -1 : 1;

  ctx.save();
  ctx.translate(e.x, e.y);

  if (e.state === 'dead') {
    ctx.globalAlpha = Math.max(0, e.koTimer / 0.45);
    ctx.rotate((1 - ctx.globalAlpha) * 1.4 * flip);
  }

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, e.size * 0.9, e.size * 1.0, e.size * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.scale(flip, 1);
  ctx.translate(0, bob);

  if (e.isBoss) {
    const auraPulse = 0.4 + Math.sin(time * 5) * 0.25;
    ctx.fillStyle = `${e.colorAccent}33`;
    ctx.beginPath();
    ctx.arc(0, 4, e.size * 1.6 + Math.sin(time * 3) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = e.colorAccent;
    ctx.globalAlpha = auraPulse;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const flash = e.hitFlash > 0;
  const bodyCol = flash ? '#ffffff' : e.colorBody;
  const accCol = flash ? '#ffffff' : e.colorAccent;

  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.2;

  if (e.archetypeId === 'boss_ancient_dragon') {
    const wing = Math.sin(time * 6) * 14;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.lineTo(-52, -46 + wing);
    ctx.lineTo(-26, -10 + wing * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(16, -29, 26, 18);
    ctx.strokeRect(16, -29, 26, 18);
    ctx.fillStyle = accCol;
    ctx.fillRect(12, -39, 7, 11);
    ctx.fillRect(30, -23, 6, 4);
  } else if (e.archetypeId === 'boss_shadow_knight') {
    // Screenshot #7 Left: Horned Spiked Obsidian Armor, Crimson-Lined Black Cape, Red Orb Scepter + Greatsword
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(-16, -16);
    ctx.lineTo(-30, 22);
    ctx.lineTo(14, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.lineTo(-23, 20);
    ctx.lineTo(-10, 20);
    ctx.closePath();
    ctx.fill();

    // Segmented Obsidian Armor
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-15, -16, 30, 32);
    ctx.strokeRect(-15, -16, 30, 32);
    // Spiked Pauldrons
    ctx.beginPath();
    ctx.moveTo(-24, -22);
    ctx.lineTo(-10, -14);
    ctx.lineTo(-16, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Horned Crown Helm + Ruby Forehead Gem + Scarlet Eyes
    ctx.fillRect(-13, -34, 26, 19);
    ctx.strokeRect(-13, -34, 26, 19);
    ctx.fillStyle = accCol;
    ctx.fillRect(-17, -45, 6, 13);
    ctx.fillRect(11, -45, 6, 13);
    ctx.fillRect(-2, -32, 4, 4);
    ctx.fillRect(-7, -27, 5, 3);
    ctx.fillRect(3, -27, 5, 3);

    // Dual-wield: Orb Scepter (back) + Silver Greatsword (front)
    ctx.save();
    ctx.translate(-15, 0);
    ctx.rotate(-0.2);
    drawWeaponInHand(ctx, 'dark_staff', '#ef4444', '#94a3b8', 1.15);
    ctx.restore();
    ctx.save();
    ctx.translate(16, -2);
    ctx.rotate(e.state === 'attack' ? 1.65 : 0.35);
    drawWeaponInHand(ctx, 'greatsword', '#e2e8f0', '#dc2626', 1.28);
    ctx.restore();
  } else if (e.archetypeId === 'boss_lich_king') {
    // Screenshot #7 Center: Violet Robes, Broad Wizard Hat, Silver Hair, Glowing Violet Orb Staff + Curved Blade
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-14, -14, 28, 30);
    ctx.strokeRect(-14, -14, 28, 30);
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(-14, -2, 28, 4);
    // Silver hair
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-14, -22, 6, 16);
    ctx.fillRect(8, -22, 6, 16);
    // Wizard Hat with Magenta Band
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.moveTo(-4, -50);
    ctx.lineTo(-24, -22);
    ctx.lineTo(24, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(-16, -26, 32, 4);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-5, -19, 3, 3);
    ctx.fillRect(3, -19, 3, 3);

    ctx.save();
    ctx.translate(-15, 0);
    drawWeaponInHand(ctx, 'longsword', '#cbd5e1', '#a855f7', 1.1);
    ctx.restore();
    ctx.save();
    ctx.translate(16, -2);
    drawWeaponInHand(ctx, 'dark_staff', accCol, '#fde047', 1.25);
    ctx.restore();
  } else if (e.archetypeId === 'boss_forest_guardian') {
    // Screenshot #7 Right: Horned Bleached Skull Mask, Golden Fur Mantle, Flame Staff + Cleaver
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-17, -14, 34, 14);
    ctx.strokeRect(-17, -14, 34, 14);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-12, 0, 24, 18);
    ctx.strokeRect(-12, 0, 24, 18);
    // Horned Skull
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-13, -32, 26, 19);
    ctx.strokeRect(-13, -32, 26, 19);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-21, -43, 8, 13);
    ctx.fillRect(13, -43, 8, 13);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(-6, -25, 5, 4);
    ctx.fillRect(4, -25, 5, 4);
    ctx.save();
    ctx.translate(-16, 2);
    ctx.rotate(-0.3);
    drawWeaponInHand(ctx, 'axe', '#cbd5e1', '#78350f', 1.15);
    ctx.restore();
    ctx.save();
    ctx.translate(16, 0);
    drawWeaponInHand(ctx, 'fire_staff', '#f97316', '#fde047', 1.25);
    ctx.restore();
  } else if (e.archetypeId === 'boss_frozen_titan') {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-20, -28, 40, 48);
    ctx.strokeRect(-20, -28, 40, 48);
    ctx.fillStyle = accCol;
    ctx.fillRect(-14, -42, 28, 16);
    ctx.strokeRect(-14, -42, 28, 16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(2, -36, 6, 4);
    ctx.save();
    ctx.translate(20, -4);
    ctx.rotate(e.state === 'attack' ? 1.5 : 0.3);
    drawWeaponInHand(ctx, 'hammer', '#7dd3fc', '#1e3a8a', 1.4);
    ctx.restore();
  } else if (e.archetypeId === 'boss_bandit_warlord') {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(-15, -15, 30, 30);
    ctx.strokeRect(-15, -15, 30, 30);
    ctx.fillStyle = accCol;
    ctx.fillRect(-12, -30, 24, 15);
    ctx.strokeRect(-12, -30, 24, 15);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-4, -38, 8, 9);
    ctx.save();
    ctx.translate(15, -2);
    ctx.rotate(e.state === 'attack' ? 1.5 : 0.3);
    drawWeaponInHand(ctx, 'greatsword', '#e2e8f0', '#fbbf24', 1.25);
    ctx.restore();
  } else if (e.archetypeId === 'boss_kraken_lord') {
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.ellipse(0, -6, 26, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accCol;
    for (const tx of [-20, -10, 0, 10, 20]) {
      ctx.fillRect(tx - 3, 10, 6, 14 + Math.sin(time * 5 + tx) * 4);
    }
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-10, -14, 5, 4);
    ctx.fillRect(5, -14, 5, 4);
    ctx.save();
    ctx.translate(20, -2);
    drawWeaponInHand(ctx, 'spear', '#38bdf8', '#fde047', 1.3);
    ctx.restore();
  } else if (e.archetypeId === 'boss_sand_pharaoh') {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-15, -16, 30, 32);
    ctx.strokeRect(-15, -16, 30, 32);
    ctx.fillStyle = accCol;
    ctx.fillRect(-14, -36, 28, 20);
    ctx.strokeRect(-14, -36, 28, 20);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-6, -28, 5, 3);
    ctx.fillRect(3, -28, 5, 3);
    ctx.save();
    ctx.translate(16, -2);
    drawWeaponInHand(ctx, 'longsword', '#fde047', '#b45309', 1.3);
    ctx.restore();
  } else if (e.archetypeId === 'boss_abyssal_behemoth') {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-22, -26, 44, 48);
    ctx.strokeRect(-22, -26, 44, 48);
    ctx.fillStyle = accCol;
    ctx.fillRect(-14, -40, 28, 16);
    ctx.strokeRect(-14, -40, 28, 16);
    ctx.fillRect(-20, -48, 6, 10);
    ctx.fillRect(14, -48, 6, 10);
    ctx.save();
    ctx.translate(22, -4);
    drawWeaponInHand(ctx, 'greataxe', '#f97316', '#fde047', 1.45);
    ctx.restore();
  } else if (e.archetypeId === 'boss_void_sovereign') {
    // Astral Void Sovereign Aura + Crown + Dual Mythic Blades
    ctx.fillStyle = 'rgba(168, 85, 247, 0.25)';
    ctx.beginPath();
    ctx.arc(0, -10, 42 + Math.sin(time * 5) * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-18, -22, 36, 42);
    ctx.strokeRect(-18, -22, 36, 42);
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(-18, -8, 36, 5);
    ctx.fillStyle = accCol;
    ctx.fillRect(-14, -42, 28, 18);
    ctx.strokeRect(-14, -42, 28, 18);
    ctx.fillRect(-14, -52, 6, 12);
    ctx.fillRect(-3, -55, 6, 15);
    ctx.fillRect(8, -52, 6, 12);
    ctx.save();
    ctx.translate(-18, 0);
    drawWeaponInHand(ctx, 'dark_staff', '#e879f9', '#fde047', 1.35);
    ctx.restore();
    ctx.save();
    ctx.translate(18, -4);
    ctx.rotate(e.state === 'attack' ? 1.65 : 0.3);
    drawWeaponInHand(ctx, 'greatsword', '#fde047', '#a855f7', 1.45);
    ctx.restore();
  } else if (e.archetypeId === 'dire_wolf' || e.archetypeId === 'desert_scorpion') {
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-14, -7, 28, 13);
    ctx.strokeRect(-14, -7, 28, 13);
    ctx.fillRect(9, -15, 11, 11);
    ctx.strokeRect(9, -15, 11, 11);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(15, -12, 3, 3);
  } else {
    const s = (e.size / 14) * 1.18;
    ctx.scale(s, s);
    ctx.fillStyle = bodyCol;
    ctx.fillRect(-8, -8, 16, 17);
    ctx.strokeRect(-8, -8, 16, 17);
    ctx.fillRect(-7, -21, 14, 13);
    ctx.strokeRect(-7, -21, 14, 13);
    ctx.fillStyle = e.element === 'shadow' || e.element === 'fire' ? '#f43f5e' : '#f8fafc';
    ctx.fillRect(1, -16, 3, 3);
    ctx.fillStyle = accCol;
    ctx.fillRect(-8, -23, 16, 5);

    if (e.shieldUp) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(5, -7, 8, 13);
      ctx.strokeRect(5, -7, 8, 13);
    }

    ctx.save();
    ctx.translate(8, -1);
    ctx.rotate(e.state === 'attack' ? 1.5 : 0.3);
    const cat: WeaponCategory =
      e.policy === 'kiter' ? 'shortbow' : e.policy === 'caster' ? 'dark_staff' : e.policy === 'shielded' ? 'axe' : 'shortsword';
    drawWeaponInHand(ctx, cat, accCol, '#78350f', 1.0);
    ctx.restore();
  }

  ctx.restore();

  if (!e.isBoss && e.hp < e.maxHp && e.state !== 'dead') {
    const bw = 34;
    const bx = e.x - bw / 2;
    const by = e.y - e.size - 22;
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, 5);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 3);
  }
}

// === CRISP WEAPON & ITEM ICONS (Screenshots #2 & #3!) ===
export function getItemIconUrl(itemId: string): string {
  const existing = iconCache.get(itemId);
  if (existing) return existing;
  const item = ITEMS[itemId];
  const [c, ctx] = makeCanvas(48, 48);

  if (!item) return c.toDataURL();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(2, 2, 44, 44);
  ctx.strokeStyle = 'rgba(200, 157, 84, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(2, 2, 44, 44);

  if (item.category === 'weapon' && item.weaponCategory) {
    ctx.save();
    ctx.translate(14, 36);
    ctx.rotate(Math.PI / 4);
    drawWeaponInHand(ctx, item.weaponCategory, item.colorPrimary, item.colorSecondary, 0.96);
    ctx.restore();
  } else if (item.category === 'consumable') {
    ctx.fillStyle = '#090d16';
    ctx.fillRect(17, 7, 14, 7);
    ctx.fillStyle = item.colorPrimary;
    ctx.beginPath();
    ctx.arc(24, 28, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = item.colorSecondary;
    ctx.fillRect(18, 21, 5, 5);
  } else if (item.equipSlot === 'helmet') {
    ctx.fillStyle = item.colorPrimary;
    ctx.fillRect(12, 12, 24, 22);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, 24, 22);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(15, 22, 18, 4);
  } else if (item.equipSlot === 'shield') {
    ctx.fillStyle = item.colorPrimary;
    ctx.fillRect(12, 10, 24, 28);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 10, 24, 28);
    ctx.fillStyle = item.colorSecondary;
    ctx.fillRect(12, 10, 12, 14);
    ctx.fillRect(24, 24, 12, 14);
  } else if (item.category === 'armor') {
    ctx.fillStyle = item.colorPrimary;
    ctx.fillRect(11, 11, 26, 26);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
    ctx.strokeRect(11, 11, 26, 26);
    ctx.fillStyle = item.colorSecondary;
    ctx.fillRect(16, 17, 16, 6);
  } else {
    ctx.fillStyle = item.colorPrimary;
    ctx.beginPath();
    ctx.arc(24, 24, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = item.colorSecondary;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  const url = c.toDataURL();
  iconCache.set(itemId, url);
  return url;
}

export function renderMountPreview(
  ctx: CanvasRenderingContext2D,
  mountId: string,
  width: number,
  height: number,
  timeNow = Date.now(),
  walkDist = 0
): void {
  const m = MOUNTS[mountId];
  ctx.clearRect(0, 0, width, height);
  if (!m) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(width * 0.5, height * 0.56);
  const scale = Math.min(width, height) / 72;
  ctx.scale(scale, scale);
  drawAdvancedMount(ctx, m, walkDist, 0, timeNow);
  ctx.restore();
}

export function getMountIconUrl(mountId: string): string {
  const cacheKey = `mount_${mountId}`;
  const existing = iconCache.get(cacheKey);
  if (existing) return existing;
  const m = MOUNTS[mountId];
  const [c, ctx] = makeCanvas(56, 56);
  if (!m) return c.toDataURL();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(2, 2, 52, 52);
  ctx.strokeStyle = m.auraColor ? m.auraColor : 'rgba(200, 157, 84, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(2, 2, 52, 52);

  renderMountPreview(ctx, mountId, 56, 56, 400, 2);
  const url = c.toDataURL();
  iconCache.set(cacheKey, url);
  return url;
}

export function drawTamedCompanion(
  ctx: CanvasRenderingContext2D,
  comp: CompanionDef,
  x: number,
  y: number,
  timeSec: number
): void {
  const bob = Math.sin(timeSec * 4.5) * 3.5;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + bob));

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 10 - bob * 0.5, 7, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Aura glow
  ctx.fillStyle = `${comp.colorAccent}33`;
  ctx.beginPath();
  ctx.arc(0, 0, comp.size * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 1.8;

  if (comp.element === 'wind' || comp.element === 'dragon' || comp.element === 'ice') {
    const flap = Math.sin(timeSec * 12) * 3.5;
    ctx.fillStyle = comp.colorAccent;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(-14, -7 + flap);
    ctx.lineTo(-9, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(14, -7 + flap);
    ctx.lineTo(9, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Body
  ctx.fillStyle = comp.colorBody;
  ctx.beginPath();
  ctx.arc(0, 0, comp.size * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (comp.element === 'shadow') {
    // Cat ears
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.lineTo(-8, -12);
    ctx.lineTo(-2, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, -5);
    ctx.lineTo(8, -12);
    ctx.lineTo(2, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Eyes
  ctx.fillStyle = '#fde047';
  ctx.fillRect(-4, -2, 2.5, 2.5);
  ctx.fillRect(1.5, -2, 2.5, 2.5);

  ctx.restore();
}

export function getCompanionIconUrl(companionId: string): string {
  const cacheKey = `comp_${companionId}`;
  const existing = iconCache.get(cacheKey);
  if (existing) return existing;
  const comp = COMPANIONS[companionId];
  const [c, ctx] = makeCanvas(48, 48);
  if (!comp) return c.toDataURL();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(2, 2, 44, 44);
  ctx.strokeStyle = comp.colorAccent;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(2, 2, 44, 44);

  drawTamedCompanion(ctx, comp, 24, 26, 0.5);
  const url = c.toDataURL();
  iconCache.set(cacheKey, url);
  return url;
}

// === AUTONOMOUS LIVING ADVENTURER SPRITES (4 RACES: HUMAN / RABBIT / DEVIL / SHARK) ===
export function drawWorldAgentSprite(
  ctx: CanvasRenderingContext2D,
  agent: WorldAgentState,
  isMyGuard: boolean,
  time: number
): void {
  const profile = AGENT_RACE_PROFILES[agent.race] || AGENT_RACE_PROFILES.human;
  const flip = Math.cos(agent.facing) < -0.15 ? -1 : 1;
  const stride = Math.sin(agent.walkDist * 0.36) * 4;
  const hopBob =
    agent.race === 'rabbit'
      ? Math.abs(Math.sin(agent.walkDist * 0.32)) * 4.5
      : Math.sin(agent.walkDist * 0.25) * 2.2;

  ctx.save();
  ctx.translate(agent.x, agent.y);

  if (agent.combatState === 'reviving') {
    ctx.globalAlpha = 0.45 + Math.sin(time * 10) * 0.2;
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 13, 14, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Personal Guard golden/emerald crest aura ring
  if (isMyGuard || agent.guardOwnerId) {
    ctx.save();
    ctx.strokeStyle = isMyGuard ? '#fde047' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 12, 17, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.scale(flip, 1);
  ctx.translate(0, -hopBob);
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2;

  // Race-specific back features (Wings / Dorsal Fin / Tail)
  if (agent.race === 'devil') {
    const flap = Math.sin(time * 7 + agent.walkDist * 0.1) * 4;
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.moveTo(-6, -6);
    ctx.lineTo(-22, -20 + flap);
    ctx.lineTo(-16, -6 + flap * 0.5);
    ctx.lineTo(-20, 4 + flap * 0.4);
    ctx.lineTo(-7, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Forked devil tail
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7, 5);
    ctx.quadraticCurveTo(-18, 9, -19, 1);
    ctx.stroke();
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2;
  } else if (agent.race === 'rabbit') {
    // Fluffy cotton tail
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(-10, 5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (agent.race === 'shark') {
    // Tall Shark Dorsal Fin & Tail Fin
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.lineTo(-17, -20);
    ctx.lineTo(-10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Cloak
  ctx.fillStyle = agent.cloakColor || profile.cloakColor;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(-14, 12);
  ctx.lineTo(5, 12);
  ctx.lineTo(5, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Legs
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-7 + stride, 6, 5, 8);
  ctx.strokeRect(-7 + stride, 6, 5, 8);
  ctx.fillRect(2 - stride, 6, 5, 8);
  ctx.strokeRect(2 - stride, 6, 5, 8);

  // Chest Armor
  const bodyColor = agent.hitFlash > 0 ? '#ffffff' : agent.tunicColor || profile.tunicColor;
  ctx.fillStyle = bodyColor;
  ctx.fillRect(-9, -9, 18, 16);
  ctx.strokeRect(-9, -9, 18, 16);
  ctx.fillStyle = profile.accentColor;
  ctx.fillRect(-11, -9, 5, 6);
  ctx.strokeRect(-11, -9, 5, 6);
  ctx.fillRect(6, -9, 5, 6);
  ctx.strokeRect(6, -9, 5, 6);

  // Head
  ctx.fillStyle = agent.hitFlash > 0 ? '#ffffff' : profile.skinColor;
  ctx.fillRect(-8, -24, 16, 15);
  ctx.strokeRect(-8, -24, 16, 15);

  // Race-specific Head / Ears / Horns / Fin
  if (agent.race === 'rabbit') {
    const earTwitch = Math.sin(time * 5 + agent.x) * 1.4;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-6, -38 + earTwitch, 4.5, 14);
    ctx.strokeRect(-6, -38 + earTwitch, 4.5, 14);
    ctx.fillRect(2, -37 - earTwitch * 0.5, 4.5, 13);
    ctx.strokeRect(2, -37 - earTwitch * 0.5, 4.5, 13);
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(-4.5, -35 + earTwitch, 2, 9);
    ctx.fillRect(3.2, -34 - earTwitch * 0.5, 2, 8);
    // Cute ruby eyes & whiskers
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(2, -18, 2.6, 3);
    ctx.fillRect(-3, -18, 2.6, 3);
  } else if (agent.race === 'devil') {
    // Curved obsidian/crimson horns
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(-6, -24);
    ctx.lineTo(-12, -35);
    ctx.lineTo(-3, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -24);
    ctx.lineTo(10, -35);
    ctx.lineTo(7, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glowing amber ember eyes
    ctx.fillStyle = '#fde047';
    ctx.fillRect(2, -18, 3, 2.5);
    ctx.fillRect(-3, -18, 3, 2.5);
  } else if (agent.race === 'shark') {
    // Head dorsal crest fin
    ctx.fillStyle = '#0369a1';
    ctx.beginPath();
    ctx.moveTo(-2, -24);
    ctx.lineTo(-7, -34);
    ctx.lineTo(4, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Gill slits + sharp grin + fierce yellow eye
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-6, -15, 2, 4);
    ctx.fillRect(-3, -15, 2, 4);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(1, -13, 6, 3);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(3, -19, 3, 3);
  } else {
    // Human Adventurer Hair & Steel Brow
    ctx.fillStyle = agent.hairColor || profile.hairColor;
    ctx.fillRect(-9, -27, 18, 7);
    ctx.strokeRect(-9, -27, 18, 7);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(2, -18, 2.5, 3);
    ctx.fillRect(-3, -18, 2.5, 3);
  }

  // Off-hand Shield (if equipped)
  if (agent.shieldId && ITEMS[agent.shieldId]) {
    const sh = ITEMS[agent.shieldId];
    ctx.fillStyle = sh.colorPrimary;
    ctx.fillRect(4, -7, 8, 12);
    ctx.strokeRect(4, -7, 8, 12);
  }

  // Weapon in hand
  const wepItem = ITEMS[agent.weaponId];
  const wepCat: WeaponCategory = wepItem?.weaponCategory || 'shortsword';
  ctx.save();
  ctx.translate(9, -2);
  const swingAngle =
    agent.attackProgress > 0 ? -1.3 + agent.attackProgress * 3.6 : 0.25;
  ctx.rotate(swingAngle);
  drawWeaponInHand(
    ctx,
    wepCat,
    wepItem?.colorPrimary || '#e2e8f0',
    wepItem?.colorSecondary || profile.accentColor,
    1.12
  );
  ctx.restore();

  ctx.restore(); // unflip

  // Player-style HP bar & Authentic Adventurer Nameplate (NO "BOT" label!)
  const headTopOffset = agent.race === 'human' ? 0 : 8;
  const barW = 34;
  const barY = -36 - headTopOffset;
  const hpPct = Math.max(0, Math.min(1, agent.hp / Math.max(1, agent.maxHp)));
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-barW / 2 - 1, barY, barW + 2, 5);
  ctx.fillStyle = agent.combatState === 'reviving' ? '#a855f7' : isMyGuard ? '#fde047' : '#4ade80';
  ctx.fillRect(-barW / 2, barY + 1, barW * hpPct, 3);

  if (agent.brainMode === 'grind' && !isMyGuard && agent.level < 800) {
    const reqXp = Math.max(1, getAgentXpToNext(agent.level));
    const xpPct = Math.max(0, Math.min(1, agent.xp / reqXp));
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-barW / 2 - 1, barY + 5, barW + 2, 3);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-barW / 2, barY + 5.5, barW * xpPct, 2);
  }

  const nameY = barY - 5;
  ctx.font = 'bold 10px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3;
  const tagPrefix = isMyGuard
    ? '[GUARD] '
    : agent.guardOwnerId
    ? `[ALLY] `
    : '';
  const nameplate = `${tagPrefix}${agent.name} (Lv ${agent.level})`;
  ctx.strokeText(nameplate, 0, nameY);
  ctx.fillStyle = isMyGuard ? '#fde047' : agent.brainMode === 'pvp_hunt' ? '#fca5a5' : '#67e8f9';
  ctx.fillText(nameplate, 0, nameY);

  // Mentor / Dialogue Floating Speech Bubble
  if (agent.speechBubble && agent.speechTimer > 0) {
    const msg = agent.speechBubble;
    ctx.font = 'bold 10px Plus Jakarta Sans, sans-serif';
    const textW = Math.min(240, ctx.measureText(msg).width + 16);
    const bx = -textW / 2;
    const by = nameY - 30;
    ctx.fillStyle = 'rgba(11, 15, 25, 0.94)';
    ctx.strokeStyle = isMyGuard ? '#fde047' : '#c89d54';
    ctx.lineWidth = 1.5;
    ctx.fillRect(bx, by, textW, 20);
    ctx.strokeRect(bx, by, textW, 20);
    // Speech pointer tail
    ctx.beginPath();
    ctx.moveTo(-4, by + 20);
    ctx.lineTo(0, by + 25);
    ctx.lineTo(4, by + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(msg, 0, by + 13.5, textW - 8);
  }

  ctx.restore();
}

// === UCHIHA SHARINGAN CANVAS RETICLE ("ERORA" SKILL) ===
export function drawSharinganEmblem(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  spin: number
): void {
  ctx.save();
  ctx.translate(x, y);

  // Crimson iris
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = Math.max(1.5, radius * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner ring
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = Math.max(1, radius * 0.08);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  // 3 Sharingan tomoe
  ctx.fillStyle = '#090d16';
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    const tx = Math.cos(a) * radius * 0.56;
    const ty = Math.sin(a) * radius * 0.56;
    ctx.beginPath();
    ctx.arc(tx, ty, radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pupil
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawHeavenBirdSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  time: number,
  scale = 1
): void {
  const flap = Math.sin(time * 24 + x * 0.05) * 9;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Celestial radiant aura
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(253, 224, 71, 0.45)';
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'source-over';
  // Left & Right golden wings
  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.quadraticCurveTo(-8, -14 - flap, -20, -6 - flap * 0.6);
  ctx.lineTo(-7, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.quadraticCurveTo(-8, 14 + flap, -20, 6 + flap * 0.6);
  ctx.lineTo(-7, -2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dove / Phoenix Body & Golden Beak
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(2, 0, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(11, -2);
  ctx.lineTo(17, 0);
  ctx.lineTo(11, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawHeavenGoldenThrone(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  occupied: boolean,
  time: number
): void {
  ctx.save();
  ctx.translate(wx, wy);
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.2;

  // Radiant Dais Halo
  ctx.fillStyle = `rgba(250, 204, 21, ${occupied ? 0.36 : 0.2 * pulse})`;
  ctx.beginPath();
  ctx.ellipse(0, 4, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // White-Marble & Gold Steps
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-26, -6, 52, 22);
  ctx.strokeRect(-26, -6, 52, 22);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(-22, -3, 44, 16);

  // High Ornamental Golden Throne Backrest & Sun Rays
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-16, -34, 32, 34);
  ctx.strokeRect(-16, -34, 32, 34);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-12, -30, 24, 24);
  // Royal Crown Crest Top
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.moveTo(-14, -34);
  ctx.lineTo(-8, -44);
  ctx.lineTo(0, -37);
  ctx.lineTo(8, -44);
  ctx.lineTo(14, -34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson Velvet Cushion & Golden Armrests
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(-12, -4, 24, 10);
  ctx.strokeRect(-12, -4, 24, 10);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(-18, -8, 6, 16);
  ctx.strokeRect(-18, -8, 6, 16);
  ctx.fillRect(12, -8, 6, 16);
  ctx.strokeRect(12, -8, 6, 16);

  ctx.font = 'bold 9px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3;
  const label = occupied ? 'SOVEREIGN THRONE (SEATED)' : "OWNER'S GOLDEN THRONE";
  ctx.strokeText(label, 0, -50);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(label, 0, -50);
  ctx.restore();
}

export function drawHeavenGuardSprite(
  ctx: CanvasRenderingContext2D,
  guard: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    facing: number;
    walkDist: number;
    saluteTimer: number;
    attackProgress: number;
    hitFlash: number;
    name: string;
    speechBubble?: string | null;
  },
  time: number
): void {
  const bob = Math.sin(guard.walkDist * 0.26) * 1.8;
  const flip = Math.cos(guard.facing) < -0.15 ? -1 : 1;
  ctx.save();
  ctx.translate(guard.x, guard.y);

  // Soft Golden Protector Halo Ring
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 12, 13, 6, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.scale(flip, 1);
  ctx.translate(0, bob);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 1.8;

  // White Angelic Cloak
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-7, -8);
  ctx.lineTo(-14, 12);
  ctx.lineTo(5, 12);
  ctx.lineTo(6, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Legs
  const stride = Math.sin(guard.walkDist * 0.35) * 3.5;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(-6 + stride, 5, 4.5, 8);
  ctx.strokeRect(-6 + stride, 5, 4.5, 8);
  ctx.fillRect(1.5 - stride, 5, 4.5, 8);
  ctx.strokeRect(1.5 - stride, 5, 4.5, 8);

  // White & Gold Plate Armor
  ctx.fillStyle = guard.hitFlash > 0 ? '#fef08a' : '#f8fafc';
  ctx.fillRect(-8, -9, 16, 15);
  ctx.strokeRect(-8, -9, 16, 15);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-10, -9, 4, 6);
  ctx.strokeRect(-10, -9, 4, 6);
  ctx.fillRect(6, -9, 4, 6);
  ctx.strokeRect(6, -9, 4, 6);
  ctx.fillRect(-8, 2, 16, 3);

  // Golden Winged Helmet
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-7, -23, 14, 14);
  ctx.strokeRect(-7, -23, 14, 14);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-8, -26, 16, 5);
  ctx.strokeRect(-8, -26, 16, 5);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-1, -18, 7, 2.5);
  // Golden Plume Crest
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(-2, -26);
  ctx.lineTo(-8, -34);
  ctx.lineTo(4, -26);
  ctx.closePath();
  ctx.fill();

  // Floating Golden Halo Above Head
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -35 + Math.sin(time * 4) * 1.2, 8, 2.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Golden Halberd / Salute Pose
  ctx.save();
  const armAng =
    guard.saluteTimer > 0
      ? -1.1
      : guard.attackProgress > 0
      ? Math.sin(guard.attackProgress * Math.PI) * 1.25 - 0.5
      : -0.2;
  ctx.translate(7, -3);
  ctx.rotate(armAng);
  ctx.fillStyle = '#ca8a04';
  ctx.fillRect(-1.5, -18, 3, 28);
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(7, -18);
  ctx.lineTo(0, -14);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Golden Shield on off-hand
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#92400e';
  ctx.fillRect(-12, -6, 6, 11);
  ctx.strokeRect(-12, -6, 6, 11);
  ctx.restore();

  // Guard HP Bar & Name
  const barW = 30;
  const pct = Math.max(0, Math.min(1, guard.hp / Math.max(1, guard.maxHp)));
  ctx.fillStyle = '#090d16';
  ctx.fillRect(-barW / 2 - 1, -43, barW + 2, 4);
  ctx.fillStyle = '#fde047';
  ctx.fillRect(-barW / 2, -42, barW * pct, 2);

  ctx.font = 'bold 9px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 3;
  ctx.strokeText(guard.name, 0, 23);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(guard.name, 0, 23);

  // Royal Guard Speech Bubble (Welcome / Salute!)
  if (guard.speechBubble) {
    ctx.font = 'bold 10px Plus Jakarta Sans, sans-serif';
    const tw = Math.min(220, ctx.measureText(guard.speechBubble).width + 14);
    ctx.fillStyle = 'rgba(255, 251, 235, 0.96)';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-tw / 2, -64, tw, 17);
    ctx.strokeRect(-tw / 2, -64, tw, 17);
    ctx.fillStyle = '#78350f';
    ctx.fillText(guard.speechBubble, 0, -52);
  }
  ctx.restore();
}

