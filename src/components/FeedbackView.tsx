import React, { useState } from "react";
import {
  MessageSquare, Send, Paperclip, Image as ImageIcon, FileText,
  CheckCircle2, Clock, User, ExternalLink, X, Download
} from "lucide-react";

export interface FeedbackAttachment {
  name: string;
  type: string;
  dataUrl: string;
}

export interface FeedbackMessage {
  id: string;
  senderRole: "recruiter" | "admin";
  senderName: string;
  text: string;
  attachment?: FeedbackAttachment;
  createdAt: string;
}

export interface RecruiterFeedbackItem {
  id: string;
  recruiterId: string;
  recruiterName: string;
  recruiterEmail?: string;
  communityId?: string;
  subject: string;
  status: "open" | "resolved";
  createdAt: string;
  updatedAt: string;
  messages: FeedbackMessage[];
}

interface FeedbackViewProps {
  isAdminMode: boolean;
  recruiter: { id?: string; name: string; email?: string };
  teamRecruiters?: Array<{ id: string; name: string; email?: string; designation?: string }>;
  feedbacks: RecruiterFeedbackItem[];
  onSaveFeedbacks: (updated: RecruiterFeedbackItem[]) => void;
  onOpenRecruiterDetails?: (recruiterId: string) => void;
  onOpenStartupCommunities?: (communityId?: string) => void;
}

export default function FeedbackView({
  isAdminMode,
  recruiter,
  teamRecruiters = [],
  feedbacks,
  onSaveFeedbacks,
  onOpenRecruiterDetails,
  onOpenStartupCommunities,
}: FeedbackViewProps) {
  const [subject, setSubject] = useState("");
  const [messageText, setMessageText] = useState("");
  const [attachment, setAttachment] = useState<FeedbackAttachment | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyAttachment, setReplyAttachment] = useState<FeedbackAttachment | null>(null);
  const [showMessagesDrawer, setShowMessagesDrawer] = useState(false);
  const [otherTyping, setOtherTyping] = useState(false);

  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  const visibleFeedbacks = isAdminMode
    ? feedbacks
    : feedbacks
        .filter((f) => String(f.recruiterId) === String(recruiter.id || ""))
        .map((f) => ({
          ...f,
          messages: f.messages.filter((m) => nowMs - new Date(m.createdAt).getTime() < TWENTY_FOUR_HOURS_MS),
        }))
        .filter((f) => f.messages.length > 0 || nowMs - new Date(f.createdAt).getTime() < TWENTY_FOUR_HOURS_MS);

  const selectedThread = visibleFeedbacks.find((f) => f.id === selectedId) || visibleFeedbacks[0] || null;

  const typingKey = selectedThread ? `recruit_crm_fb_typing_${selectedThread.id}` : "";

  React.useEffect(() => {
    if (!typingKey) return;
    const checkTyping = () => {
      try {
        const raw = localStorage.getItem(typingKey);
        if (!raw) { setOtherTyping(false); return; }
        const parsed = JSON.parse(raw);
        const isOther = isAdminMode ? parsed.role === "recruiter" : parsed.role === "admin";
        setOtherTyping(Boolean(isOther && Date.now() - parsed.ts < 3000));
      } catch { setOtherTyping(false); }
    };
    checkTyping();
    const onStorage = (e: StorageEvent) => { if (e.key === typingKey) checkTyping(); };
    window.addEventListener("storage", onStorage);
    const iv = setInterval(checkTyping, 1000);
    return () => { window.removeEventListener("storage", onStorage); clearInterval(iv); };
  }, [typingKey, isAdminMode]);

  const notifyTyping = () => {
    if (!typingKey) return;
    try {
      localStorage.setItem(typingKey, JSON.stringify({ role: isAdminMode ? "admin" : "recruiter", ts: Date.now() }));
    } catch {}
  };

  const handleFilePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (att: FeedbackAttachment | null) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("File size must be under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setter({
        name: file.name,
        type: file.type || "application/octet-stream",
        dataUrl: String(reader.result || ""),
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || (!messageText.trim() && !attachment)) return;

    const now = new Date().toISOString();
    const newItem: RecruiterFeedbackItem = {
      id: `fb_${Date.now()}`,
      recruiterId: String(recruiter.id || ""),
      recruiterName: recruiter.name || "Recruiter",
      recruiterEmail: recruiter.email || "",
      subject: subject.trim(),
      status: "open",
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: `msg_${Date.now()}`,
          senderRole: "recruiter",
          senderName: recruiter.name || "Recruiter",
          text: messageText.trim(),
          attachment: attachment || undefined,
          createdAt: now,
        },
      ],
    };

    const updated = [newItem, ...feedbacks];
    onSaveFeedbacks(updated);
    setSubject("");
    setMessageText("");
    setAttachment(null);
    setSelectedId(newItem.id);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || (!replyText.trim() && !replyAttachment)) return;

    const now = new Date().toISOString();
    const newMsg: FeedbackMessage = {
      id: `msg_${Date.now()}`,
      senderRole: isAdminMode ? "admin" : "recruiter",
      senderName: isAdminMode ? "Founder / Admin" : recruiter.name || "Recruiter",
      text: replyText.trim(),
      attachment: replyAttachment || undefined,
      createdAt: now,
    };

    const updated = feedbacks.map((f) =>
      f.id === selectedThread.id
        ? { ...f, updatedAt: now, messages: [...f.messages, newMsg] }
        : f
    );
    onSaveFeedbacks(updated);
    setReplyText("");
    setReplyAttachment(null);
  };

  const handleToggleStatus = (id: string) => {
    const updated: RecruiterFeedbackItem[] = feedbacks.map((f) =>
      f.id === id ? { ...f, status: f.status === "open" ? ("resolved" as const) : ("open" as const) } : f
    );
    onSaveFeedbacks(updated);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-[#097BFC] shrink-0" />
            <span>{isAdminMode ? "Recruiter Feedback & Support" : "Feedback & Support"}</span>
          </h1>
          <p className="text-xs text-slate-500 font-semibold mt-0.5 leading-relaxed">
            {isAdminMode
              ? "Review recruiter issues, inspect screenshots/documents, and chat directly with recruiters."
              : "Share feedback, report issues with screenshots or documents, and chat with the Founder Admin."}
          </p>
        </div>
        {isAdminMode && (
          <button
            type="button"
            onClick={() => setShowMessagesDrawer((prev) => !prev)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap self-start md:self-auto ${
              showMessagesDrawer
                ? "bg-[#097BFC] text-white shadow-sm"
                : "bg-slate-900 hover:bg-slate-800 text-white"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            {showMessagesDrawer ? "Hide Messages" : "Messages"}
          </button>
        )}
      </div>

      {/* Toggleable Direct Recruiter Messages Picker (Founder Admin) */}
      {isAdminMode && showMessagesDrawer && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
              Select Recruiter to Message ({teamRecruiters.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowMessagesDrawer(false)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto">
            {teamRecruiters.map((tr) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => {
                  const existing = feedbacks.find((f) => String(f.recruiterId) === String(tr.id));
                  if (existing) {
                    setSelectedId(existing.id);
                  } else {
                    const now = new Date().toISOString();
                    const newThread: RecruiterFeedbackItem = {
                      id: `fb_${Date.now()}`,
                      recruiterId: String(tr.id),
                      recruiterName: tr.name,
                      recruiterEmail: tr.email || "",
                      subject: `Direct Message — ${tr.name}`,
                      status: "open",
                      createdAt: now,
                      updatedAt: now,
                      messages: [],
                    };
                    onSaveFeedbacks([newThread, ...feedbacks]);
                    setSelectedId(newThread.id);
                  }
                  setShowMessagesDrawer(false);
                }}
                className="text-left p-3 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 transition-colors cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-extrabold text-xs text-slate-900 truncate">{tr.name}</div>
                  <div className="text-[10px] text-slate-500 font-semibold truncate">{tr.designation || "Recruiter"}</div>
                </div>
                <span className="text-[9px] font-black bg-slate-800 text-white px-2 py-0.5 rounded-sm shrink-0">
                  #{tr.id}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* New Feedback Form (Recruiters only) */}
      {!isAdminMode && (
        <form onSubmit={handleSubmitNew} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-extrabold text-slate-900">Submit New Feedback</h2>
          <div className="grid grid-cols-1 gap-3">
            <input
              type="text"
              required
              placeholder="Subject / Issue Title"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <textarea
              rows={3}
              placeholder="Describe your feedback or issue..."
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <label className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 cursor-pointer flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5" /> Attach Screenshot / File
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.txt"
                  className="hidden"
                  onChange={(e) => handleFilePick(e, setAttachment)}
                />
              </label>
              {attachment && (
                <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                  {attachment.type.startsWith("image/") ? <ImageIcon className="w-3 h-3" /> : <FileText className="w-3 h-3" />}
                  {attachment.name}
                  <button type="button" onClick={() => setAttachment(null)} className="text-slate-500 hover:text-red-700">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Send className="w-3.5 h-3.5" /> Send Feedback
            </button>
          </div>
        </form>
      )}

      {/* Feedback List & Chat Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-3.5 border-b border-slate-100 bg-slate-50 text-xs font-extrabold text-slate-700 uppercase tracking-wider">
            {isAdminMode ? `All Feedback (${visibleFeedbacks.length})` : `My Feedback (${visibleFeedbacks.length})`}
          </div>
          {visibleFeedbacks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 font-semibold">
              No feedback threads yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
              {visibleFeedbacks.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                    selectedThread?.id === item.id ? "bg-indigo-50/60 border-l-4 border-l-indigo-600" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-xs text-slate-900 truncate">{item.subject}</span>
                    <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-sm shrink-0 ${
                      item.status === "open" ? "bg-amber-600 text-white" : "bg-emerald-800 text-white"
                    }`}>
                      {item.status}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-500 font-semibold">
                    <span>{item.recruiterName} · ID: #{item.recruiterId}</span>
                    <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col min-h-[420px]">
          {!selectedThread ? (
            <div className="flex-1 flex items-center justify-center p-10 text-xs text-slate-400 font-semibold">
              Select a feedback thread to view details and chat.
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">{selectedThread.subject}</h3>
                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-600 font-semibold">
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-indigo-600" />
                      {selectedThread.recruiterName}
                    </span>
                    <span className="bg-slate-800 text-white text-[9px] font-black px-2 py-0.5 rounded-sm">
                      ID: #{selectedThread.recruiterId}
                    </span>
                    {isAdminMode && onOpenRecruiterDetails && !selectedThread.communityId && (
                      <button
                        type="button"
                        onClick={() => onOpenRecruiterDetails(selectedThread.recruiterId)}
                        className="text-indigo-700 hover:text-indigo-900 font-extrabold text-[11px] flex items-center gap-1 underline cursor-pointer"
                      >
                        Open Recruiter Details <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                    {isAdminMode && onOpenStartupCommunities && selectedThread.communityId && (
                      <button
                        type="button"
                        onClick={() => onOpenStartupCommunities(selectedThread.communityId)}
                        className="text-indigo-700 hover:text-indigo-900 font-extrabold text-[11px] flex items-center gap-1 underline cursor-pointer"
                      >
                        Open Startup Communities <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                {isAdminMode && (
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(selectedThread.id)}
                    className={`text-[10px] font-black uppercase px-3 py-1.5 rounded-lg cursor-pointer flex items-center gap-1 ${
                      selectedThread.status === "open"
                        ? "bg-emerald-800 hover:bg-emerald-900 text-white"
                        : "bg-amber-600 hover:bg-amber-700 text-white"
                    }`}
                  >
                    {selectedThread.status === "open" ? (
                      <><CheckCircle2 className="w-3.5 h-3.5" /> Mark Resolved</>
                    ) : (
                      <><Clock className="w-3.5 h-3.5" /> Reopen</>
                    )}
                  </button>
                )}
              </div>

              <div className="flex-1 p-4 space-y-3 max-h-[360px] overflow-y-auto bg-slate-50/30">
                {selectedThread.messages.map((msg) => {
                  const isMine = (isAdminMode && msg.senderRole === "admin") || (!isAdminMode && msg.senderRole === "recruiter");
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}>
                      <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs ${
                        isMine ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-800"
                      }`}>
                        <div className={`text-[10px] font-extrabold mb-1 ${isMine ? "text-indigo-100" : "text-slate-500"}`}>
                          {msg.senderName} · {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                        {msg.text && <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>}
                        {msg.attachment && (
                          <div className="mt-2">
                            {msg.attachment.type.startsWith("image/") ? (
                              <a href={msg.attachment.dataUrl} target="_blank" rel="noreferrer" className="block">
                                <img
                                  src={msg.attachment.dataUrl}
                                  alt={msg.attachment.name}
                                  className="max-h-48 rounded-lg border border-black/10 object-contain bg-white"
                                />
                              </a>
                            ) : (
                              <a
                                href={msg.attachment.dataUrl}
                                download={msg.attachment.name}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                                  isMine ? "bg-indigo-700 text-white" : "bg-slate-100 text-slate-800"
                                }`}
                              >
                                <Download className="w-3.5 h-3.5" /> {msg.attachment.name}
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                {otherTyping && (
                  <div className="flex items-start">
                    <div className="bg-white border border-slate-200 text-slate-600 rounded-2xl px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 shadow-2xs">
                      <span>{isAdminMode ? selectedThread.recruiterName : "Founder / Admin"} is typing</span>
                      <span className="flex gap-0.5">
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:150ms]" />
                        <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:300ms]" />
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleSendReply} className="p-3 border-t border-slate-100 bg-white flex flex-wrap items-center gap-2">
                <label className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer" title="Attach image or file">
                  <Paperclip className="w-4 h-4" />
                  <input
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.txt"
                    className="hidden"
                    onChange={(e) => handleFilePick(e, setReplyAttachment)}
                  />
                </label>
                <input
                  type="text"
                  placeholder="Write a message..."
                  value={replyText}
                  onChange={(e) => { setReplyText(e.target.value); notifyTyping(); }}
                  className="flex-1 min-w-[160px] border border-slate-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                {replyAttachment && (
                  <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-1 rounded-lg flex items-center gap-1">
                    {replyAttachment.name}
                    <button type="button" onClick={() => setReplyAttachment(null)}><X className="w-3 h-3" /></button>
                  </span>
                )}
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
