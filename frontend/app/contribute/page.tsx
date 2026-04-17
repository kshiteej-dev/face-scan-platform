"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchEvents, contributePhotos, type Event } from "@/lib/api";
interface FilePreview { file: File; previewUrl: string; }
export default function ContributePage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [eventId, setEventId] = useState("");
  const [previews, setPreviews] = useState<FilePreview[]>([]);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [stage, setStage] = useState<"form"|"uploading"|"done"|"error">("form");
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { fetchEvents().then((evs) => { setEvents(evs); if (evs.length === 1) setEventId(evs[0].id); }).catch(() => {}); }, []);
  const addFiles = useCallback((incoming: FileList | File[]) => {
    const valid = Array.from(incoming).filter((f) => ["image/jpeg","image/png","image/webp"].includes(f.type));
    setPreviews((prev) => [...prev, ...valid.map((f) => ({ file: f, previewUrl: URL.createObjectURL(f) }))].slice(0, 30));
  }, []);
  const removeFile = (i: number) => { setPreviews((prev) => { URL.revokeObjectURL(prev[i].previewUrl); return prev.filter((_, j) => j !== i); }); };
  const handleSubmit = async () => {
    if (!previews.length || !eventId) return;
    setStage("uploading"); setProgress(0);
    const ticker = setInterval(() => setProgress((p) => Math.min(p + 8, 90)), 400);
    try {
      const result = await contributePhotos(eventId, previews.map((p) => p.file), name || undefined, note || undefined);
      clearInterval(ticker); setProgress(100); setSuccessMsg(result.message); setStage("done");
      previews.forEach((p) => URL.revokeObjectURL(p.previewUrl)); setPreviews([]);
    } catch (err: unknown) { clearInterval(ticker); setErrorMsg(err instanceof Error ? err.message : "Upload failed."); setStage("error"); }
  };
  if (stage === "done") return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 flex items-center justify-center p-4">
      <div className="text-center max-w-sm">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-emerald-500/20 border border-emerald-500/30 mb-6">
          <span className="text-4xl">&#10003;</span>
        </div>
        <h1 className="text-white text-2xl font-semibold mb-3">Photos submitted!</h1>
        <p className="text-slate-300 text-sm mb-8">{successMsg}</p>
        <button onClick={() => { setStage("form"); setName(""); setNote(""); }} className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-sm mb-3">Upload more</button>
        <a href="/" className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-sm block text-center">Find photos of me</a>
      </div>
    </main>
  );
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-emerald-950 to-slate-900 p-4">
      <div className="max-w-lg mx-auto">
        <div className="text-center py-8">
          <h1 className="text-2xl font-semibold text-white">Share your photos</h1>
          <p className="text-slate-400 mt-1 text-sm">Upload photos you took so everyone can find themselves.</p>
        </div>
        <div className="bg-slate-900/80 backdrop-blur border border-slate-700/50 rounded-2xl p-6 space-y-5">
          {events.length > 1 && (
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Event</label>
              <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
                <option value="">Select event</option>
                {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
              </select>
            </div>
          )}
          <div onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }} onDragOver={(e) => e.preventDefault()} onClick={() => stage !== "uploading" && inputRef.current?.click()}
            className="rounded-xl border-2 border-dashed border-slate-600 hover:border-emerald-500 hover:bg-emerald-500/5 transition-all cursor-pointer py-10 flex flex-col items-center text-center px-4">
            <p className="text-slate-300 text-sm font-medium">Tap to select photos</p>
            <p className="text-slate-500 text-xs mt-1">Up to 30 photos {previews.length > 0 && <span className="text-emerald-400">({previews.length} selected)</span>}</p>
          </div>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => e.target.files && addFiles(e.target.files)} />
          {previews.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {previews.map((p, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-slate-800 group">
                  <img src={p.previewUrl} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => removeFile(i)} className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity">&#10005;</button>
                </div>
              ))}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Your name <span className="text-slate-600">(optional)</span></label>
            <input type="text" placeholder="e.g. Rahul Sharma" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="w-full bg-slate-800 border border-slate-700 text-white placeholder-slate-500 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Caption <span className="text-slate-600">(optional)</span></label>
            <textarea placeholder="e.g. Taken at the keynote session" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} className="w-full bg-slate-800 border border-slate-700 text-white placeholder-slate-500 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
          </div>
          {stage === "uploading" && <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${progress}%` }} /></div>}
          {stage === "error" && <div className="rounded-lg bg-red-500/10 border border-red-500/30 px-4 py-3"><p className="text-red-400 text-sm">{errorMsg}</p><button onClick={() => setStage("form")} className="text-red-300 text-xs underline mt-1">Try again</button></div>}
          <button onClick={handleSubmit} disabled={!previews.length || !eventId || stage === "uploading"} className="w-full py-3 rounded-xl font-medium text-sm bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
            {stage === "uploading" ? "Uploading..." : `Share ${previews.length > 0 ? previews.length : ""} photo${previews.length !== 1 ? "s" : ""}`}
          </button>
          <p className="text-center text-slate-500 text-xs">Photos are reviewed before appearing in the album.</p>
        </div>
        <p className="text-center mt-6 text-slate-500 text-sm"><a href="/" className="text-emerald-400 hover:text-emerald-300 underline">Find photos of me instead</a></p>
      </div>
    </main>
  );
}
