import type { FileStorage } from "../../ports/file-storage.ts";

/** Keeps files until the end of the process. Its links have the file inside, so they work without a server. */
export class MemoryFileStorage implements FileStorage {
  private readonly files = new Map<string, { bytes: Uint8Array; type: string }>();

  put(key: string, bytes: Uint8Array, type: string): Promise<void> {
    this.files.set(key, { bytes: Uint8Array.from(bytes), type });
    return Promise.resolve();
  }

  read(key: string): Promise<Uint8Array | null> {
    const file = this.files.get(key);
    return Promise.resolve(file ? Uint8Array.from(file.bytes) : null);
  }

  temporaryLink(key: string): Promise<string | null> {
    const file = this.files.get(key);
    return Promise.resolve(file ? `data:${file.type};base64,${Buffer.from(file.bytes).toString("base64")}` : null);
  }

  remove(keys: string[]): Promise<void> {
    for (const key of keys) this.files.delete(key);
    return Promise.resolve();
  }
}
