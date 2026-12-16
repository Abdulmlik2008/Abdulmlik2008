import { CheckCircle2, Circle, ExternalLink, Globe, ShieldCheck } from "lucide-react";
import { useApp } from "../app-context";
import type { HudState, LiveLink, LiveStatus } from "../lib/jarvisLive";
import { Badge, Card, cx } from "./ui";

const STATE_LABEL: Record<HudState, string> = { ready: "Ready", thinking: "Thinking…", listening: "Listening…", speaking: "Speaking…" };
const MIC_LABEL = { CLOSED: "Closed", WAKE: "Waiting for “jarvis”", LIVE: "Listening now" } as const;
const LOCAL_LABEL = { online: "Ollama online", offline: "Ollama offline", "model-missing": "Model not installed", unknown: "Checking…" } as const;

export function hudLabel(state: HudState): string {
  return STATE_LABEL[state];
}

function uptimeText(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function timeOf(iso: string): string {
  const t = iso.split("T")[1];
  return t ? t.slice(0, 5) : iso;
}

function Stat({ label, value, tone = "ok" }: { label: string; value: string; tone?: "ok" | "warn" | "off" }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5">
      <span className={cx("h-2.5 w-2.5 shrink-0 rounded-full", tone === "ok" ? "bg-blue-400" : tone === "warn" ? "bg-amber-400" : "bg-zinc-600")} aria-hidden />
      <span className="min-w-0">
        <span className="block text-[11px] tracking-wide text-mute uppercase">{label}</span>
        <span className="block truncate text-sm font-medium">{value}</span>
      </span>
    </div>
  );
}

function localTone(s: LiveStatus): "ok" | "warn" | "off" {
  return s.local === "online" ? "ok" : s.local === "model-missing" ? "warn" : "off";
}

/** Real data from the JARVIS app on this PC. Rendered only when the page is served by JARVIS. */
export function LiveCard() {
  const { live } = useApp();
  const s = live.status;
  if (!live.connected || !s) return null;
  const open = live.tasks.filter((t) => !t.done);
  return (
    <Card aria-labelledby="live-h" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="live-h" className="text-sm font-semibold">Live from JARVIS <span className="font-normal text-mute">· this PC · v{s.version}</span></h3>
        <Badge tone="green">Real data</Badge>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Stat label="State" value={STATE_LABEL[s.state]} tone={s.state === "ready" ? "ok" : "warn"} />
        <Stat label="Microphone" value={MIC_LABEL[s.mic]} tone={s.mic === "CLOSED" ? "off" : s.mic === "WAKE" ? "warn" : "ok"} />
        <Stat label="Local model" value={`${s.model} · ${LOCAL_LABEL[s.local]}`} tone={localTone(s)} />
        <Stat label="Route" value={s.route} />
        <Stat label="Cloud" value={s.cloud ? "Configured" : "Off"} tone={s.cloud ? "ok" : "off"} />
        <Stat label="Session" value={uptimeText(s.uptime)} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="mb-2 text-xs font-semibold tracking-wide text-mute uppercase">Your tasks ({open.length} open)</h4>
          {live.tasks.length === 0 ? (
            <p className="text-sm text-mute">No tasks yet. Tell JARVIS “أضف مهمة …” and it shows up here.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {live.tasks.slice(0, 6).map((t) => (
                <li key={t.number} className="flex items-start gap-2">
                  {t.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" aria-hidden /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-mute" aria-hidden />}
                  <span dir="auto" className={cx("min-w-0", t.done && "text-mute line-through")}>{t.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h4 className="mb-2 text-xs font-semibold tracking-wide text-mute uppercase">Recent activity</h4>
          {live.activity.length === 0 ? (
            <p className="text-sm text-mute">Nothing recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {live.activity.slice(0, 6).map((a, i) => (
                <li key={`${a.time}-${i}`} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate">{a.action}</span>
                  <span className="shrink-0 text-xs text-mute">{a.outcome} · {timeOf(a.time)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <p className="text-xs text-mute">
        Read-only view. Talk to JARVIS in its own window; sending requests from this page is not connected.
        Other panels on these pages (Skills, Calendar, Inbox, Audience…) are still sample data and say so.
      </p>
    </Card>
  );
}

function LinkRow({ icon: Icon, name, ar, link }: { icon: typeof Globe; name: string; ar: string; link: LiveLink }) {
  const host = link.url ? link.url.replace(/^https:\/\//, "") : "";
  const state = !link.url ? "Not set" : link.online === null ? "Checking…" : link.online ? `Online · ${link.ms} ms` : "Not responding";
  const tone = !link.url || link.online === null ? "bg-zinc-600" : link.online ? "bg-blue-400" : "bg-red-400";
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5">
      <span className="flex min-w-0 items-center gap-3">
        <Icon className="h-4 w-4 shrink-0 text-blue-400" aria-hidden />
        <span className="min-w-0">
          <span className="block text-sm font-medium">{name} <span className="text-mute">· <bdi dir="rtl">{ar}</bdi></span></span>
          <span className="block truncate text-xs text-mute">{host || <>Say <bdi dir="rtl">“افتح الموقع”</bdi> to JARVIS and it asks for the link once.</>}</span>
        </span>
      </span>
      <span className="flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-xs text-zinc-300">
          <span className={cx("h-2 w-2 rounded-full", tone)} aria-hidden />{state}{link.checked && link.url ? ` · ${link.checked}` : ""}
        </span>
        {link.url && (
          <a href={link.url} target="_blank" rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-line-strong px-3 text-xs text-zinc-100 transition hover:border-blue-400/60 hover:bg-blue-400/5">
            Open <ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">{name} in a new tab</span>
          </a>
        )}
      </span>
    </li>
  );
}

/** AG Studio: the user's website and its admin page. Status only: JARVIS never logs in or reads orders. */
export function AgStudioCard() {
  const { live } = useApp();
  const s = live.status;
  if (!live.connected || !s || !s.links) return null;
  return (
    <Card aria-labelledby="ag-h" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="ag-h" className="text-sm font-semibold">AG Studio</h3>
        <Badge tone="green">Real status</Badge>
      </div>
      <ul className="space-y-2">
        <LinkRow icon={Globe} name="Website" ar="الموقع" link={s.links.site} />
        <LinkRow icon={ShieldCheck} name="Admin panel" ar="لوحة الإدارة" link={s.links.admin} />
      </ul>
      <p className="text-xs text-mute">
        JARVIS checks that these pages answer and opens them for you. It never logs in, never stores a password and never reads orders or customers.
        Voice: <bdi dir="rtl">“افتح الموقع”</bdi> · <bdi dir="rtl">“افتح لوحة الإدارة”</bdi>.
      </p>
    </Card>
  );
}
