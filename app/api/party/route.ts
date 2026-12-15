import { createHash, createHmac, randomInt, randomUUID } from "node:crypto";
import { metric } from "@vercel/functions";
import { dateInZone, parseScore } from "@/lib/games";
import {
  isManualOnlyGame,
  drawTieWheel,
  firstPlaceFinalists,
  wheelDuration,
  type PartyGame,
  isRoundOpen,
  isStickerColor,
  parseManualScore,
  partyGames,
  phase,
  roomCodePattern,
  validPlayTimes,
  defaultPlaySeconds,
  setupDurations,
  type SetupDuration,
  type RoomView,
} from "@/lib/party";
import {
  insertRoom,
  readRoom,
  roomLifetime,
  saveRoom,
  type PartyState,
} from "@/lib/party-store";

const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const tokenPattern = /^[a-f0-9-]{36}$/;
const maxPlayers = 24;
const hostActions = ["start", "reveal", "live", "answer", "advance-wheel"];
const headers = { "Cache-Control": "no-store" };
class PartyError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function credential(token: string) {
  if (!tokenPattern.test(token))
    throw new PartyError("Join the room first.", 401);
  return createHash("sha256").update(token).digest("hex");
}

function getCode(value: unknown) {
  const code = typeof value === "string" ? value.trim().toUpperCase() : "";
  if (!roomCodePattern.test(code))
    throw new PartyError("Enter a six-character room code.");
  return code;
}

function identity(room: PartyState, key: string) {
  return {
    isHost: room.host === key,
    playerId: room.players.find((p) => p.credential === key)?.id ?? null,
  };
}

// Rooms already open when per-game timers shipped may lack the new fields.
function finished(room: PartyState) {
  return (
    room.finished ||
    (!room.wheel &&
      !!room.lineup &&
      room.lineup.length === room.rounds.length &&
      room.rounds.at(-1)?.closedAt != null)
  );
}

function view(room: PartyState, key: string, revision: number): RoomView {
  const now = Date.now();
  const { isHost, playerId } = identity(room, key);
  const wheel =
    room.wheel?.kind === "winner" && now >= room.wheel.spunAt + wheelDuration
      ? undefined
      : room.wheel;
  if (!isHost && !playerId) throw new PartyError("Join the room first.", 401);
  const active = room.rounds.at(-1);
  const liveRound =
    active?.live && isRoundOpen(phase(active, now)) ? active : undefined;
  const liveOffers = liveRound
    ? liveRound.offers.filter((offer) => isHost || offer.playerId === playerId)
    : [];
  const turnUrl = process.env.PARTY_TURN_URL;
  const turnSecret = process.env.PARTY_TURN_SECRET;
  const relay =
    liveRound &&
    turnUrl &&
    turnSecret &&
    (isHost || liveRound.playerIds.includes(playerId ?? ""))
      ? (() => {
          const username = `${Math.ceil(liveRound.endsAt / 1000) + 120}:${room.code}-${playerId ?? "host"}`;
          return {
            urls: turnUrl,
            username,
            credential: createHmac("sha1", turnSecret)
              .update(username)
              .digest("base64"),
          };
        })()
      : undefined;
  return {
    liveOffers,
    revision,
    relay,
    code: room.code,
    serverTime: now,
    expiresAt: room.expiresAt,
    isHost,
    playerId,
    finished: !wheel && finished(room),
    wheel,
    winnerId: wheel ? undefined : room.winnerId,
    playSeconds:
      room.playSeconds ?? room.lineup?.map(() => defaultPlaySeconds) ?? [],
    lineup: room.lineup ?? null,
    players: room.players.map(({ id, name, stickerColor }) => ({
      id,
      name,
      stickerColor,
    })),
    rounds: room.rounds.map(
      ({ offers: _offers, puzzleKey: _puzzleKey, ...round }) => {
        const stage = phase(round, now);
        return {
          ...round,
          ownScore:
            round.scores.find((entry) => entry.playerId === playerId)?.score ??
            null,
          submittedIds: round.scores.map((score) => score.playerId),
          phase: stage,
          scores: stage === "revealed" ? round.scores : [],
          sharing: isRoundOpen(stage) ? round.sharing : [],
        };
      },
    ),
  };
}

function response(body: unknown, status = 200) {
  return Response.json(body, { status, headers });
}

function failure(error: unknown) {
  if (error instanceof PartyError)
    return response({ error: error.message }, error.status);
  console.error("Party request failed", error);
  return response(
    { error: "The Gauntlet server is unavailable. Try again." },
    503,
  );
}

async function currentRoom(code: string) {
  const current = await readRoom(code);
  if (!current || current.state.expiresAt <= Date.now())
    throw new PartyError("This room was not found or has expired.", 404);
  return current;
}

export async function GET(request: Request) {
  try {
    const code = getCode(new URL(request.url).searchParams.get("code"));
    const key = credential(
      request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "",
    );
    const { state, version } = await currentRoom(code);
    return response(view(state, key, version));
  } catch (error) {
    return failure(error);
  }
}

function startRound(
  room: PartyState,
  game: PartyGame,
  seconds: number,
  playerIds: string[],
  now: number,
  tiebreaker = false,
) {
  const startsAt = now + (room.setupSeconds ?? setupDurations[0]) * 1000;
  room.rounds.push({
    id: randomUUID(),
    game,
    date: dateInZone(new Date(startsAt)),
    startsAt,
    endsAt: startsAt + seconds * 1000,
    closedAt: null,
    playerIds,
    tiebreaker,
    sharing: [],
    scores: [],
    live: false,
    offers: [],
  });
}

function change(
  room: PartyState,
  key: string,
  action: string,
  body: Record<string, unknown>,
  now: number,
) {
  const actor = identity(room, key);
  const round = room.rounds.at(-1);
  const stage = round && phase(round, now);
  const open = isRoundOpen(stage);
  const unrevealed = round && stage !== "revealed";
  if (action === "join") {
    if (actor.playerId) return false;
    if (actor.isHost)
      throw new PartyError(
        "Use a separate player session to join as a contestant.",
      );
    if (finished(room) || room.wheel || round?.tiebreaker || unrevealed)
      throw new PartyError("This room accepts players between rounds.");
    if (room.players.length >= maxPlayers)
      throw new PartyError("The room is full.");
    const name =
      typeof body.name === "string"
        ? body.name.trim().replace(/\s+/g, " ")
        : "";
    if (!name || name.length > 24 || /[\p{C}]/u.test(name))
      throw new PartyError("Enter a nickname of 1–24 characters.");
    if (room.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      throw new PartyError("That nickname is taken.");
    room.players.push({ id: randomUUID(), name, credential: key });
    return true;
  }
  if (!actor.isHost && !actor.playerId)
    throw new PartyError("Join the room first.", 401);
  if (hostActions.includes(action) && !actor.isHost)
    throw new PartyError("Only the host can do that.", 403);
  if (action === "sticker-color") {
    const player = room.players.find((seat) => seat.id === actor.playerId);
    if (!player)
      throw new PartyError("Only players can choose a sticker color.", 403);
    if (round || room.finished)
      throw new PartyError("Sticker colors lock when play starts.", 409);
    if (!isStickerColor(body.color))
      throw new PartyError("Choose a sticker color.");
    if (player.stickerColor === body.color) return false;
    player.stickerColor = body.color;
    return true;
  }
  if (action === "start") {
    if (body.seconds !== undefined)
      throw new PartyError(
        "Set play times for the entire lineup before starting.",
        409,
      );
    if (finished(room) || room.wheel || unrevealed || !room.players.length)
      throw new PartyError(
        "A round can start once players have joined and any previous results have been revealed.",
      );
    const index = room.rounds.length;
    if (body.roundIndex !== index)
      throw new PartyError(
        "The room has advanced. Check the current round.",
        409,
      );

    if (!room.lineup) {
      const upcoming: unknown = body.lineup;
      const played = room.rounds.map((item) => item.game);
      const setupSeconds = body.setupSeconds as SetupDuration;
      if (
        !Array.isArray(upcoming) ||
        !upcoming.length ||
        upcoming.length > partyGames.length ||
        upcoming.some(
          (game) => !partyGames.includes(game) || played.includes(game),
        ) ||
        new Set(upcoming).size !== upcoming.length
      ) {
        throw new PartyError(
          "Choose at least one game for the lineup. Each game can be played once.",
        );
      }
      if (!setupDurations.includes(setupSeconds))
        throw new PartyError("Choose a setup time.");
      if (!validPlayTimes(body.playSeconds, upcoming.length))
        throw new PartyError("Choose a valid play time for each game.");
      room.playSeconds = [
        ...played.map(() => defaultPlaySeconds),
        ...body.playSeconds,
      ];
      room.lineup = [...played, ...upcoming];
      room.setupSeconds = setupSeconds;
    } else if (
      body.lineup !== undefined ||
      body.setupSeconds !== undefined ||
      body.playSeconds !== undefined
    ) {
      throw new PartyError(
        "The lineup and all timers are locked after the first round starts.",
        409,
      );
    }

    const game = room.lineup[index];
    if (!game) throw new PartyError("The lineup is complete.", 409);
    const seconds = room.playSeconds?.[index] ?? defaultPlaySeconds;
    startRound(
      room,
      game,
      seconds,
      room.players.map((player) => player.id),
      now,
    );
    return true;
  }
  if (!round || round.id !== body.roundId)
    throw new PartyError("That round is over.", 409);
  if (action === "advance-wheel") {
    const wheel = room.wheel;
    if (wheel?.kind !== "game" || now < wheel.spunAt + wheelDuration)
      throw new PartyError("Wait for the wheel to finish.", 409);
    delete room.wheel;
    startRound(
      room,
      wheel.options[wheel.selected],
      defaultPlaySeconds,
      wheel.finalists,
      now,
      true,
    );
    return true;
  }
  if (action === "reveal") {
    if (!unrevealed) return false;
    round.closedAt = now;
    if (round.tiebreaker || room.rounds.length === room.lineup?.length) {
      const leaders = firstPlaceFinalists(room);
      if (leaders.length > 1) {
        room.wheel = drawTieWheel(
          leaders,
          room.lineup ?? [],
          room.rounds,
          now,
          randomInt,
        );
        if (room.wheel.kind === "winner") {
          room.winnerId = room.wheel.options[room.wheel.selected];
          room.finished = true;
        }
      } else {
        room.winnerId = leaders[0];
        room.finished = true;
      }
    }
    round.offers = [];
    return true;
  }
  if (isManualOnlyGame(round.game) && action !== "manual-result")
    throw new PartyError("Enter your score manually for this game.", 409);
  if (action === "live") {
    if (!open || typeof body.active !== "boolean" || round.live === body.active)
      return false;
    round.live = body.active;
    if (!round.live) round.offers = [];
    return true;
  }
  if (action === "answer" || action === "offer") {
    if (!open || !round.live) return false;
    if (
      typeof body.id !== "string" ||
      !tokenPattern.test(body.id) ||
      typeof body.sdp !== "string" ||
      body.sdp.length > 16_000 ||
      !body.sdp.startsWith("v=0")
    ) {
      throw new PartyError("Invalid live video connection.");
    }
    if (action === "answer") {
      const offer = round.offers.find((item) => item.id === body.id);
      if (!offer || offer.answer) return false;
      offer.answer = body.sdp;
      return true;
    }
    if (!actor.playerId || !round.sharing.includes(actor.playerId))
      throw new PartyError("Connect your game tab first.", 409);
    if (round.offers.some((item) => item.id === body.id)) return false;
    round.offers = round.offers.filter(
      (item) => item.playerId !== actor.playerId,
    );
    round.offers.push({
      id: body.id,
      playerId: actor.playerId,
      offer: body.sdp,
    });
    return true;
  }
  const playerId = actor.playerId;
  if (!playerId || !round.playerIds.includes(playerId))
    throw new PartyError("You are not playing this round.", 403);
  if (action === "sharing") {
    if (!open || round.scores.some((entry) => entry.playerId === playerId))
      return false;
    const sharing = round.sharing.includes(playerId);
    if (typeof body.active !== "boolean" || sharing === body.active)
      return false;
    if (body.active) round.sharing.push(playerId);
    else {
      round.sharing = round.sharing.filter((id) => id !== playerId);
      round.offers = round.offers.filter((item) => item.playerId !== playerId);
    }
    return true;
  }
  if (action === "result" || action === "manual-result") {
    if (round.scores.some((score) => score.playerId === playerId)) return false;
    if (stage !== "playing")
      throw new PartyError("This round is not accepting scores.", 409);
    let score;
    if (action === "manual-result") {
      score = parseManualScore(round.game, body.score);
      if (score === null)
        throw new PartyError("Enter a valid score for this game.");
    } else {
      if (!round.sharing.includes(playerId))
        throw new PartyError("Connect your game tab first.", 409);
      if (typeof body.raw !== "string" || body.raw.length > 400)
        throw new PartyError("Invalid capture result.");
      let result;
      try {
        result = parseScore(body.raw, round.date);
      } catch {
        throw new PartyError(
          "The detected result does not match this daily puzzle.",
        );
      }
      if (result.game !== round.game)
        throw new PartyError("The detected result belongs to another game.");
      if (round.puzzleKey && round.puzzleKey !== result.puzzleKey) {
        throw new PartyError(
          "The detected puzzle route does not match this round.",
        );
      }
      round.puzzleKey = result.puzzleKey;
      score = result.score;
    }
    round.scores.push({ playerId, score });
    round.sharing = round.sharing.filter((id) => id !== playerId);
    round.offers = round.offers.filter((offer) => offer.playerId !== playerId);
    return true;
  }
  throw new PartyError("Unknown room action.");
}

export async function POST(request: Request) {
  let operation = "unknown";
  let status = 200;
  const started = performance.now();
  try {
    if (Number(request.headers.get("content-length")) > 24000)
      throw new PartyError("Request is too large.", 413);
    const json = await request.text();
    if (json.length > 24000) throw new PartyError("Request is too large.", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(json);
    } catch {
      throw new PartyError("Invalid room request.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new PartyError("Invalid room request.");
    const action = typeof body.action === "string" ? body.action : "";
    if (
      [
        "create",
        "join",
        "sticker-color",
        "advance-wheel",
        "start",
        "reveal",
        "result",
        "manual-result",
        "sharing",
        "live",
        "offer",
        "answer",
      ].includes(action)
    )
      operation = action;
    const key = credential(
      request.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "",
    );
    if (action === "create") {
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = Array.from(
          { length: 6 },
          () => alphabet[randomInt(alphabet.length)],
        ).join("");
        const state: PartyState = {
          code,
          expiresAt: Date.now() + roomLifetime,
          host: key,
          players: [],
          rounds: [],
          finished: false,
        };
        if (await insertRoom(state)) return response(view(state, key, 0));
      }
      throw new PartyError("Could not allocate a room code. Try again.", 503);
    }
    const code = getCode(body.code);
    for (let attempt = 0; attempt < 8; attempt++) {
      const { state: previous, version } = await currentRoom(code);
      const state = structuredClone(previous);
      const changed = change(state, key, action, body, Date.now());
      if (!changed) return response(view(state, key, version));
      if (await saveRoom(state, version))
        return response(view(state, key, version + 1));
      await new Promise((resolve) => setTimeout(resolve, randomInt(15, 75)));
    }
    throw new PartyError("The room is busy. Try again.", 503);
  } catch (error) {
    const result = failure(error);
    status = result.status;
    return result;
  } finally {
    const attributes = {
      operation,
      outcome: status < 400 ? "ok" : status < 500 ? "invalid" : "error",
    };
    metric("party_mutation", 1, attributes);
    metric("party_mutation_ms", performance.now() - started, attributes);
  }
}
