/** What the database knows about a file. The file itself is in the `FileStorage`. */
export interface StoredFile {
  id: string;
  ownerId: string;
  storageKey: string;
  type: string;
  size: number;
  width: number;
  height: number;
  createdAt: Date;
}

/**
 * The database and the storage cannot change in one step. So there is a list of files that have to go:
 * a key gets on it before its upload, and leaves it when the row is saved. Whatever stays on the list is removed later,
 * also when the API stops in the middle.
 */
export interface FileRepository {
  /** Call it before an upload. If no row follows, the file is removed after this time. */
  announce(storageKey: string, removeAfter: Date): Promise<void>;

  /** Saves the row and takes its key off the list. */
  add(file: StoredFile): Promise<void>;

  find(ownerId: string, id: string): Promise<StoredFile | null>;

  /** Removes the row and puts its key on the list. Does nothing for a file of somebody else. */
  release(ownerId: string, id: string, now: Date): Promise<void>;

  /** The size of all files together. */
  totalSize(): Promise<number>;

  /** Keys whose time has come, at most `limit`. */
  listToRemove(now: Date, limit: number): Promise<string[]>;

  /** Takes keys off the list, after the storage has removed them. */
  forgetRemoved(storageKeys: string[]): Promise<void>;
}
