import type { GraphLink, GraphNode } from "../types";

export type Placed = GraphNode & { x: number; y: number };

/** Small deterministic force layout (repulsion + springs + centering). Runs once; no animation loop. */
export function layoutGraph(nodes: GraphNode[], links: GraphLink[], w: number, h: number): Placed[] {
  const n = nodes.length;
  const pts = nodes.map((nd, i) => {
    const ang = (i / n) * Math.PI * 2;
    return { ...nd, x: w / 2 + Math.cos(ang) * 200, y: h / 2 + Math.sin(ang) * 140, vx: 0, vy: 0 };
  });
  const idx = new Map(pts.map((p, i) => [p.id, i]));
  for (let step = 0; step < 260; step++) {
    const cool = 1 - step / 260;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pts[i].x - pts[j].x;
        let dy = pts[i].y - pts[j].y;
        const d2 = Math.max(dx * dx + dy * dy, 80);
        const f = 5200 / d2;
        const d = Math.sqrt(d2);
        dx /= d; dy /= d;
        pts[i].vx += dx * f; pts[i].vy += dy * f;
        pts[j].vx -= dx * f; pts[j].vy -= dy * f;
      }
    }
    for (const l of links) {
      const a = pts[idx.get(l.a)!], b = pts[idx.get(l.b)!];
      if (!a || !b) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.max(Math.hypot(dx, dy), 1);
      const f = (d - 120) * 0.02;
      a.vx += (dx / d) * f; a.vy += (dy / d) * f;
      b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
    }
    for (const p of pts) {
      p.vx += (w / 2 - p.x) * 0.004;
      p.vy += (h / 2 - p.y) * 0.004;
      p.x += Math.max(-12, Math.min(12, p.vx)) * cool;
      p.y += Math.max(-12, Math.min(12, p.vy)) * cool;
      p.vx *= 0.6; p.vy *= 0.6;
    }
  }
  return pts.map(({ vx: _vx, vy: _vy, ...rest }) => rest);
}
