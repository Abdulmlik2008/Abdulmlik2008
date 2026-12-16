import { useState, type FormEvent } from "react";
import { Plus, RotateCcw, Save, X } from "lucide-react";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, Field, PageHeader, Switch, inputCls } from "../components/ui";
import { useLocalStorage } from "../lib/storage";
import { memoryDefault } from "../data/seed";
import type { MemoryProfile } from "../types";

export default function Memory() {
  const toast = useToast();
  const [saved, setSaved] = useLocalStorage<MemoryProfile>("memory", memoryDefault);
  const [draft, setDraft] = useState<MemoryProfile>(saved);
  const [newSrc, setNewSrc] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = <K extends keyof MemoryProfile>(k: K, v: MemoryProfile[K]) => setDraft((d) => ({ ...d, [k]: v }));

  function save(e: FormEvent) {
    e.preventDefault();
    if (!draft.persona.trim()) { toast("error", "Jarvis needs a persona description."); return; }
    setSaved(draft);
    toast("success", "Foundations saved in this browser.");
  }
  function addSource() {
    const label = newSrc.trim();
    if (!label) return;
    set("sources", [...draft.sources, { id: crypto.randomUUID(), label, enabled: true }]);
    setNewSrc("");
  }

  return (
    <form onSubmit={save}>
      <PageHeader title="The Foundations" subtitle="Who Jarvis is, how it writes for you, and which knowledge it may use. Saved locally; in this demo nothing actually conditions an AI model."
        actions={
          <>
            {dirty && <Badge tone="amber">Unsaved changes</Badge>}
            <Button type="button" size="sm" variant="ghost" onClick={() => { setDraft(memoryDefault); toast("info", "Defaults loaded — press Save to keep them."); }}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Defaults</Button>
            <Button type="submit" size="sm" variant="primary" disabled={!dirty}><Save className="h-3.5 w-3.5" aria-hidden /> Save</Button>
          </>
        } />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-4" aria-labelledby="pf-h">
          <h2 id="pf-h" className="text-sm font-semibold">Persona & voice</h2>
          <Field id="m-persona" label="Jarvis persona"><textarea id="m-persona" dir="auto" rows={4} className={inputCls} value={draft.persona} onChange={(e) => set("persona", e.target.value)} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="m-tone" label="Tone"><input id="m-tone" dir="auto" className={inputCls} value={draft.tone} onChange={(e) => set("tone", e.target.value)} /></Field>
            <Field id="m-lang" label="Languages"><input id="m-lang" dir="auto" className={inputCls} value={draft.language} onChange={(e) => set("language", e.target.value)} /></Field>
          </div>
        </Card>
        <Card className="space-y-4" aria-labelledby="wr-h">
          <h2 id="wr-h" className="text-sm font-semibold">Writing preferences</h2>
          <Field id="m-rules" label="Writing rules" hint="One rule per line or sentence."><textarea id="m-rules" dir="auto" rows={4} className={inputCls} value={draft.writingRules} onChange={(e) => set("writingRules", e.target.value)} /></Field>
          <Field id="m-avoid" label="Avoid"><textarea id="m-avoid" dir="auto" rows={2} className={inputCls} value={draft.avoid} onChange={(e) => set("avoid", e.target.value)} /></Field>
        </Card>
        <Card className="lg:col-span-2" aria-labelledby="ks-h">
          <h2 id="ks-h" className="mb-3 text-sm font-semibold">Knowledge sources</h2>
          {draft.sources.length === 0 && <p className="mb-3 text-sm text-mute">No sources yet. Add one below.</p>}
          <ul className="grid gap-2 sm:grid-cols-2">
            {draft.sources.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2">
                <span dir="auto" className="min-w-0 flex-1 truncate text-sm">{s.label}</span>
                <Switch checked={s.enabled} label={`Use ${s.label}`} onChange={(v) => set("sources", draft.sources.map((x) => (x.id === s.id ? { ...x, enabled: v } : x)))} />
                <button type="button" aria-label={`Remove ${s.label}`} onClick={() => set("sources", draft.sources.filter((x) => x.id !== s.id))} className="rounded-lg p-1 text-mute hover:bg-red-500/10 hover:text-red-300"><X className="h-4 w-4" aria-hidden /></button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <label htmlFor="m-new" className="sr-only">New knowledge source</label>
            <input id="m-new" dir="auto" className={inputCls} placeholder="Add a source name, e.g. Newsletter archive" value={newSrc} onChange={(e) => setNewSrc(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSource(); } }} />
            <Button type="button" onClick={addSource}><Plus className="h-4 w-4" aria-hidden /> Add</Button>
          </div>
        </Card>
      </div>
    </form>
  );
}
