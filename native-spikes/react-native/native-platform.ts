import { STORAGE_KEY } from "./player-state";

export type ProbePlatform = {
  load(): Promise<string | null>;
  save(value: string): Promise<void>;
  share(message: string): Promise<"shared" | "copied" | "cancelled">;
};

type KeyValueStore = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export function createNativePlatform(store: KeyValueStore, share: ProbePlatform["share"]): ProbePlatform {
  let pending: Promise<void> = Promise.resolve();
  return {
    load: () => pending.then(() => store.getItem(STORAGE_KEY)),
    save(value) {
      const write = pending.then(() => store.setItem(STORAGE_KEY, value));
      // Every caller gets its own write result, and a failed write cannot block the next one.
      pending = write.catch(() => undefined);
      return write;
    },
    share,
  };
}
