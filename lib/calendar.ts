/**
 * "Add to calendar" for a match night.
 *
 * The file is a plain .ics, which every phone calendar understands, and it
 * carries its own VALARM - a Google Calendar link cannot, and the half-hour
 * heads-up is the whole point of the button.
 */

import { formatDateTime } from "@/lib/utils";
import type { Match } from "@/lib/types";

/** How long before kick-off the phone buzzes. */
export const REMINDER_MINUTES = 30;

/** The night runs longer than one game; two hours is the usual span. */
const EVENT_DURATION_MINUTES = 120;

const LEAGUE_NAME = "ליגת השכונה";

/** ICS wants UTC, basic format: 20260827T180000Z */
function stamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

/** Commas, semicolons and backslashes are ICS syntax inside a value. */
function escapeText(text: string) {
  return text.replace(/([\\,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
}

/**
 * Content lines are capped at 75 octets and Hebrew costs two apiece, so the
 * fold has to count bytes rather than characters. A continuation line starts
 * with a space, which spends one of its own 75.
 */
function fold(line: string) {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let bytes = 0;

  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

/**
 * One VEVENT for the night. The UID is derived from the match, so a player who
 * presses the button twice - or after the admin moved the time - updates the
 * event they already have instead of collecting duplicates.
 */
export function buildMatchIcs(match: Match) {
  const start = new Date(match.match_date);
  const end = new Date(start.getTime() + EVENT_DURATION_MINUTES * 60_000);

  const description = [
    `נרשמת למשחק של ${LEAGUE_NAME}.`,
    match.location ? `מיקום: ${match.location}` : null,
    match.notes || null,
  ]
    .filter(Boolean)
    .join("\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Benchwarmers//Match//HE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:match-${match.id}@benchwarmers`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeText(`⚽ ${LEAGUE_NAME}`)}`,
    match.location ? `LOCATION:${escapeText(match.location)}` : null,
    `DESCRIPTION:${escapeText(description)}`,
    "STATUS:CONFIRMED",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `TRIGGER:-PT${REMINDER_MINUTES}M`,
    `DESCRIPTION:${escapeText(`${LEAGUE_NAME} מתחיל בעוד חצי שעה ⚽`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].filter(Boolean) as string[];

  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Hand the .ics to the phone, which offers to put it in the calendar. */
export function downloadIcs(match: Match) {
  const blob = new Blob([buildMatchIcs(match)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `benchwarmers-${match.match_date.slice(0, 10)}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** "יום חמישי, 27.8 בשעה 21:00" - reused in the button's own caption. */
export function matchWhen(match: Match) {
  return formatDateTime(match.match_date);
}
