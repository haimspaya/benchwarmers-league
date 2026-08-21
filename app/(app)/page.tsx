import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import MatchHub from "@/components/match/MatchHub";
import { EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: me } = await supabase
    .from("players")
    .select("is_admin")
    .eq("id", user!.id)
    .single();

  // waiting join requests, so an admin does not have to go looking for them
  let pendingCount = 0;
  if (me?.is_admin) {
    const { count } = await supabase
      .from("players")
      .select("*", { count: "exact", head: true })
      .eq("approval_status", "pending");
    pendingCount = count ?? 0;
  }

  // the nearest match night that has not been wrapped up yet
  const { data: upcoming } = await supabase
    .from("matches")
    .select("id")
    .not("status", "in", "(finished,cancelled)")
    .order("match_date", { ascending: true })
    .limit(1)
    .maybeSingle();

  const banner =
    pendingCount > 0 ? (
      <Link
        href="/admin"
        className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3"
      >
        <span className="text-xl">⏳</span>
        <span className="flex-1 text-sm font-semibold text-amber-300">
          {pendingCount === 1
            ? "בקשת הצטרפות אחת ממתינה לאישור"
            : `${pendingCount} בקשות הצטרפות ממתינות לאישור`}
        </span>
        <span className="text-sm text-amber-400">←</span>
      </Link>
    ) : null;

  if (!upcoming) {
    // fall back to the most recent finished night so the group still sees something
    const { data: last } = await supabase
      .from("matches")
      .select("id")
      .order("match_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (last)
      return (
        <>
          {banner}
          <MatchHub matchId={last.id} />
        </>
      );

    return (
      <div className="space-y-4 pt-6">
        {banner}
        <EmptyState
          icon="⚽"
          title="אין משחק מתוכנן"
          hint={me?.is_admin ? "פתח משחק חדש כדי להתחיל" : "המנהל עוד לא פתח את המשחק הבא"}
        />
        {me?.is_admin && (
          <Link href="/admin" className="btn-primary w-full">
            פתיחת משחק חדש
          </Link>
        )}
      </div>
    );
  }

  return (
    <>
      {banner}
      <MatchHub matchId={upcoming.id} />
    </>
  );
}
