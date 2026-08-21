"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import { EmptyState } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import { createClient } from "@/lib/supabase/client";
import { cn, displayName, heCount, POSITION_LABEL, relativeDays } from "@/lib/utils";
import type { PlayerStats } from "@/lib/types";

const STALE_DAYS = 30;

/** Someone who signed up but has stopped turning up - the seat could go to a new player. */
export function isDormant(p: PlayerStats) {
  if (!p.is_active) return true;
  if (p.total_matches_since_joining < 3) return false;
  const staleGap =
    !p.last_attended ||
    (Date.now() - new Date(p.last_attended).getTime()) / 86_400_000 > STALE_DAYS;
  return staleGap || p.attendance_pct < 30;
}

const FILTERS = [
  { key: "all", label: "כולם" },
  { key: "active", label: "פעילים" },
  { key: "dormant", label: "נעלמו" },
] as const;

export default function PlayersList({ stats }: { stats: PlayerStats[] }) {
  const me = useMe();
  const supabase = createClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});

  const rows = useMemo(() => {
    const q = query.trim();
    return stats
      .map((p) => ({ ...p, is_active: overrides[p.player_id] ?? p.is_active }))
      .filter((p) => (q ? displayName(p).includes(q) || p.full_name.includes(q) : true))
      .filter((p) => {
        if (filter === "active") return p.is_active && !isDormant(p);
        if (filter === "dormant") return isDormant(p);
        return true;
      })
      .sort((a, b) => b.matches_attended - a.matches_attended);
  }, [stats, query, filter, overrides]);

  const dormantCount = stats.filter(isDormant).length;

  async function toggleActive(playerId: string, next: boolean) {
    setOverrides((prev) => ({ ...prev, [playerId]: next }));
    await supabase.from("players").update({ is_active: next }).eq("id", playerId);
  }

  return (
    <div className="space-y-4">
      <input
        className="field"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="חיפוש שחקן..."
      />

      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "rounded-lg py-2 text-sm font-semibold transition",
              filter === f.key ? "bg-pitch-500 text-ink-950" : "text-slate-400"
            )}
          >
            {f.label}
            {f.key === "dormant" && dormantCount > 0 && (
              <span className="ms-1 text-xs opacity-70">({dormantCount})</span>
            )}
          </button>
        ))}
      </div>

      {filter === "dormant" && (
        <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          שחקנים שלא הגיעו מעל {STALE_DAYS} יום או שאחוז ההגעה שלהם מתחת ל-30%.
          {me.is_admin && " אפשר להשבית אותם כדי לפנות מקום לשחקנים חדשים."}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState icon="👥" title="לא נמצאו שחקנים" />
      ) : (
        <ul className="card divide-y divide-white/5 overflow-hidden">
          {rows.map((p) => (
            <li key={p.player_id} className="flex items-center gap-3 px-4 py-3">
              <Link href={`/player/${p.player_id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={displayName(p)} url={p.avatar_url} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {displayName(p)}
                    {p.player_id === me.id && <span className="text-pitch-400"> (אתה)</span>}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {POSITION_LABEL[p.position]} · {heCount(p.matches_attended, "הופעה אחת", "הופעות")} ·{" "}
                    {heCount(p.goals, "שער אחד", "שערים")}
                  </p>
                  <p className="truncate text-[11px] text-slate-600">
                    {p.last_attended ? `שיחק ${relativeDays(p.last_attended)}` : "עוד לא שיחק"}
                  </p>
                </div>
                <span
                  className={cn(
                    "chip",
                    p.attendance_pct >= 60
                      ? "bg-pitch-500/15 text-pitch-400"
                      : p.attendance_pct >= 30
                      ? "bg-amber-500/15 text-amber-400"
                      : "bg-white/10 text-slate-500"
                  )}
                >
                  {p.attendance_pct}%
                </span>
              </Link>

              {me.is_admin && p.player_id !== me.id && (
                <button
                  onClick={() => toggleActive(p.player_id, !p.is_active)}
                  className={cn(
                    "chip shrink-0",
                    p.is_active
                      ? "border border-white/15 text-slate-500"
                      : "bg-red-500/15 text-red-400"
                  )}
                >
                  {p.is_active ? "השבת" : "מושבת"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
