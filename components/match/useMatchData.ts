"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { HubData, RegistrationRow, TeamRow } from "./types";
import type { Game, Goal, Match } from "@/lib/types";

export function useMatchData(matchId: string) {
  const supabase = useRef(createClient()).current;
  const [data, setData] = useState<HubData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [matchRes, regRes, teamRes, gameRes] = await Promise.all([
      supabase.from("matches").select("*").eq("id", matchId).single(),
      supabase
        .from("registrations")
        .select("*, players(*)")
        .eq("match_id", matchId)
        // queue_pos is handed out one at a time by the database, so every
        // phone sorts the list into exactly the same order
        .order("queue_pos"),
      supabase
        .from("teams")
        .select(
          "*, team_members(id, player_id, guest_reg_id, players(*), guest:registrations!team_members_guest_reg_id_fkey(id, guest_name))"
        )
        .eq("match_id", matchId)
        .order("created_at"),
      supabase.from("games").select("*").eq("match_id", matchId).order("game_order"),
    ]);

    const games = (gameRes.data ?? []) as Game[];
    let goals: Goal[] = [];
    if (games.length) {
      const { data: g } = await supabase
        .from("goals")
        .select("*")
        .in(
          "game_id",
          games.map((x) => x.id)
        )
        .order("created_at");
      goals = (g ?? []) as Goal[];
    }

    if (matchRes.data) {
      setData({
        match: matchRes.data as Match,
        registrations: (regRes.data ?? []) as RegistrationRow[],
        teams: (teamRes.data ?? []) as TeamRow[],
        games,
        goals,
      });
    }
    setLoading(false);
  }, [matchId, supabase]);

  useEffect(() => {
    load();
  }, [load]);

  // live updates from everyone else standing around the pitch
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const bump = () => {
      clearTimeout(timer);
      timer = setTimeout(load, 220);
    };

    // narrowed to this night where the row carries a match_id: twenty people
    // registering at once is twenty events, and every phone with a match page
    // open would otherwise reload for all of them, for every night at once
    const here = `match_id=eq.${matchId}`;
    const channel = supabase
      .channel(`match:${matchId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "registrations", filter: here },
        bump
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "teams", filter: here }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "games", filter: here }, bump)
      // these two hang off a team / a game, so the night is not on the row
      .on("postgres_changes", { event: "*", schema: "public", table: "team_members" }, bump)
      .on("postgres_changes", { event: "*", schema: "public", table: "goals" }, bump)
      .subscribe();

    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [matchId, supabase, load]);

  return { data, loading, reload: load, supabase };
}
