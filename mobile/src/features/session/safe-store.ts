import { File, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";

const names = ["session", "old-sessions", "device", "theme", "code-sign-up", "code-reset"] as const;
type Name = (typeof names)[number];

// The values never leave this phone, also not with a backup.
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

/** The safe place of the phone for small secrets: the Keychain of an iPhone, and the Keystore of Android. */
export const safeStore = {
  read(name: Name): string | null {
    try {
      return SecureStore.getItem(name, options);
    } catch {
      // For example after the phone got a new lock. Then somebody has to log in again.
      return null;
    }
  },

  async write(name: Name, value: string | null): Promise<void> {
    if (value === null) await SecureStore.deleteItemAsync(name, options);
    else await SecureStore.setItemAsync(name, value, options);
  },
};

/**
 * An iPhone keeps these values when somebody deletes the app. Whoever installs it again expects a fresh start, so the
 * first start after an installation empties the store.
 */
export async function startSafeStore(): Promise<void> {
  const mark = new File(Paths.document, "installed");
  if (mark.exists) return;
  await Promise.all(names.map((name) => safeStore.write(name, null)));
  mark.create();
}
