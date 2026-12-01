export const CAPTURE_DURATION_SECONDS = 60;
export const CAPTURE_DURATION_MS = CAPTURE_DURATION_SECONDS * 1000;
// Sensor delivery starts after the timer and the last sample precedes its end.
export const MIN_CAPTURE_SECONDS = CAPTURE_DURATION_SECONDS - 1;

export function isCaptureComplete(durationSeconds: number, interrupted = false): boolean {
  return !interrupted && Number.isFinite(durationSeconds) && durationSeconds >= MIN_CAPTURE_SECONDS;
}
