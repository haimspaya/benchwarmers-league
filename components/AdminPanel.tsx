"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import { useMe } from "@/components/SessionProvider";
import { createClient } from "@/lib/supabase/client";
import { cn, displayName, POSITION_LABEL } from "@/lib/utils";
import type { Player, Tier } from "@/lib/types";

const TIERS: Tier[] = ["A", "B", "C"];

/** Next occurrence of the given weekday at the given time, in local terms. */
function nextWeekday(weekday: number, hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setSeconds(0, 0);
  d.setHours(h, m);
  const delta = (weekday - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + delta);
  return d;
}

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export default function AdminPanel({ players }: { players: Player[] }) {
  const me = useMe();
  const router = useRouter();
  const supabase = createClient();

  const [when, setWhen] = useState(() => toLocalInput(nextWeekday(2, "20:30")));
  const [location, setLocation] = useState("");
  const [maxPlayers, setMaxPlayers] = useState(18);
  const [teamSize, setTeamSize] = useState(6);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [roster, setRoster] = useState(players);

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
              { label: "שלישי 20:30", day: 2, time: "20:30" },
              { label: "חמישי 20:30", day: 4, time: "20:30" },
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
