import { ITEMS, MOUNTS } from './data';
import { hash2D } from './rules';
import {
  CharacterCustomization,
  EnemyInstance,
  EquipSlot,
  InventoryEntry,
  Landmark,
  TileType,
  WeaponCategory,
} from './types';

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

    // Animated Royal Banner
    const wave = Math.sin(time * 4.5) * 3;
    ctx.fillStyle = isDark ? '#dc2626' : '#eab308';
    ctx.fillRect(0, -166, 2, 16);
    ctx.beginPath();
    ctx.moveTo(2, -166);
    ctx.lineTo(24, -160 + wave);
    ctx.lineTo(2, -154);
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

// === CHUNKY, EXPRESSIVE PIXEL-ART HERO & MOUNTS (Screenshot #1 Style!) ===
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
  } = params;

  const bob = Math.sin(walkDist * 0.25) * 2.5;
  const flip = Math.cos(facing) < -0.15 ? -1 : 1;

  const chestItem = equipment.chest ? ITEMS[equipment.chest.itemId] : null;
  const helmItem = equipment.helmet ? ITEMS[equipment.helmet.itemId] : null;
  const cloakItem = equipment.cloak ? ITEMS[equipment.cloak.itemId] : null;
  const shieldItem = equipment.shield ? ITEMS[equipment.shield.itemId] : null;
  const wepItem = equipment.mainWeapon ? ITEMS[equipment.mainWeapon.itemId] : null;

  ctx.save();
  ctx.translate(x, y);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, isMounted ? 18 : 13, isMounted ? 23 : 14, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (rolling) ctx.rotate(walkDist * 0.45);
  ctx.scale((params.squashX ?? 1) * flip, params.squashY ?? 1);

  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2;

  // === MOUNT RENDERING (Matching Screenshot #1 Outlined Steeds!) ===
  let riderOffsetY = 0;
  if (isMounted && mountId && MOUNTS[mountId]) {
    const m = MOUNTS[mountId];
    riderOffsetY = -13;
    const legSwing = Math.sin(walkDist * 0.34) * 5;

    ctx.save();
    ctx.translate(0, 5 + bob * 0.5);

    // Flowing Horse Tail
    ctx.fillStyle = '#090d16';
    ctx.fillRect(-20, -6, 6, 12);

    // 4 Articulated Legs
    for (const [lx, off] of [
      [-13, legSwing],
      [-5, -legSwing],
      [7, -legSwing],
      [14, legSwing],
    ] as [number, number][]) {
      ctx.fillStyle = m.coatColor;
      ctx.fillRect(lx + off * 0.5, 5, 4.5, 11);
      ctx.strokeRect(lx + off * 0.5, 5, 4.5, 11);
    }

    // Mount Barrel Body
    ctx.fillStyle = m.coatColor;
    ctx.fillRect(-17, -10, 34, 17);
    ctx.strokeRect(-17, -10, 34, 17);

    // Heraldic Barding Caparison (Screenshot #1!)
    ctx.fillStyle = m.saddleColor;
    ctx.fillRect(-14, -10, 26, 14);
    ctx.strokeRect(-14, -10, 26, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-7, -6, 11, 5);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-14, 1, 26, 2);

    // Neck & Shaded Head
    ctx.fillStyle = m.coatColor;
    ctx.fillRect(10, -21, 15, 14);
    ctx.strokeRect(10, -21, 15, 14);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(19, -18, 2.5, 2.5);
    // Ears
    ctx.fillStyle = m.coatColor;
    ctx.fillRect(12, -25, 3, 4);
    ctx.strokeRect(12, -25, 3, 4);

    if (m.kind === 'warhorse' || m.kind === 'royal_horse') {
      // Steel chanfron head-armor & golden bridle!
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(12, -21, 12, 8);
      ctx.strokeRect(12, -21, 12, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(15, -13, 9, 2);
    } else if (m.kind === 'elder_stag') {
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(15, -21);
      ctx.lineTo(11, -34);
      ctx.moveTo(18, -21);
      ctx.lineTo(25, -32);
      ctx.stroke();
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;
    } else if (m.kind === 'dragon') {
      const wingFlap = Math.sin(Date.now() * 0.01) * 8;
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-4, -7);
      ctx.lineTo(-24, -28 + wingFlap);
      ctx.lineTo(-8, -19 + wingFlap);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.translate(0, riderOffsetY + bob);

  // Flowing Cape
  ctx.fillStyle = cloakItem ? cloakItem.colorPrimary : customization.cloakColor;
  ctx.beginPath();
  ctx.moveTo(-8, -8);
  ctx.lineTo(-15, 13);
  ctx.lineTo(6, 13);
  ctx.lineTo(6, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Legs (unmounted)
  if (!isMounted) {
    const stride = Math.sin(walkDist * 0.35) * 4;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-7 + stride, 6, 5, 8);
    ctx.strokeRect(-7 + stride, 6, 5, 8);
    ctx.fillRect(2 - stride, 6, 5, 8);
    ctx.strokeRect(2 - stride, 6, 5, 8);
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

  // Eyes
  ctx.fillStyle = '#090d16';
  ctx.fillRect(2, -18, 2.5, 3);
  ctx.fillRect(-3, -18, 2.5, 3);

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
