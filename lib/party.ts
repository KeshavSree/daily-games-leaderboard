import { formatScore, gameLinks, gameNames, type Game } from "./games";

export const partyGames = [
  "krillion",
  "chainle",
  "farflung",
  "animillion",
  "maptap",
  "linkdle",
  "travle",
  "perceptle",
  "fermi",
] as const satisfies readonly (Game | "perceptle" | "fermi")[];
export type PartyGame = (typeof partyGames)[number];

export const partyGameNames: Record<PartyGame, string> = {
  ...gameNames,
  perceptle: "Perceptle",
  fermi: "Fermi.gg",
};

export const partyGameLinks: Record<PartyGame, string> = {
  ...gameLinks,
  perceptle: "https://perceptle.com/",
  fermi: "https://fermi.gg/",
};

export function formatPartyScore(game: PartyGame, score: number) {
  if (game === "fermi")
    return `${score.toLocaleString("en-US", { maximumFractionDigits: 20 })}×`;
  if (game === "perceptle") return `${score}/100`;
  return formatScore(game, score);
}

export const manualScoreRules = {
  krillion: { label: "Final score", min: 0, max: 700 },
  chainle: { label: "Final score", min: 0, max: 5000 },
  farflung: { label: "Distance (km)", min: 0, max: 500 },
  animillion: { label: "Floor reached", min: 0, max: 700 },
  maptap: { label: "Final score", min: 0, max: 1000 },
  linkdle: { label: "Jumps", min: 1, max: 2147483647 },
  travle: { label: "Extra guesses (+N)", min: 0, max: 2147483647 },
  perceptle: { label: "Final score (out of 100)", min: 0, max: 100 },
  fermi: {
    label: "Daily score multiplier",
    min: 1,
    max: Number.MAX_SAFE_INTEGER,
  },
} satisfies Record<PartyGame, { label: string; min: number; max: number }>;

export function parseManualScore(game: PartyGame, input: unknown) {
  if (typeof input !== "string" || input.length > 24) return null;
  const value = input.trim();
  const digits =
    game === "fermi"
      ? value.replace(/[ \t]*[×x]$/i, "")
      : game === "travle"
        ? value.replace(/^\+/, "")
        : value;
  const pattern =
    game === "fermi"
      ? /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/
      : /^(?:\d+|\d{1,3}(?:,\d{3})+)$/;
  if (!pattern.test(digits)) return null;
  const score = Number(digits.replaceAll(",", ""));
  const { min, max } = manualScoreRules[game];
  return score >= min && score <= max ? score : null;
}

export const setupDurations = [30, 60, 120, 180, 300] as const;
export type SetupDuration = (typeof setupDurations)[number];
export const roundDurations = [120, 180, 300, 480, 600] as const;
export type PlayDuration = (typeof roundDurations)[number];
export const defaultPlaySeconds: PlayDuration = 300;
export function resultStage(
  closedAt: number | null | undefined,
  finished: boolean,
) {
  if (finished) return "final";
  return closedAt == null ? null : "scores";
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

export const stickerColors = {
  Orange: "#ff934b",
  Blue: "#65c8ff",
  Lime: "#b4e65a",
  Pink: "#ff72aa",
  Gold: "#ffd250",
  Lavender: "#bd9bff",
} as const;
export type StickerColor = keyof typeof stickerColors;
export const stickerDefaults = new Map<string, StickerColor>([
  ["bisti", "Blue"],
  ["caleb", "Orange"],
  ["karthik", "Blue"],
  ["keshav", "Lime"],
  ["shivani", "Pink"],
  ["yohann", "Gold"],
  ["sehej", "Lavender"],
  ["marvin", "Orange"],
  ["advait", "Lime"],
  ["soumish", "Lavender"],
]);
export function stickerKey(name?: string) {
  const key = name?.trim().toLowerCase() ?? "";
  return key === "sounish" ? "soumish" : key;
}
export function stickerImagePath(key: string) {
  return `/player-stickers/${key}.webp`;
}
export function isStickerColor(color: unknown): color is StickerColor {
  return typeof color === "string" && Object.hasOwn(stickerColors, color);
}
export type Seat = { id: string; name: string; stickerColor?: StickerColor };
export type RoundPhase =
  "countdown" | "playing" | "awaiting-reveal" | "revealed";
export type PartyScore = { playerId: string; score: number };
export const wheelDuration = 3200;
export type TieWheel = {
  finalists: string[];
  selected: number;
  spunAt: number;
} & (
  { kind: "game"; options: PartyGame[] } | { kind: "winner"; options: string[] }
);

export type Round = {
  tiebreaker?: boolean;
  id: string;
  game: PartyGame;
  date: string;
  startsAt: number;
  endsAt: number;
  closedAt: number | null;
  playerIds: string[];
  scores: PartyScore[];
};

export type RoomView = {
  code: string;
  serverTime: number;
  revision: number;
  expiresAt: number;
  isHost: boolean;
  playerId: string | null;
  finished: boolean;
  wheel?: TieWheel;
  winnerId?: string;
  lineup: PartyGame[] | null;
  playSeconds: PlayDuration[];
  players: Seat[];
  rounds: ReturnType<typeof roundView>[];
};

export type Credentials = { code: string; token: string };

export function phase(round: Round, now: number): RoundPhase {
  if (round.closedAt !== null) return "revealed";
  if (now >= round.endsAt || round.scores.length === round.playerIds.length) {
    return "awaiting-reveal";
  }
  return now < round.startsAt ? "countdown" : "playing";
}

// Project stored rounds explicitly. Older rooms can contain private video signaling data.
export function roundView(round: Round, playerId: string | null, now: number) {
  const stage = phase(round, now);
  return {
    id: round.id,
    game: round.game,
    date: round.date,
    tiebreaker: round.tiebreaker,
    startsAt: round.startsAt,
    endsAt: round.endsAt,
    closedAt: round.closedAt,
    playerIds: round.playerIds,
    phase: stage,
    ownScore:
      round.scores.find((entry) => entry.playerId === playerId)?.score ?? null,
    submittedIds: round.scores.map((entry) => entry.playerId),
    scores: stage === "revealed" ? round.scores : [],
  };
}

export function isRoundOpen(phase: RoundPhase | undefined) {
  return phase === "countdown" || phase === "playing";
}

export function rankRound(round: Pick<Round, "game" | "scores" | "playerIds">) {
  const direction =
    round.game === "linkdle" ||
    round.game === "travle" ||
    round.game === "fermi"
      ? 1
      : -1;
  const sorted = [...round.scores].sort(
    (a, b) => direction * (a.score - b.score),
  );
  let rank = 1;
  return sorted.map((entry, index) => {
    if (index && sorted[index - 1].score !== entry.score) rank = index + 1;
    return { ...entry, rank, points: round.playerIds.length - rank + 1 };
  });
}

type StandingsRoom = { players: Seat[]; rounds: Round[]; winnerId?: string };

export function partyStandings(room: StandingsRoom) {
  const totals = room.players.map(({ id, name, stickerColor }) => ({
    id,
    name,
    stickerColor,
    points: 0,
  }));
  const tieRanks: Map<string, number>[] = [];
  for (const round of room.rounds) {
    if (round.closedAt == null) continue;
    const ranked = rankRound(round);
    if (round.tiebreaker) {
      tieRanks.push(new Map(ranked.map((row) => [row.playerId, row.rank])));
      continue;
    }
    for (const result of ranked) {
      const player = totals.find((seat) => seat.id === result.playerId);
      if (player) player.points += result.points;
    }
  }
  return totals.sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    if (a.id === room.winnerId) return -1;
    if (b.id === room.winnerId) return 1;
    for (const ranks of tieRanks) {
      const difference =
        (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity);
      if (difference) return difference;
    }
    return a.name.localeCompare(b.name);
  });
}

export function firstPlaceFinalists(room: StandingsRoom) {
  const round = room.rounds.at(-1);
  if (round?.tiebreaker) {
    const leaders = rankRound(round).filter((row) => row.rank === 1);
    return leaders.length
      ? leaders.map((row) => row.playerId)
      : round.playerIds;
  }
  const standings = partyStandings(room);
  return standings
    .filter((row) => row.points > 0 && row.points === standings[0].points)
    .map((row) => row.id);
}

export function drawTieWheel(
  finalists: string[],
  lineup: PartyGame[],
  rounds: Round[],
  spunAt: number,
  pick: (count: number) => number,
): TieWheel {
  const unused = partyGames.filter(
    (game) =>
      !lineup.includes(game) && !rounds.some((round) => round.game === game),
  );
  return unused.length
    ? {
        kind: "game",
        options: unused,
        selected: pick(unused.length),
        finalists,
        spunAt,
      }
    : {
        kind: "winner",
        options: finalists,
        selected: pick(finalists.length),
        finalists,
        spunAt,
      };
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
