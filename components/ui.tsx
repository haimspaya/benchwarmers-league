import { cn, registrationPhase } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-black tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "default" | "good" | "warn";
}) {
  return (
    <div className="card p-3 text-center">
      <div
        className={cn(
          "text-2xl font-black tabular-nums",
          tone === "good" && "text-pitch-400",
          tone === "warn" && "text-amber-400"
        )}
      >
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-slate-400">{label}</div>
      {hint && <div className="text-[10px] text-slate-600">{hint}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, hint }: { icon: string; title: string; hint?: string }) {
  return (
    <div className="card flex flex-col items-center gap-1 px-6 py-10 text-center">
      <span className="text-3xl">{icon}</span>
      <p className="font-semibold text-slate-300">{title}</p>
      {hint && <p className="text-sm text-slate-500">{hint}</p>}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-pitch-500" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

/**
 * `matches.status = 'open'` means the night is on - not cancelled, not
 * finished. Whether it is taking names *right now* is a different question,
 * answered by the two window timestamps, and this badge used to read the first
 * as if it were the second: a night whose list opens on Thursday wore a green
 * "הרשמה פתוחה" while the tab under it said, correctly, that it opens on
 * Thursday.
 */
export function StatusChip({
  match,
}: {
  match: {
    status: string;
    registration_opens_at?: string | null;
    registration_closes_at?: string | null;
  };
}) {
  const phase = registrationPhase({
    status: match.status,
    registration_opens_at: match.registration_opens_at ?? null,
    registration_closes_at: match.registration_closes_at ?? null,
  });

  // an open night is described by its window; anything else by its status
  const key = match.status !== "open" ? match.status : phase === "open" ? "open" : phase;

  const map: Record<string, string> = {
    before: "bg-white/10 text-slate-400",
    open: "bg-pitch-500/15 text-pitch-400",
    closed: "bg-amber-500/15 text-amber-400",
    teams: "bg-blue-500/15 text-blue-400",
    live: "bg-red-500/20 text-red-400",
    finished: "bg-white/10 text-slate-400",
    cancelled: "bg-white/5 text-slate-600",
  };
  const labels: Record<string, string> = {
    before: "טרם נפתחה",
    open: "הרשמה פתוחה",
    closed: "הרשמה סגורה",
    teams: "קבוצות חולקו",
    live: "משחק חי",
    finished: "הסתיים",
    cancelled: "בוטל",
  };
  return (
    <span className={cn("chip whitespace-nowrap", map[key] ?? "bg-white/10 text-slate-400")}>
      {key === "live" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />}
      {labels[key] ?? key}
    </span>
  );
}
