/**
 * Triggers a gentle double-pulse vibration on supported mobile browsers
 * when a sustained high-stress alert fires.
 */
export function isHapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerGentleHapticPulse(): boolean {
  if (!isHapticsSupported()) return false;
  try {
    return navigator.vibrate([120, 60, 120]);
  } catch {
    return false;
  }
}
