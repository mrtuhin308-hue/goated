import React from 'react';
import {
  ExclusiveBadgeTrack,
  ExclusiveBadgeVisualStyle,
  ORCA_COIN_IMAGE_PATH,
} from '../../constants/orcaEconomy';

interface OrcaCoinIconProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP: Record<NonNullable<OrcaCoinIconProps['size']>, string> = {
  xs: 'h-4 w-4',
  sm: 'h-5 w-5',
  md: 'h-7 w-7',
  lg: 'h-12 w-12',
  xl: 'h-20 w-20',
};

export const OrcaCoinIcon: React.FC<OrcaCoinIconProps> = ({ size = 'sm', className = '' }) => (
  <img
    src={ORCA_COIN_IMAGE_PATH}
    alt="ORCA Coin"
    className={`shrink-0 rounded-full object-cover select-none ${SIZE_MAP[size]} ${className}`}
    draggable={false}
  />
);

interface OrcaBadgeEmblemProps {
  visualStyle: ExclusiveBadgeVisualStyle;
  track: ExclusiveBadgeTrack;
  owned: boolean;
  verified?: boolean;
  size?: 'md' | 'lg';
}

export const OrcaBadgeEmblem: React.FC<OrcaBadgeEmblemProps> = ({
  visualStyle,
  track,
  owned,
  verified = false,
  size = 'lg',
}) => {
  const dim = size === 'lg' ? 'h-20 w-20' : 'h-14 w-14';
  const uid = `${visualStyle}_${track}_${owned ? '1' : '0'}_${verified ? 'v' : 'r'}`;

  const palette = (() => {
    switch (visualStyle) {
      case 'imperial_gold_crown':
        return {
          outer: '#F5D67B',
          mid: '#C79B2C',
          inner: '#0B0B0B',
          accent: '#FFF0B8',
          rim: '#E7C15A',
        };
      case 'gold_black_crest':
        return {
          outer: '#D4AF37',
          mid: '#8C6B14',
          inner: '#070909',
          accent: '#F5D67B',
          rim: '#D4AF37',
        };
      case 'silver_teal_shield':
        return {
          outer: '#C8DCE0',
          mid: '#4B7D86',
          inner: '#0B2E33',
          accent: '#B4D580',
          rim: '#8AB5BC',
        };
      case 'emerald_sage_laurel':
      default:
        return {
          outer: '#B4D580',
          mid: '#5D8038',
          inner: '#0B2E33',
          accent: '#E4F3C8',
          rim: '#B4D580',
        };
    }
  })();

  const trackGlyph =
    track === 'engineering' ? (
      // Precision compass & gear-inspired crest
      <g>
        <path
          d="M50 31 L63 59 H55 L50 47 L45 59 H37 Z"
          fill="none"
          stroke={palette.accent}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <line x1="41" y1="53" x2="59" y2="53" stroke={palette.accent} strokeWidth="2.2" />
        <circle cx="50" cy="30" r="3" fill={palette.accent} />
      </g>
    ) : track === 'medical' ? (
      // Classic medical cross inside star ring
      <g>
        <path
          d="M46 34 H54 V46 H66 V54 H54 V66 H46 V54 H34 V46 H46 Z"
          fill={palette.accent}
          opacity="0.95"
        />
        <circle cx="50" cy="50" r="4" fill={palette.inner} />
      </g>
    ) : (
      // Academic crown/laurel tower emblem
      <g>
        <path
          d="M35 58 L39 41 L50 49 L61 41 L65 58 Z"
          fill={palette.accent}
          stroke={palette.inner}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect x="35" y="60" width="30" height="4" rx="2" fill={palette.accent} />
        <circle cx="50" cy="36" r="3" fill={palette.accent} />
      </g>
    );

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center ${dim} ${
        owned ? 'opacity-100' : 'opacity-75 grayscale-[30%]'
      }`}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full drop-shadow-md" aria-hidden="true">
        <defs>
          <linearGradient id={`rim_${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.outer} />
            <stop offset="50%" stopColor={palette.mid} />
            <stop offset="100%" stopColor={palette.outer} />
          </linearGradient>
          <radialGradient id={`core_${uid}`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#1B2A2E" />
            <stop offset="100%" stopColor={palette.inner} />
          </radialGradient>
        </defs>

        {visualStyle === 'imperial_gold_crown' ? (
          <>
            {/* Outer laurel spikes */}
            <polygon
              points="50,3 60,17 77,11 76,29 93,34 83,50 93,66 76,71 77,89 60,83 50,97 40,83 23,89 24,71 7,66 17,50 7,34 24,29 23,11 40,17"
              fill={`url(#rim_${uid})`}
              stroke="#000000"
              strokeWidth="1.5"
            />
            <circle cx="50" cy="50" r="35" fill={`url(#core_${uid})`} stroke={palette.outer} strokeWidth="2.5" />
            <circle cx="50" cy="50" r="30" fill="none" stroke={palette.rim} strokeWidth="1" strokeDasharray="3 2" opacity="0.7" />
          </>
        ) : (
          <>
            {/* Prestige Shield */}
            <path
              d="M50 5 L86 19 V51 C86 73 70 86 50 95 C30 86 14 73 14 51 V19 Z"
              fill={`url(#rim_${uid})`}
              stroke="#000000"
              strokeWidth="1.8"
            />
            <path
              d="M50 12 L79 23 V50 C79 68 66 79 50 87 C34 79 21 68 21 50 V23 Z"
              fill={`url(#core_${uid})`}
              stroke={palette.rim}
              strokeWidth="1.4"
            />
          </>
        )}

        {/* Top crown highlight for imperial & verified */}
        {(visualStyle === 'imperial_gold_crown' || verified) && (
          <path
            d="M40 24 L43 17 L50 22 L57 17 L60 24 Z"
            fill={palette.accent}
            opacity="0.95"
          />
        )}

        {/* Center track glyph */}
        {trackGlyph}

        {/* Bottom laurel arc */}
        <path
          d="M32 70 Q50 82 68 70"
          fill="none"
          stroke={palette.outer}
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.85"
        />
      </svg>

      {verified && (
        <span
          title="Verified Achievement Badge"
          className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#000000] bg-[#D4AF37] text-[10px] font-black text-[#000000]"
        >
          ✓
        </span>
      )}
    </div>
  );
};
