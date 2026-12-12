import { detectResult } from "../extension/src/detect.js";
import { gameLinks, parseScore } from "./games";
import type { PartyGame } from "./party";

export function readPartyResult(text: string, game: PartyGame, date: string) {
  const normalized = text
    .normalize("NFKC")
    .replace(/[\u00a0\t]+/g, " ")
    .replace(/^[ |]+|[ |]+$/gm, "")
    .replace(/\b(\d) +,(?= *\d)/g, "$1,")
    .replace(/(\d), +(\d)/g, "$1,$2");
  const candidates: string[] = [];
  const add = (
    pattern: RegExp,
    format: (match: RegExpMatchArray) => string,
  ) => {
    for (const match of normalized.matchAll(pattern))
      candidates.push(format(match));
  };

  if (game === "krillion") {
    add(
      /\bDive *(?:[#＃]|No\.?)? *(\d{1,5}) +complet[eé][!:.]?[ \n]+(?:Total +(?:score|depth)[: ]*[ \n]*)?(\d{1,3})(?: *\/ *700)?[ .·…|]*[ \n]+([-−–—] *[\d,]+ *m)\b/gi,
      (m) =>
        krillionScoreFromDepth(m[3]) === Number(m[2])
          ? `Krillion #${m[1]} 🦐\n${m[2]}`
          : "",
    );
  } else if (
    game === "chainle" &&
    /\bshare\b|continue unlimited/i.test(normalized)
  ) {
    add(
      /\bpuzzle *#? *(\d+)[ \n]+([\d,]+)[ \n]*(?:of|\/)[ \n]*5,?000\b/gi,
      (m) => `Chainle #${m[1]} · ${m[2]} 🔗\nhttps://chainle.io`,
    );
  } else if (game === "farflung") {
    add(
      /\bExpedition *#? *(\d+)[ \n]+Complete[!.:]?[ \n]+([\d,]+)(?: *\/ *500)? *km\b/gi,
      (m) => `Farflung #${m[1]}\n${m[2]} km`,
    );
  } else if (game === "animillion") {
    add(
      /\bClimb *#? *(\d+)[ \n·•:|—-]+you reached[ \n]+floor[ \n]+(\d+)/gi,
      (m) => `ANIMILLION · CLIMB #${m[1]} · Floor ${m[2]}/700`,
    );
  } else if (
    game === "linkdle" &&
    /you have won/i.test(normalized) &&
    /next +linkdle/i.test(normalized)
  ) {
    const jumps = /(?:^|\n) *Jumps[^\d\n]*\n\s*(\d+) *\n\s*Time\b/im.exec(
      normalized,
    );
    const path =
      /(?:^|\n) *Path[^\n]*\n([\s\S]+?)(?=\bCan you do better|\bTry again|\bNext linkdle)/i.exec(
        normalized,
      );
    const route = path?.[1].replace(/\s+/g, " ").trim();
    const words = route?.split(
      /\s+(?:→|➜|[—–-][>»]|=>|>|=|-|arrow_forward)\s+/i,
    );
    if (
      jumps &&
      words &&
      words.length === Number(jumps[1]) + 1 &&
      words.every((word) => /\p{L}/u.test(word))
    ) {
      candidates.push(
        `I solved today's linkdle (${words[0]} → ${words.at(-1)}) in ${jumps[1]} jumps! 🎉 https://linkdle.com/en`,
      );
    }
  } else if (game === "travle") {
    const route =
      /\bToday I['’]d like to +travle from +(.+?) +to +(.+)$/im.exec(
        normalized,
      );
    const result =
      /\bSuccess![^\n]*[ \n]+(\d+) +guesses? *\( *\+ *(\d+) *\)/i.exec(
        normalized,
      );
    if (route && result) {
      candidates.push(
        `Travle ${date}\n${route[1]} → ${route[2]}\n${result[1]} guesses (+${result[2]})`,
      );
    }
  }

  if (game !== "krillion" && game !== "linkdle") {
    const existing = detectResult(
      normalized,
      new URL(gameLinks[game]).hostname,
      date,
    );
    if (existing) candidates.push(existing.raw);
  }

  const results = new Map<
    string,
    { score: number; raw: string; puzzleKey: string }
  >();
  for (const raw of candidates) {
    try {
      const parsed = parseScore(raw, date);
      if (
        parsed.game === game &&
        (game !== "farflung" || parsed.score % 5 === 0)
      ) {
        const { score, puzzleKey } = parsed;
        results.set(JSON.stringify([score, puzzleKey]), {
          score,
          raw,
          puzzleKey,
        });
      }
    } catch {
      // OCR frequently returns incomplete or out-of-range numbers.
    }
  }
  return results.size === 1 ? (results.values().next().value ?? null) : null;
}

function krillionScoreFromDepth(text: string, isolated = false) {
  // In the isolated cyan crop, a blurred unit can look like a trailing 0 or 8.
  const match = (
    isolated
      ? /^[-−–—] *(\d{1,3}(?:[ ,]\d{3})|\d{1,4}) *(?:m|[08])$/i
      : /^[-−–—] *(\d{1,3}(?:[ ,]\d{3})|\d{1,4}) *m$/i
  ).exec(text.trim());
  if (!match) return null;
  const meters = Number(match[1].replace(/[ ,]/g, ""));
  return meters <= 7000 && meters % 10 === 0 ? meters / 10 : null;
}

export function readFocusedPartyResult(
  areas: Record<string, string>,
  game: PartyGame,
  date: string,
) {
  const label = areas.label ?? "";
  const score = areas.score ?? "";
  const panel = areas.panel ?? "";
  const standalone = /^[ \t]*(\d{1,4})(?:\.0+)?(?: *km)?[. …|]*(?=\n|$)/im.exec(
    score,
  )?.[1];
  let raw: string | undefined;

  if (game === "krillion") {
    const heading =
      /\bdive\s*(?:[#b®]|8(?=\d{3,5}\b))?\s*([\d%]{1,5})\s+complete\b/i.exec(
        label,
      );
    const inlineDepth = score.match(/[-−–—] *[\d,]+ *m\b/i)?.[0] ?? "";
    const primary = krillionScoreFromDepth(areas.depth ?? "", true);
    const secondary = krillionScoreFromDepth(areas.depthCheck ?? "", true);
    const inline = krillionScoreFromDepth(inlineDepth);
    const depth = primary ?? secondary ?? inline;
    const conflict = [primary, secondary, inline].some(
      (reading) => reading !== null && reading !== depth,
    );
    if (
      heading &&
      depth !== null &&
      !conflict &&
      ((standalone !== undefined && Number(standalone) === depth) ||
        (primary !== null && primary === secondary))
    ) {
      raw = `Krillion #${heading[1].replaceAll("%", "8")} 🦐\n${depth}`;
    }
  } else if (game === "chainle") {
    const puzzle = /\bpuzzle *#? *(\d+)\b/i.exec(label)?.[1];
    const scoreCheck = /^(\d{1,4})[. …|]*$/.exec(
      areas.scoreCheck?.trim() ?? "",
    )?.[1];
    const matchingScores = !!standalone && standalone === scoreCheck;
    const completed =
      /\b(?:of *5,?000|links across the game)\b/i.test(panel) ||
      (matchingScores && /\bof *5,?0{1,2}\b/i.test(panel));
    if (
      puzzle &&
      standalone &&
      (!areas.scoreCheck || matchingScores) &&
      completed
    ) {
      raw = `Chainle #${puzzle} · ${standalone} 🔗\nhttps://chainle.io`;
    }
  } else if (game === "farflung") {
    const expedition = /\bexpedition *[#%]? *(\d+)\b/i.exec(label)?.[1];
    // The small “km” suffix can read as punctuation or decimal digits.
    // All official distance increments are whole multiples of five.
    const distance =
      /^[ \t]*(\d{1,3})(?: *km|\.\d{0,2})?[ .…|]*(?=\n|$)/im.exec(score)?.[1];
    if (
      expedition &&
      distance &&
      Number(distance) % 5 === 0 &&
      /\bcomplete\b/i.test(label)
    ) {
      raw = `Farflung #${expedition}\n${distance} km`;
    }
  } else if (game === "animillion") {
    const climb = /\bclimb *#? *(\d+)[\s·•:|-]+you\s+reached\b/i.exec(
      label,
    )?.[1];
    const floor = /\bfloor\s*([0-9o]{1,3})\b/i.exec(score)?.[1];
    if (climb && floor) {
      raw = `ANIMILLION · CLIMB #${climb} · Floor ${floor.toUpperCase().replaceAll("O", "0")}/700`;
    }
  } else if (game === "maptap") {
    const number = /\bshare your score *[|:]* *(\d{1,4})\b/i.exec(score)?.[1];
    const expected = new Date(date + "T12:00:00Z");
    const dateOptions = {
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    } as const;
    const short = expected.toLocaleDateString("en-US", {
      ...dateOptions,
      month: "short",
    });
    if (number && label.toLowerCase().includes(short.toLowerCase())) {
      const long = expected.toLocaleDateString("en-US", {
        ...dateOptions,
        month: "long",
      });
      raw = `www.maptap.gg ${long}\nFinal score: ${number}`;
    }
  } else if (game === "linkdle") {
    return readPartyResult(panel, game, date);
  }

  if (!raw) return null;
  try {
    const { score, puzzleKey } = parseScore(raw, date);
    return { score, puzzleKey, raw };
  } catch {
    return null;
  }
}
