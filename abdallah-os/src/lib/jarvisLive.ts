import { useEffect, useState } from "react";
import type { JarvisState } from "../types";

/** What the real JARVIS (the Windows app) reports through its local, read-only dashboard server. */
export type HudState = "ready" | "thinking" | "listening" | "speaking";

export type LiveStatus = {
  version: string;
  state: HudState;
  busy: boolean;
  mic: "CLOSED" | "WAKE" | "LIVE";
  wake: boolean;
  route: string;
  model: string;
  local: "online" | "offline" | "model-missing" | "unknown";
  cloud: boolean;
  voiceLang: string;
  tts: string;
  uptime: number;
  /** The user's AG Studio website and admin page: https address + the last read-only check (null = not checked yet). */
  links: Record<"site" | "admin", LiveLink>;
};
export type LiveLink = { url: string; online: boolean | null; ms: number; checked: string };
export type LiveTask = { number: number; text: string; done: boolean; created: string };
export type LiveActivity = { time: string; action: string; outcome: string };

export type LiveSnapshot = {
  /** null = still checking, false = not served by JARVIS (plain demo), true = real data is flowing */
  connected: boolean | null;
  status: LiveStatus | null;
  tasks: LiveTask[];
  activity: LiveActivity[];
};

export const NOT_LIVE: LiveSnapshot = { connected: null, status: null, tasks: [], activity: [] };

/** The orb only knows three moods: listening and speaking both count as "executing". */
export function orbFromHud(state: HudState): JarvisState {
  return state === "ready" ? "ready" : state === "thinking" ? "thinking" : "executing";
}

async function getJson<T>(path: string, signal: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(path, { signal, cache: "no-store", credentials: "same-origin", headers: { Accept: "application/json" } });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("application/json")) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Polls the local JARVIS server (relative URLs, so it works wherever the page is served from).
 * Anywhere else (a normal website, `npm run dev`) the first request fails and the app stays a plain demo.
 */
export function useJarvisLive(): LiveSnapshot {
  const [snap, setSnap] = useState<LiveSnapshot>(NOT_LIVE);

  useEffect(() => {
    const ctl = new AbortController();
    let timer = 0;
    let round = 0;
    let misses = 0;
    let stopped = false;

    const schedule = (ms: number) => {
      if (!stopped) timer = window.setTimeout(() => void poll(), ms);
    };

    const poll = async () => {
      if (document.visibilityState === "hidden") { schedule(3000); return; }
      const status = await getJson<LiveStatus>("api/status", ctl.signal);
      if (stopped) return;
      if (!status) {
        misses += 1;
        setSnap((p) => (p.connected === false && !p.status ? p : { ...NOT_LIVE, connected: false }));
        schedule(Math.min(60000, 5000 * misses));
        return;
      }
      misses = 0;
      let tasks: LiveTask[] | null = null;
      let activity: LiveActivity[] | null = null;
      if (round % 4 === 0) {
        [tasks, activity] = await Promise.all([
          getJson<LiveTask[]>("api/tasks", ctl.signal),
          getJson<LiveActivity[]>("api/activity", ctl.signal),
        ]);
        if (stopped) return;
      }
      round += 1;
      setSnap((p) => ({ connected: true, status, tasks: tasks ?? p.tasks, activity: activity ?? p.activity }));
      schedule(2500);
    };

    void poll();
    return () => { stopped = true; ctl.abort(); window.clearTimeout(timer); };
  }, []);

  return snap;
}
