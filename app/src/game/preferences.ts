// Player settings. Most follow the account between devices (theme, filling
// order, gameplay toggles, typography, result displays); size and noteSize
// compensate for a screen and stay on the device that set them. Pure
// functions, so the server validates exactly what the client saves.
import { DEFAULT_RESULT_VIEWS, type ResultView } from '../results/views.js';

export const THEMES = ['night', 'paper', 'retro', 'comic', 'comic-dark', 'doodle', 'glass', 'rounded', 'rounded-dark', 'contrast', 'blackboard', 'plum'] as const;
export type Theme = (typeof THEMES)[number];
export type PortableSettings = {
  theme: Theme;
  input: 'cell' | 'value';
  timer: boolean; // show the timer on new games
  matches: boolean; // highlight matching values
  ringOutlines: boolean;
  conflicts: boolean; // show duplicates
  autocheck: boolean; // mark a wrong pen entry at once (counts as assistance)
  removeNotes: boolean;
  celebrations: boolean;
  weight: 'theme' | number;
  font: 'theme' | 'sans' | 'serif' | 'mono';
  resultViews: Record<ResultView, boolean>;
};
export type Settings = PortableSettings & { size: number; noteSize: number };

export const defaults: Settings = {
  theme: 'night', input: 'cell', timer: true, matches: true, ringOutlines: false, conflicts: false,
  autocheck: false, removeNotes: true, celebrations: true, size: 1, noteSize: 1, weight: 'theme', font: 'theme',
  resultViews: DEFAULT_RESULT_VIEWS,
};

/** Chosen for one screen, so they never leave the device that set them. */
const DEVICE_KEYS: readonly string[] = ['size', 'noteSize'];
export const PORTABLE_KEYS = (Object.keys(defaults) as (keyof Settings)[]).filter((k) => !DEVICE_KEYS.includes(k)) as (keyof PortableSettings)[];
export const isPortableKey = (key: string): key is keyof PortableSettings => PORTABLE_KEYS.includes(key as keyof PortableSettings);

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const oneOf = (options: readonly string[]) => (v: unknown) => typeof v === 'string' && options.includes(v);
const isBoolean = (v: unknown): v is boolean => typeof v === 'boolean';
const isScale = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0.5 && v <= 2;
const checks: { [K in keyof Settings]-?: (v: unknown) => boolean } = {
  theme: oneOf(THEMES), input: oneOf(['cell', 'value']),
  timer: isBoolean, matches: isBoolean, ringOutlines: isBoolean, conflicts: isBoolean,
  autocheck: isBoolean, removeNotes: isBoolean, celebrations: isBoolean,
  size: isScale, noteSize: isScale,
  weight: (v) => v === 'theme' || (typeof v === 'number' && Number.isFinite(v) && v >= 100 && v <= 900),
  font: oneOf(['theme', 'sans', 'serif', 'mono']),
  resultViews: (v) => isObject(v) && Object.values(v).every(isBoolean),
};
const viewSettings = (v: unknown): Record<string, boolean> =>
  checks.resultViews(v) ? (v as Record<string, boolean>) : {};

/** The known keys of `value` that hold valid values. */
function validPart(value: unknown, keys: readonly (keyof Settings)[]): Partial<Settings> {
  const out: Record<string, unknown> = {};
  if (isObject(value)) for (const key of keys) if (checks[key](value[key])) out[key] = value[key];
  return out as Partial<Settings>;
}

/** Complete settings from storage: anything missing or unrecognized (older
 *  saves, other devices) takes its default. */
export function normalizeSettings(saved: unknown): Settings {
  const resultViews = isObject(saved) ? viewSettings(saved.resultViews) : {};
  return { ...defaults, ...validPart(saved, Object.keys(defaults) as (keyof Settings)[]), resultViews: { ...DEFAULT_RESULT_VIEWS, ...resultViews } };
}

/** The part of `settings` that follows the account. */
export function portableOf(settings: Settings): PortableSettings {
  const out: Record<string, unknown> = {};
  for (const key of PORTABLE_KEYS) out[key] = settings[key];
  return out as PortableSettings;
}

/** The account's settings on this device: everything portable is replaced;
 *  this screen's own size settings stay. */
export function mergeSettings(local: Settings, incoming: unknown): Settings {
  const part = validPart(incoming, PORTABLE_KEYS);
  const views = isObject(incoming) ? viewSettings(incoming.resultViews) : {};
  return { ...local, ...part, resultViews: { ...local.resultViews, ...views } };
}

/** Whether two settings agree on everything that syncs. */
export const samePortable = (a: Settings, b: Settings) => JSON.stringify(portableOf(a)) === JSON.stringify(portableOf(b));

/** The portable settings in a sync request, or null when a known key holds an
 *  invalid value. Keys this server doesn't know yet (a newer client) pass
 *  through, so they survive until an update can read them. */
export function portableSettings(value: unknown): Record<string, unknown> | null {
  if (!isObject(value)) return null;
  for (const key of PORTABLE_KEYS) if (key in value && !checks[key](value[key])) return null;
  const out: Record<string, unknown> = { ...value };
  for (const key of DEVICE_KEYS) delete out[key]; // belong to one screen, never to the account
  return out;
}
