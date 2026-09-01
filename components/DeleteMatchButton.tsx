"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMe } from "@/components/SessionProvider";
import { createClient } from "@/lib/supabase/client";

/**
 * A night does not leave on its own: the registrations, the teams, the games
 * and every goal scored in them cascade off the match row. So this says what
 * is going before it goes, and only an admin ever sees it.
 */
export default function DeleteMatchButton({
  matchId,
  label,
  registered,
  gamesPlayed,
}: {
  matchId: string;
  label: string;
  registered: number;
  gamesPlayed: number;
}) {
  const me = useMe();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!me.is_admin) return null;

  async function remove() {
    const alsoGoing = [
      registered ? `${registered} נרשמים` : null,
      gamesPlayed ? `${gamesPlayed} משחקים והשערים שנרשמו בהם` : null,
    ]
      .filter(Boolean)
      .join(" ו-");

    const ok = window.confirm(
      `למחוק את ${label} מההיסטוריה?` +
        (alsoGoing ? ` יימחקו איתו ${alsoGoing}.` : "") +
        " אי אפשר לשחזר."
    );
    if (!ok) return;

    setBusy(true);
    setErr(null);
    const { error } = await createClient().from("matches").delete().eq("id", matchId);
    setBusy(false);
    if (error) {
      setErr(error.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex items-center justify-end gap-2 border-t border-white/5 px-3 py-1.5">
      {err && <span className="flex-1 truncate text-[11px] text-red-400">{err}</span>}
      <button
        onClick={remove}
        disabled={busy}
        className="text-[11px] font-semibold text-slate-600 transition hover:text-red-400 disabled:opacity-50"
      >
        {busy ? "מוחק..." : "מחיקת הערב"}
      </button>
    </div>
  );
}
