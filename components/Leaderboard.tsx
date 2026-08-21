"use client";

import { useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import { EmptyState } from "@/components/ui";
import { cn, displayName, heCount } from "@/lib/utils";
import type { PlayerStats } from "@/lib/types";

type Board = {
  key: string;
  label: string;
  icon: string;
  value: (p: PlayerStats) => number;
  format: (p: PlayerStats) => string;
  sub: (p: PlayerStats) => string;
  /** minimum sample size before a player shows up in a rate-based board */
  eligible?: (p: PlayerStats) => boolean;
};

const BOARDS: Board[] = [
  {
    key: "goals",
    label: "מלך השערים",
    icon: "⚽",
    value: (p) => p.goals,
    format: (p) => `${p.goals}`,
    sub: (p) =>
      `${heCount(p.assists, "בישול אחד", "בישולים")} · ${heCount(p.games_played, "משחק אחד", "משחקים")}`,
  },
  {
    key: "wins",
    label: "אחוז ניצחון",
    icon: "🏆",
    value: (p) => p.win_pct,
    format: (p) => `${p.win_pct}%`,
    sub: (p) => `${p.wins}נ ${p.draws}ת ${p.losses}ה`,
    eligible: (p) => p.games_played >= 3,
  },
  {
    key: "attendance",
    label: "הכי נאמן",
    icon: "📅",
    value: (p) => p.attendance_pct,
    format: (p) => `${p.attendance_pct}%`,
    sub: (p) => `${p.matches_attended} מתוך ${p.total_matches_since_joining} ערבים`,
    eligible: (p) => p.total_matches_since_joining >= 1,
  },
  {
    key: "rating",
    label: "דירוג ביצועים",
    icon: "⭐",
    value: (p) => Number(p.avg_rating),
    format: (p) => Number(p.avg_rating).toFixed(1),
    sub: (p) => heCount(p.rating_count, "דירוג אחד", "דירוגים"),
    eligible: (p) => p.rating_count >= 3,
  },
  {
    key: "mvp",
    label: "שחקן המשחק",
    icon: "🌟",
    value: (p) => p.mvp_count,
    format: (p) => `${p.mvp_count}`,
    sub: (p) => heCount(p.games_played, "משחק אחד", "משחקים"),
  },
];

const MEDALS = ["🥇", "🥈", "🥉"];

export default function Leaderboard({ stats }: { stats: PlayerStats[] }) {
  const [boardKey, setBoardKey] = useState(BOARDS[0].key);
  const board = BOARDS.find((b) => b.key === boardKey)!;

  const rows = stats
    .filter((p) => (board.eligible ? board.eligible(p) : true))
    .filter((p) => board.value(p) > 0)
    .sort((a, b) => board.value(b) - board.value(a));

  const max = rows.length ? board.value(rows[0]) : 0;

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {BOARDS.map((b) => (
          <button
            key={b.key}
            onClick={() => setBoardKey(b.key)}
            className={cn(
              "chip shrink-0 whitespace-nowrap px-3 py-2",
              boardKey === b.key
                ? "bg-pitch-500 text-ink-950"
                : "border border-white/15 bg-white/5 text-slate-300"
            )}
          >
            {b.icon} {b.label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={board.icon}
          title="אין עדיין נתונים"
          hint="הטבלה תתמלא אחרי כמה משחקים"
        />
      ) : (
        <ol className="card divide-y divide-white/5 overflow-hidden">
          {rows.map((p, i) => (
            <li key={p.player_id}>
              <Link
                href={`/player/${p.player_id}`}
                className="relative flex items-center gap-3 px-4 py-3 transition hover:bg-white/5"
              >
                <span
                  className="absolute inset-y-0 right-0 bg-pitch-500/[0.07]"
                  style={{ width: max ? `${(board.value(p) / max) * 100}%` : 0 }}
                />
                <span className="relative z-10 w-6 text-center text-sm font-black tabular-nums text-slate-500">
                  {MEDALS[i] ?? i + 1}
                </span>
                <Avatar name={displayName(p)} url={p.avatar_url} size={36} />
                <div className="relative z-10 min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {displayName(p)}
                    {!p.is_active && <span className="text-slate-600"> · לא פעיל</span>}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">{board.sub(p)}</p>
                </div>
                <span className="relative z-10 text-lg font-black tabular-nums text-pitch-400">
                  {board.format(p)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {board.eligible && (
        <p className="text-center text-xs text-slate-600">
          {board.key === "wins" && "מוצגים שחקנים עם 3 משחקים ומעלה"}
          {board.key === "rating" && "מוצגים שחקנים עם 3 דירוגים ומעלה"}
          {board.key === "attendance" && "מחושב מהמשחקים שהתקיימו מאז שהצטרפת"}
        </p>
      )}
    </div>
  );
}
