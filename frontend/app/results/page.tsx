"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { MatchResult, MatchedPhoto } from "@/lib/api";
export default function ResultsPage() {
  const router = useRouter();
  const [result, setResult] = useState<MatchResult | null>(null);
  const [selected, setSelected] = useState<MatchedPhoto | null>(null);
  useEffect(() => {
    const raw = sessionStorage.getItem("matchResult");
    if (!raw) { router.replace("/"); return; }
    try { setResult(JSON.parse(raw)); } catch { router.replace("/"); }
  }, [router]);
  if (!result) return null;
  const sorted = [...result.photos].sort((a, b) => b.similarity - a.similarity);
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="sticky top-0 z-20 bg-slate-950/90 backdrop-blur border-b border-slate-800 px-4 py-3 flex items-center gap-3">
        <button onClick={() => router.push("/")} className="text-slate-400 hover:text-white p-1 -ml-1">&#8592;</button>
        <div className="flex-1"><p className="text-sm font-medium">{result.event}</p><p className="text-xs text-slate-400">{result.matched} photo{result.matched !== 1 ? "s" : ""} found</p></div>
      </header>
      <div className="p-3 columns-2 sm:columns-3 gap-2 space-y-2">
        {sorted.map((photo) => (
          <div key={photo.id} onClick={() => setSelected(photo)} className="break-inside-avoid cursor-pointer group relative rounded-xl overflow-hidden bg-slate-800">
            <img src={photo.url} alt="Event photo" loading="lazy" className="w-full object-cover group-hover:scale-105 transition-transform duration-300" />
            <div className="absolute top-2 right-2 bg-black/60 rounded-full px-2 py-0.5 text-[10px] font-medium text-emerald-400">{Math.round(photo.similarity * 100)}%</div>
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
              <a href={photo.url} download onClick={(e) => e.stopPropagation()} className="text-xs bg-white/90 text-slate-900 rounded-lg px-2.5 py-1 font-medium">Save</a>
            </div>
          </div>
        ))}
      </div>
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="relative max-w-3xl max-h-full" onClick={(e) => e.stopPropagation()}>
            <img src={selected.url} alt="Full size" className="max-h-[85vh] max-w-full rounded-xl object-contain" />
            <div className="absolute top-3 right-3 flex gap-2">
              <a href={selected.url} download className="bg-white/10 hover:bg-white/20 backdrop-blur rounded-lg px-3 py-1.5 text-xs text-white font-medium">Download</a>
              <button onClick={() => setSelected(null)} className="bg-white/10 hover:bg-white/20 backdrop-blur rounded-lg p-1.5 text-white">&#10005;</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
