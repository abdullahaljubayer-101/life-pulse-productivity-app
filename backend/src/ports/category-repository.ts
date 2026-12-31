import type { CategoryKind } from "@life-pulse/shared";

export interface StoredCategory {
  id: string;
  ownerId: string;
  /** To-dos, spending and income have categories of their own. */
  kind: CategoryKind;
  name: string;
  createdAt: Date;
}

/** Every method takes the owner, and finds nothing of anybody else. */
export interface CategoryRepository {
  /** Leaves out names that this person has already for the same kind. Big and small letters are the same. */
  add(categories: StoredCategory[]): Promise<void>;
  list(ownerId: string): Promise<StoredCategory[]>;
  find(ownerId: string, id: string): Promise<StoredCategory | null>;
  /** Returns `false` when another category of this person and this kind has this name. */
  rename(ownerId: string, id: string, name: string): Promise<boolean>;
  /** The to-dos and entries stay, without a category. */
  remove(ownerId: string, id: string): Promise<boolean>;
}
