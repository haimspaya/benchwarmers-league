"use client";

import { useState } from "react";
import Avatar from "@/components/Avatar";
import { EmptyState } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import { splitTeams, teamPreset, TEAM_PRESETS, type SplitMode } from "@/lib/teamSplit";
import { cn, POSITION_LABEL } from "@/lib/utils";
import { teamsMessage } from "@/lib/whatsapp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { participantsOf, slotInfo, type HubData } from "./types";

export default function TeamsTab({
  data,
  supabase,
  reload,
}: {
  data: HubData;
  supabase: SupabaseClient;
  reload: () => void;
}) {
  const me = useMe();
  const { match, teams, registrations, games } = data;
  const [mode, setMode] = useState<SplitMode>("random");
  const [numTeams, setNumTeams] = useState(2);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pool = participantsOf(registrations, match.max_players);
  const guestCount = pool.filter((p) => p.isGuest).length;

  async function generate() {
    if (pool.length < numTeams) return;

    // re-splitting drops the teams, and the games hang off them - so the
    // scores recorded so far would go with them. Make that explicit.
    if (games.length > 0) {
      const ok = window.confirm(
        `כבר נרשמו ${games.length} משחקים בערב הזה. ` +
          "חלוקה מחדש תמחק אותם ואת כל השערים שנרשמו. להמשיך?"
      );
      if (!ok) return;
    }

    setBusy(true);

    // wipe the previous split for this match night
    await supabase.from("teams").delete().eq("match_id", match.id);

    const split = splitTeams(pool, numTeams, mode);

    for (let i = 0; i < split.length; i++) {
      const preset = teamPreset(i);
      const { data: team, error } = await supabase
        .from("teams")
        .insert({ match_id: match.id, name: preset.name, color: preset.color })
        .select()
        .single();
      if (error || !team) continue;

      const members = split[i].map((p) =>
        p.isGuest
          ? { team_id: team.id, guest_reg_id: p.key }
          : { team_id: team.id, player_id: p.key }
      );
      if (members.length) await supabase.from("team_members").insert(members);
    }

    if (match.status === "open" || match.status === "closed") {
      await supabase.from("matches").update({ status: "teams" }).eq("id", match.id);
    }

    await reload();
    setBusy(false);
  }

  /**
   * A team is named for its shirt, so the colour and the name move together:
   * picking red makes it the red team. Only colours nobody else is wearing are
   * offered, so two teams can never take the pitch in the same shirt.
   */
  async function wearColour(teamId: string, preset: (typeof TEAM_PRESETS)[number]) {
    setBusy(true);
    setErr(null);
    const { error } = await supabase
      .from("teams")
      .update({ name: preset.name, color: preset.color })
      .eq("id", teamId);
    // the swatches are drawn from a list the browser fetched a moment ago, so
    // the database has the last word on who wears what
    if (error)
      setErr(
        error.code === "23505"
          ? `${preset.name} כבר נלקח על ידי קבוצה אחרת`
          : error.message
      );
    await reload();
    setBusy(false);
  }

  /** Move one squad slot to another team - works for members and guests alike. */
  async function moveSlot(slotId: string, toTeamId: string) {
    setBusy(true);
    await supabase.from("team_members").update({ team_id: toTeamId }).eq("id", slotId);
    await reload();
    setBusy(false);
  }

  /** The roster as text, ready to paste into the group chat. */
  async function copyTeamsMessage() {
    const text = teamsMessage(
      match,
      teams.map((t) => ({
        name: t.name,
        members: (t.team_members ?? []).map((slot) => ({ name: slotInfo(slot).name })),
      }))
    );
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const teamAverages = teams.map((t) => {
    const members = t.team_members ?? [];
    if (!members.length) return 0;
    return members.reduce((s, m) => s + slotInfo(m).rating, 0) / members.length;
  });
  const spread = teams.length > 1 ? Math.max(...teamAverages) - Math.min(...teamAverages) : 0;

  return (
    <div className="space-y-4">
      {me.is_admin && match.status !== "finished" && (
        <div className="card space-y-3 p-4">
          <div>
            <p className="label">שיטת חלוקה</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setMode("random")}
                className={cn(
                  "btn",
                  mode === "random"
                    ? "bg-pitch-500 text-ink-950"
                    : "border border-white/15 bg-white/5 text-slate-300"
                )}
              >
                🎲 אקראי
              </button>
              <button
                onClick={() => setMode("balanced")}
                className={cn(
                  "btn",
                  mode === "balanced"
                    ? "bg-pitch-500 text-ink-950"
                    : "border border-white/15 bg-white/5 text-slate-300"
                )}
              >
                ⚖️ מאוזן לפי דירוג
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              {mode === "random"
                ? "ערבוב מלא - כל שבוע הרכב אחר."
                : "פיזור שוערים, דראפט נחש לפי דירוג ואופטימיזציה לצמצום פער הכוחות."}
            </p>
          </div>

          <div>
            <p className="label">מספר קבוצות</p>
            <div className="grid grid-cols-4 gap-2">
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setNumTeams(n)}
                  className={cn(
                    "btn py-2",
                    numTeams === n
                      ? "bg-white/15 text-white"
                      : "border border-white/10 bg-white/5 text-slate-400"
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <button
            className="btn-primary w-full"
            onClick={generate}
            disabled={busy || pool.length < numTeams}
          >
            {busy
              ? "מחלק..."
              : teams.length
              ? "חלק מחדש"
              : `חלק ${pool.length} שחקנים ל-${numTeams} קבוצות`}
          </button>

          {teams.length > 0 && games.length > 0 && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-center text-[11px] text-red-300">
              חלוקה מחדש תמחק את {games.length} המשחקים והשערים שכבר נרשמו הערב
            </p>
          )}
          {guestCount > 0 && (
            <p className="text-center text-[11px] text-slate-500">
              כולל {guestCount} אורחים, שנכנסים לחלוקה כשחקן ממוצע
            </p>
          )}
          {pool.length < numTeams && (
            <p className="text-center text-xs text-amber-400">
              צריך לפחות {numTeams} נרשמים כדי לחלק קבוצות
            </p>
          )}
        </div>
      )}

      {teams.length === 0 ? (
        <EmptyState
          icon="👕"
          title="הקבוצות עוד לא חולקו"
          hint={me.is_admin ? "השתמש בכפתור למעלה" : "המנהל יחלק קבוצות לפני המשחק"}
        />
      ) : (
        <>
          {teams.length > 1 && (
            <p className="text-center text-xs text-slate-500">
              פער ממוצע דירוג בין הקבוצות:{" "}
              <span className={cn("font-bold", spread <= 0.4 ? "text-pitch-400" : "text-amber-400")}>
                {spread.toFixed(2)}
              </span>
            </p>
          )}

          {me.is_admin && (
            <button className="btn-ghost w-full" onClick={copyTeamsMessage}>
              {copied ? "הועתק ✓" : "📋 העתק הודעת קבוצות לוואטסאפ"}
            </button>
          )}

          <div className="space-y-3">
            {teams.map((team, idx) => {
              const members = team.team_members ?? [];
              const average = teamAverages[idx];
              return (
                <section key={team.id} className="card overflow-hidden">
                  <header
                    className="flex items-center justify-between px-4 py-2.5"
                    style={{
                      background: `${team.color}22`,
                      borderInlineStart: `4px solid ${team.color}`,
                    }}
                  >
                    <h2 className="font-black">{team.name}</h2>
                    <span className="text-xs text-slate-400">
                      {members.length} שחקנים · ממוצע {average.toFixed(1)}
                    </span>
                  </header>

                  {me.is_admin && match.status !== "finished" && (
                    <div className="flex items-center gap-1.5 border-b border-white/5 px-4 py-2">
                      <span className="ml-1 text-[11px] text-slate-500">חולצה</span>
                      {TEAM_PRESETS.map((preset) => {
                        const worn = teams.some(
                          (t) => t.id !== team.id && t.color === preset.color
                        );
                        const current = team.color === preset.color;
                        return (
                          <button
                            key={preset.color}
                            disabled={busy || worn || current}
                            onClick={() => wearColour(team.id, preset)}
                            aria-label={preset.name}
                            aria-pressed={current}
                            title={worn ? `${preset.name} - כבר תפוס` : preset.name}
                            className={cn(
                              "h-6 w-6 rounded-full transition",
                              current
                                ? "scale-110 ring-2 ring-white"
                                : "ring-1 ring-white/25 hover:scale-110",
                              worn && "cursor-not-allowed opacity-20 hover:scale-100"
                            )}
                            style={{ background: preset.color }}
                          />
                        );
                      })}
                    </div>
                  )}

                  {err && (
                    <p className="border-b border-white/5 px-4 py-2 text-center text-xs text-red-400">
                      {err}
                    </p>
                  )}
                  <ul className="divide-y divide-white/5">
                    {members.map((slot) => {
                      const info = slotInfo(slot);
                      return (
                        <li key={slot.id} className="flex items-center gap-3 px-4 py-2.5">
                          <Avatar name={info.name} url={info.avatar} size={32} ring={team.color} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">
                              {info.name}
                              {slot.player_id === me.id && (
                                <span className="text-pitch-400"> (אתה)</span>
                              )}
                              {info.isGuest && <span className="text-slate-500"> · אורח</span>}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {POSITION_LABEL[info.position]} · {info.rating.toFixed(1)}
                            </p>
                          </div>
                          {me.is_admin && teams.length > 1 && match.status !== "finished" && (
                            <select
                              className="rounded-lg border border-white/10 bg-ink-900 px-2 py-1 text-xs text-slate-300"
                              value={team.id}
                              disabled={busy}
                              onChange={(e) => moveSlot(slot.id, e.target.value)}
                            >
                              {teams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </li>
                      );
                    })}
                    {members.length === 0 && (
                      <li className="px-4 py-4 text-center text-sm text-slate-600">ריק</li>
                    )}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
