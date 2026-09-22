"use client";

import { useState } from "react";
import Avatar from "@/components/Avatar";
import { EmptyState } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import {
  splitTeams,
  teamPreset,
  TEAM_PRESETS,
  type SplitInput,
  type SplitMode,
} from "@/lib/teamSplit";
import { cn, POSITION_LABEL, registrationPhase } from "@/lib/utils";
import { teamsMessage } from "@/lib/whatsapp";
import type { SupabaseClient } from "@supabase/supabase-js";
import { participantsOf, slotInfo, type HubData, type SquadSlot } from "./types";

/** A squad slot for one person, whether they are a member or a guest. */
function slotFor(
  teamId: string,
  p: SplitInput
): { team_id: string; player_id?: string; guest_reg_id?: string } {
  return p.isGuest
    ? { team_id: teamId, guest_reg_id: p.key }
    : { team_id: teamId, player_id: p.key };
}

/**
 * The same key `participantsOf` gives the person in a slot. The database
 * insists a slot holds exactly one of the two; the slot's own id is only
 * there for the type checker, and never matches anyone on the list.
 */
const keyOf = (slot: SquadSlot) => slot.player_id ?? slot.guest_reg_id ?? slot.id;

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

  // The list keeps moving after the split: people drop out, the waitlist
  // moves up, an admin adds a name. The split does not follow on its own, so
  // it is compared against the list here - who is on a team but no longer on
  // the list, and who is on the list but on no team. A sealed list comes
  // back empty, and would make every slot look abandoned, so it is only
  // compared when the viewer can actually see it.
  const listVisible = me.is_admin || registrationPhase(match) !== "before";
  const onList = new Set(pool.map((p) => p.key));
  const onTeam = new Set(teams.flatMap((t) => (t.team_members ?? []).map(keyOf)));
  const leftList = (slot: SquadSlot) => listVisible && !onList.has(keyOf(slot));
  const unassigned =
    listVisible && teams.length > 0 ? pool.filter((p) => !onTeam.has(p.key)) : [];
  const leftCount = teams.reduce((n, t) => n + (t.team_members ?? []).filter(leftList).length, 0);
  const canEdit = me.is_admin && match.status !== "finished";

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

      const members = split[i].map((p) => slotFor(team.id, p));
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

  /**
   * Undo the split: the teams go, and with them the games and goals that hang
   * off them. The list itself is untouched. A night that was only at the
   * "teams" stage goes back to "open", so the chip stops announcing teams
   * that are not there and the registration window has the say again.
   */
  async function deleteSplit() {
    const ok = window.confirm(
      "למחוק את החלוקה לקבוצות?" +
        (games.length > 0
          ? ` יימחקו איתה גם ${games.length} המשחקים וכל השערים שנרשמו הערב.`
          : "") +
        " רשימת הנרשמים לא משתנה."
    );
    if (!ok) return;

    setBusy(true);
    setErr(null);
    const { error } = await supabase.from("teams").delete().eq("match_id", match.id);
    if (error) setErr(error.message);
    else if (match.status === "teams")
      await supabase.from("matches").update({ status: "open" }).eq("id", match.id);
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

  /**
   * Take one slot off its team. Someone who left the list is gone for good;
   * someone still on it drops into "not on a team", to be placed again.
   */
  async function dropSlot(slotId: string) {
    setBusy(true);
    setErr(null);
    const { error } = await supabase.from("team_members").delete().eq("id", slotId);
    if (error) setErr(error.message);
    await reload();
    setBusy(false);
  }

  /** Put someone who joined the list after the split onto a team. */
  async function placeOnTeam(p: SplitInput, teamId: string) {
    if (!teamId) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase.from("team_members").insert(slotFor(teamId, p));
    if (error) setErr(error.message);
    await reload();
    setBusy(false);
  }

  const teamAverages = teams.map((t) => {
    const members = t.team_members ?? [];
    if (!members.length) return 0;
    return members.reduce((s, m) => s + slotInfo(m).rating, 0) / members.length;
  });
  const spread = teams.length > 1 ? Math.max(...teamAverages) - Math.min(...teamAverages) : 0;

  return (
    <div className="space-y-4">
      {canEdit && (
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

          <div className={cn("grid gap-2", teams.length > 0 && "grid-cols-2")}>
            <button
              className="btn-primary"
              onClick={generate}
              disabled={busy || pool.length < numTeams}
            >
              {busy
                ? "רגע..."
                : teams.length
                ? "חלק מחדש"
                : `חלק ${pool.length} שחקנים ל-${numTeams} קבוצות`}
            </button>
            {teams.length > 0 && (
              <button className="btn-danger" onClick={deleteSplit} disabled={busy}>
                🗑️ מחק חלוקה
              </button>
            )}
          </div>

          {(leftCount > 0 || unassigned.length > 0) && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-[11px] text-amber-300">
              הרשימה השתנתה מאז החלוקה
              {leftCount > 0 && ` · ${leftCount} יצאו מהרשימה ועדיין בקבוצה`}
              {unassigned.length > 0 && ` · ${unassigned.length} ברשימה בלי קבוצה`}
              . אפשר לתקן למטה, או לחלק מחדש.
            </p>
          )}

          {teams.length > 0 && games.length > 0 && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-center text-[11px] text-red-300">
              חלוקה מחדש או מחיקת החלוקה ימחקו את {games.length} המשחקים והשערים שכבר נרשמו הערב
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

          {err &&<p className="text-center text-xs text-red-400">{err}</p>}

          {unassigned.length > 0 && (
            <section className="card overflow-hidden border-amber-500/30">
              <header className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
                <h2 className="text-sm font-bold text-amber-300">ברשימה, בלי קבוצה</h2>
                <span className="text-sm font-black tabular-nums text-amber-400">
                  {unassigned.length}
                </span>
              </header>
              <ul className="divide-y divide-white/5">
                {unassigned.map((p) => (
                  <li key={p.key} className="flex items-center gap-3 px-4 py-2.5">
                    <Avatar
                      name={p.name}
                      url={registrations.find((r) => r.player_id === p.key)?.players?.avatar_url}
                      size={32}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {p.name}
                        {p.key === me.id && <span className="text-pitch-400"> (אתה)</span>}
                        {p.isGuest && <span className="text-slate-500"> · אורח</span>}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {POSITION_LABEL[p.position]} · {Number(p.skill_rating).toFixed(1)}
                      </p>
                    </div>
                    {canEdit && (
                      <select
                        className="rounded-lg border border-amber-500/40 bg-ink-900 px-2 py-1 text-xs text-amber-200"
                        value=""
                        disabled={busy}
                        onChange={(e) => placeOnTeam(p, e.target.value)}
                        aria-label={`שיבוץ ${p.name} לקבוצה`}
                      >
                        <option value="" disabled>
                          שבץ ל…
                        </option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </li>
                ))}
              </ul>
            </section>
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

                  {canEdit && (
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

                  <ul className="divide-y divide-white/5">
                    {members.map((slot) => {
                      const info = slotInfo(slot);
                      const gone = leftList(slot);
                      return (
                        <li
                          key={slot.id}
                          className={cn(
                            "flex items-center gap-3 px-4 py-2.5",
                            gone && "bg-red-500/[0.06]"
                          )}
                        >
                          <div
                            className={cn(
                              "flex min-w-0 flex-1 items-center gap-3",
                              gone && "opacity-50"
                            )}
                          >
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
                          </div>
                          {gone && (
                            <span className="chip shrink-0 bg-red-500/15 text-red-300">
                              יצא מהרשימה
                            </span>
                          )}
                          {canEdit && teams.length > 1 && !gone && (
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
                          {/* off the team, not off the list: someone still
                              signed up lands in "ברשימה, בלי קבוצה" */}
                          {canEdit && (
                            <button
                              onClick={() => dropSlot(slot.id)}
                              disabled={busy}
                              className={cn(
                                "px-1 text-lg leading-none hover:text-red-400 disabled:opacity-40",
                                gone ? "text-red-400" : "text-slate-600"
                              )}
                              aria-label={`הוצאת ${info.name} מהקבוצה`}
                              title="הוצאה מהקבוצה"
                            >
                              ×
                            </button>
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
