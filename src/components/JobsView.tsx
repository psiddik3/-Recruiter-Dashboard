import React, { useState, useEffect, useRef } from "react";
import { 
  Briefcase, MapPin, DollarSign, Calendar, Sparkles, 
  Trash2, Send, Share2, Clipboard, Loader2, Edit2, ArrowRight,
  ArrowUp, ArrowDown, Plus, X, Check, Image as ImageIcon,
  Copy, Globe, Linkedin, MessageCircle, ExternalLink,
  ChevronDown, ChevronUp, Cpu, Brain, Laptop, Layers,
  Maximize2, Minimize2, AlertCircle, Clock, RotateCcw, RefreshCw, CheckCircle2,
  Eye, Users } from "lucide-react";
import { Job, Candidate } from "../types";
import { sanitizeHtml } from "../lib/formatUtils";
import { portalDb } from "../lib/firebase";
import {
  DEFAULT_PRIMARY_RECRUITER_ID,
  isValidSixDigitRecruiterId,
  generateUniqueSixDigitJobId
} from "../lib/recruiterId";
import { buildApplyUrl } from "../lib/formatUtils";

interface JobsViewProps {
  jobs: Job[];
  candidates?: Candidate[];
  isAdminMode?: boolean;
  hasUploadedLogo?: boolean;
  onRequireLogoUpload?: () => void;
  onAddJob: (newJob: Job) => void;
  onUpdateJobs: (updatedJobs: Job[]) => void;
  onDeleteJobs?: (jobIds: number[], deleteAssociatedCandidates: boolean) => void;
  onSelectJob: (jobId: number) => void;
  onOpenShareKit: (jobId: number) => void;
  companyLogo: string;
  setCompanyLogo: (logo: string) => void;
  logoPosition: "header" | "dashboard" | "cards";
  setLogoPosition: (pos: "header" | "dashboard" | "cards") => void;
  recruiterCompany?: string;
  recruiterName?: string;
  recruiterId?: string;
}

const PRESET_LOGOS = [
  { name: "Corporate Teal", url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='%230f766e'><rect width='100' height='100' rx='20'/><circle cx='50' cy='50' r='25' fill='white'/><circle cx='50' cy='50' r='12' fill='%230f766e'/></svg>" },
  { name: "Apex Purple", url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='%236366f1'><rect width='100' height='100' rx='20'/><polygon points='50,20 80,75 20,75' fill='white'/></svg>" },
  { name: "AI Tech Coral", url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='%23f43f5e'><rect width='100' height='100' rx='20'/><circle cx='35' cy='50' r='15' fill='white'/><circle cx='65' cy='50' r='15' fill='white'/><circle cx='50' cy='50' r='8' fill='%23f43f5e'/></svg>" },
  { name: "Pinnacle Amber", url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='%23d97706'><rect width='100' height='100' rx='20'/><rect x='25' y='25' width='50' height='50' fill='white' rx='10'/></svg>" }
];

const DEPARTMENT_OPTIONS = [
  "Voice",
  "Developer",
  "Software Engineer",
  "Engineer",
  "Product Design",
  "Product Management",
  "Marketing",
  "Sales",
  "Human Resources",
  "Other"
];

const SALARY_OPTIONS = [
  "1 LPA", "2 LPA", "3 LPA", "4 LPA", "5 LPA", "6 LPA", "7 LPA", "8 LPA", "9 LPA", "10 LPA",
  "11 LPA", "12 LPA", "13 LPA", "14 LPA", "15 LPA", "16 LPA", "17 LPA", "18 LPA", "19 LPA", "20 LPA",
  "21 LPA", "22 LPA", "23 LPA", "24 LPA", "25 LPA", "26 LPA", "27 LPA", "28 LPA", "29 LPA", "30 LPA",
  "32 LPA", "35 LPA", "38 LPA", "40 LPA", "45 LPA", "50 LPA", "55 LPA", "60 LPA", "65 LPA", "70 LPA",
  "75 LPA", "80 LPA", "85 LPA", "90 LPA", "95 LPA", "1 Cr"
];

export const EXPERIENCE_TARGET_OPTIONS = [
  "Fresher",
  "1 Year",
  "2 Years",
  "3 Years",
  "4 Years",
  "5 Years",
  "6 Years",
  "7 Years",
  "8 Years",
  "9 Years",
  "10+ Years",
  "15+ Years",
  "20+ Years"
];

export const normalizeExperience = (exp?: string): string => {
  if (!exp) return "Fresher";
  const trimmed = exp.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "fresher" || lower.includes("0 year") || lower === "0" || lower === "0 years") return "Fresher";
  if (lower.includes("10+") || lower.includes("10 +")) return "10+ Years";
  if (lower.includes("15+") || lower.includes("15 +")) return "15+ Years";
  if (lower.includes("20+") || lower.includes("20 +") || lower.includes("25+")) return "20+ Years";
  const match = lower.match(/^(\d+)/);
  if (match) {
    const num = parseInt(match[1], 10);
    if (num === 0) return "Fresher";
    if (num === 1) return "1 Year";
    if (num <= 9) return `${num} Years`;
    return "10+ Years";
  }
  const exact = EXPERIENCE_TARGET_OPTIONS.find(opt => opt.toLowerCase() === lower);
  if (exact) return exact;
  return trimmed;
};

export const formatTitleCase = (str: string): string => {
  if (!str) return "";
  return str.replace(/\b([a-z])/g, (_, char) => char.toUpperCase());
};

export const formatSentenceCapitalization = (text: string): string => {
  if (!text) return "";
  return text.replace(/(^[a-z]|[\.\?\!\n]\s*[a-z])/g, match => match.toUpperCase());
};


export const normalizeDescriptionLineSpaces = (content: string): string => {
  if (!content) return "";
  let res = content;
  res = res.replace(/(<br\s*\/?>\s*){3,}/gi, "<br><br>");
  res = res.replace(/(<(p|div)>\s*(<br\s*\/?>|&nbsp;|\s)*<\/\2>\s*){2,}/gi, "<p><br></p>");
  res = res.replace(/\n{3,}/g, "\n\n");
  return res;
};


export const getAccurateViews = (jobId: number, baseViews: number = 0): number => {
  try {
    // One-time reset: start all view counts from zero
    if (!localStorage.getItem("recruit_crm_views_reset_v2")) {
      localStorage.setItem("recruit_crm_job_views_map", "{}");
      localStorage.setItem("recruit_crm_views_reset_v2", "true");
    }
    const map = JSON.parse(localStorage.getItem("recruit_crm_job_views_map") || "{}");
    if (map[jobId] !== undefined) return map[jobId];
  } catch (e) {}
  return 0;
};

export const formatExactDateTime = (dateStr?: string): string => {
  if (!dateStr) return "Just now";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + " at " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
};

export const cleanFontStyles = (html: string): string => {
  if (!html) return "";
  return html
    .replace(/<font[^>]*>/gi, "")
    .replace(/<\/font>/gi, "")
    .replace(/\s*face="[^"]*"/gi, "")
    .replace(/\s*face='[^']*'/gi, "")
    .replace(/font-family\s*:\s*[^;"]+;?/gi, "")
    .replace(/font\s*:\s*[^;"]+;?/gi, "");
};

export default function JobsView({ 
  jobs, 
  candidates = [],
  isAdminMode = false,
  hasUploadedLogo = true,
  onRequireLogoUpload,
  onAddJob, 
  onUpdateJobs, 
  onDeleteJobs,
  onSelectJob, 
  onOpenShareKit,
  companyLogo,
  setCompanyLogo,
  logoPosition,
  setLogoPosition,
  recruiterCompany,
  recruiterName,
  recruiterId
}: JobsViewProps) {
  const [showModal, setShowModal] = useState(false);
  const [previewingJob, setPreviewingJob] = useState<Job | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [cardSize, setCardSize] = useState<"compact" | "cozy" | "spacious">("cozy");
  const [copiedJobId, setCopiedJobId] = useState<number | null>(null);
  const [jobSort, setJobSort] = useState<"newest" | "oldest">("newest");

  // Batch Selection & Deletion States
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedJobIds, setSelectedJobIds] = useState<number[]>([]);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [jobsToDelete, setJobsToDelete] = useState<Job[]>([]);
  const [deleteAssociatedApplicants, setDeleteAssociatedApplicants] = useState(false);
  
  // Direct share states
  const [sharingJob, setSharingJob] = useState<Job | null>(null);

  // Form states
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState(recruiterCompany || "Your Company");
  const [dept, setDept] = useState("Developer");
  const [customDept, setCustomDept] = useState("");
  const [employment, setEmployment] = useState<"Full-time" | "Part-time" | "Contract" | "Internship">("Full-time");
  const [location, setLocation] = useState("Remote");
  const [minSalary, setMinSalary] = useState("4 LPA");
  const [maxSalary, setMaxSalary] = useState("6 LPA");
  const [isCustomSalary, setIsCustomSalary] = useState(false);
  const [customSalaryText, setCustomSalaryText] = useState("");
  const [externalApplyUrl, setExternalApplyUrl] = useState("");
  const [experience, setExperience] = useState("Fresher");
  const [skillsString, setSkillsString] = useState("");

  useEffect(() => {
    if (recruiterCompany) {
      setCompany(recruiterCompany);
    }
  }, [recruiterCompany]);

  const getDaysRemaining = (job: Job): number => {
    if (job.expiresAt) {
      const diffMs = new Date(job.expiresAt).getTime() - new Date().getTime();
      return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    }
    const created = job.createdAt ? new Date(job.createdAt) : new Date();
    const duration = job.durationDays || 30;
    const expiry = new Date(created.getTime() + duration * 24 * 60 * 60 * 1000);
    const diffMs = expiry.getTime() - new Date().getTime();
    return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
  };

  const handleRepostJob = (jobId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targetJob = jobs.find(j => j.id === jobId);
    const duration = targetJob?.durationDays || 30;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + duration * 24 * 60 * 60 * 1000).toISOString();
    const createdAt = now.toISOString();
    const updatedJobs = jobs.map(j => {
      if (j.id === jobId) {
        return {
          ...j,
          status: "active" as const,
          createdAt,
          expiresAt,
          durationDays: duration
        };
      }
      return j;
    });
    onUpdateJobs(updatedJobs);
    if (targetJob?.firebaseId) {
      portalDb.updateJob(targetJob.firebaseId, { status: "approved", expiresAt, createdAt, durationDays: duration }).catch(err => console.warn("Failed updating portal job:", err));
    }
  };

  const openEditModal = (job: Job) => {
    setEditingJob(job);
    setTitle(job.title);
    setCompany(job.company);

    // Department handling
    const standardDepts = DEPARTMENT_OPTIONS.filter(d => d !== "Other");
    if (standardDepts.includes(job.dept)) {
      setDept(job.dept);
      setCustomDept("");
    } else {
      setDept("Other");
      setCustomDept(job.dept || "");
    }

    setEmployment(job.employment);
    setLocation(job.location);

    // Salary handling (1 LPA to 1 Cr range or custom)
    const lpaMatch = (job.salary || "").match(/^(\d+(?:\.\d+)?\s*(?:LPA|Cr))\s*-\s*(\d+(?:\.\d+)?\s*(?:LPA|Cr))$/i);
    const singleMatch = (job.salary || "").match(/^(\d+(?:\.\d+)?\s*(?:LPA|Cr))$/i);
    if (lpaMatch) {
      setMinSalary(lpaMatch[1]);
      setMaxSalary(lpaMatch[2]);
      setIsCustomSalary(false);
      setCustomSalaryText("");
    } else if (singleMatch) {
      setMinSalary(singleMatch[1]);
      setMaxSalary(singleMatch[1]);
      setIsCustomSalary(false);
      setCustomSalaryText("");
    } else if (job.salary) {
      setIsCustomSalary(true);
      setCustomSalaryText(job.salary);
    } else {
      setMinSalary("4 LPA");
      setMaxSalary("6 LPA");
      setIsCustomSalary(false);
      setCustomSalaryText("");
    }

    setExternalApplyUrl(job.externalApplyUrl || "");
    setExperience(normalizeExperience(job.experience));
    setSkillsString((job.skills || []).join(", "));
    const cleanDesc = (job.description || "").replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    setDescription(cleanDesc);
    setTimeout(() => {
      if (descEditorRef.current) descEditorRef.current.innerHTML = cleanDesc;
    }, 0);
    setBenefits(job.benefits || "Health insurance, Unlimited PTO, Work stipend");
    if (job.durationDays) {
      const dStr = job.durationDays.toString();
      if (["1", "2", "3", "4", "5", "7", "10", "15", "30"].includes(dStr)) {
        setDurationDays(dStr);
        setIsCustomDuration(false);
        setCustomDurationDays(dStr);
      } else {
        setDurationDays("custom");
        setIsCustomDuration(true);
        setCustomDurationDays(dStr);
      }
    } else {
      setDurationDays("30");
      setIsCustomDuration(false);
      setCustomDurationDays("15");
    }
    setDeadline(job.deadline || "");
    if (job.screeningQuestions && job.screeningQuestions.length > 0) {
      setEnableScreening(true);
      setScreeningQuestions(job.screeningQuestions);
    } else {
      setEnableScreening(false);
      setScreeningQuestions([]);
    }
    setShowModal(true);
  };

  const handleStopJob = (jobId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targetJob = jobs.find(j => j.id === jobId);
    const updatedJobs = jobs.map(j => {
      if (j.id === jobId) {
        return {
          ...j,
          status: "closed" as const
        };
      }
      return j;
    });
    onUpdateJobs(updatedJobs);
    if (targetJob?.firebaseId) {
      portalDb.updateJob(targetJob.firebaseId, { status: "closed" }).catch(err => console.warn("Failed updating portal job:", err));
    }
  };

  const [description, setDescription] = useState("");
  const [benefits, setBenefits] = useState("");
  const [durationDays, setDurationDays] = useState("30");
  const [isCustomDuration, setIsCustomDuration] = useState(false);
  const [customDurationDays, setCustomDurationDays] = useState("7");
  const [deadline, setDeadline] = useState("");
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState("");

  const descEditorRef = useRef<HTMLDivElement>(null);
  const fullscreenDescEditorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (feedbackMessage) {
      const t = setTimeout(() => setFeedbackMessage(""), 4000);
      return () => clearTimeout(t);
    }
  }, [feedbackMessage]);

  // Screening questions local builder state (default OFF)
  const [enableScreening, setEnableScreening] = useState(false);
  const [screeningQuestions, setScreeningQuestions] = useState<string[]>([
    "Do you have 3+ years of professional experience in this specific field?",
    "Are you authorized to work in this location without sponsorship?"
  ]);
  const [newQuestion, setNewQuestion] = useState("");
  const [newQuestionType, setNewQuestionType] = useState<"yesno" | "custom">("yesno");
  const [editingQIdx, setEditingQIdx] = useState<number | null>(null);
  const [editingQText, setEditingQText] = useState("");
  const [editingQType, setEditingQType] = useState<"yesno" | "custom">("yesno");
  const [savedScreeningQuestions, setSavedScreeningQuestions] = useState<string[]>(() => {
    try {
      const s = localStorage.getItem("recruit_crm_saved_screening_questions_v1");
      return s ? JSON.parse(s) : [];
    } catch {
      return [];
    }
  });

  const PRESET_SCREENING_QUESTIONS = [
    "Are you an immediate joiner? [Yes/No]",
    "Are you currently serving your notice period? [Yes/No]",
    "What is your current notice period (in days)? [Custom Answer]",
    "How much salary (CTC) are you expecting? [Custom Answer]",
    "What is your current CTC? [Custom Answer]",
    "Where are you located presently (City)? [Custom Answer]",
    "Are you comfortable relocating or working from office? [Yes/No]",
    "How many years of relevant experience do you have? [Custom Answer]",
    "Are you comfortable with the job shift / timings? [Yes/No]",
    "Do you hold a valid degree / required certification for this role? [Yes/No]",
  ];

  const handleSaveQuestionToBank = (qText: string) => {
    const clean = qText.trim();
    if (!clean || savedScreeningQuestions.includes(clean)) return;
    const updated = [clean, ...savedScreeningQuestions];
    setSavedScreeningQuestions(updated);
    try {
      localStorage.setItem("recruit_crm_saved_screening_questions_v1", JSON.stringify(updated));
    } catch {}
  };

  // AI tech logo tags state

  const [aiGenerateError, setAiGenerateError] = useState("");

  const handleAiGenerateJD = async () => {
    if (!title) {
      setAiGenerateError("Please enter a job title first so Gemini knows what to generate.");
      return;
    }
    setAiGenerateError("");
    setIsGenerating(true);

    try {
      const response = await fetch("/api/gemini/generate-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, department: dept, company }),
      });

      if (!response.ok) throw new Error("API failed");
      const data = await response.json();
      const formattedJd = (data.jd || "").replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      setDescription(formattedJd);
      if (descEditorRef.current) descEditorRef.current.innerHTML = formattedJd;
      if (fullscreenDescEditorRef.current) fullscreenDescEditorRef.current.innerHTML = formattedJd;
    } catch (err) {
      console.error(err);
      setAiGenerateError("Could not connect to AI server. Please make sure GEMINI_API_KEY is configured.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddQuestion = () => {
    if (newQuestion.trim()) {
      const tag = newQuestionType === "yesno" ? "[Yes/No]" : "[Custom Answer]";
      const formatted = newQuestion.trim().includes("[") ? newQuestion.trim() : `${newQuestion.trim()} ${tag}`;
      setScreeningQuestions([...screeningQuestions, formatted]);
      setNewQuestion("");
    }
  };

  const formatSelectionBold = () => {
    document.execCommand("bold", false);
    if (descEditorRef.current) {
      setDescription(cleanFontStyles(descEditorRef.current.innerHTML));
    }
    if (fullscreenDescEditorRef.current) {
      setDescription(cleanFontStyles(fullscreenDescEditorRef.current.innerHTML));
    }
  };

  const handlePasteDescription = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const clipboardData = e.clipboardData;
    const pastedHtml = clipboardData.getData("text/html");
    const pastedText = clipboardData.getData("text/plain");

    if (pastedHtml) {
      try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(pastedHtml, "text/html");

        // Remove <font> tags while preserving content
        doc.querySelectorAll("font").forEach(f => {
          f.replaceWith(...Array.from(f.childNodes));
        });

        // Strip font-family, font-size, font, color, background from all tags
        doc.querySelectorAll("*").forEach(el => {
          el.removeAttribute("face");
          el.removeAttribute("color");
          el.removeAttribute("size");
          if (el.hasAttribute("style")) {
            const style = el.getAttribute("style") || "";
            const cleanedStyle = style
              .replace(/font-family\s*:\s*[^;]+;?/gi, "")
              .replace(/font-size\s*:\s*[^;]+;?/gi, "")
              .replace(/font\s*:\s*[^;]+;?/gi, "")
              .replace(/color\s*:\s*[^;]+;?/gi, "")
              .replace(/background(-color)?\s*:\s*[^;]+;?/gi, "")
              .trim();
            if (cleanedStyle) {
              el.setAttribute("style", cleanedStyle);
            } else {
              el.removeAttribute("style");
            }
          }
        });

        const cleanHtml = doc.body.innerHTML;
        document.execCommand("insertHTML", false, cleanHtml);
      } catch {
        document.execCommand("insertText", false, pastedText);
      }
    } else if (pastedText) {
      document.execCommand("insertText", false, pastedText);
    }

    setTimeout(() => {
      if (e.currentTarget) {
        setDescription(cleanFontStyles(e.currentTarget.innerHTML));
      }
    }, 0);
  };

  const handleRemoveQuestion = (idx: number) => {
    setScreeningQuestions(screeningQuestions.filter((_, i) => i !== idx));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCompanyLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent, status: "active" | "draft") => {
    e.preventDefault();
    if (!title || !company) return;

    if (dept === "Other" && !customDept.trim()) {
      alert("Please enter the custom department name.");
      return;
    }
    const finalDept = dept === "Other" ? customDept.trim() : dept;

    const finalSalary = isCustomSalary
      ? (customSalaryText.trim() || "Not disclosed")
      : (minSalary === maxSalary ? minSalary : `${minSalary} - ${maxSalary}`);

    const skills = skillsString.split(",").map(s => s.trim()).filter(Boolean);

    const assignedRecruiterId =
      editingJob?.recruiterId && isValidSixDigitRecruiterId(editingJob.recruiterId)
        ? editingJob.recruiterId
        : isValidSixDigitRecruiterId(recruiterId)
          ? String(recruiterId)
          : DEFAULT_PRIMARY_RECRUITER_ID;

    const jobObj: Job = {
      ...(editingJob || {}),
      id: editingJob ? editingJob.id : generateUniqueSixDigitJobId(jobs.map(j => j.id)),
      recruiterId: assignedRecruiterId,
      title: formatTitleCase(title.trim()),
      company: formatTitleCase(company.trim()),
      dept: finalDept,
      employment,
      location,
      salary: finalSalary,
      externalApplyUrl: externalApplyUrl.trim() || undefined,
      experience: normalizeExperience(experience),
      skills,
      description: formatSentenceCapitalization(description.trim()),
      benefits,
      deadline,
      durationDays: isCustomDuration ? (parseInt(customDurationDays) || 1) : (parseInt(durationDays) || 30),
      expiresAt: new Date(Date.now() + (isCustomDuration ? (parseInt(customDurationDays) || 1) : (parseInt(durationDays) || 30)) * 24 * 60 * 60 * 1000).toISOString(),
      status,
      postedBy: editingJob ? editingJob.postedBy : (recruiterName || "Rahul Sharma"),
      createdAt: editingJob ? editingJob.createdAt : new Date().toISOString().slice(0, 10),
      views: editingJob ? editingJob.views : 0,
      applications: editingJob ? editingJob.applications : 0,
      conversion: editingJob ? editingJob.conversion : "0.0%",
      screeningQuestions: enableScreening && screeningQuestions.length > 0 ? screeningQuestions : undefined,
    };

    if (editingJob) {
      const updatedJobs = jobs.map(j => j.id === jobObj.id ? jobObj : j);
      onUpdateJobs(updatedJobs);
      const fbTargetId = editingJob.firebaseId || String(editingJob.id);
      portalDb.updateJob(fbTargetId, {
        title: jobObj.title,
        company: jobObj.company,
        industry: jobObj.dept,
        jobType: jobObj.employment,
        location: jobObj.location,
        salary: jobObj.salary,
        experience: jobObj.experience,
        skills: Array.isArray(jobObj.skills) ? jobObj.skills.join(", ") : (jobObj.skills || ""),
        description: jobObj.description,
        durationDays: jobObj.durationDays,
        expiresAt: jobObj.expiresAt,
        externalApplyUrl: jobObj.externalApplyUrl || null,
        screeningQuestions: jobObj.screeningQuestions || null,
        status: jobObj.status === "active" ? "approved" : "rejected"
      }).then(syncedFbId => {
        if (syncedFbId && !jobObj.firebaseId) {
          const patched = updatedJobs.map(j => j.id === jobObj.id ? { ...j, firebaseId: syncedFbId } : j);
          onUpdateJobs(patched);
        }
      }).catch(err => console.warn("Failed updating portal job:", err));
      setFeedbackMessage(`✓ Job "${jobObj.title}" successfully updated!`);
    } else {
      onAddJob(jobObj);
      setFeedbackMessage(`✓ Job "${jobObj.title}" successfully posted!`);
    }
    resetForm();
    setShowModal(false);
    setEditingJob(null);
  };

  const resetForm = () => {
    setTitle("");
    if (recruiterCompany) {
      setCompany(recruiterCompany);
    }
    setDept("Developer");
    setCustomDept("");
    setEmployment("Full-time");
    setLocation("Remote");
    setMinSalary("4 LPA");
    setMaxSalary("6 LPA");
    setIsCustomSalary(false);
    setCustomSalaryText("");
    setExternalApplyUrl("");
    setExperience("Fresher");
    setSkillsString("");
    setDescription("");
    if (descEditorRef.current) descEditorRef.current.innerHTML = "";
    if (fullscreenDescEditorRef.current) fullscreenDescEditorRef.current.innerHTML = "";
    setDurationDays("30");
    setIsCustomDuration(false);
    setCustomDurationDays("30");
    setBenefits("");
    setDeadline("2026-08-30");
    setEnableScreening(false);
    setScreeningQuestions([
      "Are you authorized to work in this location without sponsorship?",
      "Are you comfortable working in the designated location / time zone?"
    ]);
  };

  // Reordering functions
  const handleMoveJob = (index: number, direction: "up" | "down", e: React.MouseEvent) => {
    e.stopPropagation();
    const targetIdx = direction === "up" ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= jobs.length) return;

    const updated = [...jobs];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;
    onUpdateJobs(updated);
  };

  // Removal function
  const handleDeleteJob = (jobId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const job = jobs.find(j => j.id === jobId);
    if (job) {
      setJobsToDelete([job]);
      setDeleteAssociatedApplicants(false);
      setShowDeleteConfirmModal(true);
    }
  };

  const toggleJobSelection = (jobId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedJobIds(prev => 
      prev.includes(jobId) ? prev.filter(id => id !== jobId) : [...prev, jobId]
    );
  };

  const handleCopyLink = (jobId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const job = jobs.find(j => j.id === jobId);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const effectiveRecId = job?.recruiterId || recruiterId || DEFAULT_PRIMARY_RECRUITER_ID;
    const applyUrl = buildApplyUrl(origin, jobId, effectiveRecId, job?.title);
    navigator.clipboard.writeText(applyUrl);
    setCopiedJobId(jobId);
    setTimeout(() => setCopiedJobId(null), 2000);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Brand Header with dynamic Logo placement next to "Openings and Alerts" */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between border-b border-slate-200 pb-4 sm:pb-5 gap-3 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {logoPosition === "header" && companyLogo && (
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-white flex items-center justify-center p-1 border border-slate-200 shadow-xs shrink-0 overflow-hidden animate-in zoom-in duration-300">
              <img src={companyLogo} alt="Corporate Logo Placement" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              Openings & Alerts
            </h1>
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500 uppercase tracking-wider mt-0.5 leading-relaxed">
              Manage positions, customize company branding, reorder listings, and share candidate outreach
            </p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Card size settings widget */}
          <div className="bg-slate-100 p-1 sm:p-1.5 rounded-xl border border-slate-200 flex items-center gap-0.5 sm:gap-1 shadow-2xs">
            <span className="text-[10px] font-extrabold text-slate-500 uppercase px-1 sm:px-2 hidden sm:inline-block">Box Density:</span>
            <button
              type="button"
              onClick={() => setCardSize("compact")}
              title="Compact density"
              className={`text-[10px] font-bold px-1.5 sm:px-2 py-1 rounded-lg transition-all cursor-pointer ${
                cardSize === "compact" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Compact
            </button>
            <button
              type="button"
              onClick={() => setCardSize("cozy")}
              title="Cozy density"
              className={`text-[10px] font-bold px-1.5 sm:px-2 py-1 rounded-lg transition-all cursor-pointer ${
                cardSize === "cozy" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Cozy
            </button>
            <button
              type="button"
              onClick={() => setCardSize("spacious")}
              title="Spacious density"
              className={`text-[10px] font-bold px-1.5 sm:px-2 py-1 rounded-lg transition-all cursor-pointer ${
                cardSize === "spacious" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Spacious
            </button>
          </div>

          {/* Sort filter: Newest / Oldest */}
          <select
            value={jobSort}
            onChange={(e) => setJobSort(e.target.value as "newest" | "oldest")}
            className="bg-white text-slate-800 border border-slate-300 rounded-xl px-2.5 py-2 sm:py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shrink-0"
            title="Sort jobs"
          >
            <option value="newest">Newest Job</option>
            <option value="oldest">Oldest Job</option>
          </select>

          {/* Delete Job(s) Selection Mode Toggle Button */}
          <button
            type="button"
            onClick={() => {
              setIsSelectionMode(!isSelectionMode);
              setSelectedJobIds([]);
            }}
            className={`font-bold text-xs rounded-xl px-2.5 sm:px-3.5 py-2 sm:py-2.5 transition-all focus:outline-none shadow-xs flex items-center gap-1 sm:gap-1.5 cursor-pointer border shrink-0 whitespace-nowrap ${
              isSelectionMode 
                ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 ring-2 ring-rose-500/20" 
                : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200 hover:text-slate-900"
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-600" />
            <span className="hidden sm:inline">{isSelectionMode ? "Exit Selection Mode" : "Delete Job(s)"}</span>
            <span className="sm:hidden">{isSelectionMode ? "Exit" : "Delete"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isAdminMode && !hasUploadedLogo) {
                onRequireLogoUpload?.();
                return;
              }
              setShowModal(true);
            }}
            data-create-job="true"
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 transition-colors focus:outline-none shadow-sm flex items-center gap-1 sm:gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Create New Job</span>
            <span className="sm:hidden">New Job</span>
          </button>
        </div>
      </div>

      {/* Batch Selection Banner */}
      {isSelectionMode && (
        <div className="bg-slate-900 text-white p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-lg animate-in fade-in slide-in-from-top-2 duration-200 border border-slate-800">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (selectedJobIds.length === jobs.length) {
                  setSelectedJobIds([]);
                } else {
                  setSelectedJobIds(jobs.map(j => j.id));
                }
              }}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold px-3 py-1.5 rounded-xl transition-colors flex items-center gap-2 cursor-pointer"
            >
              <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${selectedJobIds.length === jobs.length && jobs.length > 0 ? "bg-rose-600 border-rose-600" : "border-slate-500"}`}>
                {selectedJobIds.length === jobs.length && jobs.length > 0 && <Check className="w-3 h-3 text-white" />}
              </div>
              {selectedJobIds.length === jobs.length && jobs.length > 0 ? "Deselect All" : "Select All Jobs"}
            </button>
            <span className="text-xs font-extrabold text-slate-300">
              <span className="text-rose-400 font-black">{selectedJobIds.length}</span> of {jobs.length} job position(s) selected
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsSelectionMode(false);
                setSelectedJobIds([]);
              }}
              className="text-xs font-bold text-slate-400 hover:text-white px-3 py-1.5 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedJobIds.length === 0}
              onClick={() => {
                const targetJobs = jobs.filter(j => selectedJobIds.includes(j.id));
                setJobsToDelete(targetJobs);
                setDeleteAssociatedApplicants(false);
                setShowDeleteConfirmModal(true);
              }}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-extrabold px-4 py-2 rounded-xl transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Selected ({selectedJobIds.length})
            </button>
          </div>
        </div>
      )}

      {/* Jobs Grid layout dynamically adjusted by cardSize setting */}
      <div className={`grid gap-5 ${
        cardSize === "compact" 
          ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" 
          : cardSize === "spacious" 
            ? "grid-cols-1 xl:grid-cols-2" 
            : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
      }`}>
        {jobs
          .map((j, origIdx) => ({ j, origIdx }))
          .sort((a, b) => {
            const ta = Date.parse(a.j.createdAt || "") || 0;
            const tb = Date.parse(b.j.createdAt || "") || 0;
            return jobSort === "newest" ? tb - ta : ta - tb;
          })
          .map(({ j: job, origIdx: index }) => {
          const isSelected = selectedJobIds.includes(job.id);
          return (
            <div 
              key={job.id} 
              onClick={(e) => {
                if (isSelectionMode) {
                  toggleJobSelection(job.id, e);
                } else {
                  onSelectJob(job.id);
                }
              }}
              className={`bg-white rounded-3xl border shadow-xs hover:shadow-md transition-all flex flex-col justify-between cursor-pointer group relative ${
                isSelectionMode && isSelected 
                  ? "border-rose-500 ring-2 ring-rose-500/20 bg-rose-50/10" 
                  : "border-slate-200/80 hover:border-slate-300 hover:scale-[1.01]"
              } ${
                cardSize === "compact" ? "p-4 space-y-3" : cardSize === "spacious" ? "p-7 space-y-6" : "p-5 space-y-5"
              }`}
            >
              {/* Checkbox overlay when in Selection Mode */}
              {isSelectionMode && (
                <div className="absolute top-4 left-4 z-10">
                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
                    isSelected 
                      ? "bg-rose-600 border-rose-600 text-white shadow-xs" 
                      : "bg-white border-slate-300 text-transparent hover:border-rose-400"
                  }`}>
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </div>
                </div>
              )}
              {/* Floating Reorder Controllers & Actions - top corner */}
              <div 
                className="absolute top-4 right-4 flex items-center gap-1 bg-white/90 backdrop-blur-xs p-1 rounded-xl border border-slate-200/50 opacity-100 lg:opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  disabled={index === 0}
                  onClick={(e) => handleMoveJob(index, "up", e)}
                  className="p-1 hover:bg-slate-100 text-slate-500 hover:text-indigo-600 rounded disabled:opacity-30 disabled:hover:text-slate-500 transition-colors"
                  title="Move job up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  disabled={index === jobs.length - 1}
                  onClick={(e) => handleMoveJob(index, "down", e)}
                  className="p-1 hover:bg-slate-100 text-slate-500 hover:text-indigo-600 rounded disabled:opacity-30 disabled:hover:text-slate-500 transition-colors"
                  title="Move job down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <div className="w-[1px] h-3.5 bg-slate-200 mx-1"></div>
                <button
                  onClick={(e) => handleDeleteJob(job.id, e)}
                  className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-600 rounded transition-colors"
                  title="Remove Job Position"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Top Row branding */}
              <div className="space-y-3">
                <div className="flex items-start justify-between mr-20 flex-wrap gap-2">
                  {(() => {
                    const daysLeft = getDaysRemaining(job);
                    const isExpired = daysLeft <= 0 || job.status === "closed";
                    return (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {!isExpired && job.status === "active" ? (
                          <>
                            <span className="text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-sm border bg-emerald-800 text-white border-emerald-900 flex items-center gap-1.5 tracking-[0.12em]">
                              Job Live
                            </span>
                            <span className="text-[9px] font-extrabold uppercase tracking-[0.1em] px-2.5 py-1 rounded-sm border flex items-center gap-1 bg-slate-100 text-slate-800 border-slate-200">
                              <Clock className="w-2.5 h-2.5 text-slate-600" />
                              {daysLeft} {daysLeft === 1 ? "Day" : "Days"} Left
                            </span>
                          </>
                        ) : job.status === "closed" ? (
                          <span className="text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-sm bg-[#8B1A1A] text-white border-[#6E1414] border flex items-center gap-1.5 tracking-[0.12em]">
                            <AlertCircle className="w-2.5 h-2.5 text-red-100" /> Job Stopped
                          </span>
                        ) : isExpired ? (
                          <span className="text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-sm bg-[#8B1A1A] text-white border-[#6E1414] border flex items-center gap-1.5 tracking-[0.12em]">
                            <AlertCircle className="w-2.5 h-2.5 text-red-100" /> Job Expired
                          </span>
                        ) : (
                          <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200">
                            {job.status}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                  <span className="text-[10px] text-slate-700 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-md font-bold uppercase tracking-wider whitespace-normal max-w-full inline-block leading-tight">{job.dept}</span>
                </div>

                
                {/* Card Posted, Remaining Time, Views and Responses Metrics */}
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5 space-y-1.5 text-[11px] font-medium text-slate-600 mt-2">
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="flex items-center gap-1 text-slate-500 shrink-0">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <strong className="font-bold text-slate-700">Posted:</strong>
                    </span>
                    <span className="text-slate-800 font-semibold text-right leading-tight">
                      {formatExactDateTime(job.createdAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1.5 border-t border-slate-200/50 text-[10.5px]">
                    <div className="flex items-center gap-1 whitespace-nowrap" title="Remaining active days">
                      <Clock className="w-3 h-3 text-indigo-500 shrink-0" />
                      <span className="font-semibold text-slate-700">
                        {getDaysRemaining(job) > 0 && job.status === "active" ? `${getDaysRemaining(job)}d left` : "Expired"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 whitespace-nowrap" title="Real views tracked">
                      <Eye className="w-3 h-3 text-black shrink-0" />
                      <span className="font-bold text-black">
                        {getAccurateViews(job.id, job.views)} views
                      </span>
                    </div>
                    <div className="flex items-center gap-1 whitespace-nowrap" title="Total applicants applied">
                      <Users className="w-3 h-3 text-slate-700 shrink-0" />
                      <span className="font-bold text-slate-900">
                        {(candidates || []).filter(c => c.jobId === job.id).length || job.applications || 0} applied
                      </span>
                    </div>
                  </div>
                </div>

                {/* Optional company logo on top of title inside card if logoPosition is set to cards */}
                {logoPosition === "cards" && companyLogo && (
                  <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 p-1 overflow-hidden shrink-0">
                    <img src={companyLogo} alt="Brand Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                  </div>
                
                
                )}

                <div className="min-w-0">
                  <h3 className="font-extrabold text-slate-900 leading-snug group-hover:text-[#097BFC] transition-colors text-base md:text-lg break-words">
                    {formatTitleCase(job.title)}
                  </h3>
                  <div className="flex items-center justify-between gap-2 mt-0.5 min-w-0">
                    <p className="text-xs text-slate-500 font-semibold truncate">{formatTitleCase(job.company)}</p>
                    {job.postedBy && (
                      <span className="text-[9px] bg-slate-50 text-slate-500 font-black px-1.5 py-0.5 rounded-md border border-slate-200/60 uppercase tracking-wider shrink-0 whitespace-nowrap" title={`Job opening managed by ${job.postedBy}`}>
                        👤 {job.postedBy.split(" ")[0]}
                      </span>
                    
                )}
                  </div>
                </div>

                {/* Selected AI Tech logos badges on Card */}
                {job.aiLogos && job.aiLogos.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {job.aiLogos.map((ai) => {
                      return (
                        <span 
                          key={ai} 
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider flex items-center gap-1 ${
                            ai === "gemini" ? "bg-purple-50 text-purple-700 border-purple-200" :
                            ai === "openai" ? "bg-emerald-50 text-emerald-700 border-emerald-200" :
                            "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          <Check className="w-2.5 h-2.5" /> {ai} Verified
                        </span>
                      );
                    })}
                  </div>
                
                )}

                {/* Sub-details (hide in compact card size to preserve space) */}
                {cardSize !== "compact" && (
                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{job.location} · {job.employment}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                      <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                      <span>Experience Target: <strong className="text-slate-800 font-bold">{normalizeExperience(job.experience)}</strong></span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                      <DollarSign className="w-3.5 h-3.5 text-slate-400" />
                      <span>{job.salary || "Not specified"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                      <Clock className="w-3.5 h-3.5 text-indigo-500" />
                      <span>
                        {job.durationDays || 30}-Day Live Window: <strong className={getDaysRemaining(job) > 0 && job.status === "active" ? "text-indigo-600 font-bold" : "text-blue-800 font-bold"}>
                          {getDaysRemaining(job) > 0 && job.status === "active" ? `${getDaysRemaining(job)} ${getDaysRemaining(job) === 1 ? 'Day' : 'Days'} Left` : 'Posting Stopped (Expired)'}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* Skills tags list (flexible rendering based on cardSize density) */}
                <div className="flex flex-wrap gap-1 pt-2">
                  {job.skills.slice(0, cardSize === "compact" ? 2 : cardSize === "spacious" ? 6 : 4).map((skill, idx) => (
                    <span key={idx} className="bg-slate-100 text-slate-600 border border-slate-200/40 text-[9px] font-extrabold px-2 py-0.5 rounded-md">
                      {skill}
                    </span>
                  ))}
                  {job.skills.length > (cardSize === "compact" ? 2 : cardSize === "spacious" ? 6 : 4) && (
                    <span className="text-slate-400 text-[9px] font-black self-center pl-1">
                      +{job.skills.length - (cardSize === "compact" ? 2 : cardSize === "spacious" ? 6 : 4)}
                    </span>
                  
                )}
                </div>

                {/* Rich screening questions overview in Spacious style */}
                {cardSize === "spacious" && job.screeningQuestions && (
                  <div className="bg-indigo-50/40 border border-indigo-100/60 rounded-2xl p-4.5 space-y-2 mt-4 text-left">
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700 block">Required Screening Questions ({job.screeningQuestions.length}):</span>
                    <ul className="space-y-1.5">
                      {job.screeningQuestions.map((q, qIdx) => (
                        <li key={qIdx} className="text-xs text-slate-600 font-semibold flex items-start gap-2">
                          <span className="text-indigo-500 font-black">?</span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                
                )}
              </div>

              {/* Card Footer Actions - ATS Board on top, Preview/Link/Share/Edit/Stop Job in one single responsive line */}
              <div className="border-t border-slate-100 pt-3 mt-3 space-y-2 w-full">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onSelectJob(job.id)}
                    className="text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-all font-extrabold text-xs cursor-pointer"
                  >
                    ATS Board <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[9px] font-bold text-slate-400 tracking-wide">
                    #{job.id}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-1 flex-nowrap w-full" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPreviewingJob(job); }}
                    className="flex-1 min-w-0 justify-center bg-slate-100 hover:bg-slate-200 text-slate-800 px-1.5 py-1.5 rounded-lg border border-slate-200/80 flex items-center gap-0.5 text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer"
                    title="Preview job opening details"
                  >
                    <Eye className={`w-2.5 h-2.5 text-slate-600 shrink-0 ${cardSize === "compact" ? "lg:hidden" : ""}`} />
                    <span>Preview</span>
                  </button>

                  <button 
                    type="button"
                    onClick={(e) => handleCopyLink(job.id, e)}
                    className="flex-1 min-w-0 justify-center bg-slate-100 hover:bg-slate-200 text-slate-700 px-1.5 py-1.5 rounded-lg border border-slate-200/80 flex items-center gap-0.5 text-[10px] font-bold whitespace-nowrap transition-colors cursor-pointer"
                    title="Copy direct application link"
                  >
                    {copiedJobId === job.id ? (
                      <span className="text-[9.5px] font-black text-emerald-700">Copied</span>
                    ) : (
                      <>
                        <Clipboard className={`w-2.5 h-2.5 text-slate-500 shrink-0 ${cardSize === "compact" ? "lg:hidden" : ""}`} />
                        <span>Link</span>
                      </>
                    )}
                  </button>

                  <button 
                    type="button"
                    onClick={() => setSharingJob(job)} 
                    className="flex-1 min-w-0 justify-center bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 px-1.5 py-1.5 rounded-lg border border-slate-200/80 flex items-center gap-0.5 text-[10px] font-bold whitespace-nowrap transition-all cursor-pointer"
                    title="Share job opening"
                  >
                    <Share2 className={`w-2.5 h-2.5 text-slate-500 shrink-0 ${cardSize === "compact" ? "lg:hidden" : ""}`} />
                    <span>Share</span>
                  </button>

                  <button 
                    type="button"
                    onClick={(e) => { e.stopPropagation(); openEditModal(job); }}
                    className="flex-1 min-w-0 justify-center bg-slate-100 hover:bg-indigo-50 hover:text-indigo-600 text-slate-700 px-1.5 py-1.5 rounded-lg border border-slate-200/80 flex items-center gap-0.5 text-[10px] font-bold whitespace-nowrap transition-all cursor-pointer"
                    title="Edit job opening"
                  >
                    <Edit2 className={`w-2.5 h-2.5 text-slate-500 shrink-0 ${cardSize === "compact" ? "lg:hidden" : ""}`} />
                    <span>Edit</span>
                  </button>

                  {getDaysRemaining(job) > 0 && job.status === "active" ? (
                    <button 
                      type="button"
                      onClick={(e) => handleStopJob(job.id, e)} 
                      className="flex-1 min-w-0 justify-center bg-[#8B1A1A] hover:bg-[#6E1414] text-white border border-[#6E1414] px-1.5 py-1.5 rounded-md flex items-center gap-0.5 text-[10px] font-extrabold whitespace-nowrap transition-all cursor-pointer shadow-2xs"
                      title="Stop this job listing"
                    >
                      <AlertCircle className={`w-2.5 h-2.5 text-red-100 shrink-0 ${cardSize === "compact" ? "lg:hidden" : ""}`} />
                      <span>Stop Job</span>
                    </button>
                  ) : (
                    <button 
                      type="button"
                      onClick={(e) => handleRepostJob(job.id, e)} 
                      className="flex-1 min-w-0 justify-center bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-800 px-1.5 py-1.5 rounded-lg flex items-center gap-0.5 text-[10px] font-extrabold whitespace-nowrap transition-all cursor-pointer shadow-xs"
                      title="Make this job live starting day 1"
                    >
                      <RotateCcw className={`w-2.5 h-2.5 shrink-0 ${cardSize === "compact" ? "lg:hidden" : ""}`} />
                      <span>Live Job</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recruiter Job Preview Modal */}
      {previewingJob && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div>
                <span className="text-[10px] font-black tracking-widest text-indigo-600 uppercase bg-indigo-50 border border-indigo-100 rounded px-2 py-0.5 inline-block mb-1">
                  {previewingJob.dept}
                </span>
                <h3 className="text-xl font-black text-slate-900">{formatTitleCase(previewingJob.title)}</h3>
                <p className="text-xs text-slate-500 font-bold">{previewingJob.company} &bull; {previewingJob.location}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewingJob(null)}
                className="text-slate-400 hover:text-slate-600 p-2 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-slate-700 text-xs sm:text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-100 rounded-2xl p-4 text-xs">
                <div>
                  <span className="text-[9px] font-black uppercase text-slate-400 block">Posted Date & Time</span>
                  <span className="font-bold text-slate-800">{formatExactDateTime(previewingJob.createdAt)}</span>
                </div>
                <div>
                  <span className="text-[9px] font-black uppercase text-slate-400 block">Remaining Time</span>
                  <span className="font-bold text-indigo-600">{getDaysRemaining(previewingJob) > 0 && previewingJob.status === "active" ? `${getDaysRemaining(previewingJob)} Days Left` : "Expired / Stopped"}</span>
                </div>
                <div>
                  <span className="text-[9px] font-black uppercase text-slate-400 block">Total Views</span>
                  <span className="font-bold text-black">{getAccurateViews(previewingJob.id, previewingJob.views)}</span>
                </div>
                <div>
                  <span className="text-[9px] font-black uppercase text-slate-400 block">Responses / Applied</span>
                  <span className="font-bold text-emerald-600">{(candidates || []).filter(c => c.jobId === previewingJob.id).length || previewingJob.applications || 0} Candidates</span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2">Job Description</h4>
                <div 
                  className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-xs text-slate-700 leading-relaxed font-sans job-description-content whitespace-pre-line font-medium [&_*]:!font-sans [&_*]:![font-family:inherit]"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(cleanFontStyles(previewingJob.description)) }}
                />
              </div>

              {previewingJob.skills && previewingJob.skills.length > 0 && (
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-1.5">Required Skills</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {previewingJob.skills.map((sk, idx) => (
                      <span key={idx} className="bg-indigo-50 text-indigo-700 font-bold px-2.5 py-1 rounded-lg text-xs border border-indigo-100">
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {getDaysRemaining(previewingJob) > 0 && previewingJob.status === "active" ? (
                  <button 
                    type="button"
                    onClick={(e) => { handleStopJob(previewingJob.id, e); setPreviewingJob(prev => prev ? { ...prev, status: "closed" } : null); }} 
                    className="bg-[#8B1A1A] hover:bg-[#6E1414] text-white border border-[#6E1414] px-3 py-1.5 rounded-md flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer shadow-xs"
                  >
                    <AlertCircle className="w-3.5 h-3.5 text-red-100" /> Stop Job
                  </button>
                ) : (
                  <button 
                    type="button"
                    onClick={(e) => { handleRepostJob(previewingJob.id, e); setPreviewingJob(prev => prev ? { ...prev, status: "active" } : null); }} 
                    className="bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-800 px-3 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-all cursor-pointer shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Make Job Live (Day 1)
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewingJob(null)}
                className="px-5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Direct Social Share Dialog Portal */}
      {sharingJob && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                  <Share2 className="w-4 h-4 text-indigo-600" /> Share Job Posting Direct
                </h3>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  Spread & market {sharingJob.title} immediately
                </p>
              </div>
              <button 
                onClick={() => setSharingJob(null)}
                className="text-slate-400 hover:text-slate-600 font-black text-lg p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              {/* Pre-packaged Social sharing cards */}
              <div className="space-y-2">
                <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Preconfigured Social Outreach Templates</span>
                
                <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2 hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1">
                      <Linkedin className="w-3.5 h-3.5 text-[#097BFC]" /> LinkedIn Professional Copy
                    </span>
                    <button
                      onClick={() => {
                        const origin = typeof window !== "undefined" ? window.location.origin : "";
                        const effectiveRecId = sharingJob.recruiterId || recruiterId || DEFAULT_PRIMARY_RECRUITER_ID;
                        const applyUrl = buildApplyUrl(origin, sharingJob.id, effectiveRecId, sharingJob.title);
                        const post = `🚀 We're hiring a ${sharingJob.title} at ${sharingJob.company}! Join our high-impact team. \n\n💼 Department: ${sharingJob.dept}\n📍 Location: ${sharingJob.location}\n💰 Salary expectation: ${sharingJob.salary}\n\n👉 Apply directly here: ${applyUrl}\n\n#hiring #recruiting #jobopportunity`;
                        navigator.clipboard.writeText(post);
                        alert("LinkedIn prompt copy saved to clipboard!");
                      }}
                      className="text-[10px] font-black text-indigo-600 hover:underline"
                    >
                      Copy Entire Post
                    </button>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-[11px] text-slate-600 font-mono leading-relaxed max-h-24 overflow-y-auto">
                    🚀 We're hiring a {sharingJob.title} at {sharingJob.company}! Join our team...
                  </div>
                </div>

                <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2 hover:border-slate-300 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-700 flex items-center gap-1">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" /> WhatsApp Quick Invite
                    </span>
                    <button
                      onClick={() => {
                        const origin = typeof window !== "undefined" ? window.location.origin : "";
                        const effectiveRecId = sharingJob.recruiterId || recruiterId || DEFAULT_PRIMARY_RECRUITER_ID;
                        const applyUrl = buildApplyUrl(origin, sharingJob.id, effectiveRecId, sharingJob.title);
                        const msg = `Hi! We are seeking a ${sharingJob.title} at ${sharingJob.company} (${sharingJob.location}). Apply directly here: ${applyUrl}`;
                        window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`);
                      }}
                      className="text-[10px] font-black text-emerald-600 hover:underline flex items-center gap-0.5"
                    >
                      Open WhatsApp <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  </div>
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-[11px] text-slate-600 font-mono leading-relaxed">
                    Hi! We are seeking a {sharingJob.title} at {sharingJob.company} ({sharingJob.location}).
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <button
                onClick={() => setSharingJob(null)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl px-4 py-2"
              >
                Dismiss Window
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Job Modal with interactive screening questions and AI Logos selection */}
      
      {isDescriptionExpanded && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 md:p-8 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white w-full max-w-6xl h-[85vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 animate-pulse">
                  <Maximize2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">Full Screen Description</h3>
                  <p className="text-xs text-slate-500 font-medium">Edit the description in expanded view with live formatted side-by-side preview</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsDescriptionExpanded(false)}
                  className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-200 text-slate-500 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            <div className="flex-1 bg-white p-6 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
                <span className="text-xs font-black text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                  Job Description Document Editor
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={formatSelectionBold}
                    className="text-xs bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg font-bold border border-indigo-200 flex items-center gap-1 transition-colors focus:outline-none shadow-sm cursor-pointer"
                  >
                    <strong className="font-black text-sm leading-none">B</strong> Bold (Ctrl+B)
                  </button>
                </div>
              </div>
              
              <div
                ref={fullscreenDescEditorRef}
                contentEditable
                onPaste={handlePasteDescription}
                onInput={(e) => setDescription(cleanFontStyles(e.currentTarget.innerHTML))}
                onBlur={(e) => setDescription(cleanFontStyles(e.currentTarget.innerHTML))}
                data-placeholder="Write a professional, attractive, and highly human-touch Job Description..."
                className="w-full flex-1 border border-slate-200 rounded-2xl p-6 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-slate-50/30 text-slate-800 leading-relaxed overflow-y-auto whitespace-pre-wrap font-sans job-description-content [&_*]:!font-sans [&_*]:![font-family:inherit] empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none [&>strong]:font-extrabold [&>strong]:text-slate-950 [&>b]:font-extrabold [&>b]:text-slate-950"
              />
            </div>
            
            <div className="px-6 py-4 border-t border-slate-100 bg-white flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setIsDescriptionExpanded(false);
                  setTimeout(() => {
                    if (descEditorRef.current) {
                      descEditorRef.current.innerHTML = description;
                    }
                  }, 0);
                }}
                className="px-6 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-sm cursor-pointer"
              >
                Done Editing
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-1.5">
                  {editingJob ? "Edit Job Opening" : "Create New Job Opening"}
                </h2>
                <button 
                  onClick={() => setShowModal(false)}
                  className="text-slate-400 hover:text-slate-600 font-black text-lg p-1"
                >
                  ✕
                </button>
              </div>

              {aiGenerateError && (
                <div className="bg-red-50 text-red-600 text-xs p-3 rounded-xl border border-red-100 mb-4 font-bold">
                  {aiGenerateError}
                </div>
              )}

              <form className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      Job Title *
                    </label>
                    <input autoCapitalize="words"
                      required
                      placeholder="e.g. Senior Frontend Developer"
                      type="text"
                      value={title}
                      onChange={(e) => {
                        const val = e.target.value;
                        const capitalized = val.length > 0 ? val.charAt(0).toUpperCase() + val.slice(1) : "";
                        setTitle(capitalized);
                      }}
                      onBlur={() => setTitle(formatTitleCase(title))}
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      Company Name *
                    </label>
                    <input autoCapitalize="words"
                      required
                      type="text"
                      value={company}
                      onChange={(e) => {
                        const val = e.target.value;
                        const capitalized = val.length > 0 ? val.charAt(0).toUpperCase() + val.slice(1) : "";
                        setCompany(capitalized);
                      }}
                      onBlur={() => setCompany(formatTitleCase(company))}
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      Department
                    </label>
                    <select
                      value={dept}
                      onChange={(e) => setDept(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                    >
                      {DEPARTMENT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      Employment Type
                    </label>
                    <select
                      value={employment}
                      onChange={(e) => setEmployment(e.target.value as any)}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                    >
                      <option value="Full-time">Full-time</option>
                      <option value="Part-time">Part-time</option>
                      <option value="Contract">Contract</option>
                      <option value="Internship">Internship</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      Location
                    </label>
                    <input autoCapitalize="words"
                      type="text"
                      value={location}
                      onChange={(e) => { const v = e.target.value; setLocation(v.length > 0 ? v.charAt(0).toUpperCase() + v.slice(1) : ""); }}
                      onBlur={() => setLocation(formatTitleCase(location))}
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                </div>

                {dept === "Other" && (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5 space-y-1 animate-in fade-in duration-200">
                    <label className="block text-[10px] font-black text-amber-800 uppercase tracking-wider">
                      Specify Custom Department * <span className="text-rose-600 font-bold">(Mandatory)</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Quality Assurance, Operations, Legal, DevOps..."
                      value={customDept}
                      onChange={(e) => setCustomDept(e.target.value)}
                      className="w-full border border-amber-300 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white text-slate-800"
                    />
                  </div>
                )}

                {/* Structured Salary Range (1 LPA to 1 Cr with two boxes) */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider">
                        Salary Range (1 LPA to 1 Cr)
                      </label>
                      <p className="text-xs font-bold text-slate-600 mt-0.5">
                        Selected: <span className="text-indigo-600 font-black px-2 py-0.5 bg-indigo-50 border border-indigo-100 rounded-md inline-block">{isCustomSalary ? (customSalaryText || "Not specified") : (minSalary === maxSalary ? minSalary : `${minSalary} - ${maxSalary}`)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsCustomSalary(!isCustomSalary)}
                      className="text-[11px] font-extrabold text-indigo-600 hover:text-indigo-800 underline uppercase cursor-pointer"
                    >
                      {isCustomSalary ? "← Select 1 LPA - 1 Cr Range" : "Custom Salary Text"}
                    </button>
                  </div>

                  {!isCustomSalary ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                          Minimum Salary
                        </label>
                        <select
                          value={minSalary}
                          onChange={(e) => setMinSalary(e.target.value)}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-white text-slate-800 shadow-2xs"
                        >
                          {SALARY_OPTIONS.map((opt) => (
                            <option key={`min-${opt}`} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                          Maximum Salary
                        </label>
                        <select
                          value={maxSalary}
                          onChange={(e) => setMaxSalary(e.target.value)}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-white text-slate-800 shadow-2xs"
                        >
                          {SALARY_OPTIONS.map((opt) => (
                            <option key={`max-${opt}`} value={opt}>{opt}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <input
                        type="text"
                        placeholder="e.g. $120,000 - $145,000 or ₹50,000/month"
                        value={customSalaryText}
                        onChange={(e) => setCustomSalaryText(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-white text-slate-800"
                      />
                    </div>
                  )}
                </div>

                {/* External Career Portal Redirection Link */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] font-black text-slate-600 uppercase tracking-wider">
                      Get direct candidate response to your career portal
                    </label>
                    <span className="text-[9px] font-black text-slate-500 uppercase bg-slate-200 px-2 py-0.5 rounded-full">
                      Optional
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Leave empty to use our built-in apply form. If you add your career portal link, candidates who click <strong>Apply Now</strong> will be redirected directly to your portal.
                  </p>
                  <input
                    type="url"
                    placeholder="e.g. https://yourcompany.com/careers/apply-job-123"
                    value={externalApplyUrl}
                    onChange={(e) => setExternalApplyUrl(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-white text-slate-800"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      Experience Target
                    </label>
                    <select
                      value={normalizeExperience(experience)}
                      onChange={(e) => setExperience(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                    >
                      {EXPERIENCE_TARGET_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt === "Fresher" ? "Fresher (0 Years)" : opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                      Active Duration (Days)
                    </label>
                    <select
                      value={isCustomDuration ? "custom" : durationDays}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === "custom") {
                          setIsCustomDuration(true);
                        } else {
                          setIsCustomDuration(false);
                          setDurationDays(val);
                        }
                      }}
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                    >
                      <option value="1">1 Day (24 Hours)</option>
                      <option value="2">2 Days</option>
                      <option value="3">3 Days</option>
                      <option value="4">4 Days</option>
                      <option value="5">5 Days</option>
                      <option value="7">7 Days (1 Week)</option>
                      <option value="10">10 Days</option>
                      <option value="15">15 Days</option>
                      <option value="30">Default 1 Month (30 Days)</option>
                      <option value="custom">Custom Duration (Choose days)...</option>
                    </select>
                    {isCustomDuration && (
                      <div className="mt-2 flex items-center gap-2 animate-in fade-in duration-150">
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={customDurationDays}
                          onChange={(e) => setCustomDurationDays(e.target.value)}
                          className="w-24 border border-indigo-300 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 bg-white text-slate-800"
                          placeholder="Days"
                        />
                        <span className="text-[11px] font-bold text-slate-500">Days (1 - 90 Days)</span>
                      </div>
                    )}
                  </div>
                </div>

                
                {/* Screening Questions Toggle */}
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-black text-slate-800 uppercase tracking-tight">
                      Screening Questions
                    </label>
                    <p className="text-[10px] text-slate-500 font-bold uppercase mt-0.5">Filter candidates based on custom requirements</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEnableScreening(!enableScreening)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${enableScreening ? "bg-indigo-600" : "bg-slate-300"}`}
                  >
                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${enableScreening ? "translate-x-6" : "translate-x-1"}`} />
                  </button>
                </div>
                
                {enableScreening && (<>
                  {/* Interactive screening questions manager */}
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">
                      Required Screening Questions
                    </label>
                    <p className="text-[9px] text-slate-400 font-bold uppercase">Formulated questions applicants must satisfy</p>
                  </div>

                  <div className="space-y-1.5">
                    {screeningQuestions.map((q, qIdx) => (
                      <div key={qIdx} className="bg-white px-3 py-2 rounded-xl border border-slate-200/60">
                        {editingQIdx === qIdx ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editingQText}
                              onChange={(e) => setEditingQText(e.target.value)}
                              className="flex-1 min-w-[160px] border border-slate-300 rounded-lg px-2.5 py-1 text-xs focus:outline-none"
                            />
                            <select
                              value={editingQType}
                              onChange={(e) => setEditingQType(e.target.value as "yesno" | "custom")}
                              className="border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-700"
                            >
                              <option value="yesno">Yes / No</option>
                              <option value="custom">Custom Answer</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => {
                                if (!editingQText.trim()) return;
                                const cleanText = editingQText.replace(/\s*\[(Yes\/No|Custom Answer)\]\s*$/i, "").trim();
                                const tag = editingQType === "yesno" ? "[Yes/No]" : "[Custom Answer]";
                                const updated = screeningQuestions.map((item, idx) => idx === qIdx ? `${cleanText} ${tag}` : item);
                                setScreeningQuestions(updated);
                                setEditingQIdx(null);
                              }}
                              className="bg-emerald-800 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingQIdx(null)}
                              className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-1 rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-700 font-semibold truncate flex-1 pr-2">
                              {qIdx + 1}. {q}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  const isCustom = /\[Custom Answer\]/i.test(q);
                                  setEditingQIdx(qIdx);
                                  setEditingQText(q.replace(/\s*\[(Yes\/No|Custom Answer)\]\s*$/i, "").trim());
                                  setEditingQType(isCustom ? "custom" : "yesno");
                                }}
                                className="text-slate-400 hover:text-indigo-600 p-1 transition-colors cursor-pointer"
                                title="Edit Question"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveQuestion(qIdx)}
                                className="text-slate-400 hover:text-red-500 p-1 transition-colors cursor-pointer"
                                title="Remove Question"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input autoCapitalize="words"
                      type="text"
                      placeholder="Add custom question (e.g. Do you have experience with React?)"
                      value={newQuestion}
                      onChange={(e) => setNewQuestion(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddQuestion();
                        }
                      }}
                      className="flex-1 min-w-[180px] border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs focus:outline-none"
                    />
                    <select
                      value={newQuestionType}
                      onChange={(e) => setNewQuestionType(e.target.value as "yesno" | "custom")}
                      className="border border-slate-200 bg-white rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700 focus:outline-none"
                    >
                      <option value="yesno">Yes / No</option>
                      <option value="custom">Custom Answer</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleAddQuestion}
                      className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl px-3 py-2 flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!newQuestion.trim()) return;
                        const tag = newQuestionType === "yesno" ? "[Yes/No]" : "[Custom Answer]";
                        const formatted = newQuestion.trim().includes("[") ? newQuestion.trim() : `${newQuestion.trim()} ${tag}`;
                        handleSaveQuestionToBank(formatted);
                      }}
                      className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold text-xs rounded-xl px-3 py-2 shrink-0 cursor-pointer"
                      title="Save this question for future jobs"
                    >
                      Save Question
                    </button>
                  </div>

                  {/* Quick Preset Yes/No & Saved Questions */}
                  <div className="pt-2 border-t border-slate-200/70 space-y-2">
                    <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block">
                      Quick Add Preset Questions (Click to add)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_SCREENING_QUESTIONS.map((pq, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            if (!screeningQuestions.includes(pq)) {
                              setScreeningQuestions([...screeningQuestions, pq]);
                            }
                          }}
                          className="text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-1 rounded-lg cursor-pointer text-left"
                        >
                          + {pq}
                        </button>
                      ))}
                    </div>

                    {savedScreeningQuestions.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block">
                          My Saved Questions
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {savedScreeningQuestions.map((sq, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => {
                                if (!screeningQuestions.includes(sq)) {
                                  setScreeningQuestions([...screeningQuestions, sq]);
                                }
                              }}
                              className="text-[10px] font-bold bg-slate-800 hover:bg-slate-900 text-white px-2.5 py-1 rounded-lg cursor-pointer text-left"
                            >
                              + {sq}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                </>
                )}


                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                    Skills (Comma Separated)
                  </label>
                  <input autoCapitalize="words"
                    type="text"
                    value={skillsString}
                    onChange={(e) => setSkillsString(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                  />
                </div>

                <div className="relative">
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider">
                      Job Description
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={formatSelectionBold}
                        className="text-[10px] bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-2.5 py-1.5 rounded-lg font-bold border border-indigo-200 flex items-center gap-1 transition-colors focus:outline-none cursor-pointer"
                        title="Bold Selected Text (Ctrl+B)"
                      >
                        <strong className="font-extrabold text-sm leading-none">B</strong> Bold
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsDescriptionExpanded(true);
                          setTimeout(() => {
                            if (fullscreenDescEditorRef.current) {
                              fullscreenDescEditorRef.current.innerHTML = description;
                            }
                          }, 0);
                        }}
                        className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 px-2.5 py-1.5 rounded-lg font-bold border border-slate-200 flex items-center gap-1 transition-colors focus:outline-none cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" /> Full Screen
                      </button>
                    </div>
                  </div>

                  <div
                    ref={descEditorRef}
                    contentEditable
                    onPaste={handlePasteDescription}
                    onInput={(e) => setDescription(cleanFontStyles(e.currentTarget.innerHTML))}
                    onBlur={(e) => setDescription(cleanFontStyles(e.currentTarget.innerHTML))}
                    data-placeholder="Provide a description of the responsibilities and requirements..."
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-white text-slate-800 min-h-[160px] max-h-[360px] leading-relaxed overflow-y-auto whitespace-pre-wrap font-sans job-description-content [&_*]:!font-sans [&_*]:![font-family:inherit] empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none [&>strong]:font-extrabold [&>strong]:text-slate-950 [&>b]:font-extrabold [&>b]:text-slate-950 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">
                    Core Benefits
                  </label>
                  <input autoCapitalize="words"
                    type="text"
                    value={benefits}
                    onChange={(e) => setBenefits(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 bg-slate-50/50 text-slate-800"
                  />
                </div>
              </form>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 mt-4">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl px-4 py-2.5 transition-colors focus:outline-none"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={(e) => handleSubmit(e, "draft")}
                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-bold text-xs rounded-xl px-4 py-2.5 transition-colors focus:outline-none shadow-sm"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={(e) => handleSubmit(e, "active")}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl px-4 py-2.5 transition-colors focus:outline-none shadow-sm"
              >
                Publish Opening
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirmModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-rose-50/60">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0 shadow-xs">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-base">
                    Delete {jobsToDelete.length === 1 ? `"${jobsToDelete[0]?.title}"` : `${jobsToDelete.length} Job Openings`}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">Permanently remove position posting and applicant records</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteConfirmModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              {/* List of positions to be removed */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 max-h-36 overflow-y-auto space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">
                  Job Opening(s) Selected for Permanent Deletion ({jobsToDelete.length}):
                </span>
                {jobsToDelete.map(j => (
                  <div key={j.id} className="text-xs font-bold text-slate-800 flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-100">
                    <span className="truncate pr-2">{j.title}</span>
                    <span className="text-[10px] text-slate-500 font-semibold shrink-0">{j.dept} • {j.company}</span>
                  </div>
                ))}
              </div>

              {/* Delete Applicants Checkbox - ONLY FOR FOUNDER/ADMIN */}
              {isAdminMode ? (
                <>
                  <label className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 hover:border-slate-300 bg-slate-50/50 cursor-pointer transition-all">
                    <input
                      type="checkbox"
                      checked={deleteAssociatedApplicants}
                      onChange={(e) => setDeleteAssociatedApplicants(e.target.checked)}
                      className="mt-0.5 w-4.5 h-4.5 text-rose-600 rounded border-slate-300 focus:ring-rose-500 cursor-pointer"
                    />
                    <div className="space-y-1 flex-1">
                      <span className="text-xs font-black text-slate-900 block">
                        Delete all applicants who applied for this job as well
                      </span>
                      <p className="text-[11px] text-slate-500 font-medium leading-relaxed">
                        Check this option to also purge all candidate profiles, resumes, and ATS stage records for candidates who applied to {jobsToDelete.length === 1 ? "this position" : "these positions"}.
                      </p>
                      {(() => {
                        const jobIdsSet = new Set(jobsToDelete.map(j => j.id));
                        const jobTitlesSet = new Set(jobsToDelete.map(j => j.title.trim().toLowerCase()));
                        const matchingCandidatesCount = (candidates || []).filter(c => 
                          jobIdsSet.has(c.jobId) || (c.role && jobTitlesSet.has(c.role.trim().toLowerCase()))
                        ).length;
                        if (matchingCandidatesCount > 0) {
                          return (
                            <span className="inline-block mt-1 bg-rose-100 text-rose-800 text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border border-rose-200">
                              🔥 {matchingCandidatesCount} applicant(s) in Central Talent Pool will be permanently deleted
                            </span>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </label>

                  {/* Warning Box when Checkbox is Checked */}
                  {deleteAssociatedApplicants && (
                    <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-4 flex gap-3 text-amber-900 animate-in fade-in duration-200 shadow-xs">
                      <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-xs space-y-1">
                        <p className="font-extrabold text-amber-900 uppercase tracking-wider text-[10px]">Warning: Central Talent Pool Data Deletion</p>
                        <p className="text-amber-800 leading-relaxed font-semibold">
                          If you select this option, candidate data will be permanently deleted from the central database for all candidates who applied to this/these job position(s).
                        </p>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* RECRUITER MODE NOTICE */
                <div className="bg-indigo-50/80 border border-indigo-200/80 rounded-2xl p-4 flex gap-3 text-indigo-950 shadow-xs">
                  <AlertCircle className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-extrabold text-indigo-900 uppercase tracking-wider text-[10px]">
                      Recruiter Deletion Protection
                    </p>
                    <p className="text-indigo-800 leading-relaxed font-semibold">
                      Deleting this job position will remove the posting from the database and clear responses from your workspace. Candidate records remain safely preserved in the Founder's Central Talent Pool.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="p-6 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirmModal(false)}
                className="bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl px-4 py-2.5 border border-slate-200 transition-colors focus:outline-none cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const ids = jobsToDelete.map(j => j.id);
                  if (onDeleteJobs) {
                    onDeleteJobs(ids, isAdminMode ? deleteAssociatedApplicants : false);
                  } else {
                    onUpdateJobs(jobs.filter(j => !ids.includes(j.id)));
                  }
                  setShowDeleteConfirmModal(false);
                  setIsSelectionMode(false);
                  setSelectedJobIds([]);
                }}
                className="bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl px-5 py-2.5 transition-colors focus:outline-none shadow-sm cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Confirm & Delete Position(s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-time Confirmation Toast */}
      {feedbackMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-bold animate-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{feedbackMessage}</span>
        </div>
      )}
    </div>
  );
}
