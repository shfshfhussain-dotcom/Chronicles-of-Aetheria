import React, { useEffect, useRef } from 'react';
import { Dices, Eye, EyeOff, Save, Shield, Sparkles, Sword } from 'lucide-react';
import { drawHeroSprite } from '../game/sprites';
import { CharacterCustomization, EquipSlot, InventoryEntry } from '../game/types';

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

interface HeroPreviewCanvasProps {
  customization: CharacterCustomization;
  equipment?: Partial<Record<EquipSlot, InventoryEntry>>;
}

export const HeroPreviewCanvas: React.FC<HeroPreviewCanvasProps> = ({ customization, equipment }) => {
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

      // Subtle pedestal radial glow
      const grad = ctx.createRadialGradient(canvas.width / 2, canvas.height * 0.68, 6, canvas.width / 2, canvas.height * 0.68, 56);
      grad.addColorStop(0, 'rgba(200, 157, 84, 0.25)');
      grad.addColorStop(1, 'rgba(11, 14, 20, 0)');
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
      });
      ctx.restore();
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [customization, equipment]);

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
  onSaveProfile,
  onEmbark,
  embarkLabel,
  saveLabel = 'Save Hero Profile',
}) => {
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
