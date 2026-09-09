import type { Position } from "./types";

export type SplitMode = "random" | "balanced";

/**
 * Anyone who can fill a squad slot. Registered members carry their own rating;
 * guests have no profile, so they join as an average outfield player.
 */
export type SplitInput = {
  /** player id for a member, registration id for a guest */
  key: string;
  isGuest: boolean;
  name: string;
  skill_rating: number;
  position: Position;
};

export const GUEST_RATING = 5.5;

/** The shirts the group actually owns. A team is named for its colour. */
export const TEAM_PRESETS = [
  { name: "לבנים", color: "#e5e7eb" },
  { name: "שחורים", color: "#1f2937" },
  { name: "אדומים", color: "#ef4444" },
  { name: "כחולים", color: "#3b82f6" },
  { name: "צהובים", color: "#eab308" },
  { name: "ירוקים", color: "#22c55e" },
];

export function teamPreset(index: number) {
  return TEAM_PRESETS[index % TEAM_PRESETS.length];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const avg = (t: SplitInput[]) =>
  t.length === 0 ? 0 : t.reduce((s, p) => s + Number(p.skill_rating), 0) / t.length;

/** Spread of team averages - lower is more balanced. */
export function balanceScore(teams: SplitInput[][]) {
  const avgs = teams.map(avg);
  return Math.max(...avgs) - Math.min(...avgs);
}

function dealRoundRobin(players: SplitInput[], numTeams: number): SplitInput[][] {
  const teams: SplitInput[][] = Array.from({ length: numTeams }, () => []);
  players.forEach((p, i) => teams[i % numTeams].push(p));
  return teams;
}

/** Snake draft: 0,1,2,2,1,0,0,1,2... keeps team sizes and strength close. */
function snakeDraft(players: SplitInput[], numTeams: number): SplitInput[][] {
  const teams: SplitInput[][] = Array.from({ length: numTeams }, () => []);
  let idx = 0;
  let dir = 1;
  for (const p of players) {
    teams[idx].push(p);
    if (dir === 1 && idx === numTeams - 1) dir = -1;
    else if (dir === -1 && idx === 0) dir = 1;
    else idx += dir;
  }
  return teams;
}

/** Local search: swap pairs across teams while it improves the balance score. */
function optimize(teams: SplitInput[][], rounds = 400): SplitInput[][] {
  const best = teams.map((t) => [...t]);
  let bestScore = balanceScore(best);

  for (let r = 0; r < rounds && bestScore > 0.01; r++) {
    let improved = false;
    for (let a = 0; a < best.length; a++) {
      for (let b = a + 1; b < best.length; b++) {
        for (let i = 0; i < best[a].length; i++) {
          for (let j = 0; j < best[b].length; j++) {
            // never move the only goalkeeper off a team
            const pa = best[a][i];
            const pb = best[b][j];
            if (pa.position === "GK" && pb.position !== "GK") continue;
            if (pb.position === "GK" && pa.position !== "GK") continue;

            [best[a][i], best[b][j]] = [pb, pa];
            const score = balanceScore(best);
            if (score < bestScore - 0.001) {
              bestScore = score;
              improved = true;
            } else {
              [best[a][i], best[b][j]] = [pa, pb];
            }
          }
        }
      }
    }
    if (!improved) break;
  }
  return best;
}

/**
 * Split registered players into `numTeams` teams.
 * - "random"   : pure shuffle, everyone gets a different lineup every week.
 * - "balanced" : goalkeepers spread first, then snake draft by rating + local optimisation.
 */
export function splitTeams(
  players: SplitInput[],
  numTeams: number,
  mode: SplitMode = "random"
): SplitInput[][] {
  if (numTeams < 2) return [players];
  if (players.length === 0) return Array.from({ length: numTeams }, () => []);

  if (mode === "random") {
    return dealRoundRobin(shuffle(players), numTeams);
  }

  const keepers = shuffle(players.filter((p) => p.position === "GK"));
  const rest = players.filter((p) => p.position !== "GK");

  const teams: SplitInput[][] = Array.from({ length: numTeams }, () => []);
  keepers.forEach((k, i) => teams[i % numTeams].push(k));

  // sort by rating, break ties randomly so identical ratings do not always land the same way
  const ranked = shuffle(rest).sort((a, b) => Number(b.skill_rating) - Number(a.skill_rating));
  const drafted = snakeDraft(ranked, numTeams);

  // merge the goalkeeper seeding with the draft, smallest team gets the next pick
  drafted.forEach((group, i) => teams[i].push(...group));

  return optimize(teams);
}
