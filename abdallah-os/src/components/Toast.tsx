import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import { cx } from "./ui";

type Kind = "success" | "error" | "info";
type Toast = { id: number; kind: Kind; text: string };
const Ctx = createContext<(kind: Kind, text: string) => void>(() => {});

export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const seq = useRef(0);
  const push = useCallback((kind: Kind, text: string) => {
    const id = ++seq.current;
    setItems((p) => [...p.slice(-3), { id, kind, text }]);
    window.setTimeout(() => setItems((p) => p.filter((t) => t.id !== id)), 4200);
  }, []);
  const Icon = { success: CheckCircle2, error: XCircle, info: Info };
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed right-4 bottom-20 z-[60] flex w-[min(92vw,22rem)] flex-col gap-2 sm:bottom-4" role="region" aria-label="Notifications" aria-live="polite">
        {items.map((t) => {
          const I = Icon[t.kind];
          return (
            <div key={t.id} role={t.kind === "error" ? "alert" : "status"}
              className={cx("anim-page pointer-events-auto flex items-start gap-2 rounded-xl border bg-ink-800 px-3 py-2.5 text-sm shadow-xl",
                t.kind === "success" && "border-emerald-400/50", t.kind === "error" && "border-red-400/60", t.kind === "info" && "border-line-strong")}>
              <I className={cx("mt-0.5 h-4 w-4 shrink-0", t.kind === "success" && "text-emerald-400", t.kind === "error" && "text-red-400", t.kind === "info" && "text-mute")} aria-hidden />
              <span dir="auto">{t.text}</span>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}
