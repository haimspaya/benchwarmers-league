import type { Game, Goal, Match, Player, Registration, Team } from "@/lib/types";
import { GUEST_RATING, type SplitInput } from "@/lib/teamSplit";

export type RegistrationRow = Registration & { players: Player | null };

export type SquadSlot = {
  id: string;
  player_id: string | null;
  guest_reg_id: string | null;
  players: Player | null;
  guest: { id: string; guest_name: string | null } | null;
};

export type TeamRow = Team & { team_members: SquadSlot[] };

export type HubData = {
  match: Match;
  registrations: RegistrationRow[];
  teams: TeamRow[];
  games: Game[];
  goals: Goal[];
};

/**
 * Everyone who actually has a squad place for this match night, members and
 * guests alike - the confirmed list, not the waitlist behind it. Order
 * matters: "in" rows queue up in registration order, so the cut at
 * `maxPlayers` has to happen before we touch the list any other way.
 */
export function participantsOf(
  registrations: RegistrationRow[],
  maxPlayers: number
): SplitInput[] {
  return registrations
    .filter((r) => r.status === "in")
    .slice(0, maxPlayers)
    .map((r) =>
      r.is_guest
        ? {
            key: r.id,
            isGuest: true,
            name: r.guest_name || "אורח",
            skill_rating: GUEST_RATING,
            position: "MID" as const,
          }
        : r.players && {
            key: r.players.id,
            isGuest: false,
            name: r.players.nickname?.trim() || r.players.full_name,
            skill_rating: Number(r.players.skill_rating),
            position: r.players.position,
          }
    )
    .filter(Boolean) as SplitInput[];
}

/** A squad slot rendered uniformly, whether it holds a member or a guest. */
export function slotInfo(slot: SquadSlot) {
  if (slot.players) {
    return {
      key: slot.players.id,
      isGuest: false,
      name: slot.players.nickname?.trim() || slot.players.full_name,
      avatar: slot.players.avatar_url,
      position: slot.players.position,
      rating: Number(slot.players.skill_rating),
    };
  }
  return {
    key: slot.guest_reg_id ?? slot.id,
    isGuest: true,
    name: slot.guest?.guest_name || "אורח",
    avatar: null as string | null,
    position: "MID" as const,
    rating: GUEST_RATING,
  };
}

export type { Game, Goal, Match, Player, Registration, Team };
