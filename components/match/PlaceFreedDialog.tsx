"use client";

import { useState } from "react";
import Avatar from "@/components/Avatar";
import { promotionMessage, whatsappLink } from "@/lib/whatsapp";
import { displayName } from "@/lib/utils";
import type { Match, Player } from "@/lib/types";

export type PlaceFreed = {
  /** the player who just moved off the waitlist and into the squad */
  player: Player;
  /** an admin took the place back, rather than its holder giving it up */
  byAdmin: boolean;
};

export default function PlaceFreedDialog({
  match,
  freed,
  onClose,
}: {
  match: Match;
  freed: PlaceFreed;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const name = displayName(freed.player);
  const text = promotionMessage(match, freed.player, freed.byAdmin);
  const link = whatsappLink(freed.player.phone, text);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // a browser that will not hand over the clipboard: the message is on
      // screen anyway, and can be selected by hand
      setCopied(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink-950/80 p-4 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="card w-full max-w-md space-y-3 p-4"
        role="dialog"
        aria-modal="true"
        aria-label="מקום התפנה"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <Avatar name={name} url={freed.player.avatar_url} size={44} />
          <div className="min-w-0 flex-1">
            <p className="font-bold">{name} נכנס לסגל</p>
            <p className="text-xs text-slate-500">
              {freed.byAdmin ? "הראשון בהמתנה עלה למקום שהתפנה" : "הראשון בהמתנה עלה למקומך"}
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          האפליקציה לא שולחת הודעות בעצמה. ההודעה מוכנה — נשאר רק ללחוץ.
        </p>

        {/* a preview of a WhatsApp message should read like one, so it keeps the
            line breaks but not the monospace font a <pre> would bring */}
        <div className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl bg-white/5 px-3 py-2 text-xs leading-relaxed text-slate-300">
          {text}
        </div>

        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="btn-primary w-full"
          >
            שליחה בוואטסאפ ל{name}
          </a>
        ) : (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-center text-xs text-amber-300">
            אין מספר טלפון תקין ל{name} — אפשר להעתיק את ההודעה ולשלוח אותה ידנית
          </p>
        )}

        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={copy}>
            {copied ? "הועתק ✓" : "העתקת ההודעה"}
          </button>
          <button className="btn-ghost flex-1" onClick={onClose}>
            סגירה
          </button>
        </div>
      </div>
    </div>
  );
}
