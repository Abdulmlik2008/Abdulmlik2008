import { useRef, useState, type FormEvent } from "react";
import { Camera, CheckCircle2, Circle, FileText, LayoutPanelLeft, Pause, Play, Send, Video, Zap, Bookmark } from "lucide-react";
import { JarvisOrb } from "../components/JarvisOrb";
import { AgStudioCard, LiveCard, hudLabel } from "../components/LiveCard";
import { Sparkline } from "../components/Charts";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, DemoBadge, cx, inputCls } from "../components/ui";
import { useApp } from "../app-context";
import { useLocalStorage } from "../lib/storage";
import { orbFromHud } from "../lib/jarvisLive";
import { audience, fileTree, quickPrompts, recentTasks, systemStatus, todaySummary, workbench as workbenchSeed } from "../data/seed";
import type { WorkbenchItem } from "../types";

const KIND_ICON = { task: CheckCircle2, draft: FileText, board: LayoutPanelLeft, reference: Bookmark } as const;
const PLATFORM_ICON = { instagram: Camera, youtube: Video, tiktok: Zap } as const;

export default function Dashboard() {
  const { jarvis, simulateWork, settings, go, live } = useApp();
  const real = live.connected === true ? live.status : null;
  const toast = useToast();
  const [prompt, setPrompt] = useState("");
  const [paused, setPaused] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const [items, setItems] = useLocalStorage<WorkbenchItem[]>("workbench", workbenchSeed);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = jarvis !== "ready";

  async function submit(e?: FormEvent, text = prompt) {
    e?.preventDefault();
    const q = text.trim();
    if (!q) { toast("error", "Type a request for Jarvis first."); inputRef.current?.focus(); return; }
    if (busy) return;
    setResult(null);
    setPrompt("");
    await simulateWork();
    setResult(q);
    toast("success", "Simulated run finished. No AI model is connected in this demo.");
  }

  const status = real
    ? (real.state === "ready" ? "JARVIS is ready" : `JARVIS: ${hudLabel(real.state)}`)
    : jarvis === "ready" ? "Ready for a conversation" : jarvis === "thinking" ? "Jarvis is thinking…" : "Jarvis is executing…";
  const files = fileTree.flatMap((d) => d.children ?? []).slice(0, 3);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="space-y-5">
        <Card className="relative overflow-hidden p-0" aria-label="Jarvis">
          <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_30%,rgba(96,165,250,0.10),transparent)]" aria-hidden />
          <div className="relative flex flex-col items-center px-4 pt-6 pb-5">
            <div className="h-56 w-56 sm:h-72 sm:w-72"><JarvisOrb state={real ? orbFromHud(real.state) : jarvis} paused={paused} reduceMotion={settings.reduceMotion} pulseKey={pulse} /></div>
            <h2 className="mt-1 text-4xl font-semibold tracking-tight sm:text-5xl">Picasso</h2>
            <p className="mt-2 text-sm text-mute" aria-live="polite">{status}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" onClick={() => { setPulse((p) => p + 1); toast("info", "Pulse sent (visual only)."); }}>Send a pulse</Button>
              <Button size="sm" variant="ghost" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
                {paused ? <Play className="h-3.5 w-3.5" aria-hidden /> : <Pause className="h-3.5 w-3.5" aria-hidden />}
                {paused ? "Resume motion" : "Pause motion"}
              </Button>
            </div>

            {real ? (
              <p className="mt-6 max-w-xl text-center text-sm text-mute">
                Talk or type to JARVIS in its own window. Sending requests from this page is not connected yet, so there is no fake prompt box here.
              </p>
            ) : (<>
            <form onSubmit={submit} className="mt-6 flex w-full max-w-2xl gap-2" role="search" aria-label="Ask Jarvis">
              <label htmlFor="ask" className="sr-only">Request for Jarvis</label>
              <input id="ask" ref={inputRef} dir="auto" value={prompt} onChange={(e) => setPrompt(e.target.value)} disabled={busy}
                placeholder="Ask Jarvis to plan, summarise or draft…" className={cx(inputCls, "h-12 text-base")} />
              <Button type="submit" variant="primary" className="h-12 px-5" loading={busy} aria-label="Send request">
                {!busy && <Send className="h-4 w-4" aria-hidden />} <span className="hidden sm:inline">Send</span>
              </Button>
            </form>
            <div className="mt-3 flex flex-wrap justify-center gap-2" role="group" aria-label="Quick suggestions">
              {quickPrompts.map((q) => (
                <button key={q} dir="auto" disabled={busy} onClick={() => void submit(undefined, q)}
                  className="rounded-full border border-line-strong px-3 py-1.5 text-xs text-zinc-200 transition hover:border-blue-400/60 hover:bg-blue-400/5 disabled:opacity-50">
                  {q}
                </button>
              ))}
            </div>
            {result && (
              <div className="anim-page mt-4 w-full max-w-2xl rounded-xl border border-blue-400/30 bg-blue-400/5 p-3 text-sm" role="status">
                <Badge tone="amber" className="mb-1.5">Simulated result</Badge>
                <p dir="auto" className="text-zinc-200">“{result}” — in a connected build Jarvis would work on this now. Here nothing was sent anywhere.</p>
                <button className="mt-1.5 text-xs text-blue-300 underline underline-offset-2" onClick={() => go("chat")}>Continue in Chat</button>
              </div>
            )}
            </>)}
          </div>
        </Card>

        <LiveCard />
        <AgStudioCard />

        {!real && (<>
        <div className="grid gap-3 sm:grid-cols-3" aria-label="System status">
          {systemStatus.map((s) => (
            <Card key={s.id} className="flex items-center gap-3 py-3" as="div">
              <span className="contents">
                <span className={cx("h-2.5 w-2.5 rounded-full", s.ok ? "bg-blue-400" : "bg-amber-400")} aria-hidden />
                <span><span className="block text-[11px] tracking-wide text-mute uppercase">{s.label}</span><span className="text-sm font-medium">{s.value}</span></span>
              </span>
            </Card>
          ))}
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Card aria-labelledby="today-h">
            <h3 id="today-h" className="mb-3 text-sm font-semibold">Today</h3>
            <ul className="space-y-2 text-sm text-zinc-300">
              {todaySummary.map((t) => <li key={t} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" aria-hidden />{t}</li>)}
            </ul>
          </Card>
          <Card aria-labelledby="recent-h">
            <h3 id="recent-h" className="mb-3 text-sm font-semibold">Recent tasks</h3>
            <ul className="divide-y divide-line text-sm">
              {recentTasks.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">{t.title}</span>
                  <span className="shrink-0 text-xs text-mute">{t.status} · {t.time}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        </>)}
      </div>

      <div className="space-y-5">
        <Card aria-labelledby="wb-h">
          <div className="mb-3 flex items-center justify-between">
            <h3 id="wb-h" className="text-sm font-semibold">Your Workbench</h3>
            <span className="text-xs text-mute">{items.filter((i) => !i.done).length} open</span>
          </div>
          <ul className="space-y-1.5">
            {items.map((it) => {
              const I = KIND_ICON[it.kind];
              return (
                <li key={it.id}>
                  <button onClick={() => setItems((p) => p.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
                    aria-pressed={!!it.done} disabled={it.kind !== "task"} aria-label={it.kind === "task" ? `${it.title}, mark ${it.done ? "not done" : "done"}` : undefined}
                    className="flex w-full items-center gap-3 rounded-xl border border-transparent px-2.5 py-2 text-left transition enabled:hover:border-line-strong enabled:hover:bg-white/[0.03] disabled:cursor-default">
                    {it.kind === "task"
                      ? (it.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-400" aria-hidden /> : <Circle className="h-4 w-4 shrink-0 text-mute" aria-hidden />)
                      : <I className="h-4 w-4 shrink-0 text-blue-400/80" aria-hidden />}
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className={cx("block truncate text-sm", it.done && "text-mute line-through")}>{it.title}</span>
                      <span className="text-xs text-mute capitalize">{it.kind} · {it.meta}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card aria-labelledby="os-h">
          <div className="mb-2 flex items-center justify-between">
            <h3 id="os-h" className="text-sm font-semibold">From your OS</h3>
            <span className="flex items-center gap-2"><DemoBadge label="Sample" /><button onClick={() => go("files")} className="text-xs text-blue-300 hover:underline">Browse</button></span>
          </div>
          <ul className="space-y-2 text-sm">
            {files.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-mute" aria-hidden /><span className="truncate">{f.name}</span></span>
                <span className="shrink-0 text-xs text-mute">{f.updated}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card aria-labelledby="aud-h">
          <div className="mb-1 flex items-center justify-between">
            <h3 id="aud-h" className="text-sm font-semibold">Your Audience</h3>
            <DemoBadge />
          </div>
          <p className="mb-3 text-xs text-mute">Sample numbers for the interface. No social account is connected.</p>
          <ul className="space-y-3">
            {audience.map((a) => {
              const I = PLATFORM_ICON[a.id as keyof typeof PLATFORM_ICON];
              return (
                <li key={a.id} className="rounded-xl border border-line p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-medium"><I className="h-4 w-4 text-blue-400" aria-hidden />{a.name}</span>
                    <span className="text-xs text-blue-300">+{a.growth}% growth</span>
                  </div>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{a.followers.toLocaleString("en-US")} <span className="text-xs font-normal text-mute">followers</span></p>
                  <Sparkline data={a.reach} label={`${a.name} sample reach trend over 7 days`} />
                  <p className="text-xs text-mute">Engagement {a.engagement}% · reach trend, last 7 days</p>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
