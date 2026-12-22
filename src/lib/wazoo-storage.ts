const prefix = "wazoo_";

function storageFor(key: string) {
  return key.startsWith("world_tokens_")
    ? window.sessionStorage
    : window.localStorage;
}

/** clearWorldTokens always removes legacy persistent credentials. */
export function clearWorldTokens(includeSession: boolean) {
  try {
    const stores = [window.localStorage];
    if (includeSession) stores.push(window.sessionStorage);
    for (const store of stores) {
      for (const key of Object.keys(store)) {
        if (key.startsWith(prefix + "world_tokens_")) store.removeItem(key);
      }
    }
  } catch {
    // Browsers that block storage must still be able to sign out.
  }
}

const listeners = new Set<() => void>();

/**
 * wazooStorage keeps world credentials in the current tab only.
 * Writes notify `subscribe` listeners, so components can read stored values with `useStoredValue`
 * instead of copying them into state from an effect.
 */
export const wazooStorage = {
  get(key: string): string | null {
    return storageFor(key).getItem(prefix + key);
  },
  set(key: string, value: string): void {
    storageFor(key).setItem(prefix + key, value);
    for (const listener of listeners) listener();
  },
  /** subscribe calls `listener` after any write here or in another tab; it returns an unsubscribe function. */
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  },
};
