export interface FileStorage {
  /** Saves a file. A file with the same key is replaced. */
  put(key: string, bytes: Uint8Array, type: string): Promise<void>;

  /** The file itself. `null` when there is none. */
  read(key: string): Promise<Uint8Array | null>;

  /** An address that opens this file for everybody who has it, and only for this time. `null` when there is no file. */
  temporaryLink(key: string, seconds: number): Promise<string | null>;

  /** Removes files. A key without a file is fine, so a repeated clean-up does no harm. */
  remove(keys: string[]): Promise<void>;
}
