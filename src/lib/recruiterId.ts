export const DEFAULT_PRIMARY_RECRUITER_ID = "847291";
export const DEFAULT_ADMIN_RECRUITER_ID = "900001";

export const isValidSixDigitRecruiterId = (id?: string | number | null): boolean => {
  return Boolean(id !== undefined && id !== null && /^\d{6}$/.test(String(id).trim()));
};

export const isValidSixDigitJobId = (id?: string | number | null): boolean => {
  return Boolean(id !== undefined && id !== null && /^\d{6}$/.test(String(id).trim()));
};

export const generateUniqueRecruiterId = (existingIds: Iterable<string | number> = []): string => {
  const used = new Set<string>([DEFAULT_ADMIN_RECRUITER_ID]);
  for (const id of existingIds) {
    if (id !== undefined && id !== null) used.add(String(id).trim());
  }
  let candidate: string;
  do {
    candidate = String(Math.floor(100000 + Math.random() * 900000));
  } while (used.has(candidate));
  return candidate;
};

export const generateUniqueSixDigitJobId = (existingIds: Iterable<number | string> = []): number => {
  const used = new Set<string>();
  for (const id of existingIds) {
    if (id !== undefined && id !== null) used.add(String(id).trim());
  }
  let candidate: number;
  do {
    candidate = Math.floor(100000 + Math.random() * 900000);
  } while (used.has(String(candidate)));
  return candidate;
};

export const migrateTeamRecruiters = <T extends { id: string }>(
  recruiters: T[]
): { recruiters: T[]; changed: boolean; idMap: Record<string, string> } => {
  if (!Array.isArray(recruiters)) {
    return { recruiters: [], changed: false, idMap: {} };
  }

  const usedIds = new Set<string>([DEFAULT_ADMIN_RECRUITER_ID]);
  const idMap: Record<string, string> = {};
  let changed = false;

  for (const r of recruiters) {
    const rawId = r?.id ? String(r.id).trim() : "";
    if (isValidSixDigitRecruiterId(rawId) && !usedIds.has(rawId)) {
      usedIds.add(rawId);
    }
  }

  const seenAfter = new Set<string>();
  const migrated = recruiters.map((r) => {
    const rawId = r?.id ? String(r.id).trim() : "";
    if (isValidSixDigitRecruiterId(rawId) && rawId !== DEFAULT_ADMIN_RECRUITER_ID && !seenAfter.has(rawId)) {
      seenAfter.add(rawId);
      return r;
    }

    const newId = generateUniqueRecruiterId(usedIds);
    usedIds.add(newId);
    seenAfter.add(newId);
    if (rawId) {
      idMap[rawId] = newId;
    }
    changed = true;
    return { ...r, id: newId };
  });

  return { recruiters: migrated, changed, idMap };
};

export const resolveJobOwnerRecruiterId = (
  job: { recruiterId?: string | null; postedBy?: string | null },
  recruiters: Array<{ id: string; name?: string; email?: string }> = []
): string => {
  const rawRecId = job?.recruiterId ? String(job.recruiterId).trim() : "";
  if (isValidSixDigitRecruiterId(rawRecId)) {
    if (rawRecId === DEFAULT_ADMIN_RECRUITER_ID) return rawRecId;
    if (recruiters.length === 0 || recruiters.some((r) => String(r.id).trim() === rawRecId)) {
      return rawRecId;
    }
  }

  const cleanAuthor = (job?.postedBy || "").trim().toLowerCase();
  if (cleanAuthor) {
    if (cleanAuthor === "system admin" || cleanAuthor === "admin" || cleanAuthor === "founder") {
      return DEFAULT_ADMIN_RECRUITER_ID;
    }
    const isSiddharthAlias =
      cleanAuthor === "siddharth" || cleanAuthor === "siddhartha" || cleanAuthor === "siddhi khan";

    const matched = recruiters.find((r) => {
      const rName = (r.name || "").trim().toLowerCase();
      const rEmail = (r.email || "").trim().toLowerCase();
      if (rName && (rName === cleanAuthor || rName.startsWith(cleanAuthor) || cleanAuthor.startsWith(rName))) {
        return true;
      }
      if (rEmail && rEmail === cleanAuthor) return true;
      if (isSiddharthAlias && (rName === "siddharth" || rName === "siddhartha" || rName === "siddhi khan")) {
        return true;
      }
      return false;
    });

    if (matched && isValidSixDigitRecruiterId(matched.id)) {
      return String(matched.id).trim();
    }
  }

  if (recruiters.length > 0 && isValidSixDigitRecruiterId(recruiters[0].id)) {
    return String(recruiters[0].id).trim();
  }

  return DEFAULT_PRIMARY_RECRUITER_ID;
};

// Deterministic 6-digit mapping for non-6-digit legacy job IDs so repeated loads map the same job to the same 6-digit ID
const deterministicSixDigitFromLegacy = (legacyId: number | string, usedIds: Set<string>): number => {
  const str = String(legacyId);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  let candidate = 100000 + (hash % 900000);
  while (usedIds.has(String(candidate))) {
    candidate = 100000 + ((candidate - 100000 + 1) % 900000);
  }
  return candidate;
};

export const migrateJobsSixDigitIds = <T extends { id: number; recruiterId?: string; postedBy?: string }>(
  jobs: T[],
  recruiters: Array<{ id: string; name?: string; email?: string }> = []
): { jobs: T[]; changed: boolean; jobIdMap: Record<string, number> } => {
  if (!Array.isArray(jobs)) {
    return { jobs: [], changed: false, jobIdMap: {} };
  }

  const usedJobIds = new Set<string>();
  const jobIdMap: Record<string, number> = {};
  let changed = false;

  for (const j of jobs) {
    if (isValidSixDigitJobId(j?.id) && !usedJobIds.has(String(j.id))) {
      usedJobIds.add(String(j.id));
    }
  }

  const seenAfter = new Set<string>();
  const migrated = jobs.map((j) => {
    let nextId = Number(j.id);
    if (!isValidSixDigitJobId(nextId) || seenAfter.has(String(nextId))) {
      const generated = deterministicSixDigitFromLegacy(j.id ?? Math.random(), usedJobIds);
      if (j.id !== undefined && j.id !== null) {
        jobIdMap[String(j.id)] = generated;
      }
      nextId = generated;
      changed = true;
    }
    usedJobIds.add(String(nextId));
    seenAfter.add(String(nextId));

    const resolvedRecId = resolveJobOwnerRecruiterId(j, recruiters);
    const currentRecId = j.recruiterId ? String(j.recruiterId).trim() : "";
    const recChanged = currentRecId !== resolvedRecId;
    if (recChanged) {
      changed = true;
    }

    if (nextId !== j.id || recChanged) {
      return {
        ...j,
        id: nextId,
        recruiterId: resolvedRecId
      };
    }
    return j;
  });

  return { jobs: migrated, changed, jobIdMap };
};
