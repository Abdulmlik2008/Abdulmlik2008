import { createContext, useContext } from "react";
import type { InboxMessage, JarvisState, RouteId, Settings } from "./types";
import type { LiveSnapshot } from "./lib/jarvisLive";

export type AppCtx = {
  go: (r: RouteId) => void;
  settings: Settings;
  setSettings: (s: Settings | ((p: Settings) => Settings)) => void;
  inbox: InboxMessage[];
  setInbox: (v: InboxMessage[] | ((p: InboxMessage[]) => InboxMessage[])) => void;
  jarvis: JarvisState;
  /** Simulates Jarvis working: thinking -> executing -> ready. Resolves when finished. */
  simulateWork: (thinkMs?: number, execMs?: number) => Promise<void>;
  resetAll: () => void;
  /** Real data from the JARVIS app when this page is served by it; otherwise `connected` is false. */
  live: LiveSnapshot;
};

export const AppContext = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(AppContext);
  if (!c) throw new Error("useApp must be used within AppContext");
  return c;
}
