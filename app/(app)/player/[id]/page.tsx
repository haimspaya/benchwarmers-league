import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Avatar from "@/components/Avatar";
import { StatCard, EmptyState } from "@/components/ui";
import {
  cn,
  displayName,
  formatShortDate,
  normalizeStats,
  POSITION_LABEL,
  relativeDays,
} from "@/lib/utils";
import type { PlayerStats } from "@/lib/types";

export const dynamic = "force-dynamic";

type GameResult = {
  game_id: string;
  match_id: string;
  result: "win" | "draw" | "loss";
  goals_for: number;
  goals_against: number;
};

const RESULT_STYLE: Record<string, string> = {
  win: "bg-pitch-500 text-ink-950",
  draw: "bg-slate-600 text-white",
  loss: "bg-red-500/80 text-white",
};
const RESULT_LETTER: Record<string, string> = { win: "נ", draw: "ת", loss: "ה" };

export default async function PlayerPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: stats } = await supabase
    .from("player_stats")
    .select("*")
    .eq("player_id", params.id)
    .maybeSingle();

  if (!stats) notFound();
  const p = normalizeStats([stats as PlayerStats])[0];

  const [{ data: resultsRaw }, { data: goalsRaw }, { data: matchesRaw }] = await Promise.all([
    supabase.from("player_game_results").select("*").eq("player_id", params.id),
    supabase.from("goals").select("id, game_id, minute").eq("player_id", params.id),
    supabase.from("matches").select("id, match_date").order("match_date", { ascending: false }),
  ]);

  const matchDate = new Map((matchesRaw ?? []).map((m) => [m.id, m.match_date as string]));
  const results = ((resultsRaw ?? []) as GameResult[]).sort((a, b) => {
    const da = matchDate.get(a.match_id) ?? "";
    const db = matchDate.get(b.match_id) ?? "";
    return db.localeCompare(da);
  });
  const recent = results.slice(0, 12);

  const goalsPerGame = new Map<string, number>();
  for (const g of goalsRaw ?? []) {
    goalsPerGame.set(g.game_id, (goalsPerGame.get(g.game_id) ?? 0) + 1);
  }

  const goalsPerMatch =
    p.games_played > 0 ? (p.goals / p.games_played).toFixed(2) : "0.00";

  return (
    <>
      <Link href="/players" className="mb-3 inline-block text-sm text-slate-500">
        ← חזרה לשחקנים
      </Link>

      <header className="card mb-4 flex items-center gap-4 p-4">
        <Avatar name={displayName(p)} url={p.avatar_url} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-black">{displayName(p)}</h1>
          {p.nickname && <p className="truncate text-sm text-slate-500">"{p.nickname}"</p>}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className="chip bg-white/10 text-slate-300">{POSITION_LABEL[p.position]}</span>
            <span className="chip bg-blue-500/15 text-blue-400">דרגה {p.tier}</span>
            <span className="chip bg-white/10 text-slate-300">
              דירוג {Number(p.skill_rating).toFixed(1)}
            </span>
            {!p.is_active && <span className="chip bg-red-500/15 text-red-400">לא פעיל</span>}
          </div>
        </div>
      </header>

      <section className="mb-4 grid grid-cols-3 gap-2">
        <StatCard label="הופעות" value={p.matches_attended} />
        <StatCard label="אחוז הגעה" value={`${p.attendance_pct}%`} tone="good" />
        <StatCard label="משחקים" value={p.games_played} />
        <StatCard label="שערים" value={p.goals} tone="good" hint={`${goalsPerMatch} למשחק`} />
        <StatCard label="בישולים" value={p.assists} />
        <StatCard label="אחוז ניצחון" value={`${p.win_pct}%`} />
        <StatCard label="ניצחונות" value={p.wins} tone="good" />
        <StatCard label="תיקו" value={p.draws} />
        <StatCard label="הפסדים" value={p.losses} />
      </section>

      <section className="card mb-4 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-300">דירוג חברים</h2>
          <span className="text-xs text-slate-500">{p.rating_count} דירוגים</span>
        </div>
        <div className="flex items-end gap-3">
          <span className="text-4xl font-black tabular-nums text-amber-400">
            {Number(p.avg_rating).toFixed(1)}
          </span>
          <div className="flex-1">
            <div className="mb-1 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${(Number(p.avg_rating) / 10) * 100}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              🌟 {p.mvp_count} פעמים שחקן המשחק
            </p>
          </div>
        </div>
      </section>

      <section className="card p-4">
        <h2 className="mb-3 text-sm font-bold text-slate-300">הפורמה האחרונה</h2>
        {recent.length === 0 ? (
          <EmptyState icon="📈" title="עוד לא שיחק משחקים" />
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {recent.map((r) => (
                <span
                  key={r.game_id}
                  title={`${r.goals_for}-${r.goals_against}`}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg text-xs font-black",
                    RESULT_STYLE[r.result]
                  )}
                >
                  {RESULT_LETTER[r.result]}
                </span>
              ))}
            </div>
            <ul className="divide-y divide-white/5 text-sm">
              {recent.slice(0, 8).map((r) => {
                const date = matchDate.get(r.match_id);
                const scored = goalsPerGame.get(r.game_id) ?? 0;
                return (
                  <li key={r.game_id} className="flex items-center gap-3 py-2">
                    <span className="w-12 text-xs text-slate-500">
                      {date ? formatShortDate(date) : ""}
                    </span>
                    <span
                      className={cn(
                        "chip",
                        r.result === "win"
                          ? "bg-pitch-500/15 text-pitch-400"
                          : r.result === "draw"
                          ? "bg-white/10 text-slate-400"
                          : "bg-red-500/15 text-red-400"
                      )}
                    >
                      {r.goals_for} - {r.goals_against}
                    </span>
                    <span className="flex-1 text-xs text-slate-500">
                      {scored > 0 ? `⚽ ${scored}` : ""}
                    </span>
                    <Link href={`/match/${r.match_id}`} className="text-xs text-slate-600">
                      פרטים ←
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {p.last_attended && (
        <p className="mt-4 text-center text-xs text-slate-600">
          שיחק לאחרונה {relativeDays(p.last_attended)}
        </p>
      )}
    </>
  );
}
