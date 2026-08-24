"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import { useMe } from "@/components/SessionProvider";
import { createClient } from "@/lib/supabase/client";
import { displayName, relativeDays } from "@/lib/utils";
import { formatPhone } from "@/lib/phone";
import type { Player } from "@/lib/types";

export default function ApprovalQueue({ pending }: { pending: Player[] }) {
  const me = useMe();
  const router = useRouter();
  const supabase = createClient();
  const [queue, setQueue] = useState(pending);
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(id: string, status: "approved" | "rejected") {
    setBusy(id);
    const { error } = await supabase
      .from("players")
      .update({
        approval_status: status,
        approved_at: status === "approved" ? new Date().toISOString() : null,
        approved_by: me.id,
      })
      .eq("id", id);

    setBusy(null);
    if (error) return;

    setQueue((prev) => prev.filter((p) => p.id !== id));
    router.refresh();
  }

  if (queue.length === 0) {
    return (
      <section className="card p-4">
        <h2 className="font-bold">בקשות הצטרפות</h2>
        <p className="mt-1 text-sm text-slate-500">
          אין בקשות ממתינות. כל מי שנרשם יופיע כאן לאישור לפני שיקבל גישה.
        </p>
      </section>
    );
  }

  return (
    <section className="card overflow-hidden border-amber-500/30">
      <header className="flex items-center justify-between border-b border-white/10 bg-amber-500/10 px-4 py-3">
        <h2 className="font-bold text-amber-300">בקשות הצטרפות</h2>
        <span className="chip bg-amber-500 text-ink-950">{queue.length}</span>
      </header>

      <ul className="divide-y divide-white/5">
        {queue.map((p) => (
          <li key={p.id} className="px-4 py-3">
            <div className="mb-2.5 flex items-center gap-3">
              <Avatar name={displayName(p)} url={p.avatar_url} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{displayName(p)}</p>
                {/* the number is who they are now, and it settles which דני this is */}
                <p className="text-[11px] text-slate-500" dir="ltr">
                  {formatPhone(p.phone)}
                </p>
                <p className="text-[11px] text-slate-500">
                  נרשם {relativeDays(p.joined_at)}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                className="btn-primary py-2 text-sm"
                disabled={busy === p.id}
                onClick={() => decide(p.id, "approved")}
              >
                {busy === p.id ? "..." : "✅ אשר"}
              </button>
              <button
                className="btn-danger py-2 text-sm"
                disabled={busy === p.id}
                onClick={() => decide(p.id, "rejected")}
              >
                ❌ דחה
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
