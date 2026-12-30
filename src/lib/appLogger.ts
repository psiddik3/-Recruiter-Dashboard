export type AppLogLevel = "info" | "warn" | "error";
export type AppLogCategory = "auth" | "jobs" | "candidates" | "feedback" | "moderation" | "system";

export interface AppLogEntry {
  id: string;
  timestamp: string;
  level: AppLogLevel;
  category: AppLogCategory;
  actorName: string;
  actorRole: "founder" | "recruiter" | "candidate" | "system";
  actorId?: string;
  action: string;
  details: string;
  source: string;
}

const LOCAL_LOGS_KEY = "recruit_crm_app_logs_v1";
const MAX_LOCAL_LOGS = 200;

export function getLocalAppLogs(): AppLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearLocalAppLogs(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(LOCAL_LOGS_KEY);
  } catch {}
}

/**
 * Non-blocking structured logger for Recruit CRM.
 * Writes immediately to a local ring buffer and persists asynchronously to Firestore `app_logs`.
 * Never throws or blocks UI interactions.
 */
export function logAppEvent(input: Omit<AppLogEntry, "id" | "timestamp">): void {
  const entry: AppLogEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...input,
  };

  if (typeof window !== "undefined") {
    try {
      const existing = getLocalAppLogs();
      const updated = [entry, ...existing].slice(0, MAX_LOCAL_LOGS);
      localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("recruit_crm_app_log_added", { detail: entry }));
    } catch {}
  }

  import("./firebase")
    .then(({ appLogsDb }) => {
      appLogsDb?.writeLog(entry).catch(() => {});
    })
    .catch(() => {});
}
