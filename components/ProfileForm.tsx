"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Avatar from "@/components/Avatar";
import { useMe } from "@/components/SessionProvider";
import { createClient } from "@/lib/supabase/client";
import { cn, displayName, POSITION_LABEL } from "@/lib/utils";
import { formatPhone } from "@/lib/phone";
import type { Position } from "@/lib/types";

const POSITIONS: Position[] = ["GK", "DEF", "MID", "ATT"];

export default function ProfileForm() {
  const me = useMe();
  const router = useRouter();
  const supabase = createClient();

  const [fullName, setFullName] = useState(me.full_name);
  const [nickname, setNickname] = useState(me.nickname ?? "");
  const [position, setPosition] = useState<Position>(me.position);
  const [avatarUrl, setAvatarUrl] = useState(me.avatar_url ?? "");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    await supabase
      .from("players")
      .update({
        full_name: fullName.trim(),
        nickname: nickname.trim() || null,
        position,
        avatar_url: avatarUrl.trim() || null,
      })
      .eq("id", me.id);
    setBusy(false);
    setSaved(true);
    router.refresh();
    setTimeout(() => setSaved(false), 2000);
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-4">
        <div className="flex items-center gap-3">
          <Avatar name={displayName({ full_name: fullName, nickname })} url={avatarUrl} size={56} />
          <div className="flex-1">
            <label className="label">קישור לתמונה (לא חובה)</label>
            <input
              className="field"
              dir="ltr"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </div>

        <div>
          <label className="label">שם מלא</label>
          <input className="field" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </div>

        <div>
          <label className="label">כינוי במגרש</label>
          <input
            className="field"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="איך קוראים לך במגרש"
          />
        </div>

        <div>
          <label className="label">טלפון</label>
          {/* half of what you log in with, and its twin lives on the auth
              record - changing it here would drift the two apart */}
          <input
            className="field opacity-60"
            dir="ltr"
            type="tel"
            value={formatPhone(me.phone)}
            readOnly
            disabled
          />
          <p className="mt-1 text-[11px] text-slate-500">
            זה המספר שאיתו אתה נכנס לאפליקציה. לשינוי - דבר עם מנהל הליגה.
          </p>
        </div>

        <div>
          <label className="label">עמדה</label>
          <div className="grid grid-cols-4 gap-1.5">
            {POSITIONS.map((pos) => (
              <button
                key={pos}
                onClick={() => setPosition(pos)}
                className={cn(
                  "btn py-2 text-xs",
                  position === pos
                    ? "bg-pitch-500 text-ink-950"
                    : "border border-white/10 bg-white/5 text-slate-400"
                )}
              >
                {POSITION_LABEL[pos]}
              </button>
            ))}
          </div>
        </div>

        <button className="btn-primary w-full" onClick={save} disabled={busy}>
          {busy ? "שומר..." : saved ? "נשמר ✓" : "שמירה"}
        </button>
      </div>

      {me.is_admin && (
        <Link href="/admin" className="btn-ghost w-full">
          🛠️ ניהול הליגה
        </Link>
      )}

      <button className="btn-danger w-full" onClick={signOut}>
        התנתקות
      </button>
    </div>
  );
}
