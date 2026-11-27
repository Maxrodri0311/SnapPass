import confetti from 'canvas-confetti';

/**
 * Controlled celebratory confetti burst in Snap Yellow (#FACC15),
 * Electric Cyan (#22D3EE) and Emerald Success (#34D399) when an on-chain milestone completes.
 */
export function triggerSnapConfetti(
  preset: 'voucher' | 'unlock' | 'refund' = 'unlock'
): void {
  try {
    const colors =
      preset === 'voucher'
        ? ['#FACC15', '#EAB308', '#FEF08A']
        : preset === 'refund'
        ? ['#22D3EE', '#34D399', '#FACC15']
        : ['#FACC15', '#34D399', '#22D3EE'];

    confetti({
      particleCount: preset === 'unlock' ? 58 : 38,
      spread: 68,
      origin: { y: 0.68 },
      colors,
      disableForReducedMotion: true,
    });
  } catch {
    // Gracefully ignore in headless/non-canvas environments
  }
}
