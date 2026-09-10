"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import { useMe } from "@/components/SessionProvider";
import { createClient } from "@/lib/supabase/client";
import {
  cn,
  displayName,
  formatDateTime,
  HE_DAYS,
  nextWeekday,
  POSITION_LABEL,
  toLocalInput,
  windowForMatch,
} from "@/lib/utils";
import type { LeagueSettings, Player, Tier } from "@/lib/types";

const TIERS: Tier[] = ["A", "B", "C"];

/** Postgres hands back `time` as HH:MM:SS; the input wants HH:MM. */
const hhmm = (t: string) => t.slice(0, 5);

export default function AdminPanel({
  players,
  settings,
}: {
  players: Player[];
  settings: LeagueSettings;
}) {
  const me = useMe();
  const router = useRouter();
  const supabase = createClient();

  const [when, setWhen] = useState(() => toLocalInput(nextWeekday(2, "21:00")));
  const [location, setLocation] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(18);
  const [teamSize, setTeamSize] = useState(6);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [roster, setRoster] = useState(players);

  // the league's recurring rule: registration opens on a weekday at a fixed
  // hour and shuts at a fixed hour on the day of the match itself
  const [openWeekday, setOpenWeekday] = useState(settings.reg_open_weekday);
  const [openTime, setOpenTime] = useState(hhmm(settings.reg_open_time));
  const [closeLead, setCloseLead] = useState(settings.reg_close_lead_mins);
  const [ruleSaved, setRuleSaved] = useState(false);

  // the two concrete moments the rule produces for the night being opened,
  // editable in place for a one-off change
  const [opensAt, setOpensAt] = useState("");
  const [closesAt, setClosesAt] = useState("");
  const [windowEdited, setWindowEdited] = useState(false);

  useEffect(() => {
    if (windowEdited) return;
    const w = windowForMatch(new Date(when), {
      reg_open_weekday: openWeekday,
      reg_open_time: openTime,
      reg_close_lead_mins: closeLead,
    });
    setOpensAt(toLocalInput(w.opensAt));
    setClosesAt(toLocalInput(w.closesAt));
  }, [when, openWeekday, openTime, closeLead, windowEdited]);

  async function saveRule() {
    const { error } = await supabase
      .from("league_settings")
      .update({
        reg_open_weekday: openWeekday,
        reg_open_time: openTime,
        reg_close_lead_mins: closeLead,
        updated_by: me.id,
      })
      .eq("id", true);
    if (error) {
      setMsg(`שגיאה: ${error.message}`);
      return;
    }
    setRuleSaved(true);
    setTimeout(() => setRuleSaved(false), 2000);
  }

  async function createMatch() {
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabase
      .from("matches")
      .insert({
        match_date: new Date(when).toISOString(),
        location: location.trim() || null,
        max_players: maxPlayers,
        team_size: teamSize,
        notes: notes.trim() || null,
        created_by: me.id,
        status: "open",
        registration_opens_at: opensAt ? new Date(opensAt).toISOString() : null,
        registration_closes_at: closesAt ? new Date(closesAt).toISOString() : null,
      })
      .select()
      .single();

    setBusy(false);
    if (error) {
      setMsg(`שגיאה: ${error.message}`);
      return;
    }
    router.push(`/match/${data.id}`);
  }

  async function patchPlayer(id: string, patch: Partial<Player>) {
    setRoster((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    await supabase.from("players").update(patch).eq("id", id);
  }

  return (
    <div className="space-y-5">
      <section className="card space-y-3 p-4">
        <div>
          <h2 className="font-bold">לוח זמנים להרשמה</h2>
          <p className="text-xs text-slate-500">
            הכלל חל על כל משחק חדש שנפתח. ההרשמה נפתחת לבד בזמן שנקבע — אי אפשר להירשם לפניו —
            ונסגרת לבד בשעה שנקבעה ביום המשחק.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">ההרשמה נפתחת ביום</label>
            <select
              className="field"
              value={openWeekday}
              onChange={(e) => {
                setOpenWeekday(Number(e.target.value));
                setWindowEdited(false);
              }}
            >
              {HE_DAYS.map((d, i) => (
                <option key={d} value={i}>
                  יום {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">בשעה</label>
            <input
              className="field"
              type="time"
              value={openTime}
              onChange={(e) => {
                setOpenTime(e.target.value);
                setWindowEdited(false);
              }}
            />
          </div>
        </div>

        <div>
          <label className="label">ההרשמה נסגרת לפני תחילת המשחק</label>
          <select
            className="field"
            value={closeLead}
            onChange={(e) => {
              setCloseLead(Number(e.target.value));
              setWindowEdited(false);
            }}
          >
            {[
              { v: 0, label: "עם שריקת הפתיחה" },
              { v: 30, label: "חצי שעה לפני" },
              { v: 60, label: "שעה לפני" },
              { v: 90, label: "שעה וחצי לפני" },
              { v: 120, label: "שעתיים לפני" },
              { v: 180, label: "שלוש שעות לפני" },
            ].map((o) => (
              <option key={o.v} value={o.v}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        <button className="btn-ghost w-full" onClick={saveRule}>
          {ruleSaved ? "נשמר ✓" : "שמירת הכלל"}
        </button>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">פתיחת משחק חדש</h2>

        <div>
          <label className="label">תאריך ושעה</label>
          <input
            className="field"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              { label: "שלישי 21:00", day: 2, time: "21:00" },
              { label: "חמישי 21:00", day: 4, time: "21:00" },
              { label: "שישי 17:00", day: 5, time: "17:00" },
            ].map((preset) => (
              <button
                key={preset.label}
                onClick={() => setWhen(toLocalInput(nextWeekday(preset.day, preset.time)))}
                className="chip border border-white/15 text-slate-400"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">מיקום</label>
          <input
            className="field"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="מגרש בית ספר..."
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">מקסימום שחקנים</label>
            <input
              className="field"
              type="number"
              min={4}
              max={40}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">גודל קבוצה</label>
            <input
              className="field"
              type="number"
              min={3}
              max={11}
              value={teamSize}
              onChange={(e) => setTeamSize(Number(e.target.value))}
            />
          </div>
        </div>

        <div>
          <label className="label">הערות לקבוצה</label>
          <textarea
            className="field"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="מביאים 20 שקל, חולצה לבנה וכהה..."
          />
        </div>

        <div className="rounded-xl bg-white/5 p-3">
          <p className="label">חלון ההרשמה לערב הזה</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">נפתחת</label>
              <input
                className="field"
                type="datetime-local"
                value={opensAt}
                onChange={(e) => {
                  setOpensAt(e.target.value);
                  setWindowEdited(true);
                }}
              />
            </div>
            <div>
              <label className="label">נסגרת</label>
              <input
                className="field"
                type="datetime-local"
                value={closesAt}
                onChange={(e) => {
                  setClosesAt(e.target.value);
                  setWindowEdited(true);
                }}
              />
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            {windowEdited ? "שונה ידנית לערב הזה." : "מחושב לפי לוח הזמנים למעלה."}
            {opensAt && ` ההרשמה תיפתח ${formatDateTime(new Date(opensAt))}.`}
          </p>
        </div>

        {msg && <p className="text-sm text-red-400">{msg}</p>}

        <button className="btn-primary w-full" onClick={createMatch} disabled={busy}>
          {busy ? "פותח..." : "פתח משחק והתחל הרשמה"}
        </button>
      </section>

      <section className="card overflow-hidden">
        <header className="border-b border-white/10 px-4 py-3">
          <h2 className="font-bold">דירוגים והרשאות</h2>
          <p className="text-xs text-slate-500">
            הדירוג משמש לחלוקה המאוזנת. 1 = מתחיל, 10 = מקצוען.
          </p>
        </header>
        <ul className="divide-y divide-white/5">
          {roster.map((p) => (
            <li key={p.id} className="space-y-2.5 px-4 py-3">
              <div className="flex items-center gap-3">
                <Avatar name={displayName(p)} url={p.avatar_url} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {displayName(p)}
                    {p.is_admin && <span className="text-pitch-400"> · מנהל</span>}
                  </p>
                  <p className="text-[11px] text-slate-500">{POSITION_LABEL[p.position]}</p>
                </div>
                <span className="text-lg font-black tabular-nums text-pitch-400">
                  {Number(p.skill_rating).toFixed(1)}
                </span>
              </div>

              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={p.skill_rating}
                onChange={(e) => patchPlayer(p.id, { skill_rating: Number(e.target.value) })}
                className="w-full accent-pitch-500"
              />

              <div className="flex items-center gap-1.5">
                {TIERS.map((t) => (
                  <button
                    key={t}
                    onClick={() => patchPlayer(p.id, { tier: t })}
                    className={cn(
                      "chip flex-1 justify-center",
                      p.tier === t
                        ? "bg-blue-500/25 text-blue-300"
                        : "border border-white/10 text-slate-500"
                    )}
                  >
                    דרגה {t}
                  </button>
                ))}
                {p.id !== me.id && (
                  <button
                    onClick={() => patchPlayer(p.id, { is_admin: !p.is_admin })}
                    className={cn(
                      "chip",
                      p.is_admin
                        ? "bg-pitch-500/20 text-pitch-400"
                        : "border border-white/10 text-slate-500"
                    )}
                  >
                    {p.is_admin ? "מנהל ✓" : "הפוך למנהל"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
