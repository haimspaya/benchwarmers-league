"use client";

import { useMemo, useState } from "react";
import Avatar from "@/components/Avatar";
import { EmptyState } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import { cn, displayName, POSITION_LABEL } from "@/lib/utils";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HubData } from "./types";

export default function RegistrationTab({
  data,
  supabase,
  reload,
}: {
  data: HubData;
  supabase: SupabaseClient;
  reload: () => void;
}) {
  const me = useMe();
  const { match, registrations } = data;
  const [busy, setBusy] = useState(false);
  const [guestName, setGuestName] = useState("");

  const mine = registrations.find((r) => r.player_id === me.id);
  const locked = match.status === "finished" || match.status === "cancelled";

  const going = useMemo(() => registrations.filter((r) => r.status === "in"), [registrations]);
  const out = useMemo(() => registrations.filter((r) => r.status === "out"), [registrations]);

  const confirmed = going.slice(0, match.max_players);
  const waitlist = going.slice(match.max_players);

  async function setStatus(status: "in" | "out") {
    setBusy(true);
    if (mine) {
      await supabase.from("registrations").update({ status }).eq("id", mine.id);
    } else {
      await supabase.from("registrations").insert({ match_id: match.id, player_id: me.id, status });
    }
    await reload();
    setBusy(false);
  }

  async function toggleAttended(regId: string, current: boolean | null) {
    await supabase.from("registrations").update({ attended: !current }).eq("id", regId);
    reload();
  }

  async function addGuest() {
    const name = guestName.trim();
    if (!name) return;
    setBusy(true);
    await supabase
      .from("registrations")
      .insert({ match_id: match.id, is_guest: true, guest_name: name, status: "in" });
    setGuestName("");
    await reload();
    setBusy(false);
  }

  async function removeRegistration(id: string) {
    await supabase.from("registrations").delete().eq("id", id);
    reload();
  }

  const options = [
    { key: "in", label: "בפנים", icon: "✅", cls: "bg-pitch-500 text-ink-950" },
    { key: "out", label: "בחוץ", icon: "❌", cls: "bg-red-500 text-white" },
  ] as const;

  return (
    <div className="space-y-4">
      {!locked && (
        <div className="card p-4">
          <p className="mb-3 text-sm font-semibold text-slate-300">אתה משחק השבוע?</p>
          <div className="grid grid-cols-2 gap-2">
            {options.map((opt) => (
              <button
                key={opt.key}
                disabled={busy}
                onClick={() => setStatus(opt.key)}
                className={cn(
                  "btn flex-col gap-1 py-3",
                  mine?.status === opt.key
                    ? opt.cls
                    : "border border-white/15 bg-white/5 text-slate-300"
                )}
              >
                <span className="text-xl leading-none">{opt.icon}</span>
                {opt.label}
              </button>
            ))}
          </div>
          {mine && (
            <p className="mt-3 text-center text-xs text-slate-500">
              נרשמת כ״{mine.status === "in" ? "בפנים" : "בחוץ"}״ · אפשר לשנות עד תחילת המשחק
            </p>
          )}
        </div>
      )}

      <PlayerGroup
        title="מגיעים"
        count={confirmed.length}
        total={match.max_players}
        rows={confirmed}
        accent="text-pitch-400"
        meId={me.id}
        isAdmin={me.is_admin}
        showAttendance={match.status === "finished" || match.status === "live"}
        onToggleAttended={toggleAttended}
        onRemove={removeRegistration}
      />

      {waitlist.length > 0 && (
        <PlayerGroup
          title="רשימת המתנה"
          count={waitlist.length}
          rows={waitlist}
          accent="text-amber-400"
          meId={me.id}
          isAdmin={me.is_admin}
          onRemove={removeRegistration}
        />
      )}

      {out.length > 0 && (
        <PlayerGroup
          title="לא מגיעים"
          count={out.length}
          rows={out}
          accent="text-slate-500"
          meId={me.id}
          isAdmin={me.is_admin}
          onRemove={removeRegistration}
          muted
        />
      )}

      {registrations.length === 0 && (
        <EmptyState icon="📋" title="עוד אף אחד לא נרשם" hint="תהיה הראשון" />
      )}

      {me.is_admin && !locked && (
        <div className="card p-4">
          <p className="label">הוספת אורח (בלי חשבון)</p>
          <div className="flex gap-2">
            <input
              className="field"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="שם האורח"
            />
            <button
              className="btn-ghost shrink-0"
              onClick={addGuest}
              disabled={busy || !guestName.trim()}
            >
              הוסף
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerGroup({
  title,
  count,
  total,
  rows,
  accent,
  meId,
  isAdmin,
  muted,
  showAttendance,
  onToggleAttended,
  onRemove,
}: {
  title: string;
  count: number;
  total?: number;
  rows: HubData["registrations"];
  accent: string;
  meId: string;
  isAdmin: boolean;
  muted?: boolean;
  showAttendance?: boolean;
  onToggleAttended?: (id: string, current: boolean | null) => void;
  onRemove?: (id: string) => void;
}) {
  if (rows.length === 0) return null;

  return (
    <section className="card overflow-hidden">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
        <h2 className="text-sm font-bold text-slate-300">{title}</h2>
        <span className={cn("text-sm font-black tabular-nums", accent)}>
          {count}
          {total ? <span className="text-slate-600">/{total}</span> : null}
        </span>
      </header>
      <ul className="divide-y divide-white/5">
        {rows.map((r, i) => {
          const name = r.players ? displayName(r.players) : r.guest_name || "אורח";
          return (
            <li
              key={r.id}
              className={cn("flex items-center gap-3 px-4 py-2.5", muted && "opacity-50")}
            >
              <span className="w-4 text-xs tabular-nums text-slate-600">{i + 1}</span>
              <Avatar name={name} url={r.players?.avatar_url} size={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {name}
                  {r.player_id === meId && <span className="text-pitch-400"> (אתה)</span>}
                  {r.is_guest && <span className="text-slate-500"> · אורח</span>}
                </p>
                {r.players && (
                  <p className="text-[11px] text-slate-500">{POSITION_LABEL[r.players.position]}</p>
                )}
              </div>

              {showAttendance && isAdmin && (
                <button
                  onClick={() => onToggleAttended?.(r.id, r.attended)}
                  title="סימון הגעה בפועל"
                  className={cn(
                    "chip",
                    r.attended
                      ? "bg-pitch-500/20 text-pitch-400"
                      : "border border-white/15 text-slate-500"
                  )}
                >
                  {r.attended ? "הגיע ✓" : "סמן הגעה"}
                </button>
              )}

              {isAdmin && onRemove && (
                <button
                  onClick={() => onRemove(r.id)}
                  className="px-1 text-lg leading-none text-slate-600 hover:text-red-400"
                  aria-label="הסרה"
                >
                  ×
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
