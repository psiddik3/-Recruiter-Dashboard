import React, { useState, useEffect } from "react";
import {
  Rocket, Search, CheckCircle2, XCircle, Edit3, Trash2, Eye, EyeOff,
  MapPin, Globe, Phone, Mail, Users, TrendingUp, DollarSign, X, MessageSquare
} from "lucide-react";
import { startupJourneysDb, StartupJourney, StartupJourneyPost } from "../lib/firebase";

export default function DiscoverStartupsManager() {
  const [startups, setStartups] = useState<StartupJourney[]>([]);
  const [filterTab, setFilterTab] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [editingStartup, setEditingStartup] = useState<StartupJourney | null>(null);
  const [postsModalStartup, setPostsModalStartup] = useState<StartupJourney | null>(null);
  const [startupPosts, setStartupPosts] = useState<StartupJourneyPost[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [actionError, setActionError] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleStatusChange = async (id: string, status: "approved" | "rejected") => {
    setActionError("");
    setBusyId(id);
    try {
      await startupJourneysDb.updateStatus(id, status);
    } catch (err: any) {
      console.error("Discover Startups status update failed:", err);
      setActionError(
        `Could not ${status === "approved" ? "approve" : "reject"} this startup: ${err?.code || err?.message || "permission denied"}. Check Firestore rules allow CRM staff to update startup_journeys.`
      );
    } finally {
      setBusyId(null);
    }
  };

  useEffect(() => {
    const unsub = startupJourneysDb.subscribeAll(setStartups);
    return () => unsub();
  }, []);

  const pendingCount = startups.filter((s) => s.status === "pending").length;
  const approvedCount = startups.filter((s) => s.status === "approved").length;
  const rejectedCount = startups.filter((s) => s.status === "rejected").length;

  const filtered = startups.filter((s) => {
    if (filterTab !== "all" && s.status !== filterTab) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (s.name || "").toLowerCase().includes(q) ||
      (s.location || "").toLowerCase().includes(q) ||
      (s.founderHandle || "").toLowerCase().includes(q) ||
      (s.email || "").toLowerCase().includes(q)
    );
  });

  const handleOpenPosts = async (startup: StartupJourney) => {
    setPostsModalStartup(startup);
    setLoadingPosts(true);
    try {
      const posts = await startupJourneysDb.loadPosts(startup.id);
      setStartupPosts(posts);
    } finally {
      setLoadingPosts(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    await startupJourneysDb.deletePost(postId);
    setStartupPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStartup) return;
    await startupJourneysDb.update(editingStartup.id, editingStartup);
    setEditingStartup(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Rocket className="w-5 h-5 text-[#097BFC] shrink-0" /> <span>Discover Startups Approval Queue</span>
          </h2>
          <p className="text-xs text-slate-500 font-semibold mt-0.5 leading-relaxed">
            Approve, reject, edit, or moderate posts for <code className="bg-slate-100 px-1.5 py-0.5 rounded">startup_journeys</code>.
          </p>
        </div>
        <div className="relative w-full lg:w-64 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search startup, handle, email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs font-semibold rounded-xl px-4 py-3 flex items-start justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError("")} className="text-red-700 font-bold cursor-pointer shrink-0">✕</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "pending", label: "Pending", count: pendingCount },
            { id: "approved", label: "Approved", count: approvedCount },
            { id: "rejected", label: "Rejected", count: rejectedCount },
            { id: "all", label: "All", count: startups.length },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer flex items-center gap-2 ${
              filterTab === tab.id
                ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                tab.id === "pending" && tab.count > 0
                  ? "bg-red-700 text-white"
                  : filterTab === tab.id
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {/* Startup Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
          <Rocket className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-500">No startups in this filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((s) => {
            const pinVisible = Boolean(revealedPins[s.id]);
            return (
              <div key={s.id} className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {s.logo ? (
                        <img src={s.logo} alt={s.name} className="w-12 h-12 rounded-2xl object-contain border border-slate-200 bg-white shrink-0" />
                      ) : (
                        <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white font-black text-lg flex items-center justify-center shrink-0">
                          {(s.name || "S").charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="font-extrabold text-sm text-slate-900 truncate">{s.name}</h3>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-semibold mt-0.5">
                          <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {s.location}</span>
                          <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded-sm text-[10px] font-bold">{s.stage}</span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[9px] font-black uppercase px-2.5 py-1 rounded-sm shrink-0 ${
                        s.status === "approved"
                          ? "bg-emerald-800 text-white"
                          : s.status === "rejected"
                          ? "bg-[#8B1A1A] text-white"
                          : "bg-amber-600 text-white"
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-xl p-3 leading-relaxed">
                    <strong className="text-slate-900">Problem:</strong> {s.problem}
                  </p>

                  {s.isFundraising && (
                    <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3 text-[11px] space-y-1">
                      <div className="font-extrabold text-emerald-900 flex items-center gap-1">
                        <DollarSign className="w-3.5 h-3.5" /> Fundraising: {s.fundraisingTarget || "Active"}
                      </div>
                      {s.fundAllocation && <div className="text-emerald-800 font-semibold">{s.fundAllocation}</div>}
                      {s.currentNeed && <div className="text-slate-700 font-semibold">Need: {s.currentNeed}</div>}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 font-semibold pt-1">
                    <span className="flex items-center gap-1 truncate"><Users className="w-3.5 h-3.5 text-slate-400" /> @{s.founderHandle}</span>
                    <span className="flex items-center gap-1 truncate"><Phone className="w-3.5 h-3.5 text-slate-400" /> {s.phone}</span>
                    <span className="flex items-center gap-1 truncate"><Mail className="w-3.5 h-3.5 text-slate-400" /> {s.email}</span>
                    {s.website && (
                      <a href={s.website.startsWith("http") ? s.website : `https://${s.website}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-indigo-600 hover:underline truncate">
                        <Globe className="w-3.5 h-3.5" /> {s.website}
                      </a>
                    )}
                    {s.traction && <span className="flex items-center gap-1 truncate"><TrendingUp className="w-3.5 h-3.5 text-slate-400" /> {s.traction}</span>}
                  </div>

                  {/* Masked PIN with Reveal Toggle */}
                  <div className="flex items-center justify-between bg-slate-900 text-white px-3 py-2 rounded-xl text-xs">
                    <span className="font-bold">
                      Founder PIN: <span className="font-mono tracking-widest">{pinVisible ? s.securityPin : "••••••"}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setRevealedPins((p) => ({ ...p, [s.id]: !p[s.id] }))}
                      className="text-[10px] font-bold bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                    >
                      {pinVisible ? <><EyeOff className="w-3 h-3" /> Hide</> : <><Eye className="w-3 h-3" /> Reveal</>}
                    </button>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                  {s.status !== "approved" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(s.id, "approved")}
                      disabled={busyId === s.id}
                      className="bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                    </button>
                  )}
                  {s.status !== "rejected" && (
                    <button
                      type="button"
                      onClick={() => handleStatusChange(s.id, "rejected")}
                      disabled={busyId === s.id}
                      className="bg-[#8B1A1A] hover:bg-[#6E1414] disabled:opacity-60 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingStartup({ ...s })}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPosts(s)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Posts ({s.updatesCount || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => { if (confirm(`Delete "${s.name}" permanently?`)) startupJourneysDb.remove(s.id); }}
                    className="ml-auto bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editingStartup && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveEdit} className="bg-white rounded-3xl w-full max-w-lg p-6 space-y-3 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-sm text-slate-900">Edit Startup: {editingStartup.name}</h3>
              <button type="button" onClick={() => setEditingStartup(null)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <input className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold" value={editingStartup.name} onChange={(e) => setEditingStartup({ ...editingStartup, name: e.target.value })} placeholder="Startup Name" />
            <div className="grid grid-cols-2 gap-2">
              <input className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold" value={editingStartup.location} onChange={(e) => setEditingStartup({ ...editingStartup, location: e.target.value })} placeholder="Location" />
              <select className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold" value={editingStartup.stage} onChange={(e) => setEditingStartup({ ...editingStartup, stage: e.target.value })}>
                {["Idea", "MVP", "Pre-Seed", "Seed", "Revenue", "Scaling"].map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <textarea rows={3} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold" value={editingStartup.problem} onChange={(e) => setEditingStartup({ ...editingStartup, problem: e.target.value })} placeholder="Problem we are solving" />
            <div className="grid grid-cols-2 gap-2">
              <input className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold" value={editingStartup.phone} onChange={(e) => setEditingStartup({ ...editingStartup, phone: e.target.value })} placeholder="Phone" />
              <input className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold" value={editingStartup.email} onChange={(e) => setEditingStartup({ ...editingStartup, email: e.target.value })} placeholder="Email" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStartup(null)} className="px-4 py-2 text-xs font-bold bg-slate-100 rounded-xl">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-bold bg-indigo-600 text-white rounded-xl cursor-pointer">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Posts Moderation Modal */}
      {postsModalStartup && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-xl p-6 space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-sm text-slate-900">Posts for {postsModalStartup.name}</h3>
              <button type="button" onClick={() => setPostsModalStartup(null)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3">
              {loadingPosts ? (
                <p className="text-xs text-slate-400 text-center py-8">Loading posts...</p>
              ) : startupPosts.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">No posts found for this startup.</p>
              ) : (
                startupPosts.map((p) => (
                  <div key={p.id} className="border border-slate-200 rounded-2xl p-3.5 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      {p.title && <div className="font-extrabold text-xs text-slate-900">{p.title}</div>}
                      <p className="text-xs text-slate-700 whitespace-pre-wrap">{p.content}</p>
                      <div className="text-[10px] text-slate-400 font-semibold">{new Date(p.createdAt).toLocaleString()}</div>
                    </div>
                    <button type="button" onClick={() => handleDeletePost(p.id)} className="p-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg shrink-0 cursor-pointer" title="Delete post">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
