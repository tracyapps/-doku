import { GRID_SYMBOLS, createPuzzle } from "../../app/src/game/engine";
import { checkSession, enter, eraseCell, restore, solved, type Session } from "../../app/src/game/session";

export type ProbeVariant = "jigsaw" | "hue";
export type ProbeTheme = "rounded-dark" | "comic-dark";
export type Move =
  | { kind: "enter"; cell: number; value: number; note: boolean }
  | { kind: "erase"; cell: number; note: boolean }
  | { kind: "undo" | "check" };
export type Progress = Record<ProbeVariant, Move[]>;
export const STORAGE_KEY = "wildcard-doku.renderer-proof.v1";
export const blankProgress = (): Progress => ({ jigsaw: [], hue: [] });

export function start(variant: ProbeVariant): Session {
  const seed = `native-renderer-proof:${variant}:v1`;
  const puzzle = createPuzzle(seed, variant, "hard");
  // These local fixtures never enter account sync, history, or challenge links.
  return {
    id: seed,
    puzzle,
    values: [...puzzle.givens],
    notes: puzzle.givens.map(() => []),
    first: puzzle.givens.map(() => null),
    events: [],
    past: [],
    future: [],
    seconds: 0,
    startedAt: "1970-01-01T00:00:00.000Z",
  };
}

export function play(session: Session, move: Move): Session {
  if (solved(session)) return session;
  switch (move.kind) {
    case "enter": return enter(session, move.cell, move.value, move.note);
    case "erase": return eraseCell(session, move.cell, move.note);
    case "undo": return restore(session);
    case "check": return checkSession(session).session;
  }
}

function isMove(value: unknown): value is Move {
  if (typeof value !== "object" || value === null) return false;
  const move = value as Record<string, unknown>;
  if (move.kind === "undo" || move.kind === "check") return true;
  if (move.kind !== "enter" && move.kind !== "erase") return false;
  return typeof move.cell === "number" && Number.isInteger(move.cell) &&
    move.cell >= 0 && move.cell < 81 && typeof move.note === "boolean" &&
    (move.kind === "erase" || GRID_SYMBOLS.includes(move.value as number));
}

export function decodeProgress(raw: string | null): Progress {
  if (!raw) return blankProgress();
  const data = JSON.parse(raw) as Partial<Progress> | null;
  if (data && Array.isArray(data.jigsaw) && data.jigsaw.every(isMove) &&
    Array.isArray(data.hue) && data.hue.every(isMove)) {
    return { jigsaw: data.jigsaw, hue: data.hue };
  }
  throw new Error("This renderer proof cannot read the saved moves.");
}
