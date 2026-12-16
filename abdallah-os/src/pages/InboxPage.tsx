import { useState } from "react";
import { Bell, CheckCheck, Lightbulb, Mail, MailOpen, Settings2, Users } from "lucide-react";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, EmptyState, PageHeader, cx } from "../components/ui";
import { useApp } from "../app-context";
import type { InboxMessage } from "../types";

const TAG: Record<InboxMessage["tag"], { icon: typeof Bell; tone: "green" | "amber" | "red" | "neutral" }> = {
  alert: { icon: Bell, tone: "red" }, idea: { icon: Lightbulb, tone: "green" },
  system: { icon: Settings2, tone: "neutral" }, audience: { icon: Users, tone: "amber" },
};

export default function InboxPage() {
  const { inbox, setInbox } = useApp();
  const toast = useToast();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [open, setOpen] = useState<string | null>(null);
  const unread = inbox.filter((m) => !m.read).length;
  const shown = filter === "unread" ? inbox.filter((m) => !m.read) : inbox;

  const setRead = (id: string, read: boolean) => setInbox((p) => p.map((m) => (m.id === id ? { ...m, read } : m)));

  return (
    <>
      <PageHeader title="Inbox" subtitle="Sample alerts and messages from Jarvis and its skills. Nothing here comes from a real mailbox."
        actions={
          <>
            <div role="group" aria-label="Filter" className="flex rounded-xl border border-line-strong p-0.5 text-xs">
              {(["all", "unread"] as const).map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}
                  className={cx("rounded-lg px-3 py-1.5 capitalize", filter === f ? "bg-emerald-400/15 text-emerald-300" : "text-zinc-400 hover:text-white")}>
                  {f}{f === "unread" && unread > 0 ? ` (${unread})` : ""}
                </button>
              ))}
            </div>
            <Button size="sm" disabled={unread === 0} onClick={() => { setInbox((p) => p.map((m) => ({ ...m, read: true }))); toast("success", "All messages marked as read."); }}>
              <CheckCheck className="h-3.5 w-3.5" aria-hidden /> Mark all read
            </Button>
          </>
        } />
      {shown.length === 0 ? (
        <EmptyState icon={<MailOpen className="h-8 w-8" />} title={filter === "unread" ? "You're all caught up" : "Inbox is empty"} hint="New alerts from Jarvis will appear here." />
      ) : (
        <ul className="space-y-2">
          {shown.map((m) => {
            const T = TAG[m.tag];
            const expanded = open === m.id;
            return (
              <li key={m.id}>
                <Card className={cx("p-0", !m.read && "border-emerald-400/30")} as="article">
                  <button onClick={() => { setOpen(expanded ? null : m.id); if (!m.read) setRead(m.id, true); }} aria-expanded={expanded}
                    className="flex w-full items-start gap-3 rounded-2xl p-4 text-left">
                    <T.icon className={cx("mt-0.5 h-4 w-4 shrink-0", m.read ? "text-mute" : "text-emerald-400")} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={cx("truncate text-sm", m.read ? "text-zinc-300" : "font-semibold")}>{m.subject}</span>
                        {!m.read && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" aria-label="Unread" />}
                      </span>
                      <span className="block text-xs text-mute">{m.from} · {m.time}</span>
                      <span dir="auto" className={cx("mt-1 block text-sm text-zinc-400", !expanded && "truncate")}>{m.preview}</span>
                    </span>
                    <Badge tone={T.tone} className="hidden shrink-0 capitalize sm:inline-flex">{m.tag}</Badge>
                  </button>
                  {expanded && (
                    <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
                      <span className="text-xs text-mute">Sample message</span>
                      <Button size="sm" variant="ghost" onClick={() => setRead(m.id, !m.read)}>
                        {m.read ? <Mail className="h-3.5 w-3.5" aria-hidden /> : <MailOpen className="h-3.5 w-3.5" aria-hidden />}
                        Mark as {m.read ? "unread" : "read"}
                      </Button>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
