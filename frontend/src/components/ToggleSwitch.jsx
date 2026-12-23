import { motion } from 'motion/react';

/**
 * Interrupteur animé natif avec micro-rebond élastique.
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
    <motion.button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      whileTap={!disabled ? { scale: 0.94 } : undefined}
      onClick={() => !disabled && onChange?.(!checked)}
      className={`relative inline-flex shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${trackW} ${
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'
      }`}
      style={{
        backgroundColor: checked ? 'var(--accent)' : 'rgba(148, 163, 184, 0.34)',
        boxShadow: checked
          ? 'inset 0 1px 0 rgba(255,255,255,0.22), 0 0 10px -2px var(--accent-ring)'
          : 'inset 0 1px 2px rgba(0,0,0,0.22)',
      }}
    >
      <motion.span
        layout={false}
        animate={{ x: translateX, scale: checked ? [1, 1.12, 1] : 1 }}
        transition={{ type: 'spring', stiffness: 620, damping: 28 }}
        className={`inline-block rounded-full bg-white shadow-sm ${knobSize}`}
      />
    </motion.button>
  );
}
