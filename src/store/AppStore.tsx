import { createContext, useContext, useEffect, useReducer, useState, type Dispatch, type PropsWithChildren } from 'react';
import type { AppState } from '@/types/domain';
import { appReducer, type AppAction } from '@/store/reducer';
import { createSeedState } from '@/services/seed';
import { initializeBackend, persistBackend } from '@/services/backend';

interface StoreValue {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  ready: boolean;
  savedAt: Date | null;
  storageError: string | null;
}
const StoreContext = createContext<StoreValue | null>(null);

export function AppStoreProvider({ children }: PropsWithChildren) {
  const [state, dispatch] = useReducer(appReducer, undefined, createSeedState);
  const [ready, setReady] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  useEffect(() => {
    let mounted = true;
    initializeBackend().then(saved => {
      if (!mounted) return;
      dispatch({ type: 'state/replace', state: saved });
      setReady(true);
    }).catch((error: unknown) => {
      if (!mounted) return;
      setStorageError(error instanceof Error ? error.message : 'تعذر فتح قاعدة البيانات');
      setReady(true);
    });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void persistBackend(state).then(() => {
        if (!active) return;
        setSavedAt(new Date());
        setStorageError(null);
      }).catch((error: unknown) => {
        if (active) setStorageError(error instanceof Error ? error.message : 'تعذر حفظ البيانات');
      });
    }, 60);
    return () => { active = false; window.clearTimeout(timer); };
  }, [state, ready]);
  return <StoreContext.Provider value={{ state, dispatch, ready, savedAt, storageError }}>{children}</StoreContext.Provider>;
}

export function useAppStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useAppStore must be used inside AppStoreProvider');
  return value;
}
