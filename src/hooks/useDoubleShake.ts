import { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { Accelerometer } from 'expo-sensors';
import { magnitude, lowPass, netDeviation } from '../services/motion';
import {
  ShakeDetector,
  SENSITIVITY_THRESHOLDS,
  DEFAULT_SHAKE_CONFIG,
} from '../services/shakeDetector';
import {
  getSettings,
  subscribeSettings,
  VaultSettings,
} from '../storage/settings';

export interface UseDoubleShakeOptions {
  enabled?: boolean;
  onDoubleShake: () => void;
}

const UPDATE_INTERVAL_MS = 50;
const SMOOTHING_ALPHA = 0.5;

/**
 * Custom hook that listens for intentional double-shake gestures using Accelerometer data.
 * Gated by AppState: only active when the app is in the foreground ('active').
 * Unsubscribes on unmount or when the app moves to background/inactive.
 */
export function useDoubleShake({
  enabled = true,
  onDoubleShake,
}: UseDoubleShakeOptions): void {
  const [appState, setAppState] = useState<AppStateStatus>(
    (AppState.currentState ?? 'active') as AppStateStatus
  );
  const detectorRef = useRef<ShakeDetector>(new ShakeDetector());
  const prevMagRef = useRef<number>(1.0);
  const onDoubleShakeRef = useRef(onDoubleShake);

  // Keep latest callback reference
  useEffect(() => {
    onDoubleShakeRef.current = onDoubleShake;
  }, [onDoubleShake]);

  // Read current settings and subscribe to live settings updates
  useEffect(() => {
    let isMounted = true;

    function applyConfig(settings: VaultSettings) {
      const threshold =
        SENSITIVITY_THRESHOLDS[settings.sensitivity] ??
        DEFAULT_SHAKE_CONFIG.threshold;

      detectorRef.current.updateConfig({
        threshold,
        minGapMs: settings.minGapMs,
        maxGapMs: settings.maxGapMs,
        cooldownMs: settings.cooldownMs,
      });
    }

    getSettings()
      .then((settings) => {
        if (isMounted) {
          applyConfig(settings);
        }
      })
      .catch((err) => {
        console.error('Failed to load initial settings in useDoubleShake:', err);
      });

    const unsubscribe = subscribeSettings((updatedSettings) => {
      if (isMounted) {
        applyConfig(updatedSettings);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Monitor AppState lifecycle
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      setAppState(nextAppState);
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Accelerometer subscription gated strictly by enabled && AppState === 'active'
  useEffect(() => {
    if (!enabled || appState !== 'active') {
      detectorRef.current.reset();
      return;
    }

    Accelerometer.setUpdateInterval(UPDATE_INTERVAL_MS);

    const subscription = Accelerometer.addListener(({ x, y, z }) => {
      const rawMag = magnitude(x, y, z);
      const smoothedMag = lowPass(prevMagRef.current, rawMag, SMOOTHING_ALPHA);
      prevMagRef.current = smoothedMag;

      const deviation = netDeviation(smoothedMag);
      const isDoubleShake = detectorRef.current.update(deviation, Date.now());

      if (isDoubleShake) {
        onDoubleShakeRef.current();
      }
    });

    return () => {
      subscription.remove();
      detectorRef.current.reset();
    };
  }, [enabled, appState]);
}
