"use client";

import { useState } from "react";
import { downloadIcs, REMINDER_MINUTES } from "@/lib/calendar";
import { formatDateTime } from "@/lib/utils";
import type { Match } from "@/lib/types";

/**
 * Shown to a player who is on the list. Hands the phone an .ics carrying its
 * own half-hour alarm, so the reminder rides along with the event instead of
 * depending on whatever default the calendar happens to have.
 */
export default function AddToCalendar({ match }: { match: Match }) {
  const [done, setDone] = useState(false);

  function add() {
    downloadIcs(match);
    setDone(true);
    setTimeout(() => setDone(false), 4_000);
  }

  return (
    <div className="card p-4">
      <button className="btn-ghost w-full justify-center gap-2" onClick={add}>
        <span className="text-lg leading-none">📅</span>
        {done ? "נוסף ליומן ✓" : "הוספה ליומן"}
      </button>
      <p className="mt-2 text-center text-[11px] text-slate-500">
        {formatDateTime(match.match_date)} · תזכורת {REMINDER_MINUTES} דקות לפני
      </p>
      {done && (
        <p className="mt-1 text-center text-[11px] text-slate-500">
          אם הקובץ ירד ולא נפתח - פתח אותו מרשימת ההורדות והיומן יציע להוסיף.
        </p>
      )}
    </div>
  );
}
