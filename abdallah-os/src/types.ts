export type RouteId =
  | "dashboard" | "skills" | "calendar" | "inbox" | "chat"
  | "voice" | "files" | "memory" | "graph" | "settings";

export type JarvisState = "ready" | "thinking" | "executing";

export type Skill = {
  id: string;
  name: string;
  description: string;
  workflow: "Research" | "Create" | "Diagram" | "Automation" | "Media";
  enabled: boolean;
  placeholder: string;
};

export type WorkbenchItem = {
  id: string;
  kind: "task" | "draft" | "board" | "reference";
  title: string;
  meta: string;
  done?: boolean;
};

export type CalendarEvent = {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  kind: "content" | "task" | "meeting";
};

export type InboxMessage = {
  id: string;
  from: string;
  subject: string;
  preview: string;
  time: string;
  read: boolean;
  tag: "alert" | "idea" | "system" | "audience";
};

export type ChatMessage = {
  id: string;
  role: "user" | "jarvis";
  text: string;
  time: string;
  simulated?: boolean;
};

export type FileNode = {
  id: string;
  name: string;
  type: "folder" | "md";
  path: string;
  size?: string;
  updated?: string;
  body?: string;
  children?: FileNode[];
};

export type MemoryProfile = {
  persona: string;
  tone: string;
  language: string;
  writingRules: string;
  avoid: string;
  sources: { id: string; label: string; enabled: boolean }[];
};

export type GraphNode = { id: string; label: string; group: "idea" | "note" | "source" | "project"; summary: string };
export type GraphLink = { a: string; b: string };

export type Settings = {
  displayName: string;
  reduceMotion: boolean;
  compact: boolean;
  agent: "Claude Code" | "Codex";
};

export type TaskRun = { skillId: string; input: string; status: "running" | "done"; startedAt: number };
