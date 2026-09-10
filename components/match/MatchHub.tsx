"use client";

import { useState } from "react";
import Link from "next/link";
import { Spinner, StatusChip } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import { cn, formatMatchDate, registrationPhase, relativeDays } from "@/lib/utils";
import { useMatchData } from "./useMatchData";
import RegistrationTab from "./RegistrationTab";
import TeamsTab from "./TeamsTab";
import LiveTab from "./LiveTab";
import RatingsTab from "./RatingsTab";

const TABS = [
  { key: "reg", label: "הרשמה", icon: "📋" },
  { key: "teams", label: "קבוצות", icon: "👕" },
  { key: "live", label: "משחק", icon: "⏱️" },
  { key: "rate", label: "דירוג", icon: "⭐" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function defaultTab(status: string): TabKey {
  if (status === "live") return "live";
  if (status === "teams") return "teams";
  if (status === "finished") return "rate";
  return "reg";
}

export default function MatchHub({ matchId, showBack }: { matchId: string; showBack?: boolean }) {
  const me = useMe();
  const { data, loading, reload, supabase } = useMatchData(matchId);
  const [tab, setTab] = useState<TabKey | null>(null);

  if (loading || !data) return <Spinner label="טוען משחק..." />;

  const { match } = data;
  const active = tab ?? defaultTab(match.status);
  const when = formatMatchDate(match.match_date);
  const goingCount = data.registrations.filter((r) => r.status === "in").length;
  // before the window opens the list is sealed for everyone but an admin,
  // so the tally would only ever read what the reader can see - hide it
  const countSealed = registrationPhase(match) === "before" && !me.is_admin;

  return (
    <div>
      <header className="mb-4">
        {showBack && (
          <Link href="/matches" className="mb-2 inline-block text-sm text-slate-500">
            ← חזרה לכל המשחקים
          </Link>
        )}
        <div className="card p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-pitch-400">{relativeDays(match.match_date)}</p>
              <h1 className="text-xl font-black leading-tight">{when.day}</h1>
              <p className="text-sm text-slate-400">
                {when.date} · {when.time}
              </p>
              {match.location && (
                <p className="mt-1 text-sm text-slate-500">📍 {match.location}</p>
              )}
            </div>
            <div className="flex flex-col items-end gap-2">
              <StatusChip match={match} />
              <span className="text-2xl font-black tabular-nums text-pitch-400">
                {countSealed ? "🔒" : goingCount}
                <span className="text-sm text-slate-600">/{match.max_players}</span>
              </span>
            </div>
          </div>

          {match.notes && (
            <p className="mt-3 rounded-xl bg-white/5 px-3 py-2 text-sm text-slate-300">
              {match.notes}
            </p>
          )}

          {me.is_admin && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(["open", "closed", "teams", "live", "finished"] as const).map((s) => (
                <button
                  key={s}
                  onClick={async () => {
                    await supabase.from("matches").update({ status: s }).eq("id", match.id);
                    reload();
                  }}
                  className={cn(
                    "chip",
                    match.status === s
                      ? "bg-pitch-500 text-ink-950"
                      : "border border-white/15 text-slate-400"
                  )}
                >
                  {
                    {
                      open: "פתח הרשמה",
                      closed: "סגור הרשמה",
                      teams: "קבוצות",
                      live: "חי",
                      finished: "סיים",
                    }[s]
                  }
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <nav className="mb-4 grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-lg py-2 text-[11px] font-semibold transition",
              active === t.key ? "bg-pitch-500 text-ink-950" : "text-slate-400"
            )}
          >
            <span className="text-base leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>

      {active === "reg" && <RegistrationTab data={data} supabase={supabase} reload={reload} />}
      {active === "teams" && <TeamsTab data={data} supabase={supabase} reload={reload} />}
      {active === "live" && <LiveTab data={data} supabase={supabase} reload={reload} />}
      {active === "rate" && <RatingsTab data={data} supabase={supabase} />}
    </div>
  );
}
