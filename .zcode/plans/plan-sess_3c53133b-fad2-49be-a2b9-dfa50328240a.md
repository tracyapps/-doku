# Account sync: settings, dailies and sign-in across devices

## Context

Your account today carries exactly two things: who you are, and finished-game summaries (`records`). Everything else lives in one browser's `localStorage`. The Discord Activity is a separate site from stardoku.app, so Discord, your laptop and your phone are three independent stores.

| What you see | Cause |
| --- | --- |
| Theme / play mode not remembered after signing in elsewhere | Settings are only written to `localStorage` (`doku.settings.v1`). The server has no settings storage at all. |
| A daily played on one device still says "Play" on another | "Today's puzzles", the History page and the tap handler all read `history`, the list of full game sessions kept on that one device. They never look at the synced `records`. |
| History is missing games from other devices | Same reason: it lists local sessions only. |
| Sometimes signed out | (a) A saved sign-in token that has expired is still sent on every request, where Better Auth lets it override a valid session cookie, and nothing clears it on 401. (b) Inside Discord the session exists only in the embedded browser's storage, so when that is gone you must tap the button again. |

Smaller issues found on the way: Discord's launch overwrites your saved Challenge name every time; and record sync re-posts every local record on each load (the server refuses more than 5,000, which would silently stop syncing for a long-time player) and never pulls while the app is open.

## What changes for you

- **Settings follow your account:** theme, filling order, highlight matching, show conflicts, auto-check, remove notes, celebrations, timer default, ring outlines, number font, number weight, result displays.
- **Number size and Note size stay per device**, because they compensate for screen size. This matches the portable-vs-device-local rule already written in `app/docs/NATIVE-APPS.md`.
- **Most recent change wins.** Change something on your phone and the laptop and Discord pick it up the next time each is opened or returned to.
- **Dailies finished anywhere show the check mark and time everywhere**, and tapping opens the result. History lists games finished on every device.
- **Discord remembers you.** If you have signed in to *doku inside Discord before, the next launch signs you back in with no button. It only ever signs in the same Discord user who signed in there before, never creates an account, and stops after you choose Sign out.
- **One time only:** the first device you open after this ships becomes the starting point for settings everywhere.

No new controls or visual redesign: the settings sheet is unchanged, daily cards look the same, and History reuses its existing row for synced games.

## Implementation

**Server**

1. `app/server/auth.ts`: add a `preference` table to `dokuSchema` (one row per user: settings JSON, `changedAt`, `updatedAt`). The existing migration creates it, and the Vercel build already runs that migration (`npm run db:migrate` in `buildCommand`). Additive, and safe to roll back because old code ignores the table.
2. `app/server/account.ts`:
   - `GET /api/me` also returns `preferences`.
   - New `PUT /api/me/preferences`: validates the settings, trims timestamps more than two minutes in the future, keeps whichever change is more recent (ties break deterministically), and returns the stored winner.
   - Include preferences in `GET /api/me/export`; delete them in `DELETE /api/me`.
   - `/account/discord-activity` accepts `create: false`: sign in only if this Discord user is already linked, otherwise 404 with nothing created.

**Shared pure logic** (usable by both server and client)

3. New `app/src/game/preferences.ts`: move the `Settings` type and `defaults` here from `Prototype.tsx` so the server can validate them. Add helpers to read and normalise saved settings, split portable from device-only keys, merge incoming settings, and validate. Follow the style of `app/src/game/records.ts`.
4. `app/src/game/records.ts`: add `dailyRecord(records, seed)` (the latest finished daily for a seed) and `mergeRecords(local, incoming)`. The current merge, `all.reduce(addRecord, local)`, is quadratic.
5. `app/src/results/model.ts`: add `playerFromRecord`, modelled on the existing `playerFromChallenge`. `ResultViews` already accepts a missing session and skips the Run chart.

**Client**

6. `app/src/game/account.ts`:
   - In `api()`, on a 401 from a `/me…` route while a saved token was sent, clear the token and retry once on the cookie.
   - `signOut()` clears the token before revoking, so the cookie session is the one revoked.
   - Add `getAccount()` (profile + preferences; `getMe()` stays as a wrapper), `getMyRecords()` and `savePreferences()`.
7. `app/src/game/network.ts`: `initializeDiscord` reports the Discord user id; `discordSignIn({ silent: true })` uses the launch authorization with no prompt (reusing the existing launch-token fallback).
8. `app/src/Prototype.tsx`:
   - **Settings sync:** stamp each local change with the time it was made (always later than anything this device has seen from the server), push it debounced when signed in, pull on sign-in and when the tab or app comes back (extending the existing "keep today current" listener), then adopt or push by recency. On sign-out the stamp is forgotten so the next account wins. Remote changes go through the same path as local ones, so auto-check or conflicts switched on from another device still counts as assistance on a puzzle in progress. Storage keeps using `readSaved` / `save` from `app/src/game/session.ts`.
   - **Records sync:** pull first, then send only what the server is missing; pull again on return. Badges that arrive with the first sync on a new device are marked seen instead of all announcing themselves.
   - **Dailies, History, results:** read `records` as well as `history`. The result screen accepts a session or a synced record. For a synced record the Run chart is skipped, with one muted line explaining that the square-by-square chart is only kept on the device you played on.
   - **Discord silent restore**, and the Challenge name is only seeded when it is empty.

**Docs and tests**

9. `app/docs/SERVICE.md`: extend the Accounts section (preferences storage and endpoints, records pull, Discord restore).
10. Tests, in the existing style of `app/tests/accounts.test.ts` (fresh SQLite, real server) and `app/tests/discord-activity.test.ts` (Discord stubbed):
    - New `tests/preferences.test.ts`: sign in, save, newer wins, older loses, invalid rejected, future trimmed, export and delete.
    - Extend `tests/discord-activity.test.ts`: `create: false` signs in a linked user and creates nothing for an unlinked one.
    - New `tests/sync.test.ts`: the pure helpers (settings read/merge/validate, `mergeRecords`, `dailyRecord`, `playerFromRecord`, the restore decision).
    - Add the new files to `npm run test:game`.

## Verification

- `npm run typecheck`, `npm run test:game` (baseline today is clean, 50/50), `npm run check:runtime`, `npm run build:web`.
- Local end-to-end on an isolated origin, never your real browser data or `.data`: start the API without `.env`, with a throwaway SQLite file and no email key (the sign-in link prints to the API console instead of being emailed), then `npm run dev:web`, and drive two separate Playwright browser profiles as "device A" and "device B":
  - Change theme and filling order on A; confirm on B after a reload and after returning to the tab, and the reverse.
  - Change Number size on A; confirm B is unchanged.
  - Add a finished daily for the account through the API; confirm B shows the check mark and time, lists it in History, and opens its result.
  - Plant an expired token beside a valid cookie; confirm still signed in and the token is gone.
- Limits I will report honestly: the real in-Discord behaviour cannot be exercised locally. The server side and the restore decision are tested, but confirming it inside Discord needs you to try it after deploy.

## Not included

- Unfinished and parked puzzles still do not roam between devices. That is the larger continuity work with conflict rules, so it stays as is. A daily started on two devices can still finish twice, as it can today.
- No commit, push, PR or deploy. Edits go in this checkout, uncommitted, beside your existing uncommitted changes, which I will not touch. Deploying is what creates the new table.
- Unrelated, but you should know: `www.stardoku.app` redirects to the apex, but its TLS certificate expired on December 10, so anyone using the www address hits a certificate error first.