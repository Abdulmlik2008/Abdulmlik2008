import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, Loader2, Play } from "lucide-react";
import { Drawer } from "../components/Drawer";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, PageHeader, Switch, cx, inputCls } from "../components/ui";
import { useApp } from "../app-context";
import { useLocalStorage } from "../lib/storage";
import { skills as seed } from "../data/seed";
import type { Skill } from "../types";

const STEPS = ["Queued", "Reading your Memory preferences", "Working on it", "Preparing result"];

const RESULTS: Record<string, (q: string) => string> = {
  "ai-radar": (q) => `Topic: ${q}\n\n1. Tool update A — sample headline (placeholder)\n2. Tool update B — sample headline (placeholder)\n3. Idea angle: "what changed and what it means for creators"`,
  "content-drafts": (q) => `Request: ${q}\n\nHook: "Stop doing this in your first 3 seconds."\nOutline: problem → quick demo → 3 tips → question for comments\nDraft: (placeholder text — a real model would write it here)`,
  "html-explainers": (q) => `Explainer for: ${q}\n\nSections: What it is · Simple diagram · Example · Common mistakes\nFormat: single self-contained HTML page (not generated in this demo).`,
  "video-editor": (q) => `Clip: ${q}\n\nCut list (sample): 0:00 hook · 0:04 context · 0:15 demo · 0:45 outro\nCaptions: auto-style, large, bottom third.`,
  "research-assistant": (q) => `Question: ${q}\n\nSummary (placeholder): three themes found.\nSources: none — no web access in this demo.`,
  "content-planner": (q) => `Plan request: ${q}\n\nMon — idea post · Wed — reel · Fri — YouTube short · Sun — recap\nAdd these to Calendar manually in this demo.`,
};

export default function Skills() {
  const { simulateWork } = useApp();
  const toast = useToast();
  const [list, setList] = useLocalStorage<Skill[]>("skills", seed);
  const [active, setActive] = useState<Skill | null>(null);
  const [input, setInput] = useState("");
  const [step, setStep] = useState(-1);
  const [result, setResult] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const running = step >= 0 && step < STEPS.length;

  function open(s: Skill) { setActive(s); setInput(""); setStep(-1); setResult(null); }

  async function run() {
    if (!active) return;
    if (!input.trim()) { toast("error", "Describe the task first."); return; }
    setResult(null);
    setStep(0);
    const work = simulateWork(900, 1500);
    for (let i = 1; i < STEPS.length; i++) {
      await new Promise((r) => setTimeout(r, 650));
      if (!alive.current) return;
      setStep(i);
    }
    await work;
    if (!alive.current) return;
    setStep(STEPS.length);
    setResult(RESULTS[active.id](input.trim()));
    toast("success", `${active.name}: simulated run complete.`);
  }

  return (
    <>
      <PageHeader title="Skills" subtitle="Reusable workflows Jarvis can run. In this demo every run is simulated locally — no AI model or API is called." />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((s) => (
          <li key={s.id}>
            <Card className="flex h-full flex-col gap-3" as="article" aria-labelledby={`sk-${s.id}`}>
              <div className="flex items-start justify-between gap-2">
                <h2 id={`sk-${s.id}`} className="text-base font-semibold">{s.name}</h2>
                <Badge tone={s.enabled ? "green" : "neutral"}>{s.enabled ? "Active" : "Inactive"}</Badge>
              </div>
              <p className="flex-1 text-sm text-mute">{s.description}</p>
              <div className="flex items-center justify-between gap-2">
                <Badge>{s.workflow}</Badge>
                <div className="flex items-center gap-3">
                  <Switch checked={s.enabled} label={`${s.enabled ? "Deactivate" : "Activate"} ${s.name}`}
                    onChange={(v) => setList((p) => p.map((x) => (x.id === s.id ? { ...x, enabled: v } : x)))} />
                  <Button size="sm" variant="primary" disabled={!s.enabled} onClick={() => open(s)} title={s.enabled ? undefined : "Activate this skill to run it"}>
                    <Play className="h-3.5 w-3.5" aria-hidden /> Run
                  </Button>
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <Drawer open={!!active} onClose={() => !running && setActive(null)} title={active ? `Run: ${active.name}` : "Run"}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setActive(null)} disabled={running}>Close</Button>
            <Button variant="primary" onClick={() => void run()} loading={running}>{result ? "Run again" : "Run simulation"}</Button>
          </div>
        }>
        {active && (
          <div className="space-y-4">
            <Badge tone="amber">Simulation — no real AI call</Badge>
            <div className="space-y-1.5">
              <label htmlFor="task-in" className="text-sm font-medium">Task details</label>
              <textarea id="task-in" data-autofocus dir="auto" rows={4} value={input} onChange={(e) => setInput(e.target.value)}
                disabled={running} placeholder={active.placeholder} className={inputCls} />
            </div>
            {step >= 0 && (
              <ol className="space-y-2 text-sm" aria-label="Execution status">
                {STEPS.map((label, i) => {
                  const done = step > i, cur = step === i;
                  return (
                    <li key={label} className={cx("flex items-center gap-2", done ? "text-zinc-200" : cur ? "text-emerald-300" : "text-mute")}>
                      {done ? <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden /> : cur ? <Loader2 className="anim-spin h-4 w-4" aria-hidden /> : <Circle className="h-4 w-4" aria-hidden />}
                      {label}
                    </li>
                  );
                })}
              </ol>
            )}
            {result && (
              <div className="anim-page" role="status">
                <h3 className="mb-1.5 text-sm font-semibold">Simulated result</h3>
                <pre dir="auto" className="scroll-thin max-h-72 overflow-auto rounded-xl border border-line bg-ink-950 p-3 text-xs leading-relaxed whitespace-pre-wrap text-zinc-200">{result}</pre>
                <p className="mt-2 text-xs text-mute">Placeholder output. A real version needs a backend and an AI provider.</p>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </>
  );
}
