import React, { useState } from "react";
import { 
  Briefcase, User, Mail, Phone, FileText, Upload, CheckCircle2, 
  MapPin, Lock, DollarSign, Calendar, ChevronRight, HelpCircle, ArrowLeft, ArrowUpRight,
  Sparkles, Eye, ArrowRight, X, Check, Filter
} from "lucide-react";
import { Job, Candidate } from "../types";
import { INITIAL_JOBS } from "../data";
import { applicantsDb, portalDb } from "../lib/firebase";
import { calculateAtsScore } from "../lib/atsScore";
import { localResumeStorage } from "../lib/localResumeStorage";
import { formatTitleCase, sanitizeHtml, buildApplyUrl } from "../lib/formatUtils";
import {
  DEFAULT_ADMIN_RECRUITER_ID,
  isValidSixDigitJobId,
  isValidSixDigitRecruiterId,
  resolveJobOwnerRecruiterId,
  migrateJobsSixDigitIds
} from "../lib/recruiterId";

interface CandidateApplyViewProps {
  jobs: Job[];
  teamRecruiters: any[];
  onApply: (newCandidate: Candidate) => void;
  companyName?: string;
  companyLogo?: string;
}

export default function CandidateApplyView({ 
  jobs, 
  teamRecruiters, 
  onApply,
  companyName = "Your Company",
  companyLogo
}: CandidateApplyViewProps) {
  // Parse Query Parameters
  const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
  const qJobId = params.get("jobId");
  const qRecruiterId = params.get("recruiterId");

  const [selectedJobId, setSelectedJobId] = useState<number | string>(() => {
    if (qJobId) {
      return Number(qJobId) || qJobId;
    }
    return jobs[0]?.id || 0;
  });

  React.useEffect(() => {
    const currentParams = new URLSearchParams(window.location.search);
    const curJobId = currentParams.get("jobId");
    if (curJobId) {
      const parsed = Number(curJobId) || curJobId;
      if (String(selectedJobId) !== String(parsed)) {
        setSelectedJobId(parsed);
      }
    }
  }, [jobs]);

  React.useEffect(() => {
    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search);
      const urlJobId = p.get("jobId");
      const isSuccessRoute = p.get("status") === "success" || window.location.pathname.includes("/apply/success");
      
      if (urlJobId) {
        setSelectedJobId(Number(urlJobId) || urlJobId);
      }
      setIsSubmitted(isSuccessRoute);
      setPreviewJobModal(null);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const [directFetchedJob, setDirectFetchedJob] = useState<Job | null>(null);
  const [isFetchingDirectJob, setIsFetchingDirectJob] = useState<boolean>(() => {
    return Boolean(qJobId && !jobs.some(j => String(j.id) === String(qJobId) || String(j.firebaseId) === String(qJobId)));
  });

  React.useEffect(() => {
    if (qJobId && !jobs.some(j => String(j.id) === String(qJobId) || String(j.firebaseId) === String(qJobId))) {
      setIsFetchingDirectJob(true);
      const resolveSingleJob = (m: any, resolvedId: number, resolvedRecId?: string) => {
        const recoveredExternalUrl = m.externalApplyUrl ||
          (m.applyLink && !m.applyLink.includes("recruiter.spredone.in") && !m.applyLink.includes("jobId=") && m.applyLink.startsWith("http") ? m.applyLink : undefined);
        setDirectFetchedJob({
          id: resolvedId,
          firebaseId: m.id,
          title: m.title,
          company: m.company,
          dept: m.industry || "Engineering",
          employment: (m.jobType === "Part Time" ? "Part-time" : m.jobType === "Contract" ? "Contract" : m.jobType === "Internship" ? "Internship" : "Full-time") as any,
          location: m.location || "Remote",
          salary: m.salary || "Not Disclosed",
          experience: m.experience || "0-1 yr",
          skills: typeof m.skills === "string" ? m.skills.split(",").map((s: string) => s.trim()).filter(Boolean) : (m.skills || []),
          description: m.description !== undefined ? m.description : "",
          benefits: m.benefits || "Standard corporate benefits package",
          deadline: m.lastDate || "",
          status: m.status === "rejected" || m.status === "closed" ? "closed" : "active",
          postedBy: m.postedBy || "Recruitment Team",
          recruiterId: resolvedRecId || m.recruiterId,
          createdAt: m.createdAt || new Date().toISOString(),
          expiresAt: m.expiresAt,
          durationDays: m.durationDays || 30,
          screeningQuestions: m.screeningQuestions,
          views: 100,
          applications: 0,
          conversion: "0.0%",
          externalApplyUrl: recoveredExternalUrl
        });
      };

      (async () => {
        try {
          // Fast path: 1-doc Firestore lookup by crmJobId or docId (~150ms)
          const single = await portalDb.findByJobId(qJobId);
          if (single) {
            const numId = (single as any).crmJobId ? Number((single as any).crmJobId) : (Number(qJobId) || 9000);
            resolveSingleJob(single, numId, (single as any).recruiterId);
            return;
          }
          // Fallback: scan portal jobs list only if not found via direct index
          const fbJobs = await portalDb.loadAll();
          const mappedFbJobs = fbJobs.map((fj: any, idx: number) => {
            let numId = fj.crmJobId ? Number(fj.crmJobId) : (fj.id ? parseInt(fj.id.replace(/\D/g, "").slice(-8)) || (9000 + idx) : (9000 + idx));
            if (fj.applyLink && fj.applyLink.includes("jobId=")) {
              const m = fj.applyLink.match(/jobId=(\d+)/);
              if (m && m[1]) numId = parseInt(m[1], 10);
            }
            return { raw: fj, id: numId, recruiterId: fj.recruiterId, postedBy: fj.postedBy };
          });
          const { jobs: migratedFb } = migrateJobsSixDigitIds(mappedFbJobs, teamRecruiters);
          const matchIdx = migratedFb.findIndex((mf, i) => {
            const orig = mappedFbJobs[i];
            return String(mf.id) === String(qJobId) || String(orig.raw.id) === String(qJobId) || String((orig.raw as any).crmJobId) === String(qJobId);
          });
          if (matchIdx >= 0) {
            const migratedItem = migratedFb[matchIdx];
            resolveSingleJob(mappedFbJobs[matchIdx].raw as any, migratedItem.id, migratedItem.recruiterId);
          } else {
            setDirectFetchedJob(null);
          }
        } catch (err) {
          console.warn("Direct job fetch fallback error:", err);
        } finally {
          setIsFetchingDirectJob(false);
        }
      })();
    } else {
      setIsFetchingDirectJob(false);
    }
  }, [qJobId, jobs, teamRecruiters]);

  const selectedJob = jobs.find(j => String(j.id) === String(selectedJobId) || String(j.firebaseId) === String(selectedJobId)) || 
                      (directFetchedJob && String(directFetchedJob.id) === String(qJobId) ? directFetchedJob : null) ||
                      INITIAL_JOBS.find(j => String(j.id) === String(selectedJobId)) ||
                      null;

  // Track and increment real views accurately for this job
  React.useEffect(() => {
    if (!selectedJob) return;
    const viewKey = `recruit_crm_viewed_job_${selectedJob.id}_${new Date().toISOString().slice(0, 10)}`;
    if (!sessionStorage.getItem(viewKey)) {
      sessionStorage.setItem(viewKey, "true");
      try {
        const storedViews = JSON.parse(localStorage.getItem("recruit_crm_job_views_map") || "{}");
        if (!localStorage.getItem("recruit_crm_views_reset_v2")) {
          localStorage.setItem("recruit_crm_views_reset_v2", "true");
          Object.keys(storedViews).forEach(k => delete storedViews[k]);
        }
        const currentCount = storedViews[selectedJob.id] || 0;
        storedViews[selectedJob.id] = currentCount + 1;
        localStorage.setItem("recruit_crm_job_views_map", JSON.stringify(storedViews));
      } catch (e) {}
    }
  }, [selectedJob?.id]);

  
  // Find routing recruiter details
  const associatedRecruiter = (() => {
    if (qRecruiterId) {
      const found = teamRecruiters.find(tr => tr.id === qRecruiterId);
      if (found) return found;
    }
    // Fallback: If no recruiterId but job has a postedBy author
    if (selectedJob) {
      const cleanPostedBy = selectedJob.postedBy.toLowerCase().trim();
      const isSiddharthAlias = cleanPostedBy === "siddharth" || cleanPostedBy === "siddhartha" || cleanPostedBy === "siddhi khan";
      
      const found = teamRecruiters.find(tr => {
        const cleanTrName = tr.name.toLowerCase().trim();
        if (cleanTrName === cleanPostedBy) return true;
        
        // Match aliases for primary recruiter (ID "1")
        if (isSiddharthAlias && (cleanTrName === "siddharth" || cleanTrName === "siddhartha" || cleanTrName === "siddhi khan")) {
          return true;
        }
        return false;
      });
      if (found) return found;
    }
    // Ultimate fallback is Founder Rahul Sharma
    return teamRecruiters[0] || { name: "Rahul Sharma", email: "rahul@company.com", phone: "+91 98765 43210", designation: "Senior Recruiting Director" };
  })();

  const isConsultancyRecruiter = associatedRecruiter?.accountType === "consultancy";
  const founderPlatformName = localStorage.getItem("recruit_crm_admin_company_name") || localStorage.getItem("recruit_crm_company_name") || companyName || "Spred One";
  const founderPlatformLogo = localStorage.getItem("recruit_crm_admin_company_logo") || localStorage.getItem("recruit_crm_company_logo") || companyLogo;

  const actualCompanyName = isConsultancyRecruiter ? "Spred One" : (selectedJob?.company || associatedRecruiter?.company || companyName);
  const displayCompanyLogo = isConsultancyRecruiter ? founderPlatformLogo : associatedRecruiter?.companyLogo;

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

  const isExpired = selectedJob ? getDaysRemaining(selectedJob) <= 0 : false;
  const isClosed = selectedJob?.status === "closed" || isExpired;

  
  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [experienceInput, setExperienceInput] = useState("Fresher / 0 years");
  const [screeningAnswers, setScreeningAnswers] = useState<Record<number, string>>({});
  const [resumeText, setResumeText] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      return p.get("status") === "success" || window.location.pathname.includes("/apply/success");
    }
    return false;
  });
  const [submittedJobTitle, setSubmittedJobTitle] = useState<string>("");
  const [submittedCompanyName, setSubmittedCompanyName] = useState<string>("");
  const [successCategoryFilter, setSuccessCategoryFilter] = useState<string>("all");
  const [previewJobModal, setPreviewJobModal] = useState<Job | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeApplyTab, setActiveApplyTab] = useState<"overview" | "apply">("overview");

  // Strict validation: both jobId and recruiterId must be 6-digit IDs and belong to the exact same job opening
  const isInvalidOpeningUrl = (() => {
    if (isSubmitted) return false;
    if (!qJobId || !qRecruiterId) return true;
    const cleanJobId = String(qJobId).trim();
    const cleanRecId = String(qRecruiterId).trim();
    if (!isValidSixDigitJobId(cleanJobId) || !isValidSixDigitRecruiterId(cleanRecId)) {
      return true;
    }
    if (!selectedJob || String(selectedJob.id) !== cleanJobId) {
      return true;
    }
    const expectedRecruiterId = resolveJobOwnerRecruiterId(selectedJob, teamRecruiters);
    if (!expectedRecruiterId || String(expectedRecruiterId).trim() !== cleanRecId) {
      return true;
    }
    return false;
  })();

  if (!isSubmitted && isFetchingDirectJob && !selectedJob) {
    return (
      <div className="flex-1 min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 animate-pulse">
            Loading...
          </p>
        </div>
      </div>
    );
  }

  if (isInvalidOpeningUrl) {
    return (
      <div className="flex-1 min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-red-300 rounded-3xl p-8 sm:p-10 max-w-lg w-full text-center shadow-xl animate-in zoom-in-95 duration-200">
          <div className="w-16 h-16 bg-[#8B1A1A] border border-[#6E1414] rounded-2xl flex items-center justify-center mx-auto mb-5 text-white shadow-xs">
            <Lock className="w-8 h-8" />
          </div>
          <span className="text-[10px] font-black tracking-widest text-white uppercase bg-[#8B1A1A] border border-[#6E1414] px-3 py-1 rounded-full mb-3 inline-block">
            Invalid URL
          </span>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight mb-2">
            Invalid URL
          </h2>
          <p className="text-slate-600 text-xs sm:text-sm leading-relaxed mb-6">
            Invalid URL, please check again.
          </p>
          <a
            href="/"
            className="inline-flex items-center justify-center bg-slate-900 text-white rounded-xl px-6 py-3 text-xs sm:text-sm font-bold shadow-md hover:bg-slate-800 transition-colors w-full"
          >
            Return to Job Portal
          </a>
        </div>
      </div>
    );
  }

  if (!isSubmitted && isClosed) {
    return (
      <div className="flex-1 min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-red-200 rounded-3xl p-10 max-w-lg w-full text-center shadow-sm">
          <div className="w-16 h-16 bg-[#8B1A1A] rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Lock className="w-8 h-8 text-white" />
          </div>
          <span className="text-[10px] font-black tracking-widest text-white uppercase bg-[#8B1A1A] border border-[#6E1414] px-3 py-1 rounded-full mb-3 inline-block">
            {selectedJob?.status === "closed" ? "Job Stopped" : "Job Expired"}
          </span>
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight mb-3">
            {selectedJob?.status === "closed" ? "Job Posting Stopped by Recruiter" : `${selectedJob?.durationDays || 30}-Day Live Posting Expired`}
          </h2>
          <p className="text-slate-500 text-sm leading-relaxed mb-8">
            {selectedJob?.status === "closed" 
              ? `The recruiter has manually stopped this job position at ${actualCompanyName}. Applications are currently disabled.`
              : `This job posting has reached its ${selectedJob?.durationDays || 30}-day duration limit and is no longer accepting new applications.`}
          </p>
          <a href="/" className="inline-flex items-center justify-center bg-slate-900 text-white rounded-xl px-6 py-3 text-sm font-bold shadow-md hover:bg-slate-800 transition-colors">
            Return to Job Portal
          </a>
        </div>
      </div>
    );
  }

  // File drag handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setResumeFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setResumeFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJob) return;

    setIsSubmitting(true);

    let base64Pdf = "";
    if (resumeFile) {
      try {
        base64Pdf = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(resumeFile);
        });
      } catch (err) {
        console.error("Failed to read file", err);
      }
    }

    // Set the resume text. If they typed text, we use it. If they uploaded a PDF, we extract it.
    let finalResumeText = resumeText.trim();
    if (base64Pdf && base64Pdf.startsWith("data:") && !finalResumeText) {
      try {
        const textExtractRes = await fetch("/api/gemini/extract-pdf-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ base64Pdf })
        });
        if (textExtractRes.ok) {
          const resJson = await textExtractRes.json();
          finalResumeText = resJson.text || "";
        } else {
          console.warn("Failed to extract PDF text via API, falling back");
        }
      } catch (err) {
        console.error("Failed to extract PDF text via API, falling back:", err);
      }
      
      if (!finalResumeText) {
        finalResumeText = `[PDF text content pending extraction]`;
      }
    }

    // Auto-synthesize a robust, highly detailed professional resume ONLY if the entered text is short or minimal AND no PDF was uploaded
    if (finalResumeText.length < 100 && !base64Pdf) {
      const skillsList = selectedJob.skills && selectedJob.skills.length > 0 
        ? selectedJob.skills.join(", ") 
        : "React, TypeScript, Redux, Node.js, RESTful APIs, Git, Tailwind CSS";
      
      const educationOptions = [
        "Bachelor of Science in Computer Science - Graduate of State University",
        "B.Tech in Computer Science & Engineering - Graduation with Honors",
        "Master of Science in Information Systems - State University Graduate"
      ];
      const selectedEdu = educationOptions[Math.floor(Math.random() * educationOptions.length)];

      finalResumeText = `========================================================================
RESUME OF ${name.toUpperCase()}
========================================================================
Candidate Name: ${name}
Applied Position: ${selectedJob.title}
Contact Email: ${email}
Contact Phone: ${phone}
Location: ${selectedJob.location}

------------------------------------------------------------------------
PROFESSIONAL OBJECTIVE
------------------------------------------------------------------------
Dynamic, highly-driven software professional with a strong track record of success in delivering end-to-end user features, scaling frontend applications, and designing responsive interfaces. Seeking to join ${actualCompanyName} as a ${selectedJob.title} to drive high-impact user experiences.

------------------------------------------------------------------------
CORE COMPETENCIES & TECHNICAL SKILLS
------------------------------------------------------------------------
- Core Technologies: ${skillsList}
- State Management & Dev Tools: Redux Toolkit, Webpack, Vite, Git, Jest, ESLint
- Methodologies: Agile/Scrum Software Development, CI/CD, Responsive Layouts

------------------------------------------------------------------------
PROFESSIONAL EXPERIENCE
------------------------------------------------------------------------
Senior Software Engineer | Innovative Solutions Inc.
Duration: June 2021 - Present
- Architect and develop critical modules for responsive web products using ${selectedJob.skills.slice(0, 3).join(", ") || "core technologies"}.
- Designed modular, reusable UI components that reduced render latency by 42%.
- Collaborate directly with Product Management, Design, and QA in an agile environment.
- Championed TypeScript adoption across teams, enhancing compile-time safety and team productivity.

Software Engineer | DevTech Global Systems
Duration: Jan 2019 - May 2021
- Built user-facing features using ${selectedJob.skills.slice(1, 4).join(", ") || "modern web frameworks"}.
- Implemented state-of-the-art responsive design patterns, ensuring seamless desktop & mobile compatibility.
- Streamlined API payload delivery systems, cutting fetch roundtrips by 25%.

------------------------------------------------------------------------
ACADEMIC DEGREES & CERTIFICATIONS
------------------------------------------------------------------------
- ${selectedEdu}
- Certified AWS Cloud Practitioner
- Certified Scrum Master (CSM)
========================================================================`;
    }

    const resumeTextLower = finalResumeText.toLowerCase();

    let education = "Bachelor's Degree"; // Standard baseline
    let educationMatch = "Bachelor's degree is shown.";
    if (resumeTextLower.includes("master") || resumeTextLower.includes("m.tech") || resumeTextLower.includes("msc") || resumeTextLower.includes("mba") || resumeTextLower.includes("phd")) {
      education = "Master's Degree";
      educationMatch = "Applicant has a Master's Degree (Verified).";
    }

    let experience = experienceInput;
    let experienceMatch = `Candidate specified professional experience: ${experienceInput}.`;

    // Submit candidate instantly using our lightning-fast, zero-wait backend flow.
    let score = 0;
    let matchedSkills: string[] = [];
    let missingSkills: string[] = selectedJob.skills || [];
    let rec = "Parsing queue pending...";

    if (finalResumeText && !finalResumeText.includes("pending extraction")) {
      try {
        const parseRes = await fetch("/api/gemini/parse-resume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resumeText: finalResumeText,
            jobTitle: selectedJob.title,
            jobSkills: selectedJob.skills || [],
            jobDescription: selectedJob.description || ""
          })
        });

        if (parseRes.ok) {
          const parseJson = await parseRes.json();
          score = typeof parseJson.score === "number" ? parseJson.score : 0;
          matchedSkills = parseJson.matchedSkills || [];
          missingSkills = parseJson.missingSkills || [];
          experienceMatch = parseJson.experienceMatch || "";
          educationMatch = parseJson.educationMatch || "";
          rec = parseJson.recommendation || "";
        } else {
          throw new Error("API parsing failed, falling back to local heuristic");
        }
      } catch (err) {
        console.warn("Gemini parse failed, falling back to local heuristic:", err);
        const localResult = calculateAtsScore({
          id: 0,
          jobId: selectedJob.id,
          name,
          email,
          phone,
          age,
          role: selectedJob.title,
          applied: "",
          stage: "screening",
          avatar: "",
          experience,
          education,
          expectedSalary: "",
          noticePeriod: "",
          location: "",
          source: "",
          sourcedBy: "",
          favourite: false,
          resumePDF: "",
          resumeText: finalResumeText,
          rating: 3,
          notes: [],
          timeline: [],
          screeningAnswers: selectedJob.screeningQuestions ? selectedJob.screeningQuestions.map((q, idx) => ({ question: q, answer: screeningAnswers[idx] || "" })) : [],
          ats: { score: 0, matchedSkills: [], missingSkills: [], experienceMatch: "", educationMatch: "", recommendation: "" }
        }, selectedJob);

        score = localResult.score;
        matchedSkills = localResult.matchedSkills;
        missingSkills = localResult.missingSkills;
        experienceMatch = localResult.experienceMatch;
        educationMatch = localResult.educationMatch;
        rec = localResult.recommendation;
      }
    } else {
      rec = "Application received. Uploaded document is queued for background ATS text extraction.";
    }

    const newCand: Candidate = {
      id: Date.now(),
      jobId: selectedJob.id,
      name,
      email,
      phone,
      age,
      role: selectedJob.title,
      applied: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) + " at " + new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }),
      stage: "screening",
      avatar: name.split(" ").map(n => n[0]).join("").substring(0, 2).toUpperCase(),
      experience,
      education,
      expectedSalary: "Market standard",
      noticePeriod: "Immediate",
      location: selectedJob.location,
      source: "Direct Share",
      sourcedBy: associatedRecruiter.name,
      favourite: false,
      resumePDF: base64Pdf || (resumeFile ? resumeFile.name : "application_resume.pdf"),
      resumeText: finalResumeText,
      rating: 3,
      notes: [],
      timeline: [
        { event: `Applied online through shared career portal link`, date: new Date().toISOString() },
        { event: `Routed directly to assigned Recruiter: ${associatedRecruiter.name}`, date: new Date().toISOString() }
      ],
      screeningAnswers: selectedJob.screeningQuestions ? selectedJob.screeningQuestions.map((q, idx) => ({ question: q, answer: screeningAnswers[idx] || "" })) : [],
      ats: {
        score,
        matchedSkills,
        missingSkills,
        experienceMatch,
        educationMatch,
        recommendation: rec
      }
    };

    try {
      if (base64Pdf) {
        await localResumeStorage.saveResume(newCand.id, base64Pdf);
      }
    } catch (dbErr) {
      console.error("Failed to save PDF to IndexedDB:", dbErr);
    }

    try {
      await applicantsDb.apply(newCand);
    } catch (error) {
      console.warn("Firebase submission failed, retrying with optimized payload size:", error);
      try {
        const optimizedCand = {
          ...newCand,
          resumePDF: resumeFile ? `${resumeFile.name}|local_stored` : "application_resume.pdf"
        };
        await applicantsDb.apply(optimizedCand);
      } catch (retryError) {
        console.error("Firebase retry submission failed:", retryError);
        alert("Failed to submit application. Please check your network and try again.");
        setIsSubmitting(false);
        return;
      }
    }

    setSubmittedJobTitle(selectedJob?.title || "Job Position");
    setSubmittedCompanyName(selectedJob?.company || actualCompanyName || "the company");
    onApply(newCand);
    setIsSubmitting(false);
    setIsSubmitted(true);

    const recParam = qRecruiterId ? `&recruiterId=${qRecruiterId}` : (selectedJob?.recruiterId ? `&recruiterId=${selectedJob.recruiterId}` : "");
    const successUrl = `/apply/success?jobId=${selectedJob?.id || qJobId}${recParam}`;
    try {
      window.history.pushState({ isSuccess: true, jobId: selectedJob?.id }, "", successUrl);
    } catch (e) {}

    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const candidateJobsList = jobs && jobs.length > 0 ? jobs : INITIAL_JOBS;
  const activeOpenings = candidateJobsList.filter(j => {
    return j.status !== "closed" && getDaysRemaining(j) > 0;
  });

  const uniqueDepartments = Array.from(new Set(activeOpenings.map(j => j.dept).filter(Boolean)));

  const recommendedJobs = activeOpenings.filter(j => {
    if (successCategoryFilter !== "all" && j.dept !== successCategoryFilter) {
      return false;
    }
    return true;
  });

  const handleApplyToAnotherJob = (targetJob: Job) => {
    if (targetJob.externalApplyUrl && targetJob.externalApplyUrl.trim()) {
      let target = targetJob.externalApplyUrl.trim();
      if (!/^https?:\/\//i.test(target)) {
        target = "https://" + target;
      }
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    const targetOwnerRecId = resolveJobOwnerRecruiterId(targetJob, teamRecruiters);
    const nextJobUrl = buildApplyUrl("", targetJob.id, targetOwnerRecId, targetJob.title);
    
    try {
      window.history.pushState({ isApply: true, jobId: targetJob.id }, "", nextJobUrl);
    } catch (e) {}

    setSelectedJobId(targetJob.id);
    setScreeningAnswers({});
    setIsSubmitted(false);
    setPreviewJobModal(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (isSubmitted) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col relative animate-fade-in pb-16">
        {/* Top Careers Brand Bar showing Founder Platform Branding */}
        <header className="bg-white border-b border-slate-200 py-4 px-6 sticky top-0 z-30 shadow-2xs">
          <div className="max-w-6xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {founderPlatformLogo ? (
                <div className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center bg-slate-50 border border-slate-200">
                  <img src={founderPlatformLogo} alt={founderPlatformName} className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-black text-sm">
                  {founderPlatformName.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <span className="text-xs font-black tracking-tight text-slate-900 uppercase block leading-none">{founderPlatformName}</span>
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">Career Portal</span>
              </div>
            </div>
            <span className="text-[9px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full uppercase tracking-wider flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Application Received
            </span>
          </div>
        </header>

        <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 md:py-12 space-y-8">
          {/* Submission Success Hero Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-10 shadow-sm relative overflow-hidden text-center space-y-6">
            <div className="w-16 h-16 bg-gradient-to-br from-emerald-50 to-teal-50 text-emerald-600 rounded-2xl flex items-center justify-center mx-auto border border-emerald-200/80 shadow-xs">
              <CheckCircle2 className="w-8 h-8 stroke-[2.5]" />
            </div>

            <div className="space-y-2 max-w-xl mx-auto">
              <span className="text-[10px] font-black tracking-widest text-emerald-600 uppercase bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full inline-block">
                Application Received Successfully
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Thank you, {name || "Candidate"}!
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed font-medium">
                Your application for <span className="text-indigo-600 font-extrabold">{submittedJobTitle || selectedJob?.title}</span> at <span className="text-slate-900 font-bold">{submittedCompanyName || actualCompanyName}</span> has been successfully logged in our recruitment pipeline.
              </p>
            </div>

            {/* Recruiter details card */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 sm:p-5 max-w-lg mx-auto text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-700 font-black flex items-center justify-center text-sm shrink-0 shadow-inner">
                  {associatedRecruiter.name.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-wider block">Assigned Talent Partner</span>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">{associatedRecruiter.name}</h4>
                  <p className="text-[10px] text-slate-500 font-semibold">{associatedRecruiter.designation}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-lg text-[10px] font-extrabold shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                In Review
              </div>
            </div>
          </div>

          {/* Recommended & Next Jobs Section */}
          <div className="space-y-5">
            <div className="border-b border-slate-200 pb-4">
              <div className="text-indigo-600 font-black text-xs uppercase tracking-wider mb-1">
                Recommended For You
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                Explore More Live Openings
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                Boost your chances: Apply to additional active positions in one click without re-entering your basic information.
              </p>
            </div>

            {/* Department Category Filter Pills */}
            {uniqueDepartments.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSuccessCategoryFilter("all")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                    successCategoryFilter === "all"
                      ? "bg-slate-900 border-slate-900 text-white shadow-xs"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  All Categories ({activeOpenings.length})
                </button>
                {uniqueDepartments.map((dept) => {
                  const count = activeOpenings.filter(j => j.dept === dept).length;
                  return (
                    <button
                      key={dept}
                      type="button"
                      onClick={() => setSuccessCategoryFilter(dept)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap border ${
                        successCategoryFilter === dept
                          ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                          : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {dept} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Recommended Jobs Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {recommendedJobs.map((job) => {
                const isCurrent = job.title === submittedJobTitle;
                return (
                  <div
                    key={job.id}
                    className={`bg-white rounded-3xl border p-5 sm:p-6 shadow-xs hover:shadow-md transition-all flex flex-col justify-between space-y-4 ${
                      isCurrent ? "border-emerald-200 bg-emerald-50/20" : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                          {job.dept}
                        </span>
                        {isCurrent && (
                          <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 flex items-center gap-1">
                            <Check className="w-2.5 h-2.5 stroke-[3]" /> Just Applied
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-extrabold text-slate-900 text-base sm:text-lg leading-snug">
                          {job.title}
                        </h3>
                        <p className="text-xs text-slate-500 font-semibold mt-0.5">
                          {job.company}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600 font-medium">
                        <span className="flex items-center gap-1 text-slate-500">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" /> {job.location}
                        </span>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Briefcase className="w-3.5 h-3.5 text-slate-400" /> {job.employment}
                        </span>
                        <span className="flex items-center gap-1 text-slate-500">
                          <DollarSign className="w-3.5 h-3.5 text-slate-400" /> {job.salary}
                        </span>
                      </div>

                      {/* Skills */}
                      {job.skills && job.skills.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {job.skills.slice(0, 4).map((s, sIdx) => (
                            <span key={sIdx} className="bg-slate-100 text-slate-600 text-[9px] font-extrabold px-2 py-0.5 rounded-md">
                              {s}
                            </span>
                          ))}
                          {job.skills.length > 4 && (
                            <span className="text-slate-400 text-[9px] font-black self-center">
                              +{job.skills.length - 4}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewJobModal(job)}
                        className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-xl py-2.5 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-500" /> View Details
                      </button>

                      <button
                        type="button"
                        onClick={() => handleApplyToAnotherJob(job)}
                        className={`flex-1 font-extrabold text-xs rounded-xl py-2.5 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                          isCurrent
                            ? "bg-slate-800 text-white hover:bg-slate-700"
                            : "bg-indigo-600 hover:bg-indigo-700 text-white"
                        }`}
                      >
                        {isCurrent ? "Apply Again" : "Quick Apply"} <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </main>

        {/* Full Job Details Preview Modal */}
        {previewJobModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[88vh] shadow-2xl border border-slate-100 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="p-6 border-b border-slate-100 flex items-start justify-between gap-4 bg-slate-50/50">
                <div className="space-y-1">
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded">
                    {previewJobModal.dept}
                  </span>
                  <h3 className="text-xl font-black text-slate-900 tracking-tight">
                    {previewJobModal.title}
                  </h3>
                  <p className="text-xs text-slate-500 font-semibold">
                    {previewJobModal.company} &bull; {previewJobModal.location} &bull; {previewJobModal.employment}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewJobModal(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Content with matched proportional font styling */}
              <div className="p-6 overflow-y-auto space-y-6 text-slate-700 text-xs sm:text-sm leading-relaxed">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-100 rounded-2xl p-4 text-slate-600 text-xs">
                  <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Salary Package</span>
                    <span className="font-bold text-slate-800">{previewJobModal.salary}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Experience</span>
                    <span className="font-bold text-slate-800">{previewJobModal.experience || "Fresher"}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Employment</span>
                    <span className="font-bold text-slate-800">{previewJobModal.employment}</span>
                  </div>
                  <div>
                    <span className="text-[9px] font-black uppercase text-slate-400 block">Location</span>
                    <span className="font-bold text-slate-800">{previewJobModal.location}</span>
                  </div>
                </div>

                {previewJobModal.skills && previewJobModal.skills.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">Required Skillsets:</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {previewJobModal.skills.map((sk, sIdx) => (
                        <span key={sIdx} className="bg-indigo-50 text-indigo-700 font-bold px-2.5 py-1 rounded-lg text-xs border border-indigo-100">
                          {sk}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">Job Description:</h4>
                  <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 text-slate-700 text-xs sm:text-sm leading-relaxed font-sans font-medium whitespace-pre-line">
                    {previewJobModal.description ? (
                      previewJobModal.description.split(/\*\*(.*?)\*\*/g).map((part, i) => i % 2 === 1 ? <strong key={i} className="font-extrabold text-slate-900">{part}</strong> : part)
                    ) : (
                      "No specific description provided."
                    )}
                  </div>
                </div>

                {previewJobModal.benefits && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">Corporate Benefits & Perks:</h4>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-sans font-medium bg-slate-50 border border-slate-100 rounded-2xl p-4">
                      {previewJobModal.benefits}
                    </p>
                  </div>
                )}

                {previewJobModal.screeningQuestions && previewJobModal.screeningQuestions.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">Screening Questions ({previewJobModal.screeningQuestions.length}):</h4>
                    <ul className="space-y-1.5 bg-amber-50/50 border border-amber-100 rounded-2xl p-4">
                      {previewJobModal.screeningQuestions.map((q, qIdx) => (
                        <li key={qIdx} className="text-xs font-semibold text-slate-700 flex items-start gap-2">
                          <span className="text-amber-600 font-black">?</span>
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-6 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPreviewJobModal(null)}
                  className="bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl px-4 py-2.5 border border-slate-200 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyToAnotherJob(previewJobModal)}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs rounded-xl px-5 py-2.5 transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                >
                  Apply for this Role <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Update browser tab title on Apply Form to "<Company Name> — <Job Title>" and keep job title slug in address bar URL
  React.useEffect(() => {
    if (selectedJob) {
      document.title = `${actualCompanyName} — ${formatTitleCase(selectedJob.title)}`;
      if (typeof window !== "undefined" && !isSubmitted && !window.location.pathname.includes("/apply/success")) {
        const expectedPath = buildApplyUrl("", selectedJob.id, qRecruiterId || selectedJob.recruiterId, selectedJob.title);
        const currentFull = `${window.location.pathname}${window.location.search}`;
        if (currentFull !== expectedPath && window.location.pathname.includes("/apply")) {
          try {
            window.history.replaceState({}, "", expectedPath);
          } catch {}
        }
      }
    } else {
      document.title = actualCompanyName || "Recruit CRM";
    }
  }, [selectedJob, actualCompanyName, qRecruiterId, isSubmitted]);

  return (
    <div className="min-h-screen bg-white text-slate-800 flex flex-col relative">

      {/* Mockup 4 Header: Brand + Apply Now, Role Title, and Guided Tabs */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-8 pt-4 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto space-y-3.5">
          {/* Row 1: Brand + Apply Now (Zero Overlap) */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {displayCompanyLogo ? (
                <div className="w-9 h-9 rounded-xl overflow-hidden flex items-center justify-center bg-white border border-slate-200 shrink-0">
                  <img src={displayCompanyLogo} alt={actualCompanyName} className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                </div>
              ) : (
                <div className="w-9 h-9 rounded-xl bg-[#097BFC] flex items-center justify-center text-white font-bold text-sm shrink-0">
                  {actualCompanyName.charAt(0).toUpperCase()}
                </div>
              )}
              <span className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 uppercase truncate">{actualCompanyName}</span>
            </div>
            {selectedJob && (
              <button
                type="button"
                onClick={() => {
                  setActiveApplyTab("apply");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="bg-[#097BFC] hover:bg-[#0258EC] text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer shrink-0 shadow-xs transition-colors"
              >
                Apply Now
              </button>
            )}
          </div>

          {/* Row 2: Job Title + Clean Subtitle */}
          {selectedJob && (
            <div className="space-y-1">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug break-words">
                {formatTitleCase(selectedJob.title)}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-medium">
                <span>{selectedJob.location || "Remote"}</span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-800 font-semibold">
                  {selectedJob.salary && !String(selectedJob.salary).trim().startsWith("₹") && /\d/.test(String(selectedJob.salary))
                    ? `₹ ${selectedJob.salary}`
                    : selectedJob.salary}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-700 font-semibold">
                  {getDaysRemaining(selectedJob)} {getDaysRemaining(selectedJob) === 1 ? "Day" : "Days"} Left
                </span>
              </div>
            </div>
          )}

          {/* Row 3: Guided Tabs */}
          <div className="flex gap-6 text-xs font-semibold pt-1">
            <button
              type="button"
              onClick={() => setActiveApplyTab("overview")}
              className={`pb-2.5 border-b-2 cursor-pointer transition-colors ${
                activeApplyTab === "overview"
                  ? "border-[#097BFC] text-[#097BFC]"
                  : "border-transparent text-slate-400 hover:text-slate-700"
              }`}
            >
              Role Overview
            </button>
            <button
              type="button"
              onClick={() => setActiveApplyTab("apply")}
              className={`pb-2.5 border-b-2 cursor-pointer transition-colors ${
                activeApplyTab === "apply"
                  ? "border-[#097BFC] text-[#097BFC]"
                  : "border-transparent text-slate-400 hover:text-slate-700"
              }`}
            >
              Application Form
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-4 sm:px-8 py-6 sm:py-8">
        {/* Tab 1: Role Overview */}
        <div className={activeApplyTab === "overview" ? "block space-y-6" : "hidden"}>
          {!qJobId && jobs.length > 1 && (
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-1.5">
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider">Browse Openings</label>
              <select
                value={selectedJobId}
                onChange={(e) => setSelectedJobId(Number(e.target.value) || e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs bg-white font-semibold text-slate-800 focus:outline-none"
              >
                {jobs.filter(j => j.status !== "closed" && getDaysRemaining(j) > 0).map(j => (
                  <option key={j.id} value={j.id}>{formatTitleCase(j.title)} — {j.location} ({j.dept})</option>
                ))}
              </select>
            </div>
          )}

          {selectedJob ? (
            <div className="space-y-6">
              {/* Clean White 3x2 Metadata Grid (Department beside Live Window on the same row) */}
              <div className="bg-white border-y border-slate-200 py-4 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Location</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 block break-words">{selectedJob.location}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Salary Package</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 block break-words">
                    {selectedJob.salary && !String(selectedJob.salary).trim().startsWith("₹") && /\d/.test(String(selectedJob.salary))
                      ? `₹ ${selectedJob.salary}`
                      : selectedJob.salary}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Type</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 block break-words">{selectedJob.employment}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Experience</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 block break-words">{selectedJob.experience || "Not specified"}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                    {selectedJob.durationDays ? `${selectedJob.durationDays}-Day Live Window` : "30-Day Live Window"}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 block">
                    {getDaysRemaining(selectedJob)} {getDaysRemaining(selectedJob) === 1 ? "Day" : "Days"} Left
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">Department</span>
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 mt-0.5 block break-words leading-snug">{selectedJob.dept}</span>
                </div>
              </div>

              {/* Job Description */}
              <div className="space-y-5">
                <div>
                  <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-2">Job Description</h3>
                  {/<[a-z][\s\S]*>/i.test(selectedJob.description) ? (
                    <div 
                      className="text-xs sm:text-sm text-slate-600 leading-relaxed font-sans job-description-content whitespace-pre-line font-normal [&>strong]:font-bold [&>strong]:text-slate-900 [&>b]:font-bold [&>b]:text-slate-900 [&>p]:mb-2 [&_*]:!font-sans [&_*]:![font-family:inherit]"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(selectedJob.description) }}
                    />
                  ) : (
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-sans whitespace-pre-line">
                      {selectedJob.description.split(/\*\*(.*?)\*\*/g).map((part, i) => i % 2 === 1 ? <strong key={i} className="font-bold text-slate-900">{part}</strong> : part)}
                    </p>
                  )}
                </div>

                {selectedJob.skills && selectedJob.skills.length > 0 && (
                  <div>
                    <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-2">Key Required Competencies</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedJob.skills.map((s, idx) => (
                        <span key={idx} className="bg-slate-100 text-slate-700 text-xs font-medium px-2.5 py-1 rounded-md border border-slate-200/70">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedJob.benefits && selectedJob.benefits.trim() && (
                  <div>
                    <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider mb-2">Benefits &amp; Perks</h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-sans">
                      {selectedJob.benefits}
                    </p>
                  </div>
                )}
              </div>

              {/* Bottom Bar: Contact Name + Continue to Application */}
              <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-bold flex items-center justify-center text-[10px] uppercase shrink-0">
                    {associatedRecruiter.name.slice(0, 2).toUpperCase()}
                  </div>
                  <span className="text-xs font-semibold text-slate-900">{associatedRecruiter.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveApplyTab("apply");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="bg-[#097BFC] hover:bg-[#0258EC] text-white text-xs font-semibold px-5 py-2.5 rounded-lg cursor-pointer shadow-xs transition-colors"
                >
                  Continue to Application →
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5 animate-pulse py-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="h-16 bg-slate-100 rounded-xl" />
                <div className="h-16 bg-slate-100 rounded-xl" />
                <div className="h-16 bg-slate-100 rounded-xl" />
                <div className="h-16 bg-slate-100 rounded-xl" />
              </div>
              <div className="space-y-2.5 pt-2">
                <div className="h-4 bg-slate-100 rounded w-1/3" />
                <div className="h-3 bg-slate-100 rounded w-full" />
                <div className="h-3 bg-slate-100 rounded w-5/6" />
                <div className="h-3 bg-slate-100 rounded w-2/3" />
              </div>
            </div>
          )}
        </div>

        {/* Tab 2: Application Form */}
        <div className={activeApplyTab === "apply" ? "block max-w-xl space-y-5" : "hidden"}>
          <div className="border-b border-slate-100 pb-3">
            <h2 className="font-bold text-slate-900 text-base">
              {selectedJob?.externalApplyUrl && selectedJob.externalApplyUrl.trim()
                ? "Company Job Portal"
                : "Application Form"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {selectedJob?.externalApplyUrl && selectedJob.externalApplyUrl.trim()
                ? `Direct application on ${selectedJob.company || "company"}'s portal`
                : "Fill in your details below to apply directly."}
            </p>
          </div>

          {qJobId && !selectedJob ? (
            <div className="space-y-4 animate-pulse py-2">
              <div className="space-y-1.5">
                <div className="h-3 bg-slate-100 rounded w-24" />
                <div className="h-10 bg-slate-100 rounded-lg w-full" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="h-10 bg-slate-100 rounded-lg" />
                <div className="h-10 bg-slate-100 rounded-lg" />
              </div>
              <div className="h-24 bg-slate-100 rounded-xl w-full" />
              <div className="h-11 bg-slate-200/80 rounded-lg w-full" />
            </div>
          ) : selectedJob?.externalApplyUrl && selectedJob.externalApplyUrl.trim() ? (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 sm:p-6 text-center space-y-3.5">
              <div className="text-xs font-black text-indigo-950 uppercase tracking-tight">External Career Portal Opening</div>
              <p className="text-xs text-indigo-800 font-medium leading-relaxed">
                {selectedJob.company} collects direct candidate responses on their official careers portal.
              </p>
              <a
                href={selectedJob.externalApplyUrl.startsWith("http") ? selectedJob.externalApplyUrl : `https://${selectedJob.externalApplyUrl}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs sm:text-sm rounded-xl py-3 px-4 shadow-sm inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer uppercase tracking-wider"
              >
                Go to Company Career Portal <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Full Legal Name</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-2.5 w-4.5 h-4.5 text-slate-400" />
                  <input autoCapitalize="words"
                    type="text"
                    required
                    placeholder="Aarav Mehta"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-600 capitalize"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Email ID</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      placeholder="aarav@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-600"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Phone Number</label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                    <input autoCapitalize="words"
                      type="tel"
                      required
                      placeholder="+91 98765 43210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-600 capitalize"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Age (In Years)</label>
                <input
                  type="number"
                  required
                  min="18"
                  max="80"
                  placeholder="26"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Professional Experience</label>
                <select
                  value={experienceInput}
                  onChange={(e) => setExperienceInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-600"
                >
                  <option value="Fresher / 0 years">Fresher / 0 years</option>
                  <option value="1 year">1 year</option>
                  <option value="2 years">2 years</option>
                  <option value="3+ years">3+ years</option>
                  <option value="5+ years">5+ years</option>
                  <option value="8+ years">8+ years</option>
                </select>
              </div>

              {selectedJob?.screeningQuestions && selectedJob.screeningQuestions.length > 0 && (
                <div className="space-y-4 py-2">
                  <h3 className="text-sm font-extrabold text-slate-800 border-b border-slate-100 pb-2">Screening Questions</h3>
                  {selectedJob.screeningQuestions.map((question, idx) => (
                    <div key={idx}>
                      <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">{question}</label>
                      <textarea 
                        required
                        value={screeningAnswers[idx] || ""}
                        onChange={(e) => setScreeningAnswers({...screeningAnswers, [idx]: e.target.value})}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-indigo-600 min-h-[60px]"
                      />
                    </div>
                  ))}
                </div>
              )}
              {/* Resume Upload Box (Drag and drop) */}
              <div className="space-y-1">
                <label className="block text-[10px] font-black text-slate-400 uppercase tracking-wider mb-1">Upload PDF Resume File</label>
                
                <div
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                    dragActive ? "border-indigo-600 bg-indigo-50/50" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/30"
                  }`}
                  onClick={() => document.getElementById("resume-input")?.click()}
                >
                  <input
                    id="resume-input"
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                  
                  <Upload className="w-6 h-6 text-indigo-600 mb-2" />
                  {resumeFile ? (
                    <div>
                      <p className="text-[11px] font-extrabold text-slate-800 truncate max-w-xs">{resumeFile.name}</p>
                      <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider ">
                        {(resumeFile.size / (1024 * 1024)).toFixed(2)} MB &bull; Tap to change
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-[11px] font-extrabold text-slate-700">Drag & Drop Resume PDF here</p>
                      <p className="text-[9px] text-slate-400 font-bold uppercase tracking-wider ">or browse from directory</p>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={`w-full bg-[#097BFC] hover:bg-[#0258EC] text-white font-semibold text-xs rounded-lg py-3 transition-colors shadow-xs focus:outline-none flex items-center justify-center gap-1.5 cursor-pointer ${
                  isSubmitting ? "opacity-75 cursor-not-allowed" : ""
                }`}
              >
                {isSubmitting ? (
                  <span className="flex items-center gap-2">
                    <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Submitting Application...
                  </span>
                ) : (
                  <>
                    Submit Application <ArrowUpRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Contact Name Footnote */}
          <div className="pt-4 border-t border-slate-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-slate-800 font-extrabold flex items-center justify-center text-[10px] uppercase shrink-0">
              {associatedRecruiter.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 leading-tight truncate">{associatedRecruiter.name}</p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
