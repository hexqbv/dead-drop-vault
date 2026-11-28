import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  ReactNode,
} from 'react';
import { AppState, AppStateStatus, View, StyleSheet } from 'react-native';
import { getSettings } from '../storage/settings';
import { lock as lockHaptic } from '../services/haptics';

interface LockContextType {
  isUnlocked: boolean;
  unlock: () => void;
  lock: () => void;
  suspendAutoLock: () => void;
  resumeAutoLock: () => void;
  remainingSeconds: number | null;
  resetIdleTimer: () => void;
}

const LockContext = createContext<LockContextType | undefined>(undefined);

export function LockProvider({ children }: { children: ReactNode }) {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const suspendCountRef = useRef<number>(0);
  const timeoutLimitRef = useRef<number | null>(null);

  const lock = useCallback(() => {
    setIsUnlocked(false);
    setRemainingSeconds(null);
  }, []);

  const unlock = useCallback(() => {
    setIsUnlocked(true);
  }, []);

  const suspendAutoLock = useCallback(() => {
    suspendCountRef.current += 1;
  }, []);

  const resumeAutoLock = useCallback(() => {
    suspendCountRef.current = Math.max(0, suspendCountRef.current - 1);
  }, []);

  const resetIdleTimer = useCallback(() => {
    if (timeoutLimitRef.current !== null && isUnlocked) {
      setRemainingSeconds(timeoutLimitRef.current);
    }
  }, [isUnlocked]);

  // AppState background lock
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextAppState: AppStateStatus) => {
        if (nextAppState === 'background') {
          if (suspendCountRef.current === 0) {
            lock();
          }
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, [lock]);

  // Idle timer setup when unlocked
  useEffect(() => {
    if (!isUnlocked) {
      timeoutLimitRef.current = null;
      setRemainingSeconds(null);
      return;
    }

    let isMounted = true;

    async function initIdleTimer() {
      try {
        const settings = await getSettings();
        if (!isMounted) return;

        let seconds: number | null = null;
        if (settings.autoLock === '30s') {
          seconds = 30;
        } else if (settings.autoLock === '60s' || settings.autoLock === '1m') {
          seconds = 60;
        }

        timeoutLimitRef.current = seconds;
        setRemainingSeconds(seconds);
      } catch {
        timeoutLimitRef.current = null;
        setRemainingSeconds(null);
      }
    }

    initIdleTimer();

    return () => {
      isMounted = false;
    };
  }, [isUnlocked]);

  // Countdown tick
  useEffect(() => {
    if (!isUnlocked || remainingSeconds === null) {
      return;
    }

    const interval = setInterval(() => {
      if (suspendCountRef.current > 0) {
        // Paused by suspendAutoLock
        return;
      }

      setRemainingSeconds((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          lockHaptic().catch(() => {});
          lock();
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
    };
  }, [isUnlocked, remainingSeconds, lock]);

  return (
    <LockContext.Provider
      value={{
        isUnlocked,
        unlock,
        lock,
        suspendAutoLock,
        resumeAutoLock,
        remainingSeconds,
        resetIdleTimer,
      }}
    >
      <View
        style={styles.rootWrapper}
        onStartShouldSetResponderCapture={() => {
          resetIdleTimer();
          return false;
        }}
      >
        {children}
      </View>
    </LockContext.Provider>
  );
}

const styles = StyleSheet.create({
  rootWrapper: {
    flex: 1,
  },
});

export function useLock(): LockContextType {
  const context = useContext(LockContext);
  if (!context) {
    throw new Error('useLock must be used within a LockProvider');
  }
  return context;
}
