import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import DeleteMatchButton from "@/components/DeleteMatchButton";
import { PageHeader, EmptyState, StatusChip } from "@/components/ui";
import { formatMatchDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  match_date: string;
  location: string | null;
  status: string;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  registered: number;
  attended: number;
  games_played: number;
  winner_team: string | null;
  winner_color: string | null;
};

export default async function MatchesPage() {
  const supabase = createClient();
  const { data } = await supabase
    .from("match_summary")
    .select("*")
    .order("match_date", { ascending: false })
    .limit(60);

  const rows = (data ?? []) as Row[];

  return (
    <>
      <PageHeader title="היסטוריית משחקים" subtitle={`${rows.length} ערבי משחק`} />

      {rows.length === 0 ? (
        <EmptyState icon="🗓️" title="עוד אין משחקים" hint="המשחק הראשון עוד לפניכם" />
      ) : (
        <ul className="space-y-2">
          {rows.map((m) => {
            const when = formatMatchDate(m.match_date);
            return (
              <li key={m.id} className="card overflow-hidden">
                <Link href={`/match/${m.id}`} className="block p-4 transition hover:bg-white/[0.07]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold">
                        {when.day} · {when.date}
                      </p>
                      <p className="text-xs text-slate-500">
                        {when.time}
                        {m.location ? ` · ${m.location}` : ""}
                      </p>
                      {m.winner_team && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-sm">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ background: m.winner_color ?? "#22c55e" }}
                          />
                          <span className="font-semibold">🏆 {m.winner_team}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <StatusChip match={m} />
                      <span className="text-xs text-slate-500">
                        {m.attended || m.registered} שחקנים
                        {m.games_played > 0 ? ` · ${m.games_played} משחקים` : ""}
                      </span>
                    </div>
                  </div>
                </Link>

                {/* renders nothing for anyone but an admin */}
                <DeleteMatchButton
                  matchId={m.id}
                  label={`ערב ${when.day}, ${when.date}`}
                  registered={m.registered}
                  gamesPlayed={m.games_played}
                />
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
