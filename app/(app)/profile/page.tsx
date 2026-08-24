import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, StatCard } from "@/components/ui";
import { normalizeStats } from "@/lib/utils";
import { formatPhone } from "@/lib/phone";
import ProfileForm from "@/components/ProfileForm";
import type { PlayerStats } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: stats } = await supabase
    .from("player_stats")
    .select("*")
    .eq("player_id", user!.id)
    .maybeSingle();

  // the address on the auth record is synthetic; the number is what the player
  // signed up with and the only half of it worth showing back
  const { data: me } = await supabase
    .from("players")
    .select("phone")
    .eq("id", user!.id)
    .maybeSingle();

  const p = stats ? normalizeStats([stats as PlayerStats])[0] : null;

  return (
    <>
      <PageHeader title="הפרופיל שלי" subtitle={formatPhone(me?.phone) || undefined} />

      {p && (
        <div className="mb-5 grid grid-cols-4 gap-2">
          <StatCard label="הופעות" value={p.matches_attended} />
          <StatCard label="שערים" value={p.goals} tone="good" />
          <StatCard label="ניצחונות" value={p.wins} />
          <StatCard label="דירוג" value={Number(p.avg_rating).toFixed(1)} tone="warn" />
        </div>
      )}

      <ProfileForm />

      <div className="mt-4 space-y-2">
        {p && (
          <Link href={`/player/${p.player_id}`} className="btn-ghost w-full">
            📊 הסטטיסטיקות המלאות שלי
          </Link>
        )}
      </div>
    </>
  );
}
