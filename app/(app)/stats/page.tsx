import { createClient } from "@/lib/supabase/server";
import { PageHeader, StatCard } from "@/components/ui";
import { normalizeStats } from "@/lib/utils";
import Leaderboard from "@/components/Leaderboard";
import type { PlayerStats } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function StatsPage() {
  const supabase = createClient();

  const [{ data: stats }, { count: matchCount }] = await Promise.all([
    supabase.from("player_stats").select("*"),
    supabase
      .from("matches")
      .select("*", { count: "exact", head: true })
      .eq("status", "finished"),
  ]);

  const rows = normalizeStats((stats ?? []) as PlayerStats[]);
  const totalGoals = rows.reduce((s, p) => s + p.goals, 0);
  const activePlayers = rows.filter((p) => p.is_active).length;

  return (
    <>
      <PageHeader title="טבלאות" subtitle="מי באמת שולט בליגה" />

      <div className="mb-5 grid grid-cols-3 gap-2">
        <StatCard label="ערבי משחק" value={matchCount ?? 0} />
        <StatCard label="שערים" value={totalGoals} tone="good" />
        <StatCard label="שחקנים פעילים" value={activePlayers} />
      </div>

      <Leaderboard stats={rows} />
    </>
  );
}
