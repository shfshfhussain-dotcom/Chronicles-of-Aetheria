import React, { useEffect, useRef, useState } from 'react';
import { Check, Dices, Eye, EyeOff, Lock, RotateCw, Save, Shield, Sparkles, Sword, Zap } from 'lucide-react';
import { audioManager } from '../game/audio';
import {
  PLAYER_RACES,
  RACE_ADVANTAGES,
  RACE_SPIN_COST_GOLD,
  getRaceSpinCost,
  normalizeUnlockedRaces,
  performRaceSpin,
  sanitizePlayerRace,
} from '../game/rules';
import { drawHeroSprite } from '../game/sprites';
import { CharacterCustomization, EquipSlot, InventoryEntry, PlayerRace } from '../game/types';
import { useFirebase } from './FirebaseProvider';

export const ORIGIN_CLASSES: {
  id: CharacterCustomization['originClass'];
  name: string;
  weaponId: string;
  weapon: string;
  bonus: string;
}[] = [
  { id: 'knight', name: 'Dawnkeep Knight', weaponId: 'dawnwatch_shortsword', weapon: 'Shortsword & Kite Shield', bonus: '+3 STR · +2 VIT' },
  { id: 'ranger', name: 'Elderwood Ranger', weaponId: 'oak_hunter_bow', weapon: 'Oakwood Hunter Bow', bonus: '+4 AGI · High Crit' },
  { id: 'arcanist', name: 'Flame Arcanist', weaponId: 'sacred_flame_staff', weapon: 'Sacred Flame Staff', bonus: '+5 INT · Solar Fire' },
  { id: 'reaver', name: 'Northern Reaver', weaponId: 'frostbeard_axe', weapon: 'Frostbeard Battle Axe', bonus: '+4 STR · Heavy Cleave' },
];

const FANTASY_NAMES = [
  'Alden',
  'Seraphina',
  'Kaelen',
  'Isolde',
  'Thorne',
  'Vaelis',
  'Rowan',
  'Lyra',
  'Caspian',
  'Freya',
  'Alaric',
  'Elara',
  'Garrick',
  'Sylva',
];

const HAIR_STYLES = ['Short Crop', 'Noble Sweep', 'Long Flowing', 'Battle Braid'];
const FACE_STYLES = ['Clean Noble', 'Battle Scar', 'Royal Beard'];
const SKIN_TONES = ['#fde0c8', '#f5d0b5', '#e2b28a', '#c68b59', '#8d5524', '#5c3818'];
const HAIR_COLORS = ['#92400e', '#18181b', '#eab308', '#dc2626', '#cbd5e1', '#7c3aed', '#0f766e'];
const TUNIC_COLORS = ['#1d4ed8', '#991b1b', '#15803d', '#6d28d9', '#b45309', '#334155'];
const CLOAK_COLORS = ['#b91c1c', '#1d4ed8', '#15803d', '#6d28d9', '#18181b', '#ca8a04'];

const RACE_WHEEL_CENTER_DEG: Record<PlayerRace, number> = {
  human: 45,
  rabbit: 135,
  devil: 225,
  shark: 315,
};

function formatGoldCompact(gold: number): string {
  if (gold >= 1_000_000_000) return `${(gold / 1_000_000_000).toFixed(2)}B`;
  if (gold >= 1_000_000) return `${(gold / 1_000_000).toFixed(1)}M`;
  return gold.toLocaleString();
}

interface HeroPreviewCanvasProps {
  customization: CharacterCustomization;
  equipment?: Partial<Record<EquipSlot, InventoryEntry>>;
}

export const HeroPreviewCanvas: React.FC<HeroPreviewCanvasProps> = ({ customization, equipment }) => {
  const { isSuperAdmin } = useFirebase();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let lastDraw = 0;
    const origin = ORIGIN_CLASSES.find((o) => o.id === customization.originClass) || ORIGIN_CLASSES[0];
    const previewEquip: Partial<Record<EquipSlot, InventoryEntry>> = equipment || {
      mainWeapon: { instanceId: 'prev_w', itemId: origin.weaponId, quantity: 1, upgradeLevel: 0 },
      shield:
        customization.originClass === 'knight'
          ? { instanceId: 'prev_s', itemId: 'oak_kite_shield', quantity: 1, upgradeLevel: 0 }
          : undefined,
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (lastDraw && now - lastDraw < 48) return;
      lastDraw = now;

      const t = now * 0.001;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Subtle pedestal radial glow (Void Black & Light Purple for shfshfhussain@gmail.com)
      const grad = ctx.createRadialGradient(canvas.width / 2, canvas.height * 0.68, 6, canvas.width / 2, canvas.height * 0.68, 60);
      if (isSuperAdmin) {
        grad.addColorStop(0, 'rgba(192, 132, 252, 0.34)');
        grad.addColorStop(0.55, 'rgba(88, 28, 135, 0.22)');
        grad.addColorStop(1, 'rgba(5, 2, 10, 0.92)');
      } else {
        grad.addColorStop(0, 'rgba(200, 157, 84, 0.25)');
        grad.addColorStop(1, 'rgba(11, 14, 20, 0)');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(canvas.width / 2, canvas.height * 0.64);
      ctx.scale(2.7, 2.7);
      drawHeroSprite(ctx, {
        x: 0,
        y: 0,
        facing: Math.sin(t * 0.8) * 0.5,
        walkDist: t * 14,
        customization,
        equipment: previewEquip,
        attackProgress: 0,
        blocking: false,
        rolling: false,
        hitFlash: 0,
        isMounted: false,
        mountId: null,
        hasVoidPurpleAura: isSuperAdmin,
      });
      ctx.restore();
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [customization, equipment, isSuperAdmin]);

  return (
    <canvas
      ref={canvasRef}
      width={156}
      height={164}
      className="block w-[156px] h-[164px] bg-[#090d16] border border-[#c89d54]/35 rounded-sm pixelated shrink-0"
    />
  );
};

interface CharacterEditorProps {
  value: CharacterCustomization;
  onChange: (next: CharacterCustomization) => void;
  equipment?: Partial<Record<EquipSlot, InventoryEntry>>;
  allowClassSelection?: boolean;
  allowRaceSelection?: boolean;
  availableGold?: number;
  onSpendSpinGold?: (cost: number, updatedCustom: CharacterCustomization) => void | Promise<void>;
  onSaveProfile?: (custom: CharacterCustomization) => void;
  onEmbark?: (custom: CharacterCustomization) => void;
  embarkLabel?: string;
  saveLabel?: string;
}

export const CharacterEditor: React.FC<CharacterEditorProps> = ({
  value,
  onChange,
  equipment,
  allowClassSelection = true,
  allowRaceSelection = true,
  availableGold = 0,
  onSpendSpinGold,
  onSaveProfile,
  onEmbark,
  embarkLabel,
  saveLabel = 'Save Hero Profile',
}) => {
  const [wheelAngle, setWheelAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [spinMessage, setSpinMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const spinTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      spinTimersRef.current.forEach((id) => window.clearTimeout(id));
      spinTimersRef.current = [];
    };
  }, []);

  const activeRace = sanitizePlayerRace(value.race);
  const unlockedRaces = normalizeUnlockedRaces(value.unlockedRaces);
  const spinsUsed = Math.max(0, Math.floor(value.raceSpinsUsed || 0));
  const nextSpinCost = getRaceSpinCost(spinsUsed);
  const allUnlocked = PLAYER_RACES.every((r) => unlockedRaces.includes(r));

  const handleSpinRace = () => {
    if (spinning) return;
    audioManager.unlock();
    const outcome = performRaceSpin(unlockedRaces, spinsUsed, availableGold);
    if (!outcome.ok) {
      setSpinMessage({ kind: 'err', text: outcome.reason || 'Unable to spin race.' });
      return;
    }

    setSpinning(true);
    setSpinMessage(null);
    spinTimersRef.current.forEach((id) => window.clearTimeout(id));
    spinTimersRef.current = [];

    // Rotate wheel so chosen race slice lands squarely under top 12-o'clock pointer
    const sliceCenter = RACE_WHEEL_CENTER_DEG[outcome.wonRace];
    const jitter = (Math.random() - 0.5) * 26;
    const targetMod = (360 - ((sliceCenter + jitter) % 360) + 360) % 360;
    const currentMod = ((wheelAngle % 360) + 360) % 360;
    const deltaMod = (targetMod - currentMod + 360) % 360;
    const finalAngle = wheelAngle + 1440 + deltaMod;
    setWheelAngle(finalAngle);

    [90, 210, 350, 510, 690, 890, 1110].forEach((ms) => {
      spinTimersRef.current.push(window.setTimeout(() => audioManager.playRaceSpinTick(), ms));
    });

    const finishId = window.setTimeout(() => {
      const updatedCustom: CharacterCustomization = {
        ...value,
        race: outcome.wonRace,
        unlockedRaces: outcome.nextUnlocked,
        raceSpinsUsed: outcome.nextSpinsUsed,
      };
      onChange(updatedCustom);
      if (onSpendSpinGold) {
        void onSpendSpinGold(outcome.cost, updatedCustom);
      }
      audioManager.playRaceUnlockFanfare();
      const raceMeta = RACE_ADVANTAGES[outcome.wonRace];
      setSpinMessage({
        kind: 'ok',
        text: `Unlocked & Equipped ${raceMeta.name} Race! (${raceMeta.passiveLabel})`,
      });
      setSpinning(false);
    }, 1400);
    spinTimersRef.current.push(finishId);
  };

  const randomizeHero = () => {
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    onChange({
      ...value,
      name: pick(FANTASY_NAMES),
      gender: Math.random() > 0.5 ? 'male' : 'female',
      hairStyle: Math.floor(Math.random() * HAIR_STYLES.length),
      faceStyle: Math.floor(Math.random() * FACE_STYLES.length),
      hairColor: pick(HAIR_COLORS),
      skinColor: pick(SKIN_TONES),
      tunicColor: pick(TUNIC_COLORS),
      cloakColor: pick(CLOAK_COLORS),
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Preview + Name + Stature + Face */}
      <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
        <div className="flex flex-col items-center gap-2 shrink-0">
          <HeroPreviewCanvas customization={value} equipment={equipment} />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={randomizeHero}
              className="px-2.5 py-1 bg-[#141a24] hover:bg-[#1f293d] border border-[#c89d54]/35 text-[11px] text-[#c89d54] rounded-sm flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Randomize</span>
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...value, hideHelmet: !value.hideHelmet })}
              className="px-2.5 py-1 bg-[#141a24] hover:bg-[#1f293d] border border-[#334155] text-[11px] text-[#cbd5e1] rounded-sm flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Toggle helmet visibility to showcase hair & face"
            >
              {value.hideHelmet ? <Eye className="w-3.5 h-3.5 text-[#fde047]" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{value.hideHelmet ? 'Hair Visible' : 'Helmet On'}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 w-full space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="hero-name" className="block text-xs text-[#c89d54] mb-1">
                Character Name
              </label>
              <input
                id="hero-name"
                type="text"
                maxLength={18}
                value={value.name}
                placeholder="Enter Hero Name"
                onChange={(e) => onChange({ ...value, name: e.target.value })}
                onBlur={() => {
                  if (!value.name.trim()) onChange({ ...value, name: 'Alden' });
                }}
                className="w-full px-3 py-2 bg-[#0b0e14] border border-[#c89d54]/45 text-sm text-[#f3ead8] rounded-sm focus:outline-none focus:border-[#fde047]"
              />
            </div>

            <div>
              <span className="block text-xs text-[#c89d54] mb-1">Stature</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['male', 'female'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onChange({ ...value, gender: g })}
                    className={`py-2 text-xs font-medium rounded-sm border cursor-pointer capitalize whitespace-nowrap transition-colors ${
                      value.gender === g
                        ? 'bg-[#c89d54] text-[#0b0e14] border-[#c89d54] font-bold'
                        : 'bg-[#0b0e14] text-[#cbd5e1] border-[#334155] hover:border-[#c89d54]/40'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Hair Style */}
          <div>
            <span className="block text-xs text-[#c89d54] mb-1">Hair Style</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {HAIR_STYLES.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChange({ ...value, hairStyle: idx })}
                  className={`px-2 py-1.5 text-[11px] rounded-sm border cursor-pointer whitespace-nowrap transition-colors ${
                    value.hairStyle === idx
                      ? 'bg-[#1f293d] border-[#c89d54] text-[#fde047] font-semibold'
                      : 'bg-[#0b0e14] border-[#334155] text-[#cbd5e1] hover:border-[#c89d54]/40'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Face Feature */}
          <div>
            <span className="block text-xs text-[#c89d54] mb-1">Face &amp; Visage</span>
            <div className="grid grid-cols-3 gap-1.5">
              {FACE_STYLES.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChange({ ...value, faceStyle: idx })}
                  className={`px-2 py-1.5 text-[11px] rounded-sm border cursor-pointer whitespace-nowrap transition-colors ${
                    value.faceStyle === idx
                      ? 'bg-[#1f293d] border-[#c89d54] text-[#fde047] font-semibold'
                      : 'bg-[#0b0e14] border-[#334155] text-[#cbd5e1] hover:border-[#c89d54]/40'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Swatches: Skin, Hair, Tunic, Cloak */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
        <div>
          <span className="block text-[11px] text-[#c89d54] mb-1">Skin Tone</span>
          <div className="flex flex-wrap gap-1.5">
            {SKIN_TONES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Skin tone ${c}`}
                onClick={() => onChange({ ...value, skinColor: c })}
                className={`w-5 h-5 rounded-sm border cursor-pointer transition-transform ${
                  value.skinColor === c ? 'border-white scale-115 ring-1 ring-[#fde047]' : 'border-black/60'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[11px] text-[#c89d54] mb-1">Hair Color</span>
          <div className="flex flex-wrap gap-1.5">
            {HAIR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Hair color ${c}`}
                onClick={() => onChange({ ...value, hairColor: c })}
                className={`w-5 h-5 rounded-sm border cursor-pointer transition-transform ${
                  value.hairColor === c ? 'border-white scale-115 ring-1 ring-[#fde047]' : 'border-black/60'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[11px] text-[#c89d54] mb-1">Tunic &amp; Armor</span>
          <div className="flex flex-wrap gap-1.5">
            {TUNIC_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Tunic color ${c}`}
                onClick={() => onChange({ ...value, tunicColor: c })}
                className={`w-5 h-5 rounded-sm border cursor-pointer transition-transform ${
                  value.tunicColor === c ? 'border-white scale-115 ring-1 ring-[#fde047]' : 'border-black/60'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[11px] text-[#c89d54] mb-1">Cloak</span>
          <div className="flex flex-wrap gap-1.5">
            {CLOAK_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cloak color ${c}`}
                onClick={() => onChange({ ...value, cloakColor: c })}
                className={`w-5 h-5 rounded-sm border cursor-pointer transition-transform ${
                  value.cloakColor === c ? 'border-white scale-115 ring-1 ring-[#fde047]' : 'border-black/60'
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Race Spin-to-Unlock Wheel & Advantages */}
      {allowRaceSelection && (
        <div className="p-3 bg-[#090d16] border border-[#c89d54]/40 rounded-sm space-y-3" data-testid="race-selector-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#c89d54]/20 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#fde047]">
              <Zap className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Hero Bloodline &amp; Race Spin ({unlockedRaces.length}/4 Unlocked)</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono-num">
              <span className="text-[#94a3b8]">Gold:</span>
              <span className="text-[#fde047] font-bold">{formatGoldCompact(availableGold)}g</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            {/* Animated 4-Quadrant Roulette Wheel */}
            <div className="flex flex-col items-center gap-2 shrink-0">
              <div className="relative w-32 h-32">
                {/* Top Pointer Triangle */}
                <div
                  className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[7px] border-r-[7px] border-t-[11px] border-l-transparent border-r-transparent border-t-[#fde047]"
                  aria-hidden="true"
                />
                <div
                  className="w-32 h-32 rounded-full border-4 border-[#c89d54] shadow-[0_0_24px_rgba(200,157,84,0.28)] relative overflow-hidden"
                  style={{
                    background:
                      'conic-gradient(from 0deg, #ca8a04 0deg 90deg, #0284c7 90deg 180deg, #b91c1c 180deg 270deg, #0369a1 270deg 360deg)',
                    transform: `rotate(${wheelAngle}deg)`,
                    transition: spinning ? 'transform 1.38s cubic-bezier(0.14, 0.85, 0.22, 1)' : 'none',
                  }}
                >
                  {/* Quadrant Dividers */}
                  <div className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[#090d16]/85" />
                  <div className="absolute inset-x-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-[#090d16]/85" />
                  {/* Labels aligned inside each 90deg quadrant */}
                  <span className="absolute top-[22%] right-[16%] text-[9px] font-display font-extrabold text-[#fef9c3] drop-shadow">
                    HUMAN
                  </span>
                  <span className="absolute bottom-[22%] right-[15%] text-[9px] font-display font-extrabold text-[#e0f2fe] drop-shadow">
                    RABBIT
                  </span>
                  <span className="absolute bottom-[22%] left-[18%] text-[9px] font-display font-extrabold text-[#fee2e2] drop-shadow">
                    DEVIL
                  </span>
                  <span className="absolute top-[22%] left-[17%] text-[9px] font-display font-extrabold text-[#bae6fd] drop-shadow">
                    SHARK
                  </span>
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#090d16] border-2 border-[#fde047]" />
                </div>
              </div>

              <button
                type="button"
                data-testid="spin-race-btn"
                disabled={spinning || allUnlocked}
                onClick={handleSpinRace}
                className={`px-3 py-1.5 rounded-sm border text-[11px] font-display font-bold tracking-wide flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  allUnlocked
                    ? 'bg-[#14532d]/45 border-[#22c55e]/50 text-[#86efac] cursor-default'
                    : nextSpinCost === 0
                    ? 'bg-gradient-to-r from-[#ca8a04] to-[#eab308] hover:from-[#eab308] hover:to-[#fde047] border-[#fef08a] text-[#0b0e14]'
                    : availableGold >= RACE_SPIN_COST_GOLD
                    ? 'bg-[#991b1b] hover:bg-[#b91c1c] border-[#f87171] text-white'
                    : 'bg-[#1e293b] border-[#475569] text-[#94a3b8]'
                }`}
              >
                <RotateCw className={`w-3.5 h-3.5 ${spinning ? 'animate-spin' : ''}`} />
                <span>
                  {allUnlocked
                    ? 'All Races Unlocked'
                    : spinning
                    ? 'Spinning Fate...'
                    : nextSpinCost === 0
                    ? 'SPIN FREE (1st Spin)'
                    : 'SPIN RACE · 150M GOLD'}
                </span>
              </button>
              <div className="text-[10px] text-[#94a3b8] text-center leading-tight">
                {allUnlocked
                  ? 'Switch between any race below.'
                  : spinsUsed === 0
                  ? 'First spin is FREE · Next spins cost 150M Gold'
                  : `Unlock remaining race: ${RACE_SPIN_COST_GOLD.toLocaleString()} Gold`}
              </div>
            </div>

            {/* 4 Race Advantage Cards */}
            <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PLAYER_RACES.map((rId) => {
                const meta = RACE_ADVANTAGES[rId];
                const isUnlocked = rId === 'human' || unlockedRaces.includes(rId) || rId === activeRace;
                const isSelected = isUnlocked && activeRace === rId;
                return (
                  <button
                    key={rId}
                    type="button"
                    data-testid={`race-card-${rId}`}
                    onClick={() => {
                      if (!isUnlocked) {
                        setSpinMessage({
                          kind: 'err',
                          text: `${meta.name} Race is locked! Spin the Race Wheel to unlock it.`,
                        });
                        return;
                      }
                      const nextUnlocked = normalizeUnlockedRaces([
                        ...unlockedRaces,
                        ...(rId !== 'human' ? [rId] : []),
                      ]);
                      const updatedCustom: CharacterCustomization = {
                        ...value,
                        race: rId,
                        unlockedRaces: nextUnlocked,
                      };
                      onChange(updatedCustom);
                      if (onSpendSpinGold) {
                        void onSpendSpinGold(0, updatedCustom);
                      }
                      setSpinMessage({ kind: 'ok', text: `Equipped & Saved ${meta.name} Race.` });
                    }}
                    className={`p-2 text-left rounded-sm border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1a2234] text-[#f3ead8] ring-1'
                        : isUnlocked
                        ? 'bg-[#0f141e] border-[#334155] text-[#cbd5e1] hover:border-[#c89d54]/60'
                        : 'bg-[#090c12] border-[#1e293b] text-[#64748b] opacity-80 hover:opacity-100'
                    }`}
                    style={
                      isSelected
                        ? { borderColor: meta.accentColor, boxShadow: `0 0 12px ${meta.accentColor}25` }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span className="text-xs font-display font-bold flex items-center gap-1" style={{ color: meta.accentColor }}>
                        {meta.name}
                      </span>
                      {isSelected ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold bg-[#14532d]/70 text-[#86efac] rounded-[2px]">
                          <Check className="w-2.5 h-2.5" /> Active
                        </span>
                      ) : isUnlocked ? (
                        <span className="text-[9px] font-semibold text-[#cbd5e1]">Unlocked</span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[9px] text-[#94a3b8]">
                          <Lock className="w-2.5 h-2.5" /> Spin
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-semibold text-[#e2e8f0]">{meta.passiveLabel}</div>
                    <div className="mt-1 space-y-0.5">
                      {meta.skills.map((sk) => (
                        <div key={sk.id} className="text-[9px] leading-snug text-[#94a3b8]">
                          <span className="font-mono-num font-bold" style={{ color: meta.accentColor }}>
                            [{sk.keyHint}]
                          </span>{' '}
                          <span className="text-[#cbd5e1] font-semibold">{sk.name}:</span> {sk.description}
                        </div>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {spinMessage && (
            <div
              className={`px-3 py-1.5 rounded-sm border text-xs ${
                spinMessage.kind === 'ok'
                  ? 'bg-[#14532d]/45 border-[#4ade80]/55 text-[#bbf7d0]'
                  : 'bg-[#7f1d1d]/55 border-[#f87171]/60 text-[#fecaca]'
              }`}
            >
              {spinMessage.text}
            </div>
          )}
        </div>
      )}

      {/* Starting Class Selection */}
      {allowClassSelection && (
        <div>
          <span className="flex items-center gap-1.5 text-xs text-[#c89d54] mb-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>Starting Discipline</span>
          </span>
          <div className="grid grid-cols-2 gap-2">
            {ORIGIN_CLASSES.map((oc) => (
              <button
                key={oc.id}
                type="button"
                onClick={() => onChange({ ...value, originClass: oc.id })}
                className={`p-2.5 text-left rounded-sm border transition-colors cursor-pointer ${
                  value.originClass === oc.id
                    ? 'bg-[#1f293d] border-[#c89d54] text-[#f3ead8]'
                    : 'bg-[#0b0e14] border-[#334155] text-[#94a3b8] hover:border-[#c89d54]/40'
                }`}
              >
                <div className="text-xs font-bold text-[#f3ead8]">{oc.name}</div>
                <div className="text-[11px] text-[#cbd5e1]">{oc.weapon}</div>
                <div className="text-[10px] text-[#c89d54] mt-0.5">{oc.bonus}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      {(onSaveProfile || onEmbark) && (
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {onSaveProfile && (
            <button
              type="button"
              onClick={() => onSaveProfile(value)}
              className="px-4 py-2.5 bg-[#1a2234] hover:bg-[#26324d] border border-[#c89d54]/50 text-xs text-[#f3ead8] font-semibold rounded-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-[#c89d54]" />
              <span>{saveLabel}</span>
            </button>
          )}
          {onEmbark && (
            <button
              type="button"
              data-start="true"
              onClick={() => onEmbark(value)}
              className="btn-sovereign flex-1 py-2.5 px-5 text-[#0b0e14] font-display font-bold text-sm tracking-wider rounded-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Sword className="w-4 h-4" />
              <span>{embarkLabel || `Embark as ${value.name.trim() || 'Alden'}`}</span>
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
