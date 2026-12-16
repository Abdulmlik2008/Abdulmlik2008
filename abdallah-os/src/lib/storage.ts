import { useCallback, useEffect, useRef, useState } from "react";

const PREFIX = "abdallah-os:v1:";

export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** useState that persists to localStorage (silently falls back to memory if storage is blocked). */
export function useLocalStorage<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void, () => void] {
  const initialRef = useRef(initial);
  const [value, setValue] = useState<T>(() => readStored(key, initial));

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* storage unavailable: keep in-memory state only */
    }
  }, [key, value]);

  const reset = useCallback(() => setValue(initialRef.current), []);
  return [value, setValue, reset];
}

export function clearAllStored(): void {
  try {
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export function writeStored<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}
