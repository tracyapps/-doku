// The result displays a finished puzzle can show. Kept free of other imports
// so the settings that choose them can be validated on the server too.
export type ResultView = "run" | "radar" | "tracks" | "tape" | "grid";
export const RESULT_VIEWS: { id: ResultView; label: string; description: string }[] = [
  { id: "run", label: "Run", description: "Your board as a chart: every square you filled, right or wrong." },
  { id: "radar", label: "Radar", description: "Your strengths as a shape, overlaid on friends’." },
  { id: "tracks", label: "Tracks", description: "Everyone placed on the same low-to-high scales." },
  { id: "tape", label: "Tape", description: "A spoiler-free text line to paste into any chat." },
  { id: "grid", label: "Grid", description: "A scorecard table when friends played the same level." },
];
export const DEFAULT_RESULT_VIEWS: Record<ResultView, boolean> = {
  run: true, radar: true, tracks: true, tape: true, grid: true,
};
