import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppContext, type AppCtx } from "./app-context";
import { Shell } from "./components/Shell";
import { ToastProvider } from "./components/Toast";
import { clearAllStored, useLocalStorage } from "./lib/storage";
import { useHashRoute } from "./lib/router";
import { useJarvisLive } from "./lib/jarvisLive";
import { inbox as inboxSeed, settingsDefault } from "./data/seed";
import type { JarvisState, RouteId } from "./types";
import Dashboard from "./pages/Dashboard";
import Skills from "./pages/Skills";
import CalendarPage from "./pages/CalendarPage";
import InboxPage from "./pages/InboxPage";
import Chat from "./pages/Chat";
import Voice from "./pages/Voice";
import Files from "./pages/Files";
import Memory from "./pages/Memory";
import KnowledgeGraph from "./pages/KnowledgeGraph";
import SettingsPage from "./pages/SettingsPage";

const PAGES: Record<RouteId, () => React.JSX.Element> = {
  dashboard: Dashboard, skills: Skills, calendar: CalendarPage, inbox: InboxPage, chat: Chat,
  voice: Voice, files: Files, memory: Memory, graph: KnowledgeGraph, settings: SettingsPage,
};

const TITLES: Record<RouteId, string> = {
  dashboard: "Dashboard", skills: "Skills", calendar: "Calendar", inbox: "Inbox", chat: "Chat",
  voice: "Voice", files: "Files", memory: "Memory", graph: "Knowledge Graph", settings: "Settings",
};

export default function App() {
  const [route, go] = useHashRoute();
  const [settings, setSettings] = useLocalStorage("settings", settingsDefault);
  const [inbox, setInbox] = useLocalStorage("inbox", inboxSeed);
  const [jarvis, setJarvis] = useState<JarvisState>("ready");
  const timers = useRef<number[]>([]);
  const live = useJarvisLive();

  useEffect(() => () => timers.current.forEach(window.clearTimeout), []);
  useEffect(() => { document.title = `${TITLES[route]} · Picasso`; }, [route]);

  const simulateWork = useCallback((thinkMs = 900, execMs = 1400) => {
    timers.current.forEach(window.clearTimeout);
    timers.current = [];
    setJarvis("thinking");
    return new Promise<void>((resolve) => {
      timers.current.push(window.setTimeout(() => setJarvis("executing"), thinkMs));
      timers.current.push(window.setTimeout(() => { setJarvis("ready"); resolve(); }, thinkMs + execMs));
    });
  }, []);

  const resetAll = useCallback(() => { clearAllStored(); window.location.reload(); }, []);

  const ctx = useMemo<AppCtx>(() => ({ go, settings, setSettings, inbox, setInbox, jarvis, simulateWork, resetAll, live }),
    [go, settings, setSettings, inbox, setInbox, jarvis, simulateWork, resetAll, live]);

  const Page = PAGES[route];
  return (
    <AppContext.Provider value={ctx}>
      <ToastProvider>
        <Shell route={route}><Page /></Shell>
      </ToastProvider>
    </AppContext.Provider>
  );
}
