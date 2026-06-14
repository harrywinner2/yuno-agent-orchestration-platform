import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { useLiveEvents } from './useLiveEvents';

type Live = ReturnType<typeof useLiveEvents>;

const LiveContext = createContext<Live | null>(null);

export function LiveProvider({ children }: { children: ReactNode }) {
  const live = useLiveEvents();
  return <LiveContext.Provider value={live}>{children}</LiveContext.Provider>;
}

export function useLive(): Live {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error('useLive must be used within LiveProvider');
  return ctx;
}
