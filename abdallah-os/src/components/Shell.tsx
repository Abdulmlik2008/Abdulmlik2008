import { useEffect, useState, type ReactNode } from "react";
import {
  Brain, CalendarDays, FolderOpen, Inbox, LayoutDashboard, MessageSquare, Mic, Network, Settings as Cog, Sparkles,
} from "lucide-react";
import type { RouteId } from "../types";
import { useApp } from "../app-context";
import { Meter } from "./Charts";
import { hudLabel } from "./LiveCard";
import { Badge, DemoBadge, cx } from "./ui";

const NAV: { id: RouteId; label: string; icon: typeof Inbox }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "skills", label: "Skills", icon: Sparkles },
  { id: "calendar", label: "Calendar", icon: CalendarDays },
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "voice", label: "Voice", icon: Mic },
  { id: "files", label: "Files", icon: FolderOpen },
  { id: "memory", label: "Memory", icon: Brain },
  { id: "graph", label: "Knowledge Graph", icon: Network },
  { id: "settings", label: "Settings", icon: Cog },
];

export function Logo({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="12" fill="none" stroke="#60a5fa" strokeWidth="2" strokeDasharray="4 3" />
      <circle cx="16" cy="16" r="6" fill="none" stroke="#60a5fa" strokeWidth="2" />
      <circle cx="16" cy="16" r="2" fill="#60a5fa" />
    </svg>
  );
}

function Sidebar({ route }: { route: RouteId }) {
  const { inbox, settings } = useApp();
  const unread = inbox.filter((m) => !m.read).length;
  return (
    <aside className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink-900/95 backdrop-blur sm:static sm:z-auto sm:flex sm:w-16 sm:shrink-0 sm:flex-col sm:border-t-0 sm:border-r lg:w-60">
      <div className="hidden items-center gap-3 px-3 py-4 sm:flex lg:px-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-blue-400/50 bg-blue-400/10 text-sm font-semibold text-blue-300" aria-hidden>
          {settings.displayName.slice(0, 1).toUpperCase() || "A"}
        </span>
        <div className="hidden min-w-0 lg:block">
          <p className="truncate text-sm font-semibold">{settings.displayName || "Abdallah"}</p>
          <p className="text-xs text-mute">Creator workspace</p>
        </div>
      </div>
      <nav aria-label="Primary" className="scroll-thin flex flex-1 gap-1 overflow-x-auto px-2 py-2 sm:flex-col sm:overflow-y-auto sm:overflow-x-hidden">
        {NAV.map(({ id, label, icon: Icon }) => {
          const active = route === id;
          return (
            <a key={id} href={`#/${id}`} aria-current={active ? "page" : undefined} title={label}
              className={cx(
                "relative flex shrink-0 items-center gap-3 rounded-xl px-3 py-2 text-sm transition sm:justify-center lg:justify-start",
                active ? "bg-blue-400/10 text-blue-300 ring-1 ring-blue-400/30" : "text-zinc-400 hover:bg-white/5 hover:text-white",
              )}>
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="hidden whitespace-nowrap lg:inline">{label}</span>
              <span className="sr-only lg:hidden">{label}</span>
              {id === "inbox" && unread > 0 && (
                <span className="absolute top-1 right-1 grid h-4 min-w-4 place-items-center rounded-full bg-blue-400 px-1 text-[10px] font-bold text-ink-950 lg:static lg:ml-auto" aria-label={`${unread} unread`}>
                  {unread}
                </span>
              )}
            </a>
          );
        })}
      </nav>
      <div className="m-3 hidden rounded-2xl border border-line bg-ink-850 p-3 lg:block">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[11px] tracking-wider text-mute uppercase">Usage (sample)</span>
          <DemoBadge label="Demo" />
        </div>
        <p className="text-3xl font-semibold">23<span className="text-base text-mute">% used</span></p>
        <div className="mt-2"><Meter value={23} label="Sample usage 23 percent" /></div>
      </div>
    </aside>
  );
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="hidden text-right md:block">
      <p className="text-[11px] text-mute">{now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</p>
      <p className="text-sm font-medium tabular-nums">{now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>
    </div>
  );
}

function Topbar() {
  const { jarvis, settings, setSettings, live } = useApp();
  const real = live.connected === true ? live.status : null;
  const label = real ? hudLabel(real.state) : { ready: "Ready", thinking: "Thinking…", executing: "Executing…" }[jarvis];
  const working = real ? real.state !== "ready" : jarvis === "thinking";
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-ink-900/70 px-4 backdrop-blur">
      <div className="flex items-center gap-2">
        <Logo className="hidden h-6 w-6 min-[420px]:block" />
        <span className="text-sm font-semibold tracking-tight whitespace-nowrap">Picasso</span>
      </div>
      <div role="group" aria-label="Agent (visual toggle only)" title="Visual toggle only — no agent is connected in this demo"
        className="flex rounded-xl border border-line-strong bg-ink-950 p-0.5 text-xs">
        {(["Claude Code", "Codex"] as const).map((a) => (
          <button key={a} aria-pressed={settings.agent === a} onClick={() => setSettings((s) => ({ ...s, agent: a }))}
            className={cx("rounded-lg px-3 py-1.5 transition", settings.agent === a ? "bg-blue-400/15 text-blue-300" : "text-zinc-400 hover:text-white")}>
            {a}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-4">
        {real && <span className="hidden md:inline-flex"><Badge tone="green">LIVE</Badge></span>}
        <Badge tone={working ? "amber" : "green"} className="gap-1.5" >
          <span className={cx("h-1.5 w-1.5 rounded-full", working ? "bg-amber-300" : "bg-blue-400")} aria-hidden />
          <span aria-live="polite" className="whitespace-nowrap"><span className="hidden sm:inline">Jarvis: </span>{label}</span>
        </Badge>
        <Clock />
      </div>
    </header>
  );
}

export function Shell({ route, children }: { route: RouteId; children: ReactNode }) {
  const { settings } = useApp();
  return (
    <div className={cx("flex h-full flex-col sm:flex-row", settings.reduceMotion && "reduce-motion")}>
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}
        className="sr-only z-[70] rounded-lg bg-blue-400 px-3 py-2 text-sm font-semibold text-ink-950 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        Skip to content
      </a>
      <Sidebar route={route} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main" tabIndex={-1} className="scroll-thin min-h-0 flex-1 overflow-y-auto p-4 pb-24 outline-none sm:pb-6 md:p-6">
          <div key={route} className="anim-page mx-auto max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
