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
import {
  getSettings,
  subscribeSettings,
  AutoLockOption,
} from '../storage/settings';
import { lock as lockHaptic } from '../services/haptics';

interface LockContextType {
  isUnlocked: boolean;
  unlock: () => void;
  lock: () => void;
  suspendAutoLock: () => void;
  resumeAutoLock: () => void;
  remainingSeconds: number | null;
  resetIdleTimer: () => void;
  pendingNoteId: string | null;
  setPendingNoteId: (id: string | null) => void;
}

const LockContext = createContext<LockContextType | undefined>(undefined);

export function LockProvider({ children }: { children: ReactNode }) {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [pendingNoteId, setPendingNoteId] = useState<string | null>(null);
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

  // Idle timer setup and live settings listener when unlocked
  useEffect(() => {
    let isMounted = true;

    function applyAutoLock(option: AutoLockOption) {
      if (!isUnlocked) {
        timeoutLimitRef.current = null;
        setRemainingSeconds(null);
        return;
      }

      let seconds: number | null = null;
      if (option === '30s') {
        seconds = 30;
      } else if (option === '60s' || option === '1m') {
        seconds = 60;
      }

      timeoutLimitRef.current = seconds;
      setRemainingSeconds(seconds);
    }

    if (!isUnlocked) {
      timeoutLimitRef.current = null;
      setRemainingSeconds(null);
    } else {
      getSettings()
        .then((settings) => {
          if (isMounted) {
            applyAutoLock(settings.autoLock);
          }
        })
        .catch(() => {
          if (isMounted) {
            applyAutoLock('background');
          }
        });
    }

    const unsubscribe = subscribeSettings((updatedSettings) => {
      if (isMounted) {
        applyAutoLock(updatedSettings.autoLock);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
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
          lockHaptic().catch(() => { });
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
        pendingNoteId,
        setPendingNoteId,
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
