// Decisions that keep devices in step. Pure, so the rules can be tested.
// Change stamps are ISO times; the most recent one wins on every device.

/** A stamp as milliseconds, or null when there isn't a readable one. */
const time = (s: string | null | undefined) => {
  const ms = s ? Date.parse(s) : NaN;
  return Number.isFinite(ms) ? ms : null;
};

/** `null` means "never changed here" or "nothing stored yet". A stamp that
 *  can't be read counts the same. */
export const isNewer = (a: string | null | undefined, b: string | null | undefined) => {
  const at = time(a);
  return at !== null && at > (time(b) ?? Number.NEGATIVE_INFINITY);
};

/** The later of two stamps, or null. */
export const latest = (a: string | null | undefined, b: string | null | undefined) =>
  isNewer(b, a) ? b : time(a) === null ? null : a;

/** When this device changes a synced setting: never earlier than a change it
 *  has already seen from the account, so a clock that runs a little fast on
 *  another device can't make a fresh change look older than one it beats. */
export function laterThan(seen: string | null | undefined): string {
  return new Date(Math.max(Date.now(), (time(seen) ?? 0) + 1)).toISOString();
}

/** Discord may sign you back in without asking only for the same Discord user
 *  who signed in on this device before, and never once you chose Sign out
 *  (which forgets that user). */
export const shouldRestoreDiscord = (current: string | null | undefined, remembered: string | null | undefined) =>
  !!current && current === remembered;
