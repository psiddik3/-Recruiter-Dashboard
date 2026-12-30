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

let lastFirestoreWriteAt = 0;

/**
 * Non-blocking structured logger for Recruit CRM.
 * Writes immediately to a local ring buffer and persists throttled, non-error events
 * to Firestore only when authenticated (preventing quota exhaustion or error feedback loops).
 */
export function logAppEvent(input: Omit<AppLogEntry, "id" | "timestamp">): void {
  const detailsText = String(input.details || "");
  // Never create recursive loops from Firebase permission or quota errors
  if (/permission-denied|resource-exhausted|Quota exceeded|Missing or insufficient permissions/i.test(detailsText)) {
    return;
  }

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

  // Throttle Firestore log writes (max 1 per 5 seconds) and only write when signed in
  const now = Date.now();
  if (now - lastFirestoreWriteAt < 5000) return;
  lastFirestoreWriteAt = now;

  import("./firebase")
    .then(({ appLogsDb, auth }) => {
      if (!auth?.currentUser) return;
      appLogsDb?.writeLog(entry).catch(() => {});
    })
    .catch(() => {});
}
