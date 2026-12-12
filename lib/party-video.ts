import type { PSM, Worker } from "tesseract.js";
import type { PartyGame } from "./party";
import { readFocusedPartyResult, readPartyResult } from "./party-recognition";
import {
  applyOcrFilter,
  partyResultAreas,
  type OcrFilter,
} from "./party-ocr-layout";

export async function shareGameTab() {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error("Use desktop Chrome or Edge to share a game tab.");
  }
  const options = {
    audio: false,
    video: { displaySurface: "browser", frameRate: { ideal: 5, max: 10 } },
    selfBrowserSurface: "exclude",
    monitorTypeSurfaces: "exclude",
    surfaceSwitching: "exclude",
  };
  const stream = await navigator.mediaDevices.getDisplayMedia(options);
  if (stream.getVideoTracks()[0]?.getSettings().displaySurface !== "browser") {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error("Choose the game from the browser’s tab list.");
  }
  return stream;
}

export type CapturedResult = NonNullable<ReturnType<typeof readPartyResult>>;

export function scanGameTab(options: {
  video: HTMLVideoElement;
  game: PartyGame;
  date: string;
  startsAt: number;
  serverOffset: number;
  onReady: () => void;
  onResult: (result: CapturedResult) => Promise<boolean>;
  onError: (error: unknown) => void;
}) {
  const {
    video,
    game,
    date,
    startsAt,
    serverOffset,
    onReady,
    onResult,
    onError,
  } = options;
  let worker: Worker | undefined;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let previous: { result: CapturedResult; observedAt: number } | null = null;
  let pass = 0;
  let pageMode: PSM | undefined;
  let characterWhitelist = "";
  let modes: typeof PSM;
  const focused = partyResultAreas[game];
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");

  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    if (worker) void worker.terminate().catch(() => {});
    worker = undefined;
  };
  const fail = (error: unknown) => {
    if (stopped) return;
    stop();
    onError(error);
  };
  const schedule = (ms: number) => {
    if (!stopped) timer = setTimeout(() => void sample().catch(fail), ms);
  };

  async function recognize(
    engine: Worker,
    box: readonly [number, number, number, number],
    mode: PSM,
    zoom: number,
    filter?: OcrFilter,
    verticalBasis = video.videoHeight,
  ) {
    if (!context || !video.videoWidth || !video.videoHeight || stopped)
      return "";
    const [left, top, right, bottom] = box;
    const width = video.videoWidth * (right - left);
    const y = verticalBasis * top;
    const height = Math.min(verticalBasis * bottom, video.videoHeight) - y;
    if (height <= 0) return "";
    const cyan = filter === "cyan" || filter === "strong-cyan";
    const scale = Math.min(cyan ? 6 : zoom, 1700 / width, 1600 / height);
    const padding = mode === modes.SINGLE_LINE ? 24 : 0;
    const outputWidth = Math.round(width * scale);
    const outputHeight = Math.round(height * scale);
    canvas.width = outputWidth + padding * 2;
    canvas.height = outputHeight + padding * 2;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.filter = zoom === 3 && !cyan ? "grayscale(1)" : "none";
    context.drawImage(
      video,
      video.videoWidth * left,
      y,
      width,
      height,
      padding,
      padding,
      outputWidth,
      outputHeight,
    );
    if (filter) {
      const image = context.getImageData(
        padding,
        padding,
        outputWidth,
        outputHeight,
      );
      applyOcrFilter(image.data, filter);
      context.putImageData(image, padding, padding);
    }
    const whitelist = cyan ? "-0123456789,m" : "";
    if (pageMode !== mode || characterWhitelist !== whitelist) {
      await engine.setParameters({
        tessedit_pageseg_mode: mode,
        tessedit_char_whitelist: whitelist,
      });
      pageMode = mode;
      characterWhitelist = whitelist;
    }
    if (stopped) return "";
    return (await engine.recognize(canvas)).data.text;
  }

  async function sample() {
    const engine = worker;
    if (!engine || stopped) return;
    if (
      !context ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      Date.now() + serverOffset < startsAt
    ) {
      schedule(700);
      return;
    }

    const scan = pass++;
    let result: CapturedResult | null;
    if (focused && scan % 3 !== 2) {
      const areas: Record<string, string> = {};
      for (const [label, area] of Object.entries(focused)) {
        const mode =
          area.mode === "block"
            ? modes.SINGLE_BLOCK
            : area.mode === "line"
              ? modes.SINGLE_LINE
              : modes.SPARSE_TEXT;
        // Chrome can crop off the bottom of a tab without scaling its page.
        // Try a width-based reference and the relative viewport layout.
        const verticalBasis =
          scan % 3 === 0 ? video.videoWidth * 0.485 : video.videoHeight;
        areas[label] = await recognize(
          engine,
          area.box,
          mode,
          3,
          area.filter,
          verticalBasis,
        );
        if (stopped) return;
      }
      result = readFocusedPartyResult(areas, game, date);
    } else {
      const box =
        scan % 2 === 0
          ? ([0, 0, 1, 1] as const)
          : ([0.175, 0, 0.825, 1] as const);
      const raw = await recognize(engine, box, modes.SPARSE_TEXT, 2);
      result = readPartyResult(raw, game, date);
    }
    if (stopped) return;
    if (result) {
      const now = Date.now();
      const consistent =
        previous?.result.score === result.score &&
        previous.result.puzzleKey === result.puzzleKey;
      if (
        consistent &&
        previous &&
        now - previous.observedAt >= 1600 &&
        (await onResult(result))
      ) {
        stop();
        return;
      }
      if (!consistent) previous = { result, observedAt: now };
    }
    schedule(850);
  }

  void (async () => {
    const { createWorker, PSM } = await import("tesseract.js");
    const engine = await createWorker("eng", 1, {
      workerPath: "/party-ocr/worker.min.js",
      corePath: "/party-ocr",
      langPath: "/party-ocr",
      workerBlobURL: false,
      errorHandler: fail,
    });
    if (stopped) {
      await engine.terminate();
      return;
    }
    worker = engine;
    modes = PSM;
    if (stopped) return;
    onReady();
    schedule(0);
  })().catch(fail);

  return stop;
}
