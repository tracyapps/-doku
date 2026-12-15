// Signed-in player endpoints: profile, synced play records and settings, export, delete.
// Every route here requires a session (cookie or bearer token).
import express from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth, accountProviders } from "./auth.js";
import { VARIANTS } from "../src/game/engine.js";
import { portableSettings } from "../src/game/preferences.js";
import { ringLayoutForSeed } from "../src/game/ringdoku.js";
import type { PlayRecord } from "../src/game/records.js";
import { boardRoutes, deleteFriendships, friendRoutes } from "./social.js";

type Req = express.Request & { userId?: string };
const fail = (message: string, status = 400): never => {
  throw Object.assign(new Error(message), { status });
};
const adapter = async () => (await auth.$context).adapter;

const KINDS = ["daily", "free", "challenge"], LEVELS = ["easy", "medium", "hard"];
const CLOCK_SKEW_MS = 2 * 60 * 1000; // a device clock further ahead than this is trimmed to it
const iso = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));
const day = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const count = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 100000;

/** Shape check only. Results are self-reported (friendly comparison). */
export function validRecord(r: any): r is PlayRecord {
  return (
    r && typeof r === "object" &&
    typeof r.id === "string" && r.id.length > 0 && r.id.length <= 64 &&
    KINDS.includes(r.kind) && VARIANTS.includes(r.variant) && LEVELS.includes(r.difficulty) &&
    typeof r.seed === "string" && r.seed.length <= 120 &&
    (r.variant !== "ring" || (r.kind !== "daily" && !!ringLayoutForSeed(r.seed))) &&
    (r.kind !== "daily" || (day(r.daily) && r.seed === `daily:${r.daily}:${r.difficulty}`)) &&
    typeof r.seconds === "number" && Number.isFinite(r.seconds) && r.seconds > 0 && r.seconds < 86400 * 7 &&
    (r.accuracy === null || (Number.isInteger(r.accuracy) && r.accuracy >= 0 && r.accuracy <= 100)) &&
    [r.hints, r.checks, r.reveals, r.autofills].every(count) &&
    typeof r.assisted === "boolean" && iso(r.startedAt) && iso(r.completedAt) &&
    day(r.localDate) && Number.isInteger(r.startHour) && r.startHour >= 0 && r.startHour <= 23
  );
}

// Older clients still receive the same grid records. The export includes every layout.
function supportedRecords(records: PlayRecord[], layoutVersions: unknown) {
  const supported = new Set(Array.isArray(layoutVersions) ? layoutVersions : []);
  return records.filter(record =>
    record.variant !== "ring" || supported.has(ringLayoutForSeed(record.seed)?.version),
  );
}

export function accountRouter() {
  const router = express.Router();

  // Which sign-in buttons to show. Public.
  router.get("/account/config", (_req, res) => {
    res.json({ enabled: true, providers: accountProviders() });
  });

  // Leaderboard (global works signed out) + admin par check.
  boardRoutes(router);

  // Sign in from inside the Discord Activity. The Activity can't redirect
  // to discord.com (Discord blocks that inside its frame — a white screen),
  // so the Discord SDK asks for permission in-app and hands us a one-time
  // code. We exchange it, find or create the matching *doku account (same
  // Discord identity as "Continue with Discord" on the web), and return a
  // session token for the bearer header.
  router.post("/account/discord-activity", async (req, res, next) => {
    try {
      const { code, access_token, create } = req.body ?? {};
      const clientId = process.env.DISCORD_CLIENT_ID, clientSecret = process.env.DISCORD_CLIENT_SECRET;
      if (!clientId || !clientSecret) fail("Discord sign-in isn’t set up on this server.", 503);
      if (create !== undefined && typeof create !== "boolean") fail("Invalid request.");
      let token: { access_token: string; refresh_token?: string; scope?: string };
      if (typeof code === "string" && code && code.length <= 2048) {
        const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: clientId!, client_secret: clientSecret!, grant_type: "authorization_code", code }),
        });
        if (!tokenRes.ok) fail("Discord didn’t accept that sign-in. Please try again.", 401);
        token = (await tokenRes.json()) as typeof token;
      } else if (typeof access_token === "string" && access_token && access_token.length <= 2048) {
        // The Activity's launch-time token. Only accept tokens issued to *our*
        // Discord app, so a token from some other app can't be replayed here.
        const infoRes = await fetch("https://discord.com/api/oauth2/@me", { headers: { Authorization: `Bearer ${access_token}` } });
        const info = infoRes.ok ? ((await infoRes.json()) as { application?: { id?: string }; scopes?: string[] }) : null;
        if (!info || info.application?.id !== clientId) fail("Discord didn’t accept that sign-in. Please try again.", 401);
        token = { access_token, scope: info!.scopes?.join(" ") };
      } else token = fail("Invalid authorization code.");
      const meRes = await fetch("https://discord.com/api/users/@me", { headers: { Authorization: `Bearer ${token.access_token}` } });
      if (!meRes.ok) fail("Couldn’t read your Discord profile. Please try again.", 401);
      const d = (await meRes.json()) as { id: string; username: string; global_name?: string | null; avatar?: string | null; email?: string | null; verified?: boolean };
      const image = d.avatar ? `https://cdn.discordapp.com/avatars/${d.id}/${d.avatar}.${d.avatar.startsWith("a_") ? "gif" : "png"}` : null;
      const ctx = await auth.$context;
      const db = ctx.adapter;
      let userId: string | undefined;
      const linked = await db.findOne<{ userId: string }>({ model: "account", where: [{ field: "providerId", value: "discord" }, { field: "accountId", value: d.id }] });
      if (linked) userId = linked.userId;
      // A later launch restoring its session: sign in only an account this
      // Discord user already connected, and never link or create one unasked.
      else if (create === false) fail("No *doku account is connected to this Discord account yet.", 404);
      else {
        // Same verified email as an existing account → link to it (matches the
        // web's trusted-provider account linking). Otherwise make a new account.
        const email = d.email && d.verified ? d.email.toLowerCase() : null;
        const existing = email ? await ctx.internalAdapter.findUserByEmail(email) : null;
        if (existing) userId = existing.user.id;
        else {
          const created = await ctx.internalAdapter.createUser({
            name: d.global_name || d.username,
            email: email ?? `discord-${d.id}@users.stardoku.app`, // no email shared: a placeholder, never mailed
            emailVerified: !!email,
            image,
          }, { method: "oauth", oauth: { providerId: "discord", profile: d } });
          userId = created.id;
        }
        await ctx.internalAdapter.linkAccount({
          userId: userId!, providerId: "discord", accountId: d.id,
          accessToken: token.access_token, refreshToken: token.refresh_token, scope: token.scope,
        });
      }
      const session = await ctx.internalAdapter.createSession(userId!);
      if (!session) fail("Couldn’t start a session. Please try again.", 500);
      res.json({ token: session.token, discordId: d.id });
    } catch (e) {
      next(e);
    }
  });

  // Everything below needs a session.
  router.use("/me", async (req: Req, _res, next) => {
    try {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!session) fail("Sign in to continue.", 401);
      req.userId = session!.user.id;
      next();
    } catch (e) {
      next(e);
    }
  });

  friendRoutes(router);

  router.get("/me", async (req: Req, res, next) => {
    try {
      const db = await adapter();
      const user = await db.findOne<Record<string, any>>({ model: "user", where: [{ field: "id", value: req.userId! }] });
      if (!user) fail("Account not found.", 404);
      res.json({ profile: profileOut(user!), preferences: await loadPreferences(req.userId!) });
    } catch (e) {
      next(e);
    }
  });

  // The settings that follow the account between devices. Every change
  // carries the time it was made, so the most recent one wins everywhere.
  // Keys a request leaves out are kept, so an older client never erases what
  // a newer one saved.
  router.put("/me/preferences", async (req: Req, res, next) => {
    try {
      const userId = req.userId!;
      const settings = portableSettings(req.body?.settings);
      const made = typeof req.body?.changedAt === "string" ? Date.parse(req.body.changedAt) : NaN;
      if (!settings || Number.isNaN(made)) fail("Invalid settings.");
      const changedAt = new Date(Math.min(made, Date.now() + CLOCK_SKEW_MS)).toISOString();
      const db = await adapter();
      const stored = await loadPreferences(userId);
      const data = JSON.stringify({ ...(stored?.settings ?? {}), ...settings });
      if (data.length > 16000) fail("Settings are too large.");
      // The same instant from two devices: the larger text wins, so every device agrees.
      if (!stored || changedAt > stored.changedAt || (changedAt === stored.changedAt && data > JSON.stringify(stored.settings))) {
        const row = { data, changedAt, updatedAt: new Date() };
        if (stored) await db.update({ model: "preference", where: [{ field: "userId", value: userId }], update: row });
        else
          try {
            await db.create({ model: "preference", data: { userId, ...row } });
          } catch {
            // Two devices raced to create the row; this change still counts.
            await db.update({ model: "preference", where: [{ field: "userId", value: userId }], update: row });
          }
      }
      res.json(await loadPreferences(userId));
    } catch (e) {
      next(e);
    }
  });

  router.put("/me/profile", async (req: Req, res, next) => {
    try {
      const { name, handle, featuredBadges, publicProfile } = req.body ?? {};
      const update: Record<string, unknown> = {};
      if (name !== undefined) {
        if (typeof name !== "string" || !name.trim() || name.length > 40) fail("Names can be 1–40 characters.");
        update.name = name.trim();
      }
      if (handle !== undefined) {
        if (handle === null || handle === "") update.handle = null;
        else {
          if (typeof handle !== "string" || !/^[a-z0-9_]{3,20}$/.test(handle))
            fail("Handles use 3–20 lowercase letters, numbers, or underscores.");
          const db = await adapter();
          const taken = await db.findOne<{ id: string }>({ model: "user", where: [{ field: "handle", value: handle }] });
          if (taken && taken.id !== req.userId) fail("That handle is taken.", 409);
          update.handle = handle;
        }
      }
      if (featuredBadges !== undefined) {
        if (!Array.isArray(featuredBadges) || featuredBadges.length > 3 || !featuredBadges.every((b) => typeof b === "string" && b.length <= 60))
          fail("Choose up to three badges.");
        update.featuredBadges = JSON.stringify(featuredBadges);
      }
      if (publicProfile !== undefined) {
        if (typeof publicProfile !== "boolean") fail("Invalid setting.");
        update.publicProfile = publicProfile;
      }
      const db = await adapter();
      const user = await db.update<Record<string, any>>({ model: "user", where: [{ field: "id", value: req.userId! }], update: { ...update, updatedAt: new Date() } });
      res.json({ profile: profileOut(user!) });
    } catch (e) {
      next(e);
    }
  });

  // Sync: the client sends any records the server might not have; the
  // server stores new ones (by id) and returns the complete list.
  router.post("/me/records", async (req: Req, res, next) => {
    try {
      const incoming = req.body?.records;
      if (!Array.isArray(incoming) || incoming.length > 5000) fail("Invalid records.");
      // Older clients saved fractional seconds (the timer ticks in fractions);
      // accept those and store whole seconds.
      const valid: PlayRecord[] = (incoming as unknown[])
        .filter(validRecord)
        .map((r) => ({ ...r, seconds: Math.max(1, Math.round(r.seconds)) }));
      const db = await adapter();
      const existing = await loadRecords(req.userId!);
      const have = new Set(existing.map((r) => r.id));
      const fresh = valid.filter((r) => !have.has(r.id) && (have.add(r.id), true));
      for (const r of fresh)
        await db.create({
          model: "playRecord",
          forceAllowId: true,
          data: {
            id: `${req.userId}:${r.id}`,
            userId: req.userId!, recordId: r.id, kind: r.kind, daily: r.daily ?? null,
            variant: r.variant, difficulty: r.difficulty, completedAt: new Date(r.completedAt),
            data: JSON.stringify(r),
          },
        });
      res.json({ added: fresh.length, rejected: incoming.length - valid.length, records: supportedRecords([...existing, ...fresh].sort(byTime), req.body.ringLayouts) });
    } catch (e) {
      next(e);
    }
  });

  router.get("/me/records", async (req: Req, res, next) => {
    try {
      const versions = typeof req.query.ringLayouts === "string" ? req.query.ringLayouts.split(",") : [];
      res.json({ records: supportedRecords(await loadRecords(req.userId!), versions) });
    } catch (e) {
      next(e);
    }
  });

  // Your data, all of it, as JSON.
  router.get("/me/export", async (req: Req, res, next) => {
    try {
      const db = await adapter();
      const user = await db.findOne<Record<string, any>>({ model: "user", where: [{ field: "id", value: req.userId! }] });
      res.set("Content-Disposition", 'attachment; filename="doku-data.json"');
      res.json({ exportedAt: new Date().toISOString(), profile: { ...profileOut(user!), email: user!.email }, preferences: await loadPreferences(req.userId!), records: await loadRecords(req.userId!) });
    } catch (e) {
      next(e);
    }
  });

  // Delete the account and everything tied to it. Local guest data on the
  // device is left alone.
  router.delete("/me", async (req: Req, res, next) => {
    try {
      const db = await adapter();
      const id = req.userId!;
      await deleteFriendships(id);
      for (const model of ["playRecord", "preference", "passkey", "session", "account"])
        await db.deleteMany({ model, where: [{ field: "userId", value: id }] });
      await db.delete({ model: "user", where: [{ field: "id", value: id }] });
      res.json({ deleted: true });
    } catch (e) {
      next(e);
    }
  });

  return router;
}

const byTime = (a: PlayRecord, b: PlayRecord) => a.completedAt.localeCompare(b.completedAt);

async function loadRecords(userId: string): Promise<PlayRecord[]> {
  const db = await adapter();
  const rows = await db.findMany<{ data: string }>({ model: "playRecord", where: [{ field: "userId", value: userId }], limit: 100000 });
  return rows.map((r) => JSON.parse(r.data) as PlayRecord).sort(byTime);
}

/** The account's synced settings, or null before the first device saves any. */
async function loadPreferences(userId: string): Promise<{ settings: Record<string, unknown>; changedAt: string } | null> {
  const db = await adapter();
  const row = await db.findOne<{ data: string; changedAt: string }>({ model: "preference", where: [{ field: "userId", value: userId }] });
  if (!row) return null;
  try {
    const settings = JSON.parse(row.data);
    return settings && typeof settings === "object" ? { settings, changedAt: row.changedAt } : null;
  } catch {
    return null;
  }
}

function profileOut(u: Record<string, any>) {
  let featured: string[] = [];
  try { featured = u.featuredBadges ? JSON.parse(u.featuredBadges) : []; } catch { /* ignore */ }
  return {
    id: u.id as string,
    name: u.name as string,
    email: u.email as string,
    handle: (u.handle ?? null) as string | null,
    image: (u.image ?? null) as string | null,
    featuredBadges: featured,
    publicProfile: !!u.publicProfile,
    createdAt: u.createdAt,
  };
}
