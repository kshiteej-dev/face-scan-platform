"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchEvents, uploadPhotos, fetchEventStats, fetchPendingContributions, moderatePhoto, approveAllContributions, type Event, type EventStats, type UploadResult, type PendingPhoto } from "@/lib/api";
type Tab = "upload" | "moderation";
export default function AdminPage() {
  const [adminKey, setAdminKey] = useState("");
  const [authed, setAuthed] = useState(false);
  const [events, setEvents] = useState<Event[]>([]);
  const [eventId, setEventId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState<UploadResult[]>([]);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [tab, setTab] = useState<Tab>("upload");
  const [pending, setPending] = useState<PendingPhoto[]>([]);
  const [acting, setActing] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => { if (!authed) return; fetchEvents().then(setEvents).catch(() => setErrorMsg("Failed to load events")); }, [authed]);
  useEffect(() => {
    if (!eventId || !authed) return;
    const poll = () => { fetchEventStats(eventId, adminKey).then(setStats).catch(() => {}); };
    poll(); pollRef.current = setInterval(poll, 3000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [eventId, authed, adminKey]);
  useEffect(() => {
    if (!eventId || !authed || tab !== "moderation") return;
    fetchPendingContributions(eventId, adminKey).then((d) => setPending(d.photos)).catch(() => {});
  }, [eventId, authed, tab, adminKey]);
  const onDrop = useCallback((e: React.DragEvent) => { e.preventDefault(); setFiles((prev) => [...prev, ...Array.from(e.dataTransfer.files).filter((f) => ["image/jpeg","image/png","image/webp"].includes(f.type))]); }, []);
  const handleUpload = async () => {
    if (!files.length || !eventId) return;
    setUploading(true); setErrorMsg(""); setResults([]);
    const allResults: UploadResult[] = [];
    try {
      for (let i = 0; i < files.length; i += 20) { const res = await uploadPhotos(eventId, files.slice(i, i + 20), adminKey); allResults.push(...res.results); }
      setResults(allResults); setFiles([]);
    } catch (err: unknown) { setErrorMsg(err instanceof Error ? err.message : "Upload failed"); }
    finally { setUploading(false); }
  };
  const actOnPhoto = async (photoId: string, action: "approve" | "reject") => {
    setActing(photoId);
    try { await moderatePhoto(photoId, action, adminKey); setPending((prev) => prev.filter((p) => p.id !== photoId)); }
    finally { setActing(null); }
  };
  const handleApproveAll = async () => {
    setActing("bulk");
    try { await approveAllContributions(eventId, adminKey); setPending([]); }
    finally { setActing(null); }
  };
  if (!authed) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-8 w-full max-w-sm">
        <h1 className="text-white text-xl font-semibold mb-1">Admin access</h1>
        <p className="text-slate-400 text-sm mb-6">Enter your admin password.</p>
        <input type="password" placeholder="Admin password" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} onKeyDown={(e) => e.key === "Enter" && adminKey && setAuthed(true)} className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 mb-4" />
        <button onClick={() => setAuthed(true)} disabled={!adminKey} className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg py-2.5 font-medium text-sm">Continue</button>
      </div>
    </div>
  );
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <h1 className="text-lg font-semibold">Event Photo Admin</h1>
        <div className="flex items-center gap-3">
          <a href="/contribute" target="_blank" className="text-xs text-emerald-400 border border-emerald-800 rounded-lg px-3 py-1.5">Guest upload link</a>
          <button onClick={() => setAuthed(false)} className="text-slate-400 hover:text-white text-sm">Sign out</button>
        </div>
      </header>
      <div className="max-w-3xl mx-auto p-6 space-y-6">
        <section className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <label className="block text-sm font-medium text-slate-300 mb-2">Event</label>
          <select value={eventId} onChange={(e) => setEventId(e.target.value)} className="w-full bg-slate-800 border border-slate-700 text-white rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
            <option value="">Select event</option>
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
          </select>
        </section>
        {stats && (
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex justify-between mb-3"><p className="text-sm font-medium text-slate-300">Indexing progress</p><span className="text-xs text-slate-400">{stats.indexed} / {stats.total}</span></div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-indigo-500 transition-all duration-500" style={{ width: `${stats.progress_pct}%` }} /></div>
            <div className="grid grid-cols-4 gap-2 mt-4 text-center">
              {(["indexed","processing","pending","failed"] as const).map((s) => (<div key={s} className="bg-slate-800 rounded-lg py-2"><p className="text-lg font-semibold">{stats[s]}</p><p className="text-xs text-slate-400 capitalize">{s}</p></div>))}
            </div>
          </section>
        )}
        {eventId && (
          <>
            <div className="flex gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1">
              {(["upload","moderation"] as Tab[]).map((t) => (<button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${tab === t ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white"}`}>{t === "moderation" ? "Guest submissions" : "Upload photos"}</button>))}
            </div>
            {tab === "upload" && (
              <div className="space-y-4">
                <section onDrop={onDrop} onDragOver={(e) => e.preventDefault()} onClick={() => inputRef.current?.click()} className="bg-slate-900 border-2 border-dashed border-slate-700 hover:border-indigo-500 hover:bg-indigo-500/5 rounded-xl p-10 text-center cursor-pointer transition-all">
                  <p className="text-slate-300 font-medium text-sm">Drag and drop photographer photos here</p>
                  <p className="text-slate-500 text-xs mt-1">JPEG, PNG, WebP up to 15 MB each</p>
                  {files.length > 0 && <p className="text-indigo-400 text-xs mt-2">{files.length} files selected</p>}
                  <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
                </section>
                {errorMsg && <p className="text-red-400 text-sm">{errorMsg}</p>}
                <button onClick={handleUpload} disabled={!files.length || uploading} className="w-full py-3 rounded-xl font-medium text-sm bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white transition-colors">
                  {uploading ? "Uploading..." : `Upload ${files.length > 0 ? files.length : ""} photos`}
                </button>
                {results.length > 0 && (
                  <section className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <p className="text-sm text-slate-300 mb-2">{results.filter((r) => r.status === "enqueued").length} accepted, {results.filter((r) => r.status !== "enqueued").length} rejected</p>
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {results.map((r, i) => (<div key={i} className="flex items-center gap-2 text-xs"><span className={`w-2 h-2 rounded-full ${r.status === "enqueued" ? "bg-emerald-400" : "bg-red-400"}`} /><span className="text-slate-300 truncate flex-1">{r.filename}</span>{r.reason && <span className="text-slate-500">{r.reason}</span>}</div>))}
                    </div>
                  </section>
                )}
              </div>
            )}
            {tab === "moderation" && (
              <section className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                {pending.length === 0 ? <p className="text-slate-400 text-sm text-center py-6">No photos pending review.</p> : (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <p className="text-sm text-slate-400"><span className="text-white font-medium">{pending.length}</span> pending</p>
                      <button onClick={handleApproveAll} disabled={acting === "bulk"} className="text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg font-medium">{acting === "bulk" ? "Approving..." : "Approve all"}</button>
                    </div>
                    <div className="space-y-3">
                      {pending.map((photo) => (
                        <div key={photo.id} className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden flex">
                          <img src={photo.r2_url} alt="" className="w-24 h-24 object-cover flex-shrink-0" />
                          <div className="flex-1 p-3 flex flex-col justify-between">
                            <div>
                              {photo.contributor_name && <p className="text-white text-sm font-medium">{photo.contributor_name}</p>}
                              {photo.contributor_note && <p className="text-slate-400 text-xs mt-0.5">{photo.contributor_note}</p>}
                              <p className="text-slate-600 text-xs mt-1">{new Date(photo.created_at).toLocaleDateString()}</p>
                            </div>
                            <div className="flex gap-2 mt-2">
                              <button onClick={() => actOnPhoto(photo.id, "approve")} disabled={!!acting} className="flex-1 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-600/30 text-xs font-medium transition-all disabled:opacity-50">{acting === photo.id ? "..." : "Approve"}</button>
                              <button onClick={() => actOnPhoto(photo.id, "reject")} disabled={!!acting} className="flex-1 py-1.5 rounded-lg bg-red-600/10 hover:bg-red-600 text-red-400 hover:text-white border border-red-600/20 text-xs font-medium transition-all disabled:opacity-50">{acting === photo.id ? "..." : "Reject"}</button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
