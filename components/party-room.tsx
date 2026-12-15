"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  FinalePrint,
  Landscape,
  ShowTitle,
  Emblem,
  PlayerEmblem,
  Wordmark,
} from "./party-art";
import { ArrowRight, Tv, Copy, LogOut, Crown, Check } from "lucide-react";
import {
  finalRevealDelays,
  wheelDuration,
  type TieWheel,
  formatPartyScore,
  isManualOnlyGame,
  isRoundOpen,
  manualScoreRules,
  parseManualScore,
  partyGameLinks,
  partyGameNames,
  partyGames,
  partyStandings,
  rankRound,
  resultStage,
  stickerColors,
  stickerDefaults,
  type StickerColor,
  roomCodePattern,
  roundDurations,
  defaultPlaySeconds,
  type PlayDuration,
  setupDurations,
  type Credentials,
  type PartyGame,
  type RoomView,
  type SetupDuration,
} from "@/lib/party";
import { scanGameTab, shareGameTab } from "@/lib/party-video";
import { HostFeeds, usePlayerFeed, type RoomMutation } from "./party-live";

const scoreHoldMs = 3800;
const rowMoveMs = 900;

const storageKey = "daily-party-session";

class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request(
  token: string,
  body: Record<string, unknown> | null,
  code = "",
) {
  const response = await fetch(
    body ? "/api/party" : `/api/party?code=${encodeURIComponent(code)}`,
    {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    },
  );
  const data = await response.json();
  if (!response.ok)
    throw new RequestError(
      data.error ?? "The room could not be updated.",
      response.status,
    );
  return data as RoomView;
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "The room could not be updated.";
}

export default function PartyRoom({ initialCode }: { initialCode: string }) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState("");
  const [session, setSession] = useState<Credentials | null>(null);
  const sessionRef = useRef<Credentials | null>(null);
  const [room, setRoom] = useState<RoomView | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(true);
  const [joining, setJoining] = useState(false);
  const [pendingColor, setPendingColor] = useState<StickerColor | null>(null);
  const colorSave = useRef<{ latest: StickerColor } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const reset = setTimeout(() => setCopied(false), 2400);
    return () => clearTimeout(reset);
  }, [copied]);

  const receive = useCallback((value: RoomView) => {
    setConnected(true);
    setRoom((current) => {
      if (current?.code !== value.code) return value;
      if (
        current.revision > value.revision ||
        (current.revision === value.revision &&
          current.serverTime > value.serverTime)
      )
        return current;
      return value;
    });
  }, []);

  const activate = useCallback((credentials: Credentials | null) => {
    colorSave.current = null;
    setPendingColor(null);
    sessionRef.current = credentials;
    setSession(credentials);
    try {
      if (credentials)
        sessionStorage.setItem(storageKey, JSON.stringify(credentials));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* Room remains usable when session storage is blocked. */
    }
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(storageKey) || "null",
      ) as Credentials | null;
      if (
        saved &&
        roomCodePattern.test(saved.code) &&
        typeof saved.token === "string" &&
        (!initialCode || saved.code === initialCode)
      ) {
        sessionRef.current = saved;
        setSession(saved);
      }
    } catch {
      /* A fresh room can still be joined. */
    }
  }, [initialCode]);

  useEffect(() => {
    if (!session) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(credentials: Credentials) {
      try {
        const value = await request(credentials.token, null, credentials.code);
        if (!stopped && sessionRef.current === credentials) receive(value);
      } catch (cause) {
        if (stopped || sessionRef.current !== credentials) return;
        setConnected(false);
        if (
          cause instanceof RequestError &&
          [401, 404].includes(cause.status)
        ) {
          setRoom(null);
          setError(cause.message);
          activate(null);
          return;
        }
      }
      if (!stopped) timer = setTimeout(() => void poll(credentials), 1500);
    }
    const refresh = () => {
      clearTimeout(timer);
      void poll(session);
    };
    timer = setTimeout(refresh, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [session, activate, receive]);

  const mutate: RoomMutation = useCallback(
    async (action, values = {}) => {
      const credentials = sessionRef.current;
      if (!credentials) throw new Error("Join the room first.");
      const value = await request(credentials.token, {
        ...values,
        action,
        code: credentials.code,
      });
      if (sessionRef.current === credentials) receive(value);
      return value;
    },
    [receive],
  );

  async function enter(action: "join" | "create", event?: FormEvent) {
    event?.preventDefault();
    setError("");
    setJoining(true);
    try {
      const token = crypto.randomUUID();
      const value = await request(token, { code, name, action });
      activate({ code: value.code, token });
      receive(value);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setJoining(false);
    }
  }

  function leave() {
    setRoom(null);
    activate(null);
    setError("");
    setCopied(false);
  }

  const current = room?.rounds.at(-1);
  const result = resultStage(current?.closedAt, !!room?.finished);
  const firstPlaceRow = useRef<HTMLLIElement>(null);
  const [announcedRound, setAnnouncedRound] = useState<string | null>(null);
  const finalRoundId = result === "final" ? current?.id : undefined;

  useEffect(() => {
    const row = firstPlaceRow.current;
    if (!finalRoundId || !row) return;
    let active = true;
    let pause: ReturnType<typeof setTimeout>;
    // Reduced-motion rows are already visible. The same pause lets the board lead.
    const reveals = row.getAnimations().map((animation) => animation.finished);
    Promise.allSettled(reveals).then(() => {
      if (active)
        pause = setTimeout(() => setAnnouncedRound(finalRoundId), 350);
    });
    return () => {
      active = false;
      clearTimeout(pause);
    };
  }, [finalRoundId]);

  const ownSeat = room?.players.find((seat) => seat.id === room.playerId);
  const selectedColor =
    pendingColor ??
    ownSeat?.stickerColor ??
    stickerDefaults.get(ownSeat?.name.toLowerCase() ?? "");

  async function chooseColor(color: StickerColor) {
    setPendingColor(color);
    setError("");
    if (colorSave.current) {
      colorSave.current.latest = color;
      return;
    }
    // Save in order so a slower request cannot overwrite a newer pick.
    const save = { latest: color };
    colorSave.current = save;
    while (colorSave.current === save) {
      const choice = save.latest;
      try {
        await mutate("sticker-color", { color: choice });
      } catch (cause) {
        if (colorSave.current === save && save.latest === choice)
          setError(errorMessage(cause));
      }
      if (colorSave.current === save && save.latest === choice) {
        colorSave.current = null;
        setPendingColor(null);
      }
    }
  }

  if (!room)
    return (
      <main className="party-page entrance">
        <div className="welcome">
          <ShowTitle />
          <section className="ticket">
            {error && <p role="alert">{error}</p>}
            {session ? (
              <>
                <p>
                  {connected
                    ? "Rejoining your room…"
                    : "Reconnecting to your room…"}
                </p>
                <button onClick={leave}>Back</button>
              </>
            ) : (
              <>
                <form onSubmit={(event) => void enter("join", event)}>
                  <label>
                    Room code{" "}
                    <input
                      required
                      placeholder="ABC123"
                      autoComplete="off"
                      spellCheck={false}
                      maxLength={6}
                      value={code}
                      onChange={(event) =>
                        setCode(event.target.value.toUpperCase())
                      }
                    />
                  </label>
                  <label>
                    Nickname{" "}
                    <span className="nickname-field">
                      <input
                        required
                        placeholder="Your name"
                        autoComplete="nickname"
                        maxLength={24}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                      />
                      <PlayerEmblem
                        name={name}
                        index={0}
                        showFallback={false}
                        cutout
                      />
                    </span>
                  </label>
                  <button className="primary" disabled={joining}>
                    Join room <ArrowRight />
                  </button>
                </form>

                <button
                  className="host-link"
                  disabled={joining}
                  onClick={() => void enter("create")}
                >
                  <Tv size={21} /> Host a room
                </button>
              </>
            )}
          </section>
        </div>
      </main>
    );

  const showBoard = result === "scores" && !room.wheel;
  const finale = result === "final";
  const liveRound = current && current.phase !== "revealed";
  const standings = current
    ? partyStandings(room)
    : room.players.map((player) => ({ ...player, points: 0 }));
  const winners = standings.filter((p) =>
    room.winnerId
      ? p.id === room.winnerId
      : p.points > 0 && p.points === standings[0].points,
  );
  const revealDelays = finale ? finalRevealDelays(standings) : undefined;
  const topDelay = revealDelays?.get(standings[0]?.points) ?? 0;
  const winnerDelay =
    topDelay +
    (room.winnerId && standings[1]?.points === standings[0]?.points ? 1500 : 0);
  const roster = (
    <section
      className={standings.length > 8 ? "roster crowded" : "roster"}
      key={room.finished ? "final" : "roster"}
    >
      <h2>
        {room.finished
          ? "Final standings"
          : room.rounds.length
            ? "Standings"
            : "Players"}
      </h2>
      {room.players.length ? (
        <ol>
          {standings.map((player, seat) => (
            <li
              key={player.id}
              ref={finale && seat === 0 ? firstPlaceRow : undefined}
              style={{
                animationDelay:
                  (finale && player.id === room.winnerId
                    ? winnerDelay
                    : (revealDelays?.get(player.points) ??
                      Math.min(8, seat) * 55)) + "ms",
              }}
            >
              <PlayerEmblem
                name={player.name}
                color={
                  player.id === room.playerId && !current
                    ? selectedColor
                    : player.stickerColor
                }
                index={room.players.findIndex((p) => p.id === player.id)}
              />
              <span>
                {room.finished &&
                  winners.some((winner) => winner.id === player.id) && (
                    <Crown size={22} />
                  )}{" "}
                {player.name}
              </span>
              {room.rounds.length > 0 && <strong>{player.points} pts</strong>}
            </li>
          ))}
        </ol>
      ) : (
        <div className="empty">
          <Emblem index={2} />
          <p>Share the room code to bring players in.</p>
        </div>
      )}
    </section>
  );
  return (
    <main
      data-game={current?.game}
      className={`party-page studio ${showBoard ? "board" : ""} ${finale ? "final" : (current?.phase ?? "lobby")}`}
    >
      {finale && <FinalePrint />}
      {current?.phase === "countdown" && <Landscape />}
      <div
        aria-hidden
        className="sweep"
        key={current?.id + ":" + (result ?? current?.phase)}
      >
        {["#ed5935", "#ef914b", "#f1a1ab", "#f7cf79", "#9bc8bc", "#b3c679"].map(
          (color, i) => (
            <i
              key={color}
              style={{ background: color, animationDelay: i * 0.045 + "s" }}
            />
          ),
        )}
      </div>
      <div className="stage">
        <header>
          <h1>
            <small>Room code</small> {room.code}
          </h1>

          <div className="room-actions">
            {room.isHost && !room.finished && (
              <button
                onClick={() => {
                  void navigator.clipboard
                    .writeText(`${location.origin}/?room=${room.code}`)
                    .then(
                      () => setCopied(true),
                      () => setError("Could not copy the room link."),
                    );
                }}
              >
                {copied ? <Check size={17} /> : <Copy size={17} />}
                <span aria-live="polite">
                  {copied ? "Join link copied" : "Copy join link"}
                </span>
              </button>
            )}
            <button onClick={leave}>
              <LogOut size={17} /> Leave
            </button>
          </div>
        </header>
        {current && !room.isHost && (
          <p className="my-seat">
            Playing as{" "}
            {room.players.find((player) => player.id === room.playerId)?.name}
          </p>
        )}
        {!current && <Wordmark />}
        {!connected && (
          <p role="status">Connection interrupted. Reconnecting…</p>
        )}
        {error && <p role="alert">{error}</p>}
        {!current && !room.isHost && (
          <p>
            Playing as{" "}
            {room.players.find((player) => player.id === room.playerId)?.name}.
            Waiting for the host.
          </p>
        )}
        {!current && ownSeat && !room.finished && (
          <fieldset className="sticker-picker">
            <legend>Sticker outline</legend>
            {(Object.keys(stickerColors) as StickerColor[]).map((color) => (
              <button
                key={color}
                type="button"
                title={color}
                aria-label={color}
                aria-pressed={selectedColor === color}
                style={{ backgroundColor: stickerColors[color] }}
                onClick={() => void chooseColor(color)}
              />
            ))}
          </fieldset>
        )}
        {room.lineup &&
          room.lineup.length > 1 &&
          !room.finished &&
          !room.wheel &&
          !current?.tiebreaker && (
            <section className="lineup" aria-label="Game lineup">
              <ol>
                {room.lineup.map((game, index) => (
                  <li
                    key={game}
                    aria-current={
                      index === room.rounds.length - 1 ? "step" : undefined
                    }
                  >
                    {partyGameNames[game]}
                  </li>
                ))}
              </ol>
            </section>
          )}
        <div className="broadcast">
          {finale && (
            <section
              className="champions"
              data-pending={
                winners.length > 0 && announcedRound !== finalRoundId
              }
            >
              <Wordmark />
              <h2>
                {winners.length > 1
                  ? "Joint winners"
                  : winners.length
                    ? "Winner"
                    : "No scores"}
              </h2>
              <div>
                {winners.map((winner) => (
                  <div key={winner.id}>
                    <PlayerEmblem
                      name={winner.name}
                      color={winner.stickerColor}
                      index={room.players.findIndex((p) => p.id === winner.id)}
                    />
                    <strong>{winner.name}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}
          {room.wheel && current && (
            <TieSpinner
              key={current.id}
              wheel={room.wheel}
              room={room}
              roundId={current.id}
              mutate={mutate}
            />
          )}
          {showBoard && current && (
            <ScoreBoard key={current.id} room={room} round={current} />
          )}
          {liveRound && !finale && (
            <CurrentRound
              key={current.id}
              room={room}
              round={current}
              mutate={mutate}
            />
          )}
          {room.isHost && !room.finished && !room.wheel && (
            <HostControls room={room} mutate={mutate} />
          )}
          {liveRound ? (
            <details className="score-peek">
              <summary>Standings</summary>
              {roster}
            </details>
          ) : (
            (!current || finale) && roster
          )}
        </div>
      </div>
    </main>
  );
}

function HostControls({
  room,
  mutate,
}: {
  room: RoomView;
  mutate: RoomMutation;
}) {
  const setup = useRef<HTMLDialogElement>(null);
  const [lineup, setLineup] = useState<PartyGame[]>([]);
  const [setupSeconds, setSetupSeconds] = useState<SetupDuration>(
    setupDurations[0],
  );
  const [times, setTimes] = useState<Partial<Record<PartyGame, PlayDuration>>>(
    {},
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const current = room.rounds.at(-1);
  const active = current && current.phase !== "revealed";
  const canViewTabs =
    current && isRoundOpen(current.phase) && !isManualOnlyGame(current.game);
  const choosingLineup = room.lineup == null;
  const availableGames = partyGames.filter(
    (item) => !room.rounds.some((round) => round.game === item),
  );
  const nextGame = choosingLineup
    ? lineup[0]
    : room.lineup?.[room.rounds.length];

  async function run(action: string, values?: Record<string, unknown>) {
    setError("");
    setBusy(true);
    try {
      await mutate(action, values);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  const panel = (
    <section className="controls">
      {error && <p role="alert">{error}</p>}
      {active ? (
        <>
          <button
            disabled={busy}
            onClick={() => void run("reveal", { roundId: current.id })}
          >
            {current.tiebreaker || room.lineup?.length === room.rounds.length
              ? "Reveal final standings"
              : "Reveal results"}
          </button>
          {canViewTabs && (
            <button
              disabled={busy}
              onClick={() =>
                void run("live", { roundId: current.id, active: !current.live })
              }
            >
              {current.live ? "Hide live tabs" : "View live tabs"}
            </button>
          )}
          {current.live && canViewTabs && (
            <HostFeeds
              key={current.id}
              round={current}
              offers={room.liveOffers}
              players={room.players}
              relay={room.relay}
              mutate={mutate}
            />
          )}
        </>
      ) : (
        <>
          {(choosingLineup ? availableGames.length > 0 : nextGame) && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!nextGame || busy || !room.players.length) return;
                const selection = choosingLineup
                  ? {
                      lineup,
                      setupSeconds,
                      playSeconds: lineup.map(
                        (game) => times[game] ?? defaultPlaySeconds,
                      ),
                    }
                  : {};
                void run("start", {
                  ...selection,
                  roundIndex: room.rounds.length,
                });
              }}
            >
              {choosingLineup && (
                <>
                  <fieldset className="party-game-picker" disabled={busy}>
                    <legend>Choose games</legend>
                    <p>Pick games in order and set play times</p>
                    {availableGames.map((game, i) => (
                      <label
                        key={game}
                        style={{ animationDelay: i * 0.055 + "s" }}
                      >
                        <input
                          type="checkbox"
                          checked={lineup.includes(game)}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setLineup((current) =>
                              checked
                                ? [...current, game]
                                : current.filter(
                                    (selected) => selected !== game,
                                  ),
                            );
                          }}
                        />
                        <b>{lineup.indexOf(game) + 1 || "+"}</b>
                        {partyGameNames[game]}
                      </label>
                    ))}
                  </fieldset>
                  <div className="lineup-times">
                    {lineup.map((game, index) => (
                      <label key={game}>
                        <span>
                          <b>{index + 1}</b>
                          {partyGameNames[game]}
                        </span>
                        <select
                          aria-label={partyGameNames[game] + " play time"}
                          disabled={busy}
                          value={times[game] ?? defaultPlaySeconds}
                          onChange={(event) => {
                            const seconds = Number(
                              event.target.value,
                            ) as PlayDuration;
                            setTimes((current) => ({
                              ...current,
                              [game]: seconds,
                            }));
                          }}
                        >
                          {roundDurations.map((value) => (
                            <option key={value} value={value}>
                              {value / 60} min
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                  <label className="setup-time" htmlFor="party-setup-time">
                    Setup before each game
                    <select
                      id="party-setup-time"
                      disabled={busy}
                      value={setupSeconds}
                      onChange={(event) =>
                        setSetupSeconds(
                          Number(event.target.value) as SetupDuration,
                        )
                      }
                    >
                      {setupDurations.map((value) => (
                        <option key={value} value={value}>
                          {value < 60
                            ? `${value} seconds`
                            : `${value / 60} ${value === 60 ? "minute" : "minutes"}`}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <button
                className="start-round"
                disabled={
                  busy ||
                  !room.players.length ||
                  !nextGame ||
                  (current?.closedAt != null &&
                    room.serverTime - current.closedAt <
                      scoreHoldMs + rowMoveMs)
                }
              >
                {choosingLineup
                  ? !room.players.length
                    ? "Waiting for players…"
                    : "Start lineup"
                  : nextGame &&
                    `Start ${partyGameNames[nextGame]} · ${(room.playSeconds[room.rounds.length] ?? defaultPlaySeconds) / 60} min`}
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
  if (!choosingLineup) return panel;
  return (
    <div className="lobby-dock">
      <button className="primary" onClick={() => setup.current?.showModal()}>
        Choose games <ArrowRight size={20} />
      </button>
      <dialog className="setup-screen" ref={setup} aria-label="Choose games">
        <div className="setup-rail">
          <strong>{room.code}</strong>
          <button className="back-lobby" onClick={() => setup.current?.close()}>
            Back to lobby
          </button>
        </div>
        {panel}
      </dialog>
    </div>
  );
}

type ActiveCapture = { stream: MediaStream; stopScan?: () => void };

type Current = RoomView["rounds"][number];

const boardColors = [
  "#f97346",
  "#f59b62",
  "#ef91a8",
  "#f7c4ba",
  "#ffbe5e",
  "#ecd968",
  "#9ecbc6",
  "#b3c679",
];

function TieSpinner({
  wheel,
  room,
  roundId,
  mutate,
}: {
  wheel: TieWheel;
  room: RoomView;
  roundId: string;
  mutate: RoomMutation;
}) {
  const [elapsed] = useState(() => Math.max(0, room.serverTime - wheel.spunAt));
  const [landed, setLanded] = useState(elapsed >= wheelDuration);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = setTimeout(
      () => setLanded(true),
      Math.max(0, wheelDuration - elapsed),
    );
    return () => clearTimeout(timer);
  }, [elapsed]);
  const name = (id: string) =>
    room.players.find((p) => p.id === id)?.name ?? id;
  const labels =
    wheel.kind === "game"
      ? wheel.options.map((game) => partyGameNames[game])
      : wheel.options.map(name);
  const degrees = 360 / labels.length;
  const stops = labels.map(
    (_, i) =>
      `${boardColors[i % boardColors.length]} ${i * degrees}deg ${(i + 1) * degrees}deg`,
  );
  async function start() {
    setBusy(true);
    setError("");
    try {
      await mutate("advance-wheel", { roundId });
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }
  return (
    <section className="tie-spinner">
      <h2>Tied for first</h2>
      <p>{wheel.finalists.map(name).join(" · ")}</p>
      <div className="wheel-frame" aria-hidden="true">
        <div
          className="wheel-disc"
          style={{
            background: `conic-gradient(${stops.join(",")})`,
            transform: `rotate(${1800 - (wheel.selected + 0.5) * degrees}deg)`,
            animationDuration: wheelDuration + "ms",
            animationDelay: -elapsed + "ms",
          }}
        >
          {labels.map((label, i) => (
            <span
              key={i}
              style={{ transform: `rotate(${(i + 0.5) * degrees - 90}deg)` }}
            >
              <b>{label}</b>
            </span>
          ))}
        </div>
      </div>
      <p role="status">
        {landed
          ? labels[wheel.selected]
          : wheel.kind === "game"
            ? "Picking a tiebreaker game…"
            : "Picking the winner…"}
      </p>
      {landed &&
        wheel.kind === "game" &&
        (room.isHost ? (
          <button disabled={busy} onClick={() => void start()}>
            Start {labels[wheel.selected]}
          </button>
        ) : (
          <p>Waiting for the host to start.</p>
        ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function ScoreBoard({ room, round }: { room: RoomView; round: Current }) {
  const ranked = rankRound(round);
  const prior = partyStandings({ ...room, rounds: room.rounds.slice(0, -1) });
  const [elapsed] = useState(() =>
    Math.max(0, room.serverTime - (round.closedAt ?? room.serverTime)),
  );
  const [moved, setMoved] = useState(elapsed >= scoreHoldMs);
  const body = useRef<HTMLTableSectionElement>(null);
  const previousTops = useRef(new Map<string, number>());
  useEffect(() => {
    if (elapsed >= scoreHoldMs) return;
    const timer = setTimeout(() => {
      for (const row of Array.from(body.current?.rows ?? []))
        previousTops.current.set(row.dataset.player!, row.offsetTop);
      setMoved(true);
    }, scoreHoldMs - elapsed);
    return () => clearTimeout(timer);
  }, [elapsed]);
  useLayoutEffect(() => {
    if (!moved || !body.current) return;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const row of body.current.rows) {
        const oldTop = previousTops.current.get(row.dataset.player!);
        if (oldTop != null && oldTop !== row.offsetTop) {
          row.animate(
            [
              { translate: `0 ${oldTop - row.offsetTop}px` },
              { translate: "0 0" },
            ],
            { duration: rowMoveMs, easing: "cubic-bezier(.2,.7,.2,1)" },
          );
        }
      }
    }
    previousTops.current.clear();
    const timer = setTimeout(
      () =>
        body.current
          ?.querySelector('tr[aria-current="true"]')
          ?.scrollIntoView({ block: "nearest" }),
      rowMoveMs,
    );
    return () => clearTimeout(timer);
  }, [moved]);
  return (
    <section className="score-board">
      <h2>Scores</h2>
      <table>
        <thead>
          <tr>
            <th>Player</th>
            <th>{partyGameNames[round.game]}</th>
            <th>Earned</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody ref={body}>
          {(moved ? partyStandings(room) : prior).map((player, i) => {
            const result = ranked.find((entry) => entry.playerId === player.id);
            return (
              <tr
                key={player.id}
                data-player={player.id}
                aria-current={room.playerId === player.id ? "true" : undefined}
                style={{
                  backgroundColor:
                    boardColors[
                      room.players.findIndex((p) => p.id === player.id) %
                        boardColors.length
                    ],
                  animationDelay: Math.min(i, 9) * 0.07 + "s",
                }}
              >
                <th scope="row">{player.name}</th>
                <td>
                  {result ? (
                    <b>
                      #{result.rank} ·{" "}
                      {formatPartyScore(round.game, result.score)}
                    </b>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  <span className="points-earned">+{result?.points ?? 0}</span>
                </td>
                <td>{player.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function ManualScore({
  round,
  mutate,
}: {
  round: Current;
  mutate: RoomMutation;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { game } = round;
  const { label, min, max } = manualScoreRules[game];
  const hint =
    game === "fermi"
      ? "Enter the daily multiplier, for example 1.94."
      : game === "travle"
        ? "For 6 guesses (+2), enter 2."
        : game === "linkdle"
          ? "Enter the number of jumps, starting at 1."
          : `Enter a whole number from ${min} to ${max.toLocaleString("en-US")}.`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const score = new FormData(event.currentTarget).get("score");
    if (parseManualScore(round.game, score) === null) {
      setError("Check your score. " + hint);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await mutate("manual-result", { roundId: round.id, score });
      dialog.current?.close();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button
        className={isManualOnlyGame(game) ? undefined : "manual-trigger"}
        onClick={() => dialog.current?.showModal()}
      >
        {isManualOnlyGame(game) && <b>2</b>}
        Enter score manually
      </button>
      <dialog
        className="manual-score"
        ref={dialog}
        aria-labelledby="manual-heading"
        onCancel={(event) => {
          if (saving) event.preventDefault();
        }}
      >
        <h2 id="manual-heading">{partyGameNames[round.game]}</h2>
        <form onSubmit={submit}>
          <label>
            {label}
            <input
              name="score"
              inputMode={game === "fermi" ? "decimal" : "numeric"}
              autoComplete="off"
              maxLength={24}
              required
              readOnly={saving}
              aria-describedby="score-help"
              onChange={() => setError("")}
            />
          </label>
          <p id="score-help">{hint} Your submission is final.</p>
          {error && <p role="alert">{error}</p>}
          <div>
            <button
              type="button"
              disabled={saving}
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving}>
              {saving ? "Submitting…" : "Submit score"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

function CurrentRound({
  room,
  round,
  mutate,
}: {
  room: RoomView;
  round: Current;
  mutate: RoomMutation;
}) {
  const [now, setNow] = useState(room.serverTime);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [captureStatus, setCaptureStatus] = useState("");
  const [captureError, setCaptureError] = useState("");
  const [pending, setPending] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const capture = useRef<ActiveCapture | null>(null);
  const mounted = useRef(false);
  const clock = useRef({ offset: 0 });
  const open = isRoundOpen(round.phase);
  const ownScore = round.ownScore;
  const submitted = ownScore != null;
  const eligible = !!room.playerId && round.playerIds.includes(room.playerId);
  const manualOnly = isManualOnlyGame(round.game);
  const canEnterScore = round.phase === "playing" && now < round.endsAt;

  useEffect(() => {
    clock.current.offset = room.serverTime - Date.now();
    setNow(room.serverTime);
  }, [room.serverTime]);

  useEffect(() => {
    const timer = setInterval(
      () => setNow(Date.now() + clock.current.offset),
      250,
    );
    return () => clearInterval(timer);
  }, []);

  const stop = useCallback(() => {
    const running = capture.current;
    if (!running) return;
    capture.current = null;
    running.stopScan?.();
    running.stream.getTracks().forEach((track) => track.stop());
    if (video.current) video.current.srcObject = null;
    if (mounted.current) setStream(null);
    void mutate("sharing", { roundId: round.id, active: false }).catch(
      () => {},
    );
  }, [mutate, round.id]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop();
    };
  }, [stop]);

  useEffect(() => {
    if (!open || submitted) stop();
  }, [open, submitted, stop]);

  usePlayerFeed(
    stream,
    open && round.live,
    round.id,
    room.liveOffers,
    room.relay,
    mutate,
  );

  async function captureTab() {
    const { game } = round;
    if (isManualOnlyGame(game)) return;
    setPending(true);
    setCaptureError("");
    setCaptureStatus("Opening the browser picker…");
    try {
      const media = await shareGameTab();
      const element = video.current;
      if (!mounted.current || !element || capture.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      const running: ActiveCapture = { stream: media };
      capture.current = running;
      const track = media.getVideoTracks()[0];
      track.addEventListener(
        "ended",
        () => {
          if (capture.current !== running) return;
          stop();
          setCaptureStatus(
            "Tab sharing ended. Share the game tab again to resume.",
          );
        },
        { once: true },
      );
      element.srcObject = media;
      await element.play();
      await mutate("sharing", { roundId: round.id, active: true });
      if (capture.current !== running) {
        void mutate("sharing", { roundId: round.id, active: false }).catch(
          () => {},
        );
        return;
      }
      setStream(media);
      setCaptureStatus("Starting score recognition…");
      running.stopScan = scanGameTab({
        video: element,
        game,
        date: round.date,
        startsAt: round.startsAt,
        serverOffset: clock.current.offset,
        onReady: () =>
          setCaptureStatus(
            "Game tab shared. Your score will submit automatically when the results screen appears.",
          ),
        onResult: async (result) => {
          try {
            const updated = await mutate("result", {
              roundId: round.id,
              raw: result.raw,
            });
            if (
              updated.rounds.find((item) => item.id === round.id)?.ownScore ==
              null
            )
              return false;
            if (mounted.current) setCaptureError("");
            stop();
            return true;
          } catch {
            if (mounted.current)
              setCaptureStatus(
                "Score detected. Retrying submission while the round is open…",
              );
            return false;
          }
        },
        onError: (cause) => {
          stop();
          setCaptureError(
            `Score recognition stopped. Share the game tab again to restart. ${errorMessage(cause)}`,
          );
        },
      });
    } catch (cause) {
      stop();
      if (mounted.current) {
        setCaptureStatus("");
        setCaptureError(
          cause instanceof DOMException && cause.name === "NotAllowedError"
            ? "Tab sharing was canceled or blocked. Try sharing the game tab again."
            : errorMessage(cause),
        );
      }
    } finally {
      if (mounted.current) setPending(false);
    }
  }

  const seconds = Math.max(
    0,
    Math.ceil(
      ((now < round.startsAt ? round.startsAt : round.endsAt) - now) / 1000,
    ),
  );
  return (
    <section className="on-air">
      <div className="cue" key={round.phase}>
        <small>
          {round.tiebreaker
            ? "First-place tiebreaker"
            : `Round ${room.rounds.length}`}{" "}
          ·{" "}
          {!open
            ? "Round over"
            : now < round.startsAt
              ? "Get ready"
              : "Now playing"}
        </small>
        <h2>{partyGameNames[round.game]}</h2>
      </div>
      {open ? (
        <div className={seconds <= 10 ? "timer urgent" : "timer"}>
          <i
            aria-hidden
            style={{
              width:
                Math.min(
                  100,
                  (100 * seconds) /
                    Math.max(1, (round.endsAt - round.startsAt) / 1000),
                ) + "%",
            }}
          />
          <span key={seconds}>
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </span>
        </div>
      ) : (
        <p className="closed-caption">
          {room.isHost
            ? "Reveal the scores when you’re ready"
            : "Waiting for the host to reveal scores"}
        </p>
      )}
      {submitted && (
        <p className="own-result" role="status">
          Your score: <strong>{formatPartyScore(round.game, ownScore)}</strong>
        </p>
      )}
      {eligible && open && !submitted && (
        <>
          <div className="play-steps">
            <a
              href={partyGameLinks[round.game]}
              target="_blank"
              rel="noopener noreferrer"
            >
              <b>1</b> Open {partyGameNames[round.game]}
            </a>
            {manualOnly && canEnterScore && (
              <ManualScore round={round} mutate={mutate} />
            )}
            {!manualOnly &&
              (stream ? (
                <button
                  onClick={() => {
                    stop();
                    setCaptureStatus("Tab sharing paused.");
                  }}
                >
                  Stop sharing
                </button>
              ) : (
                <button disabled={pending} onClick={() => void captureTab()}>
                  <b>2</b> Share game tab
                </button>
              ))}
          </div>
          {!manualOnly && canEnterScore && (
            <ManualScore round={round} mutate={mutate} />
          )}
          {manualOnly ? (
            <p className="capture-note">
              Come back here after the game to enter your final score.
            </p>
          ) : (
            <>
              <p className="capture-note">
                Keep the results visible until your score arrives. The host can
                see the shared tab until you stop sharing, score, or the round
                closes.
              </p>
              <video
                ref={video}
                autoPlay
                muted
                playsInline
                hidden={!stream}
                className="party-preview party-local-preview"
              />
            </>
          )}
          {captureStatus && <p role="status">{captureStatus}</p>}
          {captureError && <p role="alert">{captureError}</p>}
        </>
      )}
      {!room.isHost && !eligible && <p>You’re watching this round.</p>}
      <ul className="seat-strip">
        {round.playerIds.map((id) => {
          const seat = room.players.findIndex((player) => player.id === id);
          const received = round.submittedIds.includes(id);
          const shared = round.sharing.includes(id);
          return (
            <li
              key={id}
              aria-current={id === room.playerId ? "true" : undefined}
              className={received ? "received" : shared ? "shared" : "waiting"}
            >
              <div className="seat-icon">
                <PlayerEmblem
                  name={room.players[seat]?.name}
                  color={room.players[seat]?.stickerColor}
                  index={seat}
                  showFallback={received || shared}
                />
                {received && <Check size={19} strokeWidth={4} />}
              </div>
              <b>{room.players[seat]?.name}</b>
              {(received || shared) && (
                <small>{received ? "Scored" : "Tab shared"}</small>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
