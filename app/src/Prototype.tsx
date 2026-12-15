import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Gear,
  UserCircle,
  DotsThree,
  Timer,
  ArrowCounterClockwise,
  ArrowClockwise,
  Eraser,
  CaretDown,
  CaretLeft,
  X,
  Check,
  ArrowRight,
  Triangle,
  Circle,
  Square,
  Diamond,
  Plus,
  Star,
  Moon,
  Heart,
  Hexagon,
  PuzzlePiece,
  Palette,
  Hash,
  ClockCounterClockwise,
  Trophy,
  Link as LinkIcon,
  Lightbulb,
  CirclesThree,
  Eye,
  EyeSlash,
  CheckCircle,
  Play,
  House,
  Users,
  Lock,
  RoadHorizon,
  Bug,
  ChatCircleDots,
  GithubLogo,
  RocketLaunch,
  Question,
  CalendarCheck,
  Target,
  Shapes,
  SunHorizon,
  Ghost,
  Medal,
} from "@phosphor-icons/react";
import { BottomSheet, MobileScroll, KeyboardInput } from "./mobile";
import {
  createPuzzle,
  type Variant,
  type Difficulty,
  type Puzzle,
} from "./game/engine";
import { puzzleCandidates, puzzleCompletedGroups, puzzleConflicts, puzzleRing, puzzleSymbols } from "./game/puzzle-rules";
import { ringCellLabel, ringToSeed } from "./game/ringdoku";
import { RingBoard, RingExample, RingLegend } from "./ringdoku/RingBoard";
import { adjacentRingCell } from "./ringdoku/geometry";
import { RingFeedback } from "./ringdoku/RingFeedback";
import { selectCell, toggleValue } from "./game/selection";
import { newId } from "./game/id";
import {
  DAILY_LEVELS,
  dailySeed,
  dailyVariant,
  dateKey,
  parseDailySeed,
} from "./game/daily";
import { addRecord, latestForSeed, mergeRecords, recordFromSession, type PlayRecord } from "./game/records";
import { defaults, isPortableKey, mergeSettings, normalizeSettings, portableOf, samePortable, type Settings, type Theme } from "./game/preferences";
import { isNewer, latest, laterThan, shouldRestoreDiscord } from "./game/sync";
import { consistency } from "./game/consistency";
import {
  addPasskey,
  deleteAccount,
  downloadMyData,
  getAccountConfig,
  discordUser as rememberedDiscordUser,
  getAccount,
  getMyRecords,
  passkeysSupported,
  savePreferences,
  sendMagicLink,
  signInWithPasskey,
  signInWithProvider,
  signOut,
  syncRecords,
  signInWithDiscordActivity,
  addFriend,
  playerKey as keyOfPlayer,
  pendingFriendCode,
  updateProfile,
  type AccountConfig,
  type Preferences,
  type Profile,
} from "./game/account";
import {
  ACHIEVEMENTS,
  achievementContext,
  byId,
  evaluate,
  unseen,
  type AchievementDef,
  type Award,
  type Category,
  type Progress,
} from "./game/achievements";
import {
  autofill,
  checkSession,
  enter,
  eraseCell,
  formatTime,
  newSession,
  readSaved,
  resetSession,
  restore,
  reveal,
  save,
  solved,
  stats,
  type Session,
} from "./game/session";
import {
  createChallenge,
  getChallenge,
  startChallengeAttempt,
  submitChallengeResult,
  initializeDiscord,
  getRoadmap,
  openExternalUrl,
  shareDiscordChallenge,
  discordChallengeMessage,
  isDiscordActivity,
  type RoadmapFeed,
  type RoadmapIssue,
} from "./game/network";
import { ResultViews } from "./results/ResultViews";
import { LeaderboardScreen } from "./social/Leaderboard";
import { FriendsPanel } from "./social/FriendsPanel";
import { PlayerProfileScreen } from "./social/PlayerProfile";
import {
  RESULT_VIEWS,
  groupWithYou,
  playerFromChallenge,
  playerFromRecord,
  playerFromSession,
} from "./results/model";
import "@fontsource/outfit/latin-800.css";
import "@fontsource/outfit/latin-900.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";

type Screen =
  | "home"
  | "setup"
  | "game"
  | "history"
  | "profile"
  | "results"
  | "how"
  | "friends"
  | "leaderboard"
  | "player"
  | "roadmap"
  | "terms"
  | "privacy"
  | "styleguide";
const themeOptions: { id: Theme; label: string }[] = [
  { id: "retro", label: "Retro" },
  { id: "comic", label: "Comic book" },
  { id: "comic-dark", label: "Comic Dark" },
  { id: "doodle", label: "Doodle" },
  { id: "glass", label: "Glass" },
  { id: "rounded", label: "Web 2.0" },
  { id: "rounded-dark", label: "Web 2.0 Dark" },
  { id: "night", label: "Night" },
  { id: "paper", label: "Paper" },
  { id: "blackboard", label: "Blackboard" },
  { id: "contrast", label: "Contrast" },
  { id: "plum", label: "Plum" },
];
const labels: Record<Variant, string> = {
  classic: "sudoku",
  hue: "huedoku",
  jigsaw: "jigsadoku",
  ring: "ringdoku",
};
const types: [Variant, string, string, typeof Hash][] = [
  [
    "classic",
    "sudoku",
    "The familiar numbers. A fresh little challenge.",
    Hash,
  ],
  [
    "hue",
    "huedoku",
    "Nine colors. Nine shapes. A different way to see.",
    Palette,
  ],
  [
    "jigsaw",
    "jigsadoku",
    "Same logic, wonderfully irregular regions.",
    PuzzlePiece,
  ],
  [
    "ring",
    "ringdoku",
    "Linked thirds · 1–4",
    CirclesThree,
  ],
];
const symbols = [
  Triangle,
  Circle,
  Square,
  Diamond,
  Plus,
  Star,
  Moon,
  Heart,
  Hexagon,
];
const colorNames = [
  "red triangle",
  "orange circle",
  "gold square",
  "green diamond",
  "teal cross",
  "blue star",
  "indigo crescent",
  "magenta heart",
  "pink hexagon",
];
// Bolder, more saturated hues than a first pass at this palette: closer to
// comic/ink colors than pastel candy, with #9 pushed to a distinct hot pink
// so it no longer reads as a washed-out twin of #1 (red) or #8 (magenta).
const colors = [
  "#e82c3b",
  "#e16a0e",
  "#d49a11",
  "#26974b",
  "#1d9a8e",
  "#3083e8",
  "#6e52e0",
  "#b543db",
  "#ed2c83",
];
const ACTIVE = "doku.active.v1",
  HISTORY = "doku.history.v1",
  RECORDS = "doku.records.v1", // PlayRecord[] — permanent game summaries
  PARKED = "doku.parked.v1", // unfinished games set aside (today's dailies, free play)
  SEEN_AWARDS = "doku.awards.seen.v1",
  SETTINGS = "doku.settings.v1",
  SETTINGS_AT = "doku.settings.at.v1"; // when this device last changed its settings
/** One finished game on the History page: a local game, or a summary synced from another device. */
type HistoryRow = {
  id: string;
  at: string;
  seconds: number;
  accuracy: number | null;
  variant: Variant;
  difficulty: Difficulty;
  game: Session | PlayRecord;
};
/** A finished game on the results screen is a local game, or a summary from another device. */
const isSession = (s: Session | PlayRecord): s is Session => "puzzle" in s;
const DISCORD_APP_ID = "1548073007950602303";
const PUBLIC_PATHS: Partial<Record<Screen, string>> = {
  home: "/",
  setup: "/play/",
  game: "/play/",
  history: "/history/",
  profile: "/profile/",
  leaderboard: "/leaderboard/",
  how: "/how/",
  roadmap: "/roadmap/",
  privacy: "/privacy/",
  terms: "/terms/",
  styleguide: "/styleguide/",
};
/** /u/<handle or id>/ → the key, else null. */
const playerKeyFromPath = (path: string) => {
  const m = /^\/u\/([^/]+)\/?$/.exec(path);
  return m ? decodeURIComponent(m[1]) : null;
};
const normalizePublicPath = (path: string) =>
  path === "/" ? path : `/${path.split("/").filter(Boolean).join("/")}/`;
type RoadmapStatus = "planned" | "progress" | "shipped";
type RoadmapCard = {
  id: string;
  number?: number;
  title: string;
  body: string;
  url?: string;
  status: RoadmapStatus;
  updatedAt?: string;
};
const builtInRoadmap: RoadmapCard[] = [
  {
    id: "feedback",
    title: "Public roadmap & feedback",
    body: "Follow what is planned, suggest an idea, or report a bug from the site and the in-game menu.",
    status: "shipped",
  },
  {
    id: "discord-share",
    title: "Discord challenge sharing",
    body: "Share a finished puzzle deliberately, with friendly comparisons that keep time, accuracy, level, and assistance separate.",
    status: "progress",
  },
  {
    id: "sync",
    title: "Optional Discord sync",
    body: "Keep guest play local and accountless, while Discord sign-in can carry your own progress and history between devices.",
    status: "planned",
  },
  {
    id: "group-cards",
    title: "Live group result cards",
    body: "Update one channel card as friends finish the same puzzle, without posting a new message for every game.",
    status: "planned",
  },
];
const roadmapLanes: Array<{
  id: RoadmapStatus;
  label: string;
  description: string;
}> = [
  { id: "progress", label: "In motion", description: "Being shaped now" },
  { id: "planned", label: "Up next", description: "Accepted, not dated" },
  { id: "shipped", label: "Shipped", description: "Ready to try" },
];
const issueStatus = (issue: RoadmapIssue): RoadmapStatus => {
  const labels = issue.labels.map((label) => label.toLowerCase());
  if (labels.includes("status:shipped") || issue.state === "closed")
    return "shipped";
  if (labels.includes("status:in-progress")) return "progress";
  return "planned";
};
const roadmapCards = (feed: RoadmapFeed | null): RoadmapCard[] =>
  feed?.configured
    ? feed.issues.map((issue) => ({
        id: String(issue.id),
        number: issue.number,
        title: issue.title,
        body:
          issue.body
            .split("\n")
            .find((line) => line.trim() && !line.startsWith("#"))
            ?.replace(/^[-*]\s*/, "")
            .slice(0, 240) || "Open the issue for the latest notes.",
        url: issue.url,
        status: issueStatus(issue),
        updatedAt: issue.updatedAt,
      }))
    : builtInRoadmap;
function Brand({ variant }: { variant?: Variant }) {
  const prefix = variant ? labels[variant].slice(0, -4) : "*";
  return (
    <span className="brand">
      <span>{prefix}</span>doku
    </span>
  );
}
function BrandArtwork({ footer = false }: { footer?: boolean }) {
  return (
    <img
      className={`brand-artwork ${footer ? "footer-logo" : ""}`}
      src="/assets/brand/doku-logo.svg"
      alt="*doku"
    />
  );
}
function Symbol({
  value,
  small = false,
  pattern = false,
}: {
  value: number;
  small?: boolean;
  pattern?: boolean;
}) {
  const Icon = symbols[value - 1];
  return (
    <span
      className={`symbol ${small ? "small" : ""} ${pattern ? "pattern" : ""}`}
      style={{ color: pattern ? undefined : colors[value - 1] }}
      aria-hidden="true"
    >
      {pattern ? (
        <>
          {Array.from({ length: 4 }, (_, i) => (
            <Icon key={i} weight="fill" />
          ))}
        </>
      ) : (
        <Icon weight="fill" />
      )}
    </span>
  );
}
function Modal({
  preview,
  open,
  title,
  children,
  onClose,
}: {
  preview: boolean;
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  if (preview)
    return (
      <BottomSheet
        open={open}
        onOpenChange={(v) => !v && onClose()}
        title={title}
      >
        <div className="doku-sheet">
          {children}
          <button className="secondary wide" onClick={onClose}>
            Done
          </button>
        </div>
      </BottomSheet>
    );
  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content" aria-describedby={undefined}>
          <div className="dialog-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="Close">
              <X size={22} />
            </Dialog.Close>
          </div>
          <div className="doku-sheet">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function Toggle({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="setting-row">
      <span>
        {label}
        {description && <small>{description}</small>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        onClick={() => onChange(!value)}
        className={`switch ${value ? "on" : ""}`}
      >
        <span />
      </button>
    </label>
  );
}
const categoryIcons: Record<Category, typeof Trophy> = {
  milestone: Trophy,
  habit: CalendarCheck,
  skill: Target,
  variety: Shapes,
  time: SunHorizon,
  return: Ghost,
};
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
/** One badge on the profile shelf. Placeholder medal until real art lands
    (set `art` on the achievement definition). */
function BadgeCard({
  def,
  awards,
  progress,
}: {
  def: AchievementDef;
  awards: Award[];
  progress?: Progress;
}) {
  const earned = awards.length > 0;
  const secret = !!def.hidden && !earned;
  const Icon = categoryIcons[def.category] ?? Medal;
  return (
    <li
      className={`badge-card ${earned ? "earned" : "locked"}`}
      data-category={def.category}
    >
      <span className="badge-medal" aria-hidden="true">
        {earned && def.art ? (
          <img src={def.art} alt="" />
        ) : secret ? (
          <Question size={28} weight="bold" />
        ) : (
          <Icon size={28} weight={earned ? "fill" : "regular"} />
        )}
        {awards.length > 1 && <b className="badge-count">×{awards.length}</b>}
      </span>
      <span className="badge-text">
        <strong>{secret ? "A secret badge" : def.name}</strong>
        <small>
          {secret ? "Keep playing to discover this one." : def.description}
        </small>
        {earned ? (
          <small className="badge-earned">
            Earned {shortDate(awards[awards.length - 1].earnedAt)}
            {awards.length > 1 ? ` · ${awards.length} times` : ""}
          </small>
        ) : progress && !secret ? (
          <span className="badge-progress">
            <meter
              min={0}
              max={progress.target}
              value={progress.current}
              aria-label={`${def.name} progress`}
            />
            <small>
              {progress.current} of {progress.target}
            </small>
          </span>
        ) : null}
        <span className="sr-only">{earned ? "Earned." : "Not earned yet."}</span>
      </span>
    </li>
  );
}
function InputModeDemo() {
  return (
    <figure
      className="input-mode-demo"
      aria-label="Animated comparison of cell-first and value-first entry"
    >
      <figcaption>
        Watch the order change—the same 7 lands in the same square.
      </figcaption>
      <div className="input-demo-grid">
        <div className="input-demo-card cell-first-demo">
          <strong>Cell first</strong>
          <div className="input-demo-stage" aria-hidden="true">
            <span className="demo-cell demo-target">
              <b>7</b>
            </span>
            <span className="demo-cell" />
            <span className="demo-cell" />
            <span className="demo-cell" />
            <span className="demo-key">7</span>
          </div>
          <small>Square, then value</small>
        </div>
        <div className="input-demo-card value-first-demo">
          <strong>Value first</strong>
          <div className="input-demo-stage" aria-hidden="true">
            <span className="demo-cell demo-target">
              <b>7</b>
            </span>
            <span className="demo-cell" />
            <span className="demo-cell" />
            <span className="demo-cell" />
            <span className="demo-key">7</span>
          </div>
          <small>Value, then squares</small>
        </div>
      </div>
    </figure>
  );
}
/** Reference-page building blocks. Purely presentational: real classNames so
 * every theme's CSS applies exactly as it does in play, but inert (no focus,
 * no interaction) since these are swatches, not controls. */
function SGItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="sg-item">
      <div className="sg-swatch">{children}</div>
      <span className="sg-label">{label}</span>
    </div>
  );
}
function SGCell({
  value,
  given,
  matching,
  selected,
  error,
  celebrating,
  valueCelebrating,
  hue,
  notes,
  noteMatchValue,
}: {
  value?: number;
  given?: boolean;
  matching?: boolean;
  selected?: boolean;
  error?: boolean;
  celebrating?: boolean;
  valueCelebrating?: boolean;
  hue?: boolean;
  notes?: number[];
  noteMatchValue?: number;
}) {
  const cls = [
    "cell",
    given ? "given" : "entry",
    matching ? "matching" : "",
    selected ? "selected" : "",
    error ? "error" : "",
    celebrating ? "celebrating" : "",
    valueCelebrating ? "value-celebrating" : "",
    value && hue ? "hue-filled" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      className={cls}
      tabIndex={-1}
      aria-hidden="true"
      style={
        {
          width: 58,
          height: 58,
          border: "1px solid var(--grid-line)",
          borderRadius: 4,
          pointerEvents: "none",
          "--hue-color": value ? colors[value - 1] : undefined,
        } as CSSProperties
      }
    >
      {value ? (
        hue ? (
          <Symbol value={value} pattern />
        ) : (
          <span className="cell-value">{value}</span>
        )
      ) : notes ? (
        <span className="notes-grid">
          {Array.from({ length: 9 }, (_, n) => {
            const has = notes.includes(n + 1);
            const isMatch = has && noteMatchValue === n + 1;
            return (
              <span key={n} className={isMatch ? "note-match" : ""}>
                {has ? hue ? <Symbol value={n + 1} small /> : n + 1 : ""}
              </span>
            );
          })}
        </span>
      ) : null}
    </button>
  );
}
function SGKey({
  value,
  hue,
  active,
  complete,
  celebrating,
}: {
  value: number;
  hue?: boolean;
  active?: boolean;
  complete?: boolean;
  celebrating?: boolean;
}) {
  return (
    <div
      className="keypad"
      style={{ gridTemplateColumns: "1fr", width: 58, pointerEvents: "none" }}
    >
      <button
        tabIndex={-1}
        aria-hidden="true"
        className={[
          active ? "active" : "",
          complete ? "complete" : "",
          celebrating ? "value-celebrating" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        style={{ height: 58 }}
      >
        {hue ? (
          <Symbol value={value} />
        ) : (
          <span className="key-value">{value}</span>
        )}
        {complete && (
          <span className="key-complete">
            <Check size={11} weight="bold" />
          </span>
        )}
      </button>
    </div>
  );
}
// A curated irregular partition kept only for this reference page, mirroring
// the one createPuzzle() uses for the jigsaw variant.
const SG_JIGSAW = [
  0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 0, 0, 0, 1, 4, 2, 2, 2, 0, 0, 1, 1, 1, 4, 2, 2,
  2, 3, 3, 1, 1, 4, 4, 5, 5, 5, 3, 3, 3, 3, 4, 4, 5, 8, 5, 3, 3, 3, 4, 4, 4, 5,
  8, 5, 6, 6, 6, 7, 7, 7, 5, 8, 5, 6, 6, 7, 7, 7, 7, 8, 8, 8, 6, 6, 6, 6, 7, 7,
  8, 8, 8,
];
function SGJigsawBoard() {
  return (
    <div
      className="board"
      data-variant="jigsaw"
      style={{ width: "min(100%, 288px)", pointerEvents: "none" }}
    >
      {SG_JIGSAW.map((region, i) => {
        const r = Math.floor(i / 9),
          c = i % 9;
        const selected = i === 40,
          matching = i === 13;
        const borders = {
          borderRightWidth: c === 8 ? 0 : region !== SG_JIGSAW[i + 1] ? 2 : 1,
          borderBottomWidth: r === 8 ? 0 : region !== SG_JIGSAW[i + 9] ? 2 : 1,
          borderRightColor:
            c < 8 && region !== SG_JIGSAW[i + 1]
              ? "var(--region-line)"
              : "var(--grid-line)",
          borderBottomColor:
            r < 8 && region !== SG_JIGSAW[i + 9]
              ? "var(--region-line)"
              : "var(--grid-line)",
          "--edge-top-color":
            r === 0 || region !== SG_JIGSAW[i - 9]
              ? "var(--region-fill)"
              : "transparent",
          "--edge-right-color":
            c === 8 || region !== SG_JIGSAW[i + 1]
              ? "var(--region-fill)"
              : "transparent",
          "--edge-bottom-color":
            r === 8 || region !== SG_JIGSAW[i + 9]
              ? "var(--region-fill)"
              : "transparent",
          "--edge-left-color":
            c === 0 || region !== SG_JIGSAW[i - 1]
              ? "var(--region-fill)"
              : "transparent",
        };
        return (
          <button
            key={i}
            data-region={region}
            tabIndex={-1}
            aria-hidden="true"
            className={`cell ${i % 3 === 0 ? "given" : "entry"} ${selected ? "selected" : ""} ${matching ? "matching" : ""}`}
            style={{ ...borders, borderStyle: "solid", fontSize: 24 } as CSSProperties}
          >
            {selected ? (
              <span className="notes-grid">
                {Array.from({ length: 9 }, (_, n) => (
                  <span key={n}>{[1, 3, 7].includes(n + 1) ? n + 1 : ""}</span>
                ))}
              </span>
            ) : (
              <span className="cell-value">{i % 9 + 1}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

export default function Prototype() {
  return (
    <MobileScroll className="doku-preview">
      <DokuApp preview />
    </MobileScroll>
  );
}
export function DokuApp({ preview = false }: { preview?: boolean }) {
  const marketingSite =
    !preview && !new URLSearchParams(location.search).has("frame_id");
  const inDiscord = !preview && isDiscordActivity();
  const [playerName, setPlayerName] = useState(() =>
    readSaved<string>("doku.name.v1", ""),
  );
  const [settings, setSettings] = useState<Settings>(() =>
    normalizeSettings(readSaved<unknown>(SETTINGS, {})),
  );
  const [session, setSession] = useState<Session | null>(() =>
    readSaved(ACTIVE, null),
  );
  const [history, setHistory] = useState<Session[]>(() =>
    readSaved(HISTORY, []),
  );
  // Permanent summaries of finished games. First run builds them from history.
  const [records, setRecords] = useState<PlayRecord[]>(() => {
    const saved = readSaved<PlayRecord[] | null>(RECORDS, null);
    if (saved) return saved;
    return readSaved<Session[]>(HISTORY, []).reduce<PlayRecord[]>(
      (list, s) => {
        const r = recordFromSession(s);
        return r ? addRecord(list, r) : list;
      },
      [],
    );
  });
  // Unfinished games set aside so a daily and free play can both be in progress.
  // Keyed by the daily seed, or "free". Yesterday's unfinished dailies drop off.
  const [parked, setParked] = useState<Record<string, Session>>(() => {
    const saved = readSaved<Record<string, Session>>(PARKED, {});
    const now = dateKey();
    return Object.fromEntries(
      Object.entries(saved).filter(([slot]) => {
        const d = parseDailySeed(slot);
        return !d || d.date === now;
      }),
    );
  });
  const [seenAwards, setSeenAwards] = useState<string[] | null>(() =>
    readSaved<string[] | null>(SEEN_AWARDS, null),
  );
  const [today, setToday] = useState(dateKey);
  const awards = useMemo(
    () => evaluate({ records, today }),
    [records, today],
  );
  // Optional account. null = guest (or accounts not set up on this server).
  const [accountConfig, setAccountConfig] = useState<AccountConfig | null>(
    null,
  );
  const [profile, setProfile] = useState<Profile | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountNote, setAccountNote] = useState(() =>
    new URLSearchParams(location.search).get("signin") === "error"
      ? "That sign-in link didn’t work. It may have expired — try sending a new one."
      : "",
  );
  const [signinEmail, setSigninEmail] = useState("");
  const [linkSentTo, setLinkSentTo] = useState("");
  const [profileDraft, setProfileDraft] = useState({ name: "", handle: "" });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const syncedIds = useRef(new Set<string>());
  // The account whose records have been pulled. Pushes wait for it, so a game
  // finished on another device is never mistaken for one the server lacks.
  const [recordsPulledFor, setRecordsPulledFor] = useState<string | null>(null);
  const [recordsTick, setRecordsTick] = useState(0); // re-checks for games left to send
  // When this device last changed its settings, and when the account's were
  // last changed (null until the account has saved any). The more recent wins.
  const [settingsAt, setSettingsAt] = useState<string | null>(() => {
    const saved = readSaved<unknown>(SETTINGS_AT, null);
    return typeof saved === "string" ? saved : null;
  });
  const remoteAt = useRef<string | null>(null);
  const pushing = useRef(false);
  // Asked, but not answered (offline, a slow connection, a rate limit): asked
  // again a few times shortly, and whenever the app comes back.
  const [accountRetry, setAccountRetry] = useState(0);
  const accountTries = useRef(0); // timed retries so far, few at most
  const [discordRetry, setDiscordRetry] = useState(0);
  // The same values for work that finishes after a later render.
  const settingsRef = useRef(settings),
    settingsAtRef = useRef(settingsAt),
    sessionRef = useRef(session),
    recordsRef = useRef(records),
    profileRef = useRef(profile);
  const accountKnownRef = useRef(false);
  settingsRef.current = settings;
  settingsAtRef.current = settingsAt;
  sessionRef.current = session;
  recordsRef.current = records;
  profileRef.current = profile;
  // True once it is known whether a session is already signed in here. A
  // request that fails is not an answer, so it stays false until one arrives.
  const [accountKnown, setAccountKnown] = useState(false);
  accountKnownRef.current = accountKnown;
  const [discordUserId, setDiscordUserId] = useState("");
  const [screen, setScreen] = useState<Screen>(() => {
    const params = new URLSearchParams(location.search),
      page = params.get("page");
    const path = normalizePublicPath(location.pathname);
    if (params.has("challenge")) return "setup";
    if (path === "/privacy/") return "privacy";
    if (path === "/terms/") return "terms";
    if (path === "/how/") return "how";
    if (path === "/roadmap/") return "roadmap";
    if (path === "/styleguide/") return "styleguide";
    if (path === "/history/") return "history";
    if (path === "/profile/") return "profile";
    if (path === "/leaderboard/") return "leaderboard";
    if (playerKeyFromPath(path)) return "player";
    if (path === "/play/")
      return session && !session.completedAt ? "game" : "setup";
    return page === "privacy" ||
      page === "terms" ||
      page === "how" ||
      page === "roadmap"
      ? page
      : params.has("challenge")
        ? "setup"
        : params.has("play")
          ? "game"
          : "home";
  });
  const [howReturn, setHowReturn] = useState<Screen>("home");
  const [ringHelp, setRingHelp] = useState(false);
  const [viewedPlayer, setViewedPlayer] = useState<string>(
    () => playerKeyFromPath(normalizePublicPath(location.pathname)) || "",
  );
  const [sgTheme, setSgTheme] = useState<Theme>(settings.theme);
  const [sheet, setSheet] = useState<"settings" | "more" | "ring-feedback" | null>(null),
    [confirm, setConfirm] = useState<"reset" | "level" | "new" | "reveal" | null>(null);
  const [variant, setVariant] = useState<Variant>("classic"),
    [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [levelSeed, setLevelSeed] = useState<string | null>(null);
  const [timerReset, setTimerReset] = useState(0);
  const [ringOutlineCell, setRingOutlineCell] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null),
    [active, setActive] = useState<number | null>(null),
    [eraseActive, setEraseActive] = useState(false),
    [notes, setNotes] = useState(false),
    [hideNotes, setHideNotes] = useState(false),
    [timerShown, setTimerShown] = useState(settings.timer);
  const [toast, setToast] = useState(""),
    [celebrate, setCelebrate] = useState<number[]>([]),
    [celebrateValue, setCelebrateValue] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState<Session | PlayRecord | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(() =>
    new URLSearchParams(location.search).get("challenge"),
  );
  const [challengeData, setChallengeData] = useState<Awaited<
    ReturnType<typeof getChallenge>
  > | null>(null);
  const [shareUrl, setShareUrl] = useState(""),
    [discord, setDiscord] = useState(""),
    [storageError, setStorageError] = useState(false);
  const [roadmap, setRoadmap] = useState<RoadmapFeed | null>(null),
    [roadmapLoading, setRoadmapLoading] = useState(true),
    [roadmapProblem, setRoadmapProblem] = useState(false);

  const celebrationSeen = useRef(new Set<string>());
  const valueCelebrationSeen = useRef(new Set<number>());
  const completedValues = (puzzle: Puzzle, values: number[]) => {
    const badValues = new Set(puzzleConflicts(puzzle, values).map(i => values[i]));
    return puzzleSymbols(puzzle).filter(value =>
      !badValues.has(value) &&
      values.filter(v => v === value).length === puzzle.solution.filter(v => v === value).length,
    );
  };
  const ring = session && puzzleRing(session.puzzle);
  const playSymbols = session ? puzzleSymbols(session.puzzle) : [];
  const completed = useMemo(
    () => new Set(session ? completedValues(session.puzzle, session.values) : []),
    [session?.values, session?.puzzle],
  );
  const discordCompact = useMediaQuery("(max-width: 700px), (pointer: coarse)") && inDiscord;
  const notify = (message: string) => setToast(message);
  const selectedGiven = selected !== null && !!session?.puzzle.givens[selected];
  const clearSelection = () => {
    setSelected(null);
    setActive(null);
    setEraseActive(false);
  };
  useEffect(() => {
    save("doku.name.v1", playerName);
  }, [playerName]);
  useEffect(() => {
    if (!save(SETTINGS, settings)) setStorageError(true);
    document.documentElement.dataset.dokuTheme = settings.theme;
  }, [settings]);
  useEffect(() => {
    if (!save(ACTIVE, session)) setStorageError(true);
  }, [session]);
  useEffect(() => {
    if (!save(HISTORY, history)) setStorageError(true);
  }, [history]);
  useEffect(() => {
    if (!save(RECORDS, records)) setStorageError(true);
  }, [records]);
  useEffect(() => {
    if (!save(PARKED, parked)) setStorageError(true);
  }, [parked]);
  useEffect(() => {
    if (seenAwards) save(SEEN_AWARDS, seenAwards);
  }, [seenAwards]);
  // ---- Settings that follow the account ----
  /** Stamp a change made on this device: always later than anything it has seen. */
  const stampSettings = () => {
    const at = laterThan(latest(settingsAtRef.current, remoteAt.current));
    settingsAtRef.current = at;
    setSettingsAt(at);
    save(SETTINGS_AT, at);
  };
  /** Take the account's settings. They go through the same steps as a change
   *  made here, so the board being played is told too. */
  const adoptSettings = (incoming: unknown, at: string) => {
    remoteAt.current = at;
    const before = settingsRef.current,
      next = mergeSettings(before, incoming);
    settingsAtRef.current = at;
    setSettingsAt(at);
    save(SETTINGS_AT, at);
    if (samePortable(before, next)) return;
    setSettings(next);
    const s = sessionRef.current;
    const toggled = (["autocheck", "conflicts"] as const).filter(
      (k) => next[k] !== before[k],
    );
    if (s && !s.completedAt && toggled.length)
      setSession((cur) =>
        cur
          ? {
              ...cur,
              events: [
                ...cur.events,
                ...toggled.map((k) => ({ kind: k, enabled: next[k] })),
              ],
            }
          : cur,
      );
    if (next.input !== before.input) clearSelection();
  };
  const pushSettings = async () => {
    const id = profileRef.current?.id,
      sentAt = settingsAtRef.current;
    if (!id || !sentAt || pushing.current) return;
    pushing.current = true;
    try {
      const winner = await savePreferences(
        portableOf(settingsRef.current),
        sentAt,
      );
      if (profileRef.current?.id !== id || !winner) return;
      // Only while nothing newer was changed here while the request was away.
      if (settingsAtRef.current === sentAt)
        adoptSettings(winner.settings, winner.changedAt);
      else remoteAt.current = winner.changedAt;
    } catch {
      // offline: the next change, or coming back to the app, tries again
    } finally {
      pushing.current = false;
    }
  };
  /** Bring this device and the account's settings together: the more recent change wins. */
  const applyAccount = (remote: Preferences) => {
    if (!remote) {
      // No device has saved settings for this account yet. This device's become
      // the starting point everywhere, unless it never moved from the defaults.
      remoteAt.current = null;
      if (settingsAtRef.current) void pushSettings();
      else if (!samePortable(settingsRef.current, defaults)) stampSettings();
      return;
    }
    remoteAt.current = remote.changedAt;
    if (isNewer(settingsAtRef.current, remote.changedAt))
      void pushSettings(); // a change made here never reached the account
    else adoptSettings(remote.settings, remote.changedAt);
  };
  // Send this device's settings when they are newer than what the account has.
  useEffect(() => {
    if (!profile?.id || !isNewer(settingsAt, remoteAt.current)) return;
    const timer = setTimeout(() => void pushSettings(), 400);
    return () => clearTimeout(timer);
  }, [profile?.id, settings, settingsAt]);
  // Signing out ends this device's say over an account's settings: the next
  // account to sign in here starts from that account's own.
  const signedInAs = useRef<string | null>(null);
  useEffect(() => {
    const id = profile?.id ?? null,
      was = signedInAs.current;
    signedInAs.current = id;
    if (was && !id) {
      remoteAt.current = null;
      settingsAtRef.current = null;
      setSettingsAt(null);
      save(SETTINGS_AT, null);
    }
  }, [profile?.id]);
  // ---- Finished games, to and from the account ----
  const pullRecords = async () => {
    const incoming = await getMyRecords();
    incoming.forEach((r) => syncedIds.current.add(r.id));
    const local = recordsRef.current,
      merged = mergeRecords(local, incoming);
    if (merged === local) return;
    // Badges earned on another device arrive quietly; only ones earned here are announced.
    const here = new Set(evaluate({ records: local, today }).map((a) => a.key));
    const arrived = evaluate({ records: merged, today })
      .filter((a) => !here.has(a.key))
      .map((a) => a.key);
    setSeenAwards((seen) =>
      seen && arrived.length ? [...new Set([...seen, ...arrived])] : seen,
    );
    setRecords(merged);
  };
  /** Back after a while: pick up settings and finished games from other devices. */
  const syncOnReturn = async () => {
    try {
      if (!profileRef.current) {
        if (accountKnownRef.current) return;
        // The account could not be reached when the app opened: ask again.
        let config: AccountConfig;
        try {
          config = await getAccountConfig();
        } catch {
          return;
        }
        setAccountConfig(config);
        if (!config.enabled) {
          setAccountKnown(true);
          return;
        }
      }
      const me = await getAccount();
      setAccountKnown(true);
      if (!me) {
        setProfile((p) => (p ? null : p)); // the session ended, or a guest
        return;
      }
      setProfile((p) =>
        p && JSON.stringify(p) === JSON.stringify(me.profile) ? p : me.profile,
      );
      applyAccount(me.preferences);
      await pullRecords();
      setRecordsTick((t) => t + 1); // a game that failed to send earlier gets another try
    } catch {
      // offline: nothing from another device can be seen yet
    }
  };
  const syncOnReturnRef = useRef<() => void>(() => {});
  syncOnReturnRef.current = () => void syncOnReturn();
  // Coming back to the app: keep "today" current after midnight and pick up
  // what changed on other devices. The focus events a page load itself fires
  // are not a return, and a quick tab switch doesn't need a second sync.
  useEffect(() => {
    const opened = Date.now();
    let last = 0;
    const refresh = () => {
      setToday(dateKey());
      const now = Date.now();
      // Leaving (hidden, or the page going away) is not coming back.
      if (document.visibilityState !== "visible") return;
      if (now - opened < 10000 || now - last < 10000) return;
      last = now;
      syncOnReturnRef.current();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  // Announce newly earned badges. On first run, everything already earned
  // (from older history) is marked seen quietly instead of flooding toasts.
  useEffect(() => {
    if (seenAwards === null) {
      setSeenAwards(awards.map((a) => a.key));
      return;
    }
    const fresh = unseen(awards, seenAwards);
    if (!fresh.length) return;
    const names = [...new Set(fresh.map((a) => byId(a.id)?.name ?? a.id))];
    const message = `New badge: ${names.join(", ")}.`;
    setToast((t) => (t.includes(message) ? t : `${t ? `${t} ` : ""}${message}`));
    setSeenAwards([...seenAwards, ...fresh.map((a) => a.key)]);
  }, [awards]);
  // Accounts: find out if sign-in is available, and who (if anyone) is here.
  // A request that fails has not answered, so nothing is concluded from it: a
  // signed-in player is not shown as signed out because one request was lost
  // (offline, a slow connection, a rate limit). It is asked again a few
  // seconds later, and whenever the app comes back.
  useEffect(() => {
    let live = true;
    (async () => {
      let config: AccountConfig;
      try {
        config = await getAccountConfig();
      } catch {
        return;
      }
      if (!live) return;
      setAccountConfig(config);
      if (config.enabled) {
        let me: Awaited<ReturnType<typeof getAccount>>; // null for a guest
        try {
          me = await getAccount();
        } catch {
          return;
        }
        if (!live) return;
        if (me) {
          setProfile(me.profile);
          applyAccount(me.preferences);
        }
      }
      if (live) setAccountKnown(true);
    })();
    return () => {
      live = false;
    };
  }, [accountRetry]);
  // Still unanswered: ask again in a few seconds, a few times at most. After
  // that the app stops guessing and offers sign-in as for any guest, and asks
  // again when the app comes back.
  const [accountSettled, setAccountSettled] = useState(false);
  useEffect(() => {
    if (accountKnown) return;
    if (accountTries.current >= 4) {
      setAccountSettled(true);
      return;
    }
    const timer = setTimeout(
      () => {
        accountTries.current += 1;
        setAccountRetry((n) => n + 1);
      },
      accountTries.current ? 10000 : 3000,
    );
    return () => clearTimeout(timer);
  }, [accountKnown, accountRetry]);
  // Sign-in is offered once the account has answered, or has given up being asked.
  const accountDecided = accountKnown || accountSettled;
  useEffect(() => {
    if (profile)
      setProfileDraft({ name: profile.name || "", handle: profile.handle || "" });
  }, [profile?.id]);
  // Sync finished games: pull first, so games finished on other devices show
  // up at once, then send only what the server is missing.
  useEffect(() => {
    const id = profile?.id;
    if (!id || recordsPulledFor === id) return;
    let live = true;
    pullRecords()
      .then(() => {
        if (live) setRecordsPulledFor(id);
      })
      .catch(() => undefined); // offline: retried when the app comes back
    return () => {
      live = false;
    };
  }, [profile?.id, recordsPulledFor]);
  useEffect(() => {
    const id = profile?.id;
    if (!id || recordsPulledFor !== id) return;
    const unsent = records.filter((r) => !syncedIds.current.has(r.id));
    if (!unsent.length) return;
    syncRecords(unsent)
      .then(({ records: all, rejected }) => {
        if (rejected)
          console.warn(`*doku: the server rejected ${rejected} saved result(s).`);
        if (profileRef.current?.id !== id) return; // signed out, or another account, meanwhile
        [...unsent, ...all].forEach((r) => syncedIds.current.add(r.id));
        setRecords((local) => mergeRecords(local, all));
      })
      .catch(() => undefined); // offline is fine; the next change or return retries
  }, [profile?.id, recordsPulledFor, records, recordsTick]);
  const accountAction = async (fn: () => Promise<void>) => {
    setAccountBusy(true);
    setAccountNote("");
    try {
      await fn();
    } catch (e) {
      setAccountNote(
        e instanceof Error ? e.message : "Something went wrong. Please try again.",
      );
    } finally {
      setAccountBusy(false);
    }
  };
  const refreshProfile = async () => {
    const me = await getAccount();
    if (!me) throw new Error("Sign-in didn’t finish. Please try again.");
    setProfile(me.profile);
    applyAccount(me.preferences);
  };
  // Text inputs: the phone-frame preview needs its simulated-keyboard input.
  const Field = (preview ? KeyboardInput : "input") as "input";
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!celebrate.length) return;
    const timer = setTimeout(() => setCelebrate([]), 900);
    return () => clearTimeout(timer);
  }, [celebrate]);
  useEffect(() => {
    if (celebrateValue === null) return;
    const timer = setTimeout(() => setCelebrateValue(null), 1100);
    return () => clearTimeout(timer);
  }, [celebrateValue]);
  useEffect(() => {
    initializeDiscord()
      .then((s) => {
        // Only fills in a name that was never chosen: a name you set yourself stays.
        if (s.status === "connected" && s.username)
          setPlayerName((name) => name || s.username!);
        setDiscordUserId(s.userId ?? "");
        if (s.challengeId) setChallengeId(s.challengeId);
        if (s.status === "unavailable")
          setDiscord(
            "Discord connection is not configured. Solo play is available.",
          );
      })
      .catch(() =>
        setDiscord("Discord could not connect. Solo play is available."),
      );
  }, []);
  // Inside Discord, a player who signed in here before is signed back in on
  // the next launch with no button: the same Discord user, never a new account.
  useEffect(() => {
    if (
      !inDiscord ||
      !discordUserId ||
      !accountKnown ||
      profile ||
      discordRetry > 2
    )
      return;
    if (!shouldRestoreDiscord(discordUserId, rememberedDiscordUser.get()))
      return;
    let live = true,
      again: ReturnType<typeof setTimeout> | undefined;
    signInWithDiscordActivity(true)
      .then(() => getAccount())
      .then((me) => {
        if (!live || !me) return;
        setProfile(me.profile);
        applyAccount(me.preferences);
      })
      .catch((e: { status?: number }) => {
        if (!live) return;
        // The *doku account this Discord user had linked is gone: stop trying.
        if (e?.status === 404) rememberedDiscordUser.clear();
        // Discord or the server could not be reached just now: try again later.
        else
          again = setTimeout(
            () => setDiscordRetry((n) => n + 1),
            5000 * (discordRetry + 1),
          );
      });
    return () => {
      live = false;
      clearTimeout(again);
    };
  }, [inDiscord, discordUserId, accountKnown, profile, discordRetry]);
  useEffect(() => {
    let cancelled = false;
    getRoadmap()
      .then((data) => {
        if (!cancelled) setRoadmap(data);
      })
      .catch(() => {
        if (!cancelled) setRoadmapProblem(true);
      })
      .finally(() => {
        if (!cancelled) setRoadmapLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!challengeId) return;
    let cancelled = false;
    getChallenge(challengeId)
      .then((data) => {
        if (!cancelled) {
          setChallengeData(data);
          setVariant(data.variant);
        }
      })
      .catch(() => {
        if (!cancelled)
          notify(
            "That challenge could not be loaded. Check the link or try again.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [challengeId]);
  useEffect(() => {
    if (screen === "game" && !session) {
      setScreen("setup");
    }
  }, [screen, session]);
  // Time tracks active visible solving. Hiding the timer never pauses it.
  useEffect(() => {
    if (screen !== "game" || !session || session.completedAt) return;
    let last = performance.now();
    const tick = setInterval(() => {
      const now = performance.now(),
        delta = (now - last) / 1000;
      last = now;
      if (document.visibilityState === "visible")
        setSession((s) =>
          s && !s.completedAt ? { ...s, seconds: s.seconds + delta } : s,
        );
    }, 1000);
    return () => clearInterval(tick);
  }, [screen, session?.id, session?.completedAt, timerReset]);
  useEffect(() => {
    if (!session || session.completedAt || !solved(session)) return;
    const finished = {
      ...session,
      past: [],
      future: [],
      completedAt: new Date().toISOString(),
    };
    setSession(finished);
    setResult(finished);
    setHistory((h) =>
      h.some((s) => s.id === finished.id) ? h : [finished, ...h],
    );
    const record = recordFromSession(finished);
    if (record) setRecords((r) => addRecord(r, record));
    notify("Beautifully done. Your puzzle is complete.");
  }, [session]);
  const setPreference = <K extends keyof Settings>(
    key: K,
    value: Settings[K],
  ) => {
    setSettings((s) => ({ ...s, [key]: value }));
    // Number and note sizes suit one screen; everything else follows the account.
    if (isPortableKey(key)) stampSettings();
    if (
      (key === "autocheck" || key === "conflicts") &&
      session &&
      !session.completedAt
    )
      setSession((s) =>
        s
          ? { ...s, events: [...s.events, { kind: key, enabled: !!value }] }
          : s,
      );
  };
  /** Show a session on the game screen with fresh per-game UI state. */
  const openSession = (next: Session) => {
    setSession(next);
    setSelected(null);
    setActive(null);
    setEraseActive(false);
    setNotes(false);
    setHideNotes(false);
    setRingOutlineCell(null);
    setLevelSeed(null);
    setCelebrate([]);
    setCelebrateValue(null);
    setTimerShown(settings.timer);
    setScreen("game");
    setSheet(null);
    setConfirm(null);
    setShareUrl("");
    celebrationSeen.current = new Set(
      puzzleCompletedGroups(next.puzzle, next.values).map((u) =>
        u.join(","),
      ),
    );
    valueCelebrationSeen.current = new Set(
      completedValues(next.puzzle, next.values),
    );
  };
  /** Set an unfinished game aside (a daily by its seed, anything else as "free"). */
  const park = (s: Session | null) => {
    if (!s || s.completedAt) return;
    const slot = parseDailySeed(s.puzzle.seed) ? s.puzzle.seed : "free";
    setParked((p) => ({ ...p, [slot]: s }));
  };
  const unpark = (slot: string) =>
    setParked((p) => {
      const rest = { ...p };
      delete rest[slot];
      return rest;
    });
  const isDaily = (s: Session | null) => !!s && !!parseDailySeed(s.puzzle.seed);
  const freeInProgress =
    session && !session.completedAt && !isDaily(session)
      ? session
      : (parked.free ?? null);
  const openDaily = (level: Difficulty) => {
    const seed = dailySeed(today, level);
    if (session?.puzzle.seed === seed && !session.completedAt) return go("game");
    // Finished on any device: the newest result opens, as a full one when it was played here.
    const done = latestForSeed(records, seed);
    if (done) {
      setResult(history.find((s) => s.id === done.id) ?? done);
      return go("results");
    }
    park(session);
    const waiting = parked[seed];
    if (waiting) {
      unpark(seed);
      openSession(waiting);
      return;
    }
    void start({ seed, variant: dailyVariant(today), difficulty: level });
  };
  const resumeFree = () => {
    if (!freeInProgress) return;
    if (freeInProgress === session) return go("game");
    park(session);
    unpark("free");
    openSession(freeInProgress);
  };
  /** "Let's play": starting a new free game replaces only a free game. */
  const startFree = () => {
    if (freeInProgress && !challengeId && !levelSeed) return setConfirm("new");
    if (isDaily(session)) park(session);
    void start();
  };
  const start = async (
    opts: { seed?: string; variant?: Variant; difficulty?: Difficulty } = {},
  ) => {
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 20));
      const nextVariant = opts.variant ?? variant;
      const family = opts.seed || (challengeId ? challengeData?.seed : levelSeed) ||
        (nextVariant === "ring" ? ringToSeed(newId()) : newId());
      const puzzle = createPuzzle(
        family,
        nextVariant,
        opts.difficulty ?? difficulty,
      );
      const next = newSession(puzzle);
      if (challengeId) {
        if (challengeData?.id !== challengeId)
          throw new Error("Load the challenge before starting.");
        const attempt = await startChallengeAttempt(
          challengeId,
          puzzle.difficulty,
          playerName || undefined,
        );
        next.challenge = {
          id: challengeId,
          attemptId: attempt.attemptId,
          token: attempt.token,
        };
        if (
          attempt.puzzle.id !== puzzle.id ||
          JSON.stringify(attempt.puzzle.givens) !==
          JSON.stringify(puzzle.givens)
        )
          throw new Error("Puzzle version mismatch. Refresh before joining.");
      }
      if (settings.autocheck)
        next.events.push({ kind: "autocheck", enabled: true });
      if (settings.conflicts)
        next.events.push({ kind: "conflicts", enabled: true });
      if (!parseDailySeed(puzzle.seed)) unpark("free");
      openSession(next);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not start the puzzle.");
    } finally {
      setBusy(false);
    }
  };
  const move = (index: number, value: number) => {
    if (!session) return;
    const next = enter(session, index, value, notes, settings.removeNotes);
    if (next === session) return;
    setSession(next);
    if (settings.celebrations) {
      const before = new Set(
        puzzleCompletedGroups(session.puzzle, session.values).map((u) =>
          u.join(","),
        ),
      );
      const fresh = puzzleCompletedGroups(next.puzzle, next.values).filter(
        (u) =>
          !before.has(u.join(",")) && !celebrationSeen.current.has(u.join(",")),
      );
      for (const u of fresh) celebrationSeen.current.add(u.join(","));
      if (fresh.length) setCelebrate([...new Set(fresh.flat())]);
      const newlyDone = completedValues(next.puzzle, next.values).filter(
        (v) => !valueCelebrationSeen.current.has(v),
      );
      for (const v of newlyDone) valueCelebrationSeen.current.add(v);
      if (newlyDone.length) setCelebrateValue(newlyDone[0]);
    }
  };
  const cellClick = (i: number) => {
    if (!session) return;
    const given = !!session.puzzle.givens[i];
    setSelected(i);
    if (ring) setRingOutlineCell(i);
    if (given) {
      setEraseActive(false);
      setActive(session.values[i] || null);
      return;
    }
    if (settings.input === "value" && eraseActive) {
      setSession((s) => (s ? eraseCell(s, i, notes) : s));
      return;
    }
    setEraseActive(false);
    const choice = selectCell(settings.input, active, session.values[i], given);
    setActive(choice.active);
    if (choice.place && choice.active) move(i, choice.active);
  };
  const keyClick = (v: number) => {
    if (!playSymbols.includes(v)) return;
    if (active === v && !eraseActive) {
      clearSelection();
      return;
    }
    if (selectedGiven) return;
    setEraseActive(false);
    setActive(toggleValue(active, v));
    if (settings.input === "cell" && selected !== null) move(selected, v);
    if (settings.input === "value") setSelected(null);
  };
  const erase = () => {
    if (settings.input === "value") {
      setEraseActive((v) => !v);
      setActive(null);
      setSelected(null);
      return;
    }
    if (selected === null)
      return notify(
        `Choose a square whose ${notes ? "notes" : "number"} you want to erase.`,
      );
    if (selectedGiven)
      return notify("That square is part of the puzzle and cannot be changed.");
    setSession((s) => (s ? eraseCell(s, selected, notes) : s));
  };
  const focusCell = (cell: number) => {
    setSelected(cell);
    if (ring) setRingOutlineCell(cell);
    if (settings.input === "cell") setActive(session?.values[cell] || null);
  };
  useEffect(() => {
    if (screen !== "game" || !session || sheet || confirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target as Element)?.closest?.("select,input,textarea,[contenteditable]")) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && playSymbols.includes(Number(e.key))) {
        e.preventDefault();
        keyClick(Number(e.key));
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        erase();
      } else if (e.key.toLowerCase() === "n" && !e.ctrlKey && !e.metaKey) setNotes((n) => !n);
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setSession((s) => (s ? restore(s, e.shiftKey) : s));
      } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key]!;
        const next = ring
          ? adjacentRingCell(ring, selected ?? 0, e.key)
          : Math.max(0, Math.min(session.values.length - 1, (selected ?? 0) + step));
        focusCell(next);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const checkAnswers = (cell?: number) => {
    if (!session) return;
    const checked = checkSession(session, cell);
    setSession(checked.session);
    const { errors } = checked;
    notify(
      errors.length
        ? `${errors.length} ${errors.length === 1 ? "entry needs" : "entries need"} another look.`
        : "All checked entries look good.",
    );
    setSheet(null);
  };
  const hint = () => {
    if (!session) return;
    const empty = session.values.flatMap((v, i) => (v ? [] : [i]));
    const forced = empty.find(
      (i) => puzzleCandidates(session.puzzle, session.values, i).length === 1,
    );
    setSession((s) =>
      s
        ? {
            ...s,
            events: [
              ...s.events,
              { kind: "hint", cell: forced ?? empty[0] ?? 0 },
            ],
          }
        : s,
    );
    if (forced !== undefined) {
      focusCell(forced);
      notify(
        ring
          ? `Look at ${ringCellLabel(ring, forced).toLowerCase()}. Only one candidate fits all its groups.`
          : `Look at row ${Math.floor(forced / 9) + 1}, column ${(forced % 9) + 1}. Only one candidate fits its row, column and region.`,
      );
    } else if (empty.length) {
      focusCell(empty[0]);
      notify(
        ring
          ? "Try comparing the missing values across the groups that share this cell."
          : "Try comparing the missing values in this square’s row, column and region. Notes can help you narrow them down.",
      );
    }
    setSheet(null);
  };
  const share = async (s: Session) => {
    setBusy(true);
    try {
      let linked = s;
      if (!s.challenge) {
        const c = await createChallenge(s.puzzle.seed, s.puzzle.variant);
        const attempt = await startChallengeAttempt(
          c.id,
          s.puzzle.difficulty,
          playerName || undefined,
        );
        await submitChallengeResult(c.id, {
          attemptId: attempt.attemptId,
          token: attempt.token,
          actions: s.events,
          elapsedSeconds: Math.round(s.seconds),
        });
        linked = {
          ...s,
          challenge: {
            id: c.id,
            attemptId: attempt.attemptId,
            token: attempt.token,
          },
          submitted: true,
        };
        setHistory((h) => h.map((v) => (v.id === s.id ? linked : v)));
        setResult(linked);
        setSession((v) => (v?.id === s.id ? linked : v));
      }
      const url = new URL("/play/", location.origin);
      url.searchParams.set("challenge", linked.challenge!.id);
      setShareUrl(url.toString());
      const shareOutcome = await shareDiscordChallenge(
        linked.challenge!.id,
        discordChallengeMessage(
          linked.puzzle.variant,
          linked.puzzle.difficulty,
        ),
      );
      if (shareOutcome === "sent") {
        notify("Challenge shared in Discord.");
        return;
      }
      if (shareOutcome === "copied") {
        notify("Discord copied the Activity link for you.");
        return;
      }
      if (shareOutcome === "cancelled") {
        notify("Sharing cancelled. Your challenge link is ready below.");
        return;
      }
      try {
        await navigator.clipboard.writeText(url.toString());
        notify(
          "Challenge link copied. Your result is included; your friend can choose their level.",
        );
      } catch {
        notify("Your challenge link is ready below.");
      }
    } catch {
      notify(
        "Could not create a challenge. Make sure the challenge service is running.",
      );
    } finally {
      setBusy(false);
    }
  };
  const sendResult = async (s: Session) => {
    if (!s.challenge) return;
    setBusy(true);
    try {
      await submitChallengeResult(s.challenge.id, {
        attemptId: s.challenge.attemptId,
        token: s.challenge.token,
        actions: s.events,
        elapsedSeconds: Math.round(s.seconds),
      });
      setHistory((h) =>
        h.map((v) => (v.id === s.id ? { ...v, submitted: true } : v)),
      );
      setResult({ ...s, submitted: true });
      setSession((v) => (v?.id === s.id ? { ...v, submitted: true } : v));
      notify("Your result is on the challenge board.");
    } catch {
      notify(
        "Could not submit yet. Your completed puzzle is saved; you can retry.",
      );
    } finally {
      setBusy(false);
    }
  };
  // Friend invite links (/profile/?friend=CODE): remember the code until the
  // player is signed in, then add the friendship.
  const [pendingFriend, setPendingFriend] = useState(() => {
    const code = new URLSearchParams(location.search).get("friend");
    if (code) {
      pendingFriendCode.set(code);
      const url = new URL(location.href);
      url.searchParams.delete("friend");
      window.history.replaceState(window.history.state, "", url);
    }
    return code || pendingFriendCode.get();
  });
  useEffect(() => {
    if (!profile || !pendingFriend) return;
    const code = pendingFriend;
    pendingFriendCode.clear();
    setPendingFriend("");
    addFriend(code)
      .then((f) => notify(`You and ${f.name} are now friends.`))
      .catch((e: Error) => notify(e.message));
  }, [profile, pendingFriend]);
  // Viewing a challenge result: load friends' results for the comparisons.
  // Viewing a challenge result: load friends' results for the comparisons.
  const resultChallengeId =
    screen === "results" && result && isSession(result)
      ? result.challenge?.id
      : undefined;
  useEffect(() => {
    if (!resultChallengeId || challengeData?.id === resultChallengeId) return;
    getChallenge(resultChallengeId)
      .then(setChallengeData)
      .catch(() => undefined);
  }, [resultChallengeId, challengeData?.id]);
  const friends = async () => {
    const id = session?.challenge?.id || challengeId;
    setSheet(null);
    setScreen("friends");
    if (id) {
      setBusy(true);
      try {
        setChallengeData(await getChallenge(id));
      } catch {
        notify("Could not load the latest results.");
      } finally {
        setBusy(false);
      }
    }
  };
  const roadmapRepo =
    roadmap?.repository || import.meta.env.VITE_GITHUB_REPO?.trim() || "";
  const visibleRoadmap = roadmapCards(roadmap);
  const feedback = async (kind: "suggestion" | "bug") => {
    setSheet(null);
    if (!roadmapRepo) {
      go("roadmap");
      notify(
        "Connect the GitHub repository after it is created to turn on submissions.",
      );
      return;
    }
    await openExternalUrl(
      `https://github.com/${roadmapRepo}/issues/new?template=${kind === "bug" ? "bug_report.yml" : "suggestion.yml"}`,
    );
  };
  const conflictSet = useMemo(
    () => new Set(session ? puzzleConflicts(session.puzzle, session.values) : []),
    [session?.values, session?.puzzle],
  );
  const isEntryError = (s: Session, cell: number) =>
    !!s.checked?.includes(cell) || (settings.conflicts && conflictSet.has(cell)) ||
    (settings.autocheck && !!s.values[cell] && s.values[cell] !== s.puzzle.solution[cell]);
  const activeSession = screen === "results" ? result : session;
  const themeStyle = {
    "--value-scale": settings.size,
    "--note-scale": settings.noteSize,
    "--value-weight":
      settings.weight === "theme"
        ? "var(--theme-value-weight)"
        : settings.weight,
    "--value-font":
      settings.font === "theme"
        ? "var(--theme-value-font)"
        : settings.font === "serif"
          ? "Georgia, serif"
          : settings.font === "mono"
            ? "ui-monospace, monospace"
            : '"DM Sans", sans-serif',
  } as CSSProperties;
  // The profile go("player") should open (set by openPlayer just before).
  const playerTarget = useRef("");
  const [playerReturn, setPlayerReturn] = useState<Screen>("leaderboard");
  const openPlayer = (p: { id: string; handle: string | null }) => {
    if (screen !== "player") setPlayerReturn(screen);
    playerTarget.current = keyOfPlayer(p);
    setViewedPlayer(playerTarget.current);
    go("player");
    window.scrollTo(0, 0);
  };
  const go = (next: Screen) => {
    setSheet(null);
    setScreen(next);
    setShareUrl("");
    if (next === "home") setLevelSeed(null);
    if (marketingSite) {
      const url = new URL(location.href);
      const path =
        next === "player" && playerTarget.current
          ? `/u/${encodeURIComponent(playerTarget.current)}/`
          : PUBLIC_PATHS[next];
      if (path) url.pathname = path;
      url.searchParams.delete("page");
      url.searchParams.delete("play");
      if (!["setup", "game", "how", "friends"].includes(next))
        url.searchParams.delete("challenge");
      const unchanged =
        url.pathname === location.pathname && url.search === location.search;
      window.history[unchanged ? "replaceState" : "pushState"](null, "", url);
    }
  };
  useEffect(() => {
    if (!marketingSite) return;
    const canonical = PUBLIC_PATHS[screen];
    if (canonical) {
      const url = new URL(location.href);
      if (
        url.pathname !== canonical ||
        url.searchParams.has("page") ||
        url.searchParams.has("play")
      ) {
        url.pathname = canonical;
        url.searchParams.delete("page");
        url.searchParams.delete("play");
        window.history.replaceState(null, "", url);
      }
    }
    const onPopState = () => {
      const params = new URLSearchParams(location.search);
      const path = normalizePublicPath(location.pathname);
      setChallengeId(params.get("challenge"));
      if (params.has("challenge")) setScreen("setup");
      else if (path === "/privacy/") setScreen("privacy");
      else if (path === "/terms/") setScreen("terms");
      else if (path === "/how/") setScreen("how");
      else if (path === "/roadmap/") setScreen("roadmap");
      else if (path === "/styleguide/") setScreen("styleguide");
      else if (path === "/history/") setScreen("history");
      else if (path === "/profile/") setScreen("profile");
      else if (path === "/leaderboard/") setScreen("leaderboard");
      else if (playerKeyFromPath(path)) {
        setViewedPlayer(playerKeyFromPath(path)!);
        setScreen("player");
      } else if (path === "/play/")
        setScreen(session && !session.completedAt ? "game" : "setup");
      else setScreen("home");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [marketingSite, session?.id, session?.completedAt]);
  const showHomeSection = (id: string) => {
    go("home");
    requestAnimationFrame(() =>
      document
        .getElementById(id)
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const openHow = (from: Screen, showRing = false) => {
    setHowReturn(from);
    setRingHelp(showRing);
    go("how");
  };
  useEffect(() => {
    if (preview) {
      const scroller = document.querySelector(".doku-preview .mobile-scroll");
      if (scroller) scroller.scrollTop = 0;
    } else window.scrollTo(0, 0);
    if (screen === "how" && ringHelp)
      document.getElementById("ringdoku-help")?.scrollIntoView();
  }, [screen, preview, ringHelp]);
  const Back = ({ to = "home" }: { to?: Screen }) => (
    <button className="back-link" onClick={() => go(to)}>
      <CaretLeft size={18} /> {to === "game" ? "Back to puzzle" : "Back"}
    </button>
  );
  // Your result plus friends' results on the same challenge, if any.
  const resultGroup = (s: Session) => {
    const you = playerFromSession(s, "You");
    const others =
      s.challenge && challengeData?.id === s.challenge.id
        ? challengeData.results.map((r) =>
            playerFromChallenge(r, challengeData.variant, s.challenge?.attemptId),
          )
        : [];
    return groupWithYou(you, others);
  };
  const anyResultView = RESULT_VIEWS.some((v) => settings.resultViews[v.id]);
  // Every finished game on the History page: the ones played here, plus the
  // summaries of ones finished on another device.
  const historyRows = useMemo<HistoryRow[]>(
    () =>
      [
        ...history.map((s): HistoryRow => ({
          id: s.id,
          at: s.completedAt || s.startedAt,
          seconds: s.seconds,
          accuracy: stats(s).accuracy,
          variant: s.puzzle.variant,
          difficulty: s.puzzle.difficulty,
          game: s,
        })),
        ...records.flatMap((r): HistoryRow[] =>
          history.some((s) => s.id === r.id)
            ? []
            : [
                {
                  id: r.id,
                  at: r.completedAt,
                  seconds: r.seconds,
                  accuracy: r.accuracy,
                  variant: r.variant,
                  difficulty: r.difficulty,
                  game: r,
                },
              ],
        ),
      ].sort((a, b) => b.at.localeCompare(a.at)),
    [history, records],
  );
  const renderResult = (s: Session | PlayRecord) => {
    // A game finished on another device arrives as a summary only: it has no
    // square-by-square chart, and nothing left to add to a challenge.
    const st = isSession(s)
      ? stats(s)
      : {
          accuracy: s.accuracy,
          evaluated: 0,
          hints: s.hints,
          reveals: s.reveals,
          checks: s.checks,
          autofills: s.autofills,
          assisted: s.assisted,
        };
    const { variant, difficulty, completedAt, seconds } = isSession(s)
      ? {
          variant: s.puzzle.variant,
          difficulty: s.puzzle.difficulty,
          completedAt: s.completedAt || s.startedAt,
          seconds: s.seconds,
        }
      : s;
    return (
      <>
        <p className="eyebrow">YOUR KIND OF WIN</p>
        <h1 className="page-title">Beautifully solved.</h1>
        <p className="muted">
          {labels[variant]} · {difficulty} ·{" "}
          {new Date(completedAt).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          })}
        </p>
        {anyResultView && (
          <ResultViews
            theme={settings.theme}
            enabled={settings.resultViews}
            session={isSession(s) ? s : undefined}
            group={isSession(s) ? resultGroup(s) : [playerFromRecord(s)]}
          />
        )}
        {!isSession(s) && settings.resultViews.run && (
          <p className="muted">
            The square-by-square chart is only kept on the device you played on.
          </p>
        )}
        {!anyResultView && (
          <div className="result-grid">
            <div>
              <Timer />
              <strong>{formatTime(seconds)}</strong>
              <span>Active time</span>
            </div>
          <div>
            <CheckCircle />
            <strong>{st.accuracy === null ? "—" : `${st.accuracy}%`}</strong>
            <span>First-entry accuracy</span>
          </div>
          <div>
            <Lightbulb />
            <strong>{st.hints}</strong>
            <span>Hints used</span>
          </div>
          <div>
            <Eye />
            <strong>{st.checks}</strong>
            <span>Answer checks</span>
          </div>
        </div>
        )}
        <div className="achievement">
          <Trophy size={30} />
          <div>
            <strong>
              {!st.assisted
                ? "All you. No assistance."
                : st.accuracy === 100
                  ? "A precise finish."
                  : "Another puzzle, solved."}
            </strong>
            <p>
              {!st.assisted
                ? "Take your time. That accomplishment is yours."
                : "Every completed puzzle is worth celebrating."}
            </p>
          </div>
        </div>
        <details>
          <summary>What goes into your result?</summary>
          <p>
            Accuracy measures the first pen entry in each{" "}
            {isSession(s) ? `of ${st.evaluated} evaluated squares` : "evaluated square"}
            . Revealed squares are excluded. Notes and erasures do not count as
            guesses.
          </p>
          <p>
            {st.autofills} note autofills · {st.reveals} reveals.{" "}
            {isSession(s) &&
              (s.events.some((e) => e.kind === "autocheck" && e.enabled)
                ? "Automatic answer checking was used."
                : "Automatic answer checking was not used.")}
          </p>
          <p>
            Time counts while the board is open and this tab is visible. Results
            are friendly, self-reported comparisons, not proof of independent
            play. Compare speed within the same level.
          </p>
        </details>
        {isSession(s) && s.challenge && !s.submitted && (
          <button
            className="primary wide"
            disabled={busy}
            onClick={() => sendResult(s)}
          >
            Add my result to the challenge <ArrowRight />
          </button>
        )}
        {isSession(s) && s.submitted && (
          <p className="success">Your result has been shared.</p>
        )}
        {isSession(s) && (
          <button
            className="primary wide"
            disabled={busy}
            onClick={() => share(s)}
          >
            <Users size={21} /> Challenge a friend
          </button>
        )}
        {shareUrl && (
          <a className="share-link" href={shareUrl}>
            {shareUrl}
          </a>
        )}
        <button
          className="secondary wide"
          onClick={() => {
            setChallengeId(null);
            setChallengeData(null);
            go("setup");
          }}
        >
          Play another puzzle
        </button>
      </>
    );
  };
  const gameActions = (
    <div className="game-header-actions">
      <button className="icon-button" aria-label="Settings"
        onClick={() => setSheet("settings")}>
        <Gear size={22} weight="bold" />
      </button>
      <button data-preserve-selection className="icon-button" aria-label="More options"
        onClick={() => setSheet("more")}>
        <DotsThree size={26} weight="bold" />
      </button>
    </div>
  );
  return (
    <div
      className={`doku ${preview ? "in-preview" : ""}`}
      data-theme={screen === "styleguide" ? undefined : settings.theme}
      data-font={settings.font}
      data-discord={discordCompact ? "compact" : inDiscord ? "desktop" : undefined}
      style={themeStyle}
      onPointerDown={(e) => {
        const target = e.target as Element;
        if (target.closest(".board,.ring-board,.keypad,.dialog-content,.doku-sheet,[data-preserve-board]")) return;
        if (!target.closest("[data-preserve-active-value]")) setActive(null);
        if (!target.closest(".editing-controls,[data-preserve-selection]")) {
          setSelected(null);
          setEraseActive(false);
        }
      }}
    >
      {screen !== "game" && (
        <header className="site-header">
          <button
            className={`brand-button ${marketingSite ? "artwork-button" : ""}`}
            aria-label="Home"
            onClick={() => go("home")}
          >
            {marketingSite ? <BrandArtwork /> : <Brand />}
          </button>
          <nav className="main-nav" aria-label="Main">
            {(
              [
                ["setup", "Play", PuzzlePiece],
                ["leaderboard", "Leaderboards", Trophy],
                ["history", "History", ClockCounterClockwise],
                ["how", "How to play", Lightbulb],
              ] as const
            ).map(([to, label, Icon]) => {
              const current =
                screen === to ||
                (to === "history" && screen === "results");
              return (
                <a
                  key={to}
                  href={PUBLIC_PATHS[to]}
                  aria-current={current ? "page" : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                    e.preventDefault();
                    if (to === "how") openHow(screen);
                    else go(to);
                  }}
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </a>
              );
            })}
            {marketingSite && (
              <>
                <button
                  className="desktop-nav-link"
                  onClick={() => showHomeSection("discord")}
                >
                  Discord
                </button>
                <button
                  className="desktop-nav-link"
                  onClick={() => go("roadmap")}
                >
                  Roadmap
                </button>
              </>
            )}
          </nav>
          <div className="utility-nav">
            <button
              className="icon-button"
              aria-label="Settings"
              onClick={() => setSheet("settings")}
            >
              <Gear size={23} />
            </button>
            {profile ? (
              <a
                className="account-chip"
                href={PUBLIC_PATHS.profile}
                aria-current={screen === "profile" ? "page" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  go("profile");
                }}
              >
                <span className="avatar" aria-hidden="true">
                  {profile.image && !inDiscord ? (
                    <img src={profile.image} alt="" />
                  ) : (
                    (profile.name || profile.email || "?")[0].toUpperCase()
                  )}
                </span>
                <span className="account-chip-name">
                  <span className="sr-only">Your profile: </span>
                  {profile.name || (profile.handle ? `@${profile.handle}` : "Profile")}
                </span>
              </a>
            ) : accountDecided && accountConfig?.enabled ? (
              <a
                className="sign-in-link"
                href={PUBLIC_PATHS.profile}
                aria-current={screen === "profile" ? "page" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  go("profile");
                }}
              >
                <UserCircle size={22} aria-hidden="true" />
                Sign in
              </a>
            ) : (
              <a
                className="icon-button"
                href={PUBLIC_PATHS.profile}
                aria-label="Profile & badges"
                aria-current={screen === "profile" ? "page" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  go("profile");
                }}
              >
                <UserCircle size={24} />
              </a>
            )}
          </div>
        </header>
      )}
      {storageError && (
        <div className="notice" role="alert">
          Browser storage is full or unavailable. This session may not survive a
          reload.
        </div>
      )}
      {discord && <div className="notice">{discord}</div>}
      {screen === "home" && (
        <main className="home-content">
          <section className="home-hero">
            <div>
              <p className="eyebrow">A LITTLE LOGIC. A LOT OF POSSIBILITY.</p>
              <h1>
                Your puzzle.
                <br />
                Your pace.
                <br />
                <em>Your kind of win.</em>
              </h1>
              <p>
                Numbers, colors, unexpected shapes. Settle into a puzzle that
                feels like you—and challenge a friend when you’re ready.
              </p>
              <div className="hero-actions">
                <button
                  className="primary"
                  onClick={() => {
                    setChallengeId(null);
                    setChallengeData(null);
                    go("setup");
                  }}
                >
                  Find your puzzle <ArrowRight size={21} />
                </button>
                {session && !session.completedAt && (
                  <button className="secondary" onClick={() => go("game")}>
                    <Play size={20} /> Resume puzzle
                  </button>
                )}
              </div>
              <p className="quiet">
                Unlimited puzzles. No lives. Room to think.
              </p>
            </div>
            <div className="hero-sample" aria-hidden="true">
              <span className="sample-caption">
                A different way to see sudoku
              </span>
              <div className="sample-grid">
                {[1, 0, 3, 0, 5, 0, 7, 0, 9].map((v, i) => (
                  <div key={i}>
                    {v ? (
                      <Symbol value={v} />
                    ) : (
                      <span className="sample-notes">
                        <Symbol value={2} small />
                        <Symbol value={4} small />
                      </span>
                    )}
                  </div>
                ))}
              </div>
              <span className="sample-caption">
                Same satisfying logic. More possibilities.
              </span>
            </div>
          </section>
          <section className="home-links">
            <button onClick={() => go("history")}>
              <ClockCounterClockwise size={26} />
              <span>
                <strong>Your puzzle history</strong>
                <small>Revisit a win. Pass on a challenge.</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => go("leaderboard")}>
              <Trophy size={26} />
              <span>
                <strong>Leaderboards</strong>
                <small>See how friends did on the daily puzzles.</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => go("profile")}>
              <Medal size={26} />
              <span>
                <strong>Profile & badges</strong>
                <small>How often you play, and what you’ve earned.</small>
              </span>
              <ArrowRight />
            </button>
            <button onClick={() => openHow("home")}>
              <Lightbulb size={26} />
              <span>
                <strong>A little guidance</strong>
                <small>Learn the rules, notes, and controls.</small>
              </span>
              <ArrowRight />
            </button>
          </section>
          <section className="home-principles">
            <h2>More than a race against a clock.</h2>
            <p>
              Speed is one kind of accomplishment. Precision is another. So is
              figuring it out without a hint. Your results make room for all of
              them.
            </p>
            <div>
              <span>
                <CheckCircle /> Celebrate accuracy
              </span>
              <span>
                <EyeSlash /> Hide the timer
              </span>
              <span>
                <Heart /> Play without penalties
              </span>
            </div>
          </section>
          {marketingSite && (
            <>
              <section
                className="marketing-section theme-story"
                aria-labelledby="theme-story-title"
              >
                <div className="section-copy">
                  <p className="eyebrow">ONE GAME. VERY DIFFERENT MOODS.</p>
                  <h2 id="theme-story-title">
                    Make the whole puzzle feel like yours.
                  </h2>
                  <p>
                    Classic numbers, colorful symbols, or irregular regions—then
                    dress every square and control in a theme with an actual
                    point of view.
                  </p>
                </div>
                <div className="theme-gallery" aria-label="Five visual themes">
                  {(
                    ["retro", "comic", "doodle", "glass", "rounded"] as const
                  ).map((theme, themeIndex) => (
                    <article
                      key={theme}
                      className={`theme-peek theme-peek-${theme}`}
                    >
                      <span>
                        {theme === "rounded"
                          ? "Web 2.0"
                          : theme === "comic"
                            ? "Comic book"
                            : theme}
                      </span>
                      <div aria-hidden="true">
                        {[8, 0, 2, 0, 5, 0, 7, 0, 4].map((value, i) => (
                          <b
                            key={i}
                            className={i === themeIndex || i === 4 ? "lit" : ""}
                          >
                            {value || ""}
                          </b>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
              <section
                className="marketing-section play-story"
                aria-labelledby="play-story-title"
              >
                <div className="section-copy">
                  <p className="eyebrow">
                    PLAY THE WAY YOUR BRAIN REACHES FOR IT.
                  </p>
                  <h2 id="play-story-title">
                    Square first or number first. Both make sense.
                  </h2>
                  <p>
                    Choose one square and fill it, or arm a value and place it
                    everywhere it belongs. The game remembers your preference.
                  </p>
                  <button className="text-link" onClick={() => openHow("home")}>
                    See every way to play <ArrowRight size={16} />
                  </button>
                </div>
                <InputModeDemo />
              </section>
              <section
                className="marketing-section score-story"
                aria-labelledby="score-story-title"
              >
                <div
                  className="score-preview"
                  aria-label="Example friendly challenge card"
                >
                  <header>
                    <img src="/assets/brand/doku-icon.png" alt="" />
                    <span>
                      <strong>Friday’s jigsadoku</strong>
                      <small>3 friends solved this puzzle</small>
                    </span>
                  </header>
                  <div className="score-players">
                    <div>
                      <i>AL</i>
                      <span>
                        <strong>100%</strong>
                        <small>first-entry accuracy</small>
                      </span>
                      <em>8:42</em>
                    </div>
                    <div>
                      <i>JD</i>
                      <span>
                        <strong>No hints</strong>
                        <small>all their own</small>
                      </span>
                      <em>11:06</em>
                    </div>
                    <div>
                      <i>MK</i>
                      <span>
                        <strong>Hard</strong>
                        <small>difficulty</small>
                      </span>
                      <em>14:18</em>
                    </div>
                  </div>
                  <div className="score-mosaic" aria-hidden="true">
                    {Array.from({ length: 27 }, (_, i) => (
                      <span key={i} className={`tone-${(i * 7) % 5}`} />
                    ))}
                  </div>
                </div>
                <div className="section-copy">
                  <p className="eyebrow">FRIENDLY, NOT FLATTENED.</p>
                  <h2 id="score-story-title">
                    More ways to win than “fastest.”
                  </h2>
                  <p>
                    Challenge cards keep time, accuracy, difficulty, and
                    assistance visible as separate strengths. No mystery score
                    pretending every solve is the same.
                  </p>
                  <div className="metric-pills">
                    <span>Active time</span>
                    <span>First-entry accuracy</span>
                    <span>Hints & checks</span>
                    <span>Difficulty</span>
                  </div>
                </div>
              </section>
              <section
                id="discord"
                className="marketing-section discord-story"
                aria-labelledby="discord-story-title"
              >
                <img src="/assets/brand/doku-icon.png" alt="" />
                <div className="section-copy">
                  <p className="eyebrow">COMING TO A CHANNEL NEAR YOU.</p>
                  <h2 id="discord-story-title">
                    Open together. Share results on purpose.
                  </h2>
                  <p>
                    Launching the Activity can announce that the game is open.
                    Finished puzzles stay private until you choose{" "}
                    <strong>Challenge your friends</strong>, so a puzzle binge
                    never becomes channel spam.
                  </p>
                  <ol>
                    <li>
                      Add *doku to Discord and allow application commands.
                    </li>
                    <li>Open it from the App Launcher in a server channel.</li>
                    <li>
                      Share a completed puzzle when you actually want company.
                    </li>
                  </ol>
                  <div className="hero-actions">
                    <a
                      className="primary"
                      href={`https://discord.com/oauth2/authorize?client_id=${DISCORD_APP_ID}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Add to Discord <ArrowRight size={20} />
                    </a>
                    <button
                      className="secondary"
                      onClick={() => openHow("home")}
                    >
                      Setup & permissions
                    </button>
                  </div>
                  <p className="fine-print">
                    The basic Activity does not need permission to read your
                    message history. Rich, automatically updated group cards
                    will be an optional later feature for servers that install
                    the bot.
                  </p>
                </div>
              </section>
            </>
          )}
          <footer>
            {marketingSite ? <BrandArtwork footer /> : <Brand />}
            <button onClick={() => openHow("home")}>
              How to play & Discord setup
            </button>
            {marketingSite && (
              <>
                <button onClick={() => go("roadmap")}>
                  Roadmap & feedback
                </button>
                <button onClick={() => go("styleguide")}>Style guide</button>
                <button onClick={() => go("privacy")}>Privacy</button>
                <button onClick={() => go("terms")}>Terms</button>
              </>
            )}
            <span>Made for the love of puzzles.</span>
          </footer>
        </main>
      )}
      {screen === "setup" && (
        <main className="page setup-page">
          <Back />
          <p className="eyebrow">
            {challengeId
              ? "A FRIEND LEFT YOU A PUZZLE"
              : "MAKE A LITTLE SPACE FOR PLAY"}
          </p>
          <h1 className="page-title">
            {challengeId ? "Same puzzle. Your pace." : "What feels good today?"}
          </h1>
          <p className="muted">
            {challengeId
              ? "Choose your own level. It will appear beside your result."
              : "Play today’s puzzles, or choose your own."}
          </p>
          {!challengeId && (
            <section className="daily-hub" aria-labelledby="daily-title">
              <div className="daily-head">
                <h2 id="daily-title">Today’s puzzles</h2>
                <span className="daily-meta">
                  <Brand variant={dailyVariant(today)} />
                  <span>
                    {new Date(`${today}T12:00:00`).toLocaleDateString(
                      undefined,
                      { weekday: "long", month: "long", day: "numeric" },
                    )}
                  </span>
                </span>
              </div>
              <div className="daily-levels">
                {DAILY_LEVELS.map((level) => {
                  const seed = dailySeed(today, level);
                  // Finished on any device, so the newest result is the one shown.
                  const done = latestForSeed(records, seed);
                  const going =
                    (session?.puzzle.seed === seed && !session.completedAt) ||
                    !!parked[seed];
                  return (
                    <button
                      key={level}
                      className={`daily-level ${done ? "done" : going ? "going" : ""}`}
                      disabled={busy}
                      onClick={() => openDaily(level)}
                    >
                      <strong>{level}</strong>
                      <small>
                        {done ? (
                          <>
                            <CheckCircle size={15} weight="fill" />{" "}
                            {formatTime(done.seconds)}
                          </>
                        ) : going ? (
                          "Keep going"
                        ) : (
                          "Play"
                        )}
                      </small>
                    </button>
                  );
                })}
              </div>
              {(() => {
                const month = consistency(records, "month", today);
                return (
                  <p className="daily-consistency">
                    Played {month.played} of {month.elapsed}{" "}
                    {month.elapsed === 1 ? "day" : "days"} this month.{" "}
                    <button
                      className="text-button"
                      onClick={() => go("profile")}
                    >
                      Profile & badges
                    </button>
                  </p>
                );
              })()}
            </section>
          )}
          {!challengeId && (
            <h2 className="section-label choose-own">Or choose your own</h2>
          )}
          {!challengeId && freeInProgress && (
            <button className="secondary wide" onClick={resumeFree}>
              <Play size={20} /> Resume your{" "}
              {labels[freeInProgress.puzzle.variant]}
            </button>
          )}
          <div className="type-options" role="group" aria-label="Puzzle type">
            {types.map(([v, title, desc, Icon]) => (
              <button
                key={v}
                disabled={!!challengeId}
                aria-pressed={variant === v}
                className={`type-option ${variant === v ? "chosen" : ""}`}
                onClick={() => {
                  if (v !== variant) setLevelSeed(null);
                  setVariant(v);
                }}
              >
                <Icon size={30} />
                <span>
                  <strong>{title}</strong>
                  <small>{desc}</small>
                </span>
                {variant === v && <Check size={22} />}
              </button>
            ))}
          </div>
          {challengeId && (
            <label className="setting-stack">
              Your name
              {preview ? (
                <KeyboardInput
                  aria-label="Your name"
                  value={playerName}
                  maxLength={40}
                  onChange={(e) => setPlayerName(e.target.value)}
                />
              ) : (
                <input
                  aria-label="Your name"
                  value={playerName}
                  maxLength={40}
                  onChange={(e) => setPlayerName(e.target.value)}
                />
              )}
            </label>
          )}
          <h2 className="section-label">Your level</h2>
          {variant === "ring" && <p className="quiet">Levels vary by the number of givens.</p>}
          <div className="level-options">
            {(["easy", "medium", "hard"] as const).map((d) => (
              <button
                key={d}
                className={difficulty === d ? "chosen" : ""}
                aria-pressed={difficulty === d}
                onClick={() => setDifficulty(d)}
              >
                {d}
              </button>
            ))}
          </div>
          <button
            className="primary wide"
            disabled={busy || (!!challengeId && !challengeData)}
            onClick={startFree}
          >
            {busy ? "Preparing your puzzle…" : "Let’s play"}{" "}
            <ArrowRight size={22} />
          </button>
          <p className="quiet">
            You can change your theme anytime. Changing level starts a new game.
          </p>
        </main>
      )}
      {screen === "game" && session?.puzzle.variant === "ring" && !ring && (
        <main className="page">
          <Back />
          <p role="status">This saved Ringdoku layout needs a compatible version of *doku.</p>
        </main>
      )}
      {screen === "game" && session && (session.puzzle.variant !== "ring" || ring) && (
        <main className="game-page" data-variant={session.puzzle.variant}>
          <header className="game-header">
            <h1 className="game-title">
              <button
                className="game-home"
                onClick={() => {
                  clearSelection();
                  go("home");
                }}
              >
                <CaretLeft size={18} weight="bold" aria-hidden="true" />
                <Brand variant={session.puzzle.variant} />
                <span className="sr-only">, back to menu</span>
              </button>
            </h1>
            <div className="game-status-center">
              <button
                className="timer"
                aria-label={timerShown ? "Hide timer" : "Show timer"}
                onClick={() => setTimerShown((v) => !v)}
              >
                <Timer size={15} />
                {timerShown ? (
                  <span>{formatTime(session.seconds)}</span>
                ) : (
                  <span className="sr-only">Show time</span>
                )}
              </button>
              <small className="game-level">
                {session.puzzle.difficulty}
              </small>
            </div>
            {!discordCompact && gameActions}
          </header>
          <div className="play-layout">
            <div className="board-wrap">
              {ring ? (
                <RingBoard layout={ring}
                  cells={session.values.map((value, i) => ({
                    value,
                    notes: hideNotes ? undefined : session.notes[i],
                    given: !!session.puzzle.givens[i],
                    error: isEntryError(session, i),
                    celebrating: celebrate.includes(i) || (!!value && value === celebrateValue),
                  }))}
                  selected={selected}
                  outlineCell={ringOutlineCell ?? 0}
                  active={settings.matches ? active : null}
                  outlines={settings.ringOutlines}
                  onCell={cellClick}
                  onArrow={focusCell}
                />
              ) : <div
                className="board"
                data-variant={session.puzzle.variant}
                role="group"
                aria-label={`${labels[session.puzzle.variant]} board`}
              >
                {session.values.map((value, i) => {
                  const r = Math.floor(i / 9),
                    c = i % 9,
                    reg = session.puzzle.regions[i],
                    given = !!session.puzzle.givens[i];
                  const error = isEntryError(session, i);
                  const matching =
                    settings.matches && active !== null && value === active;
                  const borders = {
                    borderRightWidth:
                      c === 8
                        ? 0
                        : reg !== session.puzzle.regions[i + 1]
                          ? 2
                          : 1,
                    borderBottomWidth:
                      r === 8
                        ? 0
                        : reg !== session.puzzle.regions[i + 9]
                          ? 2
                          : 1,
                    borderRightColor:
                      c < 8 && reg !== session.puzzle.regions[i + 1]
                        ? "var(--region-line)"
                        : "var(--grid-line)",
                    borderBottomColor:
                      r < 8 && reg !== session.puzzle.regions[i + 9]
                        ? "var(--region-line)"
                        : "var(--grid-line)",
                    "--edge-top-color":
                      r === 0 || reg !== session.puzzle.regions[i - 9]
                        ? "var(--region-fill)"
                        : "transparent",
                    "--edge-right-color":
                      c === 8 || reg !== session.puzzle.regions[i + 1]
                        ? "var(--region-fill)"
                        : "transparent",
                    "--edge-bottom-color":
                      r === 8 || reg !== session.puzzle.regions[i + 9]
                        ? "var(--region-fill)"
                        : "transparent",
                    "--edge-left-color":
                      c === 0 || reg !== session.puzzle.regions[i - 1]
                        ? "var(--region-fill)"
                        : "transparent",
                  };
                  return (
                    <button
                      key={i}
                      data-cell={i}
                      data-region={reg}
                      className={`cell ${given ? "given" : "entry"} ${matching ? "matching" : ""} ${selected === i ? "selected" : ""} ${error ? "error" : ""} ${celebrate.includes(i) ? "celebrating" : ""} ${value && celebrateValue === value ? "value-celebrating" : ""} region-${reg % 2} ${value && session.puzzle.variant === "hue" ? "hue-filled" : ""}`}
                      style={
                        {
                          ...borders,
                          "--hue-color": value ? colors[value - 1] : undefined,
                        } as CSSProperties
                      }
                      aria-label={`Row ${r + 1}, column ${c + 1}: ${value ? (session.puzzle.variant === "hue" ? colorNames[value - 1] : value) : "empty"}${given ? ", given and locked" : ""}${error ? ", needs review" : ""}${!value && session.notes[i].length ? ", notes " + session.notes[i].join(", ") : ""}`}
                      aria-pressed={selected === i}
                      onClick={() => cellClick(i)}
                    >
                      {value ? (
                        <>
                          {session.puzzle.variant === "hue" ? (
                            <Symbol value={value} pattern />
                          ) : (
                            <span className="cell-value">{value}</span>
                          )}
                          {given && (
                            <Lock
                              className="cell-lock"
                              size={10}
                              weight="fill"
                              aria-hidden="true"
                            />
                          )}
                        </>
                      ) : (
                        !hideNotes && (
                          <span className="notes-grid" aria-hidden="true">
                            {Array.from({ length: 9 }, (_, n) => {
                              const hasNote = session.notes[i].includes(n + 1);
                              return (
                                <span
                                  key={n}
                                  className={
                                    hasNote &&
                                    settings.matches &&
                                    active === n + 1
                                      ? "note-match"
                                      : ""
                                  }
                                >
                                  {hasNote ? (
                                    session.puzzle.variant === "hue" ? (
                                      <Symbol value={n + 1} small />
                                    ) : (
                                      n + 1
                                    )
                                  ) : (
                                    ""
                                  )}
                                </span>
                              );
                            })}
                          </span>
                        )
                      )}
                    </button>
                  );
                })}
              </div>}
              {session.completedAt && (
                <div className="solved-banner">
                  <CheckCircle size={21} /> Beautifully solved.
                </div>
              )}
            </div>
            <div className="game-controls">
              {ring && (
                <>
                  <div className="ring-tools" aria-label="Ringdoku tools">
                    <button data-preserve-board aria-pressed={settings.ringOutlines}
                      aria-label="Show rule outlines" onClick={() => setPreference("ringOutlines", !settings.ringOutlines)}>
                      <CirclesThree aria-hidden="true" /> Outlines
                    </button>
                    <button data-preserve-selection onClick={() => openHow("game", true)}>
                      <Question aria-hidden="true" /> Rules
                    </button>
                    <button data-preserve-selection onClick={() => setSheet("ring-feedback")}>
                      <ChatCircleDots aria-hidden="true" /> Feedback
                    </button>
                  </div>
                  {settings.ringOutlines && (
                    <>
                      <RingLegend groups={ring.memberships[ringOutlineCell ?? 0]} />
                      <span className="sr-only" role="status">
                        {ring.memberships[ringOutlineCell ?? 0].map(group => group.label).join(", ")}
                      </span>
                    </>
                  )}
                </>
              )}
              <div className="editing-controls">
                <button
                  data-preserve-active-value
                  className="labeled-icon"
                  disabled={!session.past.length || !!session.completedAt}
                  onClick={() => setSession((s) => (s ? restore(s) : s))}
                >
                  <span>
                    <ArrowCounterClockwise size={29} />
                  </span>
                  <small>Undo</small>
                </button>
                <div className="pen-toggle" data-preserve-active-value>
                  <button
                    aria-pressed={!notes}
                    className={!notes ? "chosen" : ""}
                    onClick={() => setNotes(false)}
                  >
                    Pen
                  </button>
                  <button
                    aria-pressed={notes}
                    className={notes ? "chosen" : ""}
                    onClick={() => setNotes(true)}
                  >
                    Notes
                  </button>
                </div>
                <button
                  data-erase-control
                  className={`labeled-icon erase-control ${eraseActive ? "active" : ""}`}
                  aria-pressed={eraseActive}
                  disabled={
                    !!session.completedAt ||
                    (settings.input === "cell" && selectedGiven)
                  }
                  onClick={erase}
                >
                  <span>
                    <Eraser size={29} />
                  </span>
                  <small>Erase</small>
                </button>
              </div>
              <div
                className={`keypad ${selectedGiven ? "locked" : ""}`}
                style={ring ? { "--ring-key-count": playSymbols.length } as CSSProperties : undefined}
                role="group"
                aria-label="Value keypad"
              >
                {playSymbols.map((v, i) => {
                  const done = completed.has(v);
                  return (
                    <button
                      key={v}
                      disabled={
                        !!session.completedAt || (selectedGiven && active !== v)
                      }
                      aria-label={`Select ${session.puzzle.variant === "hue" ? colorNames[i] : v}${done ? ", complete" : ""}`}
                      aria-pressed={active === v}
                      className={`${active === v ? "active" : ""} ${done ? "complete" : ""} ${celebrateValue === v ? "value-celebrating" : ""}`}
                      onClick={() => keyClick(v)}
                    >
                      {session.puzzle.variant === "hue" ? (
                        <Symbol value={v} />
                      ) : (
                        <span className="key-value">{v}</span>
                      )}
                      {done && (
                        <span className="key-complete">
                          <Check size={11} weight="bold" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {/* Mode picker moved to Settings. Only transient status
                  messages show here, floating so the board never resizes. */}
              <p className="game-status" role="status">
                {selectedGiven ? (
                  <>
                    <Lock size={14} weight="fill" /> This is a given {ring ? "cell" : "square"}.
                  </>
                ) : eraseActive ? (
                  `Erase is on. Tap a square to clear its ${notes ? "notes" : "number"}.`
                ) : null}
              </p>
              {hideNotes && (
                <button
                  className="text-button"
                  onClick={() => setHideNotes(false)}
                >
                  Notes hidden · Show notes
                </button>
              )}
              {discordCompact && <div className="discord-game-dock">{gameActions}</div>}
              {session.completedAt && (
                <button
                  className="primary wide"
                  onClick={() => {
                    setResult(session);
                    go("results");
                  }}
                >
                  See your results <ArrowRight />
                </button>
              )}
            </div>
          </div>
        </main>
      )}
      {screen === "profile" && (
        <main className="page profile-page">
          <Back />
          <p className="eyebrow">YOUR PUZZLING, YOUR WAY</p>
          <h1 className="page-title">
            {profile?.name || playerName || "Your profile"}
          </h1>
          {accountDecided && accountConfig?.enabled && !profile && pendingFriend && (
            <p className="account-note invite-pending" role="status">
              A friend invited you. Sign in below and you’ll be added as
              friends automatically.
            </p>
          )}
          {/* Sign-in is offered once it is known that no one is signed in
              here, or the account could not be reached at all; an unanswered
              request that may still be answered is not "signed out". */}
          {accountDecided && accountConfig?.enabled && (
            <section className="account-card" aria-labelledby="account-title">
              {!profile ? (
                <>
                  <h2 id="account-title">Keep your progress everywhere</h2>
                  <p className="muted">
                    Sign in to save your puzzles and badges across devices and
                    play with friends. Playing as a guest always works — no
                    account needed.
                  </p>
                  {inDiscord ? (
                    <>
                      <p className="muted">
                        You’re playing inside Discord, so sign in with your
                        Discord account. It’s the same *doku account as
                        “Continue with Discord” on stardoku.app.
                      </p>
                      {accountConfig.providers.discord ? (
                        <button
                          className="primary"
                          disabled={accountBusy}
                          onClick={() =>
                            accountAction(async () => {
                              await signInWithDiscordActivity();
                              await refreshProfile();
                            })
                          }
                        >
                          Continue with Discord
                        </button>
                      ) : (
                        <p className="fine-print">
                          Discord sign-in isn’t available right now. You can
                          sign in on stardoku.app in your browser.
                        </p>
                      )}
                    </>
                  ) : linkSentTo ? (
                    <p className="account-sent" role="status">
                      <CheckCircle size={20} weight="fill" /> Check{" "}
                      <strong>{linkSentTo}</strong> for a sign-in link. It works
                      once and expires in 15 minutes.
                    </p>
                  ) : (
                    <form
                      className="account-form"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const email = signinEmail.trim();
                        void accountAction(async () => {
                          await sendMagicLink(email);
                          setLinkSentTo(email);
                        });
                      }}
                    >
                      <label htmlFor="signin-email">Email</label>
                      <div className="account-row">
                        <Field
                          id="signin-email"
                          type="email"
                          autoComplete="email webauthn"
                          required
                          value={signinEmail}
                          onChange={(e) => setSigninEmail(e.target.value)}
                        />
                        <button
                          className="primary"
                          type="submit"
                          disabled={accountBusy}
                        >
                          Email me a link
                        </button>
                      </div>
                    </form>
                  )}
                  {!inDiscord && (
                  <div className="account-alt">
                    {passkeysSupported() && (
                      <button
                        className="secondary"
                        disabled={accountBusy}
                        onClick={() =>
                          accountAction(async () => {
                            await signInWithPasskey();
                            await refreshProfile();
                          })
                        }
                      >
                        Sign in with a passkey
                      </button>
                    )}
                    {accountConfig.providers.discord && (
                      <button
                        className="secondary"
                        disabled={accountBusy}
                        onClick={() =>
                          accountAction(() => signInWithProvider("discord"))
                        }
                      >
                        Continue with Discord
                      </button>
                    )}
                    {accountConfig.providers.apple && (
                      <button
                        className="secondary"
                        disabled={accountBusy}
                        onClick={() =>
                          accountAction(() => signInWithProvider("apple"))
                        }
                      >
                        Continue with Apple
                      </button>
                    )}
                  </div>
                  )}
                </>
              ) : (
                <>
                  <h2 id="account-title">Your account</h2>
                  <p className="muted">
                    Signed in as <strong>{profile.email}</strong>. Your puzzles
                    and badges are saved to your account.
                  </p>
                  <form
                    className="account-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void accountAction(async () => {
                        setProfile(
                          await updateProfile({
                            name: profileDraft.name,
                            handle: profileDraft.handle || null,
                          }),
                        );
                        setAccountNote("Saved.");
                      });
                    }}
                  >
                    <label htmlFor="profile-name">Display name</label>
                    <Field
                      id="profile-name"
                      maxLength={40}
                      required
                      value={profileDraft.name}
                      onChange={(e) =>
                        setProfileDraft((d) => ({ ...d, name: e.target.value }))
                      }
                    />
                    <label htmlFor="profile-handle">
                      Handle <small>(for friends to find you)</small>
                    </label>
                    <div className="handle-field">
                      <span aria-hidden="true">@</span>
                      <Field
                        id="profile-handle"
                        maxLength={20}
                        pattern="[a-z0-9_]{3,20}"
                        aria-describedby="handle-help"
                        value={profileDraft.handle}
                        onChange={(e) =>
                          setProfileDraft((d) => ({
                            ...d,
                            handle: e.target.value.toLowerCase(),
                          }))
                        }
                      />
                    </div>
                    <small id="handle-help" className="muted">
                      3–20 lowercase letters, numbers, or underscores.
                    </small>
                    <button
                      className="primary"
                      type="submit"
                      disabled={accountBusy}
                    >
                      Save profile
                    </button>
                  </form>
                  <div className="account-alt">
                    {passkeysSupported() && (
                      <button
                        className="secondary"
                        disabled={accountBusy}
                        onClick={() =>
                          accountAction(async () => {
                            await addPasskey();
                            setAccountNote(
                              "Passkey added. Next time, sign in with one tap.",
                            );
                          })
                        }
                      >
                        Add a passkey
                      </button>
                    )}
                    <button
                      className="secondary"
                      disabled={accountBusy}
                      onClick={() => accountAction(downloadMyData)}
                    >
                      Download my data
                    </button>
                    <button
                      className="secondary"
                      disabled={accountBusy}
                      onClick={() =>
                        accountAction(async () => {
                          await signOut();
                          setProfile(null);
                          syncedIds.current.clear();
                          setLinkSentTo("");
                        })
                      }
                    >
                      Sign out
                    </button>
                  </div>
                  {!confirmDelete ? (
                    <button
                      className="text-button danger-link"
                      onClick={() => setConfirmDelete(true)}
                    >
                      Delete my account
                    </button>
                  ) : (
                    <div className="danger-zone" role="group" aria-label="Delete account">
                      <p>
                        This permanently deletes your account, synced puzzles,
                        and badges from our server. Puzzles saved on this device
                        stay here.
                      </p>
                      <div className="account-alt">
                        <button
                          className="danger"
                          disabled={accountBusy}
                          onClick={() =>
                            accountAction(async () => {
                              await deleteAccount();
                              setProfile(null);
                              setConfirmDelete(false);
                              syncedIds.current.clear();
                              setAccountNote("Your account has been deleted.");
                            })
                          }
                        >
                          Delete forever
                        </button>
                        <button
                          className="secondary"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Keep my account
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              {accountNote && (
                <p className="account-note" role="status">
                  {accountNote}
                </p>
              )}
            </section>
          )}
          {accountConfig?.enabled && profile && (
            <FriendsPanel
              profile={profile}
              onProfile={setProfile}
              notify={notify}
              onOpenPlayer={openPlayer}
            />
          )}
          <section aria-labelledby="often-title">
            <h2 id="often-title" className="section-label">
              How often you play
            </h2>
            <p className="muted">
              Days you finished a daily puzzle. A missed day never resets
              anything.
            </p>
            <div className="consistency-grid">
              {(["week", "month", "year"] as const).map((period) => {
                const c = consistency(records, period, today);
                return (
                  <div key={period} className="consistency-tile">
                    <span className="tile-label">This {period}</span>
                    <strong>{c.percent}%</strong>
                    <meter
                      min={0}
                      max={c.elapsed}
                      value={c.played}
                      aria-label={`This ${period}: ${c.played} of ${c.elapsed} days`}
                    />
                    <small>
                      {c.played} of {c.elapsed}{" "}
                      {c.elapsed === 1 ? "day" : "days"}
                    </small>
                  </div>
                );
              })}
            </div>
            <p className="profile-totals">
              <span>
                <strong>{records.length}</strong> puzzles finished
              </span>
              <span>
                <strong>
                  {records.filter((r) => r.kind === "daily").length}
                </strong>{" "}
                daily puzzles
              </span>
            </p>
          </section>
          <section aria-labelledby="badges-title">
            <h2 id="badges-title" className="section-label">
              Badges
            </h2>
            <p className="muted">
              {new Set(awards.map((a) => a.id)).size} of {ACHIEVEMENTS.length}{" "}
              earned
            </p>
            <ul className="badge-grid">
              {[...ACHIEVEMENTS]
                .sort(
                  (a, b) =>
                    Number(awards.some((x) => x.id === b.id)) -
                    Number(awards.some((x) => x.id === a.id)),
                )
                .map((def) => (
                  <BadgeCard
                    key={def.id}
                    def={def}
                    awards={awards.filter((a) => a.id === def.id)}
                    progress={def.progress?.(achievementContext({ records, today }))}
                  />
                ))}
            </ul>
          </section>
        </main>
      )}
      {screen === "history" && (
        <main className="page">
          <Back />
          <p className="eyebrow">YOUR COLLECTION OF LITTLE WINS</p>
          <h1 className="page-title">Puzzle history</h1>
          {!historyRows.length ? (
            <div className="empty-state">
              <ClockCounterClockwise size={48} />
              <h2>Your first win belongs here.</h2>
              <p>
                Completed puzzles will be saved here, along with their results
                and a way to challenge a friend.
              </p>
              <button className="primary" onClick={() => go("setup")}>
                Find a puzzle <ArrowRight />
              </button>
            </div>
          ) : (
            <div className="history-list">
              {historyRows.map((row) => (
                <button
                  key={row.id}
                  onClick={() => {
                    setResult(row.game);
                    go("results");
                  }}
                >
                  <span className="history-icon">
                    {row.variant === "hue" ? (
                      <Palette />
                    ) : row.variant === "jigsaw" ? (
                      <PuzzlePiece />
                    ) : (
                      <Hash />
                    )}
                  </span>
                  <span>
                    <strong>
                      {labels[row.variant]}{" "}
                      <small className="capitalize">
                        · {row.difficulty}
                      </small>
                    </strong>
                    <small>
                      {new Date(row.at).toLocaleDateString()} ·{" "}
                      {formatTime(row.seconds)} · {row.accuracy ?? "—"}%
                      accuracy
                    </small>
                  </span>
                  <CaretDown className="rotate" />
                </button>
              ))}
            </div>
          )}
        </main>
      )}
      {screen === "results" && activeSession && (
        <main className="page results-page">
          <Back to="history" />
          {renderResult(activeSession)}
        </main>
      )}
      {screen === "leaderboard" && (
        <main className="page leaderboard-page">
          <Back />
          <LeaderboardScreen
            signedIn={!!profile}
            onOpenProfile={() => go("profile")}
            onOpenPlayer={openPlayer}
          />
        </main>
      )}
      {screen === "player" && viewedPlayer && (
        <main className="page player-page">
          <Back to={playerReturn} />
          <PlayerProfileScreen
            playerKey={viewedPlayer}
            today={today}
            signedIn={!!profile}
            onOpenOwnProfile={() => go("profile")}
            onSignIn={() => go("profile")}
            notify={notify}
            renderBadges={(earned, featured) => (
              <ul className="badge-grid">
                {ACHIEVEMENTS.filter((d) => earned.some((a) => a.id === d.id))
                  .sort(
                    (a, b) =>
                      Number(featured.includes(b.id)) -
                      Number(featured.includes(a.id)),
                  )
                  .map((def) => {
                    const a = earned.find((x) => x.id === def.id)!;
                    return (
                      <BadgeCard
                        key={def.id}
                        def={def}
                        awards={Array.from({ length: a.count }, (_, i) => ({
                          id: def.id,
                          key: `${def.id}:${i}`,
                          earnedAt: a.lastEarnedAt,
                        }))}
                      />
                    );
                  })}
              </ul>
            )}
          />
        </main>
      )}
      {screen === "friends" && (
        <main className="page">
          <Back to={session ? "game" : "home"} />
          <p className="eyebrow">DIFFERENT STRENGTHS. SHARED PUZZLES.</p>
          <h1 className="page-title">Friends’ results</h1>
          <p className="muted">
            Speed, precision, and independence each deserve their moment.
            Compare times at the same level.
          </p>
          {busy ? (
            <p>Loading results…</p>
          ) : !challengeData?.results.length ? (
            <div className="empty-state">
              <Users size={45} />
              <h2>No results here yet.</h2>
              <p>
                {challengeData
                  ? "Complete your puzzle to add your result."
                  : "Open a friend’s challenge link, or share a completed puzzle from your history."}
              </p>
              <button className="secondary" onClick={() => go("history")}>
                Open history
              </button>
            </div>
          ) : anyResultView &&
            (settings.resultViews.radar ||
              settings.resultViews.tracks ||
              settings.resultViews.grid) ? (
            <ResultViews
              theme={settings.theme}
              enabled={{ ...settings.resultViews, run: false, tape: false }}
              group={(() => {
                // The attempt to show as "you"; a result from another device has none.
                const own = session || result;
                const mine = own && isSession(own) ? own.challenge?.attemptId : undefined;
                const all = challengeData.results.map((r) =>
                  playerFromChallenge(r, challengeData.variant, mine),
                );
                const you = all.find((p) => p.you);
                return you ? groupWithYou(you, all) : all;
              })()}
            />
          ) : (
            <div className="friend-list">
              {challengeData.results.map((r, i) => (
                <article key={r.id || i}>
                  <h2>
                    {r.name || "A fellow puzzler"}{" "}
                    <small className="capitalize">{r.difficulty}</small>
                  </h2>
                  <div className="friend-metrics">
                    <span>
                      {formatTime(r.elapsedSeconds || 0)}
                      <small>active time</small>
                    </span>
                    <span>
                      {r.accuracy ?? "—"}%<small>accuracy</small>
                    </span>
                    <span>
                      {r.hints ?? 0}
                      <small>hints</small>
                    </span>
                  </div>
                  <p className="fine-print">
                    {r.assisted ? "Solved with assistance" : "Unassisted solve"}{" "}
                    · self-reported
                  </p>
                </article>
              ))}
            </div>
          )}
        </main>
      )}
      {screen === "roadmap" && (
        <main className="page roadmap-page">
          <Back />
          <p className="eyebrow">BUILT IN PUBLIC</p>
          <h1 className="page-title">What *doku is becoming.</h1>
          <p className="roadmap-lede">
            Play now without an account. Your current puzzle, preferences, and
            history stay saved in this browser. Optional Discord sign-in will
            add cross-device sync later; it will not become a ticket to play.
          </p>
          <div className="roadmap-actions" aria-label="Share feedback">
            <button className="primary" onClick={() => feedback("suggestion")}>
              <ChatCircleDots size={20} /> Suggest an idea
            </button>
            <button className="secondary" onClick={() => feedback("bug")}>
              <Bug size={20} /> Report a bug
            </button>
          </div>
          {!roadmap?.configured && !roadmapLoading && (
            <div className="roadmap-note">
              <GithubLogo size={24} />
              <div>
                <strong>Showing the launch plan for now.</strong>
                <p>
                  Add the repository name in Vercel after GitHub is created and
                  this page will replace these cards with live roadmap issues.
                </p>
              </div>
            </div>
          )}
          {roadmapLoading && (
            <p className="roadmap-sync" role="status">
              Checking GitHub for the latest roadmap…
            </p>
          )}
          {roadmapProblem && (
            <p className="roadmap-sync" role="status">
              GitHub is taking a breather. The launch plan is shown instead.
            </p>
          )}
          {roadmap?.configured && !roadmapLoading && !visibleRoadmap.length ? (
            <div className="empty-state roadmap-empty">
              <RoadHorizon size={48} />
              <h2>The next stretch is being mapped.</h2>
              <p>
                Roadmap issues will appear here as soon as they carry the
                <strong> roadmap</strong> label in GitHub.
              </p>
            </div>
          ) : (
            <div className="roadmap-columns">
              {roadmapLanes.map((lane) => (
                <section key={lane.id} className={`roadmap-lane ${lane.id}`}>
                  <header>
                    {lane.id === "shipped" ? (
                      <RocketLaunch size={20} />
                    ) : (
                      <RoadHorizon size={20} />
                    )}
                    <div>
                      <h2>{lane.label}</h2>
                      <p>{lane.description}</p>
                    </div>
                    <span>
                      {
                        visibleRoadmap.filter((card) => card.status === lane.id)
                          .length
                      }
                    </span>
                  </header>
                  <div>
                    {visibleRoadmap
                      .filter((card) => card.status === lane.id)
                      .map((card) => (
                        <article key={card.id} className="roadmap-card">
                          <h3>{card.title}</h3>
                          <p>{card.body}</p>
                          <footer>
                            {card.updatedAt && (
                              <small>
                                Updated{" "}
                                {new Date(card.updatedAt).toLocaleDateString()}
                              </small>
                            )}
                            {card.url && (
                              <button
                                onClick={() => openExternalUrl(card.url!)}
                              >
                                View #{card.number} <ArrowRight size={14} />
                              </button>
                            )}
                          </footer>
                        </article>
                      ))}
                  </div>
                </section>
              ))}
            </div>
          )}
          <p className="fine-print roadmap-fine-print">
            Suggestions are public GitHub issues so people can search, discuss,
            and avoid duplicates. A GitHub account is needed to submit one; it
            is never needed to play or keep browser-local progress.
          </p>
        </main>
      )}
      {screen === "how" && (
        <main className="page instructions">
          <Back to={howReturn} />
          <p className="eyebrow">A LITTLE GUIDANCE</p>
          <h1 className="page-title">Make yourself at home.</h1>
          <h2>One of each. Everywhere.</h2>
          <p>
            Fill every row, column, and outlined region with each of the nine
            values exactly once. In sudoku, those values are numbers. In
            huedoku, they’re colors and shapes. Jigsadoku changes the shape of
            the regions.
          </p>
          <RingExample />
          <h2>Two ways to put things in place.</h2>
          <p>
            <strong>Cell first:</strong> select a square, then a keypad value.{" "}
            <strong>Value first:</strong> choose a keypad value, then tap as
            many squares as you need. Tap the active value again—or tap away—to
            clear it.
          </p>
          <InputModeDemo />
          <h2>Leave yourself a little note.</h2>
          <p>
            Switch to Notes to add or remove candidates. Their positions match
            the keypad. In huedoku, each note is a single colored shape. More
            has Autofill Notes and Hide Notes; hiding notes keeps them saved.
          </p>
          <h2>Help is here when you want it.</h2>
          <p>
            More includes hints and manual answer checks. Turn on{" "}
            <strong>Auto-check entries</strong> in Settings to mark an incorrect
            pen entry immediately. There are no lives to lose, and your result
            remembers assistance used even if you turn it off later.
          </p>
          <h2>Your time is your business.</h2>
          <p>
            Tap the timer to hide or show it. Choose its default in Settings.
            Time counts only while you’re on the visible game screen. Hiding the
            timer changes its display, not its measurement.
          </p>
          <h2>Pass a good puzzle along.</h2>
          <p>
            Open a completed puzzle from History and choose Challenge a friend.
            They get the same puzzle family and can pick their own level.
            Results show difficulty, first-entry accuracy, hints, and active
            solve time.
          </p>
          <h2>Keyboard shortcuts</h2>
          <p>
            Use the number keys for values, arrow keys to select a cell, N for notes,
            Delete to erase, and Command/Ctrl + Z to undo. Add Shift to redo.
          </p>
          <h2>Playing in Discord</h2>
          <p>
            Add *doku with the <strong>applications.commands</strong> scope,
            then open it from Discord’s App Launcher in a server channel. The
            default Activity launch can post its own “playing” message. Basic
            play and user-approved sharing do not need access to read channel
            history.
          </p>
          <p>
            For a later live group card, a server admin would install the
            optional bot with only View Channel, Send Messages, Embed Links, and
            Attach Files where the card should live. Read Message History is not
            needed if *doku keeps the message ID it created.
          </p>
          {marketingSite && (
            <p>
              <a
                href="https://docs.discord.com/developers/activities/building-an-activity"
                target="_blank"
                rel="noreferrer"
              >
                Discord’s Activity setup guide
              </a>{" "}
              ·{" "}
              <a
                href="https://docs.discord.com/developers/platform/oauth2-and-permissions"
                target="_blank"
                rel="noreferrer"
              >
                OAuth and permissions reference
              </a>
            </p>
          )}
          <h2>Your progress</h2>
          <p>
            Solo progress, preferences, history, and unfinished games are saved
            in this browser. Back to menu is always safe; choose Resume puzzle
            when you return. Clearing browser data removes local progress.
            Optional Discord sign-in and cross-device history are planned, but
            not enabled yet.
          </p>
          <button
            className="primary"
            onClick={() =>
              session && !session.completedAt ? go("game") : go("setup")
            }
          >
            {session && !session.completedAt ? "Back to puzzle" : "Let’s play"}{" "}
            <ArrowRight />
          </button>
        </main>
      )}
      {screen === "privacy" && (
        <main className="page instructions legal-page">
          <Back />
          <p className="eyebrow">PRIVACY · EFFECTIVE SEPTEMBER 11, 2026</p>
          <h1 className="page-title">Your puzzles are not ad inventory.</h1>
          <p>
            This is a plain-language launch policy for *doku. It will be updated
            before any material change to the data the game collects or how that
            data is used.
          </p>
          <h2>What stays on your device</h2>
          <p>
            Without an account, your unfinished puzzle, preferences, display
            name, and local history are stored in your browser. Clearing site
            data removes that local information.
          </p>
          <h2>What reaches the service</h2>
          <p>
            When you create or join a challenge, the service stores the puzzle
            identifier, chosen difficulty, display name, submitted play events,
            completion time, and the result metrics calculated from those
            events. Notes are not submitted. Friendly results are labeled
            self-reported.
          </p>
          <h2>Discord information</h2>
          <p>
            Inside Discord, *doku requests basic identity so it can show your
            Discord name and, when account sync is added, connect your own
            history across places. The current build does not read channel
            message history, contacts, or private messages.
          </p>
          <h2>Public feedback</h2>
          <p>
            Written Ringdoku feedback is optional and appears on the public
            testing results page with your consent. The form sends your
            comment and uses a rate limit to prevent spam. Suggest an idea and
            Report a bug open GitHub Issue Forms. Anything
            submitted there is public and handled under GitHub’s account and
            privacy terms. Playing *doku never requires a GitHub account.
          </p>
          <h2>How information is used</h2>
          <p>
            Information is used to run puzzles, resume play, compare invited
            challenge results, prevent abuse, and diagnose service problems.
            *doku does not sell personal information or use puzzle history for
            targeted advertising.
          </p>
          <h2>Sharing and visibility</h2>
          <p>
            A result is shared only when you choose to submit or challenge
            friends. People with a challenge link can see the display names and
            result metrics attached to that challenge. Do not use a display name
            you do not want others to see.
          </p>
          <h2>Retention and deletion</h2>
          <p>
            Local data remains until you clear it. Hosted challenge data is
            retained while the challenge service operates so links and
            comparisons continue to work. A deletion-request process and final
            retention schedule must be published before broad public launch.
          </p>
          <h2>Contact and changes</h2>
          <p>
            Privacy requests can be sent through the support contact on *doku’s
            official Discord application listing. Material policy changes will
            be dated on this page.
          </p>
        </main>
      )}
      {screen === "terms" && (
        <main className="page instructions legal-page">
          <Back />
          <p className="eyebrow">TERMS · EFFECTIVE SEPTEMBER 11, 2026</p>
          <h1 className="page-title">Play nice. Puzzle freely.</h1>
          <p>
            These launch terms govern use of *doku on the web and as a Discord
            Activity. By playing, you agree to use the service lawfully and
            without interfering with anyone else’s play.
          </p>
          <h2>The game</h2>
          <p>
            *doku provides unlimited logic puzzles, optional assistance, local
            history, and friendly challenge comparisons. Features may change as
            the game is tested and improved.
          </p>
          <h2>Friendly results, not certified competition</h2>
          <p>
            Times and play histories originate from the client. The service
            validates completed grids and calculates submitted metrics, but
            results are not anti-cheat verified and must not be used for
            gambling, prizes, rankings with material consequences, or claims of
            independent achievement.
          </p>
          <h2>Your responsibilities</h2>
          <p>
            Do not attack the service, automate abusive traffic, impersonate
            another person, post unlawful or harassing names or content, or
            attempt to expose private challenge credentials. Discord use is also
            subject to Discord’s own terms and community rules.
          </p>
          <p>
            Roadmap discussions, suggestions, and bug reports submitted on
            GitHub are public and are also subject to GitHub’s terms.
          </p>
          <h2>Availability</h2>
          <p>
            The service is provided as available during its early release.
            Puzzles or history may occasionally be unavailable, and locally
            stored data can be lost when browser storage is cleared. Keep
            anything important somewhere else.
          </p>
          <h2>Intellectual property</h2>
          <p>
            The *doku name, artwork, interface, and original game presentation
            belong to their respective owner. You may share the challenge links
            and result graphics that the product provides for personal,
            noncommercial play.
          </p>
          <h2>Enforcement and changes</h2>
          <p>
            Access may be limited for abuse, security threats, or legal
            requirements. Material changes to these terms will be dated here.
            Questions can be sent through the support contact on the official
            Discord application listing.
          </p>
        </main>
      )}
      {screen === "styleguide" && (
        <main className="page styleguide-page">
          <Back />
          <p className="eyebrow">FOR DEV REFERENCE</p>
          <h1 className="page-title">Every state, at a glance.</h1>
          <p className="muted">
            One rendering of every meaningful board, note, and keypad state
            across each theme — for spotting regressions and designing new
            themes. Not part of the game itself.
          </p>
          <label className="sg-theme-picker">
            Preview theme
            <span>
              <select
                aria-label="Preview theme"
                value={sgTheme}
                onChange={(e) => setSgTheme(e.target.value as Theme)}
              >
                {themeOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <CaretDown size={18} />
            </span>
          </label>
          <div className="doku sg-preview" data-theme={sgTheme}>
            <section className="sg-section">
              <h2>Choices &amp; surfaces</h2>
              <div className="type-options">
                {types.map(([v, title, desc, Icon], i) => (
                  <button
                    key={v}
                    className={`type-option ${i === 0 ? "chosen" : ""}`}
                    tabIndex={-1}
                    aria-hidden="true"
                    style={{ pointerEvents: "none" }}
                  >
                    <Icon size={30} />
                    <span><strong>{title}</strong><small>{desc}</small></span>
                    {i === 0 && <Check size={22} />}
                  </button>
                ))}
              </div>
              <div className="level-options">
                <button className="chosen" tabIndex={-1} aria-hidden="true">Easy</button>
                <button tabIndex={-1} aria-hidden="true">Medium</button>
                <button tabIndex={-1} aria-hidden="true">Hard</button>
              </div>
              <div className="dialog-actions">
                <button className="primary" tabIndex={-1} aria-hidden="true">Primary action</button>
                <button className="secondary" tabIndex={-1} aria-hidden="true">Secondary action</button>
              </div>
              <p className="notice">Notice text on its own surface.</p>
              <p className="share-link">stardoku.app · a shared puzzle</p>
              <div className="achievement">
                <div>
                  <strong>A puzzle completed.</strong>
                  <p>Achievement description on its own surface.</p>
                </div>
              </div>
            </section>
            <section className="sg-section">
              <h2>Cells — classic</h2>
              <div className="sg-grid">
                <SGItem label="given · .cell.given">
                  <SGCell value={6} given />
                </SGItem>
                <SGItem label="entry · .cell.entry">
                  <SGCell value={3} />
                </SGItem>
                <SGItem label="selected · .selected">
                  <SGCell value={7} selected />
                </SGItem>
                <SGItem label="matching · .matching">
                  <SGCell value={7} matching />
                </SGItem>
                <SGItem label="selected + matching">
                  <SGCell value={7} selected matching />
                </SGItem>
                <SGItem label="error · .error">
                  <SGCell value={4} error />
                </SGItem>
                <SGItem label="unit complete · .celebrating">
                  <SGCell value={5} celebrating />
                </SGItem>
                <SGItem label="value complete · .value-celebrating">
                  <SGCell value={9} valueCelebrating />
                </SGItem>
              </div>
            </section>
            <section className="sg-section">
              <h2>Cells — huedoku</h2>
              <div className="sg-grid">
                {Array.from({ length: 9 }, (_, i) => (
                  <SGItem key={i} label={`filled · hue ${i + 1}`}>
                    <SGCell value={i + 1} hue />
                  </SGItem>
                ))}
                <SGItem label="selected · .hue-filled.selected">
                  <SGCell value={4} hue selected />
                </SGItem>
                <SGItem label="matching · .hue-filled.matching">
                  <SGCell value={4} hue matching />
                </SGItem>
              </div>
            </section>
            <section className="sg-section">
              <h2>Notes</h2>
              <div className="sg-grid">
                <SGItem label="notes · .notes-grid">
                  <SGCell notes={[2, 4, 6]} />
                </SGItem>
                <SGItem label="selected notes · .selected .notes-grid">
                  <SGCell notes={[2, 4, 6]} selected />
                </SGItem>
                <SGItem label="selected + matching notes">
                  <SGCell notes={[2, 4, 6]} selected matching noteMatchValue={6} />
                </SGItem>
                <SGItem label="notes + match · .note-match">
                  <SGCell notes={[2, 4, 6]} noteMatchValue={6} />
                </SGItem>
                <SGItem label="hue notes · .notes-grid">
                  <SGCell notes={[1, 6, 9]} hue />
                </SGItem>
                <SGItem label="hue notes + match · .note-match">
                  <SGCell notes={[1, 6, 9]} noteMatchValue={9} hue />
                </SGItem>
              </div>
            </section>
            <section className="sg-section">
              <h2>Keypad</h2>
              <div className="sg-grid">
                <SGItem label="default">
                  <SGKey value={5} />
                </SGItem>
                <SGItem label="active · .active">
                  <SGKey value={5} active />
                </SGItem>
                <SGItem label="complete · .complete .key-complete">
                  <SGKey value={5} complete />
                </SGItem>
                <SGItem label="value complete · .value-celebrating">
                  <SGKey value={9} celebrating />
                </SGItem>
                <SGItem label="hue · default">
                  <SGKey value={7} hue />
                </SGItem>
                <SGItem label="hue · active">
                  <SGKey value={7} hue active />
                </SGItem>
                <SGItem label="hue · complete">
                  <SGKey value={7} hue complete />
                </SGItem>
              </div>
            </section>
            <section className="sg-section">
              <h2>Jigsaw regions</h2>
              <p className="muted">Given and entered numbers, selected notes, and a matching value.</p>
              <SGJigsawBoard />
              <div className="sg-grid sg-grid-chips">
                {Array.from({ length: 9 }, (_, i) => (
                  <SGItem key={i} label={`region ${i} · var(--jigsaw-${i})`}>
                    <div
                      className="sg-chip"
                      style={{ background: `var(--jigsaw-${i})` }}
                    />
                  </SGItem>
                ))}
              </div>
            </section>
          </div>
        </main>
      )}
      <Modal
        preview={preview}
        open={sheet === "settings"}
        title="Make it yours"
        onClose={() => setSheet(null)}
      >
        <h3>How you play</h3>
        <div className="input-mode-card">
          <div className="input-mode-head">
            <span>Filling order</span>
            <button
              type="button"
              className="help-button"
              popoverTarget="input-order-help"
              aria-label="What do cell first and value first mean?"
            >
              <Question size={16} weight="bold" />
            </button>
          </div>
          <div className="segmented" role="radiogroup" aria-label="Filling order">
            <button
              type="button"
              role="radio"
              aria-checked={settings.input === "cell"}
              onClick={() => {
                if (settings.input !== "cell") {
                  setPreference("input", "cell");
                  clearSelection();
                }
              }}
            >
              Cell first
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={settings.input === "value"}
              onClick={() => {
                if (settings.input !== "value") {
                  setPreference("input", "value");
                  clearSelection();
                }
              }}
            >
              Value first
            </button>
          </div>
          <small>
            {settings.input === "value"
              ? "Choose a value, then tap squares. Tap the value again to put it down."
              : "Choose a square, then a value."}
          </small>
          <div
            id="input-order-help"
            popover="auto"
            role="dialog"
            className="help-popover"
            aria-label="Cell first and value first"
          >
            <p>
              <strong>Cell first</strong> (off): tap a square, then a value.
            </p>
            <p>
              <strong>Value first</strong> (on): tap a value, then tap as many
              squares as you like. Tap the value again to put it down.
            </p>
            <InputModeDemo />
            <button
              type="button"
              className="secondary"
              popoverTarget="input-order-help"
              popoverTargetAction="hide"
            >
              Got it
            </button>
          </div>
        </div>
        <Toggle
          label="Highlight matching values"
          value={settings.matches}
          onChange={(v) => setPreference("matches", v)}
        />
        <Toggle
          label="Show conflicts"
          description="Highlight duplicates in rows, columns, or regions."
          value={settings.conflicts}
          onChange={(v) => setPreference("conflicts", v)}
        />
        <Toggle
          label="Auto-check entries"
          description="Show an incorrect pen entry immediately. Counts as assistance."
          value={settings.autocheck}
          onChange={(v) => setPreference("autocheck", v)}
        />
        <Toggle
          label="Automatically remove notes"
          description="Clear matching candidates from related squares."
          value={settings.removeNotes}
          onChange={(v) => setPreference("removeNotes", v)}
        />
        <Toggle
          label="Little celebrations"
          description="Highlight completed rows, columns, and regions."
          value={settings.celebrations}
          onChange={(v) => setPreference("celebrations", v)}
        />
        <Toggle
          label="Show timer by default"
          description="For new games. Tap the current timer anytime."
          value={settings.timer}
          onChange={(v) => setPreference("timer", v)}
        />
        <h3>Appearance</h3>
        <div className="theme-options">
          {themeOptions.map((t) => (
            <button
              key={t.id}
              className={`theme-swatch theme-${t.id} ${settings.theme === t.id ? "chosen" : ""}`}
              aria-pressed={settings.theme === t.id}
              onClick={() => setPreference("theme", t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <h3>Numbers &amp; notes</h3>
        <label className="setting-stack">
          Number size{" "}
          <input
            aria-label="Number size"
            type="range"
            min="0.85"
            max="1.2"
            step="0.05"
            value={settings.size}
            onChange={(e) => setPreference("size", Number(e.target.value))}
          />
        </label>
        <label className="setting-stack">
          Note size{" "}
          <input
            aria-label="Note size"
            type="range"
            min="1"
            max="1.35"
            step="0.05"
            value={settings.noteSize}
            onChange={(e) => setPreference("noteSize", Number(e.target.value))}
          />
        </label>
        <label className="setting-row">
          Number font
          <select
            aria-label="Number font"
            value={settings.font}
            onChange={(e) =>
              setPreference("font", e.target.value as Settings["font"])
            }
          >
            <option value="theme">Theme default</option>
            <option value="sans">Clean</option>
            <option value="serif">Bookish</option>
            <option value="mono">Monospace</option>
          </select>
        </label>
        <label className="setting-row">
          Number weight
          <select
            aria-label="Number weight"
            value={settings.weight}
            onChange={(e) =>
              setPreference(
                "weight",
                e.target.value === "theme" ? "theme" : Number(e.target.value),
              )
            }
          >
            <option value="theme">Theme default</option>
            <option value={400}>Regular</option>
            <option value={500}>Medium</option>
            <option value={700}>Bold</option>
          </select>
        </label>
        <h3>Your name</h3>
        <label className="setting-stack">
          Challenge name
          {preview ? (
            <KeyboardInput
              aria-label="Challenge name"
              value={playerName}
              maxLength={40}
              placeholder="A fellow puzzler"
              onChange={(e) => setPlayerName(e.target.value)}
            />
          ) : (
            <input
              aria-label="Challenge name"
              value={playerName}
              maxLength={40}
              placeholder="A fellow puzzler"
              onChange={(e) => setPlayerName(e.target.value)}
            />
          )}
        </label>
        <h3>Result displays</h3>
        <p className="muted setting-intro">
          Choose which views appear after you finish a puzzle.
        </p>
        {RESULT_VIEWS.map((v) => (
          <Toggle
            key={v.id}
            label={v.label}
            description={v.description}
            value={settings.resultViews[v.id]}
            onChange={(on) =>
              setPreference("resultViews", {
                ...settings.resultViews,
                [v.id]: on,
              })
            }
          />
        ))}
      </Modal>
      <Modal
        preview={preview}
        open={sheet === "more"}
        title="Puzzle options"
        onClose={() => setSheet(null)}
      >
        <div className="menu-list">
          <h3 className="menu-section">This puzzle</h3>
          <button
            disabled={!session || !!session.completedAt}
            onClick={() => {
              setSheet(null);
              setConfirm("reset");
            }}
          >
            <ArrowCounterClockwise /> Clear board / start over
          </button>
          {!isDaily(session) && (
            <button
              onClick={() => {
                setSheet(null);
                setConfirm("level");
              }}
            >
              <Hash /> Change level / start a new puzzle
            </button>
          )}
          <h3 className="menu-section">Playing aids</h3>
          <button
            onClick={() => {
              setSession((s) => (s ? restore(s, true) : s));
              setSheet(null);
            }}
            disabled={!session?.future.length}
          >
            <ArrowClockwise /> Redo
          </button>
          <button
            disabled={!!session?.completedAt}
            onClick={() => {
              setSession((s) => (s ? autofill(s) : s));
              setHideNotes(false);
              setSheet(null);
              notify("Candidate notes filled. You can undo this.");
            }}
          >
            <Hash /> Autofill notes
          </button>
          <button
            onClick={() => {
              setHideNotes((v) => !v);
              setSheet(null);
            }}
          >
            {hideNotes ? <Eye /> : <EyeSlash />}
            {hideNotes ? "Show notes" : "Hide notes"}
          </button>
          <button disabled={!!session?.completedAt} onClick={hint}>
            <Lightbulb /> Get a hint
          </button>
          <button
            disabled={selected === null || !!session?.completedAt}
            onClick={() => selected !== null && checkAnswers(selected)}
          >
            <CheckCircle /> Check this {ring ? "cell" : "square"}
          </button>
          <button
            disabled={!!session?.completedAt}
            onClick={() => checkAnswers()}
          >
            <Check /> Check puzzle
          </button>
          <button
            disabled={selected === null || !!session?.completedAt}
            onClick={() => {
              setSheet(null);
              setConfirm("reveal");
            }}
          >
            <Eye /> Reveal this {ring ? "cell" : "square"}
          </button>
          <h3 className="menu-section">Around *doku</h3>
          <button onClick={friends}>
            <Users /> Friends’ results
          </button>
          <button onClick={() => go("history")}>
            <ClockCounterClockwise /> Puzzle history
          </button>
          <button onClick={() => go("leaderboard")}>
            <Trophy /> Leaderboards
          </button>
          <button onClick={() => go("profile")}>
            <Medal /> Profile & badges
          </button>
          <button onClick={() => openHow("game", !!ring)}>
            <Lightbulb /> How to play
          </button>
          <button onClick={() => go("roadmap")}>
            <RoadHorizon /> Roadmap & updates
          </button>
          <h3 className="menu-section">Feedback</h3>
          <button onClick={() => feedback("suggestion")}>
            <ChatCircleDots /> Suggest an idea
          </button>
          <button onClick={() => feedback("bug")}>
            <Bug /> Report a bug
          </button>
          <button onClick={() => go("home")}>
            <House /> Home · progress saved
          </button>
        </div>
      </Modal>
      <Modal
        preview={preview}
        open={confirm !== null}
        title={
          confirm === "reveal"
            ? `Reveal this ${ring ? "cell" : "square"}?`
            : confirm === "new"
              ? "Start a new puzzle?"
              : confirm === "reset"
                ? "Clear this board?"
                : "Change level?"
        }
        onClose={() => setConfirm(null)}
      >
        <p>
          {confirm === "reveal"
            ? "This will enter the answer and record a reveal on your result."
            : confirm === "new"
              ? "This replaces your unfinished puzzle. Completed puzzles stay in History."
              : confirm === "reset"
                ? "Clear your entries and notes and restart the timer on this exact puzzle, at the same level. Earlier assistance and first-entry accuracy stay on this attempt’s result. This cannot be undone."
                : "Choose a different level in the same puzzle family. Your current entries and notes will be replaced when you start. Completed puzzles stay in History."}
        </p>
        <div className="dialog-actions">
          <button className="secondary" onClick={() => setConfirm(null)}>
            Keep playing
          </button>
          <button
            className="primary"
            onClick={() => {
              if (confirm === "reveal") {
                if (selected !== null)
                  setSession((s) => (s ? reveal(s, selected) : s));
                setConfirm(null);
              } else if (confirm === "new") {
                if (isDaily(session)) park(session);
                void start();
              } else if (confirm === "reset") {
                if (session && !session.completedAt) {
                  openSession(resetSession(session));
                  setTimerReset(n => n + 1);
                  notify("Puzzle reset. Same puzzle, same level.");
                } else setConfirm(null);
              } else if (!isDaily(session)) {
                if (session) {
                  setVariant(session.puzzle.variant);
                  setDifficulty(session.puzzle.difficulty);
                  setLevelSeed(session.puzzle.seed);
                  const id = session.challenge?.id ?? null;
                  setChallengeId(id);
                  if (challengeData?.id !== id) setChallengeData(null);
                }
                setConfirm(null);
                go("setup");
              }
            }}
          >
            {confirm === "reveal"
              ? "Reveal answer"
              : confirm === "new"
                ? "Start new puzzle"
                : confirm === "reset"
                  ? "Clear board"
                  : "Choose level"}
          </button>
        </div>
      </Modal>
      <Modal preview={preview} open={sheet === "ring-feedback"} title="Ringdoku feedback" onClose={() => setSheet(null)}>
        {sheet === "ring-feedback" && <RingFeedback preview={preview} />}
      </Modal>
      <div
        className={`toast ${toast ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {toast}
      </div>
    </div>
  );
}
