import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
  ReactNode,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';

interface LockContextType {
  isUnlocked: boolean;
  unlock: () => void;
  lock: () => void;
  suspendAutoLock: () => void;
  resumeAutoLock: () => void;
}

const LockContext = createContext<LockContextType | undefined>(undefined);

export function LockProvider({ children }: { children: ReactNode }) {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const suspendCountRef = useRef<number>(0);

  const unlock = useCallback(() => {
    setIsUnlocked(true);
  }, []);

  const lock = useCallback(() => {
    setIsUnlocked(false);
  }, []);

  const suspendAutoLock = useCallback(() => {
    suspendCountRef.current += 1;
  }, []);

  const resumeAutoLock = useCallback(() => {
    suspendCountRef.current = Math.max(0, suspendCountRef.current - 1);
  }, []);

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

  return (
    <LockContext.Provider
      value={{ isUnlocked, unlock, lock, suspendAutoLock, resumeAutoLock }}
    >
      {children}
    </LockContext.Provider>
  );
}

export function useLock(): LockContextType {
  const context = useContext(LockContext);
  if (!context) {
    throw new Error('useLock must be used within a LockProvider');
  }
  return context;
}
