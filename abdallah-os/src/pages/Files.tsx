import { useMemo, useState } from "react";
import { FileText, Folder, Search, SearchX } from "lucide-react";
import { Badge, Card, EmptyState, PageHeader, cx, inputCls } from "../components/ui";
import { DemoBadge } from "../components/ui";
import { fileTree } from "../data/seed";

export default function Files() {
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState("all");
  const [sel, setSel] = useState<string | null>("f1");

  const all = useMemo(() => fileTree.flatMap((d) => (d.children ?? []).map((f) => ({ ...f, folder: d.name }))), []);
  const shown = all.filter((f) => (folder === "all" || f.folder === folder)
    && (!q.trim() || (f.name + f.path + (f.body ?? "")).toLowerCase().includes(q.trim().toLowerCase())));
  const file = all.find((f) => f.id === sel);

  return (
    <>
      <PageHeader title="Files" subtitle="A sample Markdown vault. These are demo files kept inside the app — nothing is read from your computer." actions={<DemoBadge label="Sample files" />} />
      <div className="grid gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <Card aria-label="Folders and search" className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="f-q" className="text-sm font-medium">Search</label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-mute" aria-hidden />
              <input id="f-q" dir="auto" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, path or text" className={cx(inputCls, "pl-9")} />
            </div>
          </div>
          <nav aria-label="Folders">
            <ul className="space-y-1">
              {[{ name: "all", count: all.length }, ...fileTree.map((d) => ({ name: d.name, count: d.children?.length ?? 0 }))].map((d) => (
                <li key={d.name}>
                  <button onClick={() => setFolder(d.name)} aria-pressed={folder === d.name}
                    className={cx("flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition", folder === d.name ? "bg-emerald-400/10 text-emerald-300" : "text-zinc-300 hover:bg-white/5")}>
                    <span className="flex items-center gap-2"><Folder className="h-4 w-4" aria-hidden />{d.name === "all" ? "All files" : d.name}</span>
                    <span className="text-xs text-mute">{d.count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </Card>
        <div className="grid gap-5 xl:grid-cols-2">
          <Card aria-label="File list" className="p-2">
            {shown.length === 0 ? (
              <EmptyState icon={<SearchX className="h-8 w-8" />} title="No files match" hint="Try a different search or folder." />
            ) : (
              <ul>
                {shown.map((f) => (
                  <li key={f.id}>
                    <button onClick={() => setSel(f.id)} aria-pressed={sel === f.id}
                      className={cx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition", sel === f.id ? "bg-white/[0.06]" : "hover:bg-white/[0.03]")}>
                      <FileText className="h-4 w-4 shrink-0 text-emerald-400/80" aria-hidden />
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm">{f.name}</span><span className="block truncate font-mono text-[11px] text-mute">{f.path}</span></span>
                      <span className="shrink-0 text-right text-[11px] text-mute">{f.size}<br />{f.updated}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card aria-label="Preview">
            {file ? (
              <>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="truncate font-mono text-xs text-mute">{file.path}</p><Badge>Markdown</Badge>
                </div>
                <pre dir="auto" className="scroll-thin max-h-96 overflow-auto rounded-xl border border-line bg-ink-950 p-3 text-xs leading-relaxed whitespace-pre-wrap text-zinc-200">{file.body}</pre>
              </>
            ) : <EmptyState icon={<FileText className="h-8 w-8" />} title="Select a file to preview" />}
          </Card>
        </div>
      </div>
    </>
  );
}
