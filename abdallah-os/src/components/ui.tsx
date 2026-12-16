import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Loader2 } from "lucide-react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function Card({ className, children, as: Tag = "section", ...rest }: {
  className?: string; children: ReactNode; as?: "section" | "div" | "article"; "aria-label"?: string; "aria-labelledby"?: string;
}) {
  return (
    <Tag className={cx("rounded-2xl border border-line bg-ink-900/80 p-4 transition-colors hover:border-line-strong", className)} {...rest}>
      {children}
    </Tag>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "danger";
  size?: "sm" | "md";
  loading?: boolean;
};

export function Button({ variant = "outline", size = "md", loading, className, children, disabled, ...rest }: BtnProps) {
  const v = {
    primary: "bg-emerald-400 text-ink-950 hover:bg-emerald-300 font-semibold shadow-[0_0_20px_-6px_rgba(52,211,153,.8)]",
    outline: "border border-line-strong text-zinc-100 hover:border-emerald-400/60 hover:bg-emerald-400/5",
    ghost: "text-zinc-300 hover:bg-white/5 hover:text-white",
    danger: "border border-red-500/50 text-red-300 hover:bg-red-500/10",
  }[variant];
  const s = size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm";
  return (
    <button
      className={cx("inline-flex items-center justify-center gap-2 rounded-xl transition disabled:cursor-not-allowed disabled:opacity-50", v, s, className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <Loader2 className="anim-spin h-4 w-4" aria-hidden />}
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "green" | "amber" | "red"; className?: string }) {
  const t = {
    neutral: "border-line-strong text-zinc-300",
    green: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
    amber: "border-amber-400/40 bg-amber-400/10 text-amber-300",
    red: "border-red-400/40 bg-red-400/10 text-red-300",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium", t, className)}>{children}</span>;
}

export function DemoBadge({ label = "Demo data" }: { label?: string }) {
  return <Badge tone="amber">{label}</Badge>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm text-mute">
      <Loader2 className="anim-spin h-4 w-4 text-emerald-400" aria-hidden /> {label}…
    </span>
  );
}

export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
      <div className="text-emerald-400/80" aria-hidden>{icon}</div>
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="max-w-xs text-xs text-mute">{hint}</p>}
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium text-zinc-200">{label}</label>
      {children}
      {hint && <p className="text-xs text-mute">{hint}</p>}
    </div>
  );
}

export const inputCls =
  "w-full rounded-xl border border-line-strong bg-ink-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 transition hover:border-zinc-600 focus:border-emerald-400/70 focus:outline-none focus:ring-2 focus:ring-emerald-400/30";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx("relative h-6 w-11 shrink-0 rounded-full border transition", checked ? "border-emerald-400 bg-emerald-400/30" : "border-line-strong bg-ink-800")}
    >
      <span className={cx("absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white transition-all", checked ? "left-5.5" : "left-0.5")} />
    </button>
  );
}
