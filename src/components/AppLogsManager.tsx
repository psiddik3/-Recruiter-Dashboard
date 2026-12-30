import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from "lucide-react";
import {
  AppLogCategory,
  AppLogEntry,
  AppLogLevel,
  clearLocalAppLogs,
  getLocalAppLogs,
  logAppEvent,
} from "../lib/appLogger";

const LEVEL_STYLES: Record<AppLogLevel, string> = {
  info: "bg-[#097BFC]/10 text-[#097BFC] border-[#097BFC]/20",
  warn: "bg-amber-50 text-amber-700 border-amber-200",
  error: "bg-rose-50 text-rose-700 border-rose-200",
};

const CATEGORY_LABELS: Record<AppLogCategory, string> = {
  auth: "Auth",
  jobs: "Jobs",
  candidates: "Candidates",
  feedback: "Feedback",
  moderation: "Moderation",
  system: "System",
};

export default function AppLogsManager() {
  const [firestoreLogs, setFirestoreLogs] = useState<AppLogEntry[]>([]);
  const [localLogs, setLocalLogs] = useState<AppLogEntry[]>(() => getLocalAppLogs());
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<"all" | AppLogLevel>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | AppLogCategory>("all");

  useEffect(() => {
    let unsub: (() => void) | undefined;
    import("../lib/firebase")
      .then(({ appLogsDb }) => {
        if (appLogsDb) {
          unsub = appLogsDb.subscribeRecent((items) => {
            setFirestoreLogs(items as AppLogEntry[]);
            setLoading(false);
          });
        } else {
          setLoading(false);
        }
      })
      .catch(() => setLoading(false));

    const onLocalAdded = () => setLocalLogs(getLocalAppLogs());
    window.addEventListener("recruit_crm_app_log_added", onLocalAdded);
    return () => {
      if (unsub) unsub();
      window.removeEventListener("recruit_crm_app_log_added", onLocalAdded);
    };
  }, []);

  const mergedLogs = useMemo(() => {
    const map = new Map<string, AppLogEntry>();
    [...firestoreLogs, ...localLogs].forEach((entry) => {
      if (entry && entry.id && !map.has(entry.id)) {
        map.set(entry.id, entry);
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      String(b.timestamp || "").localeCompare(String(a.timestamp || ""))
    );
  }, [firestoreLogs, localLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedLogs.filter((log) => {
      if (levelFilter !== "all" && log.level !== levelFilter) return false;
      if (categoryFilter !== "all" && log.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.source.toLowerCase().includes(q)
      );
    });
  }, [mergedLogs, levelFilter, categoryFilter, searchQuery]);

  const counts = useMemo(() => {
    return {
      total: mergedLogs.length,
      info: mergedLogs.filter((l) => l.level === "info").length,
      warn: mergedLogs.filter((l) => l.level === "warn").length,
      error: mergedLogs.filter((l) => l.level === "error").length,
    };
  }, [mergedLogs]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `spredone_app_logs_${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#097BFC]/10 border border-[#097BFC]/20 text-[#097BFC] text-[10px] font-black uppercase tracking-wider mb-1.5">
            <Shield className="w-3 h-3" /> Founder-Only Telemetry
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#097BFC] shrink-0" />
            <span>System &amp; App Logs</span>
          </h2>
          <p className="text-xs text-slate-500 font-medium mt-0.5 leading-relaxed">
            Real-time audit trail of authentication, feedback, moderation, and runtime events across Recruit CRM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              logAppEvent({
                level: "info",
                category: "system",
                actorName: "Founder Admin",
                actorRole: "founder",
                action: "Real-Time Trial Test",
                details: "Live test event triggered from System & App Logs panel",
                source: "AppLogsManager:trialTest",
              });
            }}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Run Trial Test
          </button>
          <button
            type="button"
            onClick={() => setLocalLogs(getLocalAppLogs())}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="bg-[#097BFC] hover:bg-[#0258EC] text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              clearLocalAppLogs();
              setLocalLogs([]);
            }}
            className="bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold text-xs px-3 py-2 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear Local Cache
          </button>
        </div>
      </div>

      {/* Metrics Summary */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Events</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{counts.total}</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Activity className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-[#097BFC]">Info Events</p>
            <p className="text-2xl font-black text-slate-900 mt-0.5">{counts.info}</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-[#097BFC]/10 text-[#097BFC] flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-amber-600">Warnings</p>
            <p className="text-2xl font-black text-amber-700 mt-0.5">{counts.warn}</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-wider text-rose-600">Errors</p>
            <p className="text-2xl font-black text-rose-700 mt-0.5">{counts.error}</p>
          </div>
          <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <AlertCircle className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search by actor, action, details, or file..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#097BFC] focus:ring-1 focus:ring-[#097BFC]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value as "all" | AppLogLevel)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 bg-white focus:outline-none cursor-pointer"
          >
            <option value="all">All Levels</option>
            <option value="info">Info Only</option>
            <option value="warn">Warnings Only</option>
            <option value="error">Errors Only</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as "all" | AppLogCategory)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 bg-white focus:outline-none cursor-pointer"
          >
            <option value="all">All Categories</option>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Log Stream */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider">
            Event Stream ({filteredLogs.length})
          </span>
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Newest First
          </span>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 font-semibold">
            {loading ? "Loading system logs..." : "No matching log events recorded yet."}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {filteredLogs.map((log) => (
              <div key={log.id} className="p-4 hover:bg-slate-50/70 transition-colors space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border ${LEVEL_STYLES[log.level]}`}
                    >
                      {log.level}
                    </span>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {CATEGORY_LABELS[log.category] || log.category}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 break-words">
                      {log.action}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed break-words">{log.details}</p>

                <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-400 font-semibold pt-0.5">
                  <span>
                    Actor: <strong className="text-slate-700">{log.actorName}</strong> ({log.actorRole})
                  </span>
                  <span className="font-mono text-slate-500">{log.source}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
