import { useEffect, useRef } from "react";
import type { JarvisState } from "../types";

type Props = { state: JarvisState; paused: boolean; reduceMotion: boolean; pulseKey: number };
type P = { r: number; a0: number; s: number; b: number };

const COLORS: Record<JarvisState, [number, number, number]> = {
  ready: [226, 240, 233],
  thinking: [167, 243, 208],
  executing: [52, 211, 153],
};
const SPEED: Record<JarvisState, number> = { ready: 0.35, thinking: 1.1, executing: 2.0 };

function makeParticles(n: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < n; i++) {
    if (i % 4 === 3) {
      // diffuse disc so the galaxy has body between the arms
      out.push({ r: Math.pow(Math.random(), 0.75), a0: Math.random() * Math.PI * 2, s: 0.5 + Math.random() * 0.9, b: 0.25 + Math.random() * 0.35 });
      continue;
    }
    const arm = i % 2;
    const r = Math.pow(Math.random(), 0.8);
    const jitter = (Math.random() + Math.random() + Math.random() - 1.5) * (0.14 + r * 0.42);
    out.push({ r, a0: arm * Math.PI + r * 3.7 + jitter, s: 0.7 + Math.random() * 1.3, b: 0.55 + Math.random() * 0.45 });
  }
  return out;
}

/** Lightweight Canvas 2D spiral galaxy. No external assets; honours reduced motion and pause. */
export function JarvisOrb({ state, paused, reduceMotion, pulseKey }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ state, paused, reduceMotion, pulseAt: -1 });
  live.current.state = state;
  live.current.paused = paused;
  live.current.reduceMotion = reduceMotion;

  useEffect(() => {
    if (pulseKey > 0) live.current.pulseAt = performance.now();
  }, [pulseKey]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const parts = makeParticles(3600);
    let size = 0, dpr = 1, raf = 0, t = 0, last = performance.now();

    const resize = () => {
      const box = canvas.parentElement!.getBoundingClientRect();
      size = Math.max(120, Math.min(box.width, box.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      draw(performance.now());
    };

    const draw = (now: number) => {
      const { state: st, pulseAt } = live.current;
      const [cr, cg, cb] = COLORS[st];
      const R = size * 0.46;
      const cx = size / 2, cy = size / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const breathe = st === "ready" ? 1 : 1 + Math.sin(t * (st === "thinking" ? 3 : 5)) * 0.025;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.3);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${st === "ready" ? 0.35 : 0.55})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);

      ctx.globalCompositeOperation = "lighter";
      for (const p of parts) {
        const omega = 0.16 / (0.22 + p.r);
        const a = p.a0 + t * omega;
        const rad = p.r * R * breathe;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        const alpha = Math.min(1, p.b * (1.1 - p.r * 0.45) * 0.85);
        ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`;
        const s = p.s * (size > 300 ? 1.15 : 0.9);
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }

      ctx.globalCompositeOperation = "source-over";
      if (pulseAt > 0) {
        const k = (now - pulseAt) / 1500;
        if (k < 1) {
          ctx.beginPath();
          ctx.arc(cx, cy, k * R * 1.15, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(52,211,153,${(1 - k) * 0.8})`;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    };

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const { paused: pz, reduceMotion: rm, state: st } = live.current;
      if (!pz && !rm) t += dt * SPEED[st];
      draw(now);
      raf = requestAnimationFrame(loop);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);
    resize();
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  return <canvas ref={ref} className="block h-full w-full" role="img"
    aria-label={`Jarvis visual, state: ${state}${paused ? ", motion paused" : ""}`} />;
}
