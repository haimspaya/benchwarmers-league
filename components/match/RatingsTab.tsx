"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { EmptyState, Spinner } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import { cn, displayName } from "@/lib/utils";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HubData, Player } from "./types";

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default function RatingsTab({
  data,
  supabase,
}: {
  data: HubData;
  supabase: SupabaseClient;
}) {
  const me = useMe();
  const { match, registrations } = data;
  // the 1-10 rating feeds the balanced split, so it stays with the admins
  const canRate = me.is_admin;

  const [myRatings, setMyRatings] = useState<Record<string, number>>({});
  const [averages, setAverages] = useState<Record<string, { avg: number; count: number }>>({});
  const [mvpVote, setMvpVote] = useState<string | null>(null);
  const [mvpTally, setMvpTally] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const saving = useRef<Set<string>>(new Set());

  // guests have no profile, so there is nobody to attach a rating to
  const roster: Player[] = registrations
    .filter((r) => r.status === "in" && r.player_id !== me.id)
    .map((r) => r.players)
    .filter((p): p is Player => p !== null);

  const load = useCallback(async () => {
    const [ratingsRes, mvpRes] = await Promise.all([
      supabase.from("ratings").select("player_id, rater_id, rating").eq("match_id", match.id),
      supabase.from("mvp_votes").select("player_id, voter_id").eq("match_id", match.id),
    ]);

    const mine: Record<string, number> = {};
    const bucket: Record<string, number[]> = {};
    for (const r of ratingsRes.data ?? []) {
      if (r.rater_id === me.id) mine[r.player_id] = Number(r.rating);
      (bucket[r.player_id] ??= []).push(Number(r.rating));
    }
    setMyRatings(mine);
    setAverages(
      Object.fromEntries(
        Object.entries(bucket).map(([id, vals]) => [
          id,
          { avg: vals.reduce((a, b) => a + b, 0) / vals.length, count: vals.length },
        ])
      )
    );

    const tally: Record<string, number> = {};
    for (const v of mvpRes.data ?? []) {
      tally[v.player_id] = (tally[v.player_id] ?? 0) + 1;
      if (v.voter_id === me.id) setMvpVote(v.player_id);
    }
    setMvpTally(tally);
    setLoading(false);
  }, [match.id, me.id, supabase]);

  useEffect(() => {
    load();
  }, [load]);

  async function rate(playerId: string, value: number) {
    if (saving.current.has(playerId)) return;
    saving.current.add(playerId);
    setMyRatings((prev) => ({ ...prev, [playerId]: value }));

    await supabase.from("ratings").upsert(
      { match_id: match.id, rater_id: me.id, player_id: playerId, rating: value },
      { onConflict: "match_id,rater_id,player_id" }
    );

    saving.current.delete(playerId);
    load();
  }

  async function voteMvp(playerId: string) {
    setMvpVote(playerId);
    await supabase
      .from("mvp_votes")
      .upsert(
        { match_id: match.id, voter_id: me.id, player_id: playerId },
        { onConflict: "match_id,voter_id" }
      );
    load();
  }

  if (loading) return <Spinner label="טוען דירוגים..." />;

  if (roster.length === 0) {
    return <EmptyState icon="⭐" title="אין את מי לדרג" hint="צריך עוד נרשמים למשחק הזה" />;
  }

  const rated = Object.keys(myRatings).length;

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <p className="text-sm font-bold text-slate-300">דירוג ביצועים</p>
        {canRate ? (
          <>
            <p className="mt-1 text-xs text-slate-500">
              דרגת {rated} מתוך {roster.length} שחקנים. הדירוגים אנונימיים ומשוקללים לממוצע.
            </p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-pitch-500 transition-all"
                style={{ width: `${(rated / roster.length) * 100}%` }}
              />
            </div>
          </>
        ) : (
          <p className="mt-1 text-xs text-slate-500">
            הדירוג שמור למנהלי הליגה. את שחקן המשחק בוחרים כולם.
          </p>
        )}
      </div>

      <section className="card overflow-hidden">
        <header className="border-b border-white/10 px-4 py-2.5">
          <h2 className="text-sm font-bold text-slate-300">⭐ שחקן המשחק</h2>
        </header>
        <div className="grid grid-cols-2 gap-1.5 p-3">
          {roster.map((p) => (
            <button
              key={p.id}
              onClick={() => voteMvp(p.id)}
              className={cn(
                "btn justify-start px-3 py-2 text-sm",
                mvpVote === p.id
                  ? "bg-amber-500 text-ink-950"
                  : "border border-white/15 bg-white/5 text-slate-300"
              )}
            >
              <Avatar name={displayName(p)} url={p.avatar_url} size={22} />
              <span className="flex-1 truncate text-right">{displayName(p)}</span>
              {mvpTally[p.id] ? (
                <span className="text-xs font-black tabular-nums">{mvpTally[p.id]}</span>
              ) : null}
            </button>
          ))}
        </div>
      </section>

      <ul className="space-y-2">
        {roster.map((p) => {
          const mine = myRatings[p.id];
          const agg = averages[p.id];
          return (
            <li key={p.id} className="card p-3">
              <div className="mb-2 flex items-center gap-2.5">
                <Avatar name={displayName(p)} url={p.avatar_url} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{displayName(p)}</p>
                  {agg && (
                    <p className="text-[11px] text-slate-500">
                      ממוצע הקבוצה: {agg.avg.toFixed(1)} ({agg.count} מדרגים)
                    </p>
                  )}
                </div>
                {canRate &&
                  (mine ? (
                    <span className="chip bg-pitch-500/20 text-pitch-400">{mine}</span>
                  ) : (
                    <span className="chip border border-white/15 text-slate-500">לא דורג</span>
                  ))}
              </div>
              {canRate && (
                <div className="grid grid-cols-10 gap-1">
                  {SCALE.map((n) => (
                    <button
                      key={n}
                      onClick={() => rate(p.id, n)}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-bold tabular-nums transition active:scale-90",
                        mine === n
                          ? "bg-pitch-500 text-ink-950"
                          : "bg-white/5 text-slate-400 hover:bg-white/10"
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
