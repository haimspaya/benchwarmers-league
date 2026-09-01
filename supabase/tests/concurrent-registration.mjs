/**
 * Twenty phones, one second.
 *
 * The thing worth testing about registration is not that twenty rows get
 * written - they always did - but that the twenty come out in ONE order,
 * the same order on every phone, with nobody sharing a place. This drives
 * the real API with twenty real signed-in users, all firing at once.
 *
 *   npm run test:registration
 *
 * It needs the project's service role key, read from SUPABASE_SERVICE_ROLE_KEY in
 * the environment or in .env.local (which is gitignored).
 *
 * It creates a throwaway match night and twenty throwaway accounts on the
 * project in .env.local, and deletes both on the way out - including when
 * an assertion fails. Point it at a staging project if you have one.
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const PLAYERS = 20;
const MAX_PLAYERS = 15; // twenty arrivals for fifteen places: the boundary
const PHONE_PREFIX = "05099"; // reserved for this test: 05099xxxxx
const PASSWORD = "concurrency-test-pw";
const EMAIL_OF = (phone) => `${phone}@benchwarmers.local`;

// ---------- wiring ----------
const env = Object.fromEntries(
  readFileSync(new URL("../../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trimStart().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);
const PROJECT_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON_KEY = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// the key never belongs in the repo, but .env.local is gitignored, so it is
// a fine place to keep it next to the two public ones
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

function abort(msg) {
  console.error(`\n${msg}\n`);
  process.exit(1);
}
if (!PROJECT_URL || !ANON_KEY) abort("no NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY in .env.local");
if (!SERVICE_KEY)
  abort(
    "no service role key. Add SUPABASE_SERVICE_ROLE_KEY=... to .env.local, or set it in " +
      "the environment. Supabase dashboard > Project Settings > API keys > service_role."
  );

const admin = createClient(PROJECT_URL, SERVICE_KEY, { auth: { persistSession: false } });

let checks = 0;
function check(cond, what, detail) {
  if (!cond) throw new Error(`${what}${detail ? `\n    ${detail}` : ""}`);
  checks++;
  console.log(`  ok  ${what}`);
}

// ---------- setup ----------
const HOUR = 3600_000;

async function createMatch(label) {
  const { data, error } = await admin
    .from("matches")
    .insert({
      match_date: new Date(Date.now() + 7 * 24 * HOUR).toISOString(),
      location: `[test] ${label}`,
      status: "open",
      max_players: MAX_PLAYERS,
      registration_opens_at: new Date(Date.now() - HOUR).toISOString(),
      registration_closes_at: new Date(Date.now() + HOUR).toISOString(),
    })
    .select()
    .single();
  if (error) throw new Error(`could not create the test match: ${error.message}`);
  return data;
}

async function createPlayers() {
  const phones = Array.from(
    { length: PLAYERS },
    (_, i) => PHONE_PREFIX + String(i).padStart(5, "0")
  );

  // never touch an account that is not ours
  const { data: clash } = await admin.from("players").select("id").in("phone", phones);
  if (clash?.length)
    throw new Error(`real accounts already hold ${PHONE_PREFIX}* numbers - change PHONE_PREFIX`);

  const users = [];
  for (const phone of phones) {
    const { data, error } = await admin.auth.admin.createUser({
      email: EMAIL_OF(phone),
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { phone, full_name: `Test ${phone.slice(-3)}` },
    });
    if (error) throw new Error(`could not create ${phone}: ${error.message}`);
    users.push({ id: data.user.id, phone });
  }

  // handle_new_user leaves everyone but the very first account pending
  const { error } = await admin
    .from("players")
    .update({ approval_status: "approved", approved_at: new Date().toISOString() })
    .in(
      "id",
      users.map((u) => u.id)
    );
  if (error) throw new Error(`could not approve the test players: ${error.message}`);

  // one signed-in browser per player, warmed up so the twenty requests that
  // matter are not staggered by twenty TLS handshakes
  return Promise.all(
    users.map(async (u) => {
      const client = createClient(PROJECT_URL, ANON_KEY, { auth: { persistSession: false } });
      const { error } = await client.auth.signInWithPassword({
        email: EMAIL_OF(u.phone),
        password: PASSWORD,
      });
      if (error) throw new Error(`could not sign in ${u.phone}: ${error.message}`);
      await client.from("players").select("id").limit(1);
      return { ...u, client };
    })
  );
}

/** Exactly what the button in RegistrationTab sends. */
const joinAs = (p, matchId, status = "in") =>
  p.client
    .from("registrations")
    .upsert({ match_id: matchId, player_id: p.id, status }, { onConflict: "match_id,player_id" });

async function listQueue(matchId) {
  const { data, error } = await admin
    .from("registrations")
    .select("id, player_id, status, queue_pos")
    .eq("match_id", matchId)
    .order("queue_pos");
  if (error) throw new Error(error.message);
  return data;
}

// ---------- the tests ----------
async function run(match, players) {
  console.log(`\n${PLAYERS} players register at once, for ${MAX_PLAYERS} places\n`);

  const results = await Promise.all(players.map((p) => joinAs(p, match.id)));
  const failed = results
    .map((r, i) => r.error && `${players[i].phone}: ${r.error.message}`)
    .filter(Boolean);
  check(failed.length === 0, `all ${PLAYERS} registrations were accepted`, failed.join("\n    "));

  const queue = await listQueue(match.id);
  check(queue.length === PLAYERS, `${PLAYERS} rows on the list, no more and no fewer`, `got ${queue.length}`);

  const positions = queue.map((r) => r.queue_pos);
  check(
    new Set(positions).size === PLAYERS,
    "every player holds a place of their own",
    `positions: ${positions.join(", ")}`
  );
  check(
    positions.every((p, i) => p === i + 1),
    `the places run 1..${PLAYERS} with no gaps`,
    `positions: ${positions.join(", ")}`
  );
  check(new Set(queue.map((r) => r.player_id)).size === PLAYERS, "nobody got onto the list twice");

  // the point of the whole exercise: the same list on every phone, every
  // time it is drawn
  const shape = (rows) => rows.map((r) => r.id).join(",");
  const reads = await Promise.all(Array.from({ length: 10 }, () => listQueue(match.id)));
  check(
    reads.every((r) => shape(r) === shape(queue)),
    "ten separate reads return the list in the identical order"
  );

  const confirmed = queue.slice(0, MAX_PLAYERS);
  const waitlist = queue.slice(MAX_PLAYERS);
  check(
    confirmed.length === MAX_PLAYERS && waitlist.length === PLAYERS - MAX_PLAYERS,
    `${MAX_PLAYERS} are in, ${PLAYERS - MAX_PLAYERS} are waiting`
  );
  check(
    !confirmed.some((c) => waitlist.some((w) => w.player_id === c.player_id)),
    "no player is both in the squad and on the waitlist"
  );

  // a second tap while the first one is still in the air.
  //
  // Whoever holds the first place - which is emphatically not players[0]:
  // the twenty requests raced, so the order they came out in has nothing to
  // do with the order they were fired in. Everything below is keyed off the
  // queue, never off the array.
  const tapper = players.find((p) => p.id === queue[0].player_id);
  const tapperPos = queue[0].queue_pos;
  const taps = await Promise.all(Array.from({ length: 5 }, () => joinAs(tapper, match.id)));
  check(
    taps.every((t) => !t.error),
    "five simultaneous taps from one player are all accepted",
    taps.map((t) => t.error?.message).filter(Boolean).join("\n    ")
  );
  const afterTaps = await listQueue(match.id);
  check(
    afterTaps.length === PLAYERS &&
      afterTaps.filter((r) => r.player_id === tapper.id).length === 1,
    "and leave that player holding exactly one row",
    `list is ${afterTaps.length} rows`
  );
  check(
    afterTaps.find((r) => r.player_id === tapper.id).queue_pos === tapperPos,
    "and do not move them in the queue"
  );

  // dropping out gives the place up: the sixteenth moves in, and coming
  // back joins the end
  await joinAs(tapper, match.id, "out");
  let going = (await listQueue(match.id)).filter((r) => r.status === "in");
  check(
    going.length === PLAYERS - 1 &&
      going[MAX_PLAYERS - 1].player_id === queue[MAX_PLAYERS].player_id,
    "when a player in the squad drops out, the first on the waitlist moves up"
  );

  await joinAs(tapper, match.id, "in");
  going = (await listQueue(match.id)).filter((r) => r.status === "in");
  check(
    going[going.length - 1].player_id === tapper.id,
    "and coming back puts them at the end of the queue, behind everyone"
  );
  check(
    new Set(going.map((r) => r.queue_pos)).size === going.length,
    "the places are still one to a player after the shuffle"
  );

  // twenty at once again, this time with the arrivals slightly smeared,
  // which is what a real Thursday looks like
  const second = await createMatch("concurrent registration, second night");
  const staggered = await Promise.all(
    players.map(
      (p, i) => new Promise((resolve) => setTimeout(() => resolve(joinAs(p, second.id)), i % 3))
    )
  );
  check(
    staggered.every((s) => !s.error),
    "a second night takes twenty arrivals just as cleanly",
    staggered.map((s) => s.error?.message).filter(Boolean).join("\n    ")
  );
  const q2 = await listQueue(second.id);
  check(
    q2.length === PLAYERS && q2.every((r, i) => r.queue_pos === i + 1),
    `and hands out 1..${PLAYERS} there too`,
    `positions: ${q2.map((r) => r.queue_pos).join(", ")}`
  );

  // ---------- what an admin may do to a row that is not theirs ----------
  const boss = players.find((p) => p.id !== q2[0].player_id);
  await admin.from("players").update({ is_admin: true }).eq("id", boss.id);

  const victim = q2.find((r) => r.player_id !== boss.id);
  const behind = q2.filter((r) => r.queue_pos > victim.queue_pos);

  // a member cannot: the row belongs to whoever took it
  const bystander = players.find((p) => p.id !== boss.id && p.id !== victim.player_id);
  await bystander.client.from("registrations").delete().eq("id", victim.id);
  check(
    (await listQueue(second.id)).some((r) => r.id === victim.id),
    "a member cannot remove somebody else from the list"
  );

  // an admin can, and the place goes with the row
  const { error: removeErr } = await boss.client
    .from("registrations")
    .delete()
    .eq("id", victim.id);
  check(!removeErr, "an admin removes a registered player", removeErr?.message);

  const afterRemoval = await listQueue(second.id);
  check(
    afterRemoval.length === PLAYERS - 1 && !afterRemoval.some((r) => r.id === victim.id),
    "the row is gone, and only that one"
  );
  check(
    behind.every((b) => afterRemoval.find((r) => r.id === b.id)?.queue_pos === b.queue_pos),
    "everyone behind keeps their number and simply moves up a place"
  );
  check(
    afterRemoval.filter((r) => r.status === "in").length === PLAYERS - 1,
    `which puts ${PLAYERS - 1 - MAX_PLAYERS} on the waitlist instead of ${PLAYERS - MAX_PLAYERS}`
  );

  // ---------- and to a whole night ----------
  await bystander.client.from("matches").delete().eq("id", second.id);
  const { data: stillThere } = await admin.from("matches").select("id").eq("id", second.id);
  check(stillThere.length === 1, "a member cannot delete a match night");

  const { error: nightErr } = await boss.client.from("matches").delete().eq("id", second.id);
  check(!nightErr, "an admin deletes a match night", nightErr?.message);
  const { data: gone } = await admin.from("matches").select("id").eq("id", second.id);
  check(gone.length === 0, "the night is gone from the history");
  check(
    (await listQueue(second.id)).length === 0,
    "and its registrations went with it"
  );

  return [second.id];
}

// ---------- go ----------
let match;
let players = [];
let extraMatches = [];
try {
  console.log(`project: ${PROJECT_URL}`);
  match = await createMatch("concurrent registration");
  players = await createPlayers();
  extraMatches = await run(match, players);
  console.log(`\nPASS - ${checks} checks\n`);
} catch (e) {
  console.error(`\nFAIL - ${e.message}\n`);
  process.exitCode = 1;
} finally {
  for (const id of [match?.id, ...extraMatches].filter(Boolean)) {
    await admin.from("matches").delete().eq("id", id); // registrations cascade
  }
  for (const p of players) await admin.auth.admin.deleteUser(p.id); // players cascade
  console.log("cleaned up the test match and accounts");
}
