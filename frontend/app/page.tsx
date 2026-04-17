"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { fetchEvents, matchFace, type Event } from "@/lib/api";
type Stage = "select" | "capture" | "processing" | "done" | "error";
export default function GuestPage() {
  const router = useRouter();
  const [events, setEvents] = useState<Event[]>([]);
  const [eventId, setEventId] = useState("");
  const [stage, setStage] = useState<Stage>("select");
  const [preview, setPreview] = useState<string | null>(null);
  const [selfieFile, setSelfie] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    fetchEvents().then((evs) => { setEvents(evs); if (evs.length === 1) setEventId(evs[0].id); }).catch(() => setErrorMsg("Could not load events."));
  }, []);
  const onFile = useCallback((file: File) => { setSelfie(file); setPreview(URL.createObjectURL(file)); setStage("capture"); }, []);
  const onDrop = useCallback((e: React.DragEvent) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) onFile(f); }, [onFile]);
  const handleSubmit = async () => {
    if (!selfieFile || !eventId) return;
    setStage("processing"); setErrorMsg("");
    try {
      const data = await matchFace(eventId, selfieFile);
      sessionStorage.setItem("matchResult", JSON.stringify(data));
      router.push("/results");
    } catch (err: unknown) { setErrorMsg(err instanceof Error ? err.message : "Something went wrong."); setStage("error"); }
  };
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-semibold text-white">Find your photos</h1>
          <p className="text-slate-400 mt-1 text-sm">Upload a selfie and we will find every photo of you from the event.</p>
        </div>
        <div className="bg-slate-900/80 backdrop-blur border border-slate-700/50 rounded-2xl p-6 shadow-2xl">
          {events.length > 1 && (
            <div className="mb-5">
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Select your event</label>
              <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">Choose event</option>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
              </select>
            </div>
          )}
          <div onDrop={onDrop} onDragOver={(e) => e.preventDefault()} onClick={() => stage !== "processing" && inputRef.current?.click()}
            className={`relative cursor-pointer rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center overflow-hidden ${stage === "processing" ? "border-indigo-500/50 cursor-not-allowed" : "border-slate-600 hover:border-indigo-500 hover:bg-indigo-500/5"} ${preview ? "h-64" : "h-48"}`}>
            {preview ? (
              <>
                <img src={preview} alt="Your selfie" className="w-full h-full object-cover" />
                {stage !== "processing" && <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity"><span className="text-white text-sm">Change photo</span></div>}
              </>
            ) : (
              <div className="text-center p-6">
                <p className="text-slate-300 text-sm font-medium">Tap to upload your selfie</p>
                <p className="text-slate-500 text-xs mt-1">JPEG, PNG or WebP</p>
              </div>
            )}
            {stage === "processing" && <div className="absolute inset-0 bg-slate-900/80 flex flex-col items-center justify-center gap-3"><div className="w-8 h-8 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" /><p className="text-white text-sm">Scanning your face...</p></div>}
          </div>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" capture="user" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
          {stage === "error" && <div className="mt-4 rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3"><p className="text-red-400 text-sm">{errorMsg}</p><button onClick={() => { setStage(preview ? "capture" : "select"); setErrorMsg(""); }} className="text-red-300 text-xs underline mt-1">Try again</button></div>}
          <button onClick={handleSubmit} disabled={!selfieFile || !eventId || stage === "processing"} className="mt-5 w-full py-3 rounded-xl font-medium text-sm transition-all bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:cursor-not-allowed">
            {stage === "processing" ? "Searching..." : "Find my photos"}
          </button>
          <p className="text-center text-slate-500 text-xs mt-4">Your selfie is never stored.</p>
          <p className="text-center mt-3"><a href="/contribute" className="text-emerald-400 hover:text-emerald-300 text-xs underline">Share photos you took at the event</a></p>
        </div>
      </div>
    </main>
  );
}
