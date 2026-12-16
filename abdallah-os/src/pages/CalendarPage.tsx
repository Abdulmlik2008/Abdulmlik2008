import { useMemo, useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, EmptyState, Field, PageHeader, cx, inputCls } from "../components/ui";
import { useLocalStorage } from "../lib/storage";
import { isoDate, seedEvents } from "../data/seed";
import type { CalendarEvent } from "../types";
import { CalendarDays } from "lucide-react";

const SEED = seedEvents();
const KIND_DOT = { content: "bg-emerald-400", task: "bg-amber-400", meeting: "bg-sky-400" } as const;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function CalendarPage() {
  const toast = useToast();
  const [events, setEvents] = useLocalStorage<CalendarEvent[]>("events", SEED);
  const today = isoDate(new Date());
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(today);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<CalendarEvent["kind"]>("content");

  const cells = useMemo(() => {
    const first = cursor.getDay();
    const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    return Array.from({ length: Math.ceil((first + days) / 7) * 7 }, (_, i) => {
      const n = i - first + 1;
      return n < 1 || n > days ? null : isoDate(new Date(cursor.getFullYear(), cursor.getMonth(), n));
    });
  }, [cursor]);

  const byDate = useMemo(() => {
    const m = new Map<string, CalendarEvent[]>();
    events.forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e]));
    return m;
  }, [events]);

  const dayEvents = byDate.get(selected) ?? [];
  const shift = (n: number) => setCursor((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));

  function add(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) { toast("error", "Give the event a title."); return; }
    setEvents((p) => [...p, { id: crypto.randomUUID(), title: title.trim(), date: selected, kind }]);
    setTitle("");
    toast("success", "Demo event added (saved in this browser only).");
  }

  return (
    <>
      <PageHeader title="Calendar" subtitle="A simple planner for content and tasks. Events are stored only in your browser." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card aria-label="Month view">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold" aria-live="polite">{cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" aria-hidden /></Button>
              <Button size="sm" variant="ghost" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)); setSelected(today); }}>Today</Button>
              <Button size="sm" variant="ghost" onClick={() => shift(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" aria-hidden /></Button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-mute" aria-hidden>{DOW.map((d) => <div key={d}>{d}</div>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} aria-hidden />;
              const ev = byDate.get(d) ?? [];
              const sel = d === selected;
              return (
                <button key={d} onClick={() => setSelected(d)} aria-pressed={sel}
                  aria-label={`${new Date(d + "T00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}, ${ev.length} events`}
                  className={cx("flex aspect-square min-h-12 flex-col items-center justify-start gap-1 rounded-xl border p-1.5 text-sm transition",
                    sel ? "border-emerald-400 bg-emerald-400/10" : "border-line hover:border-line-strong hover:bg-white/[0.03]",
                    d === today && !sel && "border-emerald-400/40")}>
                  <span className={cx(d === today && "font-bold text-emerald-300")}>{Number(d.slice(8))}</span>
                  <span className="flex gap-0.5" aria-hidden>
                    {ev.slice(0, 3).map((x) => <span key={x.id} className={cx("h-1.5 w-1.5 rounded-full", KIND_DOT[x.kind])} />)}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 flex flex-wrap gap-3 text-xs text-mute">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> Content</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> Task</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-400" /> Meeting</span>
          </p>
        </Card>

        <div className="space-y-5">
          <Card aria-labelledby="day-h">
            <h2 id="day-h" className="mb-3 text-sm font-semibold">{new Date(selected + "T00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}</h2>
            {dayEvents.length === 0 ? (
              <EmptyState icon={<CalendarDays className="h-7 w-7" />} title="Nothing planned" hint="Add a demo event below." />
            ) : (
              <ul className="space-y-2">
                {dayEvents.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
                    <span className="flex min-w-0 items-center gap-2"><span className={cx("h-2 w-2 shrink-0 rounded-full", KIND_DOT[e.kind])} aria-hidden /><span dir="auto" className="truncate text-sm">{e.title}</span></span>
                    <span className="flex items-center gap-1">
                      <Badge className="capitalize">{e.kind}</Badge>
                      <button aria-label={`Delete ${e.title}`} onClick={() => { setEvents((p) => p.filter((x) => x.id !== e.id)); toast("info", "Event removed."); }}
                        className="rounded-lg p-1.5 text-mute hover:bg-red-500/10 hover:text-red-300"><Trash2 className="h-4 w-4" aria-hidden /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card aria-labelledby="add-h">
            <h2 id="add-h" className="mb-3 text-sm font-semibold">Add demo event</h2>
            <form onSubmit={add} className="space-y-3">
              <Field id="ev-title" label="Title"><input id="ev-title" dir="auto" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="e.g. Record reel" /></Field>
              <Field id="ev-kind" label="Type">
                <select id="ev-kind" value={kind} onChange={(e) => setKind(e.target.value as CalendarEvent["kind"])} className={inputCls}>
                  <option value="content">Content</option><option value="task">Task</option><option value="meeting">Meeting</option>
                </select>
              </Field>
              <p className="text-xs text-mute">Date: {selected}</p>
              <Button type="submit" variant="primary" className="w-full"><Plus className="h-4 w-4" aria-hidden /> Add event</Button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
