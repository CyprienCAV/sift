import { motion } from 'motion/react';
import { useId } from 'react';

/**
 * Monogramme géométrique Sift 100 % transparent (sans fond blanc, sans texte).
 * Supporte une brillance douce au survol (interactive) et une pulsation légère
 * pendant une conversion active (converting).
 */
export default function SiftLogo({
  size = 28,
  className = '',
  accentDriven = true,
  interactive = false,
  converting = false,
  label = 'Sift',
}) {
  const uid = useId().replace(/:/g, '');
  const lowerGradId = `sift-lower-${uid}`;
  const upperGradId = `sift-upper-${uid}`;
  const foldShadowId = `sift-fold-${uid}`;

  const primaryStart = accentDriven ? 'var(--accent-deep, #1d4ed8)' : '#1d4ed8';
  const primaryMid = accentDriven ? 'var(--accent, #2563eb)' : '#2563eb';
  const accentEnd = accentDriven ? 'var(--accent-end, #22d3ee)' : '#22d3ee';

  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="none"
      role="img"
      aria-label={label}
      whileHover={
        interactive
          ? { scale: 1.08, filter: 'drop-shadow(0 0 8px var(--accent-ring))' }
          : undefined
      }
      animate={
        converting
          ? {
              scale: [1, 1.07, 1],
              filter: [
                'drop-shadow(0 0 2px var(--accent-soft))',
                'drop-shadow(0 0 10px var(--accent-ring))',
                'drop-shadow(0 0 2px var(--accent-soft))',
              ],
            }
          : { scale: 1, filter: 'drop-shadow(0 0 0px transparent)' }
      }
      transition={
        converting
          ? { repeat: Infinity, duration: 1.5, ease: 'easeInOut' }
          : { type: 'spring', stiffness: 420, damping: 24 }
      }
      className={`shrink-0 select-none ${className}`.trim()}
    >
      <defs>
        <linearGradient
          id={lowerGradId}
          x1="140"
          y1="240"
          x2="374"
          y2="410"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" style={{ stopColor: primaryStart }} />
          <stop offset="55%" style={{ stopColor: primaryMid }} />
          <stop offset="100%" style={{ stopColor: accentEnd }} />
        </linearGradient>
        <linearGradient
          id={upperGradId}
          x1="136"
          y1="104"
          x2="380"
          y2="280"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" style={{ stopColor: accentEnd }} />
          <stop offset="52%" style={{ stopColor: primaryMid }} />
          <stop offset="100%" style={{ stopColor: primaryStart }} />
        </linearGradient>
        <linearGradient
          id={foldShadowId}
          x1="215"
          y1="244"
          x2="322"
          y2="274"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#090b10" stopOpacity="0" />
          <stop offset="55%" stopColor="#090b10" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#090b10" stopOpacity="0" />
        </linearGradient>
      </defs>

      <path
        d="M 206 243.5 L 321.97 272.46 A 66 66 0 0 1 306 402.5 L 138 402.5"
        stroke={`url(#${lowerGradId})`}
        strokeWidth="72"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 212 252 L 312 277"
        stroke={`url(#${foldShadowId})`}
        strokeWidth="74"
        strokeLinecap="round"
      />
      <path
        d="M 374 109.5 L 206 109.5 A 66 66 0 0 0 190.03 239.54 L 306 268.5"
        stroke={`url(#${upperGradId})`}
        strokeWidth="72"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </motion.svg>
  );
}
