import type { Puzzle, Variant, Difficulty } from "./engine";
export type ChallengeAction =
  | { kind: "set"; cell: number; value: number }
  | { kind: "hint" | "reveal"; cell: number }
  | { kind: "check" | "autofill" }
  | { kind: "autocheck" | "conflicts"; enabled: boolean };
export type ChallengeResult = {
  id: string;
  name: string;
  difficulty: Difficulty;
  elapsedSeconds: number;
  accuracy: number | null;
  hints: number;
  checks: number;
  autocheck: boolean;
  autofills: number;
  reveals: number;
  conflicts: boolean;
  assisted: boolean;
  verification: "self-reported";
  completedAt: string;
};
export type Challenge = {
  id: string;
  seed: string;
  variant: Variant;
  results: ChallengeResult[];
};
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response
    .json()
    .catch(() => ({ error: "Challenge service unavailable" }));
  if (!response.ok)
    throw new Error(data.error || "Challenge service unavailable");
  return data as T;
}
export const createChallenge = (seed: string, variant: Variant) =>
  request<Challenge>("/challenges", { seed, variant });
export const getChallenge = (id: string) =>
  request<Challenge>(`/challenges/${encodeURIComponent(id)}`);
export const startChallengeAttempt = (
  id: string,
  difficulty: Difficulty,
  name?: string,
) =>
  request<{
    attemptId: string;
    token: string;
    puzzle: Omit<Puzzle, "solution">;
  }>(`/challenges/${encodeURIComponent(id)}/attempts`, { difficulty, name });
export const submitChallengeResult = (
  id: string,
  data: {
    attemptId: string;
    token: string;
    actions: ChallengeAction[];
    elapsedSeconds: number;
  },
) =>
  request<ChallengeResult>(
    `/challenges/${encodeURIComponent(id)}/results`,
    data,
  );
export type RoadmapIssue = {
  id: number;
  number: number;
  title: string;
  body: string;
  url: string;
  state: "open" | "closed";
  labels: string[];
  updatedAt: string;
};
export type RoadmapFeed = {
  configured: boolean;
  repository?: string;
  repositoryUrl?: string;
  issues: RoadmapIssue[];
};
export const getRoadmap = () => request<RoadmapFeed>("/roadmap");
export type DiscordStatus = {
  status: "browser" | "unavailable" | "connected";
  message: string;
  username?: string;
  userId?: string; // the Discord user playing, so a later launch can sign them back in
  challengeId?: string;
};
export type DiscordShareOutcome =
  | "not-discord"
  | "sent"
  | "copied"
  | "cancelled"
  | "unavailable";
const CHALLENGE_CUSTOM_ID = "challenge:";
const CHALLENGE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const discordChallengeId = (customId: string | null) => {
  if (!customId?.startsWith(CHALLENGE_CUSTOM_ID)) return undefined;
  const id = customId.slice(CHALLENGE_CUSTOM_ID.length);
  return CHALLENGE_ID.test(id) ? id : undefined;
};
const titleCase = (value: string) =>
  value.length ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
export const discordChallengeMessage = (
  variant: Variant,
  difficulty: Difficulty,
) =>
  `🧩 **${variant === "ring" ? "Ringdoku" : titleCase(variant)} · ${titleCase(difficulty)}** \\*doku complete!\nThink you can solve the same puzzle?`;
let discordSdkPromise: Promise<
  import("@discord/embedded-app-sdk").DiscordSDK
> | null = null;
export const isDiscordActivity = () =>
  typeof location !== "undefined" &&
  new URLSearchParams(location.search).has("frame_id");
// The access token from the launch-time authorization (identify scope),
// kept in memory only, so sign-in can fall back to it.
let launchAccessToken: string | null = null;
const getDiscordSdk = () =>
  (discordSdkPromise ??= (async () => {
    const clientId =
      import.meta.env.VITE_DISCORD_CLIENT_ID || "1548073007950602303";
    const { DiscordSDK } = await import("@discord/embedded-app-sdk");
    const sdk = new DiscordSDK(clientId);
    await Promise.race([
      sdk.ready(),
      new Promise<never>((_, reject) =>
        setTimeout(
          () => reject(new Error("Discord connection timed out")),
          10000,
        ),
      ),
    ]);
    return sdk;
  })().catch((e) => {
    discordSdkPromise = null; // let the next call try again
    throw e;
  }));
/** Discord SDK errors are objects like {code, message}; make them readable. */
const sdkError = (e: unknown) =>
  e && typeof e === "object" && "message" in e
    ? String((e as { message: unknown }).message)
    : String(e);
export async function initializeDiscord(): Promise<DiscordStatus> {
  if (!isDiscordActivity())
    return { status: "browser", message: "Playing on the web" };
  const clientId =
    import.meta.env.VITE_DISCORD_CLIENT_ID || "1548073007950602303";
  let challengeId: string | undefined;
  try {
    const sdk = await getDiscordSdk();
    challengeId = discordChallengeId(sdk.customId);
    const { code } = await sdk.commands.authorize({
      client_id: clientId,
      response_type: "code",
      state: "",
      prompt: "none",
      scope: ["identify"],
    });
    const { access_token } = await request<{ access_token: string }>(
      "/discord/token",
      { code },
    );
    launchAccessToken = access_token;
    const auth = await sdk.commands.authenticate({ access_token });
    return {
      status: "connected",
      message: "Connected to Discord",
      username: auth.user.username,
      userId: auth.user.id,
      challengeId,
    };
  } catch {
    return {
      status: "unavailable",
      message: "Discord connection unavailable. Solo play is available.",
      challengeId,
    };
  }
}
/** Credentials for signing in from inside the Activity, without a redirect.
 *  First asks Discord (in-app prompt) for identify + email, so an existing
 *  *doku account with the same verified email is found. If Discord refuses
 *  that, falls back to the launch-time authorization (identify only).
 *  With `silent` nothing is asked of the player: only the authorization
 *  Discord already gave at launch is used. */
export async function discordSignIn({
  silent,
}: { silent?: boolean } = {}): Promise<{ code: string } | { access_token: string }> {
  if (silent) {
    if (launchAccessToken) return { access_token: launchAccessToken };
    throw new Error("Discord sign-in isn’t ready yet. Please try again.");
  }
  const clientId =
    import.meta.env.VITE_DISCORD_CLIENT_ID || "1548073007950602303";
  let reason = "";
  try {
    const sdk = await getDiscordSdk();
    const { code } = await sdk.commands.authorize({
      client_id: clientId,
      response_type: "code",
      state: "",
      scope: ["identify", "email"],
    });
    return { code };
  } catch (e) {
    reason = sdkError(e);
    console.warn("*doku: Discord authorize for sign-in failed:", e);
  }
  if (launchAccessToken) return { access_token: launchAccessToken };
  throw new Error(`Discord sign-in didn’t finish${reason ? ` (${reason})` : ""}. Please try again.`);
}
export async function shareDiscordChallenge(
  challengeId: string,
  message: string,
): Promise<DiscordShareOutcome> {
  if (!isDiscordActivity()) return "not-discord";
  try {
    const sdk = await getDiscordSdk();
    const result = await sdk.commands.shareLink({
      message,
      custom_id: `${CHALLENGE_CUSTOM_ID}${challengeId}`,
    });
    if (result.didSendMessage) return "sent";
    if (result.didCopyLink) return "copied";
    return result.success ? "sent" : "cancelled";
  } catch {
    return "unavailable";
  }
}
export async function openExternalUrl(url: string): Promise<void> {
  if (!isDiscordActivity()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  try {
    const sdk = await getDiscordSdk();
    await sdk.commands.openExternalLink({ url });
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
