import type { PartyGame } from "./party";

type Box = readonly [left: number, top: number, right: number, bottom: number];
export type OcrFilter = "bright" | "cyan" | "strong-cyan";
type Area = { box: Box; mode: "sparse" | "block" | "line"; filter?: OcrFilter };
const sparse = (box: Box): Area => ({ box, mode: "sparse" });
const block = (box: Box): Area => ({ box, mode: "block" });
const line = (box: Box, filter?: OcrFilter): Area => ({
  box,
  mode: "line",
  filter,
});

// Headings and totals can have very different font sizes or live in
// separate columns. Read their areas independently on the focused pass.
export const partyResultAreas: Partial<
  Record<PartyGame, Record<string, Area>>
> = {
  krillion: {
    label: sparse([0.53, 0.028, 0.65, 0.075]),
    score: sparse([0.35, 0.08, 0.455, 0.18]),
    depth: line([0.37, 0.14, 0.47, 0.17], "cyan"),
    depthCheck: line([0.37, 0.14, 0.47, 0.17], "strong-cyan"),
  },
  chainle: {
    label: sparse([0.4, 0.239, 0.6, 0.28]),
    score: sparse([0.409, 0.278, 0.572, 0.362]),
    scoreCheck: line([0.418, 0.285, 0.54, 0.359]),
    panel: block([0.37, 0.23, 0.64, 0.403]),
  },
  farflung: {
    label: sparse([0.717, 0.01, 0.882, 0.08]),
    score: line([0.805, 0.174, 0.884, 0.235]),
  },
  animillion: {
    label: sparse([0.4, 0.033, 0.575, 0.071]),
    score: line([0.337, 0.076, 0.613, 0.16]),
  },
  maptap: {
    label: sparse([0.055, 0.085, 0.193, 0.116]),
    score: line([0.44, 0.33, 0.551, 0.364], "bright"),
  },
  linkdle: {
    panel: block([0.351, 0.156, 0.648, 0.84]),
  },
};

export function applyOcrFilter(pixels: Uint8ClampedArray, filter: OcrFilter) {
  for (let i = 0; i < pixels.length; i += 4) {
    const red = pixels[i];
    const green = pixels[i + 1];
    const blue = pixels[i + 2];
    const darkText =
      filter === "bright"
        ? red >= 190
        : green >= (filter === "strong-cyan" ? 95 : 80) &&
          green - red >= 15 &&
          blue - red >= 16;
    pixels[i] = pixels[i + 1] = pixels[i + 2] = darkText ? 0 : 255;
  }
}
