import type { Game } from "./games";

export const partyGames = [
  "krillion",
  "chainle",
  "farflung",
  "animillion",
  "maptap",
  "linkdle",
  "travle",
] as const satisfies readonly Game[];
export type PartyGame = (typeof partyGames)[number];

export const manualScoreRules = {
  krillion: { label: "Final score", min: 0, max: 700 },
  chainle: { label: "Final score", min: 0, max: 5000 },
  farflung: { label: "Distance (km)", min: 0, max: 500 },
  animillion: { label: "Floor reached", min: 0, max: 700 },
  maptap: { label: "Final score", min: 0, max: 1000 },
  linkdle: { label: "Jumps", min: 1, max: 2147483647 },
  travle: { label: "Extra guesses (+N)", min: 0, max: 2147483647 },
} satisfies Record<PartyGame, { label: string; min: number; max: number }>;

export function parseManualScore(game: PartyGame, input: unknown) {
  if (typeof input !== "string" || input.length > 24) return null;
  const value = input.trim();
  const digits = game === "travle" ? value.replace(/^\+/, "") : value;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(digits)) return null;
  const score = Number(digits.replaceAll(",", ""));
  const { min, max } = manualScoreRules[game];
  return score >= min && score <= max ? score : null;
}

export const setupDurations = [30, 60, 120, 180, 300] as const;
export type SetupDuration = (typeof setupDurations)[number];
export const roundDurations = [120, 180, 300, 480, 600] as const;
export type PlayDuration = (typeof roundDurations)[number];
export const defaultPlaySeconds: PlayDuration = 300;
const scoresMs = 8_000;

// Use the same reveal timestamp on every device, including after a reload.
export function resultStage(
  closedAt: number | null | undefined,
  finished: boolean,
  now: number,
) {
  if (closedAt == null) return null;
  const finalAt = closedAt + scoresMs;
  if (finished && now >= finalAt)
    return { screen: "final", until: null } as const;
  return { screen: "scores", until: finished ? finalAt : null } as const;
}

export function validPlayTimes(
  times: unknown,
  count: number,
): times is PlayDuration[] {
  return (
    Array.isArray(times) &&
    times.length === count &&
    times.every((time) => roundDurations.includes(time))
  );
}

export const roomCodePattern = /^[A-HJ-NP-Z2-9]{6}$/;

export type Seat = { id: string; name: string };
export type RoundPhase =
  "countdown" | "playing" | "awaiting-reveal" | "revealed";
export type PartyScore = { playerId: string; score: number };
export type Round = {
  id: string;
  game: PartyGame;
  date: string;
  startsAt: number;
  endsAt: number;
  closedAt: number | null;
  playerIds: string[];
  sharing: string[];
  live: boolean;
  scores: PartyScore[];
};

export type LiveOffer = {
  id: string;
  playerId: string;
  offer: string;
  answer?: string;
};

export type PartyRelay = { urls: string; username: string; credential: string };

export type RoomView = {
  code: string;
  serverTime: number;
  revision: number;
  relay?: PartyRelay;
  expiresAt: number;
  isHost: boolean;
  playerId: string | null;
  finished: boolean;
  lineup: PartyGame[] | null;
  playSeconds: PlayDuration[];
  players: Seat[];
  liveOffers: LiveOffer[];
  rounds: (Round & {
    submittedIds: string[];
    ownScore: number | null;
    phase: RoundPhase;
  })[];
};

export type Credentials = { code: string; token: string };

export function phase(round: Round, now: number): RoundPhase {
  if (round.closedAt !== null) return "revealed";
  if (now >= round.endsAt || round.scores.length === round.playerIds.length) {
    return "awaiting-reveal";
  }
  return now < round.startsAt ? "countdown" : "playing";
}

export function isRoundOpen(phase: RoundPhase | undefined) {
  return phase === "countdown" || phase === "playing";
}

export function rankRound(round: Pick<Round, "game" | "scores" | "playerIds">) {
  const direction =
    round.game === "linkdle" || round.game === "travle" ? 1 : -1;
  const sorted = [...round.scores].sort(
    (a, b) => direction * (a.score - b.score),
  );
  let rank = 1;
  return sorted.map((entry, index) => {
    if (index && sorted[index - 1].score !== entry.score) rank = index + 1;
    return { ...entry, rank, points: round.playerIds.length - rank + 1 };
  });
}

export function partyStandings(room: RoomView) {
  const totals = room.players.map((seat) => ({ ...seat, points: 0 }));
  for (const round of room.rounds) {
    if (round.phase !== "revealed") continue;
    for (const result of rankRound(round)) {
      const player = totals.find((seat) => seat.id === result.playerId);
      if (player) player.points += result.points;
    }
  }
  return totals.sort(
    (a, b) => b.points - a.points || a.name.localeCompare(b.name),
  );
}

// Standings are sorted highest first. Tied players share a reveal.
export function finalRevealDelays(standings: readonly { points: number }[]) {
  const places = [...new Set(standings.map(({ points }) => points))].reverse();
  const delays = new Map<number, number>();
  let elapsed = 0;
  places.forEach((points, index) => {
    elapsed += 500 + (1500 * index) / Math.max(1, places.length - 1);
    delays.set(points, Math.round(elapsed));
  });
  return delays;
}
