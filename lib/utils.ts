export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

const HE_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

export function formatMatchDate(iso: string) {
  const d = new Date(iso);
  const day = HE_DAYS[d.getDay()];
  const date = d.toLocaleDateString("he-IL", { day: "numeric", month: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" });
  return { day: `יום ${day}`, date, time, full: `יום ${day}, ${date} בשעה ${time}` };
}

export function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("he-IL", { day: "numeric", month: "numeric" });
}

export function relativeDays(iso: string) {
  const diff = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (diff === 0) return "היום";
  if (diff === 1) return "מחר";
  if (diff === -1) return "אתמול";
  if (diff > 0) return `בעוד ${diff} ימים`;
  return `לפני ${Math.abs(diff)} ימים`;
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function displayName(p: { full_name: string; nickname?: string | null }) {
  return p.nickname?.trim() || p.full_name;
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "");
}

export const POSITION_LABEL: Record<string, string> = {
  GK: "שוער",
  DEF: "הגנה",
  MID: "קישור",
  ATT: "התקפה",
};

export const MATCH_STATUS_LABEL: Record<string, string> = {
  open: "הרשמה פתוחה",
  closed: "הרשמה סגורה",
  teams: "קבוצות חולקו",
  live: "משחק חי",
  finished: "הסתיים",
  cancelled: "בוטל",
};

/** Hebrew reads badly with a bare "1" before a plural noun. */
export function heCount(n: number, one: string, many: string) {
  return n === 1 ? one : `${n} ${many}`;
}

/**
 * Postgres returns `numeric` columns as strings over PostgREST, so percentages
 * and ratings arrive as "100" / "9.0". Coerce them once at the boundary.
 */
export function normalizeStats<T extends Record<string, unknown>>(rows: T[]): T[] {
  const numericKeys = [
    "attendance_pct",
    "win_pct",
    "avg_rating",
    "skill_rating",
  ] as const;
  return rows.map((row) => {
    const copy: Record<string, unknown> = { ...row };
    for (const key of numericKeys) {
      if (copy[key] != null) copy[key] = Number(copy[key]);
    }
    return copy as T;
  });
}
