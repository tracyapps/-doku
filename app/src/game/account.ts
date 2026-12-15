// Client side of optional accounts. Guest play never touches this file.
// Web uses the session cookie; the bearer token is kept too so the Discord
// Activity and the native app (where cookies are unreliable) can sign in.
import { createAuthClient } from "better-auth/client";
import { magicLinkClient } from "better-auth/client/plugins";
import { passkeyClient } from "@better-auth/passkey/client";
import { ringLayoutVersions } from "./ringdoku";
import type { PlayRecord } from "./records.js";

const TOKEN = "doku.auth.token.v1";
const readToken = () => {
  try { return localStorage.getItem(TOKEN) || ""; } catch { return ""; }
};
const writeToken = (t: string | null) => {
  try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch { /* private mode */ }
};

export const authClient = createAuthClient({
  baseURL: typeof location === "undefined" ? "http://localhost" : location.origin,
  plugins: [magicLinkClient(), passkeyClient()],
  fetchOptions: {
    auth: { type: "Bearer", token: readToken },
    onSuccess: (ctx) => {
      const t = ctx.response.headers.get("set-auth-token");
      if (t) writeToken(t);
    },
  },
});

export type Profile = {
  id: string;
  name: string;
  email: string;
  handle: string | null;
  image: string | null;
  featuredBadges: string[];
  publicProfile: boolean;
};
export type AccountConfig = {
  enabled: boolean;
  providers: { email?: boolean; passkey?: boolean; discord?: boolean; apple?: boolean };
};

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken();
  const send = (authorized: boolean) =>
    fetch(`/api${path}`, {
      ...init,
      credentials: "same-origin",
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(authorized && token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
  let response = await send(true);
  // A saved token takes the place of the session cookie on every request, even
  // once its own session has ended. So for your own account, a 401 while a
  // token was sent is retried on the cookie alone, and that token is dropped.
  if (response.status === 401 && token && path.startsWith("/me")) {
    writeToken(null);
    response = await send(false);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(new Error(data.error || "Something went wrong. Please try again."), { status: response.status });
  return data as T;
}

/** How sign-in is available here. Throws when the service can't be reached:
 *  that is not an answer, while `enabled: false` means accounts are off. */
export const getAccountConfig = () => api<AccountConfig>("/account/config");

/** The account's settings that follow you between devices, or null before any device has saved them. */
export type Preferences = { settings: Record<string, unknown>; changedAt: string } | null;
/** The signed-in profile with the account's synced settings, or null for guests. */
export async function getAccount(): Promise<{ profile: Profile; preferences: Preferences } | null> {
  try {
    const { profile, preferences } = await api<{ profile: Profile; preferences: Preferences }>("/me");
    return { profile, preferences };
  } catch (e) {
    if ((e as { status?: number }).status === 401) return null;
    throw e;
  }
}
/** The signed-in profile, or null for guests. */
export async function getMe(): Promise<Profile | null> {
  return (await getAccount())?.profile ?? null;
}

export const updateProfile = (patch: Partial<Pick<Profile, "name" | "handle" | "featuredBadges" | "publicProfile">>) =>
  api<{ profile: Profile }>("/me/profile", { method: "PUT", body: JSON.stringify(patch) }).then((r) => r.profile);

/** Every finished game saved to the account, from every device. */
export const getMyRecords = () =>
  api<{ records: PlayRecord[] }>(`/me/records?ringLayouts=${encodeURIComponent(ringLayoutVersions.join(","))}`).then((r) => r.records);
/** Send local records the server may not have; get back the full list. */
export const syncRecords = (records: PlayRecord[]) =>
  api<{ records: PlayRecord[]; added: number; rejected: number }>("/me/records", { method: "POST", body: JSON.stringify({ records, ringLayouts: ringLayoutVersions }) });
/** Save the settings that follow the account. `changedAt` is the time of the change, so the most recent one wins. */
export const savePreferences = (settings: Record<string, unknown>, changedAt: string) =>
  api<Preferences>("/me/preferences", { method: "PUT", body: JSON.stringify({ settings, changedAt }) });

export async function downloadMyData() {
  const token = readToken();
  const response = await fetch("/api/me/export", {
    credentials: "same-origin",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error("Couldn't prepare your data. Please try again.");
  const url = URL.createObjectURL(await response.blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: "doku-data.json" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function deleteAccount() {
  await api("/me", { method: "DELETE" });
  writeToken(null);
  discordUser.clear();
}

export async function signOut() {
  const token = readToken();
  // Forget the token first: sent with the request below, it would take the
  // place of the cookie, and the cookie's session would stay signed in.
  writeToken(null);
  discordUser.clear();
  await authClient.signOut().catch(() => undefined);
  if (token)
    // The Discord Activity signs in with the token alone, so end that session too.
    await fetch("/api/auth/sign-out", { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
}

const back = "/profile/";
export async function sendMagicLink(email: string) {
  beforeRedirectSignIn();
  const { error } = await authClient.signIn.magicLink({ email, callbackURL: back, errorCallbackURL: `${back}?signin=error` });
  if (error) throw new Error(error.message || "Couldn't send the link. Check the address and try again.");
}
export async function signInWithPasskey() {
  const result = await authClient.signIn.passkey();
  if (result?.error) throw new Error(result.error.message || "Passkey sign-in didn’t finish.");
}
// A sign-in that finishes with a redirect (email link, Discord, Apple) sets a
// session cookie the page never sees as a token, so an older token must not be
// left behind to take its place.
const beforeRedirectSignIn = () => writeToken(null);
export async function addPasskey() {
  const result = await authClient.passkey.addPasskey({ name: "*doku" });
  if (result?.error) throw new Error(result.error.message || "Couldn't add a passkey.");
}
// The Discord user who last signed in to *doku inside the Discord Activity on
// this device. The next launch can then sign them back in without a button.
const DISCORD_USER = "doku.auth.discordUser.v1";
const readDiscordUser = () => {
  try { return localStorage.getItem(DISCORD_USER) || ""; } catch { return ""; }
};
export const discordUser = {
  get: readDiscordUser,
  set: (id: string) => { try { localStorage.setItem(DISCORD_USER, id); } catch { /* private mode */ } },
  clear: () => { try { localStorage.removeItem(DISCORD_USER); } catch { /* private mode */ } },
};
/** Inside the Discord Activity: sign in through the Discord SDK instead of
 *  a redirect (Discord blocks redirects inside its frame). With `silent`, no
 *  prompt is shown and only an account this Discord user already connected
 *  is signed in to; nothing is ever created. */
export async function signInWithDiscordActivity(silent = false) {
  const { discordSignIn } = await import("./network.js");
  const credentials = await discordSignIn({ silent }); // throws with Discord's reason
  const { token, discordId } = await api<{ token: string; discordId: string }>("/account/discord-activity", {
    method: "POST",
    body: JSON.stringify(silent ? { ...credentials, create: false } : credentials),
  });
  writeToken(token);
  discordUser.set(discordId);
  return discordId;
}
export async function signInWithProvider(provider: "discord" | "apple") {
  beforeRedirectSignIn();
  const result = await authClient.signIn.social({ provider, callbackURL: back, errorCallbackURL: `${back}?signin=error` });
  if (result?.error) {
    const name = provider === "discord" ? "Discord" : "Apple";
    throw new Error(result.error.message || `Couldn't start ${name} sign-in. Please try again.`);
  }
}
export const passkeysSupported = () =>
  typeof window !== "undefined" && window.isSecureContext && "PublicKeyCredential" in window;

/* ---- Friends + leaderboards ---- */
export type Friend = { id: string; name: string; handle: string | null; image: string | null };
export const getFriends = () =>
  api<{ inviteCode: string; friends: Friend[]; incoming: Friend[]; outgoing: Friend[] }>("/me/friends");
export const addFriend = (code: string) =>
  api<{ friend: Friend }>("/me/friends", { method: "POST", body: JSON.stringify({ code }) }).then((r) => r.friend);
export const removeFriend = (id: string) => api(`/me/friends/${encodeURIComponent(id)}`, { method: "DELETE" });
export const newInviteCode = () =>
  api<{ inviteCode: string }>("/me/friends/invite", { method: "POST" }).then((r) => r.inviteCode);
export const inviteLink = (code: string) => `${location.origin}/profile/?friend=${encodeURIComponent(code)}`;

// An invite link opened before signing in is remembered until sign-in.
const PENDING_FRIEND = "doku.pendingFriend.v1";
export const pendingFriendCode = {
  get: () => { try { return localStorage.getItem(PENDING_FRIEND) || ""; } catch { return ""; } },
  set: (c: string) => { try { localStorage.setItem(PENDING_FRIEND, c); } catch { /* private mode */ } },
  clear: () => { try { localStorage.removeItem(PENDING_FRIEND); } catch { /* private mode */ } },
};

export type BoardPeriod = "week" | "month" | "year" | "all";
export type BoardScope = "friends" | "global";
export type BoardViewName = "points" | "consistency" | "speed" | "accuracy" | "independence";
export type BoardEntry = {
  rank: number;
  you: boolean;
  hidden: boolean; // your own row on the global board when you haven't opted in
  player: Friend;
  row: {
    points: number; dailies: number; days: number; consistency: number;
    speed: number; accuracy: number; independence: number;
    bestSeconds: Partial<Record<"easy" | "medium" | "hard", number>>;
  };
};
export type Board = {
  period: BoardPeriod; scope: BoardScope; view: BoardViewName; today: string;
  start: string | null; end: string | null; players: BoardEntry[];
};
export const getLeaderboard = (q: { period: BoardPeriod; scope: BoardScope; view: BoardViewName; today: string }) =>
  api<Board>(`/leaderboard?${new URLSearchParams(q)}`);

export type ParLine = {
  variant: "classic" | "hue" | "jigsaw"; difficulty: "easy" | "medium" | "hard"; par: number;
  plays: number; players: number; unassistedPlays: number;
  median: number | null; p25: number | null; p75: number | null; medianSpeedScore: number | null;
  status: "not-enough-data" | "ok" | "par-too-fast" | "par-too-slow"; suggestedPar: number | null;
};
/** Admins only; resolves null for everyone else. */
export const getParReport = () =>
  api<{ since: string; days: number; minPlays: number; drift: number; lines: ParLine[] }>("/admin/par").catch(() => null);

/* ---- Player profiles + friend requests ---- */
export type Relationship = "self" | "friend" | "requested" | "incoming" | "none";
export type PlayerProfile = {
  player: Friend & { joined: string };
  relationship: Relationship;
  featuredBadges: string[];
  awards: { id: string; count: number; lastEarnedAt: string }[];
  consistency: Record<"week" | "month" | "year", { played: number; elapsed: number; percent: number }>;
  week: BoardEntry["row"];
  month: BoardEntry["row"];
  totals: { puzzles: number; dailies: number };
};
export const getPlayer = (key: string, today: string) =>
  api<PlayerProfile>(`/players/${encodeURIComponent(key)}?today=${today}`);
export const sendFriendRequest = (userId: string) =>
  api<{ relationship: Relationship }>("/me/friend-requests", { method: "POST", body: JSON.stringify({ userId }) });
export const cancelFriendRequest = (userId: string) =>
  api<{ relationship: Relationship }>(`/me/friend-requests/${encodeURIComponent(userId)}`, { method: "DELETE" });
/** Where a player's profile lives: /u/<handle>/ (or /u/<id>/ without one). */
export const playerKey = (p: { id: string; handle: string | null }) => p.handle || p.id;
export const playerPath = (p: { id: string; handle: string | null }) => `/u/${encodeURIComponent(playerKey(p))}/`;
