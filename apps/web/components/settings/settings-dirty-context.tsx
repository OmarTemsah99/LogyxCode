'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

export interface SettingsDirtyRegistration {
  readonly isDirty: boolean;
  readonly isSaving?: boolean;
  readonly onSave: () => Promise<void>;
  readonly onReset: () => void;
}

export interface SettingsDirtyContextValue {
  readonly isDirty: boolean;
  readonly isSaving: boolean;
  readonly shakeTick: number;
  readonly save: () => Promise<void>;
  readonly reset: () => void;
  readonly triggerShake: () => void;
}

interface SettingsDirtyEntry {
  readonly isDirty: boolean;
  readonly isSaving: boolean;
  readonly onSave: () => Promise<void>;
  readonly onReset: () => void;
}

interface SettingsDirtyRegistryValue {
  readonly register: (key: string, entry: SettingsDirtyEntry) => void;
  readonly unregister: (key: string) => void;
}

interface SettingsDirtySummary {
  readonly isDirty: boolean;
  readonly isSaving: boolean;
}

const NOOP_ASYNC = async (): Promise<void> => undefined;
const NOOP = (): void => undefined;

const DEFAULT_SETTINGS_DIRTY_VALUE: SettingsDirtyContextValue = {
  isDirty: false,
  isSaving: false,
  shakeTick: 0,
  save: NOOP_ASYNC,
  reset: NOOP,
  triggerShake: NOOP,
};

const SettingsDirtyContext = createContext<SettingsDirtyContextValue | null>(
  null,
);
const SettingsDirtyRegistryContext =
  createContext<SettingsDirtyRegistryValue | null>(null);

export interface SettingsDirtyProviderProps {
  readonly children: React.ReactNode;
}

export function SettingsDirtyProvider({
  children,
}: SettingsDirtyProviderProps): React.ReactElement {
  const entriesRef = useRef<Map<string, SettingsDirtyEntry>>(new Map());
  const [summary, setSummary] = useState<SettingsDirtySummary>({
    isDirty: false,
    isSaving: false,
  });
  const [shakeTick, setShakeTick] = useState(0);

  const syncSummary = useCallback((): void => {
    let anyDirty = false;
    let anySaving = false;
    for (const entry of entriesRef.current.values()) {
      if (entry.isDirty) anyDirty = true;
      if (entry.isSaving) anySaving = true;
      if (anyDirty && anySaving) break;
    }
    setSummary((prev) =>
      prev.isDirty === anyDirty && prev.isSaving === anySaving
        ? prev
        : { isDirty: anyDirty, isSaving: anySaving },
    );
  }, []);

  const register = useCallback(
    (key: string, entry: SettingsDirtyEntry): void => {
      entriesRef.current.set(key, entry);
      syncSummary();
    },
    [syncSummary],
  );

  const unregister = useCallback(
    (key: string): void => {
      if (entriesRef.current.delete(key)) {
        syncSummary();
      }
    },
    [syncSummary],
  );

  const save = useCallback(async (): Promise<void> => {
    const dirtyEntries = Array.from(entriesRef.current.values()).filter(
      (entry) => entry.isDirty,
    );
    for (const entry of dirtyEntries) {
      await entry.onSave();
    }
  }, []);

  const reset = useCallback((): void => {
    const dirtyEntries = Array.from(entriesRef.current.values()).filter(
      (entry) => entry.isDirty,
    );
    for (const entry of dirtyEntries) {
      entry.onReset();
    }
  }, []);

  const triggerShake = useCallback((): void => {
    setShakeTick((prev) => prev + 1);
  }, []);

  const registryValue = useMemo<SettingsDirtyRegistryValue>(
    () => ({ register, unregister }),
    [register, unregister],
  );

  const contextValue = useMemo<SettingsDirtyContextValue>(
    () => ({
      isDirty: summary.isDirty,
      isSaving: summary.isSaving,
      shakeTick,
      save,
      reset,
      triggerShake,
    }),
    [summary.isDirty, summary.isSaving, shakeTick, save, reset, triggerShake],
  );

  return (
    <SettingsDirtyRegistryContext.Provider value={registryValue}>
      <SettingsDirtyContext.Provider value={contextValue}>
        {children}
      </SettingsDirtyContext.Provider>
    </SettingsDirtyRegistryContext.Provider>
  );
}

export function useSettingsDirty(): SettingsDirtyContextValue {
  return useContext(SettingsDirtyContext) ?? DEFAULT_SETTINGS_DIRTY_VALUE;
}

export function useRegisterSettingsDirty(
  key: string,
  config: SettingsDirtyRegistration,
): void {
  const registry = useContext(SettingsDirtyRegistryContext);
  const { isDirty, isSaving = false, onSave, onReset } = config;
  const callbacksRef = useRef({ onSave, onReset });

  useEffect(() => {
    callbacksRef.current = { onSave, onReset };
    if (!registry) return;
    registry.register(key, {
      isDirty,
      isSaving,
      onSave: () => callbacksRef.current.onSave(),
      onReset: () => callbacksRef.current.onReset(),
    });
  }, [registry, key, isDirty, isSaving, onSave, onReset]);

  useEffect(() => {
    if (!registry) return;
    return () => {
      registry.unregister(key);
    };
  }, [registry, key]);
}
