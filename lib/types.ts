export type Position = "GK" | "DEF" | "MID" | "ATT";
export type Tier = "A" | "B" | "C";
export type MatchStatus = "open" | "closed" | "teams" | "live" | "finished" | "cancelled";
export type RegStatus = "in" | "out";
export type GameStatus = "pending" | "live" | "paused" | "finished";
export type ApprovalStatus = "pending" | "approved" | "rejected";

export type Player = {
  id: string;
  full_name: string;
  nickname: string | null;
  phone: string | null;
  avatar_url: string | null;
  position: Position;
  skill_rating: number;
  tier: Tier;
  is_admin: boolean;
  is_active: boolean;
  approval_status: ApprovalStatus;
  approved_at: string | null;
  approved_by: string | null;
  joined_at: string;
};

export type Match = {
  id: string;
  match_date: string;
  location: string | null;
  status: MatchStatus;
  max_players: number;
  team_size: number;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  /** registration accepts names only between these two moments */
  registration_opens_at: string | null;
  registration_closes_at: string | null;
};

export type Registration = {
  id: string;
  match_id: string;
  /** null for a guest, who has no account */
  player_id: string | null;
  status: RegStatus;
  attended: boolean | null;
  is_guest: boolean;
  guest_name: string | null;
  note: string | null;
  created_at: string;
  /** when they joined - reset when a player drops out and comes back */
  joined_at: string;
  /** place in the queue, handed out by the database under a per-match lock */
  queue_pos: number;
  players?: Player;
};

/** The league's recurring registration rule, one row for everyone. */
export type LeagueSettings = {
  id: boolean;
  /** 0 = Sunday */
  reg_open_weekday: number;
  reg_open_time: string;
  /** how long before kickoff the list stops taking names */
  reg_close_lead_mins: number;
  updated_at: string;
  updated_by: string | null;
};

export type Team = {
  id: string;
  match_id: string;
  name: string;
  color: string;
};

export type Game = {
  id: string;
  match_id: string;
  team_a_id: string;
  team_b_id: string;
  score_a: number;
  score_b: number;
  status: GameStatus;
  duration_seconds: number;
  /** Length of the extra time played on a draw; 0 means the game has none. */
  overtime_seconds: number;
  /** Latched when regulation ended level, so extra time survives a goal. */
  overtime_started: boolean;
  started_at: string | null;
  ended_at: string | null;
  elapsed_seconds: number;
  game_order: number;
};

export type Goal = {
  id: string;
  game_id: string;
  team_id: string;
  player_id: string | null;
  assist_id: string | null;
  guest_reg_id: string | null;
  guest_assist_id: string | null;
  minute: number | null;
  is_own_goal: boolean;
  created_at: string;
};

export type PlayerStats = {
  player_id: string;
  full_name: string;
  nickname: string | null;
  avatar_url: string | null;
  position: Position;
  tier: Tier;
  skill_rating: number;
  is_active: boolean;
  joined_at: string;
  matches_registered: number;
  matches_attended: number;
  total_matches_since_joining: number;
  attendance_pct: number;
  wins: number;
  draws: number;
  losses: number;
  games_played: number;
  win_pct: number;
  goals: number;
  assists: number;
  avg_rating: number;
  rating_count: number;
  mvp_count: number;
  last_attended: string | null;
};
