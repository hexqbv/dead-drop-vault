import { DEFAULT_SETTINGS, ShakeSensitivity } from '../storage/settings';

export type ShakeState = 'Idle' | 'Spike' | 'Double-shake';

export interface ShakeDetectorConfig {
  threshold: number;
  minGapMs: number;
  maxGapMs: number;
  cooldownMs: number;
}

/**
 * Sensitivity presets mapping ShakeSensitivity levels to net acceleration thresholds in g.
 * Low: requires 0.9g net spike (harder shake)
 * Medium: requires 0.6g net spike (balanced field default)
 * High: requires 0.4g net spike (sensitive light shake)
 */
export const SENSITIVITY_THRESHOLDS: Record<ShakeSensitivity, number> = {
  low: 0.9,
  medium: 0.6,
  high: 0.4,
};

export const DEFAULT_SHAKE_CONFIG: ShakeDetectorConfig = {
  threshold: SENSITIVITY_THRESHOLDS[DEFAULT_SETTINGS.sensitivity],
  minGapMs: DEFAULT_SETTINGS.minGapMs, // 220
  maxGapMs: DEFAULT_SETTINGS.maxGapMs, // 1200
  cooldownMs: DEFAULT_SETTINGS.cooldownMs, // 800
};

/**
 * Pure and testable double-shake detector class.
 * Tracks acceleration spikes across temporal windows to recognize intentional double-shake gestures.
 */
export class ShakeDetector {
  private config: ShakeDetectorConfig;
  private firstShakeTime: number | null = null;
  private cooldownUntil: number = 0;

  constructor(config: Partial<ShakeDetectorConfig> = {}) {
    this.config = {
      ...DEFAULT_SHAKE_CONFIG,
      ...config,
    };
  }

  /**
   * Processes an incoming net acceleration deviation sample.
   *
   * @param netDeviation - Absolute acceleration deviation from 1g baseline.
   * @param nowMs - Timestamp in milliseconds.
   * @returns true if a qualifying double-shake sequence was completed, false otherwise.
   */
  public update(netDeviation: number, nowMs: number = Date.now()): boolean {
    if (nowMs < this.cooldownUntil) {
      return false;
    }

    if (netDeviation < this.config.threshold) {
      return false;
    }

    if (this.firstShakeTime === null) {
      this.firstShakeTime = nowMs;
      return false;
    }

    const elapsed = nowMs - this.firstShakeTime;

    if (elapsed < this.config.minGapMs) {
      // Too rapid, consider part of the same initial movement spike
      return false;
    }

    if (elapsed <= this.config.maxGapMs) {
      // Second spike occurred within the valid double-shake window
      this.firstShakeTime = null;
      this.cooldownUntil = nowMs + this.config.cooldownMs;
      return true;
    }

    // Elapsed > maxGapMs: the second spike becomes the new first spike
    this.firstShakeTime = nowMs;
    return false;
  }

  /**
   * Resets all internal detector state.
   */
  public reset(): void {
    this.firstShakeTime = null;
    this.cooldownUntil = 0;
  }

  /**
   * Returns current high-level gesture state:
   * - 'Double-shake': during post-detection cooldown period
   * - 'Spike': first shake registered, waiting for second shake within maxGapMs
   * - 'Idle': resting baseline, no active shake gesture in progress
   */
  public getState(nowMs: number = Date.now()): ShakeState {
    if (nowMs < this.cooldownUntil) {
      return 'Double-shake';
    }
    if (this.firstShakeTime !== null && nowMs - this.firstShakeTime <= this.config.maxGapMs) {
      return 'Spike';
    }
    return 'Idle';
  }

  /**
   * Gets current detector configuration.
   */
  public getConfig(): ShakeDetectorConfig {
    return { ...this.config };
  }

  /**
   * Updates configuration settings.
   */
  public updateConfig(updates: Partial<ShakeDetectorConfig>): void {
    this.config = {
      ...this.config,
      ...updates,
    };
  }
}
