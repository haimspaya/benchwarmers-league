import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import PlayersList from "@/components/PlayersList";
import { normalizeStats } from "@/lib/utils";
import type { PlayerStats } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PlayersPage() {
  const supabase = createClient();
  const { data } = await supabase.from("player_stats").select("*");
  const rows = normalizeStats((data ?? []) as PlayerStats[]);

  return (
    <>
      <PageHeader title="השחקנים" subtitle={`${rows.length} רשומים בקבוצה`} />
      <PlayersList stats={rows} />
    </>
  );
}
