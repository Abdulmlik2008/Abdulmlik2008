import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Mic, MicOff, MessageSquare } from "lucide-react";
import { JarvisOrb } from "../components/JarvisOrb";
import { useToast } from "../components/Toast";
import { Badge, Button, Card, PageHeader, cx, inputCls } from "../components/ui";
import { useApp } from "../app-context";
import { readStored, writeStored } from "../lib/storage";
import type { ChatMessage } from "../types";

type Alt = { transcript: string };
type Res = ArrayLike<Alt> & { isFinal: boolean };
type RecEvent = { resultIndex: number; results: ArrayLike<Res> };
type Rec = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: RecEvent) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
type RecCtor = new () => Rec;

function getCtor(): RecCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone permission was denied. Allow it in the browser's site settings and try again.",
  "service-not-allowed": "The browser blocked speech recognition for this page.",
  "no-speech": "No speech was detected. Try again closer to the microphone.",
  "audio-capture": "No microphone was found on this device.",
  network: "The browser's speech service could not be reached (it needs a network connection).",
};

export default function Voice() {
  const { settings, go } = useApp();
  const toast = useToast();
  const Ctor = getCtor();
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState("en-US");
  const [final, setFinal] = useState("");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);

  useEffect(() => () => rec.current?.abort(), []);

  function start() {
    if (!Ctor) return;
    setError(null); setInterim("");
    const r = new Ctor();
    r.lang = lang; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => {
      let f = "", i = "";
      for (let k = e.resultIndex; k < e.results.length; k++) {
        const res = e.results[k];
        (res.isFinal ? (f += res[0].transcript) : (i += res[0].transcript));
      }
      if (f) setFinal((p) => (p ? p + " " : "") + f.trim());
      setInterim(i);
    };
    r.onerror = (e) => { setError(ERRORS[e.error] ?? `Speech recognition error: ${e.error}`); setListening(false); };
    r.onend = () => { setListening(false); setInterim(""); };
    try { r.start(); rec.current = r; setListening(true); }
    catch { setError("Could not start the microphone. Try again."); }
  }
  const stop = () => rec.current?.stop();

  function toChat() {
    const t = final.trim();
    if (!t) { toast("error", "There is no transcript to send yet."); return; }
    const prev = readStored<ChatMessage[]>("chat", []);
    writeStored("chat", [...prev, { id: crypto.randomUUID(), role: "user", text: t, time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false }) }]);
    go("chat");
  }

  return (
    <>
      <PageHeader title="Voice" subtitle="A voice-mode mockup. Dictation uses your browser's built-in speech recognition when available." />
      {!Ctor && (
        <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>This browser doesn't support the Web Speech API, so the microphone is unavailable. Try a recent Chrome, Edge or Safari. You can still type in Chat.</p>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card className="flex flex-col items-center gap-4 py-8">
          <div className="h-48 w-48"><JarvisOrb state={listening ? "executing" : "ready"} paused={!listening} reduceMotion={settings.reduceMotion} pulseKey={0} /></div>
          <p className="text-sm text-mute" aria-live="polite">{listening ? "Listening…" : "Tap the microphone to dictate"}</p>
          <div className="flex items-center gap-3">
            <label htmlFor="v-lang" className="sr-only">Dictation language</label>
            <select id="v-lang" value={lang} onChange={(e) => setLang(e.target.value)} disabled={listening} className={cx(inputCls, "w-auto")}>
              <option value="en-US">English (US)</option><option value="ar-SA">العربية (السعودية)</option><option value="ar-JO">العربية (الأردن)</option>
            </select>
            <button onClick={listening ? stop : start} disabled={!Ctor} aria-pressed={listening}
              aria-label={listening ? "Stop listening" : "Start listening"}
              className={cx("grid h-16 w-16 place-items-center rounded-full border-2 transition disabled:cursor-not-allowed disabled:opacity-40",
                listening ? "border-emerald-300 bg-emerald-400 text-ink-950 shadow-[0_0_30px_-4px_rgba(52,211,153,.9)]" : "border-emerald-400/60 text-emerald-300 hover:bg-emerald-400/10")}>
              {listening ? <MicOff className="h-7 w-7" aria-hidden /> : <Mic className="h-7 w-7" aria-hidden />}
            </button>
          </div>
          {error && <p role="alert" className="max-w-md text-center text-sm text-red-300">{error}</p>}
          <div className="w-full max-w-xl">
            <label htmlFor="v-text" className="mb-1.5 block text-sm font-medium">Transcript</label>
            <textarea id="v-text" dir="auto" rows={5} value={final + (interim ? (final ? " " : "") + interim : "")}
              onChange={(e) => { setFinal(e.target.value); setInterim(""); }} placeholder="Your dictated text appears here. You can edit it."
              className={inputCls} />
            <div className="mt-3 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => { setFinal(""); setInterim(""); }} disabled={!final && !interim}>Clear</Button>
              <Button size="sm" variant="primary" onClick={toChat}><MessageSquare className="h-3.5 w-3.5" aria-hidden /> Send to Chat</Button>
            </div>
          </div>
        </Card>
        <Card aria-labelledby="vs-h">
          <h2 id="vs-h" className="mb-3 text-sm font-semibold">Speech services</h2>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center justify-between gap-2"><span>Browser dictation</span><Badge tone={Ctor ? "green" : "red"}>{Ctor ? "Available" : "Unsupported"}</Badge></li>
            <li className="flex items-center justify-between gap-2"><span>Speech-to-text service</span><Badge>Not connected</Badge></li>
            <li className="flex items-center justify-between gap-2"><span>Text-to-speech service</span><Badge>Not connected</Badge></li>
          </ul>
          <p className="mt-4 text-xs leading-relaxed text-mute">Dictation is handled by your browser; some browsers send audio to their own speech service. Abdallah OS itself records and uploads nothing. Server-side speech-to-text and text-to-speech would need a backend, which this demo doesn't have.</p>
        </Card>
      </div>
    </>
  );
}
