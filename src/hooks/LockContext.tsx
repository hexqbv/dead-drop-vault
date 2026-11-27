import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface LockContextType {
  isUnlocked: boolean;
  unlock: () => void;
  lock: () => void;
}

const LockContext = createContext<LockContextType | undefined>(undefined);

export function LockProvider({ children }: { children: ReactNode }) {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);

  const unlock = useCallback(() => {
    setIsUnlocked(true);
  }, []);

  const lock = useCallback(() => {
    setIsUnlocked(false);
  }, []);

  return (
    <LockContext.Provider value={{ isUnlocked, unlock, lock }}>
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
