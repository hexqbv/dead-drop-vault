/**
 * Computes the Euclidean 3D acceleration vector magnitude: sqrt(x² + y² + z²).
 *
 * @param x - Acceleration along the X axis (typically in g units).
 * @param y - Acceleration along the Y axis (typically in g units).
 * @param z - Acceleration along the Z axis (typically in g units).
 * @returns Total scalar acceleration magnitude.
 */
export function magnitude(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z);
}

/**
 * Exponential smoothing low-pass filter: alpha * next + (1 - alpha) * prev.
 *
 * @param prev - Previous filtered scalar value.
 * @param next - Current incoming raw measurement.
 * @param alpha - Smoothing factor between 0 (retain previous) and 1 (use new entirely).
 * @returns Filtered smoothed value.
 */
export function lowPass(prev: number, next: number, alpha: number): number {
  return alpha * next + (1 - alpha) * prev;
}

/**
 * Calculates absolute net deviation from 1g baseline (Earth gravity).
 *
 * @param mag - Total acceleration magnitude.
 * @returns Absolute difference from 1g: |mag - 1|.
 */
export function netDeviation(mag: number): number {
  return Math.abs(mag - 1);
}
