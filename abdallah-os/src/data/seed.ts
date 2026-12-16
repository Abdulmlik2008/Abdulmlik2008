import type {
  CalendarEvent, ChatMessage, FileNode, GraphLink, GraphNode, InboxMessage,
  MemoryProfile, Settings, Skill, WorkbenchItem,
} from "../types";

export const DEMO_NOTE = "Demo data — not connected to any real account.";

export const skills: Skill[] = [
  { id: "ai-radar", name: "AI Radar", description: "Scans a saved watch-list and summarises what changed in AI this week.", workflow: "Research", enabled: true, placeholder: "e.g. Summarise this week's AI video-tool news" },
  { id: "content-drafts", name: "Content Drafts", description: "Turns a raw idea into a hook, outline and first draft in your voice.", workflow: "Create", enabled: true, placeholder: "e.g. Draft a 45s reel about prompt habits" },
  { id: "html-explainers", name: "HTML Explainers", description: "Builds a one-page visual explainer from a topic or a pasted note.", workflow: "Diagram", enabled: true, placeholder: "e.g. Explain RAG with a simple diagram" },
  { id: "video-editor", name: "Video Editor", description: "Drafts a cut list, captions and b-roll suggestions for a clip.", workflow: "Media", enabled: false, placeholder: "e.g. Cut list for a 60s talking-head clip" },
  { id: "research-assistant", name: "Research Assistant", description: "Collects sources on a question and keeps a short cited summary.", workflow: "Research", enabled: true, placeholder: "e.g. What makes short videos retain viewers?" },
  { id: "content-planner", name: "Content Planner", description: "Lays out a weekly posting plan across your platforms.", workflow: "Automation", enabled: true, placeholder: "e.g. Plan next week, 4 posts, 2 platforms" },
];

export const workbench: WorkbenchItem[] = [
  { id: "w1", kind: "task", title: "Review Friday reel script", meta: "Due Fri" },
  { id: "w2", kind: "task", title: "Pick thumbnails for YouTube explainer", meta: "Due Sat" },
  { id: "w3", kind: "draft", title: "Draft: 5 prompt habits that save time", meta: "Updated 2h ago" },
  { id: "w4", kind: "draft", title: "Draft: Why I moved my notes into one vault", meta: "Updated yesterday" },
  { id: "w5", kind: "board", title: "Teaching board: how RAG works", meta: "6 cards" },
  { id: "w6", kind: "reference", title: "Reference reel: pacing & captions", meta: "Saved clip" },
];

export const audience = [
  { id: "instagram", name: "Instagram", handle: "@your.handle", followers: 12480, reach: [42, 48, 45, 60, 58, 71, 78], engagement: 4.8, growth: 2.1 },
  { id: "youtube", name: "YouTube", handle: "Your Channel", followers: 8230, reach: [30, 33, 41, 39, 44, 52, 55], engagement: 6.2, growth: 1.4 },
  { id: "tiktok", name: "TikTok", handle: "@your.handle", followers: 21950, reach: [55, 49, 66, 80, 74, 92, 101], engagement: 7.9, growth: 3.6 },
];

export const todaySummary = [
  "2 posts scheduled and 1 draft waiting for review",
  "3 unread messages in Inbox",
  "AI Radar last ran this morning (simulated)",
];

export const systemStatus = [
  { id: "agent", label: "Agent connection", value: "Demo mode", ok: false },
  { id: "router", label: "Skill router", value: "Local simulation", ok: true },
  { id: "voice", label: "Voice", value: "Browser only", ok: true },
];

export const recentTasks = [
  { id: "r1", title: "Content Planner — weekly plan", status: "Done (simulated)", time: "09:12" },
  { id: "r2", title: "AI Radar — weekly scan", status: "Done (simulated)", time: "08:40" },
  { id: "r3", title: "Content Drafts — reel hook", status: "Needs review", time: "Yesterday" },
];

export const quickPrompts = [
  "خطط لمحتوى هذا الأسبوع",
  "لخّص آخر الأخبار",
  "حوّل الفكرة إلى مسودة",
];

function pad(n: number) { return String(n).padStart(2, "0"); }
export function isoDate(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function offset(days: number) { const d = new Date(); d.setDate(d.getDate() + days); return isoDate(d); }

export function seedEvents(): CalendarEvent[] {
  return [
    { id: "e1", title: "Publish: prompt habits reel", date: offset(1), kind: "content" },
    { id: "e2", title: "Review thumbnails", date: offset(2), kind: "task" },
    { id: "e3", title: "YouTube explainer upload", date: offset(4), kind: "content" },
    { id: "e4", title: "Weekly planning with Jarvis", date: offset(0), kind: "meeting" },
    { id: "e5", title: "Batch-record 3 shorts", date: offset(6), kind: "task" },
  ];
}

export const inbox: InboxMessage[] = [
  { id: "m1", from: "AI Radar", subject: "Weekly digest is ready", preview: "7 items matched your watch-list. Two look relevant to your next video.", time: "09:10", read: false, tag: "idea" },
  { id: "m2", from: "System", subject: "Connectors are not enabled", preview: "This demo build runs entirely in your browser; no accounts are linked.", time: "08:55", read: false, tag: "system" },
  { id: "m3", from: "Audience signals", subject: "A reel is trending above your usual range", preview: "Sample alert for the UI — not from a real platform.", time: "Yesterday", read: false, tag: "audience" },
  { id: "m4", from: "Content Planner", subject: "Plan for next week drafted", preview: "4 posts across 2 platforms. Review and approve when ready.", time: "Yesterday", read: true, tag: "idea" },
  { id: "m5", from: "System", subject: "Storage almost full (sample)", preview: "Example warning to show how alerts look in the inbox.", time: "Mon", read: true, tag: "alert" },
];

export function seedChat(): ChatMessage[] {
  return [
    { id: "c1", role: "jarvis", text: "Hi, I'm Jarvis. This is a local demo — I can't reach real models yet, but you can try the interface.", time: "09:00", simulated: true },
    { id: "c2", role: "user", text: "اقترح لي فكرة فيديو قصير عن الذكاء الاصطناعي", time: "09:01" },
    { id: "c3", role: "jarvis", text: "Sample idea: «3 أشياء تغيّرت في أدوات الذكاء الاصطناعي هذا الأسبوع» — hook in 3s, three quick screens, end with a question.", time: "09:01", simulated: true },
  ];
}

export const cannedReplies = [
  "Noted. In a connected build I would draft this for you; here is a placeholder outline: Hook → Context → 3 beats → Call to action.",
  "Simulated reply: I would check your Memory preferences first, then propose two options and wait for your pick.",
  "This is a local demo response. Connect a backend and an AI provider to get real answers.",
];

const f = (id: string, name: string, path: string, size: string, updated: string, body: string): FileNode =>
  ({ id, name, type: "md", path, size, updated, body });

export const fileTree: FileNode[] = [
  { id: "d1", name: "Ideas", type: "folder", path: "/Ideas", children: [
    f("f1", "reel-hooks.md", "/Ideas/reel-hooks.md", "2.1 KB", "Today", "# Reel hooks\n\n- Start with the result, then show the steps.\n- One idea per video.\n- End with a question that invites comments."),
    f("f2", "video-ideas.md", "/Ideas/video-ideas.md", "3.4 KB", "Yesterday", "# Video ideas\n\n1. Prompt habits that save time\n2. One vault for all notes\n3. How RAG works in 60 seconds"),
  ]},
  { id: "d2", name: "Drafts", type: "folder", path: "/Drafts", children: [
    f("f3", "prompt-habits.md", "/Drafts/prompt-habits.md", "4.8 KB", "2h ago", "# 5 prompt habits\n\nDraft in progress.\n\n## Hook\nYou're typing prompts wrong — here's the fix."),
    f("f4", "one-vault.md", "/Drafts/one-vault.md", "3.0 KB", "Yesterday", "# Why one vault\n\nOutline only. Needs examples."),
  ]},
  { id: "d3", name: "Research", type: "folder", path: "/Research", children: [
    f("f5", "retention-notes.md", "/Research/retention-notes.md", "5.6 KB", "Mon", "# Retention notes\n\nSample notes about pacing, captions and loops."),
    f("f6", "ai-news-week.md", "/Research/ai-news-week.md", "2.7 KB", "Mon", "# AI news — week\n\nPlaceholder digest created by AI Radar (simulated)."),
  ]},
  { id: "d4", name: "Foundations", type: "folder", path: "/Foundations", children: [
    f("f7", "voice-and-tone.md", "/Foundations/voice-and-tone.md", "1.2 KB", "Last week", "# Voice and tone\n\nFriendly, direct, no hype. Short sentences."),
    f("f8", "audience.md", "/Foundations/audience.md", "1.9 KB", "Last week", "# Audience\n\nCreators and curious people who want practical AI tips."),
  ]},
];

export const memoryDefault: MemoryProfile = {
  persona: "Jarvis — a calm, practical assistant for a content creator. Proposes options, asks before acting, keeps answers short.",
  tone: "Friendly, direct, no hype",
  language: "Arabic and English",
  writingRules: "Open with the result. One idea per post. Short sentences. End with a question.",
  avoid: "Clickbait, fake statistics, claims I can't back up.",
  sources: [
    { id: "s1", label: "Ideas folder", enabled: true },
    { id: "s2", label: "Saved research notes", enabled: true },
    { id: "s3", label: "Past drafts", enabled: true },
    { id: "s4", label: "Reference clips", enabled: false },
  ],
};

export const graphNodes: GraphNode[] = [
  { id: "g1", label: "Content strategy", group: "project", summary: "Top-level plan: topics, cadence and platforms." },
  { id: "g2", label: "Prompt habits", group: "idea", summary: "Video idea about five habits that improve prompts." },
  { id: "g3", label: "Reel hooks", group: "note", summary: "Patterns for the first three seconds." },
  { id: "g4", label: "Retention notes", group: "note", summary: "Pacing, captions and loops that keep viewers." },
  { id: "g5", label: "AI news digest", group: "source", summary: "Weekly list of tool updates worth covering." },
  { id: "g6", label: "How RAG works", group: "idea", summary: "Explainer using a simple diagram." },
  { id: "g7", label: "Voice & tone", group: "note", summary: "How the writing should sound." },
  { id: "g8", label: "Audience", group: "note", summary: "Who the content is for and what they ask." },
  { id: "g9", label: "One-vault setup", group: "idea", summary: "Why keep all notes in one place." },
  { id: "g10", label: "Weekly plan", group: "project", summary: "This week's posts and deadlines." },
  { id: "g11", label: "Reference clips", group: "source", summary: "Saved clips used for pacing study." },
];

export const graphLinks: GraphLink[] = [
  { a: "g1", b: "g2" }, { a: "g1", b: "g6" }, { a: "g1", b: "g10" }, { a: "g1", b: "g8" },
  { a: "g2", b: "g3" }, { a: "g2", b: "g7" }, { a: "g3", b: "g4" }, { a: "g4", b: "g11" },
  { a: "g5", b: "g6" }, { a: "g5", b: "g10" }, { a: "g9", b: "g7" }, { a: "g9", b: "g1" },
  { a: "g10", b: "g2" }, { a: "g8", b: "g7" },
];

export const integrations = [
  { id: "i1", name: "AI provider (Claude / Codex)", note: "Needs a backend and your own API key." },
  { id: "i2", name: "Instagram", note: "Needs OAuth through a backend." },
  { id: "i3", name: "YouTube", note: "Needs OAuth through a backend." },
  { id: "i4", name: "TikTok", note: "Needs OAuth through a backend." },
  { id: "i5", name: "Calendar & Mail", note: "Needs OAuth through a backend." },
  { id: "i6", name: "Speech-to-text / text-to-speech service", note: "Needs a speech service; this demo only uses the browser." },
];

export const settingsDefault: Settings = { displayName: "Abdallah", reduceMotion: false, compact: false, agent: "Claude Code" };
