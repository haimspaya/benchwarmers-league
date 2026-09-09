"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import { EmptyState } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import { cn, contrastText, displayName, formatClock } from "@/lib/utils";
import type { SupabaseClient } from "@supabase/supabase-js";
import { slotInfo, type Game, type HubData, type SquadSlot, type TeamRow } from "./types";

const DURATIONS = [
  { label: "6 דק׳", seconds: 360 },
  { label: "8 דק׳", seconds: 480 },
  { label: "10 דק׳", seconds: 600 },
  { label: "12 דק׳", seconds: 720 },
  { label: "15 דק׳", seconds: 900 },
];

const OVERTIMES = [
  { label: "ללא", seconds: 0 },
  { label: "1 דק׳", seconds: 60 },
  { label: "2 דק׳", seconds: 120 },
  { label: "3 דק׳", seconds: 180 },
  { label: "5 דק׳", seconds: 300 },
];

/** Seconds the clock has actually run, including the currently ticking segment. */
function elapsedOf(game: Game, now: number) {
  if (game.status !== "live" || !game.started_at) return game.elapsed_seconds;
  return game.elapsed_seconds + Math.max(0, (now - new Date(game.started_at).getTime()) / 1000);
}

/** Regulation, plus the extra time once it has been awarded. */
function totalOf(game: Game) {
  return game.duration_seconds + (game.overtime_started ? game.overtime_seconds : 0);
}

/** Level at full time and extra time still to come - the clock is not over yet. */
function overtimeDue(game: Game, now: number) {
  return (
    game.status === "live" &&
    !game.overtime_started &&
    game.overtime_seconds > 0 &&
    game.score_a === game.score_b &&
    elapsedOf(game, now) >= game.duration_seconds
  );
}

export default function LiveTab({
  data,
  supabase,
  reload,
}: {
  data: HubData;
  supabase: SupabaseClient;
  reload: () => void;
}) {
  const me = useMe();
  const { match, teams, games, goals } = data;
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const buzzed = useRef<Set<string>>(new Set());
  const extending = useRef<Set<string>>(new Set());

  const [teamA, setTeamA] = useState<string>("");
  const [teamB, setTeamB] = useState<string>("");
  const [duration, setDuration] = useState(480);
  const [overtime, setOvertime] = useState(120);

  useEffect(() => {
    if (teams.length >= 2) {
      setTeamA((v) => v || teams[0].id);
      setTeamB((v) => v || teams[1].id);
    }
  }, [teams]);

  const anyLive = games.some((g) => g.status === "live");
  useEffect(() => {
    if (!anyLive) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [anyLive]);

  // buzz once when a running clock reaches full time - and again at the end
  // of extra time, since the key carries the length the clock is running to
  useEffect(() => {
    for (const g of games) {
      if (g.status !== "live") continue;
      const key = `${g.id}:${totalOf(g)}`;
      if (elapsedOf(g, now) >= totalOf(g) && !buzzed.current.has(key)) {
        buzzed.current.add(key);
        navigator.vibrate?.([300, 120, 300]);
      }
    }
  }, [games, now]);

  // full time on a draw: extra time starts by itself. Whoever is watching
  // writes the latch; the `overtime_started` filter makes the losers of the
  // race a no-op, and the ref keeps this phone from writing twice.
  useEffect(() => {
    for (const g of games) {
      if (!overtimeDue(g, now) || extending.current.has(g.id)) continue;
      extending.current.add(g.id);
      navigator.vibrate?.([120, 80, 120, 80, 320]);
      void supabase
        .from("games")
        .update({ overtime_started: true })
        .eq("id", g.id)
        .eq("overtime_started", false)
        .then(reload);
    }
  }, [games, now, supabase, reload]);

  const teamById = useMemo(() => {
    const map = new Map<string, TeamRow>();
    teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [teams]);

  async function createGame() {
    if (!teamA || !teamB || teamA === teamB) return;
    setBusy(true);
    await supabase.from("games").insert({
      match_id: match.id,
      team_a_id: teamA,
      team_b_id: teamB,
      duration_seconds: duration,
      overtime_seconds: overtime,
      game_order: games.length + 1,
    });
    if (match.status !== "live") {
      await supabase.from("matches").update({ status: "live" }).eq("id", match.id);
    }
    await reload();
    setBusy(false);
  }

  async function start(game: Game) {
    await supabase
      .from("games")
      .update({ status: "live", started_at: new Date().toISOString() })
      .eq("id", game.id);
    if (match.status !== "live") {
      await supabase.from("matches").update({ status: "live" }).eq("id", match.id);
    }
    reload();
  }

  async function pause(game: Game) {
    await supabase
      .from("games")
      .update({
        status: "paused",
        elapsed_seconds: Math.round(elapsedOf(game, Date.now())),
        started_at: null,
      })
      .eq("id", game.id);
    reload();
  }

  async function finish(game: Game) {
    await supabase
      .from("games")
      .update({
        status: "finished",
        elapsed_seconds: Math.round(elapsedOf(game, Date.now())),
        started_at: null,
        ended_at: new Date().toISOString(),
      })
      .eq("id", game.id);
    reload();
  }

  async function reopen(game: Game) {
    await supabase
      .from("games")
      .update({ status: "paused", ended_at: null })
      .eq("id", game.id);
    reload();
  }

  async function addGoal(
    game: Game,
    teamId: string,
    scorer: { isGuest: boolean; key: string } | null
  ) {
    const minute = Math.floor(elapsedOf(game, Date.now()) / 60) + 1;
    await supabase.from("goals").insert({
      game_id: game.id,
      team_id: teamId,
      player_id: scorer && !scorer.isGuest ? scorer.key : null,
      guest_reg_id: scorer && scorer.isGuest ? scorer.key : null,
      minute,
    });
    navigator.vibrate?.(60);
    reload();
  }

  async function removeGoal(goalId: string) {
    await supabase.from("goals").delete().eq("id", goalId);
    reload();
  }

  if (teams.length < 2) {
    return (
      <EmptyState
        icon="⏱️"
        title="קודם צריך לחלק קבוצות"
        hint="עבור ללשונית ״קבוצות״ וחלק את הנרשמים"
      />
    );
  }

  return (
    <div className="space-y-4">
      {games.length === 0 && (
        <EmptyState icon="⏱️" title="עוד לא נפתח משחק" hint="בחר שתי קבוצות והתחל לשחק" />
      )}

      {[...games].reverse().map((game) => (
        <GameCard
          key={game.id}
          game={game}
          now={now}
          teamA={teamById.get(game.team_a_id)}
          teamB={teamById.get(game.team_b_id)}
          goals={goals.filter((g) => g.game_id === game.id)}
          onStart={() => start(game)}
          onPause={() => pause(game)}
          onFinish={() => finish(game)}
          onReopen={() => reopen(game)}
          onGoal={(teamId, scorer) => addGoal(game, teamId, scorer)}
          onRemoveGoal={removeGoal}
        />
      ))}

      {match.status !== "finished" && (
        <div className="card space-y-3 p-4">
          <p className="text-sm font-bold text-slate-300">משחק חדש</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="label">קבוצה א׳</p>
              <select
                className="field"
                value={teamA}
                onChange={(e) => setTeamA(e.target.value)}
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className="label">קבוצה ב׳</p>
              <select
                className="field"
                value={teamB}
                onChange={(e) => setTeamB(e.target.value)}
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <p className="label">אורך משחק</p>
            <div className="grid grid-cols-5 gap-1.5">
              {DURATIONS.map((d) => (
                <button
                  key={d.seconds}
                  onClick={() => setDuration(d.seconds)}
                  className={cn(
                    "btn px-1 py-2 text-xs",
                    duration === d.seconds
                      ? "bg-white/15 text-white"
                      : "border border-white/10 bg-white/5 text-slate-400"
                  )}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="label">הארכה בתיקו</p>
            <div className="grid grid-cols-5 gap-1.5">
              {OVERTIMES.map((o) => (
                <button
                  key={o.seconds}
                  onClick={() => setOvertime(o.seconds)}
                  className={cn(
                    "btn px-1 py-2 text-xs",
                    overtime === o.seconds
                      ? "bg-white/15 text-white"
                      : "border border-white/10 bg-white/5 text-slate-400"
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {overtime === 0
                ? "בתיקו בתום הזמן לא תתווסף הארכה"
                : "אם המשחק בתיקו בתום הזמן, ההארכה מתחילה אוטומטית"}
            </p>
          </div>
          <button
            className="btn-primary w-full"
            onClick={createGame}
            disabled={busy || !teamA || !teamB || teamA === teamB}
          >
            {teamA === teamB ? "בחר שתי קבוצות שונות" : "פתח משחק"}
          </button>
        </div>
      )}

      {me.is_admin && match.status !== "finished" && games.some((g) => g.status === "finished") && (
        <button
          className="btn-ghost w-full"
          onClick={async () => {
            await supabase.from("matches").update({ status: "finished" }).eq("id", match.id);
            reload();
          }}
        >
          🏁 סיים את ערב המשחק
        </button>
      )}
    </div>
  );
}

function GameCard({
  game,
  now,
  teamA,
  teamB,
  goals,
  onStart,
  onPause,
  onFinish,
  onReopen,
  onGoal,
  onRemoveGoal,
}: {
  game: Game;
  now: number;
  teamA?: TeamRow;
  teamB?: TeamRow;
  goals: HubData["goals"];
  onStart: () => void;
  onPause: () => void;
  onFinish: () => void;
  onReopen: () => void;
  onGoal: (teamId: string, scorer: { isGuest: boolean; key: string } | null) => void;
  onRemoveGoal: (id: string) => void;
}) {
  const [picker, setPicker] = useState<string | null>(null);

  const elapsed = elapsedOf(game, now);
  const total = totalOf(game);
  const remaining = total - elapsed;
  const live = game.status === "live";
  const inOvertime = game.overtime_started;
  // the whistle went on a draw: extra time is a beat away, so hold the shout
  const pending = overtimeDue(game, now);
  // the clock is over and the game is decided - one last attack and that is it
  const lastAttack = remaining <= 0 && live && !pending;
  const progress = Math.min(100, (elapsed / total) * 100);

  const slotsOf = (t?: TeamRow): SquadSlot[] => t?.team_members ?? [];
  const allSlots = [...slotsOf(teamA), ...slotsOf(teamB)];

  const scorerName = (g: HubData["goals"][number]) => {
    const key = g.player_id ?? g.guest_reg_id;
    if (!key) return null;
    const slot = allSlots.find(
      (s) => s.player_id === key || s.guest_reg_id === key
    );
    return slot ? slotInfo(slot).name : null;
  };

  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span className="text-xs font-semibold text-slate-400">משחק #{game.game_order}</span>
        <div className="flex items-center gap-1.5">
          {inOvertime && <span className="chip bg-amber-500/15 text-amber-400">הארכה</span>}
          <span
            className={cn(
              "chip",
              live
                ? "bg-red-500/20 text-red-400"
                : game.status === "finished"
                ? "bg-white/10 text-slate-400"
                : "bg-amber-500/15 text-amber-400"
            )}
          >
            {live && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-400" />}
            {live
              ? "חי"
              : game.status === "finished"
              ? "הסתיים"
              : game.status === "paused"
              ? "מושהה"
              : "טרם החל"}
          </span>
        </div>
      </div>

      {/* scoreboard */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-4">
        <TeamSide team={teamA} score={game.score_a} />
        <div className="text-center">
          <div
            className={cn(
              "text-3xl font-black tabular-nums",
              lastAttack || pending
                ? "text-red-400"
                : inOvertime
                ? "text-amber-400"
                : "text-slate-200"
            )}
          >
            {formatClock(Math.abs(remaining))}
          </div>
          <div className="text-[10px] text-slate-500">
            {pending ? "יוצאים להארכה" : remaining <= 0 ? "זמן נוסף" : inOvertime ? "הארכה" : "נותרו"}
          </div>
        </div>
        <TeamSide team={teamB} score={game.score_b} align="end" />
      </div>

      {/* the bar under the clock runs from one shirt to the other while the
          game is on; past full time and in extra time the state wins, because
          that is what the bar is there to shout */}
      <div className="mx-4 h-1.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn(
            "h-full transition-all",
            remaining <= 0 ? "bg-red-500" : inOvertime ? "bg-amber-400" : ""
          )}
          style={{
            width: `${progress}%`,
            ...(remaining > 0 && !inOvertime
              ? {
                  background: `linear-gradient(to left, ${teamA?.color ?? "#22c55e"}, ${
                    teamB?.color ?? "#22c55e"
                  })`,
                }
              : {}),
          }}
        />
      </div>

      {/* the shout that ends the game */}
      {lastAttack && (
        <div className="mt-3 border-y border-red-500/30 bg-red-500/10 py-2 text-center">
          <span className="inline-block text-xl font-black tracking-wide text-red-500 [text-shadow:0_0_18px_rgba(239,68,68,.55)] motion-safe:animate-flash">
            התקפה אחרונה!
          </span>
        </div>
      )}

      {/* clock controls */}
      <div className="grid grid-cols-3 gap-2 p-4">
        {game.status === "finished" ? (
          <button className="btn-ghost col-span-3" onClick={onReopen}>
            ↩︎ פתח מחדש
          </button>
        ) : (
          <>
            <button className="btn-primary" onClick={live ? onPause : onStart}>
              {live ? "⏸ השהה" : game.elapsed_seconds > 0 ? "▶︎ המשך" : "▶︎ התחל"}
            </button>
            <button className="btn-ghost" onClick={onFinish}>
              🏁 סיים
            </button>
            <button
              className="btn-ghost"
              onClick={() => setPicker(picker ? null : teamA?.id ?? null)}
            >
              ⚽ שער
            </button>
          </>
        )}
      </div>

      {/* goal scorer picker */}
      {picker && game.status !== "finished" && (
        <div className="border-t border-white/10 bg-black/20 p-4">
          <div className="mb-3 grid grid-cols-2 gap-2">
            {[teamA, teamB].map(
              (t) =>
                t && (
                  <button
                    key={t.id}
                    onClick={() => setPicker(t.id)}
                    className={cn(
                      "btn py-2 text-sm",
                      picker === t.id
                        ? "ring-1 ring-white/30"
                        : "border border-white/15 bg-white/5 text-slate-300"
                    )}
                    style={
                      picker === t.id
                        ? { background: t.color, color: contrastText(t.color) }
                        : undefined
                    }
                  >
                    {t.name}
                  </button>
                )
            )}
          </div>
          <p className="label">מי הבקיע?</p>
          <div className="grid grid-cols-2 gap-1.5">
            {slotsOf(picker === teamA?.id ? teamA : teamB).map((slot) => {
              const info = slotInfo(slot);
              return (
                <button
                  key={slot.id}
                  className="btn-ghost justify-start px-3 py-2 text-sm"
                  onClick={() => {
                    onGoal(picker, { isGuest: info.isGuest, key: info.key });
                    setPicker(null);
                  }}
                >
                  <Avatar name={info.name} url={info.avatar} size={22} />
                  <span className="truncate">{info.name}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              className="btn-ghost py-2 text-xs"
              onClick={() => {
                onGoal(picker, null);
                setPicker(null);
              }}
            >
              שער בלי מבקיע
            </button>
            <button className="btn-ghost py-2 text-xs" onClick={() => setPicker(null)}>
              ביטול
            </button>
          </div>
        </div>
      )}

      {/* goal log */}
      {goals.length > 0 && (
        <ul className="divide-y divide-white/5 border-t border-white/10">
          {goals.map((g) => {
            const team = g.team_id === teamA?.id ? teamA : teamB;
            return (
              <li key={g.id} className="flex items-center gap-2 px-4 py-2 text-sm">
                <span className="h-2 w-2 rounded-full" style={{ background: team?.color }} />
                <span className="w-8 text-xs tabular-nums text-slate-500">{g.minute}׳</span>
                <span className="flex-1 truncate">{scorerName(g) ?? "לא ידוע"}</span>
                <button
                  onClick={() => onRemoveGoal(g.id)}
                  className="px-1 text-slate-600 hover:text-red-400"
                  aria-label="מחיקת שער"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TeamSide({
  team,
  score,
  align = "start",
}: {
  team?: TeamRow;
  score: number;
  align?: "start" | "end";
}) {
  return (
    <div className={cn("min-w-0", align === "end" ? "text-left" : "text-right")}>
      {/* the shirt is worn as a swatch rather than by colouring the name: the
          palette holds a near-black that would disappear into this card */}
      <div
        className={cn(
          "flex items-center gap-1.5",
          align === "end" ? "flex-row" : "flex-row-reverse"
        )}
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/30"
          style={{ background: team?.color ?? "transparent" }}
        />
        <span className="truncate text-sm font-bold">{team?.name ?? "-"}</span>
      </div>
      <div className="text-4xl font-black tabular-nums">{score}</div>
    </div>
  );
}
