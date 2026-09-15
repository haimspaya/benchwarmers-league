export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export const HE_DAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

/**
 * Every date in the app is read on the clock of the city the league plays in -
 * not the viewer's clock, and above all not the renderer's.
 *
 * A timestamp carries no timezone of its own, so toLocale* answers in whatever
 * zone the code happens to be running in. Half of these strings are built in a
 * client component, in a browser in Israel, and half in a server component on
 * Vercel, which runs in UTC. That is how one 21:00 kick-off came out as 21:00
 * on the match screen and 18:00 in the history list.
 */
const LEAGUE_TZ = "Asia/Jerusalem";

/** "יום שלישי", on the pitch's clock. */
function leagueDay(d: Date) {
  return new Intl.DateTimeFormat("he-IL", { weekday: "long", timeZone: LEAGUE_TZ }).format(d);
}

export function formatMatchDate(iso: string) {
  const d = new Date(iso);
  const day = leagueDay(d);
  const date = d.toLocaleDateString("he-IL", {
    day: "numeric",
    month: "numeric",
    year: "numeric",
    timeZone: LEAGUE_TZ,
  });
  const time = d.toLocaleTimeString("he-IL", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: LEAGUE_TZ,
  });
  return { day, date, time, full: `${day}, ${date} בשעה ${time}` };
}

export function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("he-IL", {
    day: "numeric",
    month: "numeric",
    timeZone: LEAGUE_TZ,
  });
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

/**
 * Black or white, whichever stays readable on a team colour. The palette runs
 * from #e5e7eb to #1f2937, so neither choice is safe on its own.
 */
export function contrastText(hex: string) {
  const c = hex.replace("#", "");
  const channel = (i: number) => parseInt(c.slice(i, i + 2), 16) / 255;
  const linear = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance =
    0.2126 * linear(channel(0)) + 0.7152 * linear(channel(2)) + 0.0722 * linear(channel(4));
  return luminance > 0.4 ? "#0a0f0a" : "#ffffff";
}

/** The name shown everywhere a player is listed. The nickname stays a profile-only detail. */
export function displayName(p: { full_name: string; nickname?: string | null }) {
  return p.full_name;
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

/* ------------------------------------------------------------------ *
 * Registration window
 *
 * The league rule is: a weekday-and-hour the list opens, and a stretch of
 * time before kickoff it shuts. A match night gets the two absolute
 * moments that rule produces. All of it is computed in the browser's own
 * timezone - the phones and the pitch are in the same one, and the
 * database only ever compares the stored timestamps to now().
 * ------------------------------------------------------------------ */

export type RegistrationRule = {
  reg_open_weekday: number;
  reg_open_time: string;
  /** minutes before kickoff that the list stops taking names */
  reg_close_lead_mins: number;
};

/** Value for an `<input type="datetime-local">`, in local time. */
export function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

function atTime(day: Date, hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(day);
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return d;
}

/** Next occurrence of a weekday at a given time, never today. */
export function nextWeekday(weekday: number, hhmm: string, from = new Date()) {
  const d = atTime(from, hhmm);
  const delta = (weekday - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + delta);
  return d;
}

/** Last occurrence of a weekday at a given time, strictly before `before`. */
export function previousWeekday(weekday: number, hhmm: string, before: Date) {
  const d = atTime(before, hhmm);
  const delta = (d.getDay() - weekday + 7) % 7;
  d.setDate(d.getDate() - delta);
  if (d >= before) d.setDate(d.getDate() - 7);
  return d;
}

/** The window a match night gets from the league rule. */
export function windowForMatch(matchDate: Date, rule: RegistrationRule) {
  const closesAt = new Date(matchDate.getTime() - rule.reg_close_lead_mins * 60_000);
  const opensAt = previousWeekday(rule.reg_open_weekday, rule.reg_open_time, closesAt);
  return { opensAt, closesAt };
}

export type RegistrationPhase = "before" | "open" | "closed";

/** Where a match night stands right now: not yet taking names, taking them, or shut. */
export function registrationPhase(
  match: {
    status: string;
    registration_opens_at: string | null;
    registration_closes_at: string | null;
  },
  now: number = Date.now()
): RegistrationPhase {
  if (match.status !== "open") return "closed";
  if (match.registration_opens_at && now < new Date(match.registration_opens_at).getTime())
    return "before";
  if (match.registration_closes_at && now >= new Date(match.registration_closes_at).getTime())
    return "closed";
  return "open";
}

/** "יום חמישי, 21.8 בשעה 21:00" */
export function formatDateTime(value: string | Date) {
  const d = typeof value === "string" ? new Date(value) : value;
  const date = d.toLocaleDateString("he-IL", {
    day: "numeric",
    month: "numeric",
    timeZone: LEAGUE_TZ,
  });
  const time = d.toLocaleTimeString("he-IL", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: LEAGUE_TZ,
  });
  return `${leagueDay(d)}, ${date} בשעה ${time}`;
}
