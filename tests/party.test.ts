import assert from "node:assert/strict";
import test from "node:test";
import {
  finalRevealDelays,
  partyGames,
  drawTieWheel,
  firstPlaceFinalists,
  partyStandings,
  formatPartyScore,
  parseManualScore,
  phase,
  rankRound,
  roundView,
  resultStage,
  validPlayTimes,
  type Round,
} from "../lib/party";
const date = "2026-11-18";

test("the finale reveals last place first and stretches the pauses from 500 to 2000 ms", () => {
  const timings = (scores: number[]) =>
    finalRevealDelays(scores.map((points) => ({ points })));
  assert.deepEqual(
    [...timings([8, 6, 6, 4, 2])],
    [
      [2, 500],
      [4, 1500],
      [6, 3000],
      [8, 5000],
    ],
  );
  assert.deepEqual([...timings([5, 5])], [[5, 500]]);
  assert.deepEqual([...timings([3])], [[3, 500]]);
  assert.deepEqual([...timings([])], []);
  const eight = [...timings([8, 7, 6, 5, 4, 3, 2, 1]).values()];
  assert.equal(eight[6], 8000);
  assert.equal(eight[7], 10000);
});

test("scores wait for the host to reveal and tied players earn the same placement points", () => {
  const round: Round = {
    id: "1",
    game: "krillion",
    date,
    playerIds: ["a", "b", "c"],
    startsAt: 100,
    endsAt: 200,
    closedAt: null,
    scores: [],
  };
  assert.equal(phase(round, 99), "countdown");
  assert.equal(phase(round, 100), "playing");
  assert.equal(phase(round, 200), "awaiting-reveal");
  assert.equal(phase({ ...round, closedAt: 140 }, 140), "revealed");
  const scores = [
    { playerId: "c", score: 200 },
    { playerId: "a", score: 300 },
    { playerId: "b", score: 300 },
  ];
  assert.equal(phase({ ...round, scores }, 140), "awaiting-reveal");
  assert.deepEqual(
    rankRound({ ...round, scores }).map(({ rank, points }) => [rank, points]),
    [
      [1, 3],
      [1, 3],
      [3, 1],
    ],
  );
  assert.equal(
    rankRound({ ...round, game: "travle", scores })[0]?.playerId,
    "c",
  );
});

test("a lineup requires exactly one supported play time per game", () => {
  assert.equal(validPlayTimes([120, 600, 300], 3), true);
  assert.equal(validPlayTimes([300, 300], 2), true);
  for (const invalid of [
    undefined,
    [],
    [120],
    [120, 120, 120],
    [120, 301],
    [120, "600"],
    [120, null],
    300,
  ]) {
    assert.equal(validPlayTimes(invalid, 2), false);
  }
});

test("revealing the final round goes directly to overall standings", () => {
  assert.equal(resultStage(null, false), null);
  assert.equal(resultStage(1000, false), "scores");
  assert.equal(resultStage(1000, true), "final");
});

test("manual scores use the game's result units and range", () => {
  for (const [game, max] of [
    ["krillion", 700],
    ["animillion", 700],
    ["farflung", 500],
    ["chainle", 5000],
    ["maptap", 1000],
    ["perceptle", 100],
  ] as const) {
    assert.equal(parseManualScore(game, "0"), 0);
    assert.equal(parseManualScore(game, String(max)), max);
    assert.equal(parseManualScore(game, String(max + 1)), null);
  }
  assert.equal(parseManualScore("chainle", " 3,457 "), 3457);
  assert.equal(parseManualScore("linkdle", "0"), null);
  assert.equal(parseManualScore("linkdle", "1"), 1);
  assert.equal(parseManualScore("travle", "+0"), 0);
  assert.equal(parseManualScore("travle", "+2"), 2);
  assert.equal(parseManualScore("travle", "2147483648"), null);
});

test("Fermi accepts decimal multipliers and ranks the smallest first", () => {
  assert.equal(parseManualScore("fermi", "1"), 1);
  assert.equal(parseManualScore("fermi", "1.94×"), 1.94);
  assert.equal(parseManualScore("fermi", "1,234.56 x"), 1234.56);
  for (const input of ["0.99", "1.2.3", "1,23", "2e2", "Infinity"]) {
    assert.equal(parseManualScore("fermi", input), null);
  }
  assert.equal(formatPartyScore("fermi", 1.94), "1.94×");
  assert.equal(formatPartyScore("perceptle", 87), "87/100");

  const scores = [
    { playerId: "a", score: 2.01 },
    { playerId: "b", score: 1.94 },
  ];
  const playerIds = ["a", "b"];
  assert.equal(
    rankRound({ game: "fermi", scores, playerIds })[0].playerId,
    "b",
  );
  assert.equal(
    rankRound({
      game: "perceptle",
      scores: [
        { playerId: "a", score: 87 },
        { playerId: "b", score: 79 },
      ],
      playerIds,
    })[0].playerId,
    "a",
  );
});

test("manual score entry rejects blanks, partial numbers and malformed input", () => {
  for (const input of [
    "",
    " ",
    "1,2",
    "2e2",
    "-5",
    "3.5",
    "4 km",
    "+2",
    null,
    false,
    [],
    {},
    42,
  ]) {
    assert.equal(parseManualScore("krillion", input), null);
  }
});

test("only a shared overall lead qualifies for a wheel", () => {
  const players = ["A", "B", "C"].map((id) => ({ id, name: id }));
  const first: Round = {
    id: "1",
    game: "krillion",
    date,
    startsAt: 1,
    endsAt: 2,
    closedAt: 2,
    playerIds: ["A", "B", "C"],
    scores: [],
  };
  const room = { players, rounds: [first] };
  assert.deepEqual(firstPlaceFinalists(room), []);
  first.scores = [
    { playerId: "B", score: 10 },
    { playerId: "A", score: 5 },
    { playerId: "C", score: 5 },
  ];
  assert.deepEqual(firstPlaceFinalists(room), ["B"]);
  first.scores[1].score = 10;
  assert.deepEqual(firstPlaceFinalists(room).sort(), ["A", "B"]);
  const tie: Round = {
    ...first,
    id: "2",
    game: "fermi",
    tiebreaker: true,
    playerIds: ["A", "B"],
    scores: [],
    closedAt: 3,
  };
  room.rounds.push(tie);
  assert.deepEqual(firstPlaceFinalists(room), ["A", "B"]);
  tie.scores = [
    { playerId: "A", score: 4 },
    { playerId: "B", score: 2 },
  ];
  assert.deepEqual(firstPlaceFinalists(room), ["B"]);
  assert.deepEqual(
    partyStandings({ ...room, winnerId: "B" }).map((p) => [p.id, p.points]),
    [
      ["B", 3],
      ["A", 3],
      ["C", 1],
    ],
  );
});

test("first-place draws exclude the lineup and all played games, then draw only among finalists", () => {
  const finalists = ["B", "C"];
  const lineup = partyGames.filter((g) => g !== "fermi" && g !== "perceptle");
  const first = drawTieWheel(finalists, lineup, [], 10, (n) => n - 1);
  assert.equal(first.kind, "game");
  assert.deepEqual(first.options, ["perceptle", "fermi"]);
  assert.equal(first.options[first.selected], "fermi");
  const played = {
    id: "t",
    game: "fermi",
    date,
    startsAt: 1,
    endsAt: 2,
    closedAt: 2,
    playerIds: finalists,
    scores: [],
    tiebreaker: true,
  } satisfies Round;
  assert.deepEqual(
    drawTieWheel(finalists, lineup, [played], 20, () => 0).options,
    ["perceptle"],
  );
  const last = drawTieWheel(finalists, [...partyGames], [], 30, (n) => n - 1);
  assert.equal(last.kind, "winner");
  assert.equal(last.options[last.selected], "C");
});

test("players see their own submission while hosts see only who scored until reveal", () => {
  const round = {
    id: "r",
    game: "krillion" as const,
    date,
    startsAt: 10,
    endsAt: 100,
    closedAt: null,
    playerIds: ["a", "b"],
    scores: [{ playerId: "a", score: 285 }],
    live: true,
    sharing: ["a"],
    offers: [{ offer: "old private data" }],
    puzzleKey: "old puzzle",
  };
  const host = roundView(round, null, 50);
  assert.deepEqual(host.submittedIds, ["a"]);
  assert.deepEqual(host.scores, []);
  assert.equal(host.ownScore, null);
  assert.equal(roundView(round, "a", 50).ownScore, 285);
  assert.equal(roundView(round, "b", 50).ownScore, null);
  for (const key of ["live", "sharing", "offers", "puzzleKey"])
    assert.ok(!(key in host));
  assert.deepEqual(
    roundView({ ...round, closedAt: 60 }, null, 70).scores,
    round.scores,
  );
});
