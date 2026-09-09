/**
 * A kick-off reads the same wherever the code happens to be running.
 *
 * A timestamp carries no timezone, so toLocale* answers in the zone of
 * whatever process is asking. The match screen is a client component and asks
 * from a browser in Israel; the history list is a server component and asks
 * from Vercel, which runs in UTC. That is how one 21:00 kick-off came out as
 * 18:00 in the history - and it is invisible on a laptop in Israel, where both
 * answers agree.
 *
 * So this asks from four zones at once, in four child processes, and insists
 * they all answer with the clock on the pitch.
 *
 *   npm run test:clock
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ZONES = ["UTC", "Asia/Jerusalem", "America/New_York", "Australia/Sydney", "Pacific/Kiritimati"];

/** Israel is UTC+3 in summer and UTC+2 in winter, and the day rolls at midnight there. */
const CASES = [
  {
    what: "the night that started this - 21:00 in Israel, stored as 18:00Z",
    iso: "2026-09-15T18:00:00Z",
    day: "יום שלישי",
    date: "15.9.2026",
    time: "21:00",
  },
  {
    what: "winter, when the offset drops to +2",
    iso: "2026-01-13T19:00:00Z",
    day: "יום שלישי",
    date: "13.1.2026",
    time: "21:00",
  },
  {
    what: "a kick-off past midnight, where even the weekday differs by zone",
    iso: "2026-09-15T21:30:00Z",
    day: "יום רביעי",
    date: "16.9.2026",
    time: "00:30",
  },
];

const out = mkdtempSync(join(tmpdir(), "bw-clock-"));
let checks = 0;
function check(cond, what, detail) {
  if (!cond) throw new Error(`${what}${detail ? `\n    ${detail}` : ""}`);
  checks++;
  console.log(`  ok  ${what}`);
}

try {
  const req = createRequire(import.meta.url);
  execFileSync(
    process.execPath,
    [req.resolve("typescript/bin/tsc"), "lib/utils.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022"],
    { stdio: "pipe" }
  );

  const script = `
    const { formatMatchDate, formatDateTime, formatShortDate } = require(${JSON.stringify(
      join(out, "utils.js")
    )});
    const isos = ${JSON.stringify(CASES.map((c) => c.iso))};
    console.log(JSON.stringify(isos.map((iso) => ({
      ...formatMatchDate(iso),
      dateTime: formatDateTime(iso),
      short: formatShortDate(iso),
    }))));
  `;

  const answers = {};
  for (const tz of ZONES) {
    answers[tz] = JSON.parse(
      execFileSync(process.execPath, ["-e", script], {
        env: { ...process.env, TZ: tz },
        encoding: "utf8",
      })
    );
  }

  for (const [i, c] of CASES.entries()) {
    console.log(`\n${c.what}\n`);
    for (const tz of ZONES) {
      const got = answers[tz][i];
      check(
        got.day === c.day && got.date === c.date && got.time === c.time,
        `a process in ${tz} reads it as ${c.day}, ${c.date} at ${c.time}`,
        `got ${got.day}, ${got.date} at ${got.time}`
      );
    }
    const shapes = new Set(ZONES.map((tz) => JSON.stringify(answers[tz][i])));
    check(shapes.size === 1, "and all five agree, down to every string they build", [...shapes].join("\n    "));
  }

  // the string the history card actually prints
  console.log("\nthe pieces the screens use\n");
  const utc = answers.UTC[0];
  check(utc.full === "יום שלישי, 15.9.2026 בשעה 21:00", "formatMatchDate().full", utc.full);
  check(utc.dateTime === "יום שלישי, 15.9 בשעה 21:00", "formatDateTime()", utc.dateTime);
  check(utc.short === "15.9", "formatShortDate()", utc.short);

  console.log(`\nPASS - ${checks} checks\n`);
} catch (e) {
  console.error(`\nFAIL - ${e.stdout?.toString() || e.message}\n`);
  process.exitCode = 1;
} finally {
  rmSync(out, { recursive: true, force: true });
}
