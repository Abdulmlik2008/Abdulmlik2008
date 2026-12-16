import { useState } from "react";
import { Info, Trash2 } from "lucide-react";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, Field, PageHeader, Switch, inputCls } from "../components/ui";
import { useApp } from "../app-context";
import { integrations } from "../data/seed";

export default function SettingsPage() {
  const { settings, setSettings, resetAll } = useApp();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      <PageHeader title="Settings" subtitle="Cosmetic settings for the demo. Preferences are saved in this browser only." />
      <div role="note" className="mb-5 flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>Connectors are not enabled in this demo build. No account is linked, no API key is stored and no data leaves your browser.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4" aria-labelledby="ac-h">
          <h2 id="ac-h" className="text-sm font-semibold">Account & system</h2>
          <Field id="s-name" label="Display name">
            <input id="s-name" dir="auto" className={inputCls} value={settings.displayName} maxLength={40}
              onChange={(e) => setSettings((s) => ({ ...s, displayName: e.target.value }))} />
          </Field>
          <Field id="s-agent" label="Preferred agent" hint="Visual only — no agent is connected.">
            <select id="s-agent" className={inputCls} value={settings.agent} onChange={(e) => setSettings((s) => ({ ...s, agent: e.target.value as typeof s.agent }))}>
              <option>Claude Code</option><option>Codex</option>
            </select>
          </Field>
          <div className="flex items-center justify-between gap-4">
            <div><p className="text-sm font-medium">Reduce motion</p><p className="text-xs text-mute">Freezes the Jarvis visual and removes page transitions.</p></div>
            <Switch checked={settings.reduceMotion} label="Reduce motion" onChange={(v) => setSettings((s) => ({ ...s, reduceMotion: v }))} />
          </div>
        </Card>

        <Card aria-labelledby="in-h">
          <h2 id="in-h" className="mb-3 text-sm font-semibold">Integrations</h2>
          <ul className="divide-y divide-line">
            {integrations.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0"><p className="truncate text-sm">{i.name}</p><p className="text-xs text-mute">{i.note}</p></div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge>Not connected</Badge>
                  <Button size="sm" disabled title="Not available in the demo build">Connect</Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2" aria-labelledby="dg-h">
          <h2 id="dg-h" className="mb-1 text-sm font-semibold">Local data</h2>
          <p className="mb-3 text-sm text-mute">Everything you edit (events, chat, memory, inbox, settings) lives in this browser's localStorage. Clearing it restores the sample data.</p>
          {!confirm ? (
            <Button variant="danger" onClick={() => setConfirm(true)}><Trash2 className="h-4 w-4" aria-hidden /> Clear local data</Button>
          ) : (
            <div role="alertdialog" aria-label="Confirm clearing local data" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/5 p-3">
              <p className="text-sm">Delete all saved data and reload?</p>
              <Button variant="danger" size="sm" onClick={() => { toast("info", "Clearing…"); resetAll(); }}>Yes, clear it</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
            </div>
          )}
          <p className="mt-4 text-xs text-mute">Abdallah OS · demo build 0.1.0</p>
        </Card>
      </div>
    </>
  );
}
