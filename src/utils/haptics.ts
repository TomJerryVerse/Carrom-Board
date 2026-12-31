/**
 * Safe subtle haptic feedback helper for mobile touch devices.
 * No-ops gracefully on desktop browsers and restricted sandboxes.
 */
export function haptic(pattern: number | number[] = 12) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore vibration denial in iframes
  }
}
