import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { Button, Card, DemoBadge, PageHeader } from "../components/ui";
import { layoutGraph } from "../lib/graphLayout";
import { graphLinks, graphNodes } from "../data/seed";
import type { GraphNode } from "../types";

const W = 900, H = 560;
const COLOR: Record<GraphNode["group"], string> = { idea: "#34d399", note: "#38bdf8", source: "#fbbf24", project: "#c084fc" };

export default function KnowledgeGraph() {
  const nodes = useMemo(() => layoutGraph(graphNodes, graphLinks, W, H), []);
  const pos = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const [sel, setSel] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);

  const neighbors = useMemo(() => {
    const s = new Set<string>();
    if (sel) graphLinks.forEach((l) => { if (l.a === sel) s.add(l.b); if (l.b === sel) s.add(l.a); });
    return s;
  }, [sel]);
  const selected = sel ? graphNodes.find((n) => n.id === sel) : null;

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest("[data-node]")) return;
    drag.current = { px: e.clientX, py: e.clientY, x: view.x, y: view.y, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current; if (!d) return;
    const r = svg.current!.getBoundingClientRect();
    const sx = W / r.width;
    const dx = (e.clientX - d.px) * sx, dy = (e.clientY - d.py) * sx;
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
    setView((v) => ({ ...v, x: d.x + dx, y: d.y + dy }));
  };
  const up = () => { const d = drag.current; drag.current = null; if (d && !d.moved) setSel(null); };
  const zoom = (f: number) => setView((v) => ({ ...v, k: Math.min(2.5, Math.max(0.5, v.k * f)) }));
  const nodeKey = (id: string) => (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(id); } };

  return (
    <>
      <PageHeader title="Knowledge Graph" subtitle="A simplified map of linked notes. Drag the background to pan, click or press Enter on a node to highlight its connections."
        actions={<DemoBadge label="Sample graph" />} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="relative overflow-hidden p-0" aria-label="Graph canvas">
          <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block h-auto max-h-[70vh] w-full cursor-grab touch-none bg-[radial-gradient(circle_at_center,#0e1311,#060908)] active:cursor-grabbing"
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="group" aria-label="Interactive knowledge graph">
            <g transform={`translate(${view.x} ${view.y}) translate(${W / 2} ${H / 2}) scale(${view.k}) translate(${-W / 2} ${-H / 2})`}>
              {graphLinks.map((l) => {
                const a = pos.get(l.a)!, b = pos.get(l.b)!;
                const hot = sel && (l.a === sel || l.b === sel);
                return <line key={l.a + l.b} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke={hot ? "#34d399" : "#2f3d36"} strokeWidth={hot ? 2 : 1} opacity={sel && !hot ? 0.25 : 1} />;
              })}
              {nodes.map((n) => {
                const isSel = n.id === sel, near = neighbors.has(n.id);
                const dim = sel && !isSel && !near;
                return (
                  <g key={n.id} data-node transform={`translate(${n.x} ${n.y})`} tabIndex={0} role="button" aria-pressed={isSel}
                    aria-label={`${n.label}, ${n.group}`} onClick={() => setSel(isSel ? null : n.id)} onKeyDown={nodeKey(n.id)}
                    className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-white" opacity={dim ? 0.3 : 1}>
                    <circle r={isSel ? 15 : 11} fill="#0a0e0d" stroke={COLOR[n.group]} strokeWidth={isSel ? 3 : 2} />
                    <circle r={4} fill={COLOR[n.group]} />
                    <text y={26} textAnchor="middle" fontSize="12" fill={isSel || near ? "#fff" : "#c3d0c9"} className="pointer-events-none select-none">{n.label}</text>
                  </g>
                );
              })}
            </g>
          </svg>
          <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
            <Button size="sm" variant="outline" onClick={() => zoom(1.2)} aria-label="Zoom in"><Plus className="h-4 w-4" aria-hidden /></Button>
            <Button size="sm" variant="outline" onClick={() => zoom(1 / 1.2)} aria-label="Zoom out"><Minus className="h-4 w-4" aria-hidden /></Button>
            <Button size="sm" variant="outline" onClick={() => { setView({ x: 0, y: 0, k: 1 }); setSel(null); }} aria-label="Reset view"><RotateCcw className="h-4 w-4" aria-hidden /></Button>
          </div>
        </Card>
        <div className="space-y-5">
          <Card aria-labelledby="gd-h">
            <h2 id="gd-h" className="mb-2 text-sm font-semibold">{selected ? selected.label : "Details"}</h2>
            {selected ? (
              <div className="space-y-3 text-sm" aria-live="polite">
                <p className="text-xs tracking-wide text-mute uppercase">{selected.group}</p>
                <p className="text-zinc-300">{selected.summary}</p>
                <div>
                  <p className="mb-1.5 text-xs text-mute">Connected to ({neighbors.size})</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {[...neighbors].map((id) => (
                      <li key={id}><button onClick={() => setSel(id)} className="rounded-full border border-line-strong px-2.5 py-1 text-xs hover:border-emerald-400/60">{graphNodes.find((n) => n.id === id)!.label}</button></li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : <p className="text-sm text-mute">Select a node to see its summary and connections.</p>}
          </Card>
          <Card aria-labelledby="lg-h">
            <h2 id="lg-h" className="mb-2 text-sm font-semibold">Legend</h2>
            <ul className="space-y-1.5 text-sm">
              {(Object.keys(COLOR) as GraphNode["group"][]).map((g) => (
                <li key={g} className="flex items-center gap-2 capitalize"><svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden><circle cx="6" cy="6" r="5" fill={COLOR[g]} /></svg> {g}</li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
