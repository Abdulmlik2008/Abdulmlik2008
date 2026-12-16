import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Send, Trash2 } from "lucide-react";
import { useToast } from "../components/Toast";
import { Badge, Button, cx, inputCls } from "../components/ui";
import { PageHeader } from "../components/ui";
import { useApp } from "../app-context";
import { useLocalStorage } from "../lib/storage";
import { cannedReplies, seedChat } from "../data/seed";
import type { ChatMessage } from "../types";

const SEED = seedChat();
const now = () => new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });

export default function Chat() {
  const { simulateWork, jarvis } = useApp();
  const toast = useToast();
  const [msgs, setMsgs] = useLocalStorage<ChatMessage[]>("chat", SEED);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs, typing]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const t = text.trim();
    if (!t) { toast("error", "Write a message first."); return; }
    if (typing) return;
    setMsgs((p) => [...p, { id: crypto.randomUUID(), role: "user", text: t, time: now() }]);
    setText("");
    setTyping(true);
    await simulateWork(700, 700);
    if (!alive.current) return;
    setTyping(false);
    setMsgs((p) => [...p, { id: crypto.randomUUID(), role: "jarvis", text: cannedReplies[p.length % cannedReplies.length], time: now(), simulated: true }]);
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  };

  return (
    <div className="flex h-[calc(100dvh-9rem)] min-h-[28rem] flex-col sm:h-[calc(100dvh-8rem)]">
      <PageHeader title="Chat" subtitle="Messages stay in this browser. Jarvis replies are canned examples — no AI model is connected."
        actions={<Button size="sm" variant="ghost" onClick={() => { setMsgs([]); toast("info", "Conversation cleared."); }} disabled={msgs.length === 0}><Trash2 className="h-3.5 w-3.5" aria-hidden /> Clear</Button>} />
      <div className="scroll-thin flex-1 space-y-3 overflow-y-auto rounded-2xl border border-line bg-ink-900/60 p-4" role="log" aria-label="Conversation" aria-live="polite">
        {msgs.length === 0 && <p className="py-10 text-center text-sm text-mute">No messages yet. Say hello to Jarvis.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={cx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
            <div className={cx("max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm", m.role === "user" ? "bg-emerald-400/15 text-emerald-50 ring-1 ring-emerald-400/30" : "border border-line bg-ink-800")}>
              <p dir="auto" className="whitespace-pre-wrap">{m.text}</p>
              <p className="mt-1 flex items-center gap-2 text-[11px] text-mute">{m.role === "user" ? "You" : "Jarvis"} · {m.time}{m.simulated && <Badge tone="amber">Simulated</Badge>}</p>
            </div>
          </div>
        ))}
        {typing && (
          <div className="flex justify-start" role="status" aria-label="Jarvis is typing">
            <div className="flex items-center gap-1 rounded-2xl border border-line bg-ink-800 px-4 py-3">
              <span className="dot-1 h-1.5 w-1.5 rounded-full bg-emerald-400" /><span className="dot-2 h-1.5 w-1.5 rounded-full bg-emerald-400" /><span className="dot-3 h-1.5 w-1.5 rounded-full bg-emerald-400" />
            </div>
          </div>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={send} className="mt-3 flex items-end gap-2">
        <label htmlFor="chat-in" className="sr-only">Message to Jarvis</label>
        <textarea id="chat-in" dir="auto" rows={2} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
          placeholder="Message Jarvis… (Enter to send, Shift+Enter for a new line)" className={cx(inputCls, "resize-none")} />
        <Button type="submit" variant="primary" className="h-11" loading={typing || jarvis !== "ready"} aria-label="Send message"><Send className="h-4 w-4" aria-hidden /></Button>
      </form>
    </div>
  );
}
