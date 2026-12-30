import React, { useState, useEffect, useMemo } from "react";
import { 
  Users, Briefcase, Calendar, Award, CheckCircle2, 
  AlertTriangle, ArrowRight, Star, Sparkles, TrendingUp, Globe, Shield, FileText, X
} from "lucide-react";
import { Job, Candidate } from "../types";
import ResumePreviewer from "./ResumePreviewer";
import { getCandidateResponseTimestamp } from "../lib/formatUtils";

interface DashboardViewProps {
  jobs: Job[];
  candidates: Candidate[];
  onNavigateToJobs: () => void;
  onNavigateToTalentPool: () => void;
  onSelectWidgetFilter: (filterName: string) => void;
  companyLogo?: string;
  logoPosition?: "header" | "dashboard" | "cards";
  hasCentralPoolAccess?: boolean;
  isFounderMode?: boolean;
  globalPoolEnabled?: boolean;
  onToggleGlobalPool?: () => void;
}

export default function DashboardView({ 
  jobs, 
  candidates, 
  onNavigateToJobs, 
  onNavigateToTalentPool,
  onSelectWidgetFilter,
  companyLogo,
  logoPosition,
  hasCentralPoolAccess = false,
  isFounderMode = false,
  globalPoolEnabled = false,
  onToggleGlobalPool
}: DashboardViewProps) {
  
  const [selectedResumeCandidate, setSelectedResumeCandidate] = useState<Candidate | null>(null);

  // Keyboard Escape listener to close resume modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && selectedResumeCandidate) {
        setSelectedResumeCandidate(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedResumeCandidate]);

  const activeJobsCount = jobs.filter(j => j.status === "active").length;
  const totalCandidatesCount = candidates.length;
  const interviewCount = candidates.filter(c => c.stage === "interview").length;
  const hiredCount = candidates.filter(c => c.stage === "hired").length;
  const screeningCount = candidates.filter(c => c.stage === "screening").length;
  const highAtsWaiting = candidates.filter(c => c.stage === "screening" && (c.ats?.score || 0) >= 80).length;

  const recentCandidates = useMemo(() => {
    return [...candidates].sort((a, b) => getCandidateResponseTimestamp(b) - getCandidateResponseTimestamp(a));
  }, [candidates]);

  const topRoles = useMemo(() => {
    return jobs
      .filter((j) => j.status === "active")
      .map((j) => ({
        id: j.id,
        title: j.title,
        applicants: candidates.filter((c) => c.jobId === j.id).length || j.applications || 0,
      }))
      .sort((a, b) => b.applicants - a.applicants)
      .slice(0, 5);
  }, [jobs, candidates]);

  const maxRoleApplicants = useMemo(() => {
    return Math.max(1, ...topRoles.map((r) => r.applicants));
  }, [topRoles]);

  return (
    <div className="space-y-5">
      {/* GLOBAL DATABASE ACCESS UNLOCKED */}
      {!isFounderMode && hasCentralPoolAccess && (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 sm:p-5 text-white shadow-sm relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between relative z-10">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-[#097BFC]/20 border border-[#097BFC]/40 text-[#38BDF8] rounded-xl flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div className="space-y-0.5 min-w-0">
                <span className="text-[10px] font-bold tracking-widest text-[#38BDF8] uppercase block">
                  Global Central Pool Active
                </span>
                <h3 className="text-sm font-bold tracking-tight">Central Pool Access Unlocked</h3>
                <p className="text-xs text-slate-400">Search and assign candidates from the centralized company talent pool.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateToTalentPool}
              className="bg-[#097BFC] hover:bg-[#0258EC] text-white font-semibold text-xs rounded-xl px-4 py-2.5 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
            >
              Open Central Pool <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Width Linear Executive Workspace */}
      <div className="w-full space-y-6">
        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 shadow-2xs">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#097BFC]">Workspace Overview</div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-950 mt-0.5 flex items-center gap-2">
              {isFounderMode ? (
                <>
                  <Shield className="w-5 h-5 text-[#097BFC] shrink-0" />
                  <span>Founder Workspace</span>
                </>
              ) : (
                <span>Workspace Dashboard</span>
              )}
            </h1>
            <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5 whitespace-nowrap overflow-hidden text-ellipsis">
              {isFounderMode
                ? "Live pipeline health & team hiring velocity."
                : "Active openings & real-time applicant signals."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isFounderMode && onToggleGlobalPool && (
              <button
                type="button"
                onClick={onToggleGlobalPool}
                className={`font-semibold text-xs sm:text-sm rounded-xl px-3.5 py-2 transition-colors focus:outline-none flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  globalPoolEnabled
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-white text-slate-800 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>Central Pool: {globalPoolEnabled ? "ON" : "OFF"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateToJobs}
              className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold text-xs sm:text-sm rounded-xl px-3.5 py-2 transition-colors focus:outline-none cursor-pointer whitespace-nowrap"
            >
              {isFounderMode ? "Analyze Jobs" : "Manage Jobs"}
            </button>
            <button
              type="button"
              onClick={onNavigateToTalentPool}
              className="bg-[#097BFC] hover:bg-[#0258EC] text-white font-semibold text-xs sm:text-sm rounded-xl px-4 py-2 transition-colors focus:outline-none flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            >
              <span>{isFounderMode || hasCentralPoolAccess ? "Central Pool" : "Talent Pool"}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div
            onClick={() => onSelectWidgetFilter("active")}
            className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white cursor-pointer hover:border-[#097BFC]/50 transition-all shadow-2xs group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider truncate">Active Jobs</span>
              <Briefcase className="w-4 h-4 text-[#097BFC] shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-950">{activeJobsCount}</div>
            <div className="text-[11px] text-[#097BFC] font-semibold mt-1">Live openings</div>
          </div>

          <div
            onClick={() => onSelectWidgetFilter("all")}
            className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white cursor-pointer hover:border-[#097BFC]/50 transition-all shadow-2xs group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider truncate">Total Applicants</span>
              <Users className="w-4 h-4 text-[#097BFC] shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-950">{totalCandidatesCount}</div>
            <div className="text-[11px] text-slate-600 font-medium mt-1">Across all roles</div>
          </div>

          <div
            onClick={() => onSelectWidgetFilter("screening")}
            className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white cursor-pointer hover:border-amber-300 transition-all shadow-2xs group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider truncate">Needs Screening</span>
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-950">{screeningCount}</div>
            <div className="text-[11px] text-amber-600 font-semibold mt-1 truncate">{highAtsWaiting} High Match</div>
          </div>

          <div
            onClick={() => onSelectWidgetFilter("hired")}
            className="p-4 sm:p-5 rounded-2xl border border-slate-200 bg-white cursor-pointer hover:border-emerald-300 transition-all shadow-2xs group"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider truncate">Total Hires</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            </div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-950">{hiredCount}</div>
            <div className="text-[11px] text-emerald-600 font-semibold mt-1">
              {totalCandidatesCount > 0 ? `${Math.round((hiredCount / totalCandidatesCount) * 100)}% conversion` : "Ready to hire"}
            </div>
          </div>
        </div>

        {/* Two Columns: Recent Applications & Top Active Roles */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Recent Applications */}
          <div className="lg:col-span-2 border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
            <div className="px-5 py-3.5 border-b border-slate-200/80 flex items-center justify-between bg-[#F8FAFC]">
              <h3 className="text-xs sm:text-sm font-bold text-slate-950">Recent Applications</h3>
              <button
                onClick={() => onSelectWidgetFilter("all")}
                className="text-xs font-bold text-[#097BFC] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>

            {recentCandidates.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 font-medium">No applications yet.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentCandidates.slice(0, 5).map((c) => (
                  <div
                    key={c.id}
                    onClick={() => setSelectedResumeCandidate(c)}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#F8FBFF] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-9 h-9 rounded-full bg-[#097BFC]/10 text-[#097BFC] flex items-center justify-center font-bold text-xs shrink-0">
                        {c.avatar.startsWith("http") ? c.name.substring(0, 2).toUpperCase() : c.avatar}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">{c.name}</h4>
                        <p className="text-[11px] font-medium text-slate-600 truncate">{c.role}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-bold text-slate-800">{c.ats?.score || 70}% ATS</span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-md border capitalize ${
                          c.stage === "hired"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : c.stage === "interview"
                            ? "bg-slate-900 text-white border-slate-900"
                            : c.stage === "offer"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : c.stage === "shortlist"
                            ? "bg-sky-50 text-[#097BFC] border-sky-200"
                            : "bg-slate-100 text-slate-800 border-slate-200"
                        }`}
                      >
                        {c.stage}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Active Roles */}
          <div className="border border-slate-200 rounded-2xl p-5 space-y-4 bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
              <h3 className="text-xs sm:text-sm font-bold text-slate-950">Top Active Roles</h3>
              <button
                onClick={onNavigateToJobs}
                className="text-[11px] font-bold text-[#097BFC] hover:underline cursor-pointer"
              >
                Openings
              </button>
            </div>

            {topRoles.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 font-medium">No active roles posted yet.</div>
            ) : (
              <div className="space-y-3.5">
                {topRoles.map((role) => (
                  <div key={role.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 truncate">{role.title}</span>
                      <span className="font-bold text-[#097BFC] shrink-0">{role.applicants}</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#097BFC] rounded-full transition-all"
                        style={{ width: `${Math.max(8, Math.round((role.applicants / maxRoleApplicants) * 100))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {selectedResumeCandidate && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200 cursor-pointer"
          onClick={() => setSelectedResumeCandidate(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl cursor-default"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 rounded-t-2xl">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#097BFC]/10 text-[#097BFC] flex items-center justify-center font-bold text-sm">
                  {selectedResumeCandidate.avatar.startsWith("http")
                    ? selectedResumeCandidate.name.substring(0, 2).toUpperCase()
                    : selectedResumeCandidate.avatar}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">{selectedResumeCandidate.name}</h3>
                  <p className="text-xs text-slate-500">Applicant for {selectedResumeCandidate.role}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedResumeCandidate(null)}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1">
              <ResumePreviewer candidate={selectedResumeCandidate} />
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 rounded-b-2xl flex justify-end">
              <button
                onClick={() => setSelectedResumeCandidate(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Close Resume
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
