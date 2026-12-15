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
  resultStage,
  validPlayTimes,
  type Round,
} from "../lib/party";
import {
  readFocusedPartyResult,
  readPartyResult,
} from "../lib/party-recognition";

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

test("reads completed scores from the supported game screens", () => {
  assert.deepEqual(
    readPartyResult(
      "DIVE #126 COMPLETE\n390 -3,900m\nCopy result",
      "krillion",
      date,
    ),
    {
      score: 390,
      raw: "Krillion #126 🦐\n390",
      puzzleKey: "126",
    },
  );
  assert.equal(
    readPartyResult(
      "DIVE #126 COMPLETE\n\n390... -3,900m\nCopy result",
      "krillion",
      date,
    )?.score,
    390,
  );
  assert.equal(
    readPartyResult("Puzzle #91\n3,457 / 5,000\nShare", "chainle", date)?.score,
    3457,
  );
  assert.equal(
    readPartyResult("Expedition #45 Complete\n375 / 500 km", "farflung", date)
      ?.score,
    375,
  );
  assert.equal(
    readPartyResult("Climb #24 · YOU REACHED\nFLOOR 340", "animillion", date)
      ?.score,
    340,
  );
  assert.equal(
    readPartyResult(
      "You have won!\nJumps\n3\nTime\n0 minutes\nPath\nTorque → Gear → Word → Adverb\nCan you do better?\nNext linkdle 02:05",
      "linkdle",
      date,
    )?.score,
    3,
  );
  assert.equal(
    readPartyResult(
      "Today I’d like to travle from Guinea-Bissau to Benin\nSuccess!\n6 guesses (+2)",
      "travle",
      date,
    )?.score,
    2,
  );
  assert.equal(
    readPartyResult(
      "November 18, 2026\nSCORE\n959\nShare your score",
      "maptap",
      date,
    )?.score,
    959,
  );
});

test("rejects partial, conflicting, wrong-puzzle, and wrong-depth OCR", () => {
  for (const text of [
    "Daily Dive #126 · Round 4 of 7\n390",
    "DIVE #125 COMPLETE\n390",
    "DIVE #126 COMPLETE\n390",
    "DIVE #126 COMPLETE\n390 −3,800m",
    "DIVE #126 COMPLETE\n390\nDIVE #126 COMPLETE\n280",
  ])
    assert.equal(readPartyResult(text, "krillion", date), null, text);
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
    sharing: [],
    scores: [],
    live: false,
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

test("recognizes separate result labels and score regions from real game captures", () => {
  const day = "2026-12-10";
  assert.equal(
    readFocusedPartyResult(
      { label: "DIVE 8148 COMPLETE", score: "435\n\n-4,350m" },
      "krillion",
      day,
    )?.score,
    435,
  );
  assert.equal(
    readFocusedPartyResult(
      {
        label: "Thursday, December 10, puzzle 113",
        score: "3657 ...",
        panel: "365 y of 5000",
      },
      "chainle",
      day,
    )?.score,
    3657,
  );
  assert.equal(
    readFocusedPartyResult(
      { label: "EXPEDITION %67\n\n= 1 ™\n\nComplete", score: "260.04" },
      "farflung",
      day,
    )?.score,
    260,
  );
  assert.equal(
    readFocusedPartyResult(
      { label: "CLIMB #46\n\nYOU REACHED", score: "FLOORO" },
      "animillion",
      day,
    )?.score,
    0,
  );
  assert.equal(
    readFocusedPartyResult(
      { label: "MAPTAP #902\n\nDEC 10, 2026 ,", score: "Share your score 941" },
      "maptap",
      day,
    )?.score,
    941,
  );
});

test("Linkdle rejects out-of-order page text and reads the score by its matching route", () => {
  const prefix = "You have won! ¢ X\nStats\n\nJumps\n\n";
  const suffix =
    "\n\nTime\n\n2 minutes and 26 seconds\n\nPath\n\nReligious law - Christianity -> Danish Realm ->\nCopenhagen > University of Copenhagen\n\nCan you do better?\n\nNext linkdle in 18 hours";
  assert.equal(
    readPartyResult(prefix + "4" + suffix, "linkdle", date)?.score,
    4,
  );
  assert.equal(readPartyResult(prefix + "1" + suffix, "linkdle", date), null);
});

test("Krillion reads the exact total from a compressed Chrome tab capture", () => {
  assert.equal(
    readFocusedPartyResult(
      {
        label: "DIVE ®14%\n\nCOMPLETE",
        score: "435\n\n-4,350s",
        depth: "-4,3500",
        depthCheck: "-4,3500",
      },
      "krillion",
      "2026-12-10",
    )?.score,
    435,
  );
});

test("Krillion OCR rejects mismatches and can recover the exact score from two matching depth reads", () => {
  const label = "DIVE #126 COMPLETE";
  for (const [correct, misread] of [
    [285, 283],
    [305, 303],
  ]) {
    const meters = (correct * 10).toLocaleString("en-US");
    const incorrect = String(misread);
    assert.equal(
      readPartyResult(
        `DIVE #126 COMPLETE\n${incorrect} -${meters}m`,
        "krillion",
        date,
      ),
      null,
    );
    assert.equal(
      readFocusedPartyResult(
        { label, score: incorrect, depth: `-${meters}m` },
        "krillion",
        date,
      ),
      null,
    );
    assert.equal(
      readFocusedPartyResult(
        {
          label,
          score: incorrect,
          depth: `-${meters}m`,
          depthCheck: `-${meters}8`,
        },
        "krillion",
        date,
      )?.score,
      correct,
    );
  }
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
    live: false,
    sharing: [],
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
    sharing: [],
    live: false,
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
