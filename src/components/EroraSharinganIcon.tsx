import React from 'react';

interface EroraSharinganIconProps {
  className?: string;
  active?: boolean;
  size?: number;
}

/**
 * Naruto Uchiha Sharingan Eye Emblem for the Admin "Erora" Skill.
 * Renders a 3-tomoe crimson Sharingan iris with obsidian rings and optional active spin.
 */
export const EroraSharinganIcon: React.FC<EroraSharinganIconProps> = ({
  className = '',
  active = false,
  size = 22,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`${active ? 'drop-shadow-[0_0_8px_rgba(239,68,68,0.95)]' : ''} ${className}`}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="sharingan-iris" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#7f1d1d" />
        <stop offset="55%" stopColor="#dc2626" />
        <stop offset="88%" stopColor="#b91c1c" />
        <stop offset="100%" stopColor="#450a0a" />
      </radialGradient>
    </defs>

    {/* Outer black sclera ring */}
    <circle cx="32" cy="32" r="29" fill="#090d16" stroke="#ef4444" strokeWidth={active ? '2.5' : '1.5'} />

    {/* Crimson Sharingan iris */}
    <circle cx="32" cy="32" r="25" fill="url(#sharingan-iris)" stroke="#090d16" strokeWidth="2.5" />

    {/* Inner Uchiha tomoe orbit ring */}
    <circle cx="32" cy="32" r="14.5" stroke="#090d16" strokeWidth="2" strokeOpacity="0.9" />

    {/* Rotating Tomoe Group */}
    <g className={active ? 'origin-center animate-[spin_6s_linear_infinite]' : 'origin-center'}>
      {[0, 120, 240].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 32 32)`}>
          {/* Curved comma tail */}
          <path
            d="M32 14.2 C36.2 13.8, 39.2 16.8, 37.8 20.3 C36.8 18.2, 34.6 17.5, 32 17.5 Z"
            fill="#090d16"
          />
          {/* Tomoe orb */}
          <circle cx="32" cy="17.5" r="4.1" fill="#090d16" />
        </g>
      ))}
    </g>

    {/* Central black pupil */}
    <circle cx="32" cy="32" r="6.2" fill="#090d16" />

    {/* Specular eye highlight */}
    <circle cx="28.5" cy="28" r="2.2" fill="#fecaca" fillOpacity="0.85" />
    <circle cx="35.8" cy="35.5" r="1.1" fill="#fecaca" fillOpacity="0.55" />
  </svg>
);
