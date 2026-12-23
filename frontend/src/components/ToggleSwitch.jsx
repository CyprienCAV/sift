import { motion } from 'motion/react';

/**
 * Interrupteur animé natif (remplace les cases à cocher HTML grises).
 */
export default function ToggleSwitch({
  checked = false,
  onChange,
  disabled = false,
  size = 'md',
  ariaLabel,
  id,
}) {
  const isSm = size === 'sm';
  const trackW = isSm ? 'w-8 h-[18px]' : 'w-9 h-5';
  const knobSize = isSm ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const translateX = checked ? (isSm ? 14 : 16) : 2;

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      className={`relative inline-flex shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${trackW} ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
      style={{
        backgroundColor: checked ? 'var(--accent)' : 'rgba(148, 163, 184, 0.35)',
      }}
    >
      <motion.span
        layout={false}
        animate={{ x: translateX }}
        transition={{ type: 'spring', stiffness: 580, damping: 34 }}
        className={`inline-block rounded-full bg-white shadow-sm ${knobSize}`}
      />
    </button>
  );
}
