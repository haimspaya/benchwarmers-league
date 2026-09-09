/**
 * The message that goes out when a place is freed.
 *
 * Nobody proofreads a link: an Israeli number in the wrong shape, or text
 * that loses its line breaks on the way through a URL, both look fine right
 * up until WhatsApp opens on somebody's phone with nothing in it. So the two
 * pure pieces - the number and the text - are checked here.
 *
 *   npm run test:whatsapp
 *
 * lib/ is TypeScript, so this compiles the three files it needs into the
 * scratch directory first; nothing is written inside the project.
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const out = mkdtempSync(join(tmpdir(), "bw-whatsapp-"));

let checks = 0;
function check(cond, what, detail) {
  if (!cond) throw new Error(`${what}${detail ? `\n    ${detail}` : ""}`);
  checks++;
  console.log(`  ok  ${what}`);
}

try {
  // node runs the compiler directly: npx is a shell script on Windows and
  // cannot be spawned without one. The output is commonjs because the scratch
  // directory has no package.json, so plain .js there is what require() wants
  // - and tsc's ES output would leave extensionless imports node cannot follow.
  const req = createRequire(import.meta.url);
  execFileSync(
    process.execPath,
    [
      req.resolve("typescript/bin/tsc"),
      "lib/whatsapp.ts",
      "--outDir",
      out,
      "--module",
      "commonjs",
      "--target",
      "es2022",
    ],
    { stdio: "pipe" }
  );

  const { promotionMessage, whatsappLink } = req(join(out, "whatsapp.js"));
  const { toWhatsApp } = req(join(out, "phone.js"));

  // ---------- the number ----------
  console.log("\nthe number wa.me is given\n");
  for (const [typed, expected] of [
    ["0501234567", "972501234567"],
    ["050-123 4567", "972501234567"],
    ["+972 50-1234567", "972501234567"],
    ["972501234567", "972501234567"],
    ["50-1234567", "972501234567"], // typed without the leading zero
  ]) {
    check(toWhatsApp(typed) === expected, `"${typed}" becomes ${expected}`, `got ${toWhatsApp(typed)}`);
  }
  for (const bad of [null, undefined, "", "123", "03-6543210", "0501234"]) {
    check(toWhatsApp(bad) === null, `${JSON.stringify(bad)} is refused rather than half-built`);
  }

  // ---------- the message ----------
  console.log("\nthe message itself\n");
  const match = {
    id: "m",
    match_date: "2026-09-17T20:30:00+03:00",
    location: "מגרש בית ספר",
    status: "open",
    max_players: 15,
    team_size: 6,
    notes: null,
    created_by: null,
    created_at: "",
    registration_opens_at: null,
    registration_closes_at: null,
  };
  const player = { full_name: "דני כהן", nickname: "דנצ׳ו", phone: "050-123 4567" };

  const mine = promotionMessage(match, player, false);
  check(mine.includes("נכנסת לרשימה במקומי"), "a player giving their place up says it is theirs");
  check(mine.includes("דנצ׳ו"), "it greets them by the name they are called on the pitch");
  check(mine.includes("מגרש בית ספר"), "it carries the location");
  check(/17\.9\.2026|17\.09\.2026/.test(mine), "it carries the date", mine);
  check(mine.includes("20:30"), "it carries the kick-off time", mine);
  check(mine.includes("חמישי"), "and the day of the week", mine);

  const theirs = promotionMessage(match, player, true);
  check(
    theirs.includes("התפנה מקום") && !theirs.includes("במקומי"),
    "an admin clearing someone else's place does not claim it was theirs"
  );

  const noPlace = promotionMessage({ ...match, location: null }, player, false);
  check(!noPlace.includes("📍"), "a night with no location leaves the line out entirely");

  // ---------- the link ----------
  console.log("\nthe link\n");
  const link = whatsappLink(player.phone, mine);
  check(link.startsWith("https://wa.me/972501234567?text="), "it points at the right number", link);
  check(
    decodeURIComponent(link.split("?text=")[1]) === mine,
    "the message survives the round trip through the URL, line breaks and all"
  );
  check(!/[\s\n]/.test(link), "and the link itself carries no raw spaces or newlines");
  check(whatsappLink(null, mine) === null, "no number means no button rather than a dead one");

  console.log(`\nPASS - ${checks} checks\n`);
} catch (e) {
  console.error(`\nFAIL - ${e.stdout?.toString() || e.message}\n`);
  process.exitCode = 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}
