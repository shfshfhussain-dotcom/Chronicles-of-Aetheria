import React, { useRef, useState } from 'react';
import { GameEngine } from '../game/engine';

interface MobileControlsProps {
  engine: GameEngine | null;
}

export const MobileControls: React.FC<MobileControlsProps> = ({ engine }) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const padRef = useRef<HTMLDivElement | null>(null);

  const handleTouch = (e: React.TouchEvent) => {
    if (!padRef.current || !engine) return;
    const rect = padRef.current.getBoundingClientRect();
    const t = e.touches[0];
    if (!t) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (t.clientX - cx) / 38;
    let dy = (t.clientY - cy) / 38;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    setKnob({ x: dx * 24, y: dy * 24 });
    engine.touchMoveX = dx;
    engine.touchMoveY = dy;
  };

  const resetTouch = () => {
    setKnob({ x: 0, y: 0 });
    if (engine) {
      engine.touchMoveX = 0;
      engine.touchMoveY = 0;
    }
  };

  const fireKey = (code: string) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code })), 80);
  };

  return (
    <div className="md:hidden fixed inset-x-0 bottom-20 z-15 flex items-end justify-between px-4 pointer-events-none">
      {/* Virtual Thumbstick */}
      <div
        ref={padRef}
        onTouchStart={handleTouch}
        onTouchMove={handleTouch}
        onTouchEnd={resetTouch}
        className="w-24 h-24 rounded-full bg-[#0d1117]/75 border border-[#c89d54]/50 relative flex items-center justify-center pointer-events-auto touch-none"
      >
        <div
          className="w-10 h-10 rounded-full bg-[#c89d54]/80 border border-[#fef08a]"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2 pointer-events-auto">
        <button
          type="button"
          onTouchStart={() => fireKey('KeyF')}
          onClick={() => fireKey('KeyF')}
          className="w-14 h-14 rounded-full bg-[#991b1b]/90 border border-[#fca5a5] text-xs font-bold text-white"
        >
          Attack
        </button>
        <button
          type="button"
          onTouchStart={() => fireKey('Space')}
          onClick={() => fireKey('Space')}
          className="w-14 h-14 rounded-full bg-[#1e293b]/90 border border-[#c89d54] text-xs font-bold text-[#f3ead8]"
        >
          Roll
        </button>
        <button
          type="button"
          onTouchStart={() => fireKey('KeyE')}
          onClick={() => fireKey('KeyE')}
          className="w-14 h-14 rounded-full bg-[#166534]/90 border border-[#86efac] text-xs font-bold text-white"
        >
          Use
        </button>
        <button
          type="button"
          onTouchStart={() => fireKey('KeyK')}
          onClick={() => fireKey('KeyK')}
          className="w-14 h-14 rounded-full bg-[#1d4ed8]/90 border border-[#93c5fd] text-xs font-bold text-white"
        >
          Parry
        </button>
      </div>
    </div>
  );
};
