/**
 * The app has no way to reach anybody: accounts are a phone number and a
 * password, and nothing is ever sent anywhere. But the phone that just freed
 * a place is already in someone's hand with WhatsApp on it, so instead of
 * notifying, the app writes the message and hands it over ready to send.
 */
import { toWhatsApp } from "./phone";
import { formatMatchDate } from "./utils";
import type { Match, Player } from "./types";

/** "you're in, in my place" - with the night spelled out, so nobody has to ask. */
export function promotionMessage(match: Match, player: Player, byAdmin: boolean) {
  const when = formatMatchDate(match.match_date);
  // addressed straight to the player, so it greets them the way the pitch
  // does, not the way the roster lists them
  const greeting = player.nickname?.trim() || player.full_name;
  return [
    `היי ${greeting} 👋`,
    byAdmin ? "שים לב — התפנה מקום ונכנסת לסגל!" : "שים לב — נכנסת לרשימה במקומי!",
    "",
    `⚽ ${when.day}, ${when.date}`,
    `🕗 בשעה ${when.time}`,
    ...(match.location ? [`📍 ${match.location}`] : []),
    "",
    "אתה בסגל עכשיו. נתראה במגרש!",
  ].join("\n");
}

/**
 * The wa.me link that opens WhatsApp with the message already typed. null when
 * the number is not one WhatsApp could reach, so the caller can say so rather
 * than offer a button that goes nowhere.
 */
export function whatsappLink(phone: string | null | undefined, text: string) {
  const number = toWhatsApp(phone);
  return number ? `https://wa.me/${number}?text=${encodeURIComponent(text)}` : null;
}

/**
 * The roster, laid out for pasting into the group chat once teams are set:
 * who is on which shirt, for the night in question. Unlike `promotionMessage`
 * this has no one phone to send to, so it is built to be copied instead.
 */
export function teamsMessage(
  match: Match,
  teams: { name: string; members: { name: string }[] }[]
) {
  const when = formatMatchDate(match.match_date);
  return [
    `⚽ חלוקת קבוצות ל${when.day}, ${when.date}`,
    `🕗 בשעה ${when.time}`,
    ...(match.location ? [`📍 ${match.location}`] : []),
    "",
    ...teams.flatMap((team) => [
      `*${team.name}*`,
      ...(team.members.length
        ? team.members.map((m, i) => `${i + 1}. ${m.name}`)
        : ["(ריק)"]),
      "",
    ]),
  ]
    .join("\n")
    .trim();
}
