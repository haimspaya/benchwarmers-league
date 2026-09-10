"use client";

import { useEffect, useMemo, useState } from "react";
import Avatar from "@/components/Avatar";
import AddToCalendar from "./AddToCalendar";
import PlaceFreedDialog, { type PlaceFreed } from "./PlaceFreedDialog";
import { EmptyState } from "@/components/ui";
import { useMe } from "@/components/SessionProvider";
import {
  cn,
  displayName,
  formatDateTime,
  POSITION_LABEL,
  registrationPhase,
  toLocalInput,
} from "@/lib/utils";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HubData, RegistrationRow } from "./types";
import type { Player } from "@/lib/types";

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
  const [err, setErr] = useState<string | null>(null);
  const [guestName, setGuestName] = useState("");
  const [freed, setFreed] = useState<PlaceFreed | null>(null);

  // the window opens and closes on its own, so the tab has to notice the
  // moment it passes without anyone reloading the page
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const mine = registrations.find((r) => r.player_id === me.id);
  const phase = registrationPhase(match, now);
  const locked = match.status === "finished" || match.status === "cancelled";

  // until the window opens the list is sealed: nobody sees who has started
  // signing up. An admin sees it all, to set the night up. The database
  // enforces this too - a non-admin simply gets no other rows back.
  const listSealed = phase === "before" && !me.is_admin;

  const going = useMemo(() => registrations.filter((r) => r.status === "in"), [registrations]);
  const out = useMemo(() => registrations.filter((r) => r.status === "out"), [registrations]);

  const confirmed = going.slice(0, match.max_players);
  const waitlist = going.slice(match.max_players);

  // the queue is the same on every phone now, so a player can be told
  // plainly which side of the line they are on
  const myIndex = mine ? going.findIndex((r) => r.id === mine.id) : -1;
  const myPlace =
    myIndex < 0
      ? "נרשמת כ״בפנים״"
      : myIndex < match.max_players
        ? `אתה בפנים · מקום ${myIndex + 1} מתוך ${match.max_players}`
        : `אתה ברשימת ההמתנה · מקום ${myIndex + 1 - match.max_players}`;

  /**
   * Who takes the place, if the row sitting at `index` in the queue gives one
   * up. Worked out before the row goes, while the list on screen is still the
   * list the answer depends on. null when the row was not holding a squad
   * place, when nobody is waiting, or when the first in line is a guest with
   * no number to write to.
   */
  function whoMovesUp(index: number): Player | null {
    if (index < 0 || index >= match.max_players) return null;
    const next = going[match.max_players];
    return next?.players?.phone ? next.players : null;
  }

  async function setStatus(status: "in" | "out") {
    setBusy(true);
    setErr(null);
    // One statement, whether or not a row is already there. Deciding
    // between insert and update from `mine` means deciding from a snapshot
    // that can be seconds old on a busy night: a second tap, or a reload
    // that has not landed yet, would send a second insert and come back
    // with a raw unique-violation. The database resolves it instead.
    const promoted =
      status === "out" && mine?.status === "in"
        ? whoMovesUp(going.findIndex((r) => r.id === mine.id))
        : null;

    const { error } = await supabase
      .from("registrations")
      .upsert(
        { match_id: match.id, player_id: me.id, status },
        { onConflict: "match_id,player_id" }
      );
    if (error) setErr(registrationError(error));
    else if (promoted) setFreed({ player: promoted, byAdmin: false });
    await reload();
    setBusy(false);
  }

  async function toggleAttended(regId: string, current: boolean | null) {
    await supabase.from("registrations").update({ attended: !current }).eq("id", regId);
    reload();
  }

  // admin-only: the roster, so a name can be put on the list before the
  // window opens. Loaded only for an admin - a regular member never asks
  // for it and never sees anything that hangs off it.
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [pickId, setPickId] = useState("");
  useEffect(() => {
    if (!me.is_admin) return;
    let alive = true;
    supabase
      .from("players")
      .select("*")
      .order("full_name")
      .then(({ data }) => {
        if (alive) setAllPlayers((data ?? []) as Player[]);
      });
    return () => {
      alive = false;
    };
  }, [me.is_admin, supabase]);

  const addable = useMemo(() => {
    const inList = new Set(
      registrations.filter((r) => r.status === "in").map((r) => r.player_id)
    );
    return allPlayers.filter((p) => !inList.has(p.id));
  }, [allPlayers, registrations]);

  async function addMember(playerId: string) {
    setBusy(true);
    setErr(null);
    const { error } = await supabase
      .from("registrations")
      .upsert(
        { match_id: match.id, player_id: playerId, status: "in" },
        { onConflict: "match_id,player_id" }
      );
    if (error) setErr(error.message);
    setPickId("");
    await reload();
    setBusy(false);
  }

  async function addGuest() {
    const name = guestName.trim();
    if (!name) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase
      .from("registrations")
      .insert({ match_id: match.id, is_guest: true, guest_name: name, status: "in" });
    if (error) setErr(error.message);
    setGuestName("");
    await reload();
    setBusy(false);
  }

  /**
   * The one thing an admin can do to a slot that is not theirs. It frees the
   * place for good - whoever is behind moves up - so it says whose place is
   * going before it goes.
   */
  async function removeRegistration(r: RegistrationRow) {
    const name = r.players ? displayName(r.players) : r.guest_name || "האורח";
    const place = going.findIndex((x) => x.id === r.id);
    const inSquad = r.status === "in" && place > -1 && place < match.max_players;
    if (
      !confirm(
        `להסיר את ${name} מהרשימה?` +
          (inSquad ? " המקום שלו יתפנה והראשון בהמתנה ייכנס במקומו." : "") +
          (r.is_guest ? "" : " הוא יוכל להירשם שוב, בסוף התור, כל עוד ההרשמה פתוחה.")
      )
    )
      return;
    const promoted =
      r.status === "in" ? whoMovesUp(going.findIndex((x) => x.id === r.id)) : null;

    const { error } = await supabase.from("registrations").delete().eq("id", r.id);
    if (error) setErr(error.message);
    else if (promoted) setFreed({ player: promoted, byAdmin: true });
    reload();
  }

  const options = [
    { key: "in", label: "בפנים", icon: "✅", cls: "bg-pitch-500 text-ink-950" },
    { key: "out", label: "בחוץ", icon: "❌", cls: "bg-red-500 text-white" },
  ] as const;

  return (
    <div className="space-y-4">
      {freed && (
        <PlaceFreedDialog match={match} freed={freed} onClose={() => setFreed(null)} />
      )}

      {!locked && (
        <div className="card p-4">
          <p className="mb-3 text-sm font-semibold text-slate-300">אתה משחק השבוע?</p>
          <div className="grid grid-cols-2 gap-2">
            {options.map((opt) => {
              // joining needs an open window; dropping out is always allowed,
              // so a place can be freed at any hour
              const disabled = busy || (opt.key === "in" && phase !== "open");
              return (
                <button
                  key={opt.key}
                  disabled={disabled}
                  onClick={() => setStatus(opt.key)}
                  className={cn(
                    "btn flex-col gap-1 py-3",
                    mine?.status === opt.key
                      ? opt.cls
                      : "border border-white/15 bg-white/5 text-slate-300",
                    disabled && mine?.status !== opt.key && "opacity-40"
                  )}
                >
                  <span className="text-xl leading-none">{opt.icon}</span>
                  {opt.label}
                </button>
              );
            })}
          </div>

          <WindowNote match={match} phase={phase} />

          {mine && (
            <p className="mt-2 text-center text-xs text-slate-500">
              {mine.status === "in" ? myPlace : "נרשמת כ״בחוץ״"}
              {mine.status === "in" &&
                " · אם תסמן ״בחוץ״ המקום עובר לראשון בהמתנה, וחזרה תכניס אותך לסוף התור"}
            </p>
          )}

          {err && <p className="mt-2 text-center text-xs text-red-400">{err}</p>}
        </div>
      )}

      {/* only worth offering once you actually have a place to show up for */}
      {mine?.status === "in" && !locked && <AddToCalendar match={match} />}

      {listSealed && (
        <div className="card p-6 text-center">
          <p className="text-3xl">🔒</p>
          <p className="mt-2 text-sm font-semibold text-slate-300">הרשימה נעולה</p>
        </div>
      )}

      {!listSealed && (
        <>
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
        </>
      )}

      {me.is_admin && !locked && (
        <>
          <div className="card space-y-3 p-4">
            <div>
              <p className="label">הוספה לרשימה · מנהל</p>
              <p className="text-[11px] text-slate-500">
                {phase === "open"
                  ? "הנרשם נכנס לסוף התור, כמו כל אחד אחר."
                  : "הרשימה נעולה לשחקנים. כאן אפשר להוסיף אנשים מראש — הם נכנסים לסוף התור לפי סדר ההוספה."}
              </p>
            </div>

            <div className="flex gap-2">
              <select
                className="field"
                value={pickId}
                onChange={(e) => setPickId(e.target.value)}
              >
                <option value="">בחר שחקן…</option>
                {addable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {displayName(p)}
                  </option>
                ))}
              </select>
              <button
                className="btn-ghost shrink-0"
                onClick={() => pickId && addMember(pickId)}
                disabled={busy || !pickId}
              >
                הוסף
              </button>
            </div>

            <div className="flex gap-2">
              <input
                className="field"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="שם אורח (בלי חשבון)"
              />
              <button
                className="btn-ghost shrink-0"
                onClick={addGuest}
                disabled={busy || !guestName.trim()}
              >
                הוסף
              </button>
            </div>

            {err && <p className="text-center text-xs text-red-400">{err}</p>}
          </div>

          <WindowEditor match={match} supabase={supabase} reload={reload} />
        </>
      )}
    </div>
  );
}

/**
 * The two the pitch actually sees: the window shutting under someone's
 * finger, and a second tap that raced the first one in.
 */
function registrationError(error: { code?: string; message: string }) {
  if (error.code === "23505") return "כבר נרשמת למשחק הזה";
  return error.message;
}

/** When the list opens, or when it shut. */
function WindowNote({
  match,
  phase,
}: {
  match: HubData["match"];
  phase: "before" | "open" | "closed";
}) {
  if (phase === "before" && match.registration_opens_at)
    return (
      <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-center text-xs font-semibold text-amber-300">
        ⏳ ההרשמה נפתחת {formatDateTime(match.registration_opens_at)}
      </p>
    );

  if (phase === "closed")
    return (
      <p className="mt-3 rounded-xl bg-white/5 px-3 py-2 text-center text-xs font-semibold text-slate-400">
        🔒 ההרשמה נסגרה
        {match.registration_closes_at && ` ${formatDateTime(match.registration_closes_at)}`} · מי
        שלא מגיע עדיין יכול לסמן ״בחוץ״ ולפנות מקום
      </p>
    );

  if (match.registration_closes_at)
    return (
      <p className="mt-3 text-center text-xs text-slate-500">
        ההרשמה נסגרת {formatDateTime(match.registration_closes_at)}
      </p>
    );

  return null;
}

/** Per-night override of the league's recurring rule. */
function WindowEditor({
  match,
  supabase,
  reload,
}: {
  match: HubData["match"];
  supabase: SupabaseClient;
  reload: () => void;
}) {
  const [opens, setOpens] = useState(
    match.registration_opens_at ? toLocalInput(new Date(match.registration_opens_at)) : ""
  );
  const [closes, setCloses] = useState(
    match.registration_closes_at ? toLocalInput(new Date(match.registration_closes_at)) : ""
  );
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    await supabase
      .from("matches")
      .update({
        registration_opens_at: opens ? new Date(opens).toISOString() : null,
        registration_closes_at: closes ? new Date(closes).toISOString() : null,
      })
      .eq("id", match.id);
    setBusy(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    reload();
  }

  return (
    <div className="card space-y-3 p-4">
      <div>
        <p className="label">חלון ההרשמה למשחק הזה</p>
        <p className="text-[11px] text-slate-500">
          נקבע אוטומטית לפי כלל הליגה. אפשר להזיז אותו כאן רק לערב הזה.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label">נפתחת</label>
          <input
            className="field"
            type="datetime-local"
            value={opens}
            onChange={(e) => setOpens(e.target.value)}
          />
        </div>
        <div>
          <label className="label">נסגרת</label>
          <input
            className="field"
            type="datetime-local"
            value={closes}
            onChange={(e) => setCloses(e.target.value)}
          />
        </div>
      </div>
      <button className="btn-ghost w-full" onClick={save} disabled={busy}>
        {busy ? "שומר..." : saved ? "נשמר ✓" : "שמירת חלון ההרשמה"}
      </button>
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
  onRemove?: (r: RegistrationRow) => void;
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

              {/* an admin can take any name off the list; a member takes their
                  own place back with the "בחוץ" button instead */}
              {isAdmin && onRemove && (
                <button
                  onClick={() => onRemove(r)}
                  className="px-1 text-lg leading-none text-slate-600 hover:text-red-400"
                  aria-label={`הסרת ${name} מהרשימה`}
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
